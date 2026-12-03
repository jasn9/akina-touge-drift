import * as THREE from './vendor/three.module.min.js';
import { RGBELoader } from './vendor/RGBELoader.js';
import { EffectComposer } from './vendor/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/postprocessing/OutputPass.js';
import { createInitialDCar, createTrafficCar, preloadCarAssets } from './cars.js';
import { TougeAudio } from './audio.js';

// ============================================================================
// Akina Pursuit — Real GLB Exotic Supercars, Poly Haven HDRI/PBR & Touge Icons
// ============================================================================

const CONTAINER = document.getElementById('game-container');
const HUD = document.getElementById('hud');
const OVERLAY = document.getElementById('overlay');
const START_BTN = document.getElementById('start-btn');
const DRIVER_INPUT = document.getElementById('driver-name');

const HUD_POS = document.getElementById('hud-pos');
const HUD_LAP = document.getElementById('hud-lap');
const HUD_GRADE_PILL = document.getElementById('hud-grade-pill');
const HUD_GRADE_LBL = document.getElementById('hud-grade-lbl');
const HUD_GRADE = document.getElementById('hud-grade');
const HUD_TIME = document.getElementById('hud-time');
const HUD_TOTAL_DRIFT = document.getElementById('hud-total-drift');
const HUD_SPEED = document.getElementById('hud-speed');
const HUD_RPM = document.getElementById('hud-rpm');
const HUD_GEAR = document.getElementById('hud-gear');
const BAR_THROTTLE = document.getElementById('bar-throttle');
const BAR_BRAKE = document.getElementById('bar-brake');
const BAR_DRIFT = document.getElementById('bar-drift');
const BAR_NOS = document.getElementById('bar-nos');
const DRIFT_BANNER = document.getElementById('drift-banner');
const DRIFT_MULT = document.getElementById('drift-mult');
const DRIFT_COMBO = document.getElementById('drift-combo');
const DRIFT_ANGLE = document.getElementById('drift-angle');
const ACTION_PILL = document.getElementById('action-pill');
const ACTION_PILL_TEXT = document.getElementById('action-pill-text');
const ACTION_PILL_BONUS = document.getElementById('action-pill-bonus');
const STANDINGS_EL = document.getElementById('standings');
const MINIMAP_CANVAS = document.getElementById('minimap');
const MINIMAP_CTX = MINIMAP_CANVAS.getContext('2d');
const MINIMAP_LABEL = document.getElementById('minimap-label');
const TACH_CANVAS = document.getElementById('tach-canvas');
const TACH_CTX = TACH_CANVAS ? TACH_CANVAS.getContext('2d') : null;
const SPEED_CANVAS = document.getElementById('speed-lines');
const SPEED_CTX = SPEED_CANVAS ? SPEED_CANVAS.getContext('2d') : null;
const NOS_VIGNETTE = document.getElementById('nos-vignette');
const LEADERBOARD_EL = document.getElementById('leaderboard-list');
const FINISH_SUMMARY = document.getElementById('finish-summary');
const OVERLAY_TITLE = document.getElementById('overlay-title');
const OVERLAY_SUBTITLE = document.getElementById('overlay-subtitle');
const SUM_POS = document.getElementById('sum-pos');
const SUM_TIME = document.getElementById('sum-time');
const SUM_DRIFT = document.getElementById('sum-drift');
const OVERLAY_BADGE = document.getElementById('overlay-badge');
const INTRO_COUNTDOWN = document.getElementById('intro-countdown');
const INTRO_SUB = document.getElementById('intro-sub');
const INTRO_NUM = document.getElementById('intro-num');
const FINISH_BANNER = document.getElementById('finish-banner');
const FINISH_BANNER_POS = document.getElementById('finish-banner-pos');
const FINISH_BANNER_SUB = document.getElementById('finish-banner-sub');
const FINISH_DASHBOARD = document.getElementById('finish-dashboard');
const DASH_POS_TITLE = document.getElementById('dash-pos-title');
const DASH_CAR_SUBTITLE = document.getElementById('dash-car-subtitle');
const DASH_RANK_BADGE = document.getElementById('dash-rank-badge');
const DASH_TIME = document.getElementById('dash-time');
const DASH_SCORE = document.getElementById('dash-score');
const DASH_TOP_SPEED = document.getElementById('dash-top-speed');
const DASH_NEAR_MISSES = document.getElementById('dash-near-misses');
const DASH_STANDINGS = document.getElementById('dash-standings');
const DASH_LEADERBOARD = document.getElementById('dash-leaderboard');
const BTN_DASH_REPLAY = document.getElementById('btn-dash-replay');
const BTN_DASH_MENU = document.getElementById('btn-dash-menu');
const CAR_BUTTONS = Array.from(document.querySelectorAll('#car-selector .car-btn'));
const BTN_THEME_DAY = document.getElementById('btn-theme-day');
const BTN_THEME_SUNSET = document.getElementById('btn-theme-sunset');
const BTN_THEME_NIGHT = document.getElementById('btn-theme-night');
const BTN_SURFACE = document.getElementById('btn-surface-toggle');
const BTN_PURSUIT = document.getElementById('btn-pursuit-toggle');
const SECTOR_ALERT = document.getElementById('sector-alert');
const SECTOR_ALERT_TAG = document.getElementById('sector-alert-tag');
const SECTOR_ALERT_TEXT = document.getElementById('sector-alert-text');
const SHIFT_LED_ELS = Array.from(document.querySelectorAll('#shift-leds span'));
const TIRE_ELS = {
  fl: document.getElementById('tire-fl'),
  fr: document.getElementById('tire-fr'),
  rl: document.getElementById('tire-rl'),
  rr: document.getElementById('tire-rr'),
};
const BTN_CAM = document.getElementById('btn-cam');
const CAMERA_LABELS = ['CHASE', 'SIM', 'HOOD', 'WIDE'];

// Unified Hot Pursuit Exotics (2 Distinct Real High-Poly Draco GLBs!) + Initial D × MF Ghost Roster
const CAR_ROSTER = {
  f458_red:     { id: 'f458_red',     label: '458 Italia GT',     driver: 'Seacrest',   series: 'exotic',   color: '#b82e38', hoodHex: 0xb82e38, stripeHex: 0xd8b272, speedMult: 1.07, agilityMult: 1.05, gripMult: 1.06, rivalName: '458 Italia GT',             skill: 1.03, driftStyle: 0.65 },
  apex_silver:  { id: 'apex_silver',  label: 'Apex V10 Coupe',    driver: 'Valkyrie',   series: 'exotic',   color: '#c2ccd8', hoodHex: 0xc2ccd8, stripeHex: 0xc96d74, speedMult: 1.08, agilityMult: 1.06, gripMult: 1.07, rivalName: 'Apex V10 Coupe',            skill: 1.04, driftStyle: 0.56 },
  apex_cobalt:  { id: 'apex_cobalt',  label: 'Apex GT-R Aero',    driver: 'Horizon',    series: 'exotic',   color: '#2a5c9e', hoodHex: 0x2a5c9e, stripeHex: 0xd8b272, speedMult: 1.08, agilityMult: 1.07, gripMult: 1.08, rivalName: 'Apex GT-R Aero',            skill: 1.05, driftStyle: 0.60 },
  apex_gold:    { id: 'apex_gold',    label: 'Apex Solar GT',     driver: 'Solstice',   series: 'exotic',   color: '#c99c3c', hoodHex: 0xc99c3c, stripeHex: 0x1c212b, speedMult: 1.07, agilityMult: 1.06, gripMult: 1.06, rivalName: 'Apex Solar GT',             skill: 1.02, driftStyle: 0.64 },
  apex_emerald: { id: 'apex_emerald', label: 'Apex Emerald GT3',  driver: 'Verde',      series: 'exotic',   color: '#256b54', hoodHex: 0x256b54, stripeHex: 0xd8b272, speedMult: 1.07, agilityMult: 1.06, gripMult: 1.07, rivalName: 'Apex Emerald GT3',          skill: 1.03, driftStyle: 0.58 },
  apex_crimson: { id: 'apex_crimson', label: 'Apex Crimson GT',   driver: 'Monza',      series: 'exotic',   color: '#9e2432', hoodHex: 0x9e2432, stripeHex: 0xe6eaf0, speedMult: 1.07, agilityMult: 1.05, gripMult: 1.06, rivalName: 'Apex Crimson GT',           skill: 1.01, driftStyle: 0.62 },
  f458_white:   { id: 'f458_white',   label: '458 Speciale',      driver: 'Veloce',     series: 'exotic',   color: '#e6eaf0', hoodHex: 0xe6eaf0, stripeHex: 0xc96d74, speedMult: 1.08, agilityMult: 1.06, gripMult: 1.05, rivalName: '458 Speciale',              skill: 1.04, driftStyle: 0.68 },
  f458_blue:    { id: 'f458_blue',    label: '458 Alpine GT3',    driver: 'Corsa',      series: 'exotic',   color: '#3466a8', hoodHex: 0x3466a8, stripeHex: 0xe6eaf0, speedMult: 1.06, agilityMult: 1.07, gripMult: 1.07, rivalName: '458 Alpine GT3',            skill: 1.02, driftStyle: 0.62 },
  f458_silver:  { id: 'f458_silver',  label: '458 Carbon Silver', driver: 'Apex',       series: 'exotic',   color: '#b4bec9', hoodHex: 0xb4bec9, stripeHex: 0xc96d74, speedMult: 1.06, agilityMult: 1.05, gripMult: 1.06, rivalName: '458 Carbon Silver',         skill: 1.01, driftStyle: 0.58 },
  police_458:   { id: 'police_458',   label: 'SCPD Interceptor',  driver: 'Officer 01', series: 'exotic',   color: '#3888f0', hoodHex: 0x1c212b, stripeHex: 0x3888f0, speedMult: 1.08, agilityMult: 1.05, gripMult: 1.08, rivalName: 'SCPD 458 Interceptor',      skill: 1.05, driftStyle: 0.45, isPolice: true },
  ae86:         { id: 'ae86',         label: 'AE86 Trueno',       driver: 'Takumi',     series: 'initiald', color: '#e4e8ee', hoodHex: 0xe4e8ee, stripeHex: 0xc96d74, speedMult: 1.01, agilityMult: 1.06, gripMult: 1.04, rivalName: 'Takumi (AE86 Trueno)',      skill: 1.00, driftStyle: 0.85 },
  gt86:         { id: 'gt86',         label: '#86 GT86',          driver: 'Kanata',     series: 'mfg',      color: '#b3343e', hoodHex: 0xb3343e, stripeHex: 0xd8b272, speedMult: 1.02, agilityMult: 1.07, gripMult: 1.06, rivalName: 'Kanata (#86 GT86)',         skill: 1.01, driftStyle: 0.72 },
  fd3s:         { id: 'fd3s',         label: 'RX-7 FD3S',         driver: 'Keisuke',    series: 'initiald', color: '#deb94f', hoodHex: 0xdeb94f, stripeHex: 0x262c36, speedMult: 1.04, agilityMult: 1.04, gripMult: 1.01, rivalName: 'Keisuke (RX-7 FD)',         skill: 1.00, driftStyle: 0.86 },
  r35:          { id: 'r35',          label: '#9 GT-R NISMO',     driver: 'Shun Aiba',  series: 'mfg',      color: '#d8dde6', hoodHex: 0xe4e8ee, stripeHex: 0xc96d74, speedMult: 1.06, agilityMult: 1.00, gripMult: 1.05, rivalName: '#9 Shun Aiba (GT-R NISMO)', skill: 1.01, driftStyle: 0.30 },
  fc3s:         { id: 'fc3s',         label: 'RX-7 FC3S',         driver: 'Ryosuke',    series: 'initiald', color: '#d2dae4', hoodHex: 0xe4e8ef, stripeHex: 0xc96d74, speedMult: 1.03, agilityMult: 1.03, gripMult: 1.02, rivalName: 'Ryosuke (RX-7 FC)',         skill: 1.02, driftStyle: 0.72 },
  a110:         { id: 'a110',         label: '#4 Alpine A110',    driver: 'Sawatari',   series: 'mfg',      color: '#4278b8', hoodHex: 0x4278b8, stripeHex: 0xe4e8ee, speedMult: 1.03, agilityMult: 1.07, gripMult: 1.04, rivalName: '#4 Sawatari (Alpine A110)', skill: 1.01, driftStyle: 0.78 },
  r32:          { id: 'r32',          label: 'GT-R R32',          driver: 'Nakazato',   series: 'initiald', color: '#49576d', hoodHex: 0x354052, stripeHex: 0xd8b272, speedMult: 1.04, agilityMult: 0.99, gripMult: 1.07, rivalName: 'Nakazato (GT-R R32)',       skill: 0.98, driftStyle: 0.25 },
  cayman:       { id: 'cayman',       label: '#12 718 Cayman',    driver: 'Beckenbauer',series: 'mfg',      color: '#b8c2ce', hoodHex: 0xb8c2ce, stripeHex: 0xd8b272, speedMult: 1.05, agilityMult: 1.04, gripMult: 1.05, rivalName: '#12 Beckenbauer (Cayman)',  skill: 1.03, driftStyle: 0.56 },
};
const DEFAULT_DRIVER_NAMES = new Set(Object.values(CAR_ROSTER).map((c) => c.driver));

// Effective gravitational acceleration along mountain slopes (m/s² in game scale)
const GRAVITY_ACCEL = 58.0;

// ---- Input State ----
const keys = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  drift: false,
  nos: false,
};

let cameraMode = 0; // 0: Chase, 1: 3D Sim Cockpit, 2: Hood, 3: Wide Drift
let soundEnabled = true;
let policeEnabled = true;        // Active SCPD Police Interceptor pursuit toggle!
let roadSurface = 'dry';         // 'dry' | 'damp' (After-Rain Glossy Reflections + Drizzle + Water Spray!)
let selectedCarId = 'f458_red';  // Default hero car: real High-Poly Draco Ferrari 458 Italia GLB!
let gameMode = 'exotic';         // Derived audio engine profile ('exotic', 'initiald', or 'mfg')
let skyTheme = 'day';            // 'day', 'sunset', or 'night'
let envCtrl = null;              // Dynamic HDRI, PBR, reverb & mist controller returned by buildEnvironment
let composer = null;             // Three.js EffectComposer (Selective HDR Bloom + ACES OutputPass)
let bloomPass = null;
let cockpitRig = null;           // Interactive 3D motorsport driver cockpit
let cockpitSteerSmooth = 0;
let cockpitPrevSpeed = 0;
let actionPillTimer = 0;
let actionPillLabel = '';
let actionPillSub = '';
let playerMaxKmh = 0;
let playerNearMisses = 0;
let introTimer = 0;
let finishCinematicTimer = 0;
let finishData = null;
let camDriftLag = 0;
let camShiftKick = 0;
let prevPlayerGear = 1;
let apexClipCooldown = 0;

const audio = new TougeAudio();

// ---- Helper Math ----
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th'][n - 1] || `${n}th`;
}

// ---- Track Helper (Supports Open-Path Mount Akina Downhill & Uphill + Gravity Grades) ----
class TougeTrack {
  constructor(data) {
    this.name = data.name;
    this.roadWidth = data.roadWidth;
    this.halfWidth = data.roadWidth * 0.5;
    this.isLoop = data.isLoop !== false;
    this.totalLaps = this.isLoop ? (data.totalLaps || 2) : 1;
    this.elevationDrop = data.elevationDrop || 0;
    this.rivals = data.rivals || [];
    this.mfgRivals = data.mfgRivals || [];
    this.basePoints = data.points;
    this.direction = 'downhill';

    this.setDirection('downhill');
  }

  // Classify track index into Mountain Sector:
  // Sector 1: Uphill Climb (0..38%), Sector 2: Summit Ridge / MFG Death Area (38..54%), Sector 3: Downhill Hairpins (54..100%)
  getSector(idx) {
    const frac = ((idx % this.n) + this.n) % this.n / Math.max(1, this.n);
    if (frac < 0.39) return 1;
    if (frac < 0.54) return 2;
    return 3;
  }

  // Switch active racing direction between 'downhill' (Summit -> Valley) and 'uphill' (Valley -> Summit)
  setDirection(mode = 'downhill') {
    this.direction = mode === 'uphill' ? 'uphill' : 'downhill';
    const src = this.basePoints;
    const n = src.length;
    this.n = n;

    if (this.direction === 'downhill') {
      this.points = src.map((p) => ({ ...p }));
    } else {
      // Reverse point order, flip tangents & curvature, and recompute cumulative distance from Valley -> Summit
      const rev = [];
      let cumDist = 0;
      for (let i = 0; i < n; i++) {
        const s = src[n - 1 - i];
        if (i > 0) {
          const prev = src[n - i];
          cumDist += Math.hypot(s.x - prev.x, s.z - prev.z);
        }
        rev.push({
          x: s.x,
          y: s.y,
          z: s.z,
          tx: -s.tx,
          tz: -s.tz,
          curvature: -s.curvature,
          dist: cumDist,
        });
      }
      this.points = rev;
    }

    // Precompute bounds, segment lengths, exact slope grades (dy / ds), and banked corner camber
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    this.segLengths = new Float32Array(n);
    this.grades = new Float32Array(n);
    this.banks = new Float32Array(n);
    let totalLen = 0;

    for (let i = 0; i < n; i++) {
      const p = this.points[i];
      const next = this.isLoop ? this.points[(i + 1) % n] : this.points[Math.min(n - 1, i + 1)];
      const prev = this.isLoop ? this.points[(i - 1 + n) % n] : this.points[Math.max(0, i - 1)];
      const seg = Math.hypot(next.x - p.x, next.z - p.z);
      this.segLengths[i] = seg || 1;
      if (this.isLoop || i < n - 1) totalLen += seg;

      const span = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
      this.grades[i] = (next.y - prev.y) / span; // + uphill, - downhill

      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    // Smooth mountain corner super-elevation (up to ~5.4° banked inward into turns; flat across start/finish straight!)
    for (let i = 0; i < n; i++) {
      let cSum = 0;
      const win = 4;
      for (let k = -win; k <= win; k++) {
        const idx = this.isLoop ? ((i + k) % n + n) % n : clamp(i + k, 0, n - 1);
        cSum += this.points[idx].curvature || 0;
      }
      const avgC = cSum / (win * 2 + 1);
      // Keep start/finish straight (first/last 8 segments) level for clean grid launches
      const distStart = this.isLoop ? Math.min(i, n - i) : i;
      const straightFade = clamp((distStart - 4) / 8, 0, 1);
      // curv > 0 = right turn -> outer left (-right) is higher, inner right (+right) is lower => bank < 0
      this.banks[i] = clamp(-avgC * 4.4, -0.095, 0.095) * straightFade;
    }

    this.totalLength = totalLen || this.points[n - 1].dist || 1;
    this.bounds = { minX, maxX, minZ, maxZ, minY, maxY };
  }

  getBank(idx) {
    if (!this.banks) return 0;
    const i = this.isLoop ? ((idx % this.n) + this.n) % this.n : clamp(idx, 0, this.n - 1);
    return this.banks[i] || 0;
  }

  getPoint(idx) {
    if (this.isLoop) {
      const i = ((idx % this.n) + this.n) % this.n;
      return this.points[i];
    }
    return this.points[clamp(idx, 0, this.n - 1)];
  }

  // Right vector in Three.js Y-up (Forward x Up = Right)
  getRight(p) {
    return { x: -p.tz, z: p.tx };
  }

  // Compute curvature-limited + gravity-aware backward-braking target speed profile
  buildSpeedProfile(maxV, aLat, aBrake, maxOmega) {
    const n = this.n;
    const profile = new Float32Array(n);

    // 1. 3-point smoothed curvature cornering limit (adjusted slightly for gravity speed potential)
    for (let i = 0; i < n; i++) {
      const cPrev = Math.abs(this.getPoint(i - 1).curvature);
      const cCurr = Math.abs(this.points[i].curvature);
      const cNext = Math.abs(this.getPoint(i + 1).curvature);
      const c = (cPrev + cCurr + cNext) / 3;
      const grade = this.grades[i];
      const localMaxV = maxV * clamp(1 - grade * 1.15, 0.90, 1.12);
      if (c > 1e-4) {
        profile[i] = Math.min(localMaxV, Math.sqrt(aLat / c), maxOmega / c);
      } else {
        profile[i] = localMaxV;
      }
    }

    // 2. Gravity-aware backward braking passes (brakes earlier downhill, attacks later uphill!)
    const passes = this.isLoop ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      const startI = this.isLoop ? n - 1 : n - 2;
      for (let i = startI; i >= 0; i--) {
        const nextIdx = this.isLoop ? (i + 1) % n : i + 1;
        const vNext = profile[nextIdx];
        const sinSlope = this.grades[i] / Math.hypot(1, this.grades[i]);
        const effBrake = clamp(aBrake + GRAVITY_ACCEL * sinSlope * 1.15, 16, 62);
        const vMaxPrev = Math.sqrt(vNext * vNext + 2 * effBrake * this.segLengths[i]);
        if (profile[i] > vMaxPrev) {
          profile[i] = vMaxPrev;
        }
      }
    }

    return profile;
  }

