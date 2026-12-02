import * as THREE from './vendor/three.module.min.js';
import { createInitialDCar } from './cars.js';
import { TougeAudio } from './audio.js';

// ============================================================================
// Initial D Touge Drift — Three.js 3D Racing & Drift Game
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
const BTN_MODE_INITIALD = document.getElementById('btn-mode-initiald');
const BTN_MODE_MFG = document.getElementById('btn-mode-mfg');
const BTN_THEME_DAY = document.getElementById('btn-theme-day');
const BTN_THEME_SUNSET = document.getElementById('btn-theme-sunset');
const BTN_THEME_NIGHT = document.getElementById('btn-theme-night');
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
let gameMode = 'initiald'; // 'initiald' (Mt. Akina AE86) or 'mfg' (MF Ghost #86 GT86)
let skyTheme = 'night';    // 'day', 'sunset', or 'night'
let envCtrl = null;        // Dynamic theme, reverb & volcanic fog controller returned by buildEnvironment
let cockpitRig = null;     // Interactive 3D motorsport driver cockpit (wheel, MoTeC shift LEDs, hood)
let cockpitSteerSmooth = 0;
let cockpitPrevSpeed = 0;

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

    // Precompute bounds, segment lengths, and exact slope grades (dy / ds)
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    this.segLengths = new Float32Array(n);
    this.grades = new Float32Array(n);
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

    this.totalLength = totalLen || this.points[n - 1].dist || 1;
    this.bounds = { minX, maxX, minZ, maxZ, minY, maxY };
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

    // Bidirectional C0-continuous elevation interpolation (zero staircase bumps!)
    let y = p.y;
    if (along >= 0 && nextSeg > 1e-4) {
      const frac = clamp(along / nextSeg, 0, 1);
      y = p.y + (nextP.y - p.y) * frac;
    } else if (along < 0 && prevSeg > 1e-4) {
      const frac = clamp(-along / prevSeg, 0, 1);
      y = p.y + (prevP.y - p.y) * frac;
    }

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

  // Realistic weathered charcoal mountain tarmac
  ctx.fillStyle = '#31353b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dual-lane rubber tire wear tracks (slightly darker where tires polish the road)
  const trackGrad = ctx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0.0, 'rgba(30,33,38,0.45)');
  trackGrad.addColorStop(0.18, 'rgba(18,20,24,0.38)');
  trackGrad.addColorStop(0.32, 'rgba(54,58,64,0.12)');
  trackGrad.addColorStop(0.5, 'rgba(34,37,43,0.22)');
  trackGrad.addColorStop(0.68, 'rgba(54,58,64,0.12)');
  trackGrad.addColorStop(0.82, 'rgba(18,20,24,0.38)');
  trackGrad.addColorStop(1.0, 'rgba(30,33,38,0.45)');
  ctx.fillStyle = trackGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Rich mineral aggregate & tarmac grain
  for (let i = 0; i < 16000; i++) {
    const shade = 34 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 2})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.8, 1.8);
  }

  // Subtle weathered tar crack repair lines (signature GTA V / real mountain road detail!)
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.45)';
  ctx.lineWidth = 1.6;
  for (let s = 0; s < 5; s++) {
    let sx = 60 + s * 95;
    let sy = (s * 113) % 512;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    for (let k = 0; k < 6; k++) {
      sx += (Math.random() - 0.5) * 26;
      sy += 14 + Math.random() * 20;
      ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  }

  // Concrete mountain drainage gutters along far outer shoulders
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(0, 0, 20, 512);
  ctx.fillRect(492, 0, 20, 512);
  ctx.fillStyle = '#24272c';
  ctx.fillRect(20, 0, 4, 512);
  ctx.fillRect(488, 0, 4, 512);

  // Slightly weathered realistic white road shoulder lines
  ctx.fillStyle = 'rgba(226, 230, 234, 0.88)';
  ctx.fillRect(30, 0, 8, 512);
  ctx.fillRect(474, 0, 8, 512);

  // Authentic Japanese mountain road amber-yellow dashed center line
  ctx.fillStyle = 'rgba(218, 166, 48, 0.90)';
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
  // Realistic dry-to-lightly-polished asphalt roughness (0.76..0.94 — zero mirror blobs!)
  ctx.fillStyle = 'rgb(226,226,226)';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle smoother tire-polished grooves along each lane
  const laneGrad = ctx.createLinearGradient(0, 0, 256, 0);
  laneGrad.addColorStop(0.0, 'rgba(236,236,236,1)');
  laneGrad.addColorStop(0.22, 'rgba(196,196,196,1)');
  laneGrad.addColorStop(0.5, 'rgba(228,228,228,1)');
  laneGrad.addColorStop(0.78, 'rgba(196,196,196,1)');
  laneGrad.addColorStop(1.0, 'rgba(236,236,236,1)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine stone roughness micro-variation
  for (let i = 0; i < 4500; i++) {
    const v = 188 + Math.floor(Math.random() * 58);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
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

function createBannerTexture(label = 'MT. AKINA  •  MOUNTAIN PASS', isMfg = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 176;
  const ctx = c.getContext('2d');

  // Authentic real-world Japanese expressway sign (deep highway green) or clean matte motorsport slate (MFG)
  ctx.fillStyle = isMfg ? '#1a1d22' : '#184b36';
  ctx.fillRect(0, 0, 1024, 176);

  // Clean reflective highway sign border
  ctx.strokeStyle = 'rgba(242, 246, 248, 0.92)';
  ctx.lineWidth = 7;
  ctx.strokeRect(12, 12, 1000, 152);

  if (isMfg) {
    ctx.fillStyle = '#c92634';
    ctx.fillRect(16, 16, 18, 144);
    ctx.fillRect(990, 16, 18, 144);
  }

  ctx.fillStyle = '#f5f7f8';
  ctx.font = '700 54px system-ui, -apple-system, sans-serif';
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

  // Authentic real-world Japanese yellow & black reflective mountain curve sign
  ctx.fillStyle = '#e0ae24';
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = '#181a1d';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  ctx.strokeStyle = '#181a1d';
  ctx.lineWidth = 22;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(32, 20);
  ctx.lineTo(88, 64);
  ctx.lineTo(32, 108);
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
    // Natural photographic Rayleigh alpine sky (GTA V / Gran Turismo clear afternoon)
    grad.addColorStop(0.0, '#2a62a8');
    grad.addColorStop(0.28, '#4f88c9');
    grad.addColorStop(0.55, '#8ab7e0');
    grad.addColorStop(0.75, '#c6deee');
    grad.addColorStop(0.84, '#dfe9ef');
    grad.addColorStop(1.0, '#96a8b2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Layered soft cumulus & cirrus clouds seamlessly wrapped 360 degrees
    for (let i = 0; i < 38; i++) {
      const cx = (i * 89 + 40) % 1024;
      const cy = 195 + ((i * 47) % 145);
      const rx = 56 + ((i * 29) % 105);
      const ry = 14 + ((i * 13) % 24);
      drawWrappedCloud(cx, cy, rx, ry, 'rgba(255, 255, 253, 0.68)', 'rgba(240, 245, 250, 0.30)');
    }
  } else if (theme === 'sunset') {
    // Realistic golden-hour mountain sunset (GTA V Los Santos / Hakone dusk — natural warm amber, no neon purple!)
    grad.addColorStop(0.0, '#1e2c48');
    grad.addColorStop(0.28, '#3c4b68');
    grad.addColorStop(0.52, '#7d636e');
    grad.addColorStop(0.70, '#cf805a');
    grad.addColorStop(0.81, '#efb174');
    grad.addColorStop(0.88, '#f6d5a6');
    grad.addColorStop(1.0, '#4a3d3c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Sunlit warm golden cloud bands seamlessly wrapped 360 degrees
    for (let i = 0; i < 30; i++) {
      const cx = (i * 97 + 25) % 1024;
      const cy = 240 + ((i * 37) % 135);
      const rx = 68 + ((i * 31) % 120);
      const ry = 13 + ((i * 11) % 22);
      const colA = i % 2 === 0 ? 'rgba(255, 206, 146, 0.42)' : 'rgba(220, 134, 98, 0.32)';
      const colB = i % 2 === 0 ? 'rgba(240, 170, 115, 0.16)' : 'rgba(180, 102, 82, 0.12)';
      drawWrappedCloud(cx, cy, rx, ry, colA, colB);
    }
  } else {
    // Realistic clear alpine night sky (subtle moonlit slate horizon — zero arcade neon!)
    grad.addColorStop(0.0, '#050810');
    grad.addColorStop(0.36, '#0a111f');
    grad.addColorStop(0.64, '#131d2f');
    grad.addColorStop(0.80, '#1e293b');
    grad.addColorStop(0.88, '#242d3a');
    grad.addColorStop(1.0, '#0a0d12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Very subtle high-altitude moonlit mist clouds seamlessly wrapped 360 degrees
    for (let i = 0; i < 20; i++) {
      const cx = (i * 113) % 1024;
      const cy = 260 + ((i * 41) % 105);
      const rx = 70 + ((i * 37) % 115);
      drawWrappedCloud(cx, cy, rx, 20, 'rgba(130, 152, 182, 0.08)', 'rgba(95, 118, 148, 0.03)');
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Natural photographic outdoor HDRI reflection map (sky + horizon + treeline + asphalt bounce — no artificial neon bars!)
function createThemeEnvMap(renderer, theme = 'night') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (theme === 'day') {
    grad.addColorStop(0.0, '#3a78c4');
    grad.addColorStop(0.40, '#a6cde8');
    grad.addColorStop(0.50, '#eef4f8');
    grad.addColorStop(0.56, '#4c624d');
    grad.addColorStop(0.72, '#34393e');
    grad.addColorStop(1.0, '#1e2226');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255, 252, 240, 0.92)';
    ctx.beginPath();
    ctx.arc(380, 62, 22, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === 'sunset') {
    grad.addColorStop(0.0, '#2a3958');
    grad.addColorStop(0.40, '#b5745c');
    grad.addColorStop(0.50, '#f4c68c');
    grad.addColorStop(0.57, '#4a3d3a');
    grad.addColorStop(0.74, '#252326');
    grad.addColorStop(1.0, '#141416');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255, 220, 165, 0.90)';
    ctx.beginPath();
    ctx.arc(360, 108, 24, 0, Math.PI * 2);
    ctx.fill();
  } else {
    grad.addColorStop(0.0, '#0a101d');
    grad.addColorStop(0.42, '#1d2a40');
    grad.addColorStop(0.51, '#4c5e78');
    grad.addColorStop(0.58, '#1e242c');
    grad.addColorStop(0.74, '#13161b');
    grad.addColorStop(1.0, '#090b0e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Soft warm overhead streetlamp highlights for realistic night paint reflections
    ctx.fillStyle = 'rgba(255, 228, 178, 0.75)';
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

  scene.background = new THREE.Color(0x090d16);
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
    const cFoothill = new THREE.Color(0x4d6f41);
    const cForest = new THREE.Color(0x2f5133);
    const cCliff = new THREE.Color(0x6e757c);
    const cSunRock = new THREE.Color(0x9a978e);
    const cSnow = new THREE.Color(0xf6faff);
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

  const mountainMat = new THREE.MeshLambertMaterial({
    map: terrainTex,
    vertexColors: true,
    color: 0xffffff,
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

  let vAccum = 0;
  for (let i = 0; i <= segCount; i++) {
    const p = pts[i % n];
    const r = track.getRight(p);
    if (i > 0) {
      const prev = pts[(i - 1) % n];
      vAccum += Math.hypot(p.x - prev.x, p.z - prev.z) / 18;
    }

    const lx = p.x - r.x * halfW;
    const lz = p.z - r.z * halfW;
    const rx = p.x + r.x * halfW;
    const rz = p.z + r.z * halfW;

    roadPositions.push(lx, p.y + 0.04, lz);
    roadPositions.push(rx, p.y + 0.04, rz);
    roadUVs.push(0, vAccum, 1, vAccum);

    // Textured terraced mountain embankment skirts connecting road seamlessly into the hillside
    const outerL = halfW + 30;
    const outerR = halfW + 30;
    bankPositions.push(lx, p.y - 0.06, lz);
    bankPositions.push(p.x - r.x * outerL, p.y - 26.0, p.z - r.z * outerL);
    bankPositions.push(rx, p.y - 0.06, rz);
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
      leftRailPts.push(new THREE.Vector3(p.x - r.x * railW, p.y + 0.72, p.z - r.z * railW));
      rightRailPts.push(new THREE.Vector3(p.x + r.x * railW, p.y + 0.72, p.z + r.z * railW));
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: createAsphaltTexture(),
    roughnessMap: createAsphaltRoughnessTexture(),
    bumpMap: createAsphaltBumpTexture(),
    bumpScale: 0.045,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.22,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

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

  // Realistic Brushed Galvanized Steel W-Beam Guardrails
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xb2b9c2,
    metalness: 0.45,
    roughness: 0.42,
    envMapIntensity: 0.65,
  });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6f7680 });
  const postGeo = new THREE.BoxGeometry(0.18, 0.98, 0.18);

  for (const railList of [leftRailPts, rightRailPts]) {
    const curve = new THREE.CatmullRomCurve3(railList, isLoop);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.16, 6, isLoop), railMat);
    scene.add(tube);
  }

  // Guardrail Posts, Weathered Curbs, Real Japanese Chevrons, Streetlights, and 3-Tiered Cedar Trees
  const postPositions = [];
  const curbRedMat = new THREE.MeshLambertMaterial({ color: 0xb83538 });
  const curbWhiteMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
  const curbGeo = new THREE.BoxGeometry(0.88, 0.16, 3.6);

  const chevronTex = createChevronTexture();
  const chevronMat = new THREE.MeshLambertMaterial({ map: chevronTex });
  const chevronGeo = new THREE.BoxGeometry(2.0, 1.35, 0.12);

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.5, 6);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x565e68 });
  const armGeo = new THREE.BoxGeometry(2.1, 0.12, 0.12);
  const lampHeadGeo = new THREE.SphereGeometry(0.32, 8, 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe4b2 });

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

  // 3-Tiered Realistic Japanese Cedar / Cypress Foliage (fast instanced Lambert with natural color variation!)
  const treeTrunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 3.6, 6);
  const treeTrunkMat = new THREE.MeshLambertMaterial({ color: 0x453528 });
  const tier1Geo = new THREE.ConeGeometry(3.4, 5.2, 8);
  const tier2Geo = new THREE.ConeGeometry(2.6, 4.8, 8);
  const tier3Geo = new THREE.ConeGeometry(1.75, 4.2, 8);
  const treeFoliageMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
  });

  // Shared weathered Japanese concrete material for Rock-Shed Gallery & Cliff Retaining Walls
  const concreteTex = createConcreteWallTexture();
  concreteTex.repeat.set(1, 1);
  const concreteMat = new THREE.MeshLambertMaterial({
    map: concreteTex,
    color: 0xd4d8dc,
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
    const heading = Math.atan2(p.tx, p.tz);
    const insideShed = inRockShed(i);

    if (i % 2 === 0) {
      const rw = halfW + 0.6;
      postPositions.push([p.x - r.x * rw, p.y + 0.45, p.z - r.z * rw]);
      postPositions.push([p.x + r.x * rw, p.y + 0.45, p.z + r.z * rw]);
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
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, treeFoliageMat, treesToPlace.length);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, treeFoliageMat, treesToPlace.length);
  const tier3Inst = new THREE.InstancedMesh(tier3Geo, treeFoliageMat, treesToPlace.length);
  const treePalette = [
    new THREE.Color(0x284b2e),
    new THREE.Color(0x325736),
    new THREE.Color(0x234229),
    new THREE.Color(0x3c5f3a),
    new THREE.Color(0x2b4e33),
  ];

  treesToPlace.forEach(([x, y, z, s, yaw], idx) => {
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(s, s, s);
    dummy.position.set(x, y + 1.8 * s, z);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, y + 4.8 * s, z);
    dummy.updateMatrix();
    tier1Inst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, y + 7.5 * s, z);
    dummy.updateMatrix();
    tier2Inst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, y + 9.9 * s, z);
    dummy.updateMatrix();
    tier3Inst.setMatrixAt(idx, dummy.matrix);

    const col = treePalette[idx % treePalette.length];
    tier1Inst.setColorAt(idx, col);
    tier2Inst.setColorAt(idx, col);
    tier3Inst.setColorAt(idx, col);
  });
  scene.add(trunkInst, tier1Inst, tier2Inst, tier3Inst);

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

  const startGantry = createGantry(pts[0], 'MT. AKINA  •  MOUNTAIN CIRCUIT');
  let summitIdx = 0;
  for (let i = 1; i < n; i++) {
    if (pts[i].y > pts[summitIdx].y) summitIdx = i;
  }
  const summitGantry = createGantry(pts[summitIdx], 'SUMMIT PASS  •  118M');

  let baseFogDensity = 0.00105;
  let baseFogColor = new THREE.Color(0x0c1320);

  return {
    applyTheme(theme) {
      const t = theme === 'day' || theme === 'sunset' ? theme : 'night';
      skyMat.map = skyTextures[t];
      skyMat.needsUpdate = true;
      scene.environment = envMaps[t];

      if (t === 'day') {
        baseFogColor.setHex(0xc8d9e6);
        baseFogDensity = 0.00044;
        scene.background.setHex(0x8bb6db);
        hemi.color.setHex(0xe2efff);
        hemi.groundColor.setHex(0x4f5d49);
        hemi.intensity = 1.24;
        keyLight.color.setHex(0xfff6e8);
        keyLight.intensity = 2.28;
        keyOffset.set(72, 110, 58);
        rimLight.color.setHex(0xafd0ec);
        rimLight.intensity = 0.48;
        groundMat.color.setHex(0x4d6647);
        bankMat.color.setHex(0x5b7054);
        mountainMat.color.setHex(0xe8eee4);
        distantRangeMat.color.setHex(0x7c9cb8);
        concreteMat.color.setHex(0xd8dce0);
        rockMat.color.setHex(0xd0d4d6);
        bushMat.color.setHex(0xd4e0ce);
        treeFoliageMat.color.setHex(0xd2decb);
        lakeMat.color.setHex(0x286488);
        roadMat.roughness = 1.0;
        roadMat.metalness = 0.03;
        roadMat.envMapIntensity = 0.20;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0x9ca4ae);
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = false;
        nightLampsGroup.visible = false;
        overlookNightGroup.visible = false;
        sunGroup.visible = true;
        sunMat.color.setHex(0xfff9ea);
        sunMesh.position.set(cx + 820, 680, cz + 680);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 1.06;
      } else if (t === 'sunset') {
        baseFogColor.setHex(0x9c7668);
        baseFogDensity = 0.00066;
        scene.background.setHex(0x6b5054);
        hemi.color.setHex(0xffd0a6);
        hemi.groundColor.setHex(0x3a3230);
        hemi.intensity = 1.04;
        keyLight.color.setHex(0xffb470);
        keyLight.intensity = 2.02;
        keyOffset.set(95, 42, 76);
        rimLight.color.setHex(0x8ea2c8);
        rimLight.intensity = 0.48;
        groundMat.color.setHex(0x42483d);
        bankMat.color.setHex(0x525048);
        mountainMat.color.setHex(0xc6b6a8);
        distantRangeMat.color.setHex(0x7a6872);
        concreteMat.color.setHex(0xb8aea6);
        rockMat.color.setHex(0xb2a89e);
        bushMat.color.setHex(0x96a088);
        treeFoliageMat.color.setHex(0x8e9a84);
        lakeMat.color.setHex(0x5c5052);
        roadMat.roughness = 0.94;
        roadMat.metalness = 0.05;
        roadMat.envMapIntensity = 0.28;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0xffdf9e);
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        overlookNightGroup.visible = true;
        sunGroup.visible = true;
        sunMat.color.setHex(0xffca82);
        sunMesh.position.set(cx + 880, 210, cz + 720);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 1.08;
      } else {
        baseFogColor.setHex(0x0c1320);
        baseFogDensity = 0.00105;
        scene.background.setHex(0x090e18);
        hemi.color.setHex(0x7c96bd);
        hemi.groundColor.setHex(0x181f24);
        hemi.intensity = 0.95;
        keyLight.color.setHex(0xcbdaf0);
        keyLight.intensity = 1.15;
        keyOffset.set(55, 88, -62);
        rimLight.color.setHex(0xdcb88e);
        rimLight.intensity = 0.42;
        groundMat.color.setHex(0x16221c);
        bankMat.color.setHex(0x202b24);
        mountainMat.color.setHex(0x465864);
        distantRangeMat.color.setHex(0x1c283a);
        concreteMat.color.setHex(0x58626e);
        rockMat.color.setHex(0x525b64);
        bushMat.color.setHex(0x3a5244);
        treeFoliageMat.color.setHex(0x3a5244);
        lakeMat.color.setHex(0x102030);
        roadMat.roughness = 0.86;
        roadMat.metalness = 0.08;
        roadMat.envMapIntensity = 0.34;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0xffe4b2);
        moonGroup.visible = true;
        stars.visible = true;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        overlookNightGroup.visible = true;
        sunGroup.visible = false;
        renderer.toneMappingExposure = 1.14;
      }

      fog.color.copy(baseFogColor);
      fog.density = baseFogDensity;
    },

    updateShadowTarget(x, y, z) {
      keyLight.target.position.set(x, y, z);
      keyLight.position.set(x + keyOffset.x, y + keyOffset.y, z + keyOffset.z);
    },

    getEnvReverb(trackIndex) {
      const idx = ((trackIndex % n) + n) % n;
      if (inRockShed(idx)) return 0.92;
      if (inRetainingWall(idx)) return 0.36;
      return 0.08;
    },

    updateBanners(mode) {
      const isMfg = mode === 'mfg';
      startGantry.bannerMat.map = createBannerTexture(
        isMfg ? 'MFG  •  ODAWARA PIKES PEAK' : 'MT. AKINA  •  MOUNTAIN CIRCUIT',
        isMfg
      );
      startGantry.bannerMat.needsUpdate = true;

      summitGantry.bannerMat.map = createBannerTexture(
        isMfg ? 'DEATH AREA  •  118M RIDGE' : 'SUMMIT PASS  •  118M',
        isMfg
      );
      summitGantry.bannerMat.needsUpdate = true;
    },

    // Smoothly blend volcanic fog when driving through MF Ghost's Odawara Death Area (Sector 2)!
    updateDeathAreaFog(intensity, dt) {
      const targetDensity = baseFogDensity + intensity * 0.0068;
      fog.density += (targetDensity - fog.density) * (1 - Math.exp(-3.5 * dt));
      const mistCol = skyTheme === 'day' ? 0xd8e0e6 : skyTheme === 'sunset' ? 0x9c857e : 0x36404a;
      const targetCol = baseFogColor.clone().lerp(new THREE.Color(mistCol), intensity * 0.70);
      fog.color.lerp(targetCol, 1 - Math.exp(-3.5 * dt));
    },
  };
}

