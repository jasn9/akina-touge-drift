//! Akina Touge Drift — Zero-dependency Rust HTTP Server & Track/Leaderboard API.

use std::collections::HashMap;
use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

const TRACK_NAME: &str = "Mount Akina / Odawara Touge Loop";
const ROAD_WIDTH: f64 = 22.0;
const TOTAL_LAPS: u32 = 2;
const MAX_POST_BODY: usize = 8192;

/// Control points (x, z, elevation_y) forming a structured closed-loop Japanese
/// mountain circuit (Mt. Akina / Odawara Pikes Peak):
///   - Sector 1 (Uphill Climb): Valley Start (0m) -> Eastern mountain ascent (+118m)
///   - Sector 2 (Summit Crest / MFG Death Area): High-altitude mountain ridge (+118m -> +110m)
///   - Sector 3 (Downhill Plunge): Western steep downhill chutes & consecutive hairpins (+110m -> 0m)
const CONTROL_POINTS: [(f64, f64, f64); 28] = [
    // --- SECTOR 1: VALLEY STRAIGHT & UPHILL MOUNTAIN CLIMB (0m -> +118m) ---
    (0.0, 0.0, 0.0),
    (0.0, 145.0, 4.5),
    (55.0, 275.0, 15.0),
    (175.0, 355.0, 27.0),
    (290.0, 435.0, 39.5),
    (365.0, 545.0, 52.0),
    (370.0, 680.0, 64.0),
    (275.0, 780.0, 75.5),
    (220.0, 890.0, 87.5),
    (265.0, 1010.0, 99.5),
    (215.0, 1125.0, 110.0),
    (105.0, 1185.0, 116.5),
    // --- SECTOR 2: HIGH-ALTITUDE SUMMIT RIDGE / MFG DEATH AREA (+118m -> +110m) ---
    (-25.0, 1195.0, 118.0),
    (-160.0, 1160.0, 116.0),
    (-275.0, 1075.0, 110.5),
    // --- SECTOR 3: STEEP DOWNHILL PLUNGE & CONSECUTIVE HAIRPINS (+110m -> 0m) ---
    (-335.0, 950.0, 98.5),
    (-320.0, 815.0, 85.5),
    (-230.0, 730.0, 74.5),
    (-210.0, 625.0, 64.5),
    (-305.0, 550.0, 54.0),
    (-355.0, 445.0, 43.5),
    (-265.0, 365.0, 33.5),
    (-235.0, 260.0, 23.5),
    (-300.0, 150.0, 14.0),
    (-275.0, 25.0, 6.0),
    (-195.0, -75.0, 1.8),
    (-95.0, -125.0, 0.2),
    (-5.0, -95.0, 0.0),
];

struct AiRival {
    id: &'static str,
    name: &'static str,
    color: &'static str,
    accent: &'static str,
    lane_offset: f64,
    skill: f64,
    drift_style: f64,
    start_index: usize,
}

const AI_RIVALS: [AiRival; 3] = [
    AiRival {
        id: "r32",
        name: "Nakazato (GT-R R32)",
        color: "#5a6578",
        accent: "#11141c",
        lane_offset: -3.8,
        skill: 0.96,
        drift_style: 0.25,
        start_index: 3,
    },
    AiRival {
        id: "fd3s",
        name: "Keisuke (RX-7 FD)",
        color: "#f7c600",
        accent: "#181a20",
        lane_offset: 3.8,
        skill: 0.99,
        drift_style: 0.85,
        start_index: 5,
    },
    AiRival {
        id: "fc3s",
        name: "Ryosuke (RX-7 FC)",
        color: "#eef3fa",
        accent: "#1a1e28",
        lane_offset: -3.8,
        skill: 1.02,
        drift_style: 0.72,
        start_index: 7,
    },
];