  // Find closest track point near hintIdx (or full scan if hintIdx < 0)
  findClosest(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx >= 0) {
      const window = 26;
      if (this.isLoop) {
        for (let offset = -window; offset <= window; offset++) {
          const i = ((hintIdx + offset) % this.n + this.n) % this.n;
          const p = this.points[i];
          const dx = x - p.x;
          const dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      } else {
        const lo = Math.max(0, hintIdx - window);
        const hi = Math.min(this.n - 1, hintIdx + window);
        for (let i = lo; i <= hi; i++) {
          const p = this.points[i];
          const dx = x - p.x;
          const dz = z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            bestIdx = i;
          }
        }
      }
      // Fallback full search if somehow far from hint
      if (bestDistSq > 1600) {
        return this.findClosest(x, z, -1);
      }
    } else {
      for (let i = 0; i < this.n; i++) {
        const p = this.points[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const p = this.points[bestIdx];
    const r = this.getRight(p);
    const dx = x - p.x;
    const dz = z - p.z;
    const lateral = dx * r.x + dz * r.z; // +Right, -Left
    const along = dx * p.tx + dz * p.tz;
    const prevP = this.getPoint(bestIdx - 1);
    const nextP = this.getPoint(bestIdx + 1);
    const prevSeg = Math.hypot(p.x - prevP.x, p.z - prevP.z);
    const nextSeg = Math.hypot(nextP.x - p.x, nextP.z - p.z);

    // Bidirectional C0-continuous elevation & road banking interpolation (zero staircase bumps!)
    let y = p.y;
    let bank = this.getBank(bestIdx);
    if (along >= 0 && nextSeg > 1e-4) {
      const frac = clamp(along / nextSeg, 0, 1);
      y = p.y + (nextP.y - p.y) * frac;
      bank = bank + (this.getBank(bestIdx + 1) - bank) * frac;
    } else if (along < 0 && prevSeg > 1e-4) {
      const frac = clamp(-along / prevSeg, 0, 1);
      y = p.y + (prevP.y - p.y) * frac;
      bank = bank + (this.getBank(bestIdx - 1) - bank) * frac;
    }
    // Exact banked tarmac surface height at lateral offset
    y += clamp(lateral, -this.halfWidth, this.halfWidth) * Math.sin(bank);

    // Exact signed road grade (dy/ds: + uphill, - downhill) & smooth slope pitch
    const totalSpan = prevSeg + nextSeg || 1;
    const dy = nextP.y - prevP.y;
    const grade = dy / totalSpan;
    const sinSlope = dy / Math.hypot(totalSpan, dy);
    const slopePitch = -Math.atan2(dy, totalSpan);
    const distAlong = clamp((p.dist || 0) + along, 0, this.totalLength);

    return {
      index: bestIdx,
      point: p,
      right: r,
      lateral,
      along,
      y,
      bank,
      grade,
      sinSlope,
      slopePitch,
      distAlong,
      dist: Math.sqrt(bestDistSq),
    };
  }
}

// ---- Photorealistic Procedural PBR Textures & Natural Outdoor HDRI Maps ----
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Smooth, low-strain weathered slate-charcoal mountain tarmac
  ctx.fillStyle = '#3b4048';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dual-lane rubber tire wear tracks
  const trackGrad = ctx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0.0, 'rgba(42,46,54,0.32)');
  trackGrad.addColorStop(0.18, 'rgba(30,34,40,0.28)');
  trackGrad.addColorStop(0.32, 'rgba(66,72,80,0.10)');
  trackGrad.addColorStop(0.5, 'rgba(46,50,58,0.16)');
  trackGrad.addColorStop(0.68, 'rgba(66,72,80,0.10)');
  trackGrad.addColorStop(0.82, 'rgba(30,34,40,0.28)');
  trackGrad.addColorStop(1.0, 'rgba(42,46,54,0.32)');
  ctx.fillStyle = trackGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Gentle mineral aggregate micro-grain (smooth, no noisy harsh speckles)
  for (let i = 0; i < 12000; i++) {
    const shade = 48 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2.0, 2.0);
  }

  // Soft weathered tar crack repair lines
  ctx.strokeStyle = 'rgba(28, 32, 38, 0.28)';
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 4; s++) {
    let sx = 68 + s * 110;
    let sy = (s * 113) % 512;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    for (let k = 0; k < 5; k++) {
      sx += (Math.random() - 0.5) * 22;
      sy += 16 + Math.random() * 20;
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // Soft concrete mountain drainage gutters along far outer shoulders
  ctx.fillStyle = '#5e646c';
  ctx.fillRect(0, 0, 20, 512);
  ctx.fillRect(492, 0, 20, 512);
  ctx.fillStyle = '#333840';
  ctx.fillRect(20, 0, 4, 512);
  ctx.fillRect(488, 0, 4, 512);

  // Soft eye-friendly warm off-white road shoulder lines
  ctx.fillStyle = 'rgba(210, 214, 218, 0.62)';
  ctx.fillRect(30, 0, 8, 512);
  ctx.fillRect(474, 0, 8, 512);

  // Warm soft-ochre Japanese mountain center lane dashes
  ctx.fillStyle = 'rgba(212, 178, 102, 0.72)';
  for (let y = 18; y < 512; y += 96) {
    ctx.fillRect(252, y, 8, 52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createAsphaltRoughnessTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Realistic dry-to-lightly-polished asphalt roughness (polished rubber tracks ~0.58, shoulders ~0.92)
  ctx.fillStyle = 'rgb(228,228,228)';
  ctx.fillRect(0, 0, 256, 256);

  // Realistic smoother tire-polished ruts along both lanes (catches subtle sunlight & headlight sheen!)
  const laneGrad = ctx.createLinearGradient(0, 0, 256, 0);
  laneGrad.addColorStop(0.0, 'rgba(238,238,238,1)');
  laneGrad.addColorStop(0.16, 'rgba(164,164,164,1)');
  laneGrad.addColorStop(0.28, 'rgba(182,182,182,1)');
  laneGrad.addColorStop(0.38, 'rgba(164,164,164,1)');
  laneGrad.addColorStop(0.50, 'rgba(224,224,224,1)');
  laneGrad.addColorStop(0.62, 'rgba(164,164,164,1)');
  laneGrad.addColorStop(0.72, 'rgba(182,182,182,1)');
  laneGrad.addColorStop(0.84, 'rgba(164,164,164,1)');
  laneGrad.addColorStop(1.0, 'rgba(238,238,238,1)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine mineral aggregate roughness micro-variation
  for (let i = 0; i < 4500; i++) {
    const v = 165 + Math.floor(Math.random() * 72);
    ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// After-rain damp mountain highway roughness map (glossy puddles & wet ruts reflecting sky/lamps, rougher damp shoulders!)
function createDampAsphaltRoughnessTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(148,148,148)';
  ctx.fillRect(0, 0, 256, 256);

  // Glossy wet wheel-track ruts
  const laneGrad = ctx.createLinearGradient(0, 0, 256, 0);
  laneGrad.addColorStop(0.0, 'rgba(176,176,176,1)');
  laneGrad.addColorStop(0.18, 'rgba(68,68,68,1)');
  laneGrad.addColorStop(0.36, 'rgba(78,78,78,1)');
  laneGrad.addColorStop(0.50, 'rgba(136,136,136,1)');
  laneGrad.addColorStop(0.64, 'rgba(78,78,78,1)');
  laneGrad.addColorStop(0.82, 'rgba(68,68,68,1)');
  laneGrad.addColorStop(1.0, 'rgba(176,176,176,1)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Organic elongated rainwater puddles (low roughness ~0.12-0.22 for authentic NFS wet reflections!)
  let seed = 48271;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 24; i++) {
    const px = 28 + rng() * 200;
    const py = rng() * 256;
    const rx = 14 + rng() * 26;
    const ry = 22 + rng() * 48;
    const g = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0.0, 'rgba(28,28,28,0.88)');
    g.addColorStop(0.55, 'rgba(54,54,54,0.55)');
    g.addColorStop(1.0, 'rgba(110,110,110,0)');
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle wet aggregate micro-sparkle
  for (let i = 0; i < 3600; i++) {
    const v = 52 + Math.floor(rng() * 110);
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createAsphaltBumpTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8500; i++) {
    const v = 88 + Math.floor(Math.random() * 82);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTerrainTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Neutral textured base multiplied cleanly with vertex colors & theme tint
  ctx.fillStyle = '#bcc4b8';
  ctx.fillRect(0, 0, 512, 512);

  // Sculpted vertical rock strata & alpine gully striations
  for (let i = 0; i < 140; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 4 + Math.random() * 14;
    const h = 38 + Math.random() * 110;
    const dark = Math.random() > 0.45;
    ctx.fillStyle = dark ? 'rgba(62, 68, 62, 0.24)' : 'rgba(222, 226, 218, 0.22)';
    ctx.fillRect(x, y, w, h);
  }

  // Dense alpine cedar canopy clusters & mossy rocky outcrops
  for (let i = 0; i < 620; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 6 + Math.random() * 20;
    const shade = 112 + Math.floor(Math.random() * 98);
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgba(${shade - 10},${shade + 4},${shade - 12},0.46)`);
    g.addColorStop(1, 'rgba(170,176,166,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Fine rock scree & pine needle micro-grain
  for (let i = 0; i < 15000; i++) {
    const v = 105 + Math.floor(Math.random() * 115);
    ctx.fillStyle = `rgba(${v},${v + 3},${v - 5},0.32)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

// Composite soft mountain road markings & concrete gutters cleanly over Poly Haven photoscanned asphalt!
function buildRoadMapFromPhoto(photoImg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Tile the real photoscanned asphalt crisply across road width & length
  ctx.drawImage(photoImg, 0, 0, 512, 512);

  // Subtle dual-lane rubber tire wear shading for depth & natural low glare
  const trackGrad = ctx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0.0, 'rgba(30,34,40,0.28)');
  trackGrad.addColorStop(0.22, 'rgba(20,24,30,0.24)');
  trackGrad.addColorStop(0.5, 'rgba(36,40,46,0.12)');
  trackGrad.addColorStop(0.78, 'rgba(20,24,30,0.24)');
  trackGrad.addColorStop(1.0, 'rgba(30,34,40,0.28)');
  ctx.fillStyle = trackGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft concrete mountain drainage gutters along far outer shoulders
  ctx.fillStyle = 'rgba(102, 108, 116, 0.88)';
  ctx.fillRect(0, 0, 20, 512);
  ctx.fillRect(492, 0, 20, 512);
  ctx.fillStyle = 'rgba(38, 42, 48, 0.82)';
  ctx.fillRect(20, 0, 4, 512);
  ctx.fillRect(488, 0, 4, 512);

  // Soft eye-friendly warm off-white road shoulder lines
  ctx.fillStyle = 'rgba(214, 218, 222, 0.68)';
  ctx.fillRect(30, 0, 8, 512);
  ctx.fillRect(474, 0, 8, 512);

  // Warm soft-ochre Japanese mountain center lane dashes
  ctx.fillStyle = 'rgba(216, 180, 102, 0.78)';
  for (let y = 18; y < 512; y += 96) {
    ctx.fillRect(252, y, 8, 52);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Realistic alpha-cutout Japanese Cedar / Alpine Pine evergreen bough card texture (replaces low-poly cones!)
function createPineFoliageCardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 320);

  // Deterministic PRNG for lush, repeatable evergreen bough silhouettes
  let seed = 948271;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Central woody evergreen stem (partially veiled by overlapping foliage boughs)
  const stemGrad = ctx.createLinearGradient(120, 0, 136, 0);
  stemGrad.addColorStop(0, '#36291f');
  stemGrad.addColorStop(0.5, '#4b3a2c');
  stemGrad.addColorStop(1, '#2b2018');
  ctx.fillStyle = stemGrad;
  ctx.fillRect(123, 36, 10, 276);

  // Draw 11 organic overlapping tiers of feathered cedar boughs from bottom up to spire
  const tiers = 11;
  for (let t = 0; t < tiers; t++) {
    const frac = t / (tiers - 1); // 0 = bottom wide boughs, 1 = top pine spire
    const yBase = 282 - frac * 244;
    const halfSpan = (1 - frac * 0.84) * 102 + 12;
    const boughCount = Math.max(5, Math.round(14 - frac * 7));

    for (let k = 0; k < boughCount; k++) {
      const u = boughCount === 1 ? 0 : (k / (boughCount - 1)) * 2 - 1; // -1..+1
      const jitterX = (rand() - 0.5) * 18;
      const jitterY = (rand() - 0.5) * 16;
      const bx = 128 + u * halfSpan * (0.72 + rand() * 0.28) + jitterX;
      // Natural slightly drooping pine bough arc toward outer tips
      const droop = Math.abs(u) * (16 - frac * 10);
      const by = yBase + droop + jitterY;

      // Dark shadowed underside cluster -> mid cedar green -> sunlit soft pine highlight
      const rMain = (15 + rand() * 14) * (1 - frac * 0.42);
      const shadeRoll = rand();
      const col =
        frac > 0.72 || shadeRoll > 0.72
          ? '#6f8d68'
          : shadeRoll > 0.34
            ? '#4f6d4c'
            : '#375038';

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(bx, by, rMain * 1.18, rMain * 0.72, u * 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Feathered pine needle sprigs around cluster perimeter for natural organic silhouette!
      for (let n = 0; n < 7; n++) {
        const ang = (n / 7) * Math.PI * 2 + rand() * 0.6;
        const dist = rMain * (0.55 + rand() * 0.55);
        const nx = bx + Math.cos(ang) * dist * 1.15;
        const ny = by + Math.sin(ang) * dist * 0.75;
        const nr = rMain * (0.28 + rand() * 0.24);
        ctx.fillStyle = n % 3 === 0 ? '#789770' : n % 2 === 0 ? '#486545' : '#2f4530';
        ctx.beginPath();
        ctx.ellipse(nx, ny, nr * 1.25, nr * 0.65, ang * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Crisp feathered pine leader tip at apex
  ctx.fillStyle = '#6a8862';
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(140, 46);
  ctx.lineTo(116, 46);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSmokeSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(235, 238, 242, 0.85)');
  g.addColorStop(0.45, 'rgba(218, 222, 228, 0.42)');
  g.addColorStop(1.0, 'rgba(200, 205, 212, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(label = 'AKINA × HAKONE  •  MOUNTAIN PASS', isMfg = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 176;
  const ctx = c.getContext('2d');

  // Soft muted Japanese highway sage-green or slate-charcoal gantry sign
  ctx.fillStyle = isMfg ? '#2a303a' : '#2c5446';
  ctx.fillRect(0, 0, 1024, 176);

  ctx.strokeStyle = 'rgba(226, 232, 236, 0.68)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 996, 148);

  if (isMfg) {
    ctx.fillStyle = '#b85a62';
    ctx.fillRect(18, 18, 16, 140);
    ctx.fillRect(990, 18, 16, 140);
  }

  ctx.fillStyle = '#e6ebf0';
  ctx.font = '700 50px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 512, 90);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Softened warm-ochre & slate-charcoal Japanese mountain curve sign
  ctx.fillStyle = '#cfb062';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#282d35';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  ctx.strokeStyle = '#282d35';
  ctx.lineWidth = 20;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(34, 22);
  ctx.lineTo(86, 64);
  ctx.lineTo(34, 106);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Weathered Japanese mountain concrete shotcrete / retaining wall texture (vertical joints, weep holes, moss base)
function createConcreteWallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8b9094';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle horizontal concrete pour lift bands
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(20,24,28,0.05)';
    ctx.fillRect(0, y, 256, 32);
    ctx.fillStyle = 'rgba(24,28,32,0.22)';
    ctx.fillRect(0, y, 256, 2);
  }

  // Vertical concrete formwork expansion joints + drainage weep holes
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = 'rgba(22,25,28,0.34)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(235,238,242,0.12)';
    ctx.fillRect(x + 3, 0, 2, 256);
    // Drainage weep hole + vertical rainwater stain below it
    ctx.fillStyle = '#25292d';
    ctx.beginPath();
    ctx.arc(x + 32, 184, 5.5, 0, Math.PI * 2);
    ctx.fill();
    const stain = ctx.createLinearGradient(0, 184, 0, 256);
    stain.addColorStop(0, 'rgba(34, 42, 32, 0.42)');
    stain.addColorStop(1, 'rgba(34, 42, 32, 0.08)');
    ctx.fillStyle = stain;
    ctx.fillRect(x + 27, 184, 10, 72);
  }

  // Mossy alpine weathering near bottom edge + aggregate speckle
  const moss = ctx.createLinearGradient(0, 200, 0, 256);
  moss.addColorStop(0, 'rgba(42, 58, 36, 0.0)');
  moss.addColorStop(1, 'rgba(42, 58, 36, 0.56)');
  ctx.fillStyle = moss;
  ctx.fillRect(0, 200, 256, 56);

  for (let i = 0; i < 3200; i++) {
    const v = 95 + Math.floor(Math.random() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.16)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Crisp black & yellow diagonal hazard stripes for Japanese mountain rock-shed tunnel portals
function createHazardPortalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9a826';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#191b1f';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 18, 64);
    ctx.lineTo(x + 42, 0);
    ctx.lineTo(x + 24, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createLampHaloTexture(innerRgba, midRgba) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.32, midRgba);
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDomeTexture(theme = 'night') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  const drawWrappedCloud = (cx, cy, rx, ry, innerCol, midCol) => {
    for (const shift of [-1024, 0, 1024]) {
      const x = cx + shift;
      if (x + rx < 0 || x - rx > 1024) continue;
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, -rx * 0.12, 4, 0, 0, rx);
      g.addColorStop(0.0, innerCol);
      g.addColorStop(0.55, midCol);
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  if (theme === 'day') {
    // Soft, velvety misty alpine daylight (gentle powder-blue sky, low glare, zero harsh contrast)
    grad.addColorStop(0.0, '#5a80a6');
    grad.addColorStop(0.30, '#7ea4c4');
    grad.addColorStop(0.58, '#aac4d9');
    grad.addColorStop(0.76, '#cddbe4');
    grad.addColorStop(0.86, '#dce4e8');
    grad.addColorStop(1.0, '#9faeb6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Soft pillowy mountain mist clouds seamlessly wrapped 360 degrees
    for (let i = 0; i < 36; i++) {
      const cx = (i * 89 + 40) % 1024;
      const cy = 195 + ((i * 47) % 145);
      const rx = 62 + ((i * 29) % 108);
      const ry = 16 + ((i * 13) % 24);
      drawWrappedCloud(cx, cy, rx, ry, 'rgba(244, 246, 248, 0.56)', 'rgba(228, 234, 240, 0.24)');
    }
  } else if (theme === 'sunset') {
    // Velvety warm-peach & dusty-slate mountain dusk (gentle, warm, eye-friendly)
    grad.addColorStop(0.0, '#2c3952');
    grad.addColorStop(0.28, '#4e5a74');
    grad.addColorStop(0.52, '#86727a');
    grad.addColorStop(0.70, '#bf8c78');
    grad.addColorStop(0.82, '#ddb392');
    grad.addColorStop(0.89, '#e4c9ad');
    grad.addColorStop(1.0, '#584e4e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    for (let i = 0; i < 28; i++) {
      const cx = (i * 97 + 25) % 1024;
      const cy = 240 + ((i * 37) % 135);
      const rx = 70 + ((i * 31) % 120);
      const ry = 14 + ((i * 11) % 22);
      const colA = i % 2 === 0 ? 'rgba(242, 204, 168, 0.36)' : 'rgba(208, 148, 126, 0.28)';
      const colB = i % 2 === 0 ? 'rgba(222, 176, 142, 0.14)' : 'rgba(176, 122, 108, 0.10)';
      drawWrappedCloud(cx, cy, rx, ry, colA, colB);
    }
  } else {
    // Calm moonlit misty indigo-slate night (softly lifted so eyes never strain in pitch black)
    grad.addColorStop(0.0, '#0f1624');
    grad.addColorStop(0.36, '#172235');
    grad.addColorStop(0.64, '#223047');
    grad.addColorStop(0.80, '#2e3d54');
    grad.addColorStop(0.88, '#364458');
    grad.addColorStop(1.0, '#18202c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    for (let i = 0; i < 20; i++) {
      const cx = (i * 113) % 1024;
      const cy = 260 + ((i * 41) % 105);
      const rx = 74 + ((i * 37) % 115);
      drawWrappedCloud(cx, cy, rx, 20, 'rgba(148, 168, 194, 0.10)', 'rgba(112, 134, 162, 0.04)');
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft photographic outdoor HDRI reflection map (smooth sky/treeline bounce — zero harsh glare spots)
function createThemeEnvMap(renderer, theme = 'night') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (theme === 'day') {
    grad.addColorStop(0.0, '#6289b2');
    grad.addColorStop(0.40, '#b6cde0');
    grad.addColorStop(0.50, '#dfe7ec');
    grad.addColorStop(0.56, '#5c705c');
    grad.addColorStop(0.72, '#42474e');
    grad.addColorStop(1.0, '#2a2f35');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(248, 244, 232, 0.65)';
    ctx.beginPath();
    ctx.arc(380, 62, 24, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === 'sunset') {
    grad.addColorStop(0.0, '#3a4966');
    grad.addColorStop(0.40, '#ab8174');
    grad.addColorStop(0.50, '#e0bf9c');
    grad.addColorStop(0.57, '#584e4c');
    grad.addColorStop(0.74, '#323136');
    grad.addColorStop(1.0, '#1e2024');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(244, 214, 178, 0.65)';
    ctx.beginPath();
    ctx.arc(360, 108, 26, 0, Math.PI * 2);
    ctx.fill();
  } else {
    grad.addColorStop(0.0, '#141d2e');
    grad.addColorStop(0.42, '#283850');
    grad.addColorStop(0.51, '#586a82');
    grad.addColorStop(0.58, '#28303a');
    grad.addColorStop(0.74, '#1b2028');
    grad.addColorStop(1.0, '#12161c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(242, 222, 184, 0.55)';
    for (let x = 32; x < 512; x += 84) {
      ctx.beginPath();
      ctx.arc(x, 86, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();
  return envTex;
}

// ---- 3D Realistic Mountain Environment Builder (GTA/NFS Lighting, Real-Time Shadows & Textured Terrain) ----
function buildEnvironment(scene, track, renderer) {
  const cx = (track.bounds.minX + track.bounds.maxX) * 0.5;
  const cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;

  const skyTextures = {
    day: createSkyDomeTexture('day'),
    sunset: createSkyDomeTexture('sunset'),
    night: createSkyDomeTexture('night'),
  };
  const envMaps = {
    day: createThemeEnvMap(renderer, 'day'),
    sunset: createThemeEnvMap(renderer, 'sunset'),
    night: createThemeEnvMap(renderer, 'night'),
  };

  // Real Poly Haven CC0 360° Photographic HDRI Skies & IBL Reflections (loaded asynchronously, cached per theme)
  const hdrCache = { day: null, sunset: null, night: null };
  const hdrLoading = { day: false, sunset: false, night: false };
  const rgbeLoader = new RGBELoader();
  const hdrPmrem = new THREE.PMREMGenerator(renderer);
  hdrPmrem.compileEquirectangularShader();
  let activeThemeName = 'day';

  const fallbackBgColor = new THREE.Color(0x090d16);
  scene.background = fallbackBgColor;
  const fog = new THREE.FogExp2(0x0c1320, 0.00105);
  scene.fog = fog;

  const skyMat = new THREE.MeshBasicMaterial({ map: skyTextures.night, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 22), skyMat);
  skyDome.position.set(cx, 60, cz);
  scene.add(skyDome);

  // Dynamic Photographic Scene Lights + Real-Time Player-Tracking Soft Shadows!
  const hemi = new THREE.HemisphereLight(0x8aa8d6, 0x1b2226, 1.0);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xdce6f2, 1.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.radius = 2.2;
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 240;
  const shHalf = 38;
  keyLight.shadow.camera.left = -shHalf;
  keyLight.shadow.camera.right = shHalf;
  keyLight.shadow.camera.top = shHalf;
  keyLight.shadow.camera.bottom = -shHalf;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.04;
  const keyOffset = new THREE.Vector3(65, 95, 55);
  keyLight.position.set(cx + keyOffset.x, keyOffset.y, cz + keyOffset.z);
  keyLight.target.position.set(cx, 0, cz);
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(0x9ab4cc, 0.45);
  rimLight.position.set(cx - 280, 220, cz + 320);
  scene.add(rimLight);

  // Moon & Subtle Halo (Night) + Realistic Sun & Atmospheric Glow (Day / Sunset)
  const moonGroup = new THREE.Group();
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(28, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xeaf0f8, fog: false })
  );
  moonMesh.position.set(cx + 760, 590, cz - 540);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createLampHaloTexture('rgba(210,224,242,0.42)', 'rgba(130,158,196,0.12)'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.position.copy(moonMesh.position);
  moonHalo.scale.set(200, 200, 1);
  moonGroup.add(moonMesh, moonHalo);
  scene.add(moonGroup);

  const sunGroup = new THREE.Group();
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0, fog: false });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(40, 22, 22), sunMat);
  sunMesh.position.set(cx + 820, 620, cz + 680);
  const sunHaloMat = new THREE.SpriteMaterial({
    map: createLampHaloTexture('rgba(255,238,200,0.68)', 'rgba(255,192,126,0.20)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.position.copy(sunMesh.position);
  sunHalo.scale.set(340, 340, 1);
  sunGroup.add(sunMesh, sunHalo);
  scene.add(sunGroup);

  // Crisp subtle starfield (Night only)
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 1850;
    starPos.push(
      cx + r * Math.cos(theta) * Math.cos(phi),
      210 + r * Math.sin(phi),
      cz + r * Math.sin(theta) * Math.cos(phi)
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xd8e2f0, size: 1.9, fog: false })
  );
  scene.add(stars);

  // Subtle Distant Valley Town Lights (warm realistic sodium & tungsten dots — Night & Sunset)
  const cityPos = [];
  const cityCols = [];
  const palette = [
    new THREE.Color(0xffc980),
    new THREE.Color(0xffe4b8),
    new THREE.Color(0xdbe8f5),
    new THREE.Color(0xffa968),
  ];
  for (let i = 0; i < 750; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 620 + Math.random() * 1050;
    cityPos.push(cx + Math.cos(angle) * dist, -20 + Math.random() * 5, cz + Math.sin(angle) * dist);
    const col = palette[i % palette.length];
    cityCols.push(col.r, col.g, col.b);
  }
  const cityGeo = new THREE.BufferGeometry();
  cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
  cityGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityCols, 3));
  const cityLights = new THREE.Points(
    cityGeo,
    new THREE.PointsMaterial({ size: 3.8, vertexColors: true, transparent: true, opacity: 0.78, fog: false })
  );
  scene.add(cityLights);

  // ---- Photorealistic Textured Japanese Mountain Terrain (Smooth Vertex-Colored Massif + Valley Lake) ----
  const terrainTex = createTerrainTexture();
  const groundTex = terrainTex.clone();
  groundTex.needsUpdate = true;
  groundTex.repeat.set(55, 55);

  const groundMat = new THREE.MeshLambertMaterial({
    map: groundTex,
    color: 0x3b5239,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5800, 5800), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -26, cz);
  scene.add(ground);

  // Scenic Lake Ashi shimmering realistically on the valley floor + distant suspension bridge
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x1d4a66,
    roughness: 0.22,
    metalness: 0.35,
    envMapIntensity: 0.85,
  });
  const lake = new THREE.Mesh(new THREE.CircleGeometry(680, 36), lakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(cx + 880, -24.5, cz + 720);
  scene.add(lake);

  // Iconic distant suspension bridge spanning Lake Ashi (NFS / Hakone skyline landmark)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(cx + 760, -24.5, cz + 560);
  bridgeGroup.rotation.y = 0.52;
  const bridgeSteelMat = new THREE.MeshLambertMaterial({ color: 0xbec6cf });
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(620, 3.6, 14), new THREE.MeshLambertMaterial({ color: 0x3b4048 }));
  bridgeDeck.position.set(0, 22, 0);
  bridgeGroup.add(bridgeDeck);
  for (const tx of [-135, 135]) {
    for (const tz of [-6.2, 6.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 92, 4.2), bridgeSteelMat);
      leg.position.set(tx, 46, tz);
      bridgeGroup.add(leg);
    }
    for (const cy of [46, 74, 88]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.2, 14), bridgeSteelMat);
      brace.position.set(tx, cy, 0);
      bridgeGroup.add(brace);
    }
  }
  const bridgeCablePts = [];
  for (let i = 0; i <= 24; i++) {
    const u = (i / 24) * 2 - 1;
    const x = u * 290;
    const y = Math.abs(x) <= 135
      ? 26 + 64 * Math.pow(Math.abs(x) / 135, 1.85)
      : 90 - 64 * Math.pow((Math.abs(x) - 135) / 155, 0.92);
    bridgeCablePts.push(new THREE.Vector3(x, y, 0));
  }
  const bridgeCableCurve = new THREE.CatmullRomCurve3(bridgeCablePts);
  const bridgeCableGeo = new THREE.TubeGeometry(bridgeCableCurve, 32, 0.95, 5, false);
  for (const czOff of [-6.2, 6.2]) {
    const cable = new THREE.Mesh(bridgeCableGeo, bridgeSteelMat);
    cable.position.z = czOff;
    bridgeGroup.add(cable);
  }
  scene.add(bridgeGroup);

  const pts = track.basePoints;
  const n = pts.length;
  const isLoop = track.isLoop;
  const halfW = track.halfWidth;
  const segCount = isLoop ? n : n - 1;

  // Road-corridor clearance helpers so NO mountain spur, tree, boulder, or bush can ever clip onto the asphalt!
  const findNearestRoad = (wx, wz) => {
    let bestD2 = Infinity;
    let bestY = 0;
    for (let j = 0; j < n; j++) {
      const p = pts[j];
      const dx = wx - p.x;
      const dz = wz - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = p.y;
      }
    }
    return { dist: Math.sqrt(bestD2), roadY: bestY };
  };

  const isClearOfRoad = (wx, wz, minClearance) => {
    const min2 = minClearance * minClearance;
    for (let j = 0; j < n; j++) {
      const p = pts[j];
      const dx = wx - p.x;
      const dz = wz - p.z;
      if (dx * dx + dz * dz < min2) return false;
    }
    return true;
  };

  // Rugged ridged-multifractal alpine mountain peaks: cedar foothills -> craggy granite ridges -> sunlit scree -> Fuji snow cap!
  const createMountainGeometry = (radius, height, seed = 1, isVolcano = false, simple = false, worldX = 0, worldY = 0, worldZ = 0) => {
    const radialSegs = simple ? 14 : 28;
    const heightSegs = simple ? 5 : 14;
    const geo = new THREE.CylinderGeometry(isVolcano ? radius * 0.08 : radius * 0.055, radius, height, radialSegs, heightSegs, false);
    const pos = geo.attributes.position;
    const colors = simple ? null : new Float32Array(pos.count * 3);
    const cFoothill = new THREE.Color(0x5c7555);
    const cForest = new THREE.Color(0x425b46);
    const cCliff = new THREE.Color(0x788087);
    const cSunRock = new THREE.Color(0x9b9b94);
    const cSnow = new THREE.Color(0xe0e6ec);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const t = clamp((vy + height * 0.5) / height, 0, 1);
      const ang = Math.atan2(vz, vx);
      const r = Math.hypot(vx, vz);

      // Ridged multifractal alpine spurs & steep rocky gullies (natural rugged Japanese mountain profile!)
      const spur1 = 1 - Math.abs(Math.sin(ang * 2.5 + seed * 1.4));
      const spur2 = 1 - Math.abs(Math.cos(ang * 4.5 - seed * 2.1 + t * 1.4));
      const crag = Math.sin(ang * 9 + t * 7.5 + seed * 3.1) * 0.045;
      const ridgeWave = isVolcano
        ? 0.08 * Math.sin(ang * 4 + seed) * (1 - t * 0.5) + 0.03 * Math.cos(ang * 7 - t * 4)
        : (spur1 - 0.45) * 0.28 * (1 - t * 0.35) + (spur2 - 0.45) * 0.16 * (1 - t * 0.25) + crag;

      const bell = isVolcano
        ? Math.pow(1 - t * 0.90, 1.38)
        : Math.pow(1 - t * 0.92, 1.02);
      const targetR = r > 0.001 ? radius * bell * (1 + ridgeWave) : 0;
      const scale = r > 0.001 ? targetR / r : 1;
      const yCrag = isVolcano ? 0 : (spur1 * 0.05 + Math.sin(t * 14 + seed) * 0.012) * height * (1 - Math.abs(t - 0.55));
      let fx = vx * scale;
      let fy = vy + yCrag;
      let fz = vz * scale;

      // Guarantee ZERO mountain terrain ever intrudes onto or blocks the road corridor!
      if (!simple) {
        const nearest = findNearestRoad(worldX + fx, worldZ + fz);
        const safeOuter = halfW + 34;
        if (nearest.dist < safeOuter) {
          const safeInner = halfW + 16;
          const u = clamp((nearest.dist - safeInner) / (safeOuter - safeInner), 0, 1);
          const smooth = u * u * (3 - 2 * u);
          const maxWorldY = nearest.roadY - 6.0;
          const curWorldY = worldY + fy;
          if (curWorldY > maxWorldY) {
            const clampedWorldY = maxWorldY + (curWorldY - maxWorldY) * smooth;
            fy = clampedWorldY - worldY;
          }
        }
      }

      pos.setXYZ(i, fx, fy, fz);

      if (colors) {
        if (isVolcano) {
          const snowLine = 0.62 + 0.07 * Math.sin(ang * 6 + seed);
          if (t > snowLine) {
            const st = clamp((t - snowLine) / 0.14, 0, 1);
            tmp.copy(cCliff).lerp(cSnow, st);
          } else if (t > 0.32) {
            tmp.copy(cForest).lerp(cCliff, clamp((t - 0.32) / 0.30, 0, 1));
          } else {
            tmp.copy(cFoothill).lerp(cForest, t / 0.32);
          }
        } else {
          const rockVein = clamp((t - 0.28) / 0.44 + Math.max(0, spur1 - 0.48) * 1.55 + Math.max(0, spur2 - 0.52) * 0.85, 0, 0.90);
          const sunCrest = clamp((t - 0.62) * 2.0 + Math.max(0, spur1 - 0.65) * 1.3, 0, 0.55);
          tmp.copy(cFoothill).lerp(cForest, clamp(t * 1.15, 0, 1)).lerp(cCliff, rockVein).lerp(cSunRock, sunCrest);
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
    }
    if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  };

  const mountainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });

  const centralMassif = [
    // Main Akina / Hakone central rugged mountain massif positioned cleanly inside the circuit loop!
    { x: 14, y: 74, z: 665, r: 196, h: 215, seed: 1.2 },
    { x: -16, y: 60, z: 880, r: 175, h: 185, seed: 2.5 },
    { x: 18, y: 48, z: 495, r: 138, h: 155, seed: 3.8 },
    { x: -64, y: 36, z: 365, r: 96, h: 118, seed: 4.9 },
    // Distant iconic Mt. Fuji snow-capped volcanic cone + surrounding Hakone/Haruna ridge range
    { x: cx - 920, y: 155, z: cz + 780, r: 580, h: 430, seed: 0.7, volcano: true },
    { x: cx - 780, y: 95, z: 120, r: 390, h: 280, seed: 5.4 },
    { x: cx + 840, y: 102, z: 180, r: 410, h: 295, seed: 6.1 },
    { x: cx + 920, y: 112, z: 1080, r: 430, h: 310, seed: 7.3 },
    { x: cx - 120, y: 118, z: 1820, r: 480, h: 330, seed: 8.2 },
    { x: cx + 180, y: 88, z: -640, r: 430, h: 265, seed: 9.0 },
  ];

  for (const m of centralMassif) {
    const peak = new THREE.Mesh(createMountainGeometry(m.r, m.h, m.seed, Boolean(m.volcano), false, m.x, m.y, m.z), mountainMat);
    peak.position.set(m.x, m.y, m.z);
    scene.add(peak);
  }

  // Outer 360-degree distant misty alpine mountain horizon ring (aerial perspective depth, lightweight geometry!)
  const distantRangeMat = new THREE.MeshLambertMaterial({ color: 0x6f8ca8 });
  const distantRingCount = 12;
  for (let i = 0; i < distantRingCount; i++) {
    const a = (i / distantRingCount) * Math.PI * 2 + 0.18;
    const dist = 1650 + (i % 3) * 160;
    const dr = 560 + (i % 3) * 90;
    const dh = 290 + (i % 3) * 95;
    const dPeak = new THREE.Mesh(createMountainGeometry(dr, dh, 12.0 + i * 1.9, false, true), distantRangeMat);
    dPeak.position.set(cx + Math.cos(a) * dist, dh * 0.38 - 22, cz + Math.sin(a) * dist);
    scene.add(dPeak);
  }

  // ---- Build Continuous Closed-Loop Weathered PBR Road Ribbon + Textured Hillside Embankments + Steel Guardrails ----

  const roadPositions = [];
  const roadUVs = [];
  const roadIndices = [];

  const bankPositions = [];
  const bankUVs = [];
  const bankIndices = [];

  const leftRailPts = [];
  const rightRailPts = [];
  const catEyeCenterPts = [];
  const catEyeEdgePts = [];

  let vAccum = 0;
  for (let i = 0; i <= segCount; i++) {
    const idx = i % n;
    const p = pts[idx];
    const r = track.getRight(p);
    const bankSin = Math.sin(track.getBank(idx));
    if (i > 0) {
      const prev = pts[(i - 1) % n];
      vAccum += Math.hypot(p.x - prev.x, p.z - prev.z) / 18;
    }

    const lx = p.x - r.x * halfW;
    const lz = p.z - r.z * halfW;
    const rx = p.x + r.x * halfW;
    const rz = p.z + r.z * halfW;
    const ly = p.y - halfW * bankSin;
    const ry = p.y + halfW * bankSin;

    roadPositions.push(lx, ly + 0.04, lz);
    roadPositions.push(rx, ry + 0.04, rz);
    roadUVs.push(0, vAccum, 1, vAccum);

    // Textured terraced mountain embankment skirts connecting banked road seamlessly into the hillside
    const outerL = halfW + 30;
    const outerR = halfW + 30;
    bankPositions.push(lx, ly - 0.06, lz);
    bankPositions.push(p.x - r.x * outerL, p.y - 26.0, p.z - r.z * outerL);
    bankPositions.push(rx, ry - 0.06, rz);
    bankPositions.push(p.x + r.x * outerR, p.y - 26.0, p.z + r.z * outerR);
    bankUVs.push(0, vAccum * 0.28, 1.2, vAccum * 0.28, 0, vAccum * 0.28, 1.2, vAccum * 0.28);

    if (i < segCount) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2);
      roadIndices.push(base + 1, base + 3, base + 2);

      const b = i * 4;
      bankIndices.push(b + 1, b, b + 5);
      bankIndices.push(b, b + 4, b + 5);
      bankIndices.push(b + 2, b + 3, b + 6);
      bankIndices.push(b + 3, b + 7, b + 6);
    }

    if (i < n) {
      const railW = halfW + 0.55;
      leftRailPts.push(new THREE.Vector3(p.x - r.x * railW, ly + 0.72, p.z - r.z * railW));
      rightRailPts.push(new THREE.Vector3(p.x + r.x * railW, ry + 0.72, p.z + r.z * railW));

      // Reflective Japanese mountain cat's-eye road studs (amber centerline + crisp white shoulder markers)
      if (i % 2 === 0) {
        const yaw = Math.atan2(p.tx, p.tz);
        catEyeCenterPts.push([p.x, p.y + 0.075, p.z, yaw, -track.getBank(idx)]);
        const edgeOff = halfW - 0.95;
        catEyeEdgePts.push([p.x - r.x * edgeOff, p.y - edgeOff * bankSin + 0.075, p.z - r.z * edgeOff, yaw, -track.getBank(idx)]);
        catEyeEdgePts.push([p.x + r.x * edgeOff, p.y + edgeOff * bankSin + 0.075, p.z + r.z * edgeOff, yaw, -track.getBank(idx)]);
      }
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const dryRoughTex = createAsphaltRoughnessTexture();
  const dampRoughTex = createDampAsphaltRoughnessTexture();
  let photoDryRoughTex = null;

  const roadMat = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture(),
    roughnessMap: dryRoughTex,
    bumpMap: createAsphaltBumpTexture(),
    bumpScale: 0.045,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.24,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // Instanced Retro-Reflective Cat's-Eye Road Studs (2 draw calls total, bloom softly at dusk/night!)
  const catEyeGeo = new THREE.BoxGeometry(0.16, 0.05, 0.22);
  const catEyeAmberMat = new THREE.MeshStandardMaterial({
    color: 0xe6b248,
    emissive: new THREE.Color(0xf4b238),
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.3,
  });
  const catEyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xdce8f4,
    emissive: new THREE.Color(0xcce4ff),
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.3,
  });
  const catDummy = new THREE.Object3D();
  const catAmberInst = new THREE.InstancedMesh(catEyeGeo, catEyeAmberMat, catEyeCenterPts.length);
  catEyeCenterPts.forEach(([x, y, z, yaw, roll], idx) => {
    catDummy.position.set(x, y, z);
    catDummy.rotation.set(0, yaw, roll);
    catDummy.scale.set(1, 1, 1);
    catDummy.updateMatrix();
    catAmberInst.setMatrixAt(idx, catDummy.matrix);
  });
  const catWhiteInst = new THREE.InstancedMesh(catEyeGeo, catEyeWhiteMat, catEyeEdgePts.length);
  catEyeEdgePts.forEach(([x, y, z, yaw, roll], idx) => {
    catDummy.position.set(x, y, z);
    catDummy.rotation.set(0, yaw, roll);
    catDummy.scale.set(0.85, 0.9, 0.85);
    catDummy.updateMatrix();
    catWhiteInst.setMatrixAt(idx, catDummy.matrix);
  });
  scene.add(catAmberInst, catWhiteInst);

  const bankTex = terrainTex.clone();
  bankTex.needsUpdate = true;
  bankTex.repeat.set(2, 2);
  const bankGeo = new THREE.BufferGeometry();
  bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  bankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bankUVs, 2));
  bankGeo.setIndex(bankIndices);
  bankGeo.computeVertexNormals();
  const bankMat = new THREE.MeshLambertMaterial({
    map: bankTex,
    color: 0x4b5c48,
    side: THREE.DoubleSide,
  });
  const bankMesh = new THREE.Mesh(bankGeo, bankMat);
  scene.add(bankMesh);

  // Soft brushed matte-galvanized steel W-Beam guardrails (zero harsh white specular glare!)
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x8e969f,
    metalness: 0.22,
    roughness: 0.64,
    envMapIntensity: 0.35,
  });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6b727c });
  const postGeo = new THREE.BoxGeometry(0.18, 0.98, 0.18);

  for (const railList of [leftRailPts, rightRailPts]) {
    const curve = new THREE.CatmullRomCurve3(railList, isLoop);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.16, 6, isLoop), railMat);
    scene.add(tube);
  }

  // Guardrail Posts, Soft Weathered Curbs, Real Japanese Chevrons, Streetlights, and PBR Cedar Trees
  const postPositions = [];
  const curbRedMat = new THREE.MeshLambertMaterial({ color: 0x9e5358 });
  const curbWhiteMat = new THREE.MeshLambertMaterial({ color: 0xc2c7cc });
  const curbGeo = new THREE.BoxGeometry(0.88, 0.16, 3.6);

  const chevronTex = createChevronTexture();
  const chevronMat = new THREE.MeshLambertMaterial({ map: chevronTex });
  const chevronGeo = new THREE.BoxGeometry(2.0, 1.35, 0.12);

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x565e68, roughness: 0.55, metalness: 0.35 });
  const armGeo = new THREE.BoxGeometry(2.1, 0.12, 0.12);
  const lampHeadGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b2,
    emissive: new THREE.Color(0xffd28a),
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  const lampHaloMat = new THREE.SpriteMaterial({
    map: createLampHaloTexture('rgba(255,228,175,0.75)', 'rgba(255,182,95,0.22)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const roadLampPoolGeo = new THREE.PlaneGeometry(14.5, 14.5);
  roadLampPoolGeo.rotateX(-Math.PI / 2);
  const roadLampPoolMat = new THREE.MeshBasicMaterial({
    map: createLampHaloTexture('rgba(255,220,152,0.26)', 'rgba(255,174,86,0.08)'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const nightLampsGroup = new THREE.Group();
  scene.add(nightLampsGroup);

  // Fast, lush Japanese Cedar / Alpine Pine Foliage (keeps mobile fill-rate at 60 FPS while reacting to sun & hemisphere light!)
  const treeTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.2, 6);
  const treeTrunkMat = new THREE.MeshLambertMaterial({ color: 0x453528 });
  const pineCardGeo = new THREE.PlaneGeometry(8.4, 11.4);
  const pineCardTex = createPineFoliageCardTexture();
  const treeFoliageMat = new THREE.MeshLambertMaterial({
    map: pineCardTex,
    color: 0xffffff,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });

  // Shared weathered PBR Japanese concrete material for Rock-Shed Gallery & Cliff Retaining Walls
  const concreteTex = createConcreteWallTexture();
  concreteTex.repeat.set(1, 1);
  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0xd4d8dc,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  // Rock-Shed Snow Gallery spans uphill sweeping section i=38..58 (visible right after Turn 1!)
  const ROCK_SHED_START = 38;
  const ROCK_SHED_END = 58;
  const inRockShed = (idx) => idx >= ROCK_SHED_START - 1 && idx <= ROCK_SHED_END + 1;

  // Inner mountain retaining wall segments (+r side hugging central massif)
  const wallRanges = [
    [18, 36],
    [62, 98],
    [128, 156],
    [216, 266],
    [282, 316],
  ];
  const inRetainingWall = (idx) => wallRanges.some(([a, b]) => idx >= a && idx <= b);

  const treesToPlace = [];
  const rocksToPlace = [];
  const bushesToPlace = [];
  const delineatorsToPlace = [];
  const utilPolesToPlace = [];
  const mirrorPoleMat = new THREE.MeshLambertMaterial({ color: 0xdba824 });
  const mirrorHoodMat = new THREE.MeshLambertMaterial({ color: 0xe35418 });
  const mirrorGlassMat = new THREE.MeshLambertMaterial({ color: 0xe4f0fa });
  const mirrorPoleGeo = new THREE.CylinderGeometry(0.06, 0.075, 3.6, 6);
  const mirrorHoodGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 10);
  const mirrorDiscGeo = new THREE.CircleGeometry(0.46, 10);

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const r = track.getRight(p);
    const bankSin = Math.sin(track.getBank(i));
    const heading = Math.atan2(p.tx, p.tz);
    const insideShed = inRockShed(i);

    if (i % 2 === 0) {
      const rw = halfW + 0.6;
      postPositions.push([p.x - r.x * rw, p.y - halfW * bankSin + 0.45, p.z - r.z * rw]);
      postPositions.push([p.x + r.x * rw, p.y + halfW * bankSin + 0.45, p.z + r.z * rw]);
    }

    const absCurv = Math.abs(p.curvature);
    if (absCurv > 0.013) {
      const innerSign = p.curvature > 0 ? 1 : -1;
      const curbMesh = new THREE.Mesh(curbGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
      const cw = halfW - 0.55;
      curbMesh.position.set(p.x + r.x * cw * innerSign, p.y + 0.08, p.z + r.z * cw * innerSign);
      curbMesh.rotation.y = heading;
      curbMesh.receiveShadow = true;
      scene.add(curbMesh);

      if (i % 4 === 0 && absCurv > 0.018 && !insideShed) {
        const outSign = -innerSign;
        const sw = halfW + 1.8;
        const sign = new THREE.Mesh(chevronGeo, chevronMat);
        sign.position.set(p.x + r.x * sw * outSign, p.y + 2.0, p.z + r.z * sw * outSign);
        sign.lookAt(p.x - p.tx * 15, p.y + 2.0, p.z - p.tz * 15);
        scene.add(sign);
      }

      // Iconic Japanese Touge Orange Convex Hairpin Safety Mirror at sharp corners!
      if (i % 9 === 0 && absCurv > 0.017 && !insideShed) {
        const outSign = -innerSign;
        const mw = halfW + 1.65;
        const mx = p.x + r.x * mw * outSign;
        const mz = p.z + r.z * mw * outSign;
        const mGrp = new THREE.Group();
        mGrp.position.set(mx, p.y, mz);
        mGrp.lookAt(p.x - p.tx * 22, p.y, p.z - p.tz * 22);

        const mPole = new THREE.Mesh(mirrorPoleGeo, mirrorPoleMat);
        mPole.position.y = 1.8;
        mGrp.add(mPole);

        const hood = new THREE.Mesh(mirrorHoodGeo, mirrorHoodMat);
        hood.rotation.x = Math.PI / 2;
        hood.position.set(0, 3.45, 0.04);
        mGrp.add(hood);

        const disc = new THREE.Mesh(mirrorDiscGeo, mirrorGlassMat);
        disc.position.set(0, 3.45, 0.12);
        mGrp.add(disc);
        scene.add(mGrp);
      }
    }

    // Crisp Japanese reflective roadside delineator guide posts along outer mountain edge
    if (i % 4 === 0 && !insideShed) {
      const dw = halfW + 0.92;
      delineatorsToPlace.push([p.x - r.x * dw, p.y, p.z - r.z * dw]);
    }

    // Mountain highway utility poles with crossarms along outer shoulder
    if (i % 12 === 4 && !insideShed) {
      const uw = halfW + 4.3;
      utilPolesToPlace.push([p.x - r.x * uw, p.y - 0.6, p.z - r.z * uw, heading]);
    }

    if (i % 12 === 0 && !insideShed) {
      const side = (i / 12) % 2 === 0 ? 1 : -1;
      const lw = halfW + 1.4;
      const px = p.x + r.x * lw * side;
      const pz = p.z + r.z * lw * side;

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, p.y + 3.7, pz);
      scene.add(pole);

      const bx = p.x + r.x * (halfW - 0.6) * side;
      const bz = p.z + r.z * (halfW - 0.6) * side;

      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set((px + bx) * 0.5, p.y + 7.45, (pz + bz) * 0.5);
      arm.rotation.y = heading;
      scene.add(arm);

      const bulb = new THREE.Mesh(lampHeadGeo, lampMat);
      bulb.position.set(bx, p.y + 7.35, bz);
      scene.add(bulb);

      const halo = new THREE.Sprite(lampHaloMat);
      halo.position.set(bx, p.y + 7.35, bz);
      halo.scale.set(4.8, 4.8, 1);
      nightLampsGroup.add(halo);

      const roadPool = new THREE.Mesh(roadLampPoolGeo, roadLampPoolMat);
      roadPool.position.set(p.x + r.x * (halfW - 3.6) * side, p.y + 0.062, p.z + r.z * (halfW - 3.6) * side);
      nightLampsGroup.add(roadPool);
    }

    // Lush layered Japanese cedar forest flanking the mountain road (avoiding rock-shed interior & adjacent bends)
    if (i % 2 === 0) {
      for (const side of [-1, 1]) {
        if (insideShed && side === 1) continue;
        const minTreeOff = insideShed ? 9.5 : 6.8;
        const offset = halfW + minTreeOff + ((i * 19 + (side > 0 ? 11 : 4)) % 18);
        const tx = p.x + r.x * offset * side;
        const tz = p.z + r.z * offset * side;
        if (!isClearOfRoad(tx, tz, halfW + 5.8)) continue;
        const ty = p.y - 2.2 - ((offset - halfW) * 0.42);
        const s = 0.85 + ((i * 7 + (side > 0 ? 2 : 0)) % 6) * 0.14;
        const yaw = ((i * 1.37) % (Math.PI * 2));
        treesToPlace.push([tx, ty, tz, s, yaw]);
      }
    }

    // Jagged granite rock outcrops flanking hillside embankments & cliff bases
    if (i % 5 === 0) {
      for (const side of [-1, 1]) {
        if (insideShed && side === 1) continue;
        if (side === 1 && inRetainingWall(i) && (i % 10 === 0)) continue;
        const off = halfW + 2.8 + ((i * 13 + (side > 0 ? 7 : 2)) % 9);
        const rx = p.x + r.x * off * side;
        const rz = p.z + r.z * off * side;
        if (!isClearOfRoad(rx, rz, halfW + 2.6)) continue;
        const ry = p.y - 0.8 - (off - halfW) * 0.34;
        const sx = 1.3 + ((i * 5 + (side > 0 ? 3 : 1)) % 5) * 0.44;
        const sy = 0.9 + ((i * 3 + (side > 0 ? 1 : 4)) % 4) * 0.36;
        const sz = 1.2 + ((i * 7 + (side > 0 ? 2 : 0)) % 5) * 0.38;
        rocksToPlace.push([rx, ry, rz, sx, sy, sz, (i * 0.9 + side) % 6.28]);
      }
    }

    // Dense alpine roadside bushes & scrub tucked directly outside guardrails
    if (i % 4 === 1) {
      for (const side of [-1, 1]) {
        if (insideShed) continue;
        if (side === 1 && inRetainingWall(i)) continue;
        const off = halfW + 2.1 + ((i * 11 + (side > 0 ? 5 : 1)) % 4);
        const bx = p.x + r.x * off * side;
        const bz = p.z + r.z * off * side;
        if (!isClearOfRoad(bx, bz, halfW + 1.9)) continue;
        const by = p.y - 0.15 - (off - halfW) * 0.24;
        const bs = 1.05 + ((i * 7 + (side > 0 ? 2 : 0)) % 5) * 0.24;
        bushesToPlace.push([bx, by, bz, bs, (i * 1.1) % 6.28]);
      }
    }
  }

  // ---- Build Iconic Japanese Mountain Concrete Rock-Shed / Snow Gallery (Uphill Sector 1, i=38..58) ----
  {
    const shedPos = [];
    const shedUV = [];
    const shedIdx = [];
    const pillarPositions = [];
    const shedLampGroup = new THREE.Group();
    const shedLampMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
    const shedFixtureGeo = new THREE.BoxGeometry(2.6, 0.18, 0.45);
    const roofHInner = 6.5;
    const roofHOuter = 5.8;
    const innerOff = halfW + 1.15;
    const outerOff = halfW + 1.15;

    let vLen = 0;
    const count = ROCK_SHED_END - ROCK_SHED_START;
    for (let k = 0; k <= count; k++) {
      const idx = ROCK_SHED_START + k;
      const p = pts[idx % n];
      const r = track.getRight(p);
      if (k > 0) {
        const prev = pts[(idx - 1) % n];
        vLen += Math.hypot(p.x - prev.x, p.z - prev.z) / 8.0;
      }

      // Inner cliff wall bottom -> inner roof corner -> outer roof overhang -> outer roof lip
      const ix = p.x + r.x * innerOff;
      const iz = p.z + r.z * innerOff;
      const ox = p.x - r.x * outerOff;
      const oz = p.z - r.z * outerOff;

      // 4 cross-section vertices per station: 0=wallBot, 1=wallTop/roofIn, 2=roofOutTop, 3=roofOutFasciaBot
      shedPos.push(
        ix, p.y - 1.2, iz,
        ix, p.y + roofHInner, iz,
        ox, p.y + roofHOuter, oz,
        ox, p.y + roofHOuter - 0.65, oz
      );
      shedUV.push(
        vLen, 0,
        vLen, 1,
        vLen, 2.6,
        vLen, 2.75
      );

      if (k < count) {
        const b = k * 4;
        // Inner vertical wall quad
        shedIdx.push(b, b + 1, b + 4, b + 1, b + 5, b + 4);
        // Overhead concrete canopy roof quad
        shedIdx.push(b + 1, b + 2, b + 5, b + 2, b + 6, b + 5);
        // Outer fascia beam quad
        shedIdx.push(b + 2, b + 3, b + 6, b + 3, b + 7, b + 6);
      }

      // Thick concrete colonnade pillars along outer valley side letting shafts of daylight stream in!
      if (k % 2 === 0) {
        pillarPositions.push([ox, p.y + roofHOuter * 0.5 - 0.4, oz, Math.atan2(p.tx, p.tz)]);
      }

      // Warm overhead sodium gallery lights & subtle road pools
      if (k > 0 && k < count && k % 3 === 0) {
        const fix = new THREE.Mesh(shedFixtureGeo, shedLampMat);
        fix.position.set(p.x, p.y + 6.02, p.z);
        fix.rotation.y = Math.atan2(p.tx, p.tz);
        shedLampGroup.add(fix);

        const pool = new THREE.Mesh(roadLampPoolGeo, roadLampPoolMat);
        pool.position.set(p.x, p.y + 0.068, p.z);
        shedLampGroup.add(pool);
      }
    }

    const shedGeo = new THREE.BufferGeometry();
    shedGeo.setAttribute('position', new THREE.Float32BufferAttribute(shedPos, 3));
    shedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(shedUV, 2));
    shedGeo.setIndex(shedIdx);
    shedGeo.computeVertexNormals();
    const shedMesh = new THREE.Mesh(shedGeo, concreteMat);
    scene.add(shedMesh);
    scene.add(shedLampGroup);

    // Instanced outer concrete colonnade pillars
    const shedPillarGeo = new THREE.BoxGeometry(0.92, roofHOuter + 0.8, 0.92);
    const shedPillarInst = new THREE.InstancedMesh(shedPillarGeo, concreteMat, pillarPositions.length);
    const pDummy = new THREE.Object3D();
    pillarPositions.forEach(([x, y, z, yaw], i) => {
      pDummy.position.set(x, y, z);
      pDummy.rotation.set(0, yaw, 0);
      pDummy.scale.set(1, 1, 1);
      pDummy.updateMatrix();
      shedPillarInst.setMatrixAt(i, pDummy.matrix);
    });
    scene.add(shedPillarInst);

    // Black & yellow diagonal hazard portal beams at rock-shed entrance & exit!
    const portalMat = new THREE.MeshLambertMaterial({ map: createHazardPortalTexture() });
    const portalGeo = new THREE.BoxGeometry(track.roadWidth + 2.4, 0.72, 0.56);
    for (const pIdx of [ROCK_SHED_START, ROCK_SHED_END]) {
      const pt = pts[pIdx % n];
      const beam = new THREE.Mesh(portalGeo, portalMat);
      beam.position.set(pt.x, pt.y + 5.78, pt.z);
      beam.rotation.y = Math.atan2(pt.tx, pt.tz);
      scene.add(beam);
    }
  }

  // ---- Build Ribbed Concrete Cliff Retaining Walls (Shotcrete) Along Steep Inner Mountain Curves ----
  {
    const wallPos = [];
    const wallUV = [];
    const wallIdx = [];
    let vBase = 0;

    for (const [startI, endI] of wallRanges) {
      let uDist = 0;
      const steps = endI - startI;
      for (let k = 0; k <= steps; k++) {
        const idx = (startI + k) % n;
        const p = pts[idx];
        const r = track.getRight(p);
        if (k > 0) {
          const prev = pts[(startI + k - 1) % n];
          uDist += Math.hypot(p.x - prev.x, p.z - prev.z) / 8.5;
        }
        const botOff = halfW + 1.25;
        const topOff = halfW + 2.85; // Natural hillside concrete batter lean
        wallPos.push(
          p.x + r.x * botOff, p.y - 1.2, p.z + r.z * botOff,
          p.x + r.x * topOff, p.y + 5.4, p.z + r.z * topOff
        );
        wallUV.push(uDist, 0, uDist, 1);

        if (k < steps) {
          const a = vBase + k * 2;
          wallIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      vBase += (steps + 1) * 2;
    }

    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
    wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUV, 2));
    wallGeo.setIndex(wallIdx);
    wallGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(wallGeo, concreteMat));
  }

  // ---- Iconic Japanese Mountain Concrete Rain Gutter (Initial D Inner Ditch!) ----
  {
    const gutPos = [];
    const gutIdx = [];
    for (let i = 0; i <= segCount; i++) {
      const p = pts[i % n];
      const r = track.getRight(p);
      const gIn = halfW - 0.12;
      const gOut = halfW + 0.56;
      gutPos.push(
        p.x + r.x * gIn, p.y + 0.055, p.z + r.z * gIn,
        p.x + r.x * (gIn + 0.28), p.y - 0.14, p.z + r.z * (gIn + 0.28),
        p.x + r.x * gOut, p.y + 0.08, p.z + r.z * gOut
      );
      if (i < segCount) {
        const b = i * 3;
        gutIdx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3);
        gutIdx.push(b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);
      }
    }
    const gutGeo = new THREE.BufferGeometry();
    gutGeo.setAttribute('position', new THREE.Float32BufferAttribute(gutPos, 3));
    gutGeo.setIndex(gutIdx);
    gutGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(gutGeo, new THREE.MeshLambertMaterial({ color: 0x6f7479, side: THREE.DoubleSide })));
  }

  // ---- Instanced Motorsport Red/White Tire Barrier Stacks Outside Tight Hairpins (2 draw calls!) ----
  {
    const redTires = [];
    const whiteTires = [];
    for (let i = 0; i < n; i += 2) {
      const p = pts[i];
      const absC = Math.abs(p.curvature);
      if (absC <= 0.019 || inRockShed(i)) continue;
      const r = track.getRight(p);
      const outSign = p.curvature > 0 ? -1 : 1;
      const off = halfW + 1.28;
      const tx = p.x + r.x * off * outSign;
      const tz = p.z + r.z * off * outSign;
      if (!isClearOfRoad(tx, tz, halfW + 0.9)) continue;
      const bucket = ((i / 2) % 2 === 0) ? redTires : whiteTires;
      bucket.push([tx, p.y + 0.34, tz]);
      bucket.push([tx, p.y + 0.94, tz]);
    }
    const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.56, 10);
    const tDummy = new THREE.Object3D();
    if (redTires.length > 0) {
      const redInst = new THREE.InstancedMesh(tireGeo, new THREE.MeshLambertMaterial({ color: 0xb8262e }), redTires.length);
      redTires.forEach(([x, y, z], idx) => {
        tDummy.position.set(x, y, z);
        tDummy.updateMatrix();
        redInst.setMatrixAt(idx, tDummy.matrix);
      });
      scene.add(redInst);
    }
    if (whiteTires.length > 0) {
      const whiteInst = new THREE.InstancedMesh(tireGeo, new THREE.MeshLambertMaterial({ color: 0xd8dce2 }), whiteTires.length);
      whiteTires.forEach(([x, y, z], idx) => {
        tDummy.position.set(x, y, z);
        tDummy.updateMatrix();
        whiteInst.setMatrixAt(idx, tDummy.matrix);
      });
      scene.add(whiteInst);
    }
  }

  // Scatter dense Japanese cedar trees up the lower & mid slopes of the central massif (0 extra draw calls!)
  for (let mIdx = 0; mIdx < 4; mIdx++) {
    const m = centralMassif[mIdx];
    const baseY = m.y - m.h * 0.5;
    for (let k = 0; k < 34; k++) {
      const ang = (k / 34) * Math.PI * 2 + m.seed * 0.7;
      const t = 0.14 + ((k * 17 + mIdx * 7) % 10) * 0.042; // 14%..52% up the forested foothills
      const bell = Math.pow(1 - t * 0.95, 1.18);
      const rad = m.r * bell * (0.96 + ((k * 3) % 5) * 0.025);
      const tx = m.x + Math.cos(ang) * rad;
      const tz = m.z + Math.sin(ang) * rad;
      if (!isClearOfRoad(tx, tz, halfW + 18)) continue;
      const ty = baseY + t * m.h - 2.6;
      const s = 1.2 + ((k * 5 + mIdx) % 6) * 0.22;
      treesToPlace.push([tx, ty, tz, s, ang]);
    }
  }

  const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const dummy = new THREE.Object3D();
  postPositions.forEach((pos, idx) => {
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(postInst);

  // Instanced Granite Rock Outcrops (1 draw call!)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rockPosAttr = rockGeo.attributes.position;
  for (let i = 0; i < rockPosAttr.count; i++) {
    const vx = rockPosAttr.getX(i);
    const vy = rockPosAttr.getY(i);
    const vz = rockPosAttr.getZ(i);
    const nFactor = 0.82 + 0.34 * Math.abs(Math.sin(vx * 3.7 + vy * 2.9 + vz * 4.1));
    rockPosAttr.setXYZ(i, vx * nFactor, vy * nFactor * 0.78, vz * nFactor);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: terrainTex });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rocksToPlace.length);
  const rockPalette = [
    new THREE.Color(0x6d7276),
    new THREE.Color(0x7c7b76),
    new THREE.Color(0x5c6268),
    new THREE.Color(0x696d65),
  ];
  rocksToPlace.forEach(([x, y, z, sx, sy, sz, yaw], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0.15 * (idx % 3), yaw, 0.1 * ((idx + 1) % 3));
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    rockInst.setColorAt(idx, rockPalette[idx % rockPalette.length]);
  });
  scene.add(rockInst);

  // Instanced Lush Roadside Alpine Scrub Bushes (1 draw call, crisp 20-tri low-poly volume!)
  const bushGeo = new THREE.IcosahedronGeometry(1.0, 0);
  bushGeo.scale(1.25, 0.72, 1.15);
  const bushMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushesToPlace.length);
  const bushPalette = [
    new THREE.Color(0x3a5f34),
    new THREE.Color(0x476d3b),
    new THREE.Color(0x2f522d),
    new THREE.Color(0x557640),
  ];
  bushesToPlace.forEach(([x, y, z, s, yaw], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    bushInst.setMatrixAt(idx, dummy.matrix);
    bushInst.setColorAt(idx, bushPalette[idx % bushPalette.length]);
  });
  scene.add(bushInst);

  // Instanced Japanese Reflective Red/White Roadside Delineator Posts (2 draw calls!)
  const delinPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6);
  const delinPostMat = new THREE.MeshLambertMaterial({ color: 0xe4e8ec });
  const delinCapGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.22, 6);
  const delinCapMat = new THREE.MeshBasicMaterial({ color: 0xe64528 });
  const delinPostInst = new THREE.InstancedMesh(delinPostGeo, delinPostMat, delineatorsToPlace.length);
  const delinCapInst = new THREE.InstancedMesh(delinCapGeo, delinCapMat, delineatorsToPlace.length);
  delineatorsToPlace.forEach(([x, y, z], idx) => {
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(x, y + 0.52, z);
    dummy.updateMatrix();
    delinPostInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(x, y + 0.88, z);
    dummy.updateMatrix();
    delinCapInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(delinPostInst, delinCapInst);

  // Instanced Japanese Mountain Utility Poles & Crossarms (2 draw calls!)
  const utilPoleGeo = new THREE.CylinderGeometry(0.14, 0.20, 11.5, 6);
  const utilPoleMat = new THREE.MeshLambertMaterial({ color: 0x564c44 });
  const utilArmGeo = new THREE.BoxGeometry(2.6, 0.16, 0.16);
  const utilPoleInst = new THREE.InstancedMesh(utilPoleGeo, utilPoleMat, utilPolesToPlace.length);
  const utilArmInst = new THREE.InstancedMesh(utilArmGeo, utilPoleMat, utilPolesToPlace.length);
  utilPolesToPlace.forEach(([x, y, z, yaw], idx) => {
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, yaw, 0);
    dummy.position.set(x, y + 5.75, z);
    dummy.updateMatrix();
    utilPoleInst.setMatrixAt(idx, dummy.matrix);
    dummy.position.set(x, y + 10.6, z);
    dummy.updateMatrix();
    utilArmInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(utilPoleInst, utilArmInst);

  // Iconic Touge Mountain Pass Overlook Shelter & Japanese Vending Machines (near start straight, valley side!)
  const overlookNightGroup = new THREE.Group();
  {
    const ovPt = pts[10];
    const ovR = track.getRight(ovPt);
    const ovGroup = new THREE.Group();
    const ovOff = halfW + 5.4;
    ovGroup.position.set(ovPt.x - ovR.x * ovOff, ovPt.y, ovPt.z - ovR.z * ovOff);
    ovGroup.rotation.y = Math.atan2(ovPt.tx, ovPt.tz);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 11.5), concreteMat);
    pad.position.set(0, -0.2, 0);
    ovGroup.add(pad);

    const timberMat = new THREE.MeshLambertMaterial({ color: 0x4b3b2e });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x2d383e });
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), timberMat);
        post.position.set(px, 1.8, pz);
        ovGroup.add(post);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.34, 9.2), roofMat);
    roof.position.set(0, 3.7, 0);
    roof.rotation.z = -0.10;
    ovGroup.add(roof);

    // Classic red & blue Japanese roadside vending machines facing the touge!
    const vendRed = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.15, 1.25), new THREE.MeshLambertMaterial({ color: 0xb82b32 }));
    vendRed.position.set(1.6, 1.08, -1.2);
    const vendBlue = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.15, 1.25), new THREE.MeshLambertMaterial({ color: 0x245896 }));
    vendBlue.position.set(1.6, 1.08, 0.4);
    ovGroup.add(vendRed, vendBlue);

    // Illuminated vending machine display fronts (visible dusk/night)
    const vendGlowRed = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.1), new THREE.MeshBasicMaterial({ color: 0xfff0d4 }));
    vendGlowRed.rotation.y = -Math.PI / 2;
    vendGlowRed.position.set(1.06, 1.38, -1.2);
    const vendGlowBlue = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.1), new THREE.MeshBasicMaterial({ color: 0xdaf0ff }));
    vendGlowBlue.rotation.y = -Math.PI / 2;
    vendGlowBlue.position.set(1.06, 1.38, 0.4);
    overlookNightGroup.add(vendGlowRed, vendGlowBlue);
    ovGroup.add(overlookNightGroup);

    scene.add(ovGroup);
  }

  const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treesToPlace.length);
  const cardAInst = new THREE.InstancedMesh(pineCardGeo, treeFoliageMat, treesToPlace.length);
  const cardBInst = new THREE.InstancedMesh(pineCardGeo, treeFoliageMat, treesToPlace.length);
  const treePalette = [
    new THREE.Color(0xdce6da),
    new THREE.Color(0xe6ece2),
    new THREE.Color(0xccdacb),
    new THREE.Color(0xe0e8d6),
    new THREE.Color(0xd2dfd4),
  ];

  treesToPlace.forEach(([x, y, z, s, yaw], idx) => {
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(s, s, s);
    dummy.position.set(x, y + 2.0 * s, z);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const cardY = y + 6.9 * s;
    dummy.position.set(x, cardY, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    cardAInst.setMatrixAt(idx, dummy.matrix);

    dummy.rotation.set(0, yaw + Math.PI * 0.5, 0);
    dummy.updateMatrix();
    cardBInst.setMatrixAt(idx, dummy.matrix);

    const col = treePalette[idx % treePalette.length];
    cardAInst.setColorAt(idx, col);
    cardBInst.setColorAt(idx, col);
  });
  scene.add(trunkInst, cardAInst, cardBInst);

  // ---- Load Real Poly Haven CC0 Photoscanned PBR Surface Textures (Asphalt, Cliff Rock & Alpine Terrain) ----
  const texLoader = new THREE.TextureLoader();

  // 1. Real Photoscanned Road Asphalt (Diffuse composited with road markings + Normal + Roughness)
  const asphaltImg = new Image();
  asphaltImg.onload = () => {
    const photoRoadMap = buildRoadMapFromPhoto(asphaltImg);
    roadMat.map = photoRoadMap;
    roadMat.needsUpdate = true;
  };
  asphaltImg.src = './static/assets/textures/asphalt_diff.jpg';

  texLoader.load('./static/assets/textures/asphalt_nor.jpg', (norTex) => {
    norTex.wrapS = THREE.RepeatWrapping;
    norTex.wrapT = THREE.RepeatWrapping;
    norTex.anisotropy = 8;
    roadMat.normalMap = norTex;
    roadMat.normalScale = new THREE.Vector2(0.65, 0.65);
    roadMat.bumpMap = null;
    roadMat.needsUpdate = true;
  });

  texLoader.load('./static/assets/textures/asphalt_rough.jpg', (roughTex) => {
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.anisotropy = 4;
    photoDryRoughTex = roughTex;
    if (roadSurface === 'dry') {
      roadMat.roughnessMap = roughTex;
      roadMat.needsUpdate = true;
    }
  });

  // 2. Real Photoscanned Cliff Rock (Mountain Massif + Roadside Granite Outcrops)
  texLoader.load('./static/assets/textures/rock_diff.jpg', (rockDiff) => {
    rockDiff.colorSpace = THREE.SRGBColorSpace;
    rockDiff.wrapS = THREE.RepeatWrapping;
    rockDiff.wrapT = THREE.RepeatWrapping;
    rockDiff.repeat.set(9, 9);
    rockDiff.anisotropy = 4;
    mountainMat.map = rockDiff;
    mountainMat.needsUpdate = true;

    const outcropDiff = rockDiff.clone();
    outcropDiff.needsUpdate = true;
    outcropDiff.repeat.set(1.5, 1.5);
    rockMat.map = outcropDiff;
    rockMat.needsUpdate = true;
  });

  texLoader.load('./static/assets/textures/rock_nor.jpg', (rockNor) => {
    rockNor.wrapS = THREE.RepeatWrapping;
    rockNor.wrapT = THREE.RepeatWrapping;
    rockNor.repeat.set(9, 9);
    mountainMat.normalMap = rockNor;
    mountainMat.normalScale = new THREE.Vector2(0.72, 0.72);
    mountainMat.needsUpdate = true;
  });

  // 3. Real Photoscanned Alpine Forest Floor (Valley Floor + Hillside Embankments)
  texLoader.load('./static/assets/textures/terrain_diff.jpg', (terrDiff) => {
    terrDiff.colorSpace = THREE.SRGBColorSpace;
    terrDiff.wrapS = THREE.RepeatWrapping;
    terrDiff.wrapT = THREE.RepeatWrapping;
    terrDiff.repeat.set(52, 52);
    terrDiff.anisotropy = 4;
    groundMat.map = terrDiff;
    groundMat.needsUpdate = true;

    const bankPhoto = terrDiff.clone();
    bankPhoto.needsUpdate = true;
    bankPhoto.repeat.set(2.4, 2.4);
    bankMat.map = bankPhoto;
    bankMat.needsUpdate = true;
  });

  // ---- Realistic Japanese Steel Highway Gantries (Valley Start/Finish & Summit Crest +118m — zero flashy neon!) ----
  const pillarGeo = new THREE.BoxGeometry(0.75, 9.2, 0.75);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x626a74, metalness: 0.55, roughness: 0.42 });

  const createGantry = (pt, label) => {
    const gantry = new THREE.Group();
    gantry.position.set(pt.x, pt.y, pt.z);
    gantry.rotation.y = Math.atan2(pt.tx, pt.tz);

    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfW - 0.85, 4.6, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(halfW + 0.85, 4.6, 0);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 2.4, 0.52, 0.52), pillarMat);
    crossBeam.position.set(0, 8.6, -0.35);
    gantry.add(leftPillar, rightPillar, crossBeam);

    const bannerMat = new THREE.MeshStandardMaterial({
      map: createBannerTexture(label, false),
      roughness: 0.48,
      metalness: 0.08,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 1.4, 2.2, 0.32), bannerMat);
    banner.position.set(0, 8.6, 0.05);
    gantry.add(banner);

    // Subtle painted white start/finish threshold line on asphalt
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(track.roadWidth - 1.4, 1.4),
      new THREE.MeshBasicMaterial({ color: 0xdce0e5, transparent: true, opacity: 0.72 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.075, 0);
    gantry.add(strip);

    scene.add(gantry);
    return { bannerMat };
  };

  const startGantry = createGantry(pts[0], 'AKINA PURSUIT  •  MOUNTAIN PASS');
  let summitIdx = 0;
  for (let i = 1; i < n; i++) {
    if (pts[i].y > pts[summitIdx].y) summitIdx = i;
  }
  const summitGantry = createGantry(pts[summitIdx], 'SUMMIT RIDGE  •  118M');

  // ---- Dynamic Overhead Car-Paint Reflection Light (glides across hood & roof under streetlamps & tunnel!) ----
  const carGlideLight = new THREE.PointLight(0xffe0aa, 0, 24, 1.6);
  scene.add(carGlideLight);

  // ---- Subtle After-Rain Drizzle Streaks (only active in DAMP road mode, 1 draw call!) ----
  const rainCount = 260;
  const rainPos = new Float32Array(rainCount * 6);
  const rainOffsets = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 38;
    rainOffsets[i * 3 + 1] = Math.random() * 18;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 38;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd8e4f2,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  scene.add(rainLines);

  let baseFogDensity = 0.00062;
  let baseFogColor = new THREE.Color(0xcedae2);

  const applyRoadMaterialState = () => {
    const isDamp = roadSurface === 'damp';
    if (isDamp) {
      roadMat.roughnessMap = dampRoughTex;
      roadMat.roughness = activeThemeName === 'night' ? 0.62 : activeThemeName === 'sunset' ? 0.68 : 0.72;
      roadMat.metalness = activeThemeName === 'night' ? 0.12 : 0.08;
      roadMat.envMapIntensity = activeThemeName === 'night' ? 0.68 : activeThemeName === 'sunset' ? 0.48 : 0.42;
      // Wet asphalt darkens naturally when soaked — rich dark glossy charcoal with zero whiteout glare!
      roadMat.color.setHex(activeThemeName === 'night' ? 0x768292 : activeThemeName === 'sunset' ? 0x787e88 : 0x828c98);
    } else {
      roadMat.roughnessMap = photoDryRoughTex || dryRoughTex;
      roadMat.roughness = activeThemeName === 'day' ? 0.90 : activeThemeName === 'sunset' ? 0.86 : 0.82;
      roadMat.metalness = activeThemeName === 'night' ? 0.05 : 0.03;
      roadMat.envMapIntensity = activeThemeName === 'day' ? 0.22 : activeThemeName === 'sunset' ? 0.28 : 0.34;
      roadMat.color.setHex(0xffffff);
    }
    roadMat.needsUpdate = true;
    rainLines.visible = isDamp;
    rainMat.opacity = activeThemeName === 'day' ? 0.18 : 0.24;
  };

  const applyLoadedHdriToScene = (t) => {
    const entry = hdrCache[t];
    if (!entry) return false;
    scene.environment = entry.env;
    scene.background = entry.bg;
    scene.backgroundBlurriness = 0;
    scene.backgroundIntensity = t === 'day' ? 0.96 : t === 'sunset' ? 0.84 : 0.74;
    skyDome.visible = false;
    sunGroup.visible = false;
    moonGroup.visible = false;
    stars.visible = false;
    return true;
  };

  // Soft-knee HDR radiance rolloff: preserves rich photographic sky clouds & metallic clearcoat
  // while taming extreme 100.0+ solar/lunar disc pixels so Selective Bloom NEVER washes out the horizon or wet road!
  rgbeLoader.setDataType(THREE.FloatType);
  const tameHdriRadiance = (hdrTex) => {
    const data = hdrTex && hdrTex.image && hdrTex.image.data;
    if (!data || !(data instanceof Float32Array)) return;
    const knee = 1.10;
    const headroom = 0.72;
    for (let i = 0; i < data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = data[i + c];
        if (v > knee) {
          data[i + c] = knee + Math.tanh((v - knee) * 0.45) * headroom;
        }
      }
    }
    hdrTex.needsUpdate = true;
  };

  const ensureHdriTheme = (t) => {
    if (hdrCache[t] || hdrLoading[t]) return;
    hdrLoading[t] = true;
    rgbeLoader.load(
      `./static/assets/hdri/${t}.hdr`,
      (hdrTex) => {
        tameHdriRadiance(hdrTex);
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const envTex = hdrPmrem.fromEquirectangular(hdrTex).texture;
        hdrCache[t] = { env: envTex, bg: hdrTex };
        hdrLoading[t] = false;
        if (activeThemeName === t) {
          applyLoadedHdriToScene(t);
        }
      },
      undefined,
      (err) => {
        hdrLoading[t] = false;
        console.warn(`HDRI load failed for ${t}, keeping procedural sky:`, err);
      }
    );
  };

  return {
    applyTheme(theme) {
      const t = theme === 'day' || theme === 'sunset' ? theme : 'night';
      activeThemeName = t;
      skyMat.map = skyTextures[t];
      skyMat.needsUpdate = true;

      const hasRealHdri = applyLoadedHdriToScene(t);
      if (!hasRealHdri) {
        scene.environment = envMaps[t];
        scene.background = fallbackBgColor;
        skyDome.visible = true;
        ensureHdriTheme(t);
      }

      if (t === 'day') {
        baseFogColor.setHex(0xcbd8e0);
        baseFogDensity = 0.00052;
        fallbackBgColor.setHex(0xa8c2d6);
        hemi.color.setHex(0xe2edf6);
        hemi.groundColor.setHex(0x667362);
        hemi.intensity = 1.42;
        keyLight.color.setHex(0xfcf3e6);
        keyLight.intensity = 1.65;
        keyOffset.set(72, 110, 58);
        rimLight.color.setHex(0xbcd4e8);
        rimLight.intensity = 0.42;
        groundMat.color.setHex(0x708268);
        bankMat.color.setHex(0x76846e);
        mountainMat.color.setHex(0xd8ded6);
        distantRangeMat.color.setHex(0x95afc4);
        concreteMat.color.setHex(0xc8ccd0);
        rockMat.color.setHex(0xc2c6c8);
        bushMat.color.setHex(0xc8d4c2);
        treeFoliageMat.color.setHex(0xd6e0d4);
        lakeMat.color.setHex(0x4a7a98);
        lampMat.color.setHex(0x9ca4ae);
        lampMat.emissiveIntensity = 0.05;
        catEyeAmberMat.emissiveIntensity = 0.25;
        catEyeWhiteMat.emissiveIntensity = 0.18;
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = false;
        nightLampsGroup.visible = false;
        overlookNightGroup.visible = false;
        sunGroup.visible = !hasRealHdri;
        sunMat.color.setHex(0xfaf2e2);
        sunMesh.position.set(cx + 820, 680, cz + 680);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 1.02;
        if (bloomPass) bloomPass.strength = 0.12;
      } else if (t === 'sunset') {
        baseFogColor.setHex(0xa6897f);
        baseFogDensity = 0.00066;
        fallbackBgColor.setHex(0x7c686d);
        hemi.color.setHex(0xf0cfb4);
        hemi.groundColor.setHex(0x4b4442);
        hemi.intensity = 1.22;
        keyLight.color.setHex(0xf2ba8a);
        keyLight.intensity = 1.50;
        keyOffset.set(95, 46, 76);
        rimLight.color.setHex(0x9aaec8);
        rimLight.intensity = 0.44;
        groundMat.color.setHex(0x5c6256);
        bankMat.color.setHex(0x68655c);
        mountainMat.color.setHex(0xc2b5aa);
        distantRangeMat.color.setHex(0x867880);
        concreteMat.color.setHex(0xb2aba4);
        rockMat.color.setHex(0xaca49c);
        bushMat.color.setHex(0x9aa28e);
        treeFoliageMat.color.setHex(0xa6ad9a);
        lakeMat.color.setHex(0x645c60);
        lampMat.color.setHex(0xf4d8a4);
        lampMat.emissiveIntensity = 1.65;
        catEyeAmberMat.emissiveIntensity = 1.35;
        catEyeWhiteMat.emissiveIntensity = 1.15;
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        overlookNightGroup.visible = true;
        sunGroup.visible = !hasRealHdri;
        sunMat.color.setHex(0xf4cc96);
        sunMesh.position.set(cx + 880, 210, cz + 720);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 0.98;
        if (bloomPass) bloomPass.strength = 0.16;
      } else {
        baseFogColor.setHex(0x212d42);
        baseFogDensity = 0.00088;
        fallbackBgColor.setHex(0x182234);
        hemi.color.setHex(0x94accf);
        hemi.groundColor.setHex(0x2d3842);
        hemi.intensity = 1.12;
        keyLight.color.setHex(0xcfdcf0);
        keyLight.intensity = 1.08;
        keyOffset.set(55, 88, -62);
        rimLight.color.setHex(0xd6bc9a);
        rimLight.intensity = 0.38;
        groundMat.color.setHex(0x364840);
        bankMat.color.setHex(0x3f4e48);
        mountainMat.color.setHex(0x6a7c8a);
        distantRangeMat.color.setHex(0x35465d);
        concreteMat.color.setHex(0x6e7884);
        rockMat.color.setHex(0x68727c);
        bushMat.color.setHex(0x50685c);
        treeFoliageMat.color.setHex(0x62786c);
        lakeMat.color.setHex(0x243a50);
        lampMat.color.setHex(0xf4dfb4);
        lampMat.emissiveIntensity = 1.85;
        catEyeAmberMat.emissiveIntensity = 1.65;
        catEyeWhiteMat.emissiveIntensity = 1.45;
        moonGroup.visible = !hasRealHdri;
        stars.visible = !hasRealHdri;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        overlookNightGroup.visible = true;
        sunGroup.visible = false;
        renderer.toneMappingExposure = 1.04;
        if (bloomPass) bloomPass.strength = 0.22;
      }

      applyRoadMaterialState();
      fog.color.copy(baseFogColor);
      fog.density = baseFogDensity;
    },

    applySurface(surface) {
      roadSurface = surface === 'damp' ? 'damp' : 'dry';
      applyRoadMaterialState();
    },

    updateShadowTarget(x, y, z) {
      keyLight.target.position.set(x, y, z);
      keyLight.position.set(x + keyOffset.x, y + keyOffset.y, z + keyOffset.z);
    },

    // Glides a soft specular PointLight across the player's clearcoat paint under tunnel lamps & streetlights + animates rain!
    updateDynamicEffects(playerObj, dt) {
      if (playerObj) {
        const idx = ((playerObj.trackIndex % n) + n) % n;
        const inTunnel = inRockShed(idx);
        const lampsOn = activeThemeName !== 'day';
        if (inTunnel || lampsOn) {
          // Periodic overhead spacing (every 3 segments in tunnel, every 8 segments on open road)
          const period = inTunnel ? 3 : 8;
          const nearestLampIdx = Math.round(idx / period) * period;
          const lp = pts[((nearestLampIdx % n) + n) % n];
          const dx = playerObj.x - lp.x;
          const dz = playerObj.z - lp.z;
          const dist2 = dx * dx + dz * dz;
          const maxR2 = inTunnel ? 180 : 340;
          const falloff = clamp(1 - dist2 / maxR2, 0, 1);
          carGlideLight.position.set(lp.x, lp.y + (inTunnel ? 4.6 : 6.4), lp.z);
          carGlideLight.color.setHex(inTunnel ? 0xffdfb0 : 0xffd699);
          carGlideLight.intensity = falloff * falloff * (inTunnel ? 24 : activeThemeName === 'night' ? 18 : 11);
        } else {
          carGlideLight.intensity = 0;
        }
      }

      // Animate subtle after-rain drizzle anchored around the active camera
      if (rainLines.visible && camera) {
        const posArr = rainGeo.attributes.position.array;
        const fallSpd = 21.0;
        const cxCam = camera.position.x;
        const cyCam = camera.position.y;
        const czCam = camera.position.z;
        for (let i = 0; i < rainCount; i++) {
          let oy = rainOffsets[i * 3 + 1] - fallSpd * dt;
          if (oy < -4) oy += 18;
          rainOffsets[i * 3 + 1] = oy;
          const rx = cxCam + rainOffsets[i * 3];
          const ry = cyCam + oy - 2;
          const rz = czCam + rainOffsets[i * 3 + 2];
          const base = i * 6;
          posArr[base] = rx;
          posArr[base + 1] = ry;
          posArr[base + 2] = rz;
          posArr[base + 3] = rx - 0.14;
          posArr[base + 4] = ry - 0.72;
          posArr[base + 5] = rz - 0.12;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
    },

    getEnvReverb(trackIndex) {
      const idx = ((trackIndex % n) + n) % n;
      if (inRockShed(idx)) return 0.92;
      if (inRetainingWall(idx)) return 0.36;
      return 0.08;
    },

    updateBanners() {
      startGantry.bannerMat.map = createBannerTexture('AKINA × HAKONE  •  MOUNTAIN PASS', false);
      startGantry.bannerMat.needsUpdate = true;

      summitGantry.bannerMat.map = createBannerTexture('SUMMIT RIDGE  •  118M', false);
      summitGantry.bannerMat.needsUpdate = true;
    },

    // Gentle mountain summit mist when crossing the 118m ridge (Sector 2)
    updateDeathAreaFog(intensity, dt) {
      const targetDensity = baseFogDensity + intensity * 0.0028 + (roadSurface === 'damp' ? 0.00018 : 0);
      fog.density += (targetDensity - fog.density) * (1 - Math.exp(-3.0 * dt));
      const mistCol = skyTheme === 'day' ? 0xd2dce2 : skyTheme === 'sunset' ? 0xa4928c : 0x364352;
      const targetCol = baseFogColor.clone().lerp(new THREE.Color(mistCol), intensity * 0.55);
      fog.color.lerp(targetCol, 1 - Math.exp(-3.0 * dt));
    },
  };
}

// ---- AAA Visual FX System (Continuous Ribbon Skid Marks, Taillight-Lit Tire Smoke, Damp Spray & Sparks) ----
class DriftEffects {
  constructor(scene) {
    this.smokePool = [];
    this.smokeIdx = 0;
    const smokeTex = createSmokeSpriteTexture();
    for (let i = 0; i < 160; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: 0xe6e9ee,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Sprite(mat);
      mesh.visible = false;
      scene.add(mesh);
      this.smokePool.push({ mesh, mat, life: 0, maxLife: 0.86, vx: 0, vy: 0, vz: 0, baseOpacity: 0.34, growRate: 2.8 });
    }

    // Continuous smooth dual-tire rubber skid ribbon ring buffer (1 single draw call for 720 curved segments!)
    this.maxSkids = 720;
    this.skidIdx = 0;
    const vertsPerQuad = 6; // 2 triangles per continuous quad segment
    this.skidPositions = new Float32Array(this.maxSkids * vertsPerQuad * 3);
    this.skidColors = new Float32Array(this.maxSkids * vertsPerQuad * 3);
    this.skidGeo = new THREE.BufferGeometry();
    this.skidGeo.setAttribute('position', new THREE.BufferAttribute(this.skidPositions, 3));
    this.skidGeo.setAttribute('color', new THREE.BufferAttribute(this.skidColors, 3));
    this.skidMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.skidMesh = new THREE.Mesh(this.skidGeo, this.skidMat);
    this.skidMesh.frustumCulled = false;
    scene.add(this.skidMesh);

    // Realistic metallic scrape sparks pool
    this.sparkPool = [];
    this.sparkIdx = 0;
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.36);
    for (let i = 0; i < 80; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff2c2 : 0xffa838,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparkPool.push({ mesh, mat, life: 0, maxLife: 0.32, vx: 0, vy: 0, vz: 0 });
    }
  }

  emitSmoke(x, y, z, vx, vz, intensity = 0.7, isNightTaillight = false) {
    const p = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.28, y + 0.30, z + (Math.random() - 0.5) * 0.28);
    p.mesh.scale.set(0.85, 0.85, 1);
    p.mesh.visible = true;
    p.maxLife = 0.72 + Math.random() * 0.28;
    p.life = p.maxLife;
    // Gentle mountain crosswind carry + upward thermal plume
    p.vx = vx * 0.14 + (Math.random() - 0.5) * 1.4 + 0.35;
    p.vy = 0.95 + Math.random() * 0.95;
    p.vz = vz * 0.14 + (Math.random() - 0.5) * 1.4;
    p.baseOpacity = clamp(0.20 + intensity * 0.22, 0.18, 0.42);
    p.growRate = 2.6 + intensity * 0.9;
    // Subtle warm taillight coral tint on tire smoke at night/dusk!
    if (isNightTaillight) {
      p.mat.color.setHex(Math.random() < 0.65 ? 0xdca0a6 : 0xc8ccd6);
    } else {
      p.mat.color.setHex(0xe4e8ee);
    }
  }

  emitSpray(x, y, z, vx, vz, speedNorm = 0.7) {
    const p = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.22, y + 0.24, z + (Math.random() - 0.5) * 0.22);
    p.mesh.scale.set(0.7, 0.7, 1);
    p.mesh.visible = true;
    p.maxLife = 0.36 + Math.random() * 0.14;
    p.life = p.maxLife;
    p.vx = vx * 0.24 + (Math.random() - 0.5) * 1.2;
    p.vy = 0.8 + speedNorm * 1.2;
    p.vz = vz * 0.24 + (Math.random() - 0.5) * 1.2;
    p.baseOpacity = clamp(0.14 + speedNorm * 0.16, 0.12, 0.28);
    p.growRate = 2.2;
    p.mat.color.setHex(skyTheme === 'night' ? 0x9ab0c8 : 0xdce6f0);
  }

  // Writes a continuous curved quad connecting previous tire patch (x0,y0,z0) to current (x1,y1,z1)!
  emitSkidSegment(x0, y0, z0, x1, y1, z1, width = 0.28, intensity = 0.8) {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.08 || len > 5.5) return;
    const nx = (-dz / len) * (width * 0.5);
    const nz = (dx / len) * (width * 0.5);
    const yA = y0 + 0.072;
    const yB = y1 + 0.072;

    const base = this.skidIdx * 18;
    this.skidIdx = (this.skidIdx + 1) % this.maxSkids;
    const pos = this.skidPositions;
    const col = this.skidColors;

    // Quad vertices: A0, A1, B0,  A1, B1, B0
    pos[base + 0] = x0 - nx; pos[base + 1] = yA; pos[base + 2] = z0 - nz;
    pos[base + 3] = x0 + nx; pos[base + 4] = yA; pos[base + 5] = z0 + nz;
    pos[base + 6] = x1 - nx; pos[base + 7] = yB; pos[base + 8] = z1 - nz;

    pos[base + 9] = x0 + nx; pos[base + 10] = yA; pos[base + 11] = z0 + nz;
    pos[base + 12] = x1 + nx; pos[base + 13] = yB; pos[base + 14] = z1 + nz;
    pos[base + 15] = x1 - nx; pos[base + 16] = yB; pos[base + 17] = z1 - nz;

    // Darker rubber tint for deeper slip angles
    const shade = clamp(0.11 - intensity * 0.06, 0.03, 0.12);
    for (let k = 0; k < 18; k += 3) {
      col[base + k] = shade;
      col[base + k + 1] = shade;
      col[base + k + 2] = shade + 0.01;
    }
    this.skidGeo.attributes.position.needsUpdate = true;
    this.skidGeo.attributes.color.needsUpdate = true;
  }

  emitSparks(x, y, z, baseVx, baseVz, count = 8) {
    for (let k = 0; k < count; k++) {
      const p = this.sparkPool[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparkPool.length;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.45 + Math.random() * 0.25, z + (Math.random() - 0.5) * 0.4);
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 9;
      p.vx = baseVx * 0.35 + Math.cos(ang) * spd;
      p.vy = 2.0 + Math.random() * 4.0;
      p.vz = baseVz * 0.35 + Math.sin(ang) * spd;
      p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
      p.life = 0.2 + Math.random() * 0.16;
      p.maxLife = p.life;
      p.mat.opacity = 1;
      p.mesh.visible = true;
    }
  }

  update(dt) {
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sz = 0.85 + (1 - ratio) * p.growRate;
      p.mesh.scale.set(sz, sz, 1);
      p.mat.opacity = ratio * p.baseOpacity;
    }

    for (const p of this.sparkPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(p.mesh.position.y + p.vy * dt, -30);
      p.mesh.position.z += p.vz * dt;
      p.mat.opacity = p.life / p.maxLife;
    }
  }

  clearSkids() {
    this.skidPositions.fill(0);
    this.skidIdx = 0;
    this.skidGeo.attributes.position.needsUpdate = true;
    for (const p of this.smokePool) {
      p.life = 0;
      p.mesh.visible = false;
    }
    for (const p of this.sparkPool) {
      p.life = 0;
      p.mesh.visible = false;
    }
  }
}

