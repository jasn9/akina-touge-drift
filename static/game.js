import * as THREE from './vendor/three.module.min.js';
import { createInitialDCar } from './cars.js';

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

let cameraMode = 0; // 0: Chase, 1: Wide Drift, 2: Hood
let soundEnabled = true;
let gameMode = 'initiald'; // 'initiald' (Mt. Akina AE86) or 'mfg' (MF Ghost #86 GT86)
let skyTheme = 'night';    // 'day', 'sunset', or 'night'
let envCtrl = null;        // Dynamic theme & volcanic fog controller returned by buildEnvironment

// ---- Audio Engine (Realistic Waveshaped Combustion + Turbo BOV + Road Rush + Dual-Band Screech + NOS) ----
class TougeAudio {
  constructor() {
    this.ctx = null;
    this.oscA = null;
    this.oscB = null;
    this.oscHarm = null;
    this.intakeNoiseGain = null;
    this.formant1 = null;
    this.formant2 = null;
    this.engineLowpass = null;
    this.engineGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.nosFilter = null;
    this.nosGain = null;
    this.screechFilter1 = null;
    this.screechFilter2 = null;
    this.screechGain = null;
    this.noiseBuffer = null;
    this.pinkBuffer = null;
    this.lastImpactTime = 0;
    this.lastBovTime = 0;
    this.lastGear = 1;
    this.wasThrottle = false;
    this.shiftCutUntil = 0;
    this.started = false;
  }

  _makeSaturationCurve(amount = 2.4) {
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  init() {
    if (this.started) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      const sr = this.ctx.sampleRate;

      // White & pink-shaped noise buffers for combustion air, road rush, screech & BOV
      const bufferSize = sr * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, sr);
      this.pinkBuffer = this.ctx.createBuffer(1, bufferSize, sr);
      const white = this.noiseBuffer.getChannelData(0);
      const pink = this.pinkBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const w = Math.random() * 2 - 1;
        white[i] = w;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        pink[i] = clamp((b0 + b1 + b2 + w * 0.14) * 1.4, -1, 1);
      }

      // 1. Organic Waveshaped Combustion Core (detuned dual saw + octave triangle + air grit)
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this._makeSaturationCurve(2.2);
      shaper.oversample = '2x';

      // Highpass removes muddy bass boom while keeping warm mechanical exhaust body
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 155;
      hp.Q.value = 0.7;

      // Dual acoustic formants simulate exhaust manifold & ITB intake box resonance
      this.formant1 = this.ctx.createBiquadFilter();
      this.formant1.type = 'peaking';
      this.formant1.frequency.value = 620;
      this.formant1.Q.value = 1.4;
      this.formant1.gain.value = 4.2;

      this.formant2 = this.ctx.createBiquadFilter();
      this.formant2.type = 'peaking';
      this.formant2.frequency.value = 1650;
      this.formant2.Q.value = 1.7;
      this.formant2.gain.value = 3.2;

      this.engineLowpass = this.ctx.createBiquadFilter();
      this.engineLowpass.type = 'lowpass';
      this.engineLowpass.frequency.value = 2200;
      this.engineLowpass.Q.value = 0.9;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      const gA = this.ctx.createGain();
      gA.gain.value = 0.34;
      const gB = this.ctx.createGain();
      gB.gain.value = 0.28;
      const gH = this.ctx.createGain();
      gH.gain.value = 0.22;

      this.oscA = this.ctx.createOscillator();
      this.oscA.type = 'sawtooth';
      this.oscA.frequency.value = 88;

      // Slight chorus detune removes artificial static synthesizer buzz
      this.oscB = this.ctx.createOscillator();
      this.oscB.type = 'sawtooth';
      this.oscB.frequency.value = 88.6;

      this.oscHarm = this.ctx.createOscillator();
      this.oscHarm.type = 'triangle';
      this.oscHarm.frequency.value = 176;

      // Air intake grit blended right into the combustion shaper
      const intakeSrc = this.ctx.createBufferSource();
      intakeSrc.buffer = this.pinkBuffer;
      intakeSrc.loop = true;
      const intakeBp = this.ctx.createBiquadFilter();
      intakeBp.type = 'bandpass';
      intakeBp.frequency.value = 880;
      intakeBp.Q.value = 0.9;
      this.intakeNoiseGain = this.ctx.createGain();
      this.intakeNoiseGain.gain.value = 0.16;

      this.oscA.connect(gA);
      this.oscB.connect(gB);
      this.oscHarm.connect(gH);
      gA.connect(shaper);
      gB.connect(shaper);
      gH.connect(shaper);
      intakeSrc.connect(intakeBp);
      intakeBp.connect(this.intakeNoiseGain);
      this.intakeNoiseGain.connect(shaper);

      shaper.connect(hp);
      hp.connect(this.formant1);
      this.formant1.connect(this.formant2);
      this.formant2.connect(this.engineLowpass);
      this.engineLowpass.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.oscA.start();
      this.oscB.start();
      this.oscHarm.start();
      intakeSrc.start();