const MFG_RIVALS: [AiRival; 3] = [
    AiRival {
        id: "r35",
        name: "#9 Shun Aiba (GT-R NISMO)",
        color: "#f2f5fa",
        accent: "#e01b24",
        lane_offset: -3.8,
        skill: 0.98,
        drift_style: 0.28,
        start_index: 3,
    },
    AiRival {
        id: "a110",
        name: "#4 Sawatari (Alpine A110)",
        color: "#1a75ff",
        accent: "#0e1a36",
        lane_offset: 3.8,
        skill: 1.01,
        drift_style: 0.78,
        start_index: 5,
    },
    AiRival {
        id: "cayman",
        name: "#12 Beckenbauer (718 Cayman)",
        color: "#c8d2de",
        accent: "#181c24",
        lane_offset: -3.8,
        skill: 1.03,
        drift_style: 0.58,
        start_index: 7,
    },
];

#[derive(Clone, Debug, PartialEq)]
struct TrackPoint {
    x: f64,
    y: f64,
    z: f64,
    tx: f64,
    tz: f64,
    curvature: f64,
    dist: f64,
}

#[derive(Clone, Debug, PartialEq)]
struct LeaderboardEntry {
    driver: String,
    drift_score: i64,
    race_time: f64,
    position: i64,
}

struct AppState {
    base_dir: PathBuf,
    track_json: String,
    leaderboard_path: PathBuf,
    leaderboard: Mutex<Vec<LeaderboardEntry>>,
}

fn round_decimals(value: f64, decimals: i32) -> f64 {
    let factor = 10_f64.powi(decimals);
    let r = (value * factor).round() / factor;
    if r == 0.0 {
        0.0
    } else {
        r
    }
}