// ---- Car Physics & AI Controller ----
class Racer {
  constructor(
    { id, name, color, isPlayer, startIndex, laneOffset, skill = 1.0, driftStyle = 0.6 },
    scene,
    track
  ) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.isPlayer = isPlayer;
    this.isPolice = Boolean(CAR_ROSTER[id] && CAR_ROSTER[id].isPolice);
    this.laneOffset = laneOffset;
    this.skill = skill;
    this.driftStyle = driftStyle;
    this.track = track;

    const CAR_SCALE = 1.24;
    this.visual = createInitialDCar(id, { isPlayer });
    this.visual.root.scale.setScalar(CAR_SCALE);
    scene.add(this.visual.root);

    // Exact 2D Oriented Bounding Box half-dimensions matching each car's scaled 3D chassis
    const footprint = {
      f458_red: { halfL: 2.26, halfW: 1.00 },
      f458_white: { halfL: 2.26, halfW: 1.00 },
      f458_blue: { halfL: 2.26, halfW: 1.00 },
      f458_silver: { halfL: 2.26, halfW: 1.00 },
      f458_gold: { halfL: 2.26, halfW: 1.00 },
      police_458: { halfL: 2.26, halfW: 1.00 },
      apex_silver: { halfL: 2.24, halfW: 1.02 },
      apex_cobalt: { halfL: 2.24, halfW: 1.02 },
      apex_gold: { halfL: 2.24, halfW: 1.02 },
      apex_emerald: { halfL: 2.24, halfW: 1.02 },
      apex_crimson: { halfL: 2.24, halfW: 1.02 },
      ae86: { halfL: 2.20, halfW: 0.98 },
      fd3s: { halfL: 2.24, halfW: 1.02 },
      fc3s: { halfL: 2.24, halfW: 1.00 },
      r32: { halfL: 2.29, halfW: 1.02 },
      gt86: { halfL: 2.22, halfW: 1.00 },
      r35: { halfL: 2.31, halfW: 1.05 },
      a110: { halfL: 2.18, halfW: 1.00 },
      cayman: { halfL: 2.24, halfW: 1.02 },
    }[id] || { halfL: 2.24, halfW: 1.00 };
    this.halfL = footprint.halfL * CAR_SCALE;
    this.halfW = footprint.halfW * CAR_SCALE;