// ---- Realistic Visual FX Pool (Soft Billboard Tire Smoke, Rubber Skid Marks & Impact Sparks) ----
class DriftEffects {
  constructor(scene) {
    this.smokePool = [];
    this.smokeIdx = 0;
    const smokeTex = createSmokeSpriteTexture();
    for (let i = 0; i < 120; i++) {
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
      this.smokePool.push({ mesh, mat, life: 0, maxLife: 0.78, vx: 0, vy: 0, vz: 0 });
    }

    // Skid marks pool (flat dark rubber tire tracks placed flush on road)
    this.skidPool = [];
    this.skidIdx = 0;
    const skidGeo = new THREE.PlaneGeometry(0.30, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0e,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    for (let i = 0; i < 320; i++) {
      const mesh = new THREE.Mesh(skidGeo, skidMat);
      mesh.visible = false;
      scene.add(mesh);
      this.skidPool.push(mesh);
    }

    // Realistic metallic scrape sparks pool
    this.sparkPool = [];
    this.sparkIdx = 0;
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.34);
    for (let i = 0; i < 75; i++) {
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

  emitSmoke(x, y, z, vx, vz) {
    const p = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.3, y + 0.32, z + (Math.random() - 0.5) * 0.3);
    p.mesh.scale.set(0.85, 0.85, 1);
    p.mesh.visible = true;
    p.life = p.maxLife;
    p.vx = vx * 0.12 + (Math.random() - 0.5) * 1.2;
    p.vy = 1.0 + Math.random() * 0.9;
    p.vz = vz * 0.12 + (Math.random() - 0.5) * 1.2;
  }

  emitSkid(x, y, z, heading) {
    const m = this.skidPool[this.skidIdx];
    this.skidIdx = (this.skidIdx + 1) % this.skidPool.length;
    m.position.set(x, y + 0.065, z);
    m.rotation.y = heading;
    m.visible = true;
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
      const sz = 0.9 + (1 - ratio) * 2.6;
      p.mesh.scale.set(sz, sz, 1);
      p.mat.opacity = ratio * 0.34;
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
    for (const m of this.skidPool) m.visible = false;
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
      ae86: { halfL: 2.20, halfW: 0.98 },
      fd3s: { halfL: 2.24, halfW: 1.02 },
      fc3s: { halfL: 2.24, halfW: 1.00 },
      r32: { halfL: 2.29, halfW: 1.02 },
      gt86: { halfL: 2.22, halfW: 1.00 },
      r35: { halfL: 2.31, halfW: 1.05 },
      a110: { halfL: 2.18, halfW: 1.00 },
      cayman: { halfL: 2.24, halfW: 1.02 },
    }[id] || { halfL: 2.22, halfW: 1.00 };
    this.halfL = footprint.halfL * CAR_SCALE;
    this.halfW = footprint.halfW * CAR_SCALE;

    // Precompute curvature-limited + gravity-aware braking speed profile for AI rivals
    this.speedProfile = null;
    this.rebuildSpeedProfile();

    this.reset(startIndex, laneOffset);
  }