fn catmull_rom(p0: f64, p1: f64, p2: f64, p3: f64, t: f64) -> f64 {
    let t2 = t * t;
    let t3 = t2 * t;
    0.5 * ((2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3)
}

fn build_touge_track_points(samples_per_segment: usize) -> (Vec<TrackPoint>, f64, f64) {
    let n = CONTROL_POINTS.len();
    let mut raw_points = Vec::with_capacity(n * samples_per_segment);

    for i in 0..n {
        let p0 = CONTROL_POINTS[(i + n - 1) % n];
        let p1 = CONTROL_POINTS[i];
        let p2 = CONTROL_POINTS[(i + 1) % n];
        let p3 = CONTROL_POINTS[(i + 2) % n];
        for s in 0..samples_per_segment {
            let t = s as f64 / samples_per_segment as f64;
            let x = catmull_rom(p0.0, p1.0, p2.0, p3.0, t);
            let z = catmull_rom(p0.1, p1.1, p2.1, p3.1, t);
            let y = catmull_rom(p0.2, p1.2, p2.2, p3.2, t);
            raw_points.push((x, y, z));
        }
    }

    let total = raw_points.len();
    let mut points = Vec::with_capacity(total);
    let mut cumulative_dist = 0.0;

    for i in 0..total {
        let prev_p = raw_points[(i + total - 1) % total];
        let curr_p = raw_points[i];
        let next_p = raw_points[(i + 1) % total];

        if i > 0 {
            let dx_s = curr_p.0 - prev_p.0;
            let dz_s = curr_p.2 - prev_p.2;
            cumulative_dist += dx_s.hypot(dz_s);
        }

        // Horizontal tangent
        let mut tx = next_p.0 - prev_p.0;
        let mut tz = next_p.2 - prev_p.2;
        let t_len = tx.hypot(tz);
        if t_len > 0.0 {
            tx /= t_len;
            tz /= t_len;
        }

        // Signed curvature via heading change between incoming and outgoing segments
        let (v1x, v1z) = (curr_p.0 - prev_p.0, curr_p.2 - prev_p.2);
        let (v2x, v2z) = (next_p.0 - curr_p.0, next_p.2 - curr_p.2);
        let l1 = v1x.hypot(v1z).max(1e-9);
        let l2 = v2x.hypot(v2z).max(1e-9);
        let cross = (v1x * v2z - v1z * v2x) / (l1 * l2);
        let dot = ((v1x * v2x + v1z * v2z) / (l1 * l2)).clamp(-1.0, 1.0);
        let angle = cross.atan2(dot);
        let avg_seg = 0.5 * (l1 + l2);
        let curvature = angle / avg_seg.max(0.001);

        points.push(TrackPoint {
            x: round_decimals(curr_p.0, 3),
            y: round_decimals(curr_p.1, 3),
            z: round_decimals(curr_p.2, 3),
            tx: round_decimals(tx, 5),
            tz: round_decimals(tz, 5),
            curvature: round_decimals(curvature, 5),
            dist: round_decimals(cumulative_dist, 2),
        });
    }

    let last_dx = raw_points[0].0 - raw_points[total - 1].0;
    let last_dz = raw_points[0].2 - raw_points[total - 1].2;
    let total_length = round_decimals(cumulative_dist + last_dx.hypot(last_dz), 2);
    let max_y = raw_points.iter().map(|p| p.1).fold(f64::NEG_INFINITY, f64::max);
    let min_y = raw_points.iter().map(|p| p.1).fold(f64::INFINITY, f64::min);
    let elevation_drop = round_decimals(max_y - min_y, 2);

    (points, total_length, elevation_drop)
}

fn escape_json_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                out.push_str(&format!("\\u{:04x}", c as u32));
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn push_rivals_json(json: &mut String, rivals: &[AiRival]) {
    for (idx, r) in rivals.iter().enumerate() {
        if idx > 0 {
            json.push(',');
        }
        json.push_str(&format!(
            "{{\"id\":{},\"name\":{},\"color\":{},\"accent\":{},\"laneOffset\":{},\"skill\":{},\"driftStyle\":{},\"startIndex\":{}}}",
            escape_json_str(r.id),
            escape_json_str(r.name),
            escape_json_str(r.color),
            escape_json_str(r.accent),
            r.lane_offset,
            r.skill,
            r.drift_style,
            r.start_index
        ));
    }
}

fn build_track_json() -> String {
    let (points, total_length, elevation_drop) = build_touge_track_points(14);
    let mut json = String::with_capacity(points.len() * 96 + 1536);

    json.push_str("{\"name\":");
    json.push_str(&escape_json_str(TRACK_NAME));
    json.push_str(&format!(
        ",\"roadWidth\":{},\"totalLaps\":{},\"isLoop\":true,\"elevationDrop\":{},\"totalLength\":{},\"points\":[",
        ROAD_WIDTH, TOTAL_LAPS, elevation_drop, total_length
    ));

    for (idx, p) in points.iter().enumerate() {
        if idx > 0 {
            json.push(',');
        }
        json.push_str(&format!(
            "{{\"x\":{},\"y\":{},\"z\":{},\"tx\":{},\"tz\":{},\"curvature\":{},\"dist\":{}}}",
            p.x, p.y, p.z, p.tx, p.tz, p.curvature, p.dist
        ));
    }

    json.push_str("],\"rivals\":[");
    push_rivals_json(&mut json, &AI_RIVALS);
    json.push_str("],\"mfgRivals\":[");
    push_rivals_json(&mut json, &MFG_RIVALS);
    json.push_str("]}");
    json
}

fn serialize_leaderboard_entries(entries: &[LeaderboardEntry], pretty: bool) -> String {
    let mut out = String::with_capacity(entries.len() * 96 + 8);
    out.push('[');
    for (idx, e) in entries.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        if pretty {
            out.push_str(&format!(
                "\n  {{\n    \"driver\": {},\n    \"driftScore\": {},\n    \"raceTime\": {},\n    \"position\": {}\n  }}",
                escape_json_str(&e.driver),
                e.drift_score,
                e.race_time,
                e.position
            ));
        } else {
            out.push_str(&format!(
                "{{\"driver\":{},\"driftScore\":{},\"raceTime\":{},\"position\":{}}}",
                escape_json_str(&e.driver),
                e.drift_score,
                e.race_time,
                e.position
            ));
        }
    }
    if pretty && !entries.is_empty() {
        out.push('\n');
    }
    out.push(']');
    out
}

fn leaderboard_response_json(entries: &[LeaderboardEntry]) -> String {
    format!(
        "{{\"entries\":{}}}",
        serialize_leaderboard_entries(entries, false)
    )
}

// ============================================================================
// Minimal, Zero-Dependency JSON Parser (for leaderboard.json & POST payloads)
// ============================================================================

#[derive(Debug, Clone)]
#[allow(dead_code)]
enum JsonVal {
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<JsonVal>),
    Obj(HashMap<String, JsonVal>),
}