    // Precompute curvature-limited + gravity-aware braking speed profile (for AI rivals & smooth player post-finish autopilot)
    this.speedProfile = null;
    this.rebuildSpeedProfile();

    this.reset(startIndex, laneOffset);
  }

  rebuildSpeedProfile() {
    const spec = CAR_ROSTER[this.id] || { speedMult: 1.0 };
    const s = this.isPlayer ? 0.96 : this.skill;
    this.speedProfile = this.track.buildSpeedProfile(
      58 * s * spec.speedMult,
      52 * s,
      38,
      1.78 * s
    );
  }

  reset(startIndex, laneOffset = this.laneOffset) {
    const p = this.track.getPoint(startIndex);
    const r = this.track.getRight(p);

    this.x = p.x + r.x * laneOffset;
    this.y = p.y;
    this.z = p.z + r.z * laneOffset;
    this.heading = Math.atan2(p.tx, p.tz);

    this.vx = 0;
    this.vz = 0;
    this.angularVel = 0;
    this.steerAngle = 0;
    this.visualRoll = 0;
    this.visualPitch = 0;
    this.rollVel = 0;
    this.pitchVel = 0;
    this.heaveOffset = 0;
    this.heaveVel = 0;
    const initClosest = this.track.findClosest(this.x, this.z, startIndex);
    this.y = initClosest.y;
    this.roadSlopePitch = initClosest.slopePitch || 0;
    this.roadBank = initClosest.bank || 0;
    this.roadGrade = (initClosest.grade || 0) * 100;
    this.gravForceG = 0;
    this.distToFinish = Math.max(0, this.track.totalLength - (initClosest.distAlong || 0));

    // Telemetry / drift / craft FX state
    this.speed = 0;
    this.slipAngleDeg = 0;
    this.signedSlip = 0;
    this.isDrifting = false;
    this.driftCombo = 0;
    this.totalDriftScore = 0;
    this.driftBoostTimer = 0;
    this.nos = 50;
    this.nosActive = false;
    this.smokeTimer = 0;
    this.sprayTimer = 0;
    this.stuckTimer = 0;
    this.brakeHeat = 0;
    this.backfireTimer = 0;
    this.prevThrottle = 0;
    this.lastSkidL = null;
    this.lastSkidR = null;

    // Stage / Lap progress tracking
    this.trackIndex = startIndex;
    this.lap = 1;
    this.maxIndexThisLap = startIndex;
    this.totalProgress = startIndex;
    this.finished = false;
    this.finishTime = 0;

    // Last controls (for HUD bars & brake lights)
    this.ctrl = { throttle: 0, brake: 0, steer: 0, drift: false, nos: false };
    this.syncMesh(0, 0, 0);
  }

  // Compute AI inputs using gravity-aware speed profile, dynamic look-ahead, apex racing line,
  // overtaking avoidance, proactive wall-margin bias, controlled drifting, and anti-stuck recovery
  computeAIControls(dt, playerProgress, allRacers, raceElapsed, allTraffic = []) {
    // Coast smoothly to a stop after crossing the mountain finish gate
    if (this.finished && !this.track.isLoop) {
      return { throttle: 0, brake: this.speed > 4 ? 0.65 : 0, steer: 0, drift: false };
    }

    const closest = this.track.findClosest(this.x, this.z, this.trackIndex);
    const lat = closest.lateral;
    const halfW = this.track.halfWidth;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const forwardSpeed = this.vx * fx + this.vz * fz;

    // Active anti-stuck timer & clean recovery
    if (raceElapsed > 1.5 && forwardSpeed < 6.0) {
      this.stuckTimer += dt;
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2.5);
    }

    if (this.stuckTimer > 2.2) {
      const rp = this.track.getPoint(this.trackIndex + 1);
      this.x = rp.x;
      this.y = rp.y;
      this.z = rp.z;
      this.heading = Math.atan2(rp.tx, rp.tz);
      this.vx = rp.tx * 14;
      this.vz = rp.tz * 14;
      this.angularVel = 0;
      this.stuckTimer = 0;
      return { throttle: 1, brake: 0, steer: 0, drift: false };
    }

    if (this.stuckTimer > 0.45) {
      const rp = this.track.getPoint(this.trackIndex + 3);
      const desiredHeading = Math.atan2(rp.x - this.x, rp.z - this.z);
      const angleDiff = wrapAngle(desiredHeading - this.heading);
      return {
        throttle: 1,
        brake: 0,
        steer: clamp(angleDiff * 2.8, -1, 1),
        drift: false,
      };
    }

    // Local curvature (both unsigned magnitude and signed average for apex racing line)
    let localCurv = 0;
    let curvSum = 0;
    for (let k = 1; k <= 6; k++) {
      const c = this.track.getPoint(this.trackIndex + k).curvature;
      curvSum += c;
      const absC = Math.abs(c);
      if (absC > localCurv) localCurv = absC;
    }
    const avgCurv = curvSum / 6;

    // Dynamic look-ahead: shorter in tight hairpins so cars never cut across the inside wall
    const lookAhead = Math.round(clamp(3.0 + this.speed / 22 - localCurv * 45, 2.5, 6.0));
    const targetP = this.track.getPoint(this.trackIndex + lookAhead);
    const targetR = this.track.getRight(targetP);

    // Dynamic inside-apex racing line blended from preferred lane on straights to inside apex in turns
    const apexOffset = clamp(avgCurv * 200, -5.8, 5.8);
    const apexBlend = clamp(Math.abs(avgCurv) * 45, 0, 1);
    let targetLat = this.laneOffset * (1 - apexBlend) + apexOffset * apexBlend;

    // Car-to-car & street traffic lateral avoidance
    const curP = closest.point;
    const curR = closest.right;
    if (allRacers && allRacers.length > 1) {
      for (const other of allRacers) {
        if (other === this) continue;
        const dx = other.x - this.x;
        const dz = other.z - this.z;
        const along = dx * curP.tx + dz * curP.tz;
        if (along > 0.5 && along < 20.0) {
          const dLat = dx * curR.x + dz * curR.z;
          if (Math.abs(dLat) < 3.6) {
            let dodgeSign = dLat >= 0 ? -1 : 1;
            if (dodgeSign < 0 && lat < -(halfW - 4.5)) dodgeSign = 1;
            if (dodgeSign > 0 && lat > halfW - 4.5) dodgeSign = -1;
            const urgency = (1 - along / 20.0) * (1 - Math.abs(dLat) / 3.6);
            targetLat += dodgeSign * urgency * 4.2;
          }
        }
      }
    }

    if (allTraffic && allTraffic.length > 0) {
      for (const tCar of allTraffic) {
        const dx = tCar.x - this.x;
        const dz = tCar.z - this.z;
        const along = dx * curP.tx + dz * curP.tz;
        if (along > 0.5 && along < 38.0) {
          const dLat = dx * curR.x + dz * curR.z;
          if (Math.abs(dLat) < 4.4) {
            // Pick the clear side of the road away from the traffic car's lane
            let dodgeSign = tCar.laneOffset >= 0 ? -1 : 1;
            if (dodgeSign < 0 && lat < -(halfW - 4.2)) dodgeSign = 1;
            if (dodgeSign > 0 && lat > halfW - 4.2) dodgeSign = -1;
            const urgency = clamp(1 - along / 38.0, 0.25, 1.0);
            targetLat += dodgeSign * urgency * 5.8;
          }
        }
      }
    }

    // SCPD Police Interceptor actively shadows the player's lane when pursuing nearby!
    if (this.isPolice && allRacers) {
      const pCar = allRacers.find((c) => c.isPlayer);
      if (pCar) {
        const dx = pCar.x - this.x;
        const dz = pCar.z - this.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 5.0 && dist < 48.0) {
          const pLat = (pCar.x - curP.x) * curR.x + (pCar.z - curP.z) * curR.z;
          targetLat = targetLat * 0.45 + pLat * 0.55;
        }
      }
    }

    targetLat = clamp(targetLat, -(halfW - 2.6), halfW - 2.6);

    const tx = targetP.x + targetR.x * targetLat;
    const tz = targetP.z + targetR.z * targetLat;

    const desiredHeading = Math.atan2(tx - this.x, tz - this.z);
    const angleDiff = wrapAngle(desiredHeading - this.heading);
    let steer = clamp(angleDiff * 2.5, -1, 1);

    // Proactive wall-margin steering bias keeps AI cleanly off guardrails
    const safeEdge = halfW - 3.6;
    if (Math.abs(lat) > safeEdge) {
      const wallRatio = clamp((Math.abs(lat) - safeEdge) / 2.4, 0, 1.2);
      steer = clamp(steer + Math.sign(lat) * wallRatio * 0.65, -1, 1);
    }

    // Subtle competitive rubber-banding (stronger Hot Pursuit catch-up for SCPD Police Interceptor!)
    const gap = playerProgress - this.totalProgress;
    const rubberBand = this.isPolice
      ? clamp(1.04 + gap * 0.0052, 0.94, 1.18)
      : clamp(1.0 + gap * 0.0022, 0.91, 1.10);

    // Target speed from gravity-aware curvature/braking profile
    const n = this.track.n;
    const idx0 = this.trackIndex;
    const idx1 = this.track.isLoop ? (idx0 + 1) % n : Math.min(n - 1, idx0 + 1);
    const idx2 = this.track.isLoop ? (idx0 + 2) % n : Math.min(n - 1, idx0 + 2);
    const profV = Math.min(
      this.speedProfile[idx0],
      this.speedProfile[idx1],
      this.speedProfile[idx2]
    );
    const targetSpeed = profV * rubberBand;

    let throttle = 0;
    let brake = 0;
    if (forwardSpeed < targetSpeed - 0.5) {
      throttle = 1.0;
    } else if (forwardSpeed > targetSpeed + 2.2) {
      brake = clamp((forwardSpeed - targetSpeed - 1.2) / 8.0, 0.25, 1.0);
    } else {
      throttle = clamp((targetSpeed + 2.2 - forwardSpeed) / 2.7, 0.1, 1.0);
    }

    // Controlled hairpin drifting for drift-oriented rivals (Keisuke FD3S, Ryosuke FC3S)
    const drift =
      this.driftStyle > 0.4 &&
      localCurv > 0.025 &&
      Math.abs(angleDiff) > 0.18 &&
      forwardSpeed > 24 &&
      Math.abs(lat) < halfW - 4.2;

    return { throttle, brake, steer, drift };
  }

  update(dt, inputCtrl, effects, raceElapsed, playerProgress, allRacers, allTraffic = []) {
    const useAutopilot = !this.isPlayer || this.finished;
    const ctrl = useAutopilot
      ? this.computeAIControls(dt, playerProgress, allRacers, raceElapsed, allTraffic)
      : inputCtrl;
    this.ctrl = ctrl;

    // Sample current mountain slope for exact gravitational force projection!
    const preClosest = this.track.findClosest(this.x, this.z, this.trackIndex);
    const sinSlope = preClosest.sinSlope || 0; // <0 downhill, >0 uphill

    // Forward & Right basis vectors (Three.js Y-up: Forward = (sin h, cos h), Right = (-cos h, sin h))
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading);
    const rz = Math.sin(this.heading);

    // World downhill gravity acceleration vector projected onto the car's forward & lateral axes!
    // Downhill (sinSlope < 0) => gravMag > 0 pushes forward; Uphill (sinSlope > 0) => gravMag < 0 pulls backward!
    const gravMag = -GRAVITY_ACCEL * sinSlope;
    const gravWx = gravMag * preClosest.point.tx;
    const gravWz = gravMag * preClosest.point.tz;
    const gravForward = gravWx * fx + gravWz * fz;
    const gravLateral = gravWx * rx + gravWz * rz;

    // Decompose world velocity into car-local forward and lateral components
    let forwardVel = this.vx * fx + this.vz * fz;
    let lateralVel = this.vx * rx + this.vz * rz;

    // 1. Throttle, Nitrous (N2O), Brake & Real Gravitational Force Impact
    const wantsNos = this.isPlayer && Boolean(ctrl.nos) && this.nos > 3 && forwardVel > 6 && ctrl.brake < 0.2;
    this.nosActive = wantsNos;
    if (this.isPlayer) {
      if (wantsNos) {
        this.nos = Math.max(0, this.nos - 28 * dt);
      } else {
        this.nos = Math.min(100, this.nos + (this.isDrifting ? 22 : 2.2) * dt);
      }
    }

    const boostMult = this.nosActive ? 1.24 : this.driftBoostTimer > 0 ? 1.18 : 1.0;
    if (this.driftBoostTimer > 0) this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);

    // Gravity alters terminal speed: downhill surges faster (+14%), uphill rewards momentum & Nitrous!
    const carSpec = CAR_ROSTER[this.id] || { speedMult: 1.0, agilityMult: 1.0, gripMult: 1.0 };
    const slopeTopSpeedMult = clamp(1 - sinSlope * 1.35, 0.89, 1.14);
    const maxForward = (this.isPlayer ? 60 * carSpec.speedMult : 58 * this.skill * carSpec.speedMult) * boostMult * slopeTopSpeedMult;
    const accel = (this.isPlayer ? 39 * carSpec.speedMult : 38 * this.skill * carSpec.speedMult) * boostMult;
    const brakeDecel = 56;

    if (ctrl.throttle > 0 || this.nosActive) {
      const driveInput = this.nosActive ? 1.0 : ctrl.throttle;
      const speedFactor = clamp(1 - (forwardVel / maxForward) * 0.55, 0.2, 1.15);
      forwardVel += driveInput * accel * speedFactor * dt;
    }

    // Apply longitudinal mountain gravity force (surges downhill, fights climb & causes rollback uphill!)
    forwardVel += gravForward * dt;

    if (ctrl.brake > 0) {
      if (forwardVel > 1.5) {
        forwardVel = Math.max(0, forwardVel - ctrl.brake * brakeDecel * dt);
      } else {
        // Gentle reverse when stopped (or hold brake on steep hills)
        forwardVel = Math.max(-14, forwardVel - ctrl.brake * 18 * dt);
      }
    }

    // Natural rolling & aerodynamic drag
    forwardVel -= forwardVel * 0.24 * dt;

    // 2. Steering & Gravity-Influenced Drift Dynamics
    const absForward = Math.abs(forwardVel);
    const speedSteerScale = this.isPlayer
      ? clamp(absForward / 10, 0, 1)
      : this.stuckTimer > 0.45
        ? 0.85
        : clamp(Math.max(0.35, absForward / 8), 0, 1);
    const dirSign = forwardVel >= -0.2 ? 1 : -1;

    // Initiate drift with Handbrake (SPACE) OR (player-only) brake-tap turn-in at speed (Criterion/NFS feel!)
    const wantsDrift =
      (ctrl.drift && absForward > 12) ||
      (this.isPlayer && ctrl.brake > 0.25 && Math.abs(ctrl.steer) > 0.5 && absForward > 20) ||
      (this.isPlayer && this.isDrifting && ctrl.throttle > 0.35 && this.slipAngleDeg > 11 && absForward > 16);

    // Progressive counter-steer stability + throttle-controlled drift arc!
    const slipDir = Math.sign(lateralVel); // +1 sliding right, -1 sliding left
    let baseTurnRate = (wantsDrift ? 2.58 : this.isPlayer ? 1.98 : 2.1) * (this.isPlayer ? carSpec.agilityMult : 1.0);
    if (this.isPlayer && wantsDrift) {
      // Full throttle sustains & widens the drift smoothly; feathering throttle tightens into the apex!
      baseTurnRate *= 0.92 + ctrl.throttle * 0.16;
    }
    let targetAngVel = ctrl.steer * baseTurnRate * speedSteerScale * dirSign;
    if (this.isPlayer && this.isDrifting && Math.abs(ctrl.steer) < 0.12 && this.slipAngleDeg > 10) {
      // Gentle natural self-aligning counter-steer torque when releasing steering so slides exit cleanly
      targetAngVel += slipDir * clamp(this.slipAngleDeg / 35, 0, 1) * 0.65;
    }

    const yawSmooth = wantsDrift ? 6.8 : 10.8;
    this.angularVel += (targetAngVel - this.angularVel) * clamp(yawSmooth * dt, 0, 1);
    this.heading = wrapAngle(this.heading + this.angularVel * dt);

    // Recompute basis after heading update so velocity naturally lags behind nose (= true slip!)
    const nfx = Math.sin(this.heading);
    const nfz = Math.cos(this.heading);
    const nrx = -Math.cos(this.heading);
    const nrz = Math.sin(this.heading);

    const worldVx = fx * forwardVel + rx * lateralVel;
    const worldVz = fz * forwardVel + rz * lateralVel;

    let newForward = worldVx * nfx + worldVz * nfz;
    let newLateral = worldVx * nrx + worldVz * nrz;

    // Lateral gravity pulls sideways during steep downhill/uphill hairpin drifts!
    newLateral += gravLateral * 0.52 * dt;

    // Weight transfer from slope + damp-road surface traction + throttle-modulated drift grip!
    const surfaceGripMult = roadSurface === 'damp' ? 0.84 : 1.0;
    const weightGripMult = clamp(1 + sinSlope * 1.15, 0.88, 1.14) * (this.isPlayer ? carSpec.gripMult : 1.0) * surfaceGripMult;
    const driftGripPlayer = wantsDrift ? (1.72 + (1 - ctrl.throttle) * 0.88) : 7.8;
    const baseLateralGrip = this.isPlayer
      ? driftGripPlayer
      : wantsDrift
        ? 3.4
        : 8.2;
    newLateral *= Math.exp(-baseLateralGrip * weightGripMult * dt);

    // Slight drift drag so you control speed through hairpins, while throttle sustains the slide
    if (wantsDrift) {
      newForward *= Math.exp(-(0.18 + (1 - ctrl.throttle) * 0.10) * dt);
    }

    // Clamp top speed
    newForward = clamp(newForward, -14, maxForward);

    this.vx = nfx * newForward + nrx * newLateral;
    this.vz = nfz * newForward + nrz * newLateral;

    // Integrate position
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.speed = Math.hypot(this.vx, this.vz);

    // 3. Track Projection, Smooth Elevation, Road Camber & Frame-Rate-Independent Guardrail Containment
    const closest = this.track.findClosest(this.x, this.z, this.trackIndex);
    const elevAlpha = 1 - Math.exp(-24 * dt);
    this.y += (closest.y - this.y) * elevAlpha;
    this.roadSlopePitch += ((closest.slopePitch || 0) - this.roadSlopePitch) * (1 - Math.exp(-10 * dt));
    this.roadBank += ((closest.bank || 0) - this.roadBank) * (1 - Math.exp(-9 * dt));
    this.roadGrade += ((closest.grade || 0) * 100 - this.roadGrade) * (1 - Math.exp(-8 * dt));
    this.gravForceG += ((gravForward / 9.81) - this.gravForceG) * (1 - Math.exp(-8 * dt));
    this.distToFinish = Math.max(0, this.track.totalLength - (closest.distAlong || 0));

    // Curb / Rumble-Strip tactile bump & Apex Clipping Drift Bonus!
    const absLat = Math.abs(closest.lateral);
    const onCurb = absLat > this.track.halfWidth - 2.35 && absLat < this.track.halfWidth - 1.35 && this.speed > 12;
    if (onCurb) {
      // High-frequency suspension curb ripple
      this.heaveVel += Math.sin(performance.now() * 0.085) * 0.36 * dt * 60;
      if (this.isPlayer && !this.finished && typeof audio !== 'undefined' && audio.playCurbRumble) {
        audio.playCurbRumble(clamp(this.speed / 55, 0.2, 1), soundEnabled);
      }
    }

    // Prevent cars from reversing behind the open-pass starting gate or driving past the far valley end
    if (!this.track.isLoop) {
      if (closest.index === 0 && closest.along < -2.0) {
        const pushBack = -2.0 - closest.along;
        this.x += closest.point.tx * pushBack;
        this.z += closest.point.tz * pushBack;
        const vAlong = this.vx * closest.point.tx + this.vz * closest.point.tz;
        if (vAlong < 0) {
          this.vx -= closest.point.tx * vAlong;
          this.vz -= closest.point.tz * vAlong;
        }
      } else if (closest.index >= this.track.n - 1 && closest.along > 4.0) {
        const pullBack = closest.along - 4.0;
        this.x -= closest.point.tx * pullBack;
        this.z -= closest.point.tz * pullBack;
        this.vx *= 0.85;
        this.vz *= 0.85;
      }
    }

    const maxLat = this.track.halfWidth - 1.55;
    if (Math.abs(closest.lateral) > maxLat) {
      const sign = Math.sign(closest.lateral);
      const excess = Math.abs(closest.lateral) - maxLat;
      // Push smoothly back inside guardrail
      this.x -= closest.right.x * sign * excess;
      this.z -= closest.right.z * sign * excess;

      // Remove outward velocity component smoothly
      const vOut = this.vx * closest.right.x * sign + this.vz * closest.right.z * sign;
      if (vOut > 0) {
        this.vx -= closest.right.x * sign * vOut * 1.08;
        this.vz -= closest.right.z * sign * vOut * 1.08;
        if (vOut > 2.8) {
          if (effects && effects.emitSparks) {
            effects.emitSparks(
              this.x + closest.right.x * sign * 0.9,
              this.y,
              this.z + closest.right.z * sign * 0.9,
              this.vx,
              this.vz,
              this.isPlayer ? 10 : 6
            );
          }
          if (this.isPlayer) {
            if (typeof audio !== 'undefined') audio.playImpact(vOut, false, soundEnabled);
            if (typeof triggerCameraShake === 'function') triggerCameraShake(clamp(vOut / 28, 0.08, 0.42));
          }
        }
      }

      // Frame-rate-independent guardrail scrub (no sticky velcro damping)
      const wallDamp = Math.exp(-(this.isPlayer ? 2.2 : 1.5) * dt);
      this.vx *= wallDamp;
      this.vz *= wallDamp;

      // Gently deflect heading toward track tangent so cars glide off rails cleanly
      const trackHeading = Math.atan2(closest.point.tx, closest.point.tz);
      const hDiff = wrapAngle(trackHeading - this.heading);
      const deflectRate = this.isPlayer ? 2.5 : 6.0;
      this.heading = wrapAngle(this.heading + hDiff * clamp(deflectRate * dt, 0, 1));

      // Guardrail tap interrupts active drift combo
      if (this.isPlayer && this.driftCombo > 120) {
        this.totalDriftScore += Math.floor(this.driftCombo * 0.5);
        this.driftCombo = 0;
      }
    }

    // 4. Slip Angle, Brake Heat, Exhaust Overrun Pops, Continuous Ribbon Skids, Lit Smoke & Damp Water Spray!
    const slipRad = this.speed > 5 ? Math.atan2(Math.abs(newLateral), Math.max(2, Math.abs(newForward))) : 0;
    this.slipAngleDeg = THREE.MathUtils.radToDeg(slipRad);
    this.signedSlip = this.speed > 5 ? Math.atan2(newLateral, Math.max(2, Math.abs(newForward))) : 0;

    // Heated Brake Disc simulation: warms fast under hard braking at speed, cools smoothly with airflow!
    const brakingHard = ctrl.brake > 0.2 && this.speed > 14;
    if (brakingHard) {
      this.brakeHeat = clamp(this.brakeHeat + dt * (0.65 + (this.speed / 55) * 0.85), 0, 1);
    } else {
      this.brakeHeat = Math.max(0, this.brakeHeat - dt * (0.28 + (this.speed / 90) * 0.25));
    }

    // Off-throttle high-RPM exhaust overrun crackle & backfire flame pop!
    if (this.backfireTimer > 0) this.backfireTimer = Math.max(0, this.backfireTimer - dt);
    if (this.prevThrottle > 0.4 && ctrl.throttle < 0.1 && this.speed > 28) {
      this.backfireTimer = 0.14;
      if (this.isPlayer && !this.finished && typeof audio !== 'undefined' && audio.playOverrunPop) {
        audio.playOverrunPop(clamp(this.speed / 55, 0.4, 1), soundEnabled);
      }
    }
    this.prevThrottle = ctrl.throttle;

    const wasDrifting = this.isDrifting;
    this.isDrifting = this.speed > 13 && (this.slipAngleDeg > 12 || (wantsDrift && this.slipAngleDeg > 7.5));

    const rearX = this.x - nfx * 1.48;
    const rearZ = this.z - nfz * 1.48;
    const leftRearX = rearX - nrx * 0.90;
    const leftRearZ = rearZ - nrz * 0.90;
    const rightRearX = rearX + nrx * 0.90;
    const rightRearZ = rearZ + nrz * 0.90;
    const bankSinNow = Math.sin(this.roadBank || 0);
    const leftRearY = this.y - 0.90 * bankSinNow;
    const rightRearY = this.y + 0.90 * bankSinNow;

    if (this.isDrifting) {
      const driftInt = clamp(this.slipAngleDeg / 38, 0.25, 1.0);
      if (this.isPlayer && !this.finished) {
        this.driftCombo += (this.slipAngleDeg * this.speed * 0.38) * dt;

        // Inside-Apex Clipping Bonus on mountain curves!
        const curv = closest.point.curvature || 0;
        const insideSign = Math.sign(curv); // curv>0 right turn -> inside is +lateral
        if (
          Math.abs(curv) > 0.008 &&
          insideSign !== 0 &&
          closest.lateral * insideSign > this.track.halfWidth - 3.0 &&
          apexClipCooldown <= 0
        ) {
          apexClipCooldown = 3.2;
          this.driftCombo += 450;
          this.nos = Math.min(100, this.nos + 10);
          if (typeof showActionPill === 'function') showActionPill('APEX CLIP', '+450 DRIFT');
        }
      }

      // Continuous smooth dual-tire ribbon skid marks (connects seamlessly to previous rear wheel positions!)
      if (this.lastSkidL && this.lastSkidR && effects && effects.emitSkidSegment) {
        effects.emitSkidSegment(this.lastSkidL.x, this.lastSkidL.y, this.lastSkidL.z, leftRearX, leftRearY, leftRearZ, 0.28, driftInt);
        effects.emitSkidSegment(this.lastSkidR.x, this.lastSkidR.y, this.lastSkidR.z, rightRearX, rightRearY, rightRearZ, 0.28, driftInt);
      }
      this.lastSkidL = { x: leftRearX, y: leftRearY, z: leftRearZ };
      this.lastSkidR = { x: rightRearX, y: rightRearY, z: rightRearZ };

      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.032;
        const nightLit = skyTheme !== 'day';
        effects.emitSmoke(leftRearX, leftRearY, leftRearZ, this.vx, this.vz, driftInt, nightLit);
        effects.emitSmoke(rightRearX, rightRearY, rightRearZ, this.vx, this.vz, driftInt, nightLit);
      }
    } else {
      this.lastSkidL = null;
      this.lastSkidR = null;
      if (wasDrifting && this.driftCombo > 0) {
        if (this.driftCombo > 80) {
          const mult = this.driftCombo > 2600 ? 4 : this.driftCombo > 1400 ? 3 : this.driftCombo > 600 ? 2 : 1;
          this.totalDriftScore += Math.floor(this.driftCombo * mult);
          this.driftBoostTimer = this.isPlayer ? 0.78 : 0.45;
          this.backfireTimer = Math.max(this.backfireTimer, 0.13);
        }
        this.driftCombo = 0;
      }
    }

    // Damp After-Rain Tire Water-Spray Mist behind speeding rear wheels!
    if (roadSurface === 'damp' && this.speed > 16 && effects && effects.emitSpray) {
      this.sprayTimer -= dt;
      if (this.sprayTimer <= 0) {
        this.sprayTimer = this.isPlayer ? 0.035 : 0.085;
        const spNorm = clamp(this.speed / 58, 0.25, 1.0);
        effects.emitSpray(leftRearX, leftRearY, leftRearZ, this.vx, this.vz, spNorm);
        effects.emitSpray(rightRearX, rightRearY, rightRearZ, this.vx, this.vz, spNorm);
      }
    }

    // 5. Stage / Lap Progress Accounting
    const prevIdx = this.trackIndex;
    const newIdx = closest.index;
    const n = this.track.n;

    if (this.track.isLoop) {
      if (prevIdx > n * 0.82 && newIdx < n * 0.18 && this.maxIndexThisLap > n * 0.65) {
        this.lap += 1;
        this.maxIndexThisLap = newIdx;
        if (this.lap > this.track.totalLaps && !this.finished) {
          this.finished = true;
          this.finishTime = raceElapsed;
          if (this.driftCombo > 0) {
            this.totalDriftScore += Math.floor(this.driftCombo);
            this.driftCombo = 0;
          }
        }
      } else if (newIdx > this.maxIndexThisLap && newIdx - this.maxIndexThisLap < n * 0.35) {
        this.maxIndexThisLap = newIdx;
      }
      this.totalProgress = (this.lap - 1) * n + newIdx;
    } else {
      // Point-to-point Mount Akina Downhill / Uphill Finish Gate detection
      if (newIdx >= n - 4 && !this.finished) {
        this.finished = true;
        this.finishTime = raceElapsed;
        if (this.driftCombo > 0) {
          this.totalDriftScore += Math.floor(this.driftCombo);
          this.driftCombo = 0;
        }
      }
      this.totalProgress = this.finished ? n + 1000 - this.finishTime : newIdx;
    }

    this.trackIndex = newIdx;

    // 6. Sync 3D Car Visuals (position, yaw, camber banking, 4-corner spring-damper suspension, heated brakes & backfire!)
    this.steerAngle += (ctrl.steer * 0.24 - this.steerAngle) * clamp(14 * dt, 0, 1);
    this.syncMesh(newLateral, newForward, dt);
  }

  syncMesh(lateralVel, forwardVel = 0, dt = 0) {
    // Plant entire car (chassis + all 4 wheels) flush onto the inclined & banked mountain asphalt!
    this.visual.root.position.set(this.x, this.y + 0.04, this.z);
    this.visual.root.rotation.order = 'YXZ';
    this.visual.root.rotation.y = this.heading;
    this.visual.root.rotation.x = this.roadSlopePitch;
    // Bank chassis smoothly with mountain road super-elevation (-bank lifts left side on right turns)
    this.visual.root.rotation.z = -(this.roadBank || 0);

    // Damped 4-corner spring-mass suspension (nose dive on brake, rear squat on launch/N2O, roll in hairpins, curb heave!)
    const targetRoll = clamp(lateralVel * 0.0046 + this.ctrl.steer * 0.017, -0.052, 0.052);
    const targetPitch =
      (this.ctrl.brake > 0.1 ? 0.028 * this.ctrl.brake : 0) -
      (this.nosActive ? 0.028 : this.ctrl.throttle > 0.1 ? 0.018 * this.ctrl.throttle : 0);

    if (dt > 0) {
      const kSpring = 115.0;
      const cDamp = 15.5;
      this.rollVel += ((targetRoll - this.visualRoll) * kSpring - this.rollVel * cDamp) * dt;
      this.visualRoll = clamp(this.visualRoll + this.rollVel * dt, -0.06, 0.06);

      this.pitchVel += ((targetPitch - this.visualPitch) * kSpring - this.pitchVel * cDamp) * dt;
      this.visualPitch = clamp(this.visualPitch + this.pitchVel * dt, -0.045, 0.045);

      this.heaveVel += (-this.heaveOffset * 160.0 - this.heaveVel * 18.0) * dt;
      this.heaveOffset = clamp(this.heaveOffset + this.heaveVel * dt, -0.045, 0.045);
    } else {
      this.visualRoll = targetRoll;
      this.visualPitch = targetPitch;
      this.heaveOffset = 0;
    }
    this.visual.tiltGroup.rotation.z = this.visualRoll;
    this.visual.tiltGroup.rotation.x = this.visualPitch;
    this.visual.tiltGroup.position.x = -Math.sin(this.visualRoll) * 0.34;
    this.visual.tiltGroup.position.y = this.heaveOffset;

    for (const pivot of this.visual.frontPivots) {
      pivot.rotation.y = this.steerAngle;
    }

    // Spin all 4 wheels proportional to forward velocity (honoring GLB spinDir!)
    if (dt > 0 && this.visual.wheelSpins) {
      const spinDelta = (forwardVel / 0.34) * dt * (this.visual.spinDir || 1);
      for (const spinGroup of this.visual.wheelSpins) {
        spinGroup.rotation.x += spinDelta;
      }
    }

    // Animate SCPD Police Interceptor flashing red/blue LED roof lightbar!
    if (this.visual.updateLightbar) {
      this.visual.updateLightbar(performance.now() * 0.001);
    }

    // Drift-exit & Nitrous blue-white exhaust jets
    if (this.visual.boostFlames) {
      const activeFlame = this.driftBoostTimer > 0 || this.nosActive;
      for (const flame of this.visual.boostFlames) {
        flame.visible = activeFlame;
        if (activeFlame) {
          const zLen = (this.nosActive ? 1.45 : 0.85) + Math.random() * 0.55;
          flame.scale.set(this.nosActive ? 1.25 : 1, this.nosActive ? 1.25 : 1, zLen);
        }
      }
    }

    // Crisp amber-orange downshift / upshift / overrun exhaust backfire pops!
    if (this.visual.backfireFlames) {
      const showPop = this.backfireTimer > 0 && !this.nosActive;
      for (const pop of this.visual.backfireFlames) {
        pop.visible = showPop;
        if (showPop) {
          const sc = 0.75 + Math.random() * 0.85;
          pop.scale.set(sc * 0.9, sc * 0.9, sc * 1.3);
        }
      }
    }

    // Heated cherry-orange brake rotors inside rims!
    if (this.visual.setBrakeHeat) {
      this.visual.setBrakeHeat(this.brakeHeat);
    }

    // Taillights brighten smoothly when braking or drifting
    this.visual.setBrakeLights(this.ctrl.brake > 0.1 || this.ctrl.drift);
  }
}