  rebuildSpeedProfile() {
    if (!this.isPlayer) {
      const mfgBoost = gameMode === 'mfg' ? 1.05 : 1.0;
      this.speedProfile = this.track.buildSpeedProfile(
        58 * this.skill * mfgBoost,
        52 * this.skill,
        38,
        1.78 * this.skill
      );
    } else {
      this.speedProfile = null;
    }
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
    const initClosest = this.track.findClosest(this.x, this.z, startIndex);
    this.roadSlopePitch = initClosest.slopePitch || 0;
    this.roadGrade = (initClosest.grade || 0) * 100;
    this.gravForceG = 0;
    this.distToFinish = Math.max(0, this.track.totalLength - (initClosest.distAlong || 0));

    // Telemetry / drift state
    this.speed = 0;
    this.slipAngleDeg = 0;
    this.isDrifting = false;
    this.driftCombo = 0;
    this.totalDriftScore = 0;
    this.driftBoostTimer = 0;
    this.nos = 50;
    this.nosActive = false;
    this.smokeTimer = 0;
    this.stuckTimer = 0;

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
  computeAIControls(dt, playerProgress, allRacers, raceElapsed) {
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

    // Car-to-car lateral overtaking avoidance
    if (allRacers && allRacers.length > 1) {
      const curP = closest.point;
      const curR = closest.right;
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

    // Subtle competitive rubber-banding
    const gap = playerProgress - this.totalProgress;
    const rubberBand = clamp(1.0 + gap * 0.0022, 0.91, 1.10);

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

  update(dt, inputCtrl, effects, raceElapsed, playerProgress, allRacers) {
    const ctrl = this.isPlayer
      ? inputCtrl
      : this.computeAIControls(dt, playerProgress, allRacers, raceElapsed);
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

    // Gravity alters terminal speed: downhill surges faster (+14%), uphill requires Nitrous & clean corner exits!
    // MF Ghost Grip-to-Weight Rule: #86 GT86 is nimble in corners while European/GT-R supercars pull harder on straights!
    const isMfg = gameMode === 'mfg';
    const mfgStraightMult = isMfg && !this.isPlayer ? 1.05 : 1.0;
    const slopeTopSpeedMult = clamp(1 - sinSlope * 1.35, 0.89, 1.14);
    const maxForward = (this.isPlayer ? 60 : 58 * this.skill * mfgStraightMult) * boostMult * slopeTopSpeedMult;
    const accel = (this.isPlayer ? 39 : 38 * this.skill * mfgStraightMult) * boostMult;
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

    // Initiate drift with Handbrake (SPACE) OR (player-only) aggressive turn-in while braking at speed
    const wantsDrift =
      (ctrl.drift && absForward > 13) ||
      (this.isPlayer && ctrl.brake > 0.3 && Math.abs(ctrl.steer) > 0.6 && absForward > 24);

    const mfgAgility = isMfg && this.isPlayer ? 1.08 : 1.0;
    const baseTurnRate = (wantsDrift ? 2.55 : this.isPlayer ? 1.95 : 2.1) * mfgAgility;
    const targetAngVel = ctrl.steer * baseTurnRate * speedSteerScale * dirSign;

    const yawSmooth = wantsDrift ? 6.5 : 10.5;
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

    // Weight transfer from slope: downhill unloads rear tires slightly (sweeping Initial D drifts!),
    // uphill plants weight onto rear drive tires (extra launch traction out of hairpins!)
    // In MF Ghost mode, lightweight #86 GT86 gets extra Grip-to-Weight lateral cornering bite.
    const weightGripMult = clamp(1 + sinSlope * 1.15, 0.88, 1.14) * (isMfg && this.isPlayer ? 1.12 : 1.0);
    const baseLateralGrip = this.isPlayer
      ? wantsDrift
        ? 1.85
        : 7.6
      : wantsDrift
        ? 3.4
        : 8.2;
    newLateral *= Math.exp(-baseLateralGrip * weightGripMult * dt);

    // Slight drift drag so you control speed through hairpins, while throttle sustains the slide
    if (wantsDrift) {
      newForward *= Math.exp(-0.22 * dt);
    }

    // Clamp top speed
    newForward = clamp(newForward, -14, maxForward);

    this.vx = nfx * newForward + nrx * newLateral;
    this.vz = nfz * newForward + nrz * newLateral;

    // Integrate position
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.speed = Math.hypot(this.vx, this.vz);

    // 3. Track Projection, Smooth Elevation & Frame-Rate-Independent Guardrail Containment
    const closest = this.track.findClosest(this.x, this.z, this.trackIndex);
    const elevAlpha = 1 - Math.exp(-24 * dt);
    this.y += (closest.y - this.y) * elevAlpha;
    this.roadSlopePitch += ((closest.slopePitch || 0) - this.roadSlopePitch) * (1 - Math.exp(-10 * dt));
    this.roadGrade += ((closest.grade || 0) * 100 - this.roadGrade) * (1 - Math.exp(-8 * dt));
    this.gravForceG += ((gravForward / 9.81) - this.gravForceG) * (1 - Math.exp(-8 * dt));
    this.distToFinish = Math.max(0, this.track.totalLength - (closest.distAlong || 0));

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

    // 4. Slip Angle, Drift Scoring & NFS Visual Effects
    const slipRad = this.speed > 5 ? Math.atan2(Math.abs(newLateral), Math.max(2, Math.abs(newForward))) : 0;
    this.slipAngleDeg = THREE.MathUtils.radToDeg(slipRad);

    const wasDrifting = this.isDrifting;
    this.isDrifting = this.speed > 14 && (this.slipAngleDeg > 13 || (wantsDrift && this.slipAngleDeg > 8));

    if (this.isDrifting) {
      if (this.isPlayer && !this.finished) {
        this.driftCombo += (this.slipAngleDeg * this.speed * 0.38) * dt;
      }
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.032;
        const rearX = this.x - nfx * 1.35;
        const rearZ = this.z - nfz * 1.35;
        const leftRearX = rearX - nrx * 0.85;
        const leftRearZ = rearZ - nrz * 0.85;
        const rightRearX = rearX + nrx * 0.85;
        const rightRearZ = rearZ + nrz * 0.85;

        effects.emitSmoke(leftRearX, this.y, leftRearZ, this.vx, this.vz);
        effects.emitSmoke(rightRearX, this.y, rightRearZ, this.vx, this.vz);
        effects.emitSkid(leftRearX, this.y, leftRearZ, this.heading);
        effects.emitSkid(rightRearX, this.y, rightRearZ, this.heading);
      }
    } else if (wasDrifting && this.driftCombo > 0) {
      if (this.driftCombo > 80) {
        const mult = this.driftCombo > 2600 ? 4 : this.driftCombo > 1400 ? 3 : this.driftCombo > 600 ? 2 : 1;
        this.totalDriftScore += Math.floor(this.driftCombo * mult);
        this.driftBoostTimer = this.isPlayer ? 0.78 : 0.45;
      }
      this.driftCombo = 0;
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

    // 6. Sync 3D Car Visuals (position, yaw, wheel steering & spin, body roll, brake lights, boost flame)
    this.steerAngle += (ctrl.steer * 0.48 - this.steerAngle) * clamp(14 * dt, 0, 1);
    this.syncMesh(newLateral, newForward, dt);
  }

  syncMesh(lateralVel, forwardVel = 0, dt = 0) {
    // Asphalt ribbon sits at y + 0.04; plant tires flush on top of the road surface
    this.visual.root.position.set(this.x, this.y + 0.04, this.z);
    this.visual.root.rotation.y = this.heading;

    // Smooth suspension roll & pitch (eliminates harsh snapping/jitter!)
    const targetRoll = clamp(lateralVel * 0.011 + this.ctrl.steer * 0.036, -0.13, 0.13);
    const targetPitch = (this.ctrl.brake > 0 ? 0.032 : 0) - (this.ctrl.throttle > 0 || this.nosActive ? 0.026 : 0);
    if (dt > 0) {
      const suspAlpha = 1 - Math.exp(-10 * dt);
      this.visualRoll += (targetRoll - this.visualRoll) * suspAlpha;
      this.visualPitch += (targetPitch - this.visualPitch) * suspAlpha;
    } else {
      this.visualRoll = targetRoll;
      this.visualPitch = targetPitch;
    }
    this.visual.tiltGroup.rotation.z = this.visualRoll;
    this.visual.tiltGroup.rotation.x = this.visualPitch + this.roadSlopePitch;

    for (const pivot of this.visual.frontPivots) {
      pivot.rotation.y = this.steerAngle;
    }

    // Spin all 4 wheels proportional to forward velocity
    if (dt > 0 && this.visual.wheelSpins) {
      const spinDelta = (forwardVel / 0.34) * dt;
      for (const spinGroup of this.visual.wheelSpins) {
        spinGroup.rotation.x += spinDelta;
      }
    }

    // Drift-exit & Nitrous exhaust afterfire cones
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

    // Taillights glow bright crimson when braking or drifting
    this.visual.setBrakeLights(this.ctrl.brake > 0.1 || this.ctrl.drift);
  }
}

// ---- Main Game Application ----
let scene, camera, renderer, track, effects;
let racers = [];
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
  const kmh = Math.round(speedMetersPerSec * 3.25);
  const gear = kmh < 35 ? 1 : kmh < 72 ? 2 : kmh < 112 ? 3 : kmh < 150 ? 4 : 5;
  const gearMin = [0, 0, 32, 68, 108, 145][gear];
  const gearMax = [0, 38, 76, 118, 156, 195][gear];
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
  if (!entries.length) {
    LEADERBOARD_EL.innerHTML = '<div class="lb-row"><span>No runs saved yet — set the first Akina record!</span></div>';
    return;
  }
  LEADERBOARD_EL.innerHTML = entries
    .slice(0, 5)
    .map(
      (e, i) =>
        `<div class="lb-row">
          <span>#${i + 1} ${escapeHtml(e.driver)} (${ordinal(e.position)})</span>
          <span class="mono">${e.driftScore.toLocaleString()} pts • ${formatTime(e.raceTime)}</span>
        </div>`
    )
    .join('');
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
    } else if (e.code === 'KeyR' && raceState === 'racing') {
      resetPlayerToTrack();
    } else if (e.code === 'KeyM') {
      soundEnabled = !soundEnabled;
    } else if (e.code === 'Enter' && raceState !== 'racing') {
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

  if (BTN_MODE_INITIALD) {
    BTN_MODE_INITIALD.addEventListener('click', () => setGameMode('initiald', true));
  }
  if (BTN_MODE_MFG) {
    BTN_MODE_MFG.addEventListener('click', () => setGameMode('mfg', true));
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

  START_BTN.addEventListener('click', startRace);
}

function getActiveRivalConfigs(mode = gameMode) {
  if (!track) return [];
  if (mode === 'mfg' && track.mfgRivals && track.mfgRivals.length > 0) {
    return track.mfgRivals;
  }
  return track.rivals;
}

function spawnRacersForMode(mode = gameMode) {
  if (!scene || !track) return;

  // Cleanly detach previous car models from the scene
  for (const car of racers) {
    if (car && car.visual && car.visual.root) {
      scene.remove(car.visual.root);
    }
  }
  racers = [];

  const isMfg = mode === 'mfg';
  const playerCfg = isMfg
    ? {
        id: 'gt86',
        name: 'Kanata (#86 GT86)',
        color: '#d91c2b',
        accent: '#151820',
        isPlayer: true,
        startIndex: 2,
        laneOffset: 3.8,
      }
    : {
        id: 'ae86',
        name: 'You (AE86 Trueno)',
        color: '#f5f7fb',
        accent: '#151820',
        isPlayer: true,
        startIndex: 2,
        laneOffset: 3.8,
      };

  player = new Racer(playerCfg, scene, track);
  racers.push(player);

  const rivalList = getActiveRivalConfigs(mode);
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

  // Sync car headlights & underglow with current Day/Sunset/Night sky theme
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
}

function cycleSkyTheme() {
  const order = ['day', 'sunset', 'night'];
  const next = order[(order.indexOf(skyTheme) + 1) % order.length];
  setSkyTheme(next);
}

function setGameMode(mode, autoSky = true) {
  gameMode = mode === 'mfg' ? 'mfg' : 'initiald';
  const isMfg = gameMode === 'mfg';

  if (BTN_MODE_INITIALD) BTN_MODE_INITIALD.classList.toggle('active', !isMfg);
  if (BTN_MODE_MFG) BTN_MODE_MFG.classList.toggle('active', isMfg);

  if (OVERLAY_BADGE) {
    OVERLAY_BADGE.textContent = isMfg ? 'MF GHOST • ODAWARA PIKES PEAK' : 'INITIAL D • MT. AKINA CIRCUIT';
  }
  if (OVERLAY_TITLE && raceState !== 'finished') {
    OVERLAY_TITLE.textContent = isMfg ? 'MF GHOST' : 'AKINA TOUGE';
  }
  if (OVERLAY_SUBTITLE && raceState !== 'finished') {
    OVERLAY_SUBTITLE.innerHTML = isMfg
      ? '<strong>#86 Toyota GT86</strong> vs. GT-R NISMO, Alpine A110 &amp; 718 Cayman. 2 laps uphill &amp; downhill through the Odawara fog ridge.'
      : '<strong>AE86 Trueno</strong> vs. RX-7 FD, RX-7 FC &amp; GT-R R32. 2 laps climbing 118m uphill and descending the Akina hairpins.';
  }
  if (MINIMAP_LABEL) {
    MINIMAP_LABEL.textContent = isMfg ? 'ODAWARA PIKES PEAK' : 'MT. AKINA CIRCUIT';
  }
  if (START_BTN) {
    START_BTN.textContent = 'START RACE';
  }

  // Update default driver name if the user hasn't customized it
  if (DRIVER_INPUT) {
    const cur = DRIVER_INPUT.value.trim();
    if (!cur || cur === 'Takumi' || cur === 'Kanata') {
      DRIVER_INPUT.value = isMfg ? 'Kanata' : 'Takumi';
    }
  }

  if (envCtrl && envCtrl.updateBanners) {
    envCtrl.updateBanners(gameMode);
  }
  if (autoSky) {
    // Authentic canon default: MF Ghost races by day in Odawara, Initial D battles at midnight on Akina!
    setSkyTheme(isMfg ? 'day' : 'night');
  }
  if (typeof audio !== 'undefined' && audio.setEngineProfile) {
    audio.setEngineProfile(gameMode);
  }
  if (track && scene) {
    spawnRacersForMode(gameMode);
    drawMinimap();
  }
}

function startRace() {
  audio.init();
  effects.clearSkids();
  raceTime = 0;
  raceState = 'racing';

  // Ensure cars match the active Initial D / MF Ghost series and reset onto the Valley starting grid
  if (!player || (gameMode === 'mfg' && player.id !== 'gt86') || (gameMode === 'initiald' && player.id !== 'ae86')) {
    spawnRacersForMode(gameMode);
  }
  for (const car of racers) {
    car.rebuildSpeedProfile();
  }

  player.reset(2, 3.8);
  const rivalList = getActiveRivalConfigs(gameMode);
  rivalList.forEach((cfg, idx) => {
    if (racers[idx + 1]) racers[idx + 1].reset(cfg.startIndex, cfg.laneOffset);
  });

  if (envCtrl) {
    envCtrl.applyTheme(skyTheme);
    envCtrl.updateBanners(gameMode);
  }

  // Snap camera right behind the player car
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  camPos.set(player.x - fx * 7.4, player.y + 2.85, player.z - fz * 7.4);
  camLook.set(player.x + fx * 15, player.y + 1.1, player.z + fz * 15);

  OVERLAY.classList.add('hidden');
  FINISH_SUMMARY.classList.add('hidden');
  HUD.classList.remove('hidden');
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
    if (!anyHit) break;
  }

  // Re-clamp inside guardrails and immediately sync 3D transforms so zero overlap renders
  for (const car of touched) {
    clampCarInsideGuardrails(car);
    car.visual.root.position.set(car.x, car.y + 0.04, car.z);
    car.visual.root.rotation.y = car.heading;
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
    setCarColor(isMfg) {
      hoodMat.color.setHex(isMfg ? 0xc41422 : 0xeff3f8);
      topStripe.material.color.setHex(isMfg ? 0xf5c832 : 0xe82c3a);
    },
    updateDashLeds(rpmNorm, nowMs) {
      const litCount = Math.floor(clamp((rpmNorm - 0.34) / 0.60, 0, 1) * 10);
      const redlineFlash = rpmNorm > 0.92 && Math.floor(nowMs / 65) % 2 === 0;
      for (let i = 0; i < 10; i++) {
        if (redlineFlash) {
          dashLeds[i].color.setHex(0xff2634);
        } else if (i < litCount) {
          dashLeds[i].color.setHex(i < 4 ? 0x32de78 : i < 7 ? 0xf5b82e : 0xf02c38);
        } else {
          dashLeds[i].color.setHex(0x242c36);
        }
      }
    },
  };
  cockpitRig.setCarColor(gameMode === 'mfg');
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

  if (raceState !== 'racing') {
    // Showcase orbit closer to the AE86 and rivals on the Akina grid (offset right so left menu stays clear!)
    const t = performance.now() * 0.00028;
    const radius = 9.4;
    const height = 2.9;
    camera.position.set(
      player.x + Math.sin(t) * radius,
      player.y + height,
      player.z + Math.cos(t) * radius
    );
    camera.lookAt(player.x - 1.3, player.y + 0.9, player.z + 2.4);
    return;
  }

  // Decay collision camera shake smoothly + subtle high-speed tarmac micro-vibration
  let shakeX = 0;
  let shakeY = 0;
  if (cameraShake > 0.005) {
    shakeX = (Math.random() - 0.5) * cameraShake * 0.9;
    shakeY = (Math.random() - 0.5) * cameraShake * 0.65;
    cameraShake *= Math.exp(-12 * dt);
  } else {
    cameraShake = 0;
  }

  const speedVib = clamp((player.speed - 22) / 55, 0, 1) * 0.009;
  const vibY = Math.sin(performance.now() * 0.055) * speedVib;

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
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
      (player.visualRoll || 0) * 0.55
    );
    rig.wheelPivot.rotation.z = -cockpitSteerSmooth * 2.05;
    rig.setCarColor(gameMode === 'mfg');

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

  // 0: Chase Cam & 3: Wide Drift Cam — blend heading & velocity direction for smooth drift swing
  let dirX = fx;
  let dirZ = fz;
  if (player.speed > 8) {
    const vNormX = player.vx / player.speed;
    const vNormZ = player.vz / player.speed;
    dirX = fx * 0.58 + vNormX * 0.42;
    dirZ = fz * 0.58 + vNormZ * 0.42;
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len;
    dirZ /= len;
  }

  const isWide = cameraMode === 3;
  const distBack = (isWide ? 11.4 : 6.95) + (player.nosActive ? 0.65 : 0);
  const height = isWide ? 4.4 : 2.65;

  const targetCamX = player.x - dirX * distBack;
  const targetCamY = player.y + height - slopeSin * distBack * 0.55;
  const targetCamZ = player.z - dirZ * distBack;

  const followXZ = 1 - Math.exp(-10.5 * dt);
  const followY = 1 - Math.exp(-8.5 * dt);
  camPos.x += (targetCamX - camPos.x) * followXZ;
  camPos.y += (targetCamY - camPos.y) * followY;
  camPos.z += (targetCamZ - camPos.z) * followXZ;

  const lookTargetX = player.x + dirX * 15;
  const lookTargetY = player.y + 1.08 + slopeSin * 11;
  const lookTargetZ = player.z + dirZ * 15;

  const lookAlpha = 1 - Math.exp(-14.5 * dt);
  camLook.x += (lookTargetX - camLook.x) * lookAlpha;
  camLook.y += (lookTargetY - camLook.y) * (1 - Math.exp(-10 * dt));
  camLook.z += (lookTargetZ - camLook.z) * lookAlpha;

  camera.position.set(camPos.x + shakeX, camPos.y + vibY + shakeY, camPos.z);
  camera.lookAt(camLook);

  // Tighter cinematic 56-deg motorsport FOV so the car fills the frame boldly while keeping rear tires & exhausts cleanly in view on mobile
  const targetFov = (isWide ? 62 : 56) + clamp((player.speed / 60) * 11, 0, 11) + (player.nosActive ? 8 : 0);
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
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

  // Clean understated 3-sector mountain road line
  const sectorColors = {
    1: '#d9a441', // Uphill
    2: gameMode === 'mfg' ? '#d93c46' : '#cfd6df', // Summit / Death Area
    3: '#7ba6c9', // Downhill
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
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(pStart.x) - 4.5, mapY(pStart.z) - 2, 9, 4);

  // Rival blips
  for (const car of racers) {
    if (car.isPlayer) continue;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.z), 3.4, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Clean crisp white GTA-style player navigation arrow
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
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#111418';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

// Clean, non-flashy Forza / Gran Turismo / NFS motorsport tachometer + subtle N2O rim
function drawTachometer(rpmNorm, nosPct, nosActive) {
  if (!TACH_CTX || !TACH_CANVAS) return;
  const ctx = TACH_CTX;
  const w = TACH_CANVAS.width;
  const h = TACH_CANVAS.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark frosted backing circle for clear legibility over bright daytime skies/asphalt
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 16, 21, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const startAng = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  const endAng = startAng + sweep;
  const rpmAng = startAng + sweep * clamp(rpmNorm, 0.03, 1.0);

  // Base dial track
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng, endAng);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'butt';
  ctx.stroke();

  // Redline zone (last 20%)
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng + sweep * 0.80, endAng);
  ctx.strokeStyle = 'rgba(224, 52, 62, 0.45)';
  ctx.lineWidth = 7.5;
  ctx.stroke();