impl JsonVal {
    fn as_str(&self) -> Option<&str> {
        match self {
            JsonVal::Str(s) => Some(s),
            _ => None,
        }
    }

    fn as_f64(&self) -> Option<f64> {
        match self {
            JsonVal::Num(n) => Some(*n),
            JsonVal::Str(s) => s.trim().parse::<f64>().ok(),
            _ => None,
        }
    }

    fn as_obj(&self) -> Option<&HashMap<String, JsonVal>> {
        match self {
            JsonVal::Obj(m) => Some(m),
            _ => None,
        }
    }

    fn as_arr(&self) -> Option<&[JsonVal]> {
        match self {
            JsonVal::Arr(a) => Some(a),
            _ => None,
        }
    }
}

struct JsonParser<'a> {
    bytes: &'a [u8],
    pos: usize,
}

impl<'a> JsonParser<'a> {
    fn new(input: &'a str) -> Self {
        Self {
            bytes: input.as_bytes(),
            pos: 0,
        }
    }

    fn skip_ws(&mut self) {
        while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_whitespace() {
            self.pos += 1;
        }
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn parse(&mut self) -> Result<JsonVal, String> {
        let val = self.parse_value()?;
        self.skip_ws();
        if self.pos != self.bytes.len() {
            return Err("Trailing characters after JSON value".to_string());
        }
        Ok(val)
    }

    fn parse_value(&mut self) -> Result<JsonVal, String> {
        self.skip_ws();
        match self.peek() {
            Some(b'{') => self.parse_object(),
            Some(b'[') => self.parse_array(),
            Some(b'"') => self.parse_string().map(JsonVal::Str),
            Some(b't') => self.parse_literal(b"true", JsonVal::Bool(true)),
            Some(b'f') => self.parse_literal(b"false", JsonVal::Bool(false)),
            Some(b'n') => self.parse_literal(b"null", JsonVal::Null),
            Some(b'-') | Some(b'0'..=b'9') => self.parse_number(),
            Some(c) => Err(format!("Unexpected character '{}' at byte {}", c as char, self.pos)),
            None => Err("Unexpected end of JSON input".to_string()),
        }
    }

    fn parse_literal(&mut self, lit: &[u8], val: JsonVal) -> Result<JsonVal, String> {
        if self.bytes[self.pos..].starts_with(lit) {
            self.pos += lit.len();
            Ok(val)
        } else {
            Err(format!("Invalid literal at byte {}", self.pos))
        }
    }

    fn parse_number(&mut self) -> Result<JsonVal, String> {
        let start = self.pos;
        if self.peek() == Some(b'-') {
            self.pos += 1;
        }
        while let Some(b) = self.peek() {
            if b.is_ascii_digit() || matches!(b, b'.' | b'e' | b'E' | b'+' | b'-') {
                self.pos += 1;
            } else {
                break;
            }
        }
        let s = std::str::from_utf8(&self.bytes[start..self.pos])
            .map_err(|_| "Invalid UTF-8 in number".to_string())?;
        let n = s
            .parse::<f64>()
            .map_err(|_| format!("Invalid number '{}'", s))?;
        if !n.is_finite() {
            return Err("Non-finite number".to_string());
        }
        Ok(JsonVal::Num(n))
    }

    fn parse_string(&mut self) -> Result<String, String> {
        if self.peek() != Some(b'"') {
            return Err(format!("Expected '\"' at byte {}", self.pos));
        }
        self.pos += 1;
        let mut out = String::new();
        while self.pos < self.bytes.len() {
            let b = self.bytes[self.pos];
            if b == b'"' {
                self.pos += 1;
                return Ok(out);
            }
            if b == b'\\' {
                self.pos += 1;
                let esc = *self
                    .bytes
                    .get(self.pos)
                    .ok_or_else(|| "Unterminated string escape".to_string())?;
                self.pos += 1;
                match esc {
                    b'"' => out.push('"'),
                    b'\\' => out.push('\\'),
                    b'/' => out.push('/'),
                    b'b' => out.push('\u{0008}'),
                    b'f' => out.push('\u{000C}'),
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    b'u' => {
                        if self.pos + 4 > self.bytes.len() {
                            return Err("Incomplete unicode escape".to_string());
                        }
                        let hex = std::str::from_utf8(&self.bytes[self.pos..self.pos + 4])
                            .map_err(|_| "Invalid unicode escape".to_string())?;
                        let code = u32::from_str_radix(hex, 16)
                            .map_err(|_| "Invalid hex in unicode escape".to_string())?;
                        self.pos += 4;
                        if let Some(ch) = char::from_u32(code) {
                            out.push(ch);
                        }
                    }
                    _ => return Err(format!("Invalid escape '\\{}'", esc as char)),
                }
            } else {
                // Decode valid UTF-8 slice up to next quote or backslash
                let start = self.pos;
                while self.pos < self.bytes.len()
                    && self.bytes[self.pos] != b'"'
                    && self.bytes[self.pos] != b'\\'
                {
                    self.pos += 1;
                }
                let chunk = std::str::from_utf8(&self.bytes[start..self.pos])
                    .map_err(|_| "Invalid UTF-8 in string".to_string())?;
                out.push_str(chunk);
            }
        }
        Err("Unterminated JSON string".to_string())
    }

    fn parse_array(&mut self) -> Result<JsonVal, String> {
        self.pos += 1; // '['
        let mut items = Vec::new();
        self.skip_ws();
        if self.peek() == Some(b']') {
            self.pos += 1;
            return Ok(JsonVal::Arr(items));
        }
        loop {
            items.push(self.parse_value()?);
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b']') => {
                    self.pos += 1;
                    return Ok(JsonVal::Arr(items));
                }
                _ => return Err(format!("Expected ',' or ']' at byte {}", self.pos)),
            }
        }
    }

    fn parse_object(&mut self) -> Result<JsonVal, String> {
        self.pos += 1; // '{'
        let mut map = HashMap::new();
        self.skip_ws();
        if self.peek() == Some(b'}') {
            self.pos += 1;
            return Ok(JsonVal::Obj(map));
        }
        loop {
            self.skip_ws();
            let key = self.parse_string()?;
            self.skip_ws();
            if self.peek() != Some(b':') {
                return Err(format!("Expected ':' at byte {}", self.pos));
            }
            self.pos += 1;
            let val = self.parse_value()?;
            map.insert(key, val);
            self.skip_ws();
            match self.peek() {
                Some(b',') => self.pos += 1,
                Some(b'}') => {
                    self.pos += 1;
                    return Ok(JsonVal::Obj(map));
                }
                _ => return Err(format!("Expected ',' or '}}' at byte {}", self.pos)),
            }
        }
    }
}