// ============================================================================
// Live Civilian Street Traffic (Open-Road Japanese Mountain Pass Cruisers)
// ============================================================================
class TrafficCar {
  constructor({ style = 'sedan', colorHex = 0x9aa4ae, startIndex = 40, laneOffset = 4.4, direction = 1, cruiseSpeed = 15 }, scene, track) {
    this.style = style;
    this.track = track;
    this.direction = direction; // +1 same direction as race (right lane), -1 oncoming (left lane)
    this.baseLaneOffset = laneOffset;
    this.laneOffset = laneOffset;
    this.baseCruiseSpeed = cruiseSpeed;
    this.cruiseSpeed = cruiseSpeed;
    this.startIndex = startIndex;

    // Organic per-car human driving rhythm (subtle lane position variation & occasional speed shifts)
    this.wanderPhase = Math.random() * Math.PI * 2;
    this.wanderFreq = 0.25 + Math.random() * 0.45;
    this.wanderAmp = 0.22 + Math.random() * 0.36;
    this.rerandomizeCooldown = 4 + Math.random() * 8;

    const CAR_SCALE = 1.24;
    this.visual = createTrafficCar(style, colorHex);
    this.visual.root.scale.setScalar(CAR_SCALE);
    scene.add(this.visual.root);

    this.halfL = this.visual.halfL * CAR_SCALE;
    this.halfW = this.visual.halfW * CAR_SCALE;

    this.reset();
  }