  // Crisp active RPM sweep (clean white transitioning to motorsport red near redline)
  ctx.beginPath();
  ctx.arc(cx, cy, 71, startAng, rpmAng);
  ctx.strokeStyle = rpmNorm > 0.82 ? '#e53844' : '#f2f5f8';
  ctx.lineWidth = 7.5;
  ctx.stroke();

  // Minimal precision tick marks
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const a = startAng + sweep * t;
    const isRed = t >= 0.80;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
    ctx.lineTo(cx + Math.cos(a) * 65, cy + Math.sin(a) * 65);
    ctx.strokeStyle = isRed ? '#e53844' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Clean bottom Nitrous reserve arc
  const nosStart = Math.PI * 0.68;
  const nosEnd = Math.PI * 0.32;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, nosEnd, nosStart);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  if (nosPct > 0.01) {
    ctx.beginPath();
    ctx.arc(cx, cy, 80, nosStart - (nosStart - nosEnd) * clamp(nosPct, 0, 1), nosStart);
    ctx.strokeStyle = nosActive ? '#ffffff' : '#69b3e7';
    ctx.lineWidth = 3.5;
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

  // Understated Sector Label & MF Ghost Death Area Fog Alert
  if (SECTOR_ALERT && SECTOR_ALERT_TAG && SECTOR_ALERT_TEXT) {
    const sec = track.getSector(player.trackIndex);
    const isMfg = gameMode === 'mfg';
    SECTOR_ALERT.classList.remove('hidden');
    if (sec === 1) {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 1';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'Hakone Uphill' : 'Akina Uphill';
    } else if (sec === 2) {
      SECTOR_ALERT.classList.toggle('death-area', isMfg);
      SECTOR_ALERT_TAG.textContent = isMfg ? 'DEATH AREA' : 'SECTOR 2';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'Volcanic Fog' : 'Summit Ridge • 118m';
    } else {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 3';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'Odawara Downhill' : 'Akina Downhill';
    }
  }

  HUD_TIME.textContent = formatTime(raceTime);
  HUD_TOTAL_DRIFT.textContent = Math.floor(player.totalDriftScore).toLocaleString();

  // Speedometer, RPM & clean motorsport tachometer
  const { kmh, gear, rpmNorm } = computeGearRpm(player.speed);
  HUD_SPEED.textContent = kmh;
  HUD_GEAR.textContent = gear;
  if (HUD_RPM) HUD_RPM.style.width = `${rpmNorm * 100}%`;

  if (BAR_THROTTLE) BAR_THROTTLE.style.width = `${player.ctrl.throttle * 100}%`;
  if (BAR_BRAKE) BAR_BRAKE.style.width = `${player.ctrl.brake * 100}%`;
  if (BAR_DRIFT) BAR_DRIFT.style.width = player.ctrl.drift || player.isDrifting ? '100%' : '0%';
  if (BAR_NOS) BAR_NOS.style.width = `${clamp(player.nos, 0, 100)}%`;
  if (NOS_VIGNETTE) NOS_VIGNETTE.classList.remove('active');

  // Project Motor Racing 12-LED Progressive Shift Light Bar (green -> amber -> flashing crimson!)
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

  // Live 4-Corner Tire Load & Drift Thermal Telemetry (FL/FR/RL/RR)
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
        el.style.backgroundColor = 'rgba(232, 54, 66, 0.42)';
        el.style.borderColor = 'rgba(244, 78, 88, 0.85)';
      } else if (heat > 0.36) {
        el.style.backgroundColor = 'rgba(238, 174, 48, 0.34)';
        el.style.borderColor = 'rgba(246, 188, 66, 0.78)';
      } else {
        el.style.backgroundColor = 'rgba(72, 198, 128, 0.22)';
        el.style.borderColor = 'rgba(72, 198, 128, 0.55)';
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
      const dotColor = c.isPlayer ? '#ffffff' : c.color;
      return `<div class="standing-row ${c.isPlayer ? 'is-player' : ''}">
          <span><span class="standing-dot" style="background:${dotColor}"></span>${i + 1}. ${escapeHtml(c.name)}</span>
          <span class="mono">${rightStat}</span>
        </div>`;
    })
    .join('');

  drawMinimap();

  // Handle Race Finish
  if (player.finished && raceState === 'racing') {
    raceState = 'finished';
    const isMfg = gameMode === 'mfg';
    const finalScore = Math.floor(player.totalDriftScore);
    const rawName = DRIVER_INPUT.value.trim() || (isMfg ? 'Kanata' : 'Takumi');
    const seriesTag = isMfg ? 'MFG' : 'ID';
    const driverName = rawName.includes('[') ? rawName : `${rawName} [${seriesTag}]`;
    const modeLabel = isMfg ? 'Odawara Pikes Peak' : 'Mt. Akina Circuit';

    OVERLAY_TITLE.textContent = 'RACE COMPLETE';
    OVERLAY_SUBTITLE.textContent = `Finished ${ordinal(pos)} on ${modeLabel}.`;
    SUM_POS.textContent = ordinal(pos);
    SUM_TIME.textContent = formatTime(player.finishTime);
    SUM_DRIFT.textContent = finalScore.toLocaleString();
    FINISH_SUMMARY.classList.remove('hidden');
    START_BTN.textContent = 'RACE AGAIN';
    OVERLAY.classList.remove('hidden');

    submitScore(driverName, finalScore, player.finishTime, pos);
  }
}

