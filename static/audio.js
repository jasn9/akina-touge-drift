// ============================================================================
// Realistic Physically-Informed Automotive Audio Engine (Web Audio API)
// - AudioWorklet firing-order combustion synth (4A-GE 20V Inline-4 / FA20 Boxer)
// - Synthesized stereo exhaust silencer Convolution (ConvolverNode, normalize=false)
// - Phone & laptop speaker presence tracking EQ (+6 dB @ 580..2350 Hz)
// - Gearshift ignition cut + exhaust pop, overrun decel crackles, downshift blip
// - Realistic rubber tire drift scrub/squeal, wind/road rush, N2O & impact FX
// ============================================================================

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class TougeAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.initializing = false;
    this.engineNode = null;
    this.engineGain = null;
    this.presenceFilter = null;
    this.rolloffFilter = null;
    this.fallbackOscA = null;
    this.fallbackOscB = null;
    this.fallbackGain = null;

    this.windFilter = null;
    this.windGain = null;
    this.nosFilter = null;
    this.nosGain = null;
    this.screechFilter1 = null;
    this.screechFilter2 = null;
    this.screechGain = null;
    this.masterLimiter = null;

    this.noiseBuffer = null;
    this.pinkBuffer = null;
    this.lastGear = 1;
    this.shiftCutTimer = 0;
    this.downshiftBlipTimer = 0;
    this.lastImpactTime = 0;
    this.lastPopTime = 0;
    this.engineProfile = 0; // 0 = AE86 4A-GE, 1 = GT86 FA20 Boxer
    this.smoothedRpm = 1000;
  }

  setEngineProfile(mode) {
    this.engineProfile = mode === 'mfg' ? 1 : 0;
  }

  createSilencerImpulseResponse(ctx) {
    // Physically modeled sport exhaust silencer IR (direct path + pipe half-wave modes + chamber + short diffuse tail)
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.085); // 85 ms resonant pipe & canister memory
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);

    // Exhaust length ~1.95m => fundamental half-wave column mode = 343 / (2 * 1.95) ≈ 88 Hz
    const modes = [
      { f: 88, amp: 0.24, tau: 0.022 },
      { f: 176, amp: 0.19, tau: 0.017 },
      { f: 268, amp: 0.16, tau: 0.014 },
      { f: 495, amp: 0.13, tau: 0.010 },
      { f: 1180, amp: 0.09, tau: 0.0065 }, // Metallic sport tailpipe ring
    ];

    let rng = 987654321;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return (rng / 4294967296) * 2 - 1;
    };

    // Direct exhaust path impulse (slightly offset L/R for realistic twin-tip stereo width)
    L[0] = 0.78;
    R[Math.min(len - 1, Math.floor(sr * 0.00028))] = 0.76;

    let lpL = 0;
    let lpR = 0;
    for (let i = 1; i < len; i++) {
      const t = i / sr;
      let sumL = 0;
      let sumR = 0;
      for (let m = 0; m < modes.length; m++) {
        const md = modes[m];
        const env = Math.exp(-t / md.tau);
        // Scale sinusoidal contribution by 1/tau-normalized energy so no mode booms unexpectedly
        sumL += Math.sin(2 * Math.PI * md.f * t) * md.amp * env * 0.14;
        sumR += Math.sin(2 * Math.PI * (md.f * 1.012) * t + 0.35) * md.amp * env * 0.14;
      }

      // Warm low-passed diffuse canister reflection tail
      const tailEnv = Math.exp(-t / 0.018);
      lpL += (rand() - lpL) * 0.18;
      lpR += (rand() - lpR) * 0.18;
      L[i] += sumL + lpL * tailEnv * 0.09;
      R[i] += sumR + lpR * tailEnv * 0.09;
    }

    // Peak-normalize safely since we disable ConvolverNode auto-normalization!
    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    }
    const norm = 0.85 / peak;
    for (let i = 0; i < len; i++) {
      L[i] *= norm;
      R[i] *= norm;
    }
    return buf;
  }

  async init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    if (this.initializing) return;
    this.initializing = true;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master protective limiter (-3 dBFS) so shifts, pops & crashes stay punchy & distortion-free on phone speakers
    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -4;
    this.masterLimiter.knee.value = 6;
    this.masterLimiter.ratio.value = 12;
    this.masterLimiter.attack.value = 0.002;
    this.masterLimiter.release.value = 0.08;
    this.masterLimiter.connect(ctx.destination);

    // Pre-generate white & pink noise buffers for tire scrub, wind, exhaust pops & impacts
    const sr = ctx.sampleRate;
    this.noiseBuffer = ctx.createBuffer(1, sr * 2, sr);
    const wData = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < wData.length; i++) wData[i] = Math.random() * 2 - 1;

    this.pinkBuffer = ctx.createBuffer(1, sr * 2, sr);
    const pData = this.pinkBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pData.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }

    // ---- Engine Bus: Silencer Convolver -> Speaker Presence EQ -> 6.2 kHz Rolloff -> Engine Gain ----
    const convolver = ctx.createConvolver();
    convolver.normalize = false; // Critical: preserve synthesized IR energy!
    convolver.buffer = this.createSilencerImpulseResponse(ctx);

    const bassWarmth = ctx.createBiquadFilter();
    bassWarmth.type = 'lowshelf';
    bassWarmth.frequency.value = 175;
    bassWarmth.gain.value = 5.5;

    // Mobile & laptop speaker presence peak (+6 dB tracking harmonics in 580..2350 Hz)
    this.presenceFilter = ctx.createBiquadFilter();
    this.presenceFilter.type = 'peaking';
    this.presenceFilter.frequency.value = 920;
    this.presenceFilter.Q.value = 1.6;
    this.presenceFilter.gain.value = 6.2;

    this.rolloffFilter = ctx.createBiquadFilter();
    this.rolloffFilter.type = 'lowpass';
    this.rolloffFilter.frequency.value = 5800;
    this.rolloffFilter.Q.value = 0.7;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    convolver.connect(bassWarmth);
    bassWarmth.connect(this.presenceFilter);
    this.presenceFilter.connect(this.rolloffFilter);
    this.rolloffFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterLimiter);

    // Load physically-informed AudioWorklet engine processor (with graceful fallback)
    let workletLoaded = false;
    if (ctx.audioWorklet && typeof ctx.audioWorklet.addModule === 'function') {
      try {
        await ctx.audioWorklet.addModule('./static/engine-worklet.js');
        this.engineNode = new AudioWorkletNode(ctx, 'touge-engine-processor', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });
        this.engineNode.connect(convolver);
        workletLoaded = true;
      } catch (err) {
        console.warn('AudioWorklet fallback active:', err);
      }
    }

    if (!workletLoaded) {
      // Fallback multi-harmonic waveshaped combustion synth routed through the same silencer IR!
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        const x = (i * 2) / 512 - 1;
        curve[i] = Math.tanh(x * 2.6);
      }
      shaper.curve = curve;

      this.fallbackOscA = ctx.createOscillator();
      this.fallbackOscA.type = 'sawtooth';
      this.fallbackOscB = ctx.createOscillator();
      this.fallbackOscB.type = 'triangle';
      const gA = ctx.createGain();
      gA.gain.value = 0.45;
      const gB = ctx.createGain();
      gB.gain.value = 0.35;

      this.fallbackOscA.connect(gA);
      this.fallbackOscB.connect(gB);
      gA.connect(shaper);
      gB.connect(shaper);
      shaper.connect(convolver);
      this.fallbackOscA.start();
      this.fallbackOscB.start();
    }

    // ---- Aerodynamic Wind & Asphalt Tire Roll ----
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.pinkBuffer;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 260;
    this.windFilter.Q.value = 0.65;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0001;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterLimiter);
    windSrc.start();

    // ---- Nitrous / High-Pressure Induction Roar ----
    const nosSrc = ctx.createBufferSource();
    nosSrc.buffer = this.pinkBuffer;
    nosSrc.loop = true;
    this.nosFilter = ctx.createBiquadFilter();
    this.nosFilter.type = 'bandpass';
    this.nosFilter.frequency.value = 1150;
    this.nosFilter.Q.value = 1.4;
    this.nosGain = ctx.createGain();
    this.nosGain.gain.value = 0.0001;
    nosSrc.connect(this.nosFilter);
    this.nosFilter.connect(this.nosGain);
    this.nosGain.connect(this.masterLimiter);
    nosSrc.start();

    // ---- Realistic Rubber Tire Drift Scrub & Dual-Band Squeal (warm & non-piercing!) ----
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;

    this.screechFilter1 = ctx.createBiquadFilter();
    this.screechFilter1.type = 'bandpass';
    this.screechFilter1.frequency.value = 1050;
    this.screechFilter1.Q.value = 5.5;

    this.screechFilter2 = ctx.createBiquadFilter();
    this.screechFilter2.type = 'bandpass';
    this.screechFilter2.frequency.value = 1780;
    this.screechFilter2.Q.value = 4.2;

    const scrubLow = ctx.createBiquadFilter();
    scrubLow.type = 'bandpass';
    scrubLow.frequency.value = 420;
    scrubLow.Q.value = 1.3;

    const screechG1 = ctx.createGain();
    screechG1.gain.value = 0.55;
    const screechG2 = ctx.createGain();
    screechG2.gain.value = 0.32;
    const scrubG = ctx.createGain();
    scrubG.gain.value = 0.48;

    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0.0001;

    screechSrc.connect(this.screechFilter1);
    screechSrc.connect(this.screechFilter2);
    screechSrc.connect(scrubLow);
    this.screechFilter1.connect(screechG1);
    this.screechFilter2.connect(screechG2);
    scrubLow.connect(scrubG);
    screechG1.connect(this.screechGain);
    screechG2.connect(this.screechGain);
    scrubG.connect(this.screechGain);
    this.screechGain.connect(this.masterLimiter);
    screechSrc.start();

    this.ready = true;
    this.initializing = false;
  }

  playShiftPop(isUpshift = true) {
    if (!this.ctx || !this.ready || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPopTime < 0.14) return;
    this.lastPopTime = now;

    // Authentic exhaust backfire thump + crisp crackle on aggressive upshifts
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isUpshift ? 260 : 180, now);
    bp.frequency.exponentialRampToValueAtTime(85, now + 0.09);
    bp.Q.value = 1.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isUpshift ? 0.28 : 0.16, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterLimiter);
    src.start(now);
    src.stop(now + 0.12);
  }

  playImpact(intensity = 0.5, isCarHit = true, soundEnabled = true) {
    if (!this.ctx || !this.ready || !soundEnabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.12) return;
    this.lastImpactTime = now;

    const power = clamp(intensity / 18, 0.15, 1.0);

    // Solid chassis thud
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(isCarHit ? 115 : 88, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    thudGain.gain.setValueAtTime(0.32 * power, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    thud.connect(thudGain);
    thudGain.connect(this.masterLimiter);
    thud.start(now);
    thud.stop(now + 0.19);

    // Crisp metallic crunch / guardrail scrape
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isCarHit ? 1280 : 880;
    filter.Q.value = 1.3;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.24 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterLimiter);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  update(rpmNorm, gear, speedNorm, throttleActive, driftIntensity, boostActive, active, soundEnabled = true) {
    if (!this.ctx || !this.ready) return;
    const now = this.ctx.currentTime;

    if (!active || !soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.nosGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    // Detect upshift & downshift events for real ignition cut / rev-match blip!
    if (gear > this.lastGear && speedNorm > 0.18) {
      this.shiftCutTimer = 0.075;
      this.playShiftPop(true);
    } else if (gear < this.lastGear && speedNorm > 0.20) {
      this.downshiftBlipTimer = 0.095;
      this.playShiftPop(false);
    }
    this.lastGear = gear;

    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - 0.016);
    if (this.downshiftBlipTimer > 0) this.downshiftBlipTimer = Math.max(0, this.downshiftBlipTimer - 0.016);

    // Map normalized RPM into realistic engine RPM range (AE86: 950..9000 RPM; GT86: 900..7850 RPM)
    const maxRpm = this.engineProfile === 1 ? 7850 : 9000;
    const minRpm = 950;
    let targetRpm = minRpm + clamp(rpmNorm, 0, 1.02) * (maxRpm - minRpm);
    if (this.downshiftBlipTimer > 0) targetRpm = Math.min(maxRpm, targetRpm + 850);
    this.smoothedRpm += (targetRpm - this.smoothedRpm) * 0.28;

    const load = clamp(
      (throttleActive ? 0.85 : 0.08) + (boostActive ? 0.15 : 0) + (this.downshiftBlipTimer > 0 ? 0.45 : 0),
      0.06,
      1.0
    );

    if (this.engineNode) {
      this.engineNode.parameters.get('rpm').setTargetAtTime(this.smoothedRpm, now, 0.025);
      this.engineNode.parameters.get('load').setTargetAtTime(load, now, 0.035);
      this.engineNode.parameters.get('shiftCut').setTargetAtTime(this.shiftCutTimer > 0 ? 1 : 0, now, 0.01);
      this.engineNode.parameters.get('profile').setValueAtTime(this.engineProfile, now);
    } else if (this.fallbackOscA && this.fallbackOscB) {
      const firingHz = (this.smoothedRpm / 60) * 2;
      this.fallbackOscA.frequency.setTargetAtTime(firingHz, now, 0.03);
      this.fallbackOscB.frequency.setTargetAtTime(firingHz * (this.engineProfile === 1 ? 0.5 : 1.5), now, 0.03);
    }

    // Track 5th harmonic presence peak (580..2350 Hz) so mobile & laptop speakers reproduce rich exhaust growl
    const firingHz = (this.smoothedRpm / 60) * 2;
    const presenceHz = clamp(firingHz * 5.2, 580, 2350);
    this.presenceFilter.frequency.setTargetAtTime(presenceHz, now, 0.05);
    this.rolloffFilter.frequency.setTargetAtTime(
      clamp(2600 + load * 2800 + (this.smoothedRpm / maxRpm) * 1400, 2200, 6500),
      now,
      0.06
    );

    const engVol = clamp(0.28 + load * 0.18 + (this.smoothedRpm / maxRpm) * 0.14 + (boostActive ? 0.06 : 0), 0.18, 0.62);
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.04);

    // Realistic wind & tire-on-asphalt road roar
    const spd = clamp(speedNorm, 0, 1.3);
    this.windFilter.frequency.setTargetAtTime(160 + spd * 540, now, 0.08);
    this.windGain.gain.setTargetAtTime(spd > 0.05 ? 0.015 + spd * spd * 0.085 : 0.0001, now, 0.08);

    // High-pressure intake / N2O induction rush
    this.nosFilter.frequency.setTargetAtTime(880 + spd * 1150, now, 0.06);
    this.nosGain.gain.setTargetAtTime(boostActive ? 0.11 : 0.0001, now, 0.06);

    // Realistic rubber tire scrub & squeal (pitch rises gently with slip & speed)
    const driftVol = driftIntensity > 0.04 ? clamp(driftIntensity * 0.16, 0.01, 0.17) : 0.0001;
    this.screechFilter1.frequency.setTargetAtTime(920 + driftIntensity * 340 + spd * 180, now, 0.05);
    this.screechFilter2.frequency.setTargetAtTime(1580 + driftIntensity * 480 + spd * 240, now, 0.05);
    this.screechGain.gain.setTargetAtTime(driftVol, now, 0.045);
  }
}