      // 2. High-Speed Wet Asphalt & Wind Rush Layer
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.pinkBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 620;
      this.windFilter.Q.value = 0.7;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.ctx.destination);
      windSrc.start();

      // 3. Nitrous / Turbo Spool Whoosh Layer
      const nosSrc = this.ctx.createBufferSource();
      nosSrc.buffer = this.noiseBuffer;
      nosSrc.loop = true;
      this.nosFilter = this.ctx.createBiquadFilter();
      this.nosFilter.type = 'bandpass';
      this.nosFilter.frequency.value = 2300;
      this.nosFilter.Q.value = 2.6;
      this.nosGain = this.ctx.createGain();
      this.nosGain.gain.value = 0.0;
      nosSrc.connect(this.nosFilter);
      this.nosFilter.connect(this.nosGain);
      this.nosGain.connect(this.ctx.destination);
      nosSrc.start();

      // 4. Dual-Band Harmonic Tire Screech (howling rubber on wet asphalt)
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuffer;
      screechSrc.loop = true;
      this.screechFilter1 = this.ctx.createBiquadFilter();
      this.screechFilter1.type = 'bandpass';
      this.screechFilter1.frequency.value = 1320;
      this.screechFilter1.Q.value = 7.5;
      this.screechFilter2 = this.ctx.createBiquadFilter();
      this.screechFilter2.type = 'bandpass';
      this.screechFilter2.frequency.value = 2120;
      this.screechFilter2.Q.value = 9.0;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;

      screechSrc.connect(this.screechFilter1);
      screechSrc.connect(this.screechFilter2);
      this.screechFilter1.connect(this.screechGain);
      this.screechFilter2.connect(this.screechGain);
      this.screechGain.connect(this.ctx.destination);
      screechSrc.start();

      this.started = true;
    } catch {
      this.started = false;
    }
  }

  // Turbo BOV flutter + subtle exhaust pop on upshifts or high-RPM throttle lift
  playShiftBov(intensity = 0.8) {
    if (!this.started || !this.ctx || !soundEnabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBovTime < 0.24) return;
    this.lastBovTime = now;

    // Rapid 3-pulse flutter ("stututu") + short exhaust crackle
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.17);
    bp.Q.value = 4.0;

    const gain = this.ctx.createGain();
    const peak = 0.036 * clamp(intensity, 0.3, 1.0);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.linearRampToValueAtTime(peak * 0.25, now + 0.055);
    gain.gain.linearRampToValueAtTime(peak * 0.72, now + 0.085);
    gain.gain.linearRampToValueAtTime(peak * 0.18, now + 0.125);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now, Math.random() * 1.1, 0.19);
  }

  playImpact(impactSpeed, isCarToCar = true) {
    if (!this.started || !this.ctx || !soundEnabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.11) return;
    this.lastImpactTime = now;

    const strength = clamp(impactSpeed / 22, 0.18, 1.0);

    // Crisp mid-band body knock (high-passed so it never booms)
    const knockOsc = this.ctx.createOscillator();
    const knockGain = this.ctx.createGain();
    const knockHp = this.ctx.createBiquadFilter();
    knockHp.type = 'highpass';
    knockHp.frequency.value = 175;

    knockOsc.type = 'triangle';
    knockOsc.frequency.setValueAtTime(isCarToCar ? 330 : 280, now);
    knockOsc.frequency.exponentialRampToValueAtTime(140, now + 0.085);

    knockGain.gain.setValueAtTime(0.085 * strength, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);

    knockOsc.connect(knockHp);
    knockHp.connect(knockGain);
    knockGain.connect(this.ctx.destination);
    knockOsc.start(now);
    knockOsc.stop(now + 0.1);

    // Metallic crunch / bumper spark scrape burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isCarToCar ? 1150 : 1750;
      bp.Q.value = 1.9;

      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.095 * strength, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(now, Math.random() * 1.2, 0.13);
    }
  }

  update(rpmNorm, gear, speedNorm, throttle, driftIntensity, boostActive, active) {
    if (!this.started || !this.ctx) return;
    if (this.ctx.state === 'suspended' && active && soundEnabled) {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    if (!active || !soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.nosGain.gain.setTargetAtTime(0, now, 0.06);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    // Trigger shift dip + turbo BOV flutter on upshift or high-RPM throttle lift
    if (gear > this.lastGear && speedNorm > 0.12) {
      this.shiftCutUntil = now + 0.075;
      this.playShiftBov(0.85);
    } else if (this.wasThrottle && !throttle && rpmNorm > 0.62 && speedNorm > 0.28) {
      this.playShiftBov(0.65);
    }
    this.lastGear = gear;
    this.wasThrottle = throttle;

    const inShiftCut = now < this.shiftCutUntil;
    const boostPitch = boostActive ? 1.12 : 1.0;

    // Warm 4-cylinder firing frequency with subtle detuned twin-saw chorus
    const baseFreq = (76 + rpmNorm * 168 + speedNorm * 16 + (throttle ? 8 : 0)) * boostPitch;
    this.oscA.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.oscB.frequency.setTargetAtTime(baseFreq * 1.0055, now, 0.04);
    this.oscHarm.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.04);

    // Dynamic formants & air-intake grit breathe with throttle and RPM
    this.formant1.frequency.setTargetAtTime(480 + rpmNorm * 420, now, 0.06);
    this.formant2.frequency.setTargetAtTime(1250 + rpmNorm * 950, now, 0.06);
    this.engineLowpass.frequency.setTargetAtTime((throttle ? 2100 : 1350) + rpmNorm * 1450, now, 0.055);
    this.intakeNoiseGain.gain.setTargetAtTime(throttle ? 0.14 + rpmNorm * 0.2 : 0.07, now, 0.05);

    const engVol = inShiftCut
      ? 0.008
      : 0.022 + rpmNorm * 0.024 + (throttle ? 0.011 : 0) + (boostActive ? 0.008 : 0);
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.045);

    // Speed-proportional road/wind rush
    const windVol = clamp(speedNorm * speedNorm * 0.036, 0, 0.036);
    this.windFilter.frequency.setTargetAtTime(420 + speedNorm * 780, now, 0.08);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.08);

    // Nitrous / boost turbo spool jet
    this.nosFilter.frequency.setTargetAtTime(1950 + rpmNorm * 1250, now, 0.05);
    this.nosGain.gain.setTargetAtTime(boostActive ? 0.048 : 0.0, now, 0.06);

    // Dual-band wet-asphalt tire screech
    const screechVol = Math.min(0.034, driftIntensity * 0.032);
    this.screechFilter1.frequency.setTargetAtTime(1240 + driftIntensity * 420, now, 0.05);
    this.screechFilter2.frequency.setTargetAtTime(1980 + driftIntensity * 620, now, 0.05);
    this.screechGain.gain.setTargetAtTime(screechVol, now, 0.045);
  }
}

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