fn entry_from_obj(obj: &HashMap<String, JsonVal>) -> Result<LeaderboardEntry, String> {
    let raw_driver = obj
        .get("driver")
        .and_then(|v| v.as_str())
        .unwrap_or("Takumi");
    let trimmed: String = raw_driver.chars().take(24).collect();
    let driver = trimmed.trim().to_string();
    let driver = if driver.is_empty() {
        "Takumi".to_string()
    } else {
        driver
    };

    let drift_score = obj
        .get("driftScore")
        .map(|v| v.as_f64().ok_or_else(|| "Invalid driftScore".to_string()))
        .transpose()?
        .unwrap_or(0.0)
        .floor()
        .max(0.0) as i64;

    let race_time_raw = obj
        .get("raceTime")
        .map(|v| v.as_f64().ok_or_else(|| "Invalid raceTime".to_string()))
        .transpose()?
        .unwrap_or(0.0)
        .max(0.0);
    let race_time = round_decimals(race_time_raw, 2);

    let position = obj
        .get("position")
        .map(|v| v.as_f64().ok_or_else(|| "Invalid position".to_string()))
        .transpose()?
        .unwrap_or(1.0)
        .floor()
        .clamp(1.0, 4.0) as i64;

    Ok(LeaderboardEntry {
        driver,
        drift_score,
        race_time,
        position,
    })
}

fn parse_leaderboard_post(body: &str) -> Result<LeaderboardEntry, String> {
    let val = JsonParser::new(body).parse()?;
    let obj = val
        .as_obj()
        .ok_or_else(|| "Payload must be a JSON object".to_string())?;
    entry_from_obj(obj)
}