  reset() {
    this.trackFloat = ((this.startIndex % this.track.n) + this.track.n) % this.track.n;
    this.trackIndex = Math.floor(this.trackFloat);
    this.speed = this.cruiseSpeed;
    this.bumpLat = 0;
    this.bumpTimer = 0;
    this.nearMissCooldown = 0;
    this.syncFromTrack(0);
  }

  syncFromTrack(dt) {
    const n = this.track.n;
    const f = ((this.trackFloat % n) + n) % n;
    const i0 = Math.floor(f);
    const i1 = (i0 + 1) % n;
    const alpha = f - i0;
    const p0 = this.track.points[i0];
    const p1 = this.track.points[i1];

    const px = p0.x + (p1.x - p0.x) * alpha;
    const py = p0.y + (p1.y - p0.y) * alpha;
    const pz = p0.z + (p1.z - p0.z) * alpha;
    const bank = this.track.getBank(i0) + (this.track.getBank(i1) - this.track.getBank(i0)) * alpha;

    let tx = p0.tx + (p1.tx - p0.tx) * alpha;
    let tz = p0.tz + (p1.tz - p0.tz) * alpha;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;

    const rx = -tz;
    const rz = tx;
    const naturalWander = Math.sin(this.wanderPhase) * this.wanderAmp;
    const lat = clamp(this.laneOffset + naturalWander + this.bumpLat, -(this.track.halfWidth - 1.75), this.track.halfWidth - 1.75);

    this.x = px + rx * lat;
    this.y = py + lat * Math.sin(bank);
    this.z = pz + rz * lat;
    this.trackIndex = i0;

    const dirTx = tx * this.direction;
    const dirTz = tz * this.direction;
    this.heading = Math.atan2(dirTx, dirTz);
    this.vx = dirTx * this.speed;
    this.vz = dirTz * this.speed;

    // Exact mountain road slope & banking along the car's travel direction
    const segHoriz = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
    const rawSlopePitch = -Math.atan2((p1.y - p0.y) * this.direction, segHoriz);

    this.visual.root.position.set(this.x, this.y + 0.04, this.z);
    this.visual.root.rotation.order = 'YXZ';
    this.visual.root.rotation.y = this.heading;
    this.visual.root.rotation.x = rawSlopePitch;
    this.visual.root.rotation.z = -bank * this.direction;

    if (dt > 0 && this.visual.wheelSpins) {
      const spinDelta = (this.speed / 0.32) * dt;
      for (const spinGroup of this.visual.wheelSpins) {
        spinGroup.rotation.x += spinDelta;
      }
    }
  }

  update(dt, allTraffic, playerTrackIdx = -1) {
    this.wanderPhase += dt * this.wanderFreq;

    // Recover smoothly from any bump back to normal lane & cruising speed
    if (this.bumpTimer > 0) {
      this.bumpTimer = Math.max(0, this.bumpTimer - dt);
    }
    if (this.nearMissCooldown > 0) {
      this.nearMissCooldown = Math.max(0, this.nearMissCooldown - dt);
    }
    this.bumpLat *= Math.exp(-2.4 * dt);

    // Dynamic out-of-sight re-randomization on the far side of the mountain loop so Lap 2 never repeats Lap 1!
    if (playerTrackIdx >= 0) {
      this.rerandomizeCooldown -= dt;
      if (this.rerandomizeCooldown <= 0) {
        const n = this.track.n;
        const ringDist = Math.min(
          Math.abs(this.trackIndex - playerTrackIdx),
          n - Math.abs(this.trackIndex - playerTrackIdx)
        );
        if (ringDist > n * 0.34) {
          this.rerandomizeCooldown = 9 + Math.random() * 11;
          this.cruiseSpeed = clamp(this.baseCruiseSpeed * (0.78 + Math.random() * 0.48), 10.5, 22.0);
          const sign = this.direction >= 0 ? 1 : -1;
          this.laneOffset = sign * (3.6 + Math.random() * 2.1);
        } else {
          this.rerandomizeCooldown = 2.0;
        }
      }
    }

    let targetSpeed = this.bumpTimer > 0 ? this.cruiseSpeed * 0.45 : this.cruiseSpeed;

    // Gentle spacing behind slower traffic in the same lane & direction
    for (const other of allTraffic) {
      if (other === this || other.direction !== this.direction) continue;
      if (Math.abs(other.laneOffset - this.laneOffset) > 2.4) continue;
      const dIdx = ((other.trackFloat - this.trackFloat) * this.direction + this.track.n) % this.track.n;
      if (dIdx > 0.1 && dIdx < 5.0) {
        targetSpeed = Math.min(targetSpeed, other.speed * 0.90);
      }
    }

    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-3.5 * dt));

    const curIdx = Math.floor(((this.trackFloat % this.track.n) + this.track.n) % this.track.n);
    const nextIdx = (curIdx + 1) % this.track.n;
    const p0 = this.track.points[curIdx];
    const p1 = this.track.points[nextIdx];
    const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;

    this.trackFloat = (this.trackFloat + ((this.speed * dt) / segLen) * this.direction + this.track.n) % this.track.n;
    this.syncFromTrack(dt);
  }
}

// ---- Main Game Application ----
let scene, camera, renderer, track, effects;
let racers = [];
let trafficCars = [];
let player = null;
let raceState = 'menu'; // 'menu' | 'racing' | 'finished'
let raceTime = 0;
let lastTimestamp = 0;

// Smooth camera state
const camPos = new THREE.Vector3(0, 8, -14);
const camLook = new THREE.Vector3(0, 1.5, 10);
let cameraShake = 0;

function triggerCameraShake(amount) {
  cameraShake = Math.min(0.65, Math.max(cameraShake, amount));
}

function computeGearRpm(speedMetersPerSec) {
  // NFS Hot Pursuit exotic 6-speed gearbox scale (~255 km/h normal, ~315 km/h on N2O)
  const kmh = Math.round(speedMetersPerSec * 4.15);
  const gear = kmh < 54 ? 1 : kmh < 102 ? 2 : kmh < 152 ? 3 : kmh < 204 ? 4 : kmh < 254 ? 5 : 6;
  const gearMin = [0, 0, 48, 96, 146, 198, 248][gear];
  const gearMax = [0, 58, 108, 158, 210, 262, 330][gear];
  const rpmNorm = clamp((kmh - gearMin) / (gearMax - gearMin), 0.12, 1.0);
  return { kmh, gear, rpmNorm };
}

const LOCAL_LB_KEY = 'akina_touge_leaderboard_v1';
const IS_STATIC_HOST = window.location.hostname.endsWith('.github.io');

function loadLocalLeaderboard() {
  try {
    const raw = window.localStorage.getItem(LOCAL_LB_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalLeaderboard(entry) {
  const entries = loadLocalLeaderboard();
  entries.push(entry);
  entries.sort((a, b) => (b.driftScore || 0) - (a.driftScore || 0) || (a.raceTime || 9999) - (b.raceTime || 9999));
  const top = entries.slice(0, 10);
  try {
    window.localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(top));
  } catch {
    // Ignore private-browsing storage quota errors
  }
  return top;
}

async function fetchLeaderboard() {
  if (IS_STATIC_HOST) {
    renderLeaderboard(loadLocalLeaderboard());
    return;
  }
  try {
    const res = await fetch('./api/leaderboard');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.entries)) throw new Error('Invalid leaderboard payload');
    renderLeaderboard(data.entries);
  } catch {
    // Static hosting fallback (GitHub Pages): persist records locally in browser
    renderLeaderboard(loadLocalLeaderboard());
  }
}

async function submitScore(driver, driftScore, timeSec, position) {
  const entry = { driver, driftScore, raceTime: Number(timeSec.toFixed(2)), position };
  if (IS_STATIC_HOST) {
    renderLeaderboard(saveLocalLeaderboard(entry));
    return;
  }
  try {
    const res = await fetch('./api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.entries)) throw new Error('Invalid leaderboard payload');
    renderLeaderboard(data.entries);
  } catch {
    renderLeaderboard(saveLocalLeaderboard(entry));
  }
}

function renderLeaderboard(entries) {
  const html = !entries.length
    ? '<div class="lb-row"><span>No runs saved yet — set the first Akina record!</span></div>'
    : entries
        .slice(0, 5)
        .map(
          (e, i) =>
            `<div class="lb-row">
              <span>#${i + 1} ${escapeHtml(e.driver)} (${ordinal(e.position)})</span>
              <span class="mono">${e.driftScore.toLocaleString()} pts • ${formatTime(e.raceTime)}</span>
            </div>`
        )
        .join('');
  if (LEADERBOARD_EL) LEADERBOARD_EL.innerHTML = html;
  if (DASH_LEADERBOARD) DASH_LEADERBOARD.innerHTML = html;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function resetPlayerToTrack() {
  if (!player || !track) return;
  const p = track.getPoint(player.trackIndex);
  player.x = p.x;
  player.y = p.y;
  player.z = p.z;
  player.heading = Math.atan2(p.tx, p.tz);
  player.vx = 0;
  player.vz = 0;
  player.angularVel = 0;
  player.driftCombo = 0;
}

function setupInput() {
  const kbState = { throttle: false, brake: false, left: false, right: false, drift: false, nos: false };
  const touchState = { throttle: false, brake: false, left: false, right: false, drift: false, nos: false };

  const syncCombinedInput = () => {
    keys.throttle = kbState.throttle || touchState.throttle;
    keys.brake = kbState.brake || touchState.brake;
    keys.left = kbState.left || touchState.left;
    keys.right = kbState.right || touchState.right;
    keys.drift = kbState.drift || touchState.drift;
    keys.nos = kbState.nos || touchState.nos;
  };

  const setKey = (code, down) => {
    if (code === 'KeyW' || code === 'ArrowUp') kbState.throttle = down;
    if (code === 'KeyS' || code === 'ArrowDown') kbState.brake = down;
    if (code === 'KeyA' || code === 'ArrowLeft') kbState.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') kbState.right = down;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') kbState.drift = down;
    if (code === 'KeyN' || code === 'KeyE') kbState.nos = down;
    syncCombinedInput();
  };

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === DRIVER_INPUT) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    setKey(e.code, true);

    if (e.code === 'KeyC' && raceState === 'racing') {
      cameraMode = (cameraMode + 1) % 4;
      if (BTN_CAM) BTN_CAM.textContent = CAMERA_LABELS[cameraMode];
    } else if (e.code === 'KeyT') {
      cycleSkyTheme();
    } else if (e.code === 'KeyG') {
      setRoadSurface(roadSurface === 'dry' ? 'damp' : 'dry');
    } else if (e.code === 'KeyR' && raceState === 'racing') {
      resetPlayerToTrack();
    } else if (e.code === 'KeyM') {
      soundEnabled = !soundEnabled;
    } else if (e.code === 'Enter' && raceState === 'menu') {
      startRace();
    }
  });

  window.addEventListener('keyup', (e) => setKey(e.code, false));
  window.addEventListener('blur', () => {
    for (const k of Object.keys(kbState)) {
      kbState[k] = false;
      touchState[k] = false;
    }
    syncCombinedInput();
  });

  // Multi-touch mobile controls (supports sliding left<->right & pressing gas+drift/N2O together!)
  const touchRoot = document.getElementById('touch-controls');
  const touchButtons = touchRoot ? Array.from(touchRoot.querySelectorAll('[data-control]')) : [];

  const updateTouchButtonsVisual = () => {
    for (const btn of touchButtons) {
      const ctrl = btn.dataset.control;
      btn.classList.toggle('active', Boolean(touchState[ctrl]));
    }
  };

  const applyTouches = (touchList) => {
    for (const k of Object.keys(touchState)) touchState[k] = false;
    for (let i = 0; i < touchList.length; i++) {
      const t = touchList[i];
      const el = document.elementFromPoint(t.clientX, t.clientY);
      const btn = el ? el.closest('[data-control]') : null;
      if (btn && btn.dataset.control in touchState) {
        touchState[btn.dataset.control] = true;
      }
    }
    syncCombinedInput();
    updateTouchButtonsVisual();
  };

  if (touchRoot) {
    const onTouch = (e) => {
      e.preventDefault();
      document.body.classList.add('touch-active');
      audio.init();
      applyTouches(e.touches);
    };
    touchRoot.addEventListener('touchstart', onTouch, { passive: false });
    touchRoot.addEventListener('touchmove', onTouch, { passive: false });
    touchRoot.addEventListener('touchend', onTouch, { passive: false });
    touchRoot.addEventListener('touchcancel', onTouch, { passive: false });

    // Mouse/pointer fallback so mobile emulation & stylus work cleanly too
    for (const btn of touchButtons) {
      const ctrl = btn.dataset.control;
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.preventDefault();
        audio.init();
        touchState[ctrl] = true;
        syncCombinedInput();
        updateTouchButtonsVisual();
      });
      const releasePointer = (e) => {
        if (e.pointerType === 'touch') return;
        touchState[ctrl] = false;
        syncCombinedInput();
        updateTouchButtonsVisual();
      };
      btn.addEventListener('pointerup', releasePointer);
      btn.addEventListener('pointerleave', releasePointer);
      btn.addEventListener('pointercancel', releasePointer);
    }
  }

  // Reveal touch controls automatically on first touch anywhere on touchscreens
  window.addEventListener(
    'touchstart',
    () => {
      document.body.classList.add('touch-active');
    },
    { once: true, passive: true }
  );

  // Mobile utility buttons (CAM / SKY / RST / SFX)
  const btnCam = document.getElementById('btn-cam');
  const btnThemeQuick = document.getElementById('btn-theme-quick');
  const btnReset = document.getElementById('btn-reset');
  const btnAudio = document.getElementById('btn-audio');
  if (btnCam) {
    btnCam.textContent = CAMERA_LABELS[cameraMode];
    btnCam.addEventListener('click', () => {
      if (raceState === 'racing') {
        cameraMode = (cameraMode + 1) % 4;
        btnCam.textContent = CAMERA_LABELS[cameraMode];
      }
    });
  }
  if (btnThemeQuick) {
    btnThemeQuick.addEventListener('click', () => {
      cycleSkyTheme();
    });
  }
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      if (raceState === 'racing') resetPlayerToTrack();
    });
  }
  if (btnAudio) {
    btnAudio.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      btnAudio.textContent = soundEnabled ? 'SFX' : 'MUTE';
      btnAudio.classList.toggle('muted', !soundEnabled);
    });
  }

  for (const btn of CAR_BUTTONS) {
    btn.addEventListener('click', () => {
      const carId = btn.dataset.car;
      if (carId && CAR_ROSTER[carId]) {
        selectCar(carId);
      }
    });
  }
  if (BTN_THEME_DAY) {
    BTN_THEME_DAY.addEventListener('click', () => setSkyTheme('day'));
  }
  if (BTN_THEME_SUNSET) {
    BTN_THEME_SUNSET.addEventListener('click', () => setSkyTheme('sunset'));
  }
  if (BTN_THEME_NIGHT) {
    BTN_THEME_NIGHT.addEventListener('click', () => setSkyTheme('night'));
  }
  if (BTN_SURFACE) {
    BTN_SURFACE.addEventListener('click', () => {
      setRoadSurface(roadSurface === 'dry' ? 'damp' : 'dry');
    });
  }
  if (BTN_PURSUIT) {
    BTN_PURSUIT.addEventListener('click', () => {
      policeEnabled = !policeEnabled;
      BTN_PURSUIT.classList.toggle('active', policeEnabled);
      BTN_PURSUIT.textContent = policeEnabled ? 'ON' : 'OFF';
      if (track && scene && raceState === 'menu') {
        spawnRacersForCar(selectedCarId);
        drawMinimap();
      }
    });
  }
  if (BTN_DASH_REPLAY) {
    BTN_DASH_REPLAY.addEventListener('click', startRace);
  }
  if (BTN_DASH_MENU) {
    BTN_DASH_MENU.addEventListener('click', returnToMainMenu);
  }

  START_BTN.addEventListener('click', startRace);
}

// Build an all high-poly 3D GLB 5-rival supercar grid (Concept GT Hypercars, GT-Wing racers, 458 Spiders & SCPD Police!)
function getActiveRivalConfigs(playerCarId = selectedCarId) {
  const priorityOrder = [
    'apex_silver',
    'apex_cobalt',
    'f458_white',
    'apex_gold',
    'apex_emerald',
    'f458_blue',
    'f458_red',
    'apex_crimson',
  ];
  const picked = [];
  if (policeEnabled && playerCarId !== 'police_458') {
    picked.push('police_458');
  }
  for (const id of priorityOrder) {
    if (picked.length >= 5) break;
    if (id !== playerCarId && !picked.includes(id)) {
      picked.push(id);
    }
  }
  const gridSlots = [
    { startIndex: 4,  laneOffset: -3.6 },
    { startIndex: 6,  laneOffset:  3.6 },
    { startIndex: 8,  laneOffset: -3.6 },
    { startIndex: 10, laneOffset:  3.6 },
    { startIndex: 12, laneOffset: -3.6 },
  ];
  return picked.map((id, i) => {
    const spec = CAR_ROSTER[id];
    return {
      id: spec.id,
      name: spec.rivalName,
      color: spec.color,
      accent: '#202630',
      laneOffset: gridSlots[i].laneOffset,
      startIndex: gridSlots[i].startIndex,
      skill: spec.skill,
      driftStyle: spec.driftStyle,
    };
  });
}

function spawnTraffic() {
  if (!scene || !track) return;
  for (const tCar of trafficCars) {
    if (tCar && tCar.visual && tCar.visual.root) {
      scene.remove(tCar.visual.root);
    }
  }
  trafficCars = [];

  // Genuinely randomized open-road Japanese mountain traffic (5 vehicle types, 16 soft commuter colors,
  // non-uniform organic spacing, independent random directions, varied speeds & natural lane offsets!)
  const styles = ['sedan', 'sedan', 'hatch', 'hatch', 'kei', 'suv', 'suv', 'van'];
  const commuterPalette = [
    0xa4adb6, 0xc2bcb0, 0x73828f, 0x7a887d,
    0xb5bcc4, 0x8e8680, 0x62707e, 0x9aa49a,
    0xb6bec6, 0x8a7d7a, 0xd4d8dc, 0x4f5966,
    0x6e7868, 0x9c8f7e, 0x5c6d7a, 0x8d6e70,
  ];
  const speedRanges = {
    sedan: [14.5, 20.5],
    suv:   [13.5, 19.0],
    hatch: [13.0, 18.5],
    kei:   [11.2, 15.8],
    van:   [10.8, 15.2],
  };

  const n = track.n;
  const maxTraffic = 13 + Math.floor(Math.random() * 4); // 13..16 random vehicles per race
  let cursor = 22 + Math.floor(Math.random() * 14);      // Clear of the starting grid

  while (trafficCars.length < maxTraffic && cursor < n - 14) {
    const style = styles[Math.floor(Math.random() * styles.length)];
    const colorHex = commuterPalette[Math.floor(Math.random() * commuterPalette.length)];
    const direction = Math.random() < 0.52 ? -1 : 1; // Independent random direction (never strict alternating!)
    const laneOffset = direction * (3.75 + Math.random() * 1.95);
    const [sMin, sMax] = speedRanges[style];
    const cruiseSpeed = sMin + Math.random() * (sMax - sMin);

    const tCar = new TrafficCar(
      { style, colorHex, startIndex: cursor, laneOffset, direction, cruiseSpeed },
      scene,
      track
    );
    if (tCar.visual && tCar.visual.setNightLights) {
      tCar.visual.setNightLights(skyTheme);
    }
    trafficCars.push(tCar);

    // Non-uniform organic spacing: occasional close pair/cluster (12..18) or open stretch (24..44)!
    const isCluster = Math.random() < 0.28;
    const step = isCluster
      ? 11 + Math.floor(Math.random() * 8)
      : 21 + Math.floor(Math.random() * 23);
    cursor += step;
  }
}

function spawnRacersForCar(carId = selectedCarId) {
  if (!scene || !track) return;

  // Cleanly detach previous race car models from the scene
  for (const car of racers) {
    if (car && car.visual && car.visual.root) {
      scene.remove(car.visual.root);
    }
  }
  racers = [];

  const spec = CAR_ROSTER[carId] || CAR_ROSTER.f458_red;
  const driverLabel = (DRIVER_INPUT && DRIVER_INPUT.value.trim()) || spec.driver;
  const playerCfg = {
    id: spec.id,
    name: `${driverLabel} (${spec.label})`,
    color: spec.color,
    accent: '#202630',
    isPlayer: true,
    startIndex: 2,
    laneOffset: 3.6,
  };

  player = new Racer(playerCfg, scene, track);
  racers.push(player);

  const rivalList = getActiveRivalConfigs(spec.id);
  for (const rCfg of rivalList) {
    racers.push(
      new Racer(
        {
          ...rCfg,
          isPlayer: false,
        },
        scene,
        track
      )
    );
  }

  for (const car of racers) {
    if (car.visual && car.visual.setNightLights) {
      car.visual.setNightLights(skyTheme);
    }
  }
}

function setSkyTheme(theme) {
  skyTheme = theme === 'day' || theme === 'sunset' ? theme : 'night';
  if (BTN_THEME_DAY) BTN_THEME_DAY.classList.toggle('active', skyTheme === 'day');
  if (BTN_THEME_SUNSET) BTN_THEME_SUNSET.classList.toggle('active', skyTheme === 'sunset');
  if (BTN_THEME_NIGHT) BTN_THEME_NIGHT.classList.toggle('active', skyTheme === 'night');

  const btnThemeQuick = document.getElementById('btn-theme-quick');
  if (btnThemeQuick) {
    btnThemeQuick.textContent = skyTheme === 'day' ? 'DAY' : skyTheme === 'sunset' ? 'DUSK' : 'NGHT';
  }

  if (envCtrl && envCtrl.applyTheme) {
    envCtrl.applyTheme(skyTheme);
  }
  for (const car of racers) {
    if (car.visual && car.visual.setNightLights) {
      car.visual.setNightLights(skyTheme);
    }
  }
  for (const tCar of trafficCars) {
    if (tCar.visual && tCar.visual.setNightLights) {
      tCar.visual.setNightLights(skyTheme);
    }
  }
}

function cycleSkyTheme() {
  const order = ['day', 'sunset', 'night'];
  const next = order[(order.indexOf(skyTheme) + 1) % order.length];
  setSkyTheme(next);
}

function setRoadSurface(surface) {
  roadSurface = surface === 'damp' ? 'damp' : 'dry';
  const isDamp = roadSurface === 'damp';
  if (BTN_SURFACE) {
    BTN_SURFACE.classList.toggle('active', isDamp);
    BTN_SURFACE.textContent = isDamp ? 'DAMP' : 'DRY';
    BTN_SURFACE.setAttribute('aria-pressed', String(isDamp));
  }
  if (envCtrl && envCtrl.applySurface) {
    envCtrl.applySurface(roadSurface);
  }
}

function selectCar(carId) {
  const spec = CAR_ROSTER[carId] || CAR_ROSTER.f458_red;
  selectedCarId = spec.id;
  gameMode = spec.series;

  for (const btn of CAR_BUTTONS) {
    btn.classList.toggle('active', btn.dataset.car === selectedCarId);
  }

  if (OVERLAY_BADGE) {
    OVERLAY_BADGE.textContent = 'HOT PURSUIT × TOUGE • OPEN ROAD';
  }
  if (OVERLAY_TITLE) {
    OVERLAY_TITLE.textContent = 'AKINA PURSUIT';
  }
  if (OVERLAY_SUBTITLE) {
    OVERLAY_SUBTITLE.innerHTML = `<strong>${spec.label}</strong> vs. high-poly 3D supercar rivals through random street traffic &amp; SCPD pursuit.`;
  }
  if (MINIMAP_LABEL) {
    MINIMAP_LABEL.textContent = 'AKINA PURSUIT PASS';
  }
  if (START_BTN) {
    START_BTN.textContent = 'START PURSUIT RACE';
  }

  // Update default driver name if the user hasn't customized it
  if (DRIVER_INPUT) {
    const cur = DRIVER_INPUT.value.trim();
    if (!cur || DEFAULT_DRIVER_NAMES.has(cur)) {
      DRIVER_INPUT.value = spec.driver;
    }
  }

  if (typeof audio !== 'undefined' && audio.setEngineProfile) {
    audio.setEngineProfile(spec.series);
  }
  if (cockpitRig && cockpitRig.setCarColor) {
    cockpitRig.setCarColor(spec.hoodHex, spec.stripeHex);
  }
  if (track && scene) {
    spawnRacersForCar(selectedCarId);
    drawMinimap();
  }
}

function returnToMainMenu() {
  raceState = 'menu';
  introTimer = 0;
  finishCinematicTimer = 0;
  finishData = null;
  if (INTRO_COUNTDOWN) INTRO_COUNTDOWN.classList.add('hidden');
  if (FINISH_BANNER) FINISH_BANNER.classList.add('hidden');
  if (FINISH_DASHBOARD) FINISH_DASHBOARD.classList.add('hidden');
  if (FINISH_SUMMARY) FINISH_SUMMARY.classList.add('hidden');
  if (HUD) HUD.classList.add('hidden');
  if (NOS_VIGNETTE) NOS_VIGNETTE.classList.remove('active');
  if (audio.updateSiren) audio.updateSiren(0, false);

  // Restore clean grid showcase for car selection
  spawnRacersForCar(selectedCarId);
  spawnTraffic();
  selectCar(selectedCarId);
  if (OVERLAY) OVERLAY.classList.remove('hidden');
}