function animate(timestamp) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000 || 0.016);
  lastTimestamp = timestamp;

  if (raceState === 'racing') {
    raceTime += dt;
    const playerInput = {
      throttle: keys.throttle ? 1 : 0,
      brake: keys.brake ? 1 : 0,
      steer: (keys.left ? 1 : 0) - (keys.right ? 1 : 0),
      drift: keys.drift,
      nos: keys.nos,
    };

    for (const car of racers) {
      car.update(dt, playerInput, effects, raceTime, player.totalProgress, racers);
    }
    resolveCarCollisions();
    effects.update(dt);
    updateHUD();

    // Smoothly roll in thick volcanic fog when driving through MF Ghost's Odawara Death Area (Sector 2)!
    if (envCtrl && envCtrl.updateDeathAreaFog && player && track) {
      const inDeathArea = gameMode === 'mfg' && track.getSector(player.trackIndex) === 2;
      envCtrl.updateDeathAreaFog(inDeathArea ? 1.0 : 0.0, dt);
    }

    const { gear, rpmNorm } = computeGearRpm(player.speed);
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
      cameraMode === 1
    );
  } else {
    if (envCtrl && envCtrl.updateDeathAreaFog) {
      envCtrl.updateDeathAreaFog(0.0, dt);
    }
    audio.update(0, 1, 0, false, 0, false, false, soundEnabled, 0.08, false);
  }

  // Keep real-time soft sun/moon shadow frustum centered around the player car!
  if (envCtrl && envCtrl.updateShadowTarget && player) {
    envCtrl.updateShadowTarget(player.x, player.y, player.z);
  }

  updateCamera(dt);
  renderer.render(scene, camera);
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

  // Setup Three.js Renderer (ACES Filmic tone mapping + PCFSoft real-time directional shadows)
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 2800);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  CONTAINER.appendChild(renderer.domElement);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizeSpeedCanvas();
  });

  envCtrl = buildEnvironment(scene, track, renderer);
  effects = new DriftEffects(scene);

  // Start in crisp Daytime Initial D / Mountain Circuit showcase so photorealistic graphics shine immediately!
  setGameMode('initiald', false);
  setSkyTheme('day');

  lastTimestamp = performance.now();
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize game:', err);
  OVERLAY_SUBTITLE.textContent = `Error loading track from server: ${err.message}`;
});