fn load_leaderboard_from_disk(path: &Path) -> Vec<LeaderboardEntry> {
    let Ok(content) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let Ok(val) = JsonParser::new(&content).parse() else {
        return Vec::new();
    };
    let Some(arr) = val.as_arr() else {
        return Vec::new();
    };
    let mut entries = Vec::new();
    for item in arr {
        if let Some(obj) = item.as_obj() {
            if let Ok(entry) = entry_from_obj(obj) {
                entries.push(entry);
            }
        }
    }
    sort_and_trim_leaderboard(&mut entries);
    entries
}

fn sort_and_trim_leaderboard(entries: &mut Vec<LeaderboardEntry>) {
    entries.sort_by(|a, b| {
        b.drift_score.cmp(&a.drift_score).then_with(|| {
            a.race_time
                .partial_cmp(&b.race_time)
                .unwrap_or(std::cmp::Ordering::Equal)
        })
    });
    entries.truncate(10);
}

fn save_leaderboard_to_disk(path: &Path, entries: &[LeaderboardEntry]) {
    let payload = serialize_leaderboard_entries(entries, true);
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            let _ = fs::create_dir_all(parent);
        }
    }
    let _ = fs::write(path, payload);
}

// ============================================================================
// HTTP/1.1 Request Handling & Safe Static File Serving
// ============================================================================

fn content_type_for_path(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

/// Resolve only `index.html` or files strictly inside `<base_dir>/static/`.
fn resolve_static_file(base_dir: &Path, req_path: &str) -> Option<PathBuf> {
    if req_path == "/" || req_path == "/index.html" {
        let p = base_dir.join("index.html");
        return p.is_file().then_some(p);
    }

    let rel = req_path.strip_prefix("/static/")?;
    if rel.is_empty() || rel.contains('\0') {
        return None;
    }

    let mut clean = PathBuf::new();
    for comp in Path::new(rel).components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            _ => return None, // Reject '..', '/', prefix, or '.' traversal
        }
    }

    let static_root = fs::canonicalize(base_dir.join("static")).ok()?;
    let target = fs::canonicalize(static_root.join(clean)).ok()?;
    if target.starts_with(&static_root) && target.is_file() {
        Some(target)
    } else {
        None
    }
}

fn write_response(
    stream: &mut TcpStream,
    status: u16,
    reason: &str,
    content_type: &str,
    cache_control: &str,
    body: &[u8],
    head_only: bool,
) {
    let header = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: {}\r\nConnection: close\r\n\r\n",
        status,
        reason,
        content_type,
        body.len(),
        cache_control
    );
    let _ = stream.write_all(header.as_bytes());
    if !head_only {
        let _ = stream.write_all(body);
    }
    let _ = stream.flush();
}

