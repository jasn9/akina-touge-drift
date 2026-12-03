// ============================================================================
// Project Motor Racing-Inspired Automotive Audio Engine (Web Audio API)
// - AudioWorklet firing-order synth (4A-GE 20V ITB Inline-4 / FA20 Boxer)
//   + Straight-cut sequential gearbox whine + rapid overrun decel pops
// - Dual Convolver architecture:
//     1) Sport exhaust silencer IR (direct + half-wave pipe resonances)
//     2) Dynamic Concrete Tunnel / Cliff-Wall Slapback Reverb (peaks in Rock-Shed!)
// - Sequential dog-box upshift mechanical THUD + flame-pop transient
// - Cockpit vs Chase mic coloration + mobile speaker presence EQ + limiter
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
    this.tunnelSendGain = null;
    this.presenceFilter = null;
    this.rolloffFilter = null;
    this.fallbackOscA = null;
    this.fallbackOscB = null;
    this.fallbackWhineOsc = null;
    this.fallbackWhineGain = null;

    this.windFilter = null;
    this.windGain = null;
    this.nosFilter = null;
    this.nosGain = null;
    this.screechFilter1 = null;
    this.screechFilter2 = null;
    this.screechGain = null;
    this.wetSprayFilter = null;
    this.wetSprayGain = null;
    this.masterLimiter = null;

    this.noiseBuffer = null;
    this.pinkBuffer = null;
    this.lastGear = 1;
    this.shiftCutTimer = 0;
    this.downshiftBlipTimer = 0;
    this.lastImpactTime = 0;
    this.lastPopTime = 0;
    this.lastWhooshTime = 0;
    this.lastCurbTime = 0;
    this.lastOverrunTime = 0;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.engineProfile = 2; // 0 = AE86 4A-GE, 1 = GT86 FA20 Boxer, 2 = Exotic Flat-Plane V8
    this.smoothedRpm = 1000;
  }

  setEngineProfile(mode) {
    this.engineProfile = mode === 'exotic' ? 2 : mode === 'mfg' ? 1 : 0;
  }

  createSilencerImpulseResponse(ctx) {
    // Physically modeled sport exhaust silencer IR (direct path + pipe half-wave modes + canister tail)
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.088);
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);

    const modes = [
      { f: 92, amp: 0.25, tau: 0.022 },
      { f: 184, amp: 0.21, tau: 0.017 },
      { f: 282, amp: 0.17, tau: 0.014 },
      { f: 520, amp: 0.14, tau: 0.010 },
      { f: 1240, amp: 0.11, tau: 0.0068 }, // Raw titanium sport tailpipe ring
    ];

    let rng = 987654321;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return (rng / 4294967296) * 2 - 1;
    };

    L[0] = 0.82;
    R[Math.min(len - 1, Math.floor(sr * 0.00026))] = 0.80;

    let lpL = 0;
    let lpR = 0;
    for (let i = 1; i < len; i++) {
      const t = i / sr;
      let sumL = 0;
      let sumR = 0;
      for (let m = 0; m < modes.length; m++) {
        const md = modes[m];
        const env = Math.exp(-t / md.tau);
        sumL += Math.sin(2 * Math.PI * md.f * t) * md.amp * env * 0.15;
        sumR += Math.sin(2 * Math.PI * (md.f * 1.013) * t + 0.38) * md.amp * env * 0.15;
      }

      const tailEnv = Math.exp(-t / 0.018);
      lpL += (rand() - lpL) * 0.20;
      lpR += (rand() - lpR) * 0.20;
      L[i] += sumL + lpL * tailEnv * 0.09;
      R[i] += sumR + lpR * tailEnv * 0.09;
    }

    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    }
    const norm = 0.88 / peak;
    for (let i = 0; i < len; i++) {
      L[i] *= norm;
      R[i] *= norm;
    }
    return buf;
  }

  createTunnelImpulseResponse(ctx) {
    // Hard concrete Rock-Shed Snow Gallery / Mountain Cliff Slapback Reverb IR (0.24s)
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.24);
    const buf = ctx.createBuffer(2, len, sr);
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);

    // Distinct early concrete ceiling & cliff wall slapback reflections (12ms, 26ms, 43ms, 67ms)
    const taps = [
      { ms: 12, gL: 0.58, gR: 0.42 },
      { ms: 25, gL: 0.36, gR: 0.54 },
      { ms: 41, gL: 0.34, gR: 0.29 },
      { ms: 64, gL: 0.22, gR: 0.26 },
      { ms: 92, gL: 0.16, gR: 0.14 },
    ];
    for (const tp of taps) {
      const idx = Math.min(len - 1, Math.floor((tp.ms / 1000) * sr));
      L[idx] += tp.gL;
      R[idx] += tp.gR;
    }

    let rng = 24681357;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return (rng / 4294967296) * 2 - 1;
    };

    let lpL = 0;
    let lpR = 0;
    for (let i = Math.floor(sr * 0.008); i < len; i++) {
      const t = i / sr;
      const decay = Math.exp(-t / 0.085);
      lpL += (rand() - lpL) * 0.28;
      lpR += (rand() - lpR) * 0.28;
      L[i] += lpL * decay * 0.24;
      R[i] += lpR * decay * 0.24;
    }

    let peak = 0.001;
    for (let i = 0; i < len; i++) {
      peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    }
    const norm = 0.72 / peak;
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

    // Master broadcast-grade protective limiter + comfortable 0.56 output gain for mobile & desktop speakers
    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -3.5;
    this.masterLimiter.knee.value = 5;
    this.masterLimiter.ratio.value = 14;
    this.masterLimiter.attack.value = 0.0018;
    this.masterLimiter.release.value = 0.075;

    this.masterOutputGain = ctx.createGain();
    this.masterOutputGain.gain.value = 0.56;
    this.masterLimiter.connect(this.masterOutputGain);
    this.masterOutputGain.connect(ctx.destination);

    // Pre-generate white & pink noise buffers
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

    // ---- Engine Bus: Silencer Convolver -> Bass Warmth -> Speaker Presence EQ -> Rolloff -> Engine Gain ----
    const convolver = ctx.createConvolver();
    convolver.normalize = false;
    convolver.buffer = this.createSilencerImpulseResponse(ctx);

    const bassWarmth = ctx.createBiquadFilter();
    bassWarmth.type = 'lowshelf';
    bassWarmth.frequency.value = 185;
    bassWarmth.gain.value = 6.2;

    this.presenceFilter = ctx.createBiquadFilter();
    this.presenceFilter.type = 'peaking';
    this.presenceFilter.frequency.value = 980;
    this.presenceFilter.Q.value = 1.45;
    this.presenceFilter.gain.value = 6.8;

    this.rolloffFilter = ctx.createBiquadFilter();
    this.rolloffFilter.type = 'lowpass';
    this.rolloffFilter.frequency.value = 6400;
    this.rolloffFilter.Q.value = 0.72;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    // ---- Parallel Concrete Rock-Shed Tunnel & Cliff Slapback Reverb Bus ----
    const tunnelConvolver = ctx.createConvolver();
    tunnelConvolver.normalize = false;
    tunnelConvolver.buffer = this.createTunnelImpulseResponse(ctx);
    const tunnelFilter = ctx.createBiquadFilter();
    tunnelFilter.type = 'bandpass';
    tunnelFilter.frequency.value = 1150;
    tunnelFilter.Q.value = 0.55;
    this.tunnelSendGain = ctx.createGain();
    this.tunnelSendGain.gain.value = 0.05;

    convolver.connect(bassWarmth);
    bassWarmth.connect(this.presenceFilter);
    this.presenceFilter.connect(this.rolloffFilter);
    this.rolloffFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterLimiter);

    // Send post-EQ engine + shift bangs into dynamic tunnel/cliff slapback reverb!
    this.engineGain.connect(this.tunnelSendGain);
    this.tunnelSendGain.connect(tunnelConvolver);
    tunnelConvolver.connect(tunnelFilter);
    tunnelFilter.connect(this.masterLimiter);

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
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        const x = (i * 2) / 512 - 1;
        curve[i] = Math.tanh(x * 3.0);
      }
      shaper.curve = curve;

      this.fallbackOscA = ctx.createOscillator();
      this.fallbackOscA.type = 'sawtooth';
      this.fallbackOscB = ctx.createOscillator();
      this.fallbackOscB.type = 'triangle';
      const gA = ctx.createGain();
      gA.gain.value = 0.48;
      const gB = ctx.createGain();
      gB.gain.value = 0.36;

      this.fallbackWhineOsc = ctx.createOscillator();
      this.fallbackWhineOsc.type = 'sine';
      this.fallbackWhineGain = ctx.createGain();
      this.fallbackWhineGain.gain.value = 0.0001;

      this.fallbackOscA.connect(gA);
      this.fallbackOscB.connect(gB);
      gA.connect(shaper);
      gB.connect(shaper);
      shaper.connect(convolver);
      this.fallbackWhineOsc.connect(this.fallbackWhineGain);
      this.fallbackWhineGain.connect(this.engineGain);

      this.fallbackOscA.start();
      this.fallbackOscB.start();
      this.fallbackWhineOsc.start();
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

    // ---- High-Pressure Induction / N2O Rush ----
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

    // ---- Realistic Rubber Tire Drift Scrub & Dual-Band Squeal ----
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
    screechG1.gain.value = 0.56;
    const screechG2 = ctx.createGain();
    screechG2.gain.value = 0.32;
    const scrubG = ctx.createGain();
    scrubG.gain.value = 0.50;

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

    // ---- Subtle Distance-Attenuated SCPD Police Interceptor Siren ----
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'triangle';
    sirenOsc.frequency.value = 660;
    const sirenLP = ctx.createBiquadFilter();
    sirenLP.type = 'lowpass';
    sirenLP.frequency.value = 1450;
    this.sirenGain = ctx.createGain();
    this.sirenGain.gain.value = 0.0001;
    sirenOsc.connect(sirenLP);
    sirenLP.connect(this.sirenGain);
    this.sirenGain.connect(this.masterLimiter);
    sirenOsc.start();
    this.sirenOsc = sirenOsc;

    // ---- Damp / After-Rain Tire Water-Spray Hiss Layer ----
    const wetSrc = ctx.createBufferSource();
    wetSrc.buffer = this.pinkBuffer;
    wetSrc.loop = true;
    this.wetSprayFilter = ctx.createBiquadFilter();
    this.wetSprayFilter.type = 'bandpass';
    this.wetSprayFilter.frequency.value = 1850;
    this.wetSprayFilter.Q.value = 0.72;
    this.wetSprayGain = ctx.createGain();
    this.wetSprayGain.gain.value = 0.0001;
    wetSrc.connect(this.wetSprayFilter);
    this.wetSprayFilter.connect(this.wetSprayGain);
    this.wetSprayGain.connect(this.masterLimiter);
    wetSrc.start();

    this.ready = true;
    this.initializing = false;
  }

  // Signature NFS high-speed Stereo Doppler air-whoosh when screaming past civilian traffic or rivals!
  playTrafficWhoosh(relSpeed = 40, soundEnabled = true, pan = 0) {
    if (!this.ctx || !this.ready || !soundEnabled || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastWhooshTime < 0.22) return;
    this.lastWhooshTime = now;

    const intensity = clamp(relSpeed / 65, 0.35, 1.0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.65;
    bp.frequency.setValueAtTime(1520 * intensity + 460, now);
    bp.frequency.exponentialRampToValueAtTime(165, now + 0.34);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    src.connect(bp);
    bp.connect(g);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -0.85, 0.85), now);
      g.connect(panner);
      panner.connect(this.masterLimiter);
    } else {
      g.connect(this.masterLimiter);
    }
    src.start(now);
    src.stop(now + 0.38);
  }

  // Tactile rhythmic rumble-strip thump when tires clip painted mountain apex curbs!
  playCurbRumble(speedNorm = 0.5, soundEnabled = true) {
    if (!this.ctx || !this.ready || !soundEnabled) return;
    const now = this.ctx.currentTime;
    const interval = clamp(0.115 - speedNorm * 0.055, 0.052, 0.12);
    if (now - this.lastCurbTime < interval) return;
    this.lastCurbTime = now;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(68 + speedNorm * 22, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.042);

    const g = this.ctx.createGain();
    const vol = clamp(0.06 + speedNorm * 0.08, 0.05, 0.14);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    osc.connect(g);
    g.connect(this.masterLimiter);
    osc.start(now);
    osc.stop(now + 0.052);
  }

  // Crisp subtle exhaust overrun burble/pop on off-throttle decel into hairpins!
  playOverrunPop(intensity = 0.65, soundEnabled = true) {
    if (!this.ctx || !this.ready || !soundEnabled || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastOverrunTime < 0.095) return;
    this.lastOverrunTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240 + Math.random() * 110, now);
    bp.frequency.exponentialRampToValueAtTime(84, now + 0.075);
    bp.Q.value = 1.3;

    const gain = this.ctx.createGain();
    const vol = clamp(0.16 * intensity, 0.05, 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterLimiter);
    if (this.tunnelSendGain) gain.connect(this.tunnelSendGain);
    src.start(now);
    src.stop(now + 0.092);
  }

  updateSiren(proximity = 0, soundEnabled = true) {
    if (!this.ctx || !this.ready || !this.sirenOsc || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!soundEnabled || proximity <= 0.02) {
      this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.14);
      return;
    }
    // Smooth European/Seacrest wail sweep (gentle volume so it enhances tension without straining ears)
    const wail = 0.5 + 0.5 * Math.sin(now * 3.8);
    const freq = 590 + wail * 330;
    this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.04);
    this.sirenGain.gain.setTargetAtTime(clamp(proximity * 0.055, 0.0001, 0.058), now, 0.10);
  }

  playShiftPop(isUpshift = true) {
    if (!this.ctx || !this.ready || !this.pinkBuffer) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPopTime < 0.13) return;
    this.lastPopTime = now;

    // 1. Sequential dog-box mechanical engagement THUD (Project Motor Racing signature!)
    const clunk = this.ctx.createOscillator();
    const clunkGain = this.ctx.createGain();
    clunk.type = 'triangle';
    clunk.frequency.setValueAtTime(isUpshift ? 96 : 74, now);
    clunk.frequency.exponentialRampToValueAtTime(32, now + 0.065);
    clunkGain.gain.setValueAtTime(isUpshift ? 0.30 : 0.19, now);
    clunkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    clunk.connect(clunkGain);
    clunkGain.connect(this.masterLimiter);
    clunk.start(now);
    clunk.stop(now + 0.085);

    // 2. Crisp exhaust flame-pop crackle (routed to BOTH dry limiter & concrete tunnel reverb!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isUpshift ? 340 : 210, now);
    bp.frequency.exponentialRampToValueAtTime(92, now + 0.095);
    bp.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isUpshift ? 0.42 : 0.24, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterLimiter);
    if (this.tunnelSendGain) gain.connect(this.tunnelSendGain);
    src.start(now);
    src.stop(now + 0.135);
  }

  playImpact(intensity = 0.5, isCarHit = true, soundEnabled = true) {
    if (!this.ctx || !this.ready || !soundEnabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.12) return;
    this.lastImpactTime = now;

    const power = clamp(intensity / 18, 0.15, 1.0);

    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(isCarHit ? 115 : 88, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    thudGain.gain.setValueAtTime(0.34 * power, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    thud.connect(thudGain);
    thudGain.connect(this.masterLimiter);
    thud.start(now);
    thud.stop(now + 0.19);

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

  update(
    rpmNorm,
    gear,
    speedNorm,
    throttleActive,
    driftIntensity,
    boostActive,
    active,
    soundEnabled = true,
    envReverb = 0.08,
    inCockpit = false,
    isDampRoad = false
  ) {
    if (!this.ctx || !this.ready) return;
    const now = this.ctx.currentTime;

    if (!active || !soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.nosGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.wetSprayGain) this.wetSprayGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.08);
      if (this.tunnelSendGain) this.tunnelSendGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    // Detect sequential upshift & rev-matched downshift events
    if (gear > this.lastGear && speedNorm > 0.16) {
      this.shiftCutTimer = 0.078;
      this.playShiftPop(true);
    } else if (gear < this.lastGear && speedNorm > 0.18) {
      this.downshiftBlipTimer = 0.105;
      this.playShiftPop(false);
    }
    this.lastGear = gear;

    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - 0.016);
    if (this.downshiftBlipTimer > 0) this.downshiftBlipTimer = Math.max(0, this.downshiftBlipTimer - 0.016);

    const maxRpm = this.engineProfile === 1 ? 7850 : 9000;
    const minRpm = 950;
    let targetRpm = minRpm + clamp(rpmNorm, 0, 1.02) * (maxRpm - minRpm);
    if (this.downshiftBlipTimer > 0) targetRpm = Math.min(maxRpm, targetRpm + 920);
    this.smoothedRpm += (targetRpm - this.smoothedRpm) * 0.30;

    const load = clamp(
      (throttleActive ? 0.86 : 0.07) + (boostActive ? 0.14 : 0) + (this.downshiftBlipTimer > 0 ? 0.48 : 0),
      0.06,
      1.0
    );
    const spd = clamp(speedNorm, 0, 1.4);

    if (this.engineNode) {
      this.engineNode.parameters.get('rpm').setTargetAtTime(this.smoothedRpm, now, 0.022);
      this.engineNode.parameters.get('load').setTargetAtTime(load, now, 0.032);
      this.engineNode.parameters.get('shiftCut').setTargetAtTime(this.shiftCutTimer > 0 ? 1 : 0, now, 0.01);
      this.engineNode.parameters.get('profile').setValueAtTime(this.engineProfile, now);
      this.engineNode.parameters.get('speed').setTargetAtTime(spd, now, 0.04);
      this.engineNode.parameters.get('gear').setValueAtTime(clamp(gear, 1, 6), now);
      this.engineNode.parameters.get('cockpit').setTargetAtTime(inCockpit ? 1 : 0, now, 0.08);
    } else if (this.fallbackOscA && this.fallbackOscB) {
      const firingHz = (this.smoothedRpm / 60) * 2;
      this.fallbackOscA.frequency.setTargetAtTime(firingHz, now, 0.03);
      this.fallbackOscB.frequency.setTargetAtTime(firingHz * (this.engineProfile === 1 ? 0.5 : 1.5), now, 0.03);
      if (this.fallbackWhineOsc && this.fallbackWhineGain) {
        this.fallbackWhineOsc.frequency.setTargetAtTime(280 + spd * 1450 * (1 + (gear - 1) * 0.1), now, 0.04);
        this.fallbackWhineGain.gain.setTargetAtTime(spd > 0.05 ? (0.02 + load * 0.045) * spd : 0.0001, now, 0.05);
      }
    }

    // Track 5th harmonic presence peak + cockpit warmth vs exterior raw bite
    const firingHz = (this.smoothedRpm / 60) * 2;
    const presenceHz = clamp(firingHz * 5.2, 580, 2450);
    this.presenceFilter.frequency.setTargetAtTime(presenceHz, now, 0.05);
    const maxCut = inCockpit ? 5200 : 7200;
    this.rolloffFilter.frequency.setTargetAtTime(
      clamp(2800 + load * 3100 + (this.smoothedRpm / maxRpm) * 1600, 2400, maxCut),
      now,
      0.06
    );

    const engVol = clamp(0.36 + load * 0.22 + (this.smoothedRpm / maxRpm) * 0.16 + (boostActive ? 0.07 : 0), 0.24, 0.78);
    this.engineGain.gain.setTargetAtTime(engVol, now, 0.035);

    // Dynamic Concrete Rock-Shed Tunnel & Cliff Wall Acoustic Reverb Send!
    if (this.tunnelSendGain) {
      const wet = clamp(envReverb * (inCockpit ? 0.62 : 0.92), 0.04, 0.85);
      this.tunnelSendGain.gain.setTargetAtTime(wet, now, 0.10);
    }

    // Aerodynamic wind & tarmac roar
    this.windFilter.frequency.setTargetAtTime(170 + spd * 560, now, 0.08);
    this.windGain.gain.setTargetAtTime(spd > 0.05 ? 0.016 + spd * spd * 0.095 : 0.0001, now, 0.08);

    // After-rain damp-asphalt tire water-spray hiss
    if (this.wetSprayGain && this.wetSprayFilter) {
      const sprayVol = isDampRoad && spd > 0.08 ? clamp(spd * 0.065 + driftIntensity * 0.035, 0.008, 0.095) : 0.0001;
      this.wetSprayFilter.frequency.setTargetAtTime(1450 + spd * 1150, now, 0.08);
      this.wetSprayGain.gain.setTargetAtTime(sprayVol, now, 0.09);
    }

    // High-pressure intake / N2O induction rush
    this.nosFilter.frequency.setTargetAtTime(900 + spd * 1200, now, 0.06);
    this.nosGain.gain.setTargetAtTime(boostActive ? 0.12 : 0.0001, now, 0.06);

    // Realistic progressive rubber tire scrub & organic modulated drift howl (softer on damp asphalt!)
    const wobble = Math.sin(now * 19.0) * 38 + Math.sin(now * 31.0) * 18;
    const wetDampen = isDampRoad ? 0.72 : 1.0;
    const driftVol = driftIntensity > 0.04 ? clamp(driftIntensity * 0.175 * wetDampen, 0.012, 0.18) : 0.0001;
    this.screechFilter1.frequency.setTargetAtTime(920 + driftIntensity * 350 + spd * 180 + wobble, now, 0.045);
    this.screechFilter2.frequency.setTargetAtTime(1580 + driftIntensity * 490 + spd * 240 + wobble * 1.4, now, 0.045);
    this.screechGain.gain.setTargetAtTime(driftVol, now, 0.045);
  }
}
