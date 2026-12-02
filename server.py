#!/usr/bin/env python3
"""Initial D Touge Drift - Python HTTP Server & Track/Leaderboard API."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
import sys
import threading
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
LEADERBOARD_FILE = Path(os.environ.get("LEADERBOARD_PATH", str(BASE_DIR / "leaderboard.json")))
LEADERBOARD_LOCK = threading.Lock()

# Control points (x, z, elevation_y) forming a winding Mount Akina-inspired
# closed-loop touge course with fast sweepers and consecutive hairpin switchbacks.
CONTROL_POINTS = [
    # Start/Finish straight heading +Z
    (0.0, 0.0, 0.0),
    (0.0, 95.0, -1.0),
    # Sweeping right entry
    (38.0, 175.0, -3.0),
    (115.0, 215.0, -5.0),
    # Hairpin 1 (sharp right switchback)
    (180.0, 250.0, -7.5),
    (170.0, 315.0, -10.0),
    (95.0, 325.0, -12.0),
    # Hairpin 2 (sharp left switchback)
    (25.0, 345.0, -14.0),
    (20.0, 415.0, -16.0),
    (105.0, 440.0, -17.5),
    # Hairpin 3 (classic Akina tight right)
    (185.0, 465.0, -19.0),
    (195.0, 535.0, -20.5),
    (110.0, 565.0, -21.0),
    # Hairpin 4 (sweeping left turn into valley)
    (15.0, 575.0, -20.5),
    (-60.0, 530.0, -19.0),
    (-95.0, 455.0, -17.0),
    # Fast S-curves climbing back along the mountain ridge
    (-155.0, 385.0, -14.5),
    (-115.0, 295.0, -11.5),
    (-170.0, 215.0, -8.5),
    (-130.0, 125.0, -5.5),
    # Final sweeping left-right chicane onto the start straight
    (-165.0, 35.0, -3.0),
    (-115.0, -55.0, -1.5),
    (-40.0, -75.0, -0.5),
]

AI_RIVALS = [
    {
        "id": "r32",
        "name": "Nakazato (GT-R R32)",
        "color": "#5a6578",
        "accent": "#11141c",
        "laneOffset": -3.8,
        "skill": 0.96,
        "driftStyle": 0.25,
        "startIndex": 4,
    },
    {
        "id": "fd3s",
        "name": "Keisuke (RX-7 FD)",
        "color": "#f7c600",
        "accent": "#181a20",
        "laneOffset": 3.8,
        "skill": 0.99,
        "driftStyle": 0.85,
        "startIndex": 6,
    },
    {
        "id": "fc3s",
        "name": "Ryosuke (RX-7 FC)",
        "color": "#eef3fa",
        "accent": "#1a1e28",
        "laneOffset": -3.8,
        "skill": 1.02,
        "driftStyle": 0.72,
        "startIndex": 8,
    },
]


def catmull_rom(p0, p1, p2, p3, t):
    """Interpolate one coordinate using centripetal-like Catmull-Rom spline."""
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def build_touge_track(samples_per_segment=16):
    """Generate dense spline points, tangents, curvature, and arc lengths."""
    n = len(CONTROL_POINTS)
    raw_points = []
    for i in range(n):
        p0 = CONTROL_POINTS[(i - 1) % n]
        p1 = CONTROL_POINTS[i]
        p2 = CONTROL_POINTS[(i + 1) % n]
        p3 = CONTROL_POINTS[(i + 2) % n]
        for s in range(samples_per_segment):
            t = s / samples_per_segment
            x = catmull_rom(p0[0], p1[0], p2[0], p3[0], t)
            z = catmull_rom(p0[1], p1[1], p2[1], p3[1], t)
            y = catmull_rom(p0[2], p1[2], p2[2], p3[2], t)
            raw_points.append((x, y, z))

    total = len(raw_points)
    points = []
    cumulative_dist = 0.0

    for i in range(total):
        prev_p = raw_points[(i - 1) % total]
        curr_p = raw_points[i]
        next_p = raw_points[(i + 1) % total]

        if i > 0:
            dx_s = curr_p[0] - prev_p[0]
            dz_s = curr_p[2] - prev_p[2]
            cumulative_dist += math.hypot(dx_s, dz_s)

        # Horizontal tangent
        tx = next_p[0] - prev_p[0]
        tz = next_p[2] - prev_p[2]
        t_len = math.hypot(tx, tz) or 1.0
        tx /= t_len
        tz /= t_len

        # Signed curvature via heading change between incoming and outgoing segments
        v1x, v1z = curr_p[0] - prev_p[0], curr_p[2] - prev_p[2]
        v2x, v2z = next_p[0] - curr_p[0], next_p[2] - curr_p[2]
        l1 = math.hypot(v1x, v1z) or 1.0
        l2 = math.hypot(v2x, v2z) or 1.0
        cross = (v1x * v2z - v1z * v2x) / (l1 * l2)
        dot = max(-1.0, min(1.0, (v1x * v2x + v1z * v2z) / (l1 * l2)))
        angle = math.atan2(cross, dot)
        avg_seg = 0.5 * (l1 + l2)
        curvature = angle / max(avg_seg, 0.001)

        points.append(
            {
                "x": round(curr_p[0], 3),
                "y": round(curr_p[1], 3),
                "z": round(curr_p[2], 3),
                "tx": round(tx, 5),
                "tz": round(tz, 5),
                "curvature": round(curvature, 5),
                "dist": round(cumulative_dist, 2),
            }
        )

    last_dx = raw_points[0][0] - raw_points[-1][0]
    last_dz = raw_points[0][2] - raw_points[-1][2]
    total_length = round(cumulative_dist + math.hypot(last_dx, last_dz), 2)

    return {
        "name": "Mount Akina Touge Pass",
        "roadWidth": 22.0,
        "totalLaps": 3,
        "totalLength": total_length,
        "points": points,
        "rivals": AI_RIVALS,
    }


TRACK_DATA = build_touge_track()


def _read_leaderboard_unlocked():
    if not LEADERBOARD_FILE.exists():
        return []
    try:
        with LEADERBOARD_FILE.open("r", encoding="utf-8") as fh:
            data = json.load(fh)
            return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def load_leaderboard():
    with LEADERBOARD_LOCK:
        return _read_leaderboard_unlocked()


def save_leaderboard_entry(entry):
    with LEADERBOARD_LOCK:
        entries = _read_leaderboard_unlocked()
        entries.append(entry)
        entries.sort(key=lambda e: (-e.get("driftScore", 0), e.get("raceTime", 9999.0)))
        entries = entries[:10]
        LEADERBOARD_FILE.parent.mkdir(parents=True, exist_ok=True)
        with LEADERBOARD_FILE.open("w", encoding="utf-8") as fh:
            json.dump(entries, fh, indent=2)
        return entries


class DriftGameHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/track":
            self._send_json(TRACK_DATA)
            return
        if parsed.path == "/api/leaderboard":
            self._send_json({"entries": load_leaderboard()})
            return
        if parsed.path == "/api/health":
            self._send_json({"status": "ok", "track": TRACK_DATA["name"], "backend": "python"})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/leaderboard":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 8192))
                payload = json.loads(raw.decode("utf-8"))
                driver = str(payload.get("driver", "Takumi"))[:24].strip() or "Takumi"
                drift_score = max(0, int(payload.get("driftScore", 0)))
                race_time = max(0.0, round(float(payload.get("raceTime", 0.0)), 2))
                position = max(1, min(4, int(payload.get("position", 1))))
                entries = save_leaderboard_entry(
                    {
                        "driver": driver,
                        "driftScore": drift_score,
                        "raceTime": race_time,
                        "position": position,
                    }
                )
                self._send_json({"entries": entries}, status=201)
            except (ValueError, TypeError, json.JSONDecodeError) as exc:
                self._send_json({"error": str(exc)}, status=400)
            return
        self._send_json({"error": "Not found"}, status=404)

    def log_message(self, format, *args):
        sys.stderr.write(f"[HTTP] {self.address_string()} - {format % args}\n")


def run():
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8000))
    server = ThreadingHTTPServer(("0.0.0.0", port), DriftGameHandler)
    print(f"Initial D Touge Drift server running at http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