fn handle_client(mut stream: TcpStream, state: Arc<AppState>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(10)));

    let peer = stream
        .peer_addr()
        .map(|a| a.to_string())
        .unwrap_or_else(|_| "unknown".to_string());

    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    // Read HTTP request line
    let mut request_line = String::new();
    match reader.read_line(&mut request_line) {
        Ok(0) | Err(_) => return,
        Ok(_) => {}
    }

    let mut parts = request_line.trim_end().split_whitespace();
    let Some(method) = parts.next() else {
        return;
    };
    let Some(raw_target) = parts.next() else {
        return;
    };

    // Strip query string from request target
    let path = raw_target.split('?').next().unwrap_or("/");

    // Read headers
    let mut content_length: usize = 0;
    loop {
        let mut line = String::new();
        match reader.read_line(&mut line) {
            Ok(0) | Err(_) => break,
            Ok(_) => {
                let trimmed = line.trim_end();
                if trimmed.is_empty() {
                    break;
                }
                if let Some((k, v)) = trimmed.split_once(':') {
                    if k.eq_ignore_ascii_case("content-length") {
                        if let Ok(len) = v.trim().parse::<usize>() {
                            content_length = len.min(MAX_POST_BODY);
                        }
                    }
                }
            }
        }
    }

    let head_only = method == "HEAD";
    let status_code: u16;

    match (method, path) {
        ("GET" | "HEAD", "/api/track") => {
            status_code = 200;
            write_response(
                &mut stream,
                200,
                "OK",
                "application/json; charset=utf-8",
                "no-store",
                state.track_json.as_bytes(),
                head_only,
            );
        }
        ("GET" | "HEAD", "/api/leaderboard") => {
            let body = {
                let entries = state.leaderboard.lock().unwrap();
                leaderboard_response_json(&entries)
            };
            status_code = 200;
            write_response(
                &mut stream,
                200,
                "OK",
                "application/json; charset=utf-8",
                "no-store",
                body.as_bytes(),
                head_only,
            );
        }
        ("GET" | "HEAD", "/api/health") => {
            let body = format!(
                "{{\"status\":\"ok\",\"track\":{},\"backend\":\"rust\"}}",
                escape_json_str(TRACK_NAME)
            );
            status_code = 200;
            write_response(
                &mut stream,
                200,
                "OK",
                "application/json; charset=utf-8",
                "no-store",
                body.as_bytes(),
                head_only,
            );
        }
        ("POST", "/api/leaderboard") => {
            let mut buf = vec![0u8; content_length];
            if reader.read_exact(&mut buf).is_err() {
                status_code = 400;
                write_response(
                    &mut stream,
                    400,
                    "Bad Request",
                    "application/json; charset=utf-8",
                    "no-store",
                    b"{\"error\":\"Incomplete request body\"}",
                    false,
                );
            } else {
                let body_str = String::from_utf8_lossy(&buf);
                match parse_leaderboard_post(&body_str) {
                    Ok(entry) => {
                        let resp_body = {
                            let mut entries = state.leaderboard.lock().unwrap();
                            entries.push(entry);
                            sort_and_trim_leaderboard(&mut entries);
                            save_leaderboard_to_disk(&state.leaderboard_path, &entries);
                            leaderboard_response_json(&entries)
                        };
                        status_code = 201;
                        write_response(
                            &mut stream,
                            201,
                            "Created",
                            "application/json; charset=utf-8",
                            "no-store",
                            resp_body.as_bytes(),
                            false,
                        );
                    }
                    Err(err) => {
                        status_code = 400;
                        let body = format!("{{\"error\":{}}}", escape_json_str(&err));
                        write_response(
                            &mut stream,
                            400,
                            "Bad Request",
                            "application/json; charset=utf-8",
                            "no-store",
                            body.as_bytes(),
                            false,
                        );
                    }
                }
            }
        }
        ("GET" | "HEAD", _) => {
            if let Some(file_path) = resolve_static_file(&state.base_dir, path) {
                match fs::read(&file_path) {
                    Ok(bytes) => {
                        let ctype = content_type_for_path(&file_path);
                        let cache = if path.starts_with("/static/vendor/") {
                            "public, max-age=86400"
                        } else {
                            "no-cache"
                        };
                        status_code = 200;
                        write_response(&mut stream, 200, "OK", ctype, cache, &bytes, head_only);
                    }
                    Err(_) => {
                        status_code = 500;
                        write_response(
                            &mut stream,
                            500,
                            "Internal Server Error",
                            "text/plain; charset=utf-8",
                            "no-store",
                            b"Failed to read file",
                            head_only,
                        );
                    }
                }
            } else {
                status_code = 404;
                write_response(
                    &mut stream,
                    404,
                    "Not Found",
                    "application/json; charset=utf-8",
                    "no-store",
                    b"{\"error\":\"Not found\"}",
                    head_only,
                );
            }
        }
        _ => {
            status_code = 405;
            write_response(
                &mut stream,
                405,
                "Method Not Allowed",
                "application/json; charset=utf-8",
                "no-store",
                b"{\"error\":\"Method not allowed\"}",
                false,
            );
        }
    }

    eprintln!("[HTTP] {} - \"{} {}\" {}", peer, method, path, status_code);
}

fn find_base_dir() -> PathBuf {
    let cwd = env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    if cwd.join("index.html").is_file() {
        return cwd;
    }
    if let Ok(exe) = env::current_exe() {
        for ancestor in exe.ancestors().skip(1) {
            if ancestor.join("index.html").is_file() {
                return ancestor.to_path_buf();
            }
        }
    }
    cwd
}

