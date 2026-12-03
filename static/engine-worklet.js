// ============================================================================
// Project Motor Racing-Grade Physically-Informed Motorsport AudioWorklet
// - Firing-order 4-stroke combustion synthesis with speed-of-sound pipe delays (343 m/s)
//   (AE86 4A-GE 20V Inline-4 9,000 RPM w/ open ITBs vs GT86 FA20 Boxer UEL rumble)
// - Asymmetric header-collector harmonic grit + wide-open-throttle ITB induction bark
// - Straight-cut sequential motorsport gearbox / transmission whine (speed + gear + load!)
// - Rapid staccato overrun deceleration exhaust pops/burbles & rev-limiter bounce
// ============================================================================

class TougeEngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 950, minValue: 600, maxValue: 10500, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0.08, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'shiftCut', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'profile', defaultValue: 0, minValue: 0, maxValue: 2, automationRate: 'k-rate' }, // 0 = AE86 4A-GE, 1 = GT86 FA20, 2 = Exotic Flat-Plane V8
      { name: 'speed', defaultValue: 0, minValue: 0, maxValue: 1.6, automationRate: 'k-rate' },
      { name: 'gear', defaultValue: 1, minValue: 1, maxValue: 6, automationRate: 'k-rate' },
      { name: 'cockpit', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.phase = 0; // 0..1 across full 720-degree 4-stroke cycle
    this.whinePhase1 = 0;
    this.whinePhase2 = 0;
    this.rng = 1337421;
    this.noiseLP = 0;
    this.noiseLP2 = 0;
    this.intakeRes = 0;
    this.intakeResPrev = 0;
    this.prevExL = 0;
    this.prevExR = 0;
    this.dcX_L = 0;
    this.dcY_L = 0;
    this.dcX_R = 0;
    this.dcY_R = 0;
    this.exhaustHeat = 0.30;
    this.overrunFuel = 0;
    this.prevLoad = 0;
    this.popEnv = 0;
    this.popFreq = 140;
    this.popPhase = 0;
    this.popCooldown = 0;
    this.camActive = false;
    this.limiterDrop = false;
    this.lastCylIndex = -1;

    // Precompute two 4096-point combustion blowdown wavetables + aggressive ITB intake wavetable
    this.tableSize = 4096;
    this.pulseStd = new Float32Array(this.tableSize);
    this.pulseHi = new Float32Array(this.tableSize);
    this.intakeTable = new Float32Array(this.tableSize);

    for (let i = 0; i < this.tableSize; i++) {
      const t = i / this.tableSize;
      // Crisp race-exhaust blowdown impulse + scavenging dip
      const riseStd = 1 - Math.exp(-t * 58);
      const decayStd = Math.exp(-t * 11.2);
      const scavStd = -0.24 * Math.exp(-Math.pow((t - 0.17) / 0.058, 2));
      this.pulseStd[i] = riseStd * decayStd * 1.55 + scavStd;

      // High-lift race cam: razor-sharp blowdown edge & screaming upper harmonics
      const riseHi = 1 - Math.exp(-t * 96);
      const decayHi = Math.exp(-t * 15.8);
      const scavHi = -0.32 * Math.exp(-Math.pow((t - 0.125) / 0.044, 2));
      this.pulseHi[i] = riseHi * decayHi * 1.88 + scavHi;

      // Open ITB induction bark wave
      const inRise = 1 - Math.exp(-t * 42);
      const inDec = Math.exp(-t * 10.5);
      this.intakeTable[i] = inRise * inDec * 1.32 - 0.15 * Math.exp(-Math.pow((t - 0.22) / 0.07, 2));
    }

    this.delayMask = 2047;
    this.cylBuf = [
      new Float32Array(2048),
      new Float32Array(2048),
      new Float32Array(2048),
      new Float32Array(2048),
    ];
    this.writeIdx = 0;

    // 0: Toyota 4A-GE 20V Race-Spec Inline-4 (AE86 — screaming ITB bark, VVT cam @ 5,600 RPM, 9,000 RPM)
    // 1: Toyota/Subaru FA20 GT300/MFG Flat-4 Boxer (GT86 — deep unequal-length header rumble, 7,850 RPM)
    // 2: Exotic 4.5L Flat-Plane Crank V8 (Ferrari 458 Italia — soaring Italian F1-like shriek to 9,100 RPM!)
    this.profiles = [
      {
        redline: 8850,
        camOn: 5600,
        camOff: 5350,
        firePhases: [0.0, 0.25, 0.5, 0.75],
        runnersL: [0.54, 0.48, 0.49, 0.55],
        runnersR: [0.63, 0.57, 0.58, 0.64],
        intakeGain: 0.62,
        turbGain: 0.22,
        whineGain: 0.075,
        headerDrive: 2.25,
      },
      {
        redline: 7750,
        camOn: 5100,
        camOff: 4850,
        firePhases: [0.0, 0.25, 0.5, 0.75],
        runnersL: [0.44, 0.90, 0.47, 0.93],
        runnersR: [0.52, 0.96, 0.55, 0.99],
        intakeGain: 0.48,
        turbGain: 0.24,
        whineGain: 0.095,
        headerDrive: 2.08,
      },
      {
        redline: 9100,
        camOn: 5200,
        camOff: 4900,
        firePhases: [0.0, 0.125, 0.25, 0.375],
        runnersL: [0.38, 0.42, 0.39, 0.43],
        runnersR: [0.45, 0.49, 0.46, 0.50],
        intakeGain: 0.70,
        turbGain: 0.26,
        whineGain: 0.055,
        headerDrive: 2.42,
      },
    ];
  }

  nextRand() {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return (this.rng / 4294967296) * 2 - 1;
  }

  sampleTable(tbl, phase01) {
    const p = ((phase01 % 1) + 1) % 1;
    const idxF = p * this.tableSize;
    const i0 = idxF | 0;
    const i1 = (i0 + 1) & (this.tableSize - 1);
    const frac = idxF - i0;
    return tbl[i0] + (tbl[i1] - tbl[i0]) * frac;
  }

  process(_inputs, outputs, parameters) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out.length > 1 ? out[1] : out[0];
    const frames = outL.length;
    const sr = sampleRate;

    const rpm = parameters.rpm[0];
    const load = parameters.load[0];
    const shiftCut = parameters.shiftCut[0];
    const rawProf = Math.round(parameters.profile[0]);
    const profIdx = rawProf < 0 ? 0 : rawProf >= this.profiles.length ? this.profiles.length - 1 : rawProf;
    const speed = parameters.speed[0];
    const gear = Math.round(parameters.gear[0]);
    const cockpit = parameters.cockpit[0];
    const prof = this.profiles[profIdx];

    // High-lift cam hysteresis
    if (!this.camActive && rpm > prof.camOn && load > 0.42) this.camActive = true;
    else if (this.camActive && (rpm < prof.camOff || load < 0.22)) this.camActive = false;

    const exTable = this.camActive ? this.pulseHi : this.pulseStd;
    const dtBlock = frames / sr;

    // Hot exhaust manifold + aggressive motorsport overrun crackle fuel
    if (load > 0.50 && rpm > 3500) {
      this.exhaustHeat = Math.min(1, this.exhaustHeat + dtBlock * 0.34);
    } else {
      this.exhaustHeat = Math.max(0.20, this.exhaustHeat - dtBlock * 0.06);
    }

    if (this.prevLoad > 0.40 && load < 0.16 && rpm > 3200) {
      this.overrunFuel = Math.min(1.0, this.overrunFuel + 0.95);
    }
    if (shiftCut > 0.5 && rpm > 3800) {
      this.overrunFuel = Math.min(1.0, this.overrunFuel + 0.72);
    }
    this.prevLoad = load;
    this.overrunFuel = Math.max(0, this.overrunFuel - dtBlock * 0.85);
    this.popCooldown = Math.max(0, this.popCooldown - dtBlock);

    // Staccato motorsport overrun exhaust burbles & pops (Project Motor Racing signature!)
    if (this.popCooldown <= 0 && this.overrunFuel > 0.14 && this.exhaustHeat > 0.28 && load < 0.22) {
      if (Math.abs(this.nextRand()) < 0.28 * this.overrunFuel) {
        this.popEnv = 0.65 + Math.abs(this.nextRand()) * 0.55;
        this.popFreq = 105 + Math.abs(this.nextRand()) * 145;
        this.popCooldown = 0.042 + Math.abs(this.nextRand()) * 0.095;
      }
    }

    const cycleInc = (rpm / 120) / sr;
    const speedOfSound = 343.0;

    // Straight-cut motorsport gearbox mesh frequency scales with road speed & gear tooth ratio
    const gearMult = 1.0 + Math.max(0, gear - 1) * 0.11;
    const whineHz = 260 + speed * 1420 * gearMult;
    const whineInc1 = whineHz / sr;
    const whineInc2 = (whineHz * 2.004) / sr;
    // Straight-cut gears sing loudest under high throttle load OR high-RPM overrun braking, and louder inside cockpit!
    const overrunBrake = load < 0.16 && rpm > 3400 ? 0.55 : 0.0;
    const whineAmp =
      speed > 0.04
        ? prof.whineGain *
          Math.min(1, speed * 1.45) *
          (0.32 + load * 0.68 + overrunBrake) *
          (1.0 + cockpit * 0.65) *
          (1 - shiftCut * 0.55)
        : 0;

    const dL = [0, 0, 0, 0];
    const gL = [0, 0, 0, 0];
    const dR = [0, 0, 0, 0];
    const gR = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      dL[c] = Math.min(2000, Math.max(1, Math.round((prof.runnersL[c] / speedOfSound) * sr)));
      dR[c] = Math.min(2000, Math.max(1, Math.round((prof.runnersR[c] / speedOfSound) * sr)));
      const ref = 0.52;
      gL[c] = (ref * ref) / (prof.runnersL[c] * prof.runnersL[c]);
      gR[c] = (ref * ref) / (prof.runnersR[c] * prof.runnersR[c]);
    }

    const camBoost = this.camActive ? 1.32 : 1.0;
    const throttleAmp = (0.38 + load * 0.66) * (1 - shiftCut * 0.82) * camBoost;
    const drive = prof.headerDrive * (0.72 + load * 0.55);
    const intakeScale = prof.intakeGain * (0.18 + load * 0.88) * (1.0 + cockpit * 0.35);

    for (let i = 0; i < frames; i++) {
      this.phase += cycleInc;
      if (this.phase >= 1) this.phase -= 1;

      const cylIdx = (this.phase * 4) | 0;
      if (cylIdx !== this.lastCylIndex) {
        this.lastCylIndex = cylIdx;
        this.limiterDrop = rpm > prof.redline && Math.abs(this.nextRand()) < 0.68;
      }

      const fireMult = this.limiterDrop ? 0.08 : throttleAmp;

      let intakeSum = 0;
      for (let c = 0; c < 4; c++) {
        const relP = this.phase - prof.firePhases[c];
        const pulse = this.sampleTable(exTable, relP) * fireMult;
        this.cylBuf[c][this.writeIdx] = pulse;
        intakeSum += this.sampleTable(this.intakeTable, relP + 0.5);
      }

      let sumL = 0;
      let sumR = 0;
      for (let c = 0; c < 4; c++) {
        sumL += this.cylBuf[c][(this.writeIdx - dL[c]) & this.delayMask] * gL[c];
        sumR += this.cylBuf[c][(this.writeIdx - dR[c]) & this.delayMask] * gR[c];
      }
      this.writeIdx = (this.writeIdx + 1) & this.delayMask;

      const rawNoise = this.nextRand();
      this.noiseLP += (rawNoise - this.noiseLP) * 0.095;
      this.noiseLP2 += (this.noiseLP - this.noiseLP2) * 0.06;

      // Exhaust radiation (pressure + derivative bite + race exhaust turbulence)
      const derivL = (sumL - this.prevExL) * 7.2;
      const derivR = (sumR - this.prevExR) * 7.2;
      this.prevExL = sumL;
      this.prevExR = sumR;

      // Open ITB induction bark resonator (mid-range aggressive growl on WOT)
      const inRaw = intakeSum * intakeScale;
      const inBark = inRaw - this.intakeResPrev * 0.45;
      this.intakeResPrev = inRaw;
      this.intakeRes += (inBark - this.intakeRes) * 0.24;

      const turb = this.noiseLP2 * prof.turbGain * (0.35 + (rpm / 9000) * 1.05) * (0.38 + load * 0.68);
      let exL = sumL * 0.48 + derivL * 0.52 + turb;
      let exR = sumR * 0.48 + derivR * 0.52 - turb * 0.85;

      // DC block
      const yL = exL - this.dcX_L + 0.996 * this.dcY_L;
      this.dcX_L = exL;
      this.dcY_L = yL;
      const yR = exR - this.dcX_R + 0.996 * this.dcY_R;
      this.dcX_R = exR;
      this.dcY_R = yR;

      // Straight-cut sequential gearbox whine (pure metallic singing harmonics!)
      let whine = 0;
      if (whineAmp > 0.0005) {
        this.whinePhase1 += whineInc1;
        if (this.whinePhase1 >= 1) this.whinePhase1 -= 1;
        this.whinePhase2 += whineInc2;
        if (this.whinePhase2 >= 1) this.whinePhase2 -= 1;
        const w1 = Math.sin(this.whinePhase1 * 6.2831853);
        const w2 = Math.sin(this.whinePhase2 * 6.2831853);
        // Subtle tooth-mesh modulation for mechanical grit
        whine = (w1 * 0.72 + w2 * 0.28) * whineAmp * (0.9 + 0.1 * this.noiseLP);
      }

      // Overrun exhaust pop / backfire impulse
      let pop = 0;
      if (this.popEnv > 0.002) {
        this.popPhase += this.popFreq / sr;
        if (this.popPhase >= 1) this.popPhase -= 1;
        pop = (Math.sin(this.popPhase * 6.2831853) * 0.62 + this.noiseLP * 0.95) * this.popEnv;
        this.popEnv *= 0.9968;
      }

      // Asymmetric metallic header saturation (produces rich even + odd race harmonics!)
      const mixL = (yL + this.intakeRes * 0.46) * drive + pop * 1.15;
      const mixR = (yR + this.intakeRes * 0.46) * drive + pop * 1.05;
      const satL = Math.tanh(mixL + 0.14 * mixL * mixL) * 0.56 + whine;
      const satR = Math.tanh(mixR + 0.14 * mixR * mixR) * 0.56 + whine * 0.96;

      outL[i] = satL;
      outR[i] = satR;
    }

    return true;
  }
}

registerProcessor('touge-engine-processor', TougeEngineProcessor);