// ---- Procedural Textures & NFS Reflection Map ----
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep rain-wet midnight asphalt base
  ctx.fillStyle = '#151923';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark wet-sheen tire tracks & damp patches
  const trackGrad = ctx.createLinearGradient(0, 0, 512, 0);
  trackGrad.addColorStop(0.0, 'rgba(10,14,22,0.55)');
  trackGrad.addColorStop(0.24, 'rgba(30,42,64,0.22)');
  trackGrad.addColorStop(0.5, 'rgba(12,16,26,0.45)');
  trackGrad.addColorStop(0.76, 'rgba(30,42,64,0.22)');
  trackGrad.addColorStop(1.0, 'rgba(10,14,22,0.55)');
  ctx.fillStyle = trackGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt aggregate grain
  for (let i = 0; i < 7500; i++) {
    const shade = 18 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 9})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Drainage gutter strips on far edges (classic Initial D gutter!)
  ctx.fillStyle = '#2d3444';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(490, 0, 22, 512);

  // Crisp bright white reflective outer road lines
  ctx.fillStyle = '#eef4ff';
  ctx.fillRect(28, 0, 10, 512);
  ctx.fillRect(474, 0, 10, 512);

  // Glowing amber-gold dashed touge center line
  ctx.fillStyle = '#ffbe26';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(251, y, 10, 54);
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
  // Base wet sheen roughness (~0.48) with slick glossy puddle patches (~0.14)
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 24; i++) {
    const px = 28 + Math.random() * 200;
    const py = Math.random() * 256;
    const rx = 16 + Math.random() * 44;
    const ry = 22 + Math.random() * 58;
    const grad = ctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    grad.addColorStop(0.0, 'rgba(34,34,34,0.85)');
    grad.addColorStop(0.6, 'rgba(60,60,60,0.45)');
    grad.addColorStop(1.0, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBannerTexture(label = 'MT. AKINA  •  MIDNIGHT TOUGE') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0, '#090e1d');
  bg.addColorStop(0.5, '#131d38');
  bg.addColorStop(1, '#090e1d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 192);

  // Neon cyan & amber accent bars
  ctx.fillStyle = '#38e8ff';
  ctx.fillRect(0, 24, 1024, 5);
  ctx.fillStyle = '#ffae00';
  ctx.fillRect(0, 163, 1024, 5);

  // Checkered strips top & bottom
  const sq = 24;
  for (let x = 0; x < 1024; x += sq) {
    const even = (x / sq) % 2 === 0;
    ctx.fillStyle = even ? '#ffffff' : '#090e1d';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = even ? '#090e1d' : '#ffffff';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  ctx.shadowColor = '#38e8ff';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 512, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090e1c';
  ctx.fillRect(0, 0, 128, 128);

  // Glowing NFS neon barrier frame + bright chevron
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 118, 118);

  ctx.shadowColor = '#ffae00';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = '#ffbe1a';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(32, 22);
  ctx.lineTo(88, 64);
  ctx.lineTo(32, 106);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (theme === 'day') {
    // Crisp Hakone / Akina sunlit azure mountain sky
    grad.addColorStop(0.0, '#1355b8');
    grad.addColorStop(0.32, '#3d8be0');
    grad.addColorStop(0.62, '#86c5f7');
    grad.addColorStop(0.78, '#cbe7ff');
    grad.addColorStop(0.86, '#e6f3fc');
    grad.addColorStop(1.0, '#8ba8b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Soft bright alpine cumulus clouds
    for (let i = 0; i < 28; i++) {
      const x = (i * 53) % 512;
      const y = 95 + ((i * 29) % 72);
      const rx = 38 + ((i * 19) % 68);
      const g = ctx.createRadialGradient(x, y, 4, x, y, rx);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      g.addColorStop(0.55, 'rgba(242, 249, 255, 0.34)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rx, y - 28, rx * 2, 56);
    }
  } else if (theme === 'sunset') {
    // Golden-hour Japanese touge dusk sky
    grad.addColorStop(0.0, '#151236');
    grad.addColorStop(0.34, '#472252');
    grad.addColorStop(0.58, '#b53f46');
    grad.addColorStop(0.74, '#f07b38');
    grad.addColorStop(0.84, '#ffc668');
    grad.addColorStop(1.0, '#2b1926');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    for (let i = 0; i < 20; i++) {
      const x = (i * 61) % 512;
      const y = 132 + ((i * 23) % 56);
      const rx = 45 + ((i * 17) % 85);
      const g = ctx.createRadialGradient(x, y, 3, x, y, rx);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(255, 198, 108, 0.42)' : 'rgba(255, 104, 88, 0.32)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rx, y - 24, rx * 2, 48);
    }
  } else {
    // Deep Initial D midnight canyon sky
    grad.addColorStop(0.0, '#030611');
    grad.addColorStop(0.38, '#081228');
    grad.addColorStop(0.62, '#132145');
    grad.addColorStop(0.76, '#26254a');
    grad.addColorStop(0.84, '#362742');
    grad.addColorStop(1.0, '#070a14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    for (let i = 0; i < 18; i++) {
      const x = (i * 59) % 512;
      const y = 148 + ((i * 17) % 44);
      const rx = 40 + ((i * 29) % 85);
      const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
      const col = i % 2 === 0 ? 'rgba(56, 200, 255, 0.10)' : 'rgba(255, 166, 76, 0.11)';
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rx, y - 24, rx * 2, 48);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Theme-matched procedural reflection map so clearcoat paint & glass gleam realistically in Day, Sunset, and Night!
function createThemeEnvMap(renderer, theme = 'night') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (theme === 'day') {
    grad.addColorStop(0.0, '#2a76dc');
    grad.addColorStop(0.42, '#9ed4ff');
    grad.addColorStop(0.51, '#ffffff');
    grad.addColorStop(0.58, '#66886e');
    grad.addColorStop(0.76, '#39464d');
    grad.addColorStop(1.0, '#222830');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255, 255, 245, 0.95)';
    ctx.beginPath();
    ctx.arc(380, 66, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme === 'sunset') {
    grad.addColorStop(0.0, '#261b4a');
    grad.addColorStop(0.42, '#c85442');
    grad.addColorStop(0.51, '#ffcf78');
    grad.addColorStop(0.58, '#5a3240');
    grad.addColorStop(0.76, '#231a26');
    grad.addColorStop(1.0, '#120d16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(255, 218, 132, 0.92)';
    ctx.beginPath();
    ctx.arc(360, 110, 30, 0, Math.PI * 2);
    ctx.fill();
  } else {
    grad.addColorStop(0.0, '#09142c');
    grad.addColorStop(0.42, '#1d3c72');
    grad.addColorStop(0.51, '#6ad4ff');
    grad.addColorStop(0.57, '#2b4776');
    grad.addColorStop(0.72, '#111828');
    grad.addColorStop(1.0, '#060912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(225, 240, 255, 0.92)';
    for (let x = 28; x < 512; x += 64) {
      ctx.fillRect(x, 62, 18, 7);
      ctx.fillRect(x + 26, 94, 22, 4);
    }
    ctx.fillStyle = 'rgba(110, 228, 255, 0.78)';
    for (let x = 12; x < 512; x += 96) {
      ctx.fillRect(x, 118, 30, 4);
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

// ---- 3D Structured Mountain Environment Builder (Central Mountain Massif + Uphill/Downhill Loop + Themes) ----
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

  scene.background = new THREE.Color(0x060b18);
  const fog = new THREE.FogExp2(0x080f22, 0.00125);
  scene.fog = fog;

  const skyMat = new THREE.MeshBasicMaterial({ map: skyTextures.night, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 22), skyMat);
  skyDome.position.set(cx, 60, cz);
  scene.add(skyDome);

  // Dynamic Scene Lights
  const hemi = new THREE.HemisphereLight(0x7aa4f0, 0x162028, 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xd8e8ff, 1.25);
  keyLight.position.set(cx + 340, 460, cz - 280);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffcb88, 0.72);
  rimLight.position.set(cx - 280, 260, cz + 320);
  scene.add(rimLight);

  // Moon & Halo (Night) + Sun & Halo (Day / Sunset)
  const moonGroup = new THREE.Group();
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(34, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xf2f7ff, fog: false })
  );
  moonMesh.position.set(cx + 760, 590, cz - 540);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createLampHaloTexture('rgba(200,232,255,0.55)', 'rgba(90,165,255,0.18)'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    })
  );
  moonHalo.position.copy(moonMesh.position);
  moonHalo.scale.set(240, 240, 1);
  moonGroup.add(moonMesh, moonHalo);
  scene.add(moonGroup);

  const sunGroup = new THREE.Group();
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff4cf, fog: false });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(48, 22, 22), sunMat);
  sunMesh.position.set(cx + 820, 620, cz + 680);
  const sunHaloMat = new THREE.SpriteMaterial({
    map: createLampHaloTexture('rgba(255,235,175,0.75)', 'rgba(255,170,80,0.22)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.position.copy(sunMesh.position);
  sunHalo.scale.set(360, 360, 1);
  sunGroup.add(sunMesh, sunHalo);
  scene.add(sunGroup);

  // Starfield (Night only)
  const starPos = [];
  for (let i = 0; i < 850; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 1850;
    starPos.push(
      cx + r * Math.cos(theta) * Math.cos(phi),
      190 + r * Math.sin(phi),
      cz + r * Math.sin(theta) * Math.cos(phi)
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xdbe9ff, size: 2.3, fog: false })
  );
  scene.add(stars);

  // Twinkling Valley City Lights (Night & Sunset)
  const cityPos = [];
  const cityCols = [];
  const palette = [
    new THREE.Color(0xffbd59),
    new THREE.Color(0x52dcff),
    new THREE.Color(0xff6b8b),
    new THREE.Color(0xffe6b3),
  ];
  for (let i = 0; i < 950; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 560 + Math.random() * 1050;
    cityPos.push(cx + Math.cos(angle) * dist, -20 + Math.random() * 6, cz + Math.sin(angle) * dist);
    const col = palette[i % palette.length];
    cityCols.push(col.r, col.g, col.b);
  }
  const cityGeo = new THREE.BufferGeometry();
  cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
  cityGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityCols, 3));
  const cityLights = new THREE.Points(
    cityGeo,
    new THREE.PointsMaterial({ size: 5.2, vertexColors: true, transparent: true, opacity: 0.88, fog: false })
  );
  scene.add(cityLights);

  // ---- Structured Japanese Mountain Terrain (Central Mountain Peak + Volcanic Range + Lake Ashi Basin) ----
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x0a1416 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5800, 5800), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -26, cz);
  scene.add(ground);

  // Scenic Lake Ashi / Mountain Valley Lake shimmering on the far side of the valley
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x0c243c,
    roughness: 0.16,
    metalness: 0.55,
    envMapIntensity: 1.4,
  });
  const lake = new THREE.Mesh(new THREE.CircleGeometry(680, 32), lakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(cx + 880, -24.5, cz + 720);
  scene.add(lake);

  // Organically sculpted Japanese volcanic mountain massif (multi-ridge rounded slopes, no sharp triangles!)
  const createMountainGeometry = (radius, height, seed = 1, isVolcano = false) => {
    const radialSegs = 22;
    const heightSegs = 10;
    const geo = new THREE.CylinderGeometry(isVolcano ? radius * 0.10 : radius * 0.06, radius, height, radialSegs, heightSegs, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const t = (vy + height * 0.5) / height; // 0 at base, 1 at summit
      const ang = Math.atan2(vz, vx);
      const r = Math.hypot(vx, vz);
      // Natural concave Japanese volcano / mountain bell curve + gentle organic ridges
      const ridge =
        1.0 +
        0.13 * Math.sin(ang * 3 + seed * 1.7) * (1 - t * 0.55) +
        0.07 * Math.cos(ang * 5 - seed * 2.3) * (1 - t * 0.4);
      const bell = isVolcano
        ? Math.pow(1 - t * 0.88, 1.32)
        : Math.pow(1 - t * 0.92, 0.82);
      const targetR = r > 0.001 ? radius * bell * ridge : 0;
      const scale = r > 0.001 ? targetR / r : 1;
      // Gently crown summit so it looks like a natural mountain crest
      const summitSoft = t > 0.95 ? -height * 0.025 * (isVolcano ? 1.2 : 0.6) : 0;
      pos.setXYZ(i, vx * scale, vy + summitSoft, vz * scale);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const mountainMat = new THREE.MeshLambertMaterial({ color: 0x10221e, flatShading: true });
  const mountainRockMat = new THREE.MeshLambertMaterial({ color: 0x1b242c, flatShading: true });
  const snowCapMat = new THREE.MeshLambertMaterial({ color: 0x9cb4c8, flatShading: true });

  const centralMassif = [
    // Main Akina / Hakone central forested mountain massif rising inside the loop!
    { x: 5, y: 74, z: 650, r: 225, h: 215, seed: 1.2, mat: mountainMat },
    { x: -24, y: 58, z: 860, r: 190, h: 175, seed: 2.5, mat: mountainRockMat },
    { x: 48, y: 48, z: 455, r: 185, h: 155, seed: 3.8, mat: mountainMat },
    { x: -38, y: 38, z: 325, r: 155, h: 128, seed: 4.9, mat: mountainMat },
    // Distant iconic Mt. Fuji snow-capped volcanic cone + surrounding Hakone/Haruna ridge range
    { x: cx - 920, y: 145, z: cz + 780, r: 580, h: 410, seed: 0.7, mat: mountainRockMat, snow: true },
    { x: cx - 780, y: 88, z: 120, r: 380, h: 255, seed: 5.4, mat: mountainMat },
    { x: cx + 840, y: 96, z: 180, r: 400, h: 270, seed: 6.1, mat: mountainMat },
    { x: cx + 920, y: 105, z: 1080, r: 420, h: 285, seed: 7.3, mat: mountainMat },
    { x: cx - 120, y: 110, z: 1820, r: 470, h: 305, seed: 8.2, mat: mountainMat },
    { x: cx + 180, y: 82, z: -640, r: 420, h: 245, seed: 9.0, mat: mountainMat },
  ];

  for (const m of centralMassif) {
    const peak = new THREE.Mesh(createMountainGeometry(m.r, m.h, m.seed, Boolean(m.snow)), m.mat);
    peak.position.set(m.x, m.y, m.z);
    scene.add(peak);
    if (m.snow) {
      // Iconic Mt. Fuji snow cap cleanly crowning the upper volcanic slope!
      const cap = new THREE.Mesh(createMountainGeometry(m.r * 0.46, m.h * 0.37, m.seed, true), snowCapMat);
      cap.position.set(m.x, m.y + m.h * 0.335, m.z);
      scene.add(cap);
    }
  }

  // ---- Build Continuous Closed-Loop Road Ribbon + Mountain Embankments + Guardrails ----
  const pts = track.basePoints;
  const n = pts.length;
  const isLoop = track.isLoop;
  const halfW = track.halfWidth;
  const segCount = isLoop ? n : n - 1;

  const roadPositions = [];
  const roadUVs = [];
  const roadIndices = [];

  const bankPositions = [];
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

    // Steep terraced mountain embankment skirts connecting road cleanly into the hillside
    const outerL = halfW + 28;
    const outerR = halfW + 28;
    bankPositions.push(lx, p.y - 0.06, lz);
    bankPositions.push(p.x - r.x * outerL, p.y - 26.0, p.z - r.z * outerL);
    bankPositions.push(rx, p.y - 0.06, rz);
    bankPositions.push(p.x + r.x * outerR, p.y - 26.0, p.z + r.z * outerR);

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
    roughness: 0.44,
    metalness: 0.24,
    envMapIntensity: 1.15,
  });
  scene.add(new THREE.Mesh(roadGeo, roadMat));

  const bankGeo = new THREE.BufferGeometry();
  bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  bankGeo.setIndex(bankIndices);
  bankGeo.computeVertexNormals();
  const bankMat = new THREE.MeshLambertMaterial({ color: 0x0f1f1c, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(bankGeo, bankMat));

  // Guardrails
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xc8d4e8,
    metalness: 0.72,
    roughness: 0.26,
    envMapIntensity: 1.2,
  });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6f7b8f });
  const postGeo = new THREE.BoxGeometry(0.22, 1.0, 0.22);

  for (const railList of [leftRailPts, rightRailPts]) {
    const curve = new THREE.CatmullRomCurve3(railList, isLoop);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.16, 6, isLoop), railMat);
    scene.add(tube);
  }

  // Posts, Curbs, Chevrons, Streetlights (toggleable for Day vs Night!), and Alpine Pine Trees
  const postPositions = [];
  const curbRedMat = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
  const curbWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
  const curbGeo = new THREE.BoxGeometry(0.95, 0.18, 3.6);

  const chevronTex = createChevronTexture();
  const chevronMat = new THREE.MeshBasicMaterial({ map: chevronTex });
  const chevronGeo = new THREE.BoxGeometry(2.2, 1.5, 0.18);

  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x455066, metalness: 0.6, roughness: 0.35 });
  const armGeo = new THREE.BoxGeometry(2.1, 0.14, 0.14);
  const lampHeadGeo = new THREE.SphereGeometry(0.36, 8, 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffe09c });

  const lampHaloMat = new THREE.SpriteMaterial({
    map: createLampHaloTexture('rgba(255,222,145,0.85)', 'rgba(255,165,55,0.28)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const roadLampPoolGeo = new THREE.PlaneGeometry(15.5, 15.5);
  roadLampPoolGeo.rotateX(-Math.PI / 2);
  const roadLampPoolMat = new THREE.MeshBasicMaterial({
    map: createLampHaloTexture('rgba(255,214,132,0.34)', 'rgba(255,156,56,0.12)'),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const nightLampsGroup = new THREE.Group();
  scene.add(nightLampsGroup);

  const treeTrunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6);
  const treeTrunkMat = new THREE.MeshLambertMaterial({ color: 0x35251a });
  const treeConeGeo = new THREE.ConeGeometry(3.4, 9.5, 7);
  const treeConeMat = new THREE.MeshLambertMaterial({ color: 0x0f2d22 });

  const treesToPlace = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const r = track.getRight(p);
    const heading = Math.atan2(p.tx, p.tz);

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
      scene.add(curbMesh);

      if (i % 4 === 0 && absCurv > 0.018) {
        const outSign = -innerSign;
        const sw = halfW + 1.8;
        const sign = new THREE.Mesh(chevronGeo, chevronMat);
        sign.position.set(p.x + r.x * sw * outSign, p.y + 2.1, p.z + r.z * sw * outSign);
        sign.lookAt(p.x - p.tx * 15, p.y + 2.1, p.z - p.tz * 15);
        scene.add(sign);
      }
    }

    if (i % 12 === 0) {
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
      halo.scale.set(5.4, 5.4, 1);
      nightLampsGroup.add(halo);

      const roadPool = new THREE.Mesh(roadLampPoolGeo, roadLampPoolMat);
      roadPool.position.set(p.x + r.x * (halfW - 3.6) * side, p.y + 0.065, p.z + r.z * (halfW - 3.6) * side);
      nightLampsGroup.add(roadPool);
    }

    // Alpine pine trees flanking the mountain slopes
    if (i % 3 === 0) {
      for (const side of [-1, 1]) {
        const offset = halfW + 7.5 + ((i * 17 + (side > 0 ? 9 : 3)) % 14);
        const tx = p.x + r.x * offset * side;
        const tz = p.z + r.z * offset * side;
        const ty = p.y - 2.4 - ((offset - halfW) * 0.45);
        treesToPlace.push([tx, ty, tz, 0.85 + ((i * 7) % 5) * 0.14]);
      }
    }
  }

  const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const dummy = new THREE.Object3D();
  postPositions.forEach((pos, idx) => {
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(postInst);

  const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treesToPlace.length);
  const coneInst = new THREE.InstancedMesh(treeConeGeo, treeConeMat, treesToPlace.length);
  treesToPlace.forEach(([x, y, z, s], idx) => {
    dummy.position.set(x, y + 1.5 * s, z);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(x, y + 6.4 * s, z);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    coneInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(trunkInst);
  scene.add(coneInst);

  // ---- Start/Finish Gantry (Valley) & Mountain Summit Crest Arch (+118m) ----
  const pillarGeo = new THREE.BoxGeometry(0.9, 9.5, 0.9);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x303a4f, metalness: 0.65, roughness: 0.3 });

  const createGantry = (pt, label, neonHex) => {
    const gantry = new THREE.Group();
    gantry.position.set(pt.x, pt.y, pt.z);
    gantry.rotation.y = Math.atan2(pt.tx, pt.tz);

    const neonMat = new THREE.MeshBasicMaterial({ color: neonHex });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfW - 0.8, 4.75, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(halfW + 0.8, 4.75, 0);

    const leftNeon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 8.8, 0.16), neonMat);
    leftNeon.position.set(-halfW - 0.3, 4.5, 0.42);
    const rightNeon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 8.8, 0.16), neonMat);
    rightNeon.position.set(halfW + 0.3, 4.5, 0.42);
    gantry.add(leftPillar, rightPillar, leftNeon, rightNeon);

    const bannerMat = new THREE.MeshBasicMaterial({ map: createBannerTexture(label) });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(track.roadWidth + 2.5, 2.5, 0.6), bannerMat);
    banner.position.set(0, 8.6, 0);
    gantry.add(banner);

    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(track.roadWidth - 1.2, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.08, 0);
    gantry.add(strip);

    scene.add(gantry);
    return { bannerMat, neonMat };
  };

  const startGantry = createGantry(pts[0], 'MT. AKINA  •  UPHILL & DOWNHILL', 0x38e8ff);
  // Summit Crest Gantry at highest elevation point (+118m!)
  let summitIdx = 0;
  for (let i = 1; i < n; i++) {
    if (pts[i].y > pts[summitIdx].y) summitIdx = i;
  }
  const summitGantry = createGantry(pts[summitIdx], 'SUMMIT CREST  •  118M ELEVATION', 0xffae00);

  let baseFogDensity = 0.00125;
  let baseFogColor = new THREE.Color(0x080f22);

  return {
    applyTheme(theme) {
      const t = theme === 'day' || theme === 'sunset' ? theme : 'night';
      skyMat.map = skyTextures[t];
      skyMat.needsUpdate = true;
      scene.environment = envMaps[t];

      if (t === 'day') {
        baseFogColor.setHex(0xb8d9f4);
        baseFogDensity = 0.00052;
        scene.background.setHex(0x88c4f4);
        hemi.color.setHex(0xd8eeff);
        hemi.groundColor.setHex(0x3f5e42);
        hemi.intensity = 1.48;
        keyLight.color.setHex(0xfff6e0);
        keyLight.intensity = 1.95;
        keyLight.position.set(cx + 420, 560, cz + 280);
        rimLight.color.setHex(0x9bd2ff);
        rimLight.intensity = 0.62;
        groundMat.color.setHex(0x355c3c);
        bankMat.color.setHex(0x3a6441);
        mountainMat.color.setHex(0x3a6342);
        mountainRockMat.color.setHex(0x556270);
        snowCapMat.color.setHex(0xf4f8ff);
        treeConeMat.color.setHex(0x235e34);
        lakeMat.color.setHex(0x1f7ab8);
        roadMat.roughness = 0.90;
        roadMat.metalness = 0.02;
        roadMat.envMapIntensity = 0.16;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0x9aa4b2);
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = false;
        nightLampsGroup.visible = false;
        sunGroup.visible = true;
        sunMat.color.setHex(0xfff8dc);
        sunMesh.position.set(cx + 820, 660, cz + 680);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 1.06;
      } else if (t === 'sunset') {
        baseFogColor.setHex(0x522c3c);
        baseFogDensity = 0.00084;
        scene.background.setHex(0x381d34);
        hemi.color.setHex(0xffb886);
        hemi.groundColor.setHex(0x2a1d28);
        hemi.intensity = 1.25;
        keyLight.color.setHex(0xff9c4a);
        keyLight.intensity = 1.65;
        keyLight.position.set(cx + 520, 220, cz + 480);
        rimLight.color.setHex(0x8876d8);
        rimLight.intensity = 0.72;
        groundMat.color.setHex(0x242226);
        bankMat.color.setHex(0x292a2c);
        mountainMat.color.setHex(0x312a38);
        mountainRockMat.color.setHex(0x423544);
        snowCapMat.color.setHex(0xffd2b0);
        treeConeMat.color.setHex(0x1d3625);
        lakeMat.color.setHex(0x5a3b4c);
        roadMat.roughness = 0.78;
        roadMat.metalness = 0.06;
        roadMat.envMapIntensity = 0.28;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0xffdc96);
        moonGroup.visible = false;
        stars.visible = false;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        sunGroup.visible = true;
        sunMat.color.setHex(0xffb454);
        sunMesh.position.set(cx + 880, 230, cz + 720);
        sunHalo.position.copy(sunMesh.position);
        renderer.toneMappingExposure = 1.12;
      } else {
        baseFogColor.setHex(0x080f22);
        baseFogDensity = 0.00122;
        scene.background.setHex(0x060b18);
        hemi.color.setHex(0x7aa4f0);
        hemi.groundColor.setHex(0x162028);
        hemi.intensity = 1.15;
        keyLight.color.setHex(0xd8e8ff);
        keyLight.intensity = 1.22;
        keyLight.position.set(cx + 260, 420, cz - 320);
        rimLight.color.setHex(0xffcb88);
        rimLight.intensity = 0.68;
        groundMat.color.setHex(0x091318);
        bankMat.color.setHex(0x112020);
        mountainMat.color.setHex(0x122422);
        mountainRockMat.color.setHex(0x1b2530);
        snowCapMat.color.setHex(0x88a4be);
        treeConeMat.color.setHex(0x103024);
        lakeMat.color.setHex(0x0a1c32);
        roadMat.roughness = 0.64;
        roadMat.metalness = 0.12;
        roadMat.envMapIntensity = 0.36;
        roadMat.needsUpdate = true;
        lampMat.color.setHex(0xffe09c);
        moonGroup.visible = true;
        stars.visible = true;
        cityLights.visible = true;
        nightLampsGroup.visible = true;
        sunGroup.visible = false;
        renderer.toneMappingExposure = 1.18;
      }

      fog.color.copy(baseFogColor);
      fog.density = baseFogDensity;
    },

    updateBanners(mode) {
      const isMfg = mode === 'mfg';
      startGantry.bannerMat.map = createBannerTexture(
        isMfg ? 'MFG  •  ODAWARA PIKES PEAK' : 'MT. AKINA  •  UPHILL & DOWNHILL'
      );
      startGantry.bannerMat.needsUpdate = true;
      startGantry.neonMat.color.setHex(isMfg ? 0xff2e44 : 0x38e8ff);

      summitGantry.bannerMat.map = createBannerTexture(
        isMfg ? '⚠  MFG DEATH AREA  •  118M' : 'SUMMIT CREST  •  118M ELEVATION'
      );
      summitGantry.bannerMat.needsUpdate = true;
      summitGantry.neonMat.color.setHex(isMfg ? 0xff2e44 : 0xffae00);
    },

    // Smoothly blend volcanic fog when driving through MF Ghost's Odawara Death Area (Sector 2)!
    updateDeathAreaFog(intensity, dt) {
      const targetDensity = baseFogDensity + intensity * 0.0072;
      fog.density += (targetDensity - fog.density) * (1 - Math.exp(-3.5 * dt));
      const mistCol = skyTheme === 'day' ? 0xdbe6ef : skyTheme === 'sunset' ? 0x8e6b74 : 0x3a485a;
      const targetCol = baseFogColor.clone().lerp(new THREE.Color(mistCol), intensity * 0.72);
      fog.color.lerp(targetCol, 1 - Math.exp(-3.5 * dt));
    },
  };
}