function showFinishDashboard() {
  raceState = 'finished';
  if (FINISH_BANNER) FINISH_BANNER.classList.add('hidden');
  if (HUD) HUD.classList.add('hidden');
  if (NOS_VIGNETTE) NOS_VIGNETTE.classList.remove('active');

  if (finishData) {
    const posWord = ordinal(finishData.pos).toUpperCase();
    if (DASH_POS_TITLE) DASH_POS_TITLE.textContent = `${posWord} PLACE`;
    if (DASH_CAR_SUBTITLE) DASH_CAR_SUBTITLE.textContent = `${finishData.carLabel} • ${finishData.driver}`;
    if (DASH_RANK_BADGE) DASH_RANK_BADGE.textContent = `P${finishData.pos}`;
    if (DASH_TIME) DASH_TIME.textContent = formatTime(finishData.finishTime);
    if (DASH_SCORE) DASH_SCORE.textContent = finishData.finalScore.toLocaleString();
    if (DASH_TOP_SPEED) DASH_TOP_SPEED.innerHTML = `${finishData.topSpeed} <small>KM/H</small>`;
    if (DASH_NEAR_MISSES) DASH_NEAR_MISSES.textContent = String(finishData.nearMisses);

    if (DASH_STANDINGS && finishData.standings) {
      DASH_STANDINGS.innerHTML = finishData.standings
        .map((c, idx) => {
          const dotColor = c.isPlayer ? '#e6ebf0' : c.color;
          const rightVal = c.isPlayer
            ? formatTime(finishData.finishTime)
            : c.finished
              ? formatTime(c.finishTime)
              : `P${idx + 1}`;
          return `<div class="dash-standing-row ${c.isPlayer ? 'is-player' : ''}">
            <span><span class="standing-dot" style="background:${dotColor}"></span>${idx + 1}. ${escapeHtml(c.name)}</span>
            <span class="mono">${rightVal}</span>
          </div>`;
        })
        .join('');
    }
  }

  if (FINISH_DASHBOARD) FINISH_DASHBOARD.classList.remove('hidden');
}

function startRace() {
  audio.init();
  effects.clearSkids();
  raceTime = 0;
  actionPillTimer = 0;
  apexClipCooldown = 0;
  playerMaxKmh = 0;
  playerNearMisses = 0;
  camDriftLag = 0;
  camShiftKick = 0;
  prevPlayerGear = 1;
  finishCinematicTimer = 0;
  finishData = null;

  // Launch into a 2.4-second NFS Rolling Start cinematic intro before handing live control!
  introTimer = 2.4;
  raceState = 'intro';

  // Ensure racers match the selected car & live driver name, and spawn fresh randomized street traffic every race!
  spawnRacersForCar(selectedCarId);
  spawnTraffic();

  for (const car of racers) {
    car.rebuildSpeedProfile();
  }

  player.reset(2, 3.6);
  const rivalList = getActiveRivalConfigs(selectedCarId);
  rivalList.forEach((cfg, idx) => {
    if (racers[idx + 1]) racers[idx + 1].reset(cfg.startIndex, cfg.laneOffset);
  });

  // Give the entire grid a clean rolling start momentum (~72 km/h) so the camera swoops over moving supercars!
  for (const car of racers) {
    const rollSpd = 18.0;
    car.vx = Math.sin(car.heading) * rollSpd;
    car.vz = Math.cos(car.heading) * rollSpd;
    car.speed = rollSpd;
  }

  if (envCtrl) {
    envCtrl.applyTheme(skyTheme);
    envCtrl.applySurface(roadSurface);
    envCtrl.updateBanners();
  }

  // Position intro camera at dramatic low front-3/4 angle to swoop seamlessly behind the tailpipes!
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  const rx = -fz;
  const rz = fx;
  camPos.set(player.x + fx * 6.5 - rx * 4.5, player.y + 1.65, player.z + fz * 6.5 - rz * 4.5);
  camLook.set(player.x + fx * 2.0, player.y + 0.95, player.z + fz * 2.0);

  if (FINISH_BANNER) FINISH_BANNER.classList.add('hidden');
  if (FINISH_DASHBOARD) FINISH_DASHBOARD.classList.add('hidden');
  if (INTRO_SUB) {
    const spec = CAR_ROSTER[selectedCarId] || CAR_ROSTER.f458_red;
    INTRO_SUB.textContent = `${spec.label.toUpperCase()} • ${roadSurface === 'damp' ? 'DAMP PASS' : 'AKINA PASS'}`;
  }
  if (INTRO_NUM) {
    INTRO_NUM.textContent = '3';
    INTRO_NUM.classList.remove('go');
  }
  if (INTRO_COUNTDOWN) INTRO_COUNTDOWN.classList.remove('hidden');
  OVERLAY.classList.add('hidden');
  FINISH_SUMMARY.classList.add('hidden');
  HUD.classList.add('hidden');
}

// Exact 2D Oriented Bounding Box (OBB) SAT test between two cars
function testCarOBB(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // Fast broadphase rejection matching 1.24x scaled car diagonals
  if (dx * dx + dz * dz > 48.0) return null;

  const afx = Math.sin(a.heading);
  const afz = Math.cos(a.heading);
  const arx = -afz;
  const arz = afx;

  const bfx = Math.sin(b.heading);
  const bfz = Math.cos(b.heading);
  const brx = -bfz;
  const brz = bfx;

  const axes = [
    [afx, afz],
    [arx, arz],
    [bfx, bfz],
    [brx, brz],
  ];

  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  for (let k = 0; k < 4; k++) {
    const ax = axes[k][0];
    const az = axes[k][1];
    const dist = Math.abs(dx * ax + dz * az);
    const extA = a.halfL * Math.abs(afx * ax + afz * az) + a.halfW * Math.abs(arx * ax + arz * az);
    const extB = b.halfL * Math.abs(bfx * ax + bfz * az) + b.halfW * Math.abs(brx * ax + brz * az);
    const overlap = extA + extB - dist;
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestNx = ax;
      bestNz = az;
    }
  }

  // Ensure normal points from a -> b
  if (dx * bestNx + dz * bestNz < 0) {
    bestNx = -bestNx;
    bestNz = -bestNz;
  }

  return { nx: bestNx, nz: bestNz, overlap: minOverlap };
}

function clampCarInsideGuardrails(car) {
  const closest = track.findClosest(car.x, car.z, car.trackIndex);
  car.y = closest.y;
  const maxLat = track.halfWidth - 1.55;
  if (Math.abs(closest.lateral) > maxLat) {
    const sign = Math.sign(closest.lateral);
    const excess = Math.abs(closest.lateral) - maxLat;
    car.x -= closest.right.x * sign * excess;
    car.z -= closest.right.z * sign * excess;
    const vOut = car.vx * closest.right.x * sign + car.vz * closest.right.z * sign;
    if (vOut > 0) {
      car.vx -= closest.right.x * sign * vOut * 1.05;
      car.vz -= closest.right.z * sign * vOut * 1.05;
    }
  }
}

function resolveCarCollisions() {
  const touched = new Set();

  // 2 solver iterations ensure solid separation with zero bumper interpenetration
  for (let iter = 0; iter < 2; iter++) {
    let anyHit = false;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        const hit = testCarOBB(a, b);
        if (!hit) continue;

        anyHit = true;
        touched.add(a);
        touched.add(b);

        const { nx, nz, overlap } = hit;

        // Immediate solid positional separation (slight 1% slop prevents visual clipping)
        const push = overlap * 0.505;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;

        // Impulse response only on the first contact pass
        if (iter === 0) {
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relVn = rvx * nx + rvz * nz;

          if (relVn < 0) {
            const impactSpeed = -relVn;
            const restitution = 0.34;
            const imp = -(1 + restitution) * relVn * 0.5;
            a.vx -= nx * imp;
            a.vz -= nz * imp;
            b.vx += nx * imp;
            b.vz += nz * imp;

            // Mild tangential rub friction for realistic door-to-door scrapes
            const tx = -nz;
            const tz = nx;
            const relVt = rvx * tx + rvz * tz;
            const fric = relVt * 0.12;
            a.vx += tx * fric;
            a.vz += tz * fric;
            b.vx -= tx * fric;
            b.vz -= tz * fric;

            // Subtle yaw deflection on off-center / quarter-panel taps
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const aFwd = dx * Math.sin(a.heading) + dz * Math.cos(a.heading);
            const aSide = dx * -Math.cos(a.heading) + dz * Math.sin(a.heading);
            const yawBump = clamp((aFwd * (nx * -Math.cos(a.heading) + nz * Math.sin(a.heading)) - aSide * (nx * Math.sin(a.heading) + nz * Math.cos(a.heading))) * impactSpeed * 0.015, -0.85, 0.85);
            a.angularVel = clamp(a.angularVel - yawBump, -2.8, 2.8);
            b.angularVel = clamp(b.angularVel + yawBump * 0.8, -2.8, 2.8);

            a.speed = Math.hypot(a.vx, a.vz);
            b.speed = Math.hypot(b.vx, b.vz);

            if (impactSpeed > 2.2 && typeof effects !== 'undefined' && effects && effects.emitSparks) {
              effects.emitSparks(
                (a.x + b.x) * 0.5,
                (a.y + b.y) * 0.5,
                (a.z + b.z) * 0.5,
                (a.vx + b.vx) * 0.5,
                (a.vz + b.vz) * 0.5,
                14
              );
            }

            if (a.isPlayer || b.isPlayer) {
              if (impactSpeed > 1.8) {
                audio.playImpact(impactSpeed, true, soundEnabled);
                triggerCameraShake(clamp(impactSpeed / 22, 0.1, 0.55));
              }
              const pCar = a.isPlayer ? a : b;
              if (impactSpeed > 9.0 && pCar.driftCombo > 100) {
                pCar.totalDriftScore += Math.floor(pCar.driftCombo * 0.5);
                pCar.driftCombo = 0;
              }
            }
          }
        }
      }
    }
    // Racer vs. Civilian Street Traffic OBB collisions
    for (let i = 0; i < racers.length; i++) {
      const a = racers[i];
      for (let t = 0; t < trafficCars.length; t++) {
        const b = trafficCars[t];
        const hit = testCarOBB(a, b);
        if (!hit) continue;

        anyHit = true;
        touched.add(a);

        const { nx, nz, overlap } = hit;
        // Push racer cleanly out of traffic car (and nudge traffic car gently aside)
        a.x -= nx * overlap * 0.92;
        a.z -= nz * overlap * 0.92;

        if (iter === 0) {
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const relVn = rvx * nx + rvz * nz;

          if (relVn < 0) {
            const impactSpeed = -relVn;
            const restitution = 0.28;
            const imp = -(1 + restitution) * relVn * 0.72;
            a.vx -= nx * imp;
            a.vz -= nz * imp;
            a.vx *= 0.88;
            a.vz *= 0.88;
            a.speed = Math.hypot(a.vx, a.vz);

            // Brief traffic car lateral nudge & brake reaction (recovers cleanly back to lane)
            const tRightX = -Math.cos(b.heading);
            const tRightZ = Math.sin(b.heading);
            const latImpulse = (nx * tRightX + nz * tRightZ) * b.direction;
            b.bumpLat = clamp(b.bumpLat + latImpulse * 0.85, -1.6, 1.6);
            b.bumpTimer = 1.2;

            if (impactSpeed > 2.2 && typeof effects !== 'undefined' && effects && effects.emitSparks) {
              effects.emitSparks(
                (a.x + b.x) * 0.5,
                (a.y + b.y) * 0.5,
                (a.z + b.z) * 0.5,
                (a.vx + b.vx) * 0.5,
                (a.vz + b.vz) * 0.5,
                12
              );
            }

            if (a.isPlayer) {
              if (impactSpeed > 1.8) {
                audio.playImpact(impactSpeed, true, soundEnabled);
                triggerCameraShake(clamp(impactSpeed / 22, 0.12, 0.52));
              }
              if (impactSpeed > 8.5 && a.driftCombo > 100) {
                a.totalDriftScore += Math.floor(a.driftCombo * 0.5);
                a.driftCombo = 0;
              }
            }
          }
        }
      }
    }
    if (!anyHit) break;
  }

  // Re-clamp inside guardrails and immediately sync 3D transforms so zero overlap renders
  for (const car of touched) {
    clampCarInsideGuardrails(car);
    car.visual.root.position.set(car.x, car.y + 0.04, car.z);
    car.visual.root.rotation.order = 'YXZ';
    car.visual.root.rotation.y = car.heading;
    car.visual.root.rotation.x = car.roadSlopePitch || 0;
  }
}

// ============================================================================
// Project Motor Racing-Inspired Interactive 3D Driver Cockpit Rig
// - Sculpted satin-carbon dash + slim A-pillars + roof-mounted rearview mirror
// - Live rotating motorsport suede steering wheel w/ brushed spokes & 12-o'clock marker
// - Live glowing 3D MoTeC digital race display + 10 3D Shift-Light LEDs
// - Sleek curved painted hood with center power-dome & dark heat-extractor vents!
// ============================================================================
function createMotecDashTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090e16';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#243448';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 90);
  // Subtle motorsport MoTeC telemetry bars & layout
  ctx.fillStyle = '#182433';
  ctx.fillRect(14, 14, 228, 16);
  ctx.fillStyle = '#32de78';
  ctx.fillRect(16, 16, 86, 12);
  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(104, 16, 48, 12);
  ctx.fillStyle = '#7892b0';
  ctx.font = '700 13px monospace';
  ctx.fillText('RPM', 18, 48);
  ctx.fillText('OIL 94C', 18, 72);
  ctx.fillText('BAR 1.2', 174, 48);
  ctx.fillText('TIRE OK', 174, 72);
  ctx.fillStyle = '#eef4ff';
  ctx.font = '900 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RACE', 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ensureCockpitRig() {
  if (cockpitRig || !scene) return cockpitRig;

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.visible = false;

  // Readable satin interior materials (never crush to pure black silhouette!)
  const dashMat = new THREE.MeshLambertMaterial({ color: 0x262c36, emissive: 0x0b0e13 });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x343c48, emissive: 0x0d1016 });
  const suedeMat = new THREE.MeshLambertMaterial({ color: 0x1e232c, emissive: 0x090b10 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, metalness: 0.72, roughness: 0.28, emissive: 0x161a20 });
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0x151921, emissive: 0x06080c });
  const ventMat = new THREE.MeshLambertMaterial({ color: 0x12151b });
  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f5fa,
    roughness: 0.24,
    metalness: 0.16,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0.52,
  });

  // Sleek curved automotive hood with subtle center power-dome & fender shoulders (zero blocky bricks!)
  const hoodGeo = new THREE.PlaneGeometry(1.46, 1.30, 12, 6);
  hoodGeo.rotateX(-Math.PI / 2);
  const hPos = hoodGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const z = hPos.getZ(i);
    const nx = x / 0.73; // -1..+1
    const nz = (z + 0.65) / 1.30; // 0 (cowl) -> 1 (nose)
    // Gentle center power-dome + subtle curved outer fender crests + sleek nose drop
    const dome = 0.026 * Math.exp(-nx * nx * 4.5);
    const fenderCrest = 0.028 * Math.exp(-Math.pow((Math.abs(nx) - 0.84) / 0.16, 2));
    const noseDrop = -0.10 * nz * nz;
    hPos.setY(i, dome + fenderCrest + noseDrop);
  }
  hoodGeo.computeVertexNormals();
  const hood = new THREE.Mesh(hoodGeo, hoodMat);
  hood.position.set(0, 0.845, 1.44);
  root.add(hood);

  // Subtle recessed dark carbon hood heat-extractor vents
  for (const side of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.012, 0.22), ventMat);
    vent.position.set(side * 0.34, 0.845, 1.38);
    vent.rotation.x = 0.06;
    root.add(vent);
  }

  // Windshield cowl & sculpted Alcantara dashboard deck with subtle silver accent bevel
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.30), pillarMat);
  cowl.position.set(0, 0.855, 0.82);
  root.add(cowl);

  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 0.50), dashMat);
  dashTop.position.set(0, 0.76, 0.56);
  root.add(dashTop);

  const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.014, 0.02), trimMat);
  dashTrim.position.set(0, 0.872, 0.33);
  root.add(dashTrim);

  // Driver position slightly right-of-center (RHD Touge layout framed cleanly on both desktop & mobile!)
  const driverX = -0.14;
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.22), trimMat);
  binnacle.position.set(driverX, 0.915, 0.54);
  root.add(binnacle);

  // Live glowing 3D MoTeC-style racing display & 10 crisp 3D Shift-Light LEDs right above the wheel!
  const motecBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.022), pillarMat);
  motecBezel.position.set(driverX, 0.955, 0.43);
  motecBezel.rotation.x = -0.18;
  root.add(motecBezel);

  const motecScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.085),
    new THREE.MeshBasicMaterial({ map: createMotecDashTexture(), side: THREE.DoubleSide })
  );
  motecScreen.position.set(driverX, 0.955, 0.412);
  motecScreen.rotation.y = Math.PI;
  motecScreen.rotation.x = -0.18;
  root.add(motecScreen);

  const ledGeo = new THREE.BoxGeometry(0.017, 0.010, 0.010);
  const dashLeds = [];
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a323e });
    const led = new THREE.Mesh(ledGeo, mat);
    led.position.set(driverX + (i - 4.5) * 0.023, 1.006, 0.422);
    root.add(led);
    dashLeds.push(mat);
  }

  // Interactive 3D Motorsport Suede Steering Wheel clearly visible in lower frame!
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(driverX, 0.865, 0.25);
  wheelPivot.rotation.x = -0.22;

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.017, 10, 28), suedeMat);
  wheelPivot.add(rim);

  // Iconic motorsport 12-o'clock top alignment band (clearly shows live steering & counter-steer!)
  const topStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.036, 0.038),
    new THREE.MeshBasicMaterial({ color: 0xf5c832 })
  );
  topStripe.position.set(0, 0.155, 0);
  wheelPivot.add(topStripe);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.038, 14), trimMat);
  hub.rotation.x = Math.PI / 2;
  wheelPivot.add(hub);

  const hubCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.041, 14),
    new THREE.MeshBasicMaterial({ color: 0xd92638 })
  );
  hubCap.rotation.x = Math.PI / 2;
  wheelPivot.add(hubCap);

  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.024, 0.014), metalMat);
  spokeL.position.set(0.075, -0.01, 0.006);
  const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.024, 0.014), metalMat);
  spokeR.position.set(-0.075, -0.01, 0.006);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.135, 0.014), metalMat);
  spokeB.position.set(0, -0.08, 0.006);
  wheelPivot.add(spokeL, spokeR, spokeB);

  for (const side of [-1, 1]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.085, 0.008), trimMat);
    paddle.position.set(side * 0.10, 0.02, 0.032);
    wheelPivot.add(paddle);
  }
  root.add(wheelPivot);

  // Slim symmetric windshield A-pillars, upper roof header & compact high-mounted rearview mirror
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.68, 0.056), pillarMat);
    aPillar.position.set(side * 0.68, 1.18, 0.50);
    aPillar.rotation.x = -0.66;
    aPillar.rotation.z = side * 0.14;
    root.add(aPillar);
  }
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.055, 0.12), pillarMat);
  roofBar.position.set(0, 1.43, 0.28);
  root.add(roofBar);

  const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.018), pillarMat);
  mirrorStem.position.set(0.08, 1.39, 0.42);
  root.add(mirrorStem);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.042, 0.020), pillarMat);
  mirror.position.set(0.08, 1.365, 0.42);
  root.add(mirror);
  const mirrorFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.155, 0.032),
    new THREE.MeshBasicMaterial({ color: 0x263446 })
  );
  mirrorFace.position.set(0.08, 1.365, 0.409);
  mirrorFace.rotation.y = Math.PI;
  root.add(mirrorFace);

  scene.add(root);
  cockpitRig = {
    root,
    wheelPivot,
    dashLeds,
    hoodMat,
    topStripeMat: topStripe.material,
    setCarColor(hoodHex, stripeHex) {
      hoodMat.color.setHex(hoodHex ?? 0xe4e8ee);
      topStripe.material.color.setHex(stripeHex ?? 0xc96d74);
    },
    updateDashLeds(rpmNorm, nowMs) {
      const litCount = Math.floor(clamp((rpmNorm - 0.34) / 0.60, 0, 1) * 10);
      const redlineFlash = rpmNorm > 0.92 && Math.floor(nowMs / 65) % 2 === 0;
      for (let i = 0; i < 10; i++) {
        if (redlineFlash) {
          dashLeds[i].color.setHex(0xd4626a);
        } else if (i < litCount) {
          dashLeds[i].color.setHex(i < 4 ? 0x6cb892 : i < 7 ? 0xdcb46c : 0xd4626a);
        } else {
          dashLeds[i].color.setHex(0x28303b);
        }
      }
    },
  };
  const initSpec = CAR_ROSTER[selectedCarId] || CAR_ROSTER.ae86;
  cockpitRig.setCarColor(initSpec.hoodHex, initSpec.stripeHex);
  return cockpitRig;
}

function updateCamera(dt) {
  if (!player) return;

  const rig = ensureCockpitRig();
  const isCockpit = raceState === 'racing' && cameraMode === 1;
  if (rig) rig.root.visible = isCockpit;
  if (player.visual && player.visual.root) {
    player.visual.root.visible = !isCockpit;
  }

  if (raceState === 'intro') {
    // 2.4-second NFS Rolling Start swoop: glides smoothly from low front-3/4 around behind the tailpipes!
    const tNorm = clamp(1 - introTimer / 2.4, 0, 1);
    const ease = tNorm * tNorm * (3 - 2 * tNorm); // smoothstep
    const angleOff = (1 - ease) * 2.25; // sweeps from +129° front-side smoothly to 0° directly behind!
    const sweepHeading = player.heading + Math.PI + angleOff;
    const dist = 7.4 - ease * 0.45;
    const h = 1.65 + ease * 1.00;
    const targetX = player.x + Math.sin(sweepHeading) * dist;
    const targetY = player.y + h;
    const targetZ = player.z + Math.cos(sweepHeading) * dist;
    const follow = 1 - Math.exp(-8.5 * dt);
    camPos.x += (targetX - camPos.x) * follow;
    camPos.y += (targetY - camPos.y) * follow;
    camPos.z += (targetZ - camPos.z) * follow;

    const fxI = Math.sin(player.heading);
    const fzI = Math.cos(player.heading);
    const lookX = player.x + fxI * (1.8 + ease * 13.2);
    const lookY = player.y + 0.92 + ease * 0.16;
    const lookZ = player.z + fzI * (1.8 + ease * 13.2);
    camLook.x += (lookX - camLook.x) * follow;
    camLook.y += (lookY - camLook.y) * follow;
    camLook.z += (lookZ - camLook.z) * follow;

    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const introFov = 50 + ease * 7.5;
    camera.fov += (introFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
    return;
  }

  if (raceState === 'finishing') {
    // Cinematic NFS-style finish-line sweep: glides smoothly from rear-3/4 to a heroic low side-front angle
    // while watching the player's car blast past the finish line on autopilot!
    const progress = clamp(1 - finishCinematicTimer / 3.0, 0, 1);
    const sweepAngle = player.heading + Math.PI + progress * 1.35;
    const dist = 7.8 + progress * 2.4;
    const h = 2.35 - progress * 0.45;
    const targetX = player.x + Math.sin(sweepAngle) * dist;
    const targetY = player.y + h;
    const targetZ = player.z + Math.cos(sweepAngle) * dist;
    const smooth = 1 - Math.exp(-5.5 * dt);
    camPos.x += (targetX - camPos.x) * smooth;
    camPos.y += (targetY - camPos.y) * smooth;
    camPos.z += (targetZ - camPos.z) * smooth;
    camera.position.copy(camPos);
    camera.lookAt(player.x, player.y + 0.85, player.z);
    camera.fov += (54 - camera.fov) * (1 - Math.exp(-4 * dt));
    camera.updateProjectionMatrix();
    return;
  }

  if (raceState !== 'racing') {
    // Showcase orbit closer to the player car (centered cleanly behind Results Dashboard, offset right for Main Menu!)
    const t = performance.now() * 0.00028;
    const radius = raceState === 'finished' ? 8.8 : 9.4;
    const height = raceState === 'finished' ? 2.5 : 2.9;
    camera.position.set(
      player.x + Math.sin(t) * radius,
      player.y + height,
      player.z + Math.cos(t) * radius
    );
    const lookOffX = raceState === 'finished' ? 0 : -1.3;
    const lookOffZ = raceState === 'finished' ? 0 : 2.4;
    camera.lookAt(player.x + lookOffX, player.y + 0.9, player.z + lookOffZ);
    return;
  }

  // Decay collision camera shake & gear-shift punch smoothly + subtle high-speed tarmac micro-vibration
  let shakeX = 0;
  let shakeY = 0;
  if (cameraShake > 0.005) {
    shakeX = (Math.random() - 0.5) * cameraShake * 0.9;
    shakeY = (Math.random() - 0.5) * cameraShake * 0.65;
    cameraShake *= Math.exp(-12 * dt);
  } else {
    cameraShake = 0;
  }
  if (camShiftKick > 0.002) {
    camShiftKick *= Math.exp(-11 * dt);
  } else {
    camShiftKick = 0;
  }

  const speedVib = clamp((player.speed - 22) / 55, 0, 1) * 0.009;
  const vibY = Math.sin(performance.now() * 0.055) * speedVib;

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  const rx = -fz;
  const rz = fx;
  const slopeSin = Math.sin(-player.roadSlopePitch || 0); // <0 downhill, >0 uphill

  // 1. Project Motor Racing Interactive 3D Driver Cockpit Camera!
  if (cameraMode === 1 && rig) {
    const accelG = clamp((player.speed - cockpitPrevSpeed) / Math.max(dt, 0.008) / 28, -1, 1);
    cockpitPrevSpeed = player.speed;
    const targetSteer = player.ctrl ? player.ctrl.steer : 0;
    cockpitSteerSmooth += (targetSteer - cockpitSteerSmooth) * (1 - Math.exp(-13 * dt));

    rig.root.position.set(player.x, player.y + 0.04, player.z);
    rig.root.rotation.set(
      (player.roadSlopePitch || 0) + (player.visualPitch || 0) * 0.65,
      player.heading,
      -(player.roadBank || 0) + (player.visualRoll || 0) * 0.55
    );
    rig.wheelPivot.rotation.z = -cockpitSteerSmooth * 2.05;
    const activeSpec = CAR_ROSTER[selectedCarId] || CAR_ROSTER.ae86;
    rig.setCarColor(activeSpec.hoodHex, activeSpec.stripeHex);

    const { rpmNorm } = computeGearRpm(player.speed);
    rig.updateDashLeds(rpmNorm, performance.now());
    rig.root.updateMatrixWorld(true);

    // Driver head G-force inertia + subtle drift apex look-ahead (frames steering wheel, MoTeC & curved hood cleanly!)
    const driverX = -0.14;
    const gLat = clamp(-cockpitSteerSmooth * 0.028 - (player.slipAngleDeg || 0) * 0.001, -0.05, 0.05);
    const gLon = clamp(-accelG * 0.04, -0.05, 0.05);
    const eyeLocal = new THREE.Vector3(driverX + gLat + shakeX * 0.14, 1.135 + vibY + shakeY * 0.12, -0.17 + gLon);
    const lookApex = cockpitSteerSmooth * 2.1 + clamp((player.slipAngleDeg || 0) * 0.07, -2.2, 2.2);
    const lookLocal = new THREE.Vector3(driverX + lookApex, 0.96, 24.0);

    camera.position.copy(rig.root.localToWorld(eyeLocal));
    camera.lookAt(rig.root.localToWorld(lookLocal));

    const cockpitFov = 62 + clamp((player.speed / 65) * 9, 0, 9) + (player.nosActive ? 6 : 0);
    camera.fov += (cockpitFov - camera.fov) * (1 - Math.exp(-7 * dt));
    camera.updateProjectionMatrix();
    return;
  }

  // 2. Hood / Bumper Sim Cam aligned to mountain slope
  if (cameraMode === 2) {
    camera.position.set(player.x + fx * 1.35 + shakeX * 0.35, player.y + 1.82 + vibY + shakeY * 0.35, player.z + fz * 1.35);
    camera.lookAt(player.x + fx * 26, player.y + 1.35 + slopeSin * 20, player.z + fz * 26);
    const hoodFov = 68 + clamp((player.speed / 65) * 8, 0, 8) + (player.nosActive ? 8 : 0);
    camera.fov += (hoodFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
    return;
  }

  // 0: AAA NFS Drift Chase Cam & 3: Wide Drift Cam
  // Spring-damped lateral drift swing showcases rear-3/4 silhouette during slides & looks smoothly into corner exit!
  let dirX = fx;
  let dirZ = fz;
  if (player.speed > 8) {
    const vNormX = player.vx / player.speed;
    const vNormZ = player.vz / player.speed;
    const velWeight = player.isDrifting ? 0.56 : 0.40;
    dirX = fx * (1 - velWeight) + vNormX * velWeight;
    dirZ = fz * (1 - velWeight) + vNormZ * velWeight;
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len;
    dirZ /= len;
  }

  const targetDriftLag = player.isDrifting
    ? clamp((player.signedSlip || 0) * 2.1, -1.35, 1.35)
    : clamp((player.ctrl ? -player.ctrl.steer : 0) * 0.38, -0.45, 0.45);
  camDriftLag += (targetDriftLag - camDriftLag) * (1 - Math.exp(-5.2 * dt));

  const isWide = cameraMode === 3;
  const speedRatio = clamp(player.speed / 65, 0, 1);
  // Subtle camera height drop & slight pullback at 200+ km/h + gear-shift micro-impulse!
  const distBack = (isWide ? 11.4 : 6.85) + (player.nosActive ? 0.72 : 0) + camShiftKick * 0.55;
  const height = (isWide ? 4.35 : 2.62) - speedRatio * 0.22;

  const targetCamX = player.x - dirX * distBack + rx * camDriftLag * 0.85;
  const targetCamY = player.y + height - slopeSin * distBack * 0.55;
  const targetCamZ = player.z - dirZ * distBack + rz * camDriftLag * 0.85;

  const followXZ = 1 - Math.exp(-10.5 * dt);
  const followY = 1 - Math.exp(-8.5 * dt);
  camPos.x += (targetCamX - camPos.x) * followXZ;
  camPos.y += (targetCamY - camPos.y) * followY;
  camPos.z += (targetCamZ - camPos.z) * followXZ;

  // Look slightly ahead into the corner exit during deep drifts
  const apexLookLat = (player.ctrl ? -player.ctrl.steer : 0) * 1.45 - camDriftLag * 0.65;
  const lookTargetX = player.x + dirX * 15.5 + rx * apexLookLat;
  const lookTargetY = player.y + 1.06 + slopeSin * 11;
  const lookTargetZ = player.z + dirZ * 15.5 + rz * apexLookLat;

  const lookAlpha = 1 - Math.exp(-14.0 * dt);
  camLook.x += (lookTargetX - camLook.x) * lookAlpha;
  camLook.y += (lookTargetY - camLook.y) * (1 - Math.exp(-10 * dt));
  camLook.z += (lookTargetZ - camLook.z) * lookAlpha;

  camera.position.set(camPos.x + shakeX, camPos.y + vibY + shakeY, camPos.z);
  camera.lookAt(camLook);

  // Tighter cinematic motorsport FOV + speed expansion + N2O surge + shift kick
  const targetFov =
    (isWide ? 62 : 56) +
    clamp((player.speed / 60) * 11.5, 0, 11.5) +
    (player.nosActive ? 8.5 : 0) +
    camShiftKick * 2.2;
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6.5 * dt));
  camera.updateProjectionMatrix();
}