fn main() {
    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .or_else(|| env::args().nth(1).and_then(|s| s.parse().ok()))
        .unwrap_or(8000);

    let base_dir = find_base_dir();
    let leaderboard_path = env::var("LEADERBOARD_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| base_dir.join("leaderboard.json"));

    let initial_entries = load_leaderboard_from_disk(&leaderboard_path);
    let track_json = build_track_json();

    let state = Arc::new(AppState {
        base_dir,
        track_json,
        leaderboard_path,
        leaderboard: Mutex::new(initial_entries),
    });

    let addr = format!("0.0.0.0:{}", port);
    let listener = TcpListener::bind(&addr).unwrap_or_else(|err| {
        eprintln!("Failed to bind {}: {}", addr, err);
        std::process::exit(1);
    });

    println!("Akina Touge Drift Rust server running at http://localhost:{}", port);

    for incoming in listener.incoming() {
        match incoming {
            Ok(stream) => {
                let st = Arc::clone(&state);
                thread::spawn(move || handle_client(stream, st));
            }
            Err(err) => {
                eprintln!("[HTTP] Accept error: {}", err);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn track_spline_matches_expected_geometry() {
        let (points, total_len, elevation_drop) = build_touge_track_points(14);
        assert_eq!(points.len(), 28 * 14);
        assert!((total_len - 3592.5).abs() < 4.0, "total_len was {}", total_len);
        assert!((elevation_drop - 118.4).abs() < 1.0, "elevation_drop was {}", elevation_drop);
        let max_curv = points
            .iter()
            .map(|p| p.curvature.abs())
            .fold(0.0_f64, f64::max);
        assert!(max_curv > 0.025 && max_curv < 0.038, "max_curv was {}", max_curv);
    }

    #[test]
    fn track_json_is_valid_json() {
        let json = build_track_json();
        let parsed = JsonParser::new(&json).parse().expect("valid track json");
        let obj = parsed.as_obj().unwrap();
        assert_eq!(obj.get("name").and_then(|v| v.as_str()), Some(TRACK_NAME));
        assert_eq!(obj.get("points").and_then(|v| v.as_arr()).unwrap().len(), 392);
        assert_eq!(obj.get("rivals").and_then(|v| v.as_arr()).unwrap().len(), 3);
        assert_eq!(obj.get("mfgRivals").and_then(|v| v.as_arr()).unwrap().len(), 3);
    }

    #[test]
    fn leaderboard_post_parses_and_clamps() {
        let body = r#"{"driver":"  Keisuke \u3088  ","driftScore":9450,"raceTime":118.456,"position":9}"#;
        let e = parse_leaderboard_post(body).expect("parse post");
        assert_eq!(e.driver, "Keisuke よ");
        assert_eq!(e.drift_score, 9450);
        assert_eq!(e.race_time, 118.46);
        assert_eq!(e.position, 4);
    }

    #[test]
    fn leaderboard_sorts_by_score_desc_then_time_asc() {
        let mut entries = vec![
            LeaderboardEntry { driver: "A".into(), drift_score: 5000, race_time: 120.0, position: 2 },
            LeaderboardEntry { driver: "B".into(), drift_score: 8000, race_time: 130.0, position: 1 },
            LeaderboardEntry { driver: "C".into(), drift_score: 8000, race_time: 115.5, position: 1 },
        ];
        sort_and_trim_leaderboard(&mut entries);
        assert_eq!(entries[0].driver, "C");
        assert_eq!(entries[1].driver, "B");
        assert_eq!(entries[2].driver, "A");
    }

    #[test]
    fn static_file_blocks_traversal_and_source_files() {
        let base = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        assert!(resolve_static_file(&base, "/").is_some());
        assert!(resolve_static_file(&base, "/static/game.js").is_some());
        assert!(resolve_static_file(&base, "/static/../Cargo.toml").is_none());
        assert!(resolve_static_file(&base, "/Cargo.toml").is_none());
        assert!(resolve_static_file(&base, "/src/main.rs").is_none());
        assert!(resolve_static_file(&base, "/leaderboard.json").is_none());
    }
}