// ---- Visual FX Pool (Drift Smoke, Skid Marks & Metallic Collision Sparks) ----
class DriftEffects {
  constructor(scene) {
    this.smokePool = [];
    this.smokeIdx = 0;
    const smokeGeo = new THREE.DodecahedronGeometry(0.45, 0);
    for (let i = 0; i < 140; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd4e2f8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.smokePool.push({ mesh, mat, life: 0, maxLife: 0.68, vx: 0, vy: 0, vz: 0 });
    }

    // Skid marks pool (flat dark quads placed right on road)
    this.skidPool = [];
    this.skidIdx = 0;
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x06080d,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    for (let i = 0; i < 320; i++) {
      const mesh = new THREE.Mesh(skidGeo, skidMat);
      mesh.visible = false;
      scene.add(mesh);
      this.skidPool.push(mesh);
    }

    // Metallic collision sparks pool (bright golden-orange embers flying off impacts!)
    this.sparkPool = [];
    this.sparkIdx = 0;
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.42);
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xfff0a6 : 0xff9b26,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparkPool.push({ mesh, mat, life: 0, maxLife: 0.36, vx: 0, vy: 0, vz: 0 });
    }
  }

  emitSmoke(x, y, z, vx, vz) {
    const p = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    p.mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.25, z + (Math.random() - 0.5) * 0.35);
    p.mesh.scale.setScalar(0.55);
    p.mesh.visible = true;
    p.life = p.maxLife;
    p.vx = vx * 0.15 + (Math.random() - 0.5) * 1.4;
    p.vy = 1.4 + Math.random() * 1.2;
    p.vz = vz * 0.15 + (Math.random() - 0.5) * 1.4;
  }

  emitSkid(x, y, z, heading) {
    const m = this.skidPool[this.skidIdx];
    this.skidIdx = (this.skidIdx + 1) % this.skidPool.length;
    m.position.set(x, y + 0.08, z);
    m.rotation.y = heading;
    m.visible = true;
  }

  emitSparks(x, y, z, baseVx, baseVz, count = 10) {
    for (let k = 0; k < count; k++) {
      const p = this.sparkPool[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparkPool.length;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.45 + Math.random() * 0.25, z + (Math.random() - 0.5) * 0.4);
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 10;
      p.vx = baseVx * 0.35 + Math.cos(ang) * spd;
      p.vy = 2.4 + Math.random() * 4.8;
      p.vz = baseVz * 0.35 + Math.sin(ang) * spd;
      p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
      p.life = 0.22 + Math.random() * 0.2;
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
      p.mesh.scale.setScalar(0.6 + (1 - ratio) * 2.1);
      p.mat.opacity = ratio * 0.44;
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

    this.visual = createInitialDCar(id, { isPlayer });
    scene.add(this.visual.root);

    // Exact 2D Oriented Bounding Box half-dimensions matching each car's 3D chassis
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
    this.halfL = footprint.halfL;
    this.halfW = footprint.halfW;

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

    const maxLat = this.track.halfWidth - 1.25;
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
            if (typeof audio !== 'undefined') audio.playImpact(vOut, false);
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
      cameraMode = (cameraMode + 1) % 3;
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
    btnCam.addEventListener('click', () => {
      if (raceState === 'racing') cameraMode = (cameraMode + 1) % 3;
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
    OVERLAY_BADGE.textContent = isMfg
      ? 'MF GHOST • ODAWARA PIKES PEAK • GRIP-TO-WEIGHT'
      : 'INITIAL D • MT. AKINA MOUNTAIN CIRCUIT';
  }
  if (OVERLAY_TITLE && raceState !== 'finished') {
    OVERLAY_TITLE.textContent = isMfg ? 'MF GHOST TOUGE' : 'AKINA TOUGE DRIFT';
  }
  if (OVERLAY_SUBTITLE && raceState !== 'finished') {
    OVERLAY_SUBTITLE.innerHTML = isMfg
      ? 'Drive Kanata\'s agile <strong>#86 Toyota GT86</strong> uphill &amp; downhill through the volcanic fog <strong>Death Area</strong> against the Godly Fifteen (#9 GT-R R35, #4 Alpine A110, #12 718 Cayman)!'
      : 'Climb 118m uphill, cross the mountain crest, and plunge down the hairpins in Takumi\'s <strong>AE86 Trueno</strong> on a unified mountain circuit!';
  }
  if (MINIMAP_LABEL) {
    MINIMAP_LABEL.textContent = isMfg ? 'MFG • ODAWARA PIKES PEAK' : 'MT. AKINA • UPHILL & DOWNHILL';
  }
  if (START_BTN) {
    START_BTN.textContent = isMfg ? 'START MFG ROUND 1' : 'IGNITE MOUNTAIN BATTLE';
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
  camPos.set(player.x - fx * 10, player.y + 4.2, player.z - fz * 10);
  camLook.set(player.x + fx * 14, player.y + 1.3, player.z + fz * 14);

  OVERLAY.classList.add('hidden');
  FINISH_SUMMARY.classList.add('hidden');
  HUD.classList.remove('hidden');
}

// Exact 2D Oriented Bounding Box (OBB) SAT test between two cars
function testCarOBB(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // Fast broadphase rejection (max diagonal sum < 5.6m)
  if (dx * dx + dz * dz > 32.0) return null;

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
  const maxLat = track.halfWidth - 1.25;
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
                audio.playImpact(impactSpeed, true);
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

function updateCamera(dt) {
  if (!player) return;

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

  // Decay collision camera shake smoothly
  let shakeX = 0;
  let shakeY = 0;
  if (cameraShake > 0.005) {
    shakeX = (Math.random() - 0.5) * cameraShake * 0.9;
    shakeY = (Math.random() - 0.5) * cameraShake * 0.65;
    cameraShake *= Math.exp(-12 * dt);
  } else {
    cameraShake = 0;
  }

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);

  const slopeSin = Math.sin(-player.roadSlopePitch || 0); // <0 downhill, >0 uphill

  if (cameraMode === 2) {
    // Hood / bumper view aligned to mountain slope
    camera.position.set(player.x + fx * 1.1 + shakeX * 0.4, player.y + 1.58 + shakeY * 0.4, player.z + fz * 1.1);
    camera.lookAt(player.x + fx * 26, player.y + 1.12 + slopeSin * 20, player.z + fz * 26);
    const hoodFov = 70 + (player.nosActive ? 9 : 0);
    camera.fov += (hoodFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
    return;
  }

  // Blend heading & velocity direction so camera swings cinematically into drifts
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

  const distBack = (cameraMode === 1 ? 12.8 : 8.8) + (player.nosActive ? 0.85 : 0);
  const height = cameraMode === 1 ? 5.1 : 3.45;

  // Match road elevation behind & ahead so chase camera shows steep downhill plunges & uphill climbs dramatically!
  const targetCamX = player.x - dirX * distBack;
  const targetCamY = player.y + height - slopeSin * distBack * 0.55;
  const targetCamZ = player.z - dirZ * distBack;

  // Frame-rate-independent exponential damping (butter-smooth at 30, 60, or 120 Hz!)
  const followXZ = 1 - Math.exp(-10.5 * dt);
  const followY = 1 - Math.exp(-8.5 * dt);
  camPos.x += (targetCamX - camPos.x) * followXZ;
  camPos.y += (targetCamY - camPos.y) * followY;
  camPos.z += (targetCamZ - camPos.z) * followXZ;

  const lookTargetX = player.x + dirX * 14;
  const lookTargetY = player.y + 1.2 + slopeSin * 11;
  const lookTargetZ = player.z + dirZ * 14;

  const lookAlpha = 1 - Math.exp(-14.5 * dt);
  camLook.x += (lookTargetX - camLook.x) * lookAlpha;
  camLook.y += (lookTargetY - camLook.y) * (1 - Math.exp(-10 * dt));
  camLook.z += (lookTargetZ - camLook.z) * lookAlpha;

  camera.position.set(camPos.x + shakeX, camPos.y + shakeY, camPos.z);
  camera.lookAt(camLook);

  // Speed-sensitive FOV with dramatic NFS Nitrous surge
  const targetFov = 62 + clamp((player.speed / 60) * 14, 0, 14) + (player.nosActive ? 10 : 0);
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

  // Subtle radar crosshairs
  ctx.strokeStyle = 'rgba(56, 224, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 6);
  ctx.lineTo(w * 0.5, h - 6);
  ctx.moveTo(6, h * 0.5);
  ctx.lineTo(w - 6, h * 0.5);
  ctx.stroke();

  // Subtle sculpted mountain peak silhouette in the heart of the circuit
  const peakX = mapX((minX + maxX) * 0.5);
  const peakY = mapY((minZ + maxZ) * 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(peakX, peakY - 12);
  ctx.lineTo(peakX + 14, peakY + 9);
  ctx.lineTo(peakX - 14, peakY + 9);
  ctx.closePath();
  ctx.fillStyle = 'rgba(130, 175, 220, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 220, 255, 0.34)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // Soft outer track glow around full closed mountain loop
  ctx.beginPath();
  track.points.forEach((p, idx) => {
    const px = mapX(p.x);
    const py = mapY(p.z);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  if (track.isLoop) ctx.closePath();
  ctx.strokeStyle = 'rgba(56, 224, 255, 0.18)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Color-coded 3-sector mountain loop:
  // Sector 1: Amber (Uphill Climb) | Sector 2: Crimson/Gold (Summit Crest / MFG Death Area) | Sector 3: Cyan (Downhill Hairpins)
  const sectorColors = {
    1: '#ffae00',
    2: gameMode === 'mfg' ? '#ff2e44' : '#ffe680',
    3: '#38e8ff',
  };
  const n = track.points.length;
  ctx.lineWidth = 2.6;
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

  // Start/Finish Valley Gate marker
  const pStart = track.points[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(pStart.x) - 5, mapY(pStart.z) - 2.5, 10, 5);
  ctx.strokeStyle = '#090e1a';
  ctx.lineWidth = 1;
  ctx.strokeRect(mapX(pStart.x) - 5, mapY(pStart.z) - 2.5, 10, 5);

  // Draw AI rivals first, then player directional arrow on top
  for (const car of racers) {
    if (car.isPlayer) continue;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.z), 3.8, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (player) {
    const px = mapX(player.x);
    const py = mapY(player.z);
    // Directional radar chevron pointing in car heading
    const screenAngle = Math.atan2(Math.sin(player.heading), Math.cos(player.heading));
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(screenAngle);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fillStyle = gameMode === 'mfg' ? '#ff2e44' : '#38e8ff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

// Need for Speed style glowing circular neon tachometer + curved N2O boost ring
function drawTachometer(rpmNorm, nosPct, nosActive) {
  if (!TACH_CTX || !TACH_CANVAS) return;
  const ctx = TACH_CTX;
  const w = TACH_CANVAS.width;
  const h = TACH_CANVAS.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  ctx.clearRect(0, 0, w, h);

  const startAng = Math.PI * 0.78;
  const sweep = Math.PI * 1.44;
  const endAng = startAng + sweep;
  const rpmAng = startAng + sweep * clamp(rpmNorm, 0.04, 1.0);

  // Outer dial track
  ctx.beginPath();
  ctx.arc(cx, cy, 74, startAng, endAng);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 11;
  ctx.lineCap = 'butt';
  ctx.stroke();

  // Redline warning arc (last 22%)
  ctx.beginPath();
  ctx.arc(cx, cy, 74, startAng + sweep * 0.78, endAng);
  ctx.strokeStyle = 'rgba(255, 42, 75, 0.36)';
  ctx.lineWidth = 11;
  ctx.stroke();

  // Active glowing RPM sweep
  const rpmGrad = ctx.createLinearGradient(16, h - 20, w - 16, 20);
  rpmGrad.addColorStop(0.0, '#1be7ff');
  rpmGrad.addColorStop(0.65, '#ffbe26');
  rpmGrad.addColorStop(1.0, '#ff264c');
  ctx.save();
  ctx.shadowColor = rpmNorm > 0.84 ? '#ff264c' : '#38e8ff';
  ctx.shadowBlur = rpmNorm > 0.84 ? 16 : 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 74, startAng, rpmAng);
  ctx.strokeStyle = rpmGrad;
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.restore();

  // Crisp tick marks (1..9k RPM)
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const a = startAng + sweep * t;
    const isRed = t >= 0.78;
    const r0 = 61;
    const r1 = 68;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = isRed ? '#ff385c' : 'rgba(220, 238, 255, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Sweeping glowing needle tip
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(rpmAng) * 56, cy + Math.sin(rpmAng) * 56);
  ctx.lineTo(cx + Math.cos(rpmAng) * 81, cy + Math.sin(rpmAng) * 81);
  ctx.strokeStyle = rpmNorm > 0.86 ? '#ff4466' : '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Outer curved N2O (Nitrous) arc along the bottom rim
  const nosStart = Math.PI * 0.70;
  const nosEnd = Math.PI * 0.30;
  ctx.beginPath();
  ctx.arc(cx, cy, 85, nosEnd, nosStart);
  ctx.strokeStyle = 'rgba(56, 224, 255, 0.14)';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  if (nosPct > 0.01) {
    ctx.save();
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = nosActive ? 14 : 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 85, nosStart - (nosStart - nosEnd) * clamp(nosPct, 0, 1), nosStart);
    ctx.strokeStyle = nosActive ? '#b8ffff' : '#38e8ff';
    ctx.lineWidth = nosActive ? 5.5 : 4.5;
    ctx.stroke();
    ctx.restore();
  }
}

// Subtle NFS radial motion speed-lines around viewport periphery at high speed / Nitrous
function drawSpeedLines(speedNorm, nosActive) {
  if (!SPEED_CTX || !SPEED_CANVAS) return;
  const w = SPEED_CANVAS.width;
  const h = SPEED_CANVAS.height;
  SPEED_CTX.clearRect(0, 0, w, h);

  const intensity = nosActive ? 1.0 : clamp((speedNorm - 0.72) / 0.28, 0, 0.65);
  if (intensity <= 0.02 || raceState !== 'racing') return;

  const cx = w * 0.5;
  const cy = h * 0.52;
  const maxR = Math.hypot(cx, cy);
  const count = nosActive ? 34 : 18;

  SPEED_CTX.save();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const inner = maxR * (0.46 + Math.random() * 0.22);
    const outer = maxR * (0.88 + Math.random() * 0.2);
    SPEED_CTX.beginPath();
    SPEED_CTX.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    SPEED_CTX.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    SPEED_CTX.strokeStyle = nosActive
      ? `rgba(72, 224, 255, ${(0.12 + Math.random() * 0.2) * intensity})`
      : `rgba(220, 238, 255, ${(0.08 + Math.random() * 0.14) * intensity})`;
    SPEED_CTX.lineWidth = nosActive ? 2.2 : 1.5;
    SPEED_CTX.stroke();
  }
  SPEED_CTX.restore();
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

  // Live Mountain Slope Grade & Gravitational Force Impact readout!
  if (HUD_GRADE && HUD_GRADE_PILL && HUD_GRADE_LBL) {
    const gPct = player.roadGrade || 0;
    const isDown = gPct <= 0.1;
    HUD_GRADE_PILL.classList.toggle('downhill', isDown);
    HUD_GRADE_PILL.classList.toggle('uphill', !isDown);
    const gForce = player.gravForceG || 0;
    const gSign = gForce >= 0 ? '+' : '';
    HUD_GRADE_LBL.textContent = isDown ? `GRAV ⬇ ${gSign}${gForce.toFixed(2)}G` : `GRAV ⬆ ${gSign}${gForce.toFixed(2)}G`;
    const pSign = gPct > 0.05 ? '+' : '';
    HUD_GRADE.innerHTML = `${pSign}${gPct.toFixed(1)}<small>%</small>`;
  }

  // Live Sector Indicator & MF Ghost Odawara Death Area Volcanic Fog Alert
  if (SECTOR_ALERT && SECTOR_ALERT_TAG && SECTOR_ALERT_TEXT) {
    const sec = track.getSector(player.trackIndex);
    const isMfg = gameMode === 'mfg';
    SECTOR_ALERT.classList.remove('hidden');
    if (sec === 1) {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 1';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'HAKONE UPHILL CLIMB' : 'MT. AKINA UPHILL CLIMB';
    } else if (sec === 2) {
      SECTOR_ALERT.classList.toggle('death-area', isMfg);
      SECTOR_ALERT_TAG.textContent = isMfg ? '⚠ DEATH AREA' : 'SECTOR 2';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'VOLCANIC FOG • LOW VISIBILITY' : 'SUMMIT CREST • 118M';
    } else {
      SECTOR_ALERT.classList.remove('death-area');
      SECTOR_ALERT_TAG.textContent = 'SECTOR 3';
      SECTOR_ALERT_TEXT.textContent = isMfg ? 'ODAWARA DOWNHILL PLUNGE' : 'AKINA DOWNHILL HAIRPINS';
    }
  }

  HUD_TIME.textContent = formatTime(raceTime);
  HUD_TOTAL_DRIFT.textContent = Math.floor(player.totalDriftScore).toLocaleString();

  // Speedometer, RPM & circular NFS tachometer
  const { kmh, gear, rpmNorm } = computeGearRpm(player.speed);
  HUD_SPEED.textContent = kmh;
  HUD_GEAR.textContent = gear;
  HUD_RPM.style.width = `${rpmNorm * 100}%`;

  BAR_THROTTLE.style.width = `${player.ctrl.throttle * 100}%`;
  BAR_BRAKE.style.width = `${player.ctrl.brake * 100}%`;
  BAR_DRIFT.style.width = player.ctrl.drift || player.isDrifting ? '100%' : '0%';
  if (BAR_NOS) BAR_NOS.style.width = `${clamp(player.nos, 0, 100)}%`;
  if (NOS_VIGNETTE) NOS_VIGNETTE.classList.toggle('active', Boolean(player.nosActive));

  drawTachometer(rpmNorm, player.nos / 100, player.nosActive);

  if (player.isDrifting || player.driftCombo > 25) {
    const mult = player.driftCombo > 2600 ? 4 : player.driftCombo > 1400 ? 3 : player.driftCombo > 600 ? 2 : 1;
    DRIFT_BANNER.classList.remove('hidden');
    if (DRIFT_MULT) DRIFT_MULT.textContent = `x${mult}`;
    DRIFT_COMBO.textContent = `+${Math.floor(player.driftCombo).toLocaleString()}`;
    DRIFT_ANGLE.textContent = `${Math.round(player.slipAngleDeg)}°`;
  } else {
    DRIFT_BANNER.classList.add('hidden');
  }

  STANDINGS_EL.innerHTML = sorted
    .map((c, i) => {
      const pct = c.finished ? 'FIN' : `${Math.min(99, Math.round((c.trackIndex / Math.max(1, track.n - 1)) * 100))}%`;
      const rightStat = track.isLoop ? `L${Math.min(c.lap, track.totalLaps)}` : pct;
      const dotColor = c.isPlayer ? (gameMode === 'mfg' ? '#ff2e44' : '#38e8ff') : c.color;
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
    if (NOS_VIGNETTE) NOS_VIGNETTE.classList.remove('active');
    const isMfg = gameMode === 'mfg';
    const finalScore = Math.floor(player.totalDriftScore);
    const rawName = DRIVER_INPUT.value.trim() || (isMfg ? 'Kanata' : 'Takumi');
    const seriesTag = isMfg ? 'MFG' : 'ID';
    const driverName = rawName.includes('[') ? rawName : `${rawName} [${seriesTag}]`;
    const modeLabel = isMfg ? 'Odawara Pikes Peak (MF Ghost)' : 'Mt. Akina Mountain Circuit';

    OVERLAY_TITLE.textContent = isMfg ? 'MFG ROUND 1 COMPLETE!' : 'MOUNTAIN CIRCUIT COMPLETE!';
    OVERLAY_SUBTITLE.textContent = `You conquered ${modeLabel} in ${ordinal(pos)} place!`;
    SUM_POS.textContent = ordinal(pos);
    SUM_TIME.textContent = formatTime(player.finishTime);
    SUM_DRIFT.textContent = finalScore.toLocaleString();
    FINISH_SUMMARY.classList.remove('hidden');
    START_BTN.textContent = isMfg ? 'RACE MFG ROUND 1 AGAIN' : 'RACE AKINA AGAIN';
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
    audio.update(rpmNorm, gear, speedNorm, playerInput.throttle > 0 || player.nosActive, driftIntensity, boostActive, true);
    drawSpeedLines(speedNorm, player.nosActive);
  } else {
    if (envCtrl && envCtrl.updateDeathAreaFog) {
      envCtrl.updateDeathAreaFog(0.0, dt);
    }
    audio.update(0, 1, 0, false, 0, false, false);
    drawSpeedLines(0, false);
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

  // Setup Three.js Renderer (ACES Filmic tone mapping + dynamic Day/Sunset/Night PMREM reflections)
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 2800);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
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

  // Initialize default Initial D Mountain Circuit mode & Night sky theme
  setGameMode('initiald', true);

  lastTimestamp = performance.now();
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize game:', err);
  OVERLAY_SUBTITLE.textContent = `Error loading track from server: ${err.message}`;
});