function drawMinimap() {
  const ctx = MINIMAP_CTX;
  const w = MINIMAP_CANVAS.width;
  const h = MINIMAP_CANVAS.height;
  ctx.clearRect(0, 0, w, h);

  const { minX, maxX, minZ, maxZ } = track.bounds;
  const pad = 16;
  const scale = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxZ - minZ || 1));
  const ox = (w - (maxX - minX) * scale) * 0.5;
  const oz = (h - (maxZ - minZ) * scale) * 0.5;

  const mapX = (x) => ox + (x - minX) * scale;
  const mapY = (z) => h - (oz + (z - minZ) * scale);

  // Subtle GTA V topographic mountain contour peak in center
  const peakX = mapX((minX + maxX) * 0.5);
  const peakY = mapY((minZ + maxZ) * 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(peakX, peakY - 10);
  ctx.lineTo(peakX + 12, peakY + 8);
  ctx.lineTo(peakX - 12, peakY + 8);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Dark road corridor casing (GTA V GPS style)
  ctx.beginPath();
  track.points.forEach((p, idx) => {
    const px = mapX(p.x);
    const py = mapY(p.z);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  if (track.isLoop) ctx.closePath();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Soft, harmonious 3-sector mountain road line
  const sectorColors = {
    1: '#d6b170', // Uphill
    2: '#c9c4d2', // Summit Ridge
    3: '#84adc9', // Downhill
  };
  const n = track.points.length;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let sec = 1; sec <= 3; sec++) {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const inSec = track.getSector(idx) === sec;
      const prevInSec = i > 0 && track.getSector((i - 1) % n) === sec;
      if (inSec || prevInSec) {
        const p = track.points[idx];
        const px = mapX(p.x);
        const py = mapY(p.z);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      if (!inSec && prevInSec) started = false;
    }
    ctx.strokeStyle = sectorColors[sec];
    ctx.stroke();
  }

  // Start/Finish bar
  const pStart = track.points[0];
  ctx.fillStyle = '#e6ebf0';
  ctx.fillRect(mapX(pStart.x) - 4.5, mapY(pStart.z) - 2, 9, 4);

  // Civilian street traffic blips (subtle neutral dots so oncoming traffic is readable around bends)
  for (const tCar of trafficCars) {
    ctx.beginPath();
    ctx.arc(mapX(tCar.x), mapY(tCar.z), 2.1, 0, Math.PI * 2);
    ctx.fillStyle = tCar.direction < 0 ? 'rgba(218, 178, 134, 0.72)' : 'rgba(176, 186, 198, 0.65)';
    ctx.fill();
  }

  // Rival blips (SCPD Police Interceptor flashes red/blue on GPS minimap!)
  const policeBlink = Math.floor(performance.now() / 220) % 2 === 0;
  for (const car of racers) {
    if (car.isPlayer) continue;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.z), car.isPolice ? 3.9 : 3.3, 0, Math.PI * 2);
    ctx.fillStyle = car.isPolice ? (policeBlink ? '#eb4c58' : '#4a98f5') : car.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 22, 30, 0.65)';
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Clean soft off-white player navigation arrow
  if (player) {
    const px = mapX(player.x);
    const py = mapY(player.z);
    const screenAngle = Math.atan2(Math.sin(player.heading), Math.cos(player.heading));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(screenAngle);
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 4.8);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.6, 4.8);
    ctx.closePath();
    ctx.fillStyle = '#e6ebf0';
    ctx.fill();
    ctx.strokeStyle = '#1b2029';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
}

// Soft, eye-friendly frosted motorsport tachometer + subtle N2O reserve arc
function drawTachometer(rpmNorm, nosPct, nosActive) {
  if (!TACH_CTX || !TACH_CANVAS) return;
  const ctx = TACH_CTX;
  const w = TACH_CANVAS.width;
  const h = TACH_CANVAS.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.clearRect(0, 0, w, h);

  // Soft borderless frosted backing circle (no hard outer edge!)
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24, 29, 37, 0.64)';
  ctx.fill();

  const startAng = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  const endAng = startAng + sweep;
  const rpmAng = startAng + sweep * clamp(rpmNorm, 0.03, 1.0);

  // Base dial track
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng, endAng);
  ctx.strokeStyle = 'rgba(226, 234, 242, 0.12)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Soft redline zone (last 20%)
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng + sweep * 0.80, endAng);
  ctx.strokeStyle = 'rgba(201, 109, 116, 0.42)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Smooth active RPM sweep (soft off-white transitioning to muted rose-red near redline)
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng, rpmAng);
  ctx.strokeStyle = rpmNorm > 0.82 ? '#cf6870' : '#dce3ec';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Minimal soft tick marks
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const a = startAng + sweep * t;
    const isRed = t >= 0.80;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
    ctx.lineTo(cx + Math.cos(a) * 64.5, cy + Math.sin(a) * 64.5);
    ctx.strokeStyle = isRed ? 'rgba(207, 104, 112, 0.78)' : 'rgba(226, 234, 242, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Soft bottom Nitrous reserve arc
  const nosStart = Math.PI * 0.68;
  const nosEnd = Math.PI * 0.32;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, nosEnd, nosStart);
  ctx.strokeStyle = 'rgba(226, 234, 242, 0.10)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.stroke();

  if (nosPct > 0.01) {
    ctx.beginPath();
    ctx.arc(cx, cy, 80, nosStart - (nosStart - nosEnd) * clamp(nosPct, 0, 1), nosStart);
    ctx.strokeStyle = nosActive ? '#dce8f4' : '#84adc9';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

// Keep viewport clean and photorealistic — no arcade radial speed lines
function drawSpeedLines() {
  if (!SPEED_CTX || !SPEED_CANVAS) return;
  SPEED_CTX.clearRect(0, 0, SPEED_CANVAS.width, SPEED_CANVAS.height);
}

function updateHUD() {
  if (!player) return;

  // Sort standings by total progress
  const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
  const pos = sorted.findIndex((c) => c.isPlayer) + 1;

  HUD_POS.innerHTML = `${pos}<small>/${racers.length}</small>`;
  if (track.isLoop) {
    HUD_LAP.innerHTML = `${Math.min(player.lap, track.totalLaps)}<small>/${track.totalLaps}</small>`;
  } else {
    HUD_LAP.innerHTML = `${(player.distToFinish / 1000).toFixed(2)}<small>KM</small>`;
  }

  // Clean Mountain Slope Grade & Gravity readout
  if (HUD_GRADE && HUD_GRADE_PILL && HUD_GRADE_LBL) {
    const gPct = player.roadGrade || 0;
    const isDown = gPct <= 0.1;
    HUD_GRADE_PILL.classList.toggle('downhill', isDown);
    HUD_GRADE_PILL.classList.toggle('uphill', !isDown);
    HUD_GRADE_LBL.textContent = isDown ? 'DOWNHILL' : 'UPHILL';
    const pSign = gPct > 0.05 ? '+' : '';
    HUD_GRADE.innerHTML = `${pSign}${gPct.toFixed(1)}<small>%</small>`;
  }

  // Understated Unified Mountain Pass Sector Label
  if (SECTOR_ALERT && SECTOR_ALERT_TAG && SECTOR_ALERT_TEXT) {
    const sec = track.getSector(player.trackIndex);
    SECTOR_ALERT.classList.remove('hidden');
    if (sec === 1) {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 1';
      SECTOR_ALERT_TEXT.textContent = 'Akina Uphill Climb';
    } else if (sec === 2) {
      SECTOR_ALERT.classList.add('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 2';
      SECTOR_ALERT_TEXT.textContent = 'Summit Mist Ridge • 118m';
    } else {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 3';
      SECTOR_ALERT_TEXT.textContent = 'Hakone Hairpin Downhill';
    }
  }

  HUD_TIME.textContent = formatTime(raceTime);
  HUD_TOTAL_DRIFT.textContent = Math.floor(player.totalDriftScore).toLocaleString();

  // Speedometer, RPM & clean motorsport tachometer
  const { kmh, gear, rpmNorm } = computeGearRpm(player.speed);
  if (raceState === 'racing' && kmh > playerMaxKmh) {
    playerMaxKmh = kmh;
  }
  HUD_SPEED.textContent = kmh;
  HUD_GEAR.textContent = gear;
  if (HUD_RPM) HUD_RPM.style.width = `${rpmNorm * 100}%`;

  if (BAR_THROTTLE) BAR_THROTTLE.style.width = `${player.ctrl.throttle * 100}%`;
  if (BAR_BRAKE) BAR_BRAKE.style.width = `${player.ctrl.brake * 100}%`;
  if (BAR_DRIFT) BAR_DRIFT.style.width = player.ctrl.drift || player.isDrifting ? '100%' : '0%';
  if (BAR_NOS) BAR_NOS.style.width = `${clamp(player.nos, 0, 100)}%`;
  if (NOS_VIGNETTE) NOS_VIGNETTE.classList.toggle('active', Boolean(player.nosActive));

  if (ACTION_PILL && ACTION_PILL_TEXT && ACTION_PILL_BONUS) {
    if (actionPillTimer > 0 && actionPillLabel) {
      ACTION_PILL.classList.remove('hidden');
      ACTION_PILL_TEXT.textContent = actionPillLabel;
      ACTION_PILL_BONUS.textContent = actionPillSub;
    } else {
      ACTION_PILL.classList.add('hidden');
    }
  }

  // 12-LED Progressive Shift Light Bar (soft sage -> honey -> rose)
  if (SHIFT_LED_ELS.length === 12) {
    const lit = Math.floor(clamp((rpmNorm - 0.36) / 0.60, 0, 1) * 12);
    const flash = rpmNorm > 0.92 && Math.floor(performance.now() / 65) % 2 === 0;
    for (let i = 0; i < 12; i++) {
      const el = SHIFT_LED_ELS[i];
      if (flash) {
        el.className = 'on-red';
      } else if (i < lit) {
        el.className = i < 4 ? 'on-green' : i < 8 ? 'on-amber' : 'on-red';
      } else {
        el.className = '';
      }
    }
  }

  // Live 4-Corner Tire Load & Drift Thermal Telemetry (FL/FR/RL/RR — soft pastel tones)
  if (TIRE_ELS.fl && TIRE_ELS.fr && TIRE_ELS.rl && TIRE_ELS.rr) {
    const steer = player.ctrl ? player.ctrl.steer : 0; // +Left, -Right
    const brakeHeat = player.ctrl && player.ctrl.brake ? 0.52 : 0;
    const driftHeat = player.isDrifting ? clamp((player.slipAngleDeg || 0) / 36, 0.25, 1.0) : 0;
    const cornerLoad = clamp(Math.abs(steer) * (player.speed / 45), 0, 0.65);
    const flHeat = clamp(0.14 + brakeHeat + (steer < 0 ? cornerLoad : 0.08), 0, 1);
    const frHeat = clamp(0.14 + brakeHeat + (steer > 0 ? cornerLoad : 0.08), 0, 1);
    const rlHeat = clamp(0.16 + driftHeat * 0.85 + (steer < 0 ? cornerLoad * 0.7 : 0.06), 0, 1);
    const rrHeat = clamp(0.16 + driftHeat * 0.85 + (steer > 0 ? cornerLoad * 0.7 : 0.06), 0, 1);
    const applyTireStyle = (el, heat) => {
      if (heat > 0.66) {
        el.style.backgroundColor = 'rgba(201, 109, 116, 0.42)';
      } else if (heat > 0.36) {
        el.style.backgroundColor = 'rgba(216, 178, 114, 0.36)';
      } else {
        el.style.backgroundColor = 'rgba(114, 179, 146, 0.24)';
      }
    };
    applyTireStyle(TIRE_ELS.fl, flHeat);
    applyTireStyle(TIRE_ELS.fr, frHeat);
    applyTireStyle(TIRE_ELS.rl, rlHeat);
    applyTireStyle(TIRE_ELS.rr, rrHeat);
  }

  drawTachometer(rpmNorm, player.nos / 100, player.nosActive);

  if (player.isDrifting || player.driftCombo > 25) {
    const mult = player.driftCombo > 2600 ? 4 : player.driftCombo > 1400 ? 3 : player.driftCombo > 600 ? 2 : 1;
    DRIFT_BANNER.classList.remove('hidden');
    if (DRIFT_MULT) DRIFT_MULT.textContent = `×${mult}`;
    DRIFT_COMBO.textContent = `+${Math.floor(player.driftCombo).toLocaleString()}`;
    DRIFT_ANGLE.textContent = `${Math.round(player.slipAngleDeg)}°`;
  } else {
    DRIFT_BANNER.classList.add('hidden');
  }

  STANDINGS_EL.innerHTML = sorted
    .map((c, i) => {
      const pct = c.finished ? 'FIN' : `${Math.min(99, Math.round((c.trackIndex / Math.max(1, track.n - 1)) * 100))}%`;
      const rightStat = track.isLoop ? `L${Math.min(c.lap, track.totalLaps)}` : pct;
      const dotColor = c.isPlayer ? '#e6ebf0' : c.color;
      return `<div class="standing-row ${c.isPlayer ? 'is-player' : ''}">
          <span><span class="standing-dot" style="background:${dotColor}"></span>${i + 1}. ${escapeHtml(c.name)}</span>
          <span class="mono">${rightStat}</span>
        </div>`;
    })
    .join('');

  drawMinimap();

  // Handle Race Finish -> Play 3.0s Finish-Line Crossing Cinematic BEFORE showing Results Dashboard!
  if (player.finished && raceState === 'racing') {
    raceState = 'finishing';
    finishCinematicTimer = 3.0;
    const spec = CAR_ROSTER[selectedCarId] || CAR_ROSTER.f458_red;
    const finalScore = Math.floor(player.totalDriftScore);
    const rawName = DRIVER_INPUT.value.trim() || spec.driver;
    const driverName = rawName.includes('[') ? rawName : `${rawName} [${spec.id.toUpperCase()}]`;

    finishData = {
      pos,
      finishTime: player.finishTime,
      finalScore,
      topSpeed: Math.max(playerMaxKmh, kmh),
      nearMisses: playerNearMisses,
      carLabel: spec.label,
      driver: rawName,
      standings: sorted.map((c) => ({
        name: c.name,
        color: c.color,
        isPlayer: c.isPlayer,
        finished: c.finished,
        finishTime: c.finishTime,
      })),
    };

    if (HUD) HUD.classList.add('hidden');
    if (DRIFT_BANNER) DRIFT_BANNER.classList.add('hidden');
    if (ACTION_PILL) ACTION_PILL.classList.add('hidden');
    if (NOS_VIGNETTE) NOS_VIGNETTE.classList.remove('active');
    if (FINISH_BANNER_POS) FINISH_BANNER_POS.textContent = `${ordinal(pos).toUpperCase()} PLACE`;
    if (FINISH_BANNER_SUB) FINISH_BANNER_SUB.textContent = `${spec.label} • ${formatTime(player.finishTime)}`;
    if (FINISH_BANNER) FINISH_BANNER.classList.remove('hidden');

    submitScore(driverName, finalScore, player.finishTime, pos);
  }
}

function showActionPill(label, bonus, duration = 1.5, priority = false) {
  if (!priority && actionPillTimer > 0.35 && actionPillLabel === 'NEAR MISS') return;
  actionPillLabel = label;
  actionPillSub = bonus;
  actionPillTimer = Math.max(actionPillTimer, duration);
}

// Core NFS gameplay loop — Near-Miss (+N2O + Stereo Doppler whoosh), Oncoming Lane, Slipstream & SCPD Siren!
function updateHotPursuitMechanics(dt) {
  if (!player || !track) return;
  if (actionPillTimer > 0) {
    actionPillTimer = Math.max(0, actionPillTimer - dt);
  }
  if (apexClipCooldown > 0) {
    apexClipCooldown = Math.max(0, apexClipCooldown - dt);
  }

  // 1. High-Speed Traffic Near-Miss (+14% N2O + Stereo-Panned Doppler pass-by air whoosh!)
  if (player.speed > 26) {
    const pRx = -Math.cos(player.heading);
    const pRz = Math.sin(player.heading);
    for (const tCar of trafficCars) {
      if (tCar.nearMissCooldown > 0 || tCar.bumpTimer > 0.8) continue;
      const dx = tCar.x - player.x;
      const dz = tCar.z - player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.3 && dist < 5.0) {
        tCar.nearMissCooldown = 2.6;
        playerNearMisses += 1;
        player.nos = Math.min(100, player.nos + 14);
        player.totalDriftScore += 250;
        const relSpd = Math.hypot(player.vx - tCar.vx, player.vz - tCar.vz);
        // Compute stereo ear pan (-1 left, +1 right) relative to player's facing direction
        const sideDot = (dx * pRx + dz * pRz) / Math.max(dist, 0.5);
        if (audio.playTrafficWhoosh) {
          audio.playTrafficWhoosh(relSpd, soundEnabled, clamp(sideDot * 0.9, -0.85, 0.85));
        }
        showActionPill('NEAR MISS', '+14% N2O', 1.65, true);
      }
    }
  }

  // 2. Oncoming Lane Risk Bonus (+9% N2O/sec when charging down the left lane at speed)
  const closest = track.findClosest(player.x, player.z, player.trackIndex);
  if (closest.lateral < -0.9 && player.speed > 30) {
    player.nos = Math.min(100, player.nos + 9.0 * dt);
    showActionPill('ONCOMING', '+N2O', 0.32, false);
  }

  // 3. Slipstream Aerodynamic Draft behind rivals (+8% N2O/sec + gentle forward tow)
  if (player.speed > 28) {
    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    const rx = -fz;
    const rz = fx;
    for (const rival of racers) {
      if (rival.isPlayer) continue;
      const dx = rival.x - player.x;
      const dz = rival.z - player.z;
      const along = dx * fx + dz * fz;
      const dLat = Math.abs(dx * rx + dz * rz);
      if (along > 5.0 && along < 26.0 && dLat < 2.2) {
        player.nos = Math.min(100, player.nos + 8.0 * dt);
        player.vx += fx * 2.6 * dt;
        player.vz += fz * 2.6 * dt;
        showActionPill('SLIPSTREAM', '+N2O', 0.32, false);
        break;
      }
    }
  }

  // 4. Subtle distance-attenuated SCPD Police Interceptor siren when pursuing nearby
  let sirenProx = 0;
  for (const car of racers) {
    if (car.isPlayer || !car.isPolice) continue;
    const d = Math.hypot(car.x - player.x, car.z - player.z);
    sirenProx = Math.max(sirenProx, clamp(1 - d / 78, 0, 1));
  }
  if (audio.updateSiren) {
    audio.updateSiren(sirenProx, soundEnabled);
  }
}

function animate(timestamp) {
  requestAnimationFrame(animate);
  const rawDt = (timestamp - lastTimestamp) / 1000 || 0.016;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const wallDt = Math.min(0.6, Math.max(0.001, rawDt));
  lastTimestamp = timestamp;
  const pTrackIdx = player ? player.trackIndex : -1;
  const isDamp = roadSurface === 'damp';

  if (raceState === 'intro') {
    // 2.4-second Rolling Start Cinematic: entire supercar grid rolls smoothly onto the mountain pass!
    introTimer -= wallDt;
    const cruiseInput = { throttle: 0.42, brake: 0, steer: 0, drift: false, nos: false };
    for (const tCar of trafficCars) {
      tCar.update(dt, trafficCars, pTrackIdx);
    }
    for (const car of racers) {
      // Gently steer player straight down the launch corridor while rivals cruise alongside
      if (car.isPlayer) {
        const cl = track.findClosest(car.x, car.z, car.trackIndex);
        const targetH = Math.atan2(cl.point.tx, cl.point.tz);
        const hErr = wrapAngle(targetH - car.heading);
        cruiseInput.steer = clamp(hErr * 2.4, -0.45, 0.45);
        cruiseInput.throttle = car.speed < 21 ? 0.55 : 0.25;
      }
      car.update(dt, cruiseInput, effects, 0, player.totalProgress, racers, trafficCars);
    }
    resolveCarCollisions();
    effects.update(dt);

    if (INTRO_NUM) {
      if (introTimer > 1.65) {
        INTRO_NUM.textContent = '3';
        INTRO_NUM.classList.remove('go');
      } else if (introTimer > 0.95) {
        INTRO_NUM.textContent = '2';
        INTRO_NUM.classList.remove('go');
      } else if (introTimer > 0.28) {
        INTRO_NUM.textContent = '1';
        INTRO_NUM.classList.remove('go');
      } else {
        INTRO_NUM.textContent = 'GO!';
        INTRO_NUM.classList.add('go');
      }
    }

    const { gear, rpmNorm } = computeGearRpm(player.speed);
    const speedNorm = clamp(player.speed / 60, 0, 1.0);
    audio.update(clamp(rpmNorm + 0.14, 0, 0.95), gear, speedNorm, true, 0, false, true, soundEnabled, 0.12, false, isDamp);

    if (introTimer <= 0) {
      raceState = 'racing';
      if (INTRO_COUNTDOWN) INTRO_COUNTDOWN.classList.add('hidden');
      if (HUD) HUD.classList.remove('hidden');
      player.backfireTimer = 0.16;
      camShiftKick = 0.35;
    }
  } else if (raceState === 'racing') {
    raceTime += dt;
    const playerInput = {
      throttle: keys.throttle ? 1 : 0,
      brake: keys.brake ? 1 : 0,
      steer: (keys.left ? 1 : 0) - (keys.right ? 1 : 0),
      drift: keys.drift,
      nos: keys.nos,
    };

    for (const tCar of trafficCars) {
      tCar.update(dt, trafficCars, pTrackIdx);
    }
    for (const car of racers) {
      car.update(dt, playerInput, effects, raceTime, player.totalProgress, racers, trafficCars);
    }
    resolveCarCollisions();
    updateHotPursuitMechanics(dt);
    effects.update(dt);
    updateHUD();

    // Gentle mountain summit mist when crossing the 118m ridge (Sector 2)
    if (envCtrl && envCtrl.updateDeathAreaFog && player && track) {
      const inSummitMist = track.getSector(player.trackIndex) === 2;
      envCtrl.updateDeathAreaFog(inSummitMist ? 0.75 : 0.0, dt);
    }

    const { gear, rpmNorm } = computeGearRpm(player.speed);
    // Sync gear shifts to physical rear squat, camera kick, and crisp exhaust backfire flame pop!
    if (gear !== prevPlayerGear && player.speed > 12) {
      player.backfireTimer = 0.13;
      if (gear > prevPlayerGear) {
        camShiftKick = 0.28;
        player.pitchVel -= 0.16;
      }
      prevPlayerGear = gear;
    }

    const speedNorm = clamp(player.speed / 60, 0, 1.25);
    const driftIntensity = player.isDrifting ? clamp(player.slipAngleDeg / 40, 0.25, 1) : 0;
    const boostActive = player.nosActive || player.driftBoostTimer > 0;
    const envReverb = envCtrl && envCtrl.getEnvReverb ? envCtrl.getEnvReverb(player.trackIndex) : 0.08;
    audio.update(
      rpmNorm,
      gear,
      speedNorm,
      playerInput.throttle > 0 || player.nosActive,
      driftIntensity,
      boostActive,
      true,
      soundEnabled,
      envReverb,
      cameraMode === 1,
      isDamp
    );
  } else if (raceState === 'finishing') {
    // Cinematic finish-line crossing: keep player on smooth autopilot blasting past the line & rivals streaking behind!
    finishCinematicTimer -= wallDt;
    const dummyInput = { throttle: 0, brake: 0, steer: 0, drift: false, nos: false };
    for (const tCar of trafficCars) {
      tCar.update(dt, trafficCars, pTrackIdx);
    }
    for (const car of racers) {
      car.update(dt, dummyInput, effects, raceTime, player.totalProgress, racers, trafficCars);
    }
    resolveCarCollisions();
    effects.update(dt);

    // Smooth engine coast-down rumble during finish-line celebration sweep
    const { gear, rpmNorm } = computeGearRpm(player.speed);
    const speedNorm = clamp(player.speed / 60, 0, 1.15);
    if (audio.updateSiren) audio.updateSiren(0, false);
    audio.update(rpmNorm * 0.78, gear, speedNorm, false, 0, false, true, soundEnabled, 0.14, false, isDamp);

    if (finishCinematicTimer <= 0) {
      showFinishDashboard();
    }
  } else {
    // Keep civilian street traffic cruising & SCPD lightbar softly pulsing behind Main Menu / Results Dashboard!
    for (const tCar of trafficCars) {
      tCar.update(dt, trafficCars, pTrackIdx);
    }
    const nowSec = performance.now() * 0.001;
    for (const car of racers) {
      if (car.visual && car.visual.updateLightbar) {
        car.visual.updateLightbar(nowSec);
      }
    }
    if (envCtrl && envCtrl.updateDeathAreaFog) {
      envCtrl.updateDeathAreaFog(0.0, dt);
    }
    if (audio.updateSiren) {
      audio.updateSiren(0, false);
    }
    audio.update(0, 1, 0, false, 0, false, false, soundEnabled, 0.08, false, false);
  }

  // Keep real-time soft sun/moon shadow frustum centered around the player car + dynamic paint light-glide & rain!
  if (envCtrl && envCtrl.updateShadowTarget && player) {
    envCtrl.updateShadowTarget(player.x, player.y, player.z);
  }

  updateCamera(dt);

  if (envCtrl && envCtrl.updateDynamicEffects) {
    envCtrl.updateDynamicEffects(player, dt);
  }

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

async function init() {
  setupInput();
  fetchLeaderboard();

  const resizeSpeedCanvas = () => {
    if (!SPEED_CANVAS) return;
    SPEED_CANVAS.width = window.innerWidth;
    SPEED_CANVAS.height = window.innerHeight;
  };
  resizeSpeedCanvas();

  // Fetch Mountain Circuit track spline & rival configs (live Rust/Python API with static GitHub Pages fallback)
  let trackData = null;
  const trackUrls = IS_STATIC_HOST ? ['./static/track.json'] : ['./api/track', './static/track.json'];
  for (const url of trackUrls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        trackData = await res.json();
        break;
      }
    } catch {
      // Fall through to static track bundle
    }
  }
  if (!trackData) {
    throw new Error('Unable to load track data');
  }
  track = new TougeTrack(trackData);

  // Setup Three.js Renderer (ACES Filmic tone mapping + soft real-time shadows + Selective HDR Bloom EffectComposer!)
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 2800);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  CONTAINER.appendChild(renderer.domElement);

  // Build Mobile-Optimized Selective HDR Bloom Pipeline (half-res bloom = 4x faster & silky smooth optical halo!)
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGpu = /swiftshader|llvmpipe|software/i.test(gpuStr);
    const isMobileScreen = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const composerDpr = Math.min(window.devicePixelRatio, isMobileScreen ? 1.5 : 1.75);

    const rt = new THREE.WebGLRenderTarget(
      Math.floor(window.innerWidth * composerDpr),
      Math.floor(window.innerHeight * composerDpr),
      {
        type: THREE.HalfFloatType,
        samples: renderer.capabilities.isWebGL2 && !isSoftwareGpu && !isMobileScreen ? 2 : 0,
      }
    );
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(composerDpr);
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloomW = Math.min(480, Math.max(200, Math.floor(window.innerWidth * 0.45)));
    const bloomH = Math.min(270, Math.max(120, Math.floor(window.innerHeight * 0.45)));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomW, bloomH),
      0.12, // gentle strength (auto-tuned per Day / Sunset / Night!)
      0.38, // smooth optical halo radius
      1.38  // strict HDR threshold: only headlights, lamps, cat's-eyes, rotors & flames bloom!
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  } catch (err) {
    console.warn('EffectComposer init failed, falling back to direct renderer:', err);
    composer = null;
    bloomPass = null;
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) {
      composer.setSize(window.innerWidth, window.innerHeight);
      if (bloomPass) {
        const bw = Math.min(480, Math.max(200, Math.floor(window.innerWidth * 0.45)));
        const bh = Math.min(270, Math.max(120, Math.floor(window.innerHeight * 0.45)));
        bloomPass.setSize(bw, bh);
      }
    }
    resizeSpeedCanvas();
  });

  // Preload Draco-compressed high-poly GLB supercar models before spawning the showcase grid!
  await preloadCarAssets();

  envCtrl = buildEnvironment(scene, track, renderer);
  effects = new DriftEffects(scene);

  // Start in soft Daytime Akina Pursuit showcase with real GLB 458 Italia GT, Concept GT rivals & live traffic
  spawnTraffic();
  selectCar('f458_red');
  setSkyTheme('day');
  setRoadSurface('dry');

  lastTimestamp = performance.now();
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize game:', err);
  OVERLAY_SUBTITLE.textContent = `Error loading track from server: ${err.message}`;
});
