// ============================================================================
// Physically-Informed Combustion Engine AudioWorklet Processor
// Inspired by Ange Yaghi's Engine Simulator & real-time firing-order synthesis:
// - Models cylinder firing order, per-runner exhaust pipe length delays (343 m/s)
//   and inverse-square attenuation (producing real FA20 boxer rumble vs 4A-GE scream)
// - High-lift VVT cam changeover (AE86 4A-GE 20V at 5,800 RPM)
// - Metallic ITB / induction intake pulse + valvetrain mechanical texture
// - Gearshift ignition cut, rev limiter fuel-cut bounce, and overrun exhaust pops!
// ============================================================================

class TougeEngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 950, minValue: 600, maxValue: 10500, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0.08, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'shiftCut', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'profile', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }, // 0 = AE86 4A-GE, 1 = GT86 FA20 Boxer
    ];
  }

  constructor() {
    super();
    this.phase = 0; // 0..1 across full 720-degree 4-stroke cycle
    this.rng = 1337421;
    this.noiseLP = 0;
    this.noiseLP2 = 0;
    this.prevExL = 0;
    this.prevExR = 0;
    this.dcX_L = 0;
    this.dcY_L = 0;
    this.dcX_R = 0;
    this.dcY_R = 0;
    this.exhaustHeat = 0.25;
    this.overrunFuel = 0;
    this.prevLoad = 0;
    this.popEnv = 0;
    this.popFreq = 140;
    this.popPhase = 0;
    this.popCooldown = 0;
    this.camActive = false;
    this.limiterDrop = false;
    this.lastCylIndex = -1;

    // Precompute two 4096-point combustion blowdown wavetables:
    // Table 0: Standard street/mid cam pulse; Table 1: High-lift aggressive VVT cam pulse
    this.tableSize = 4096;
    this.pulseStd = new Float32Array(this.tableSize);
    this.pulseHi = new Float32Array(this.tableSize);
    this.intakeTable = new Float32Array(this.tableSize);

    for (let i = 0; i < this.tableSize; i++) {
      const t = i / this.tableSize; // 0..1 over 720 deg cycle
      // Sharp exhaust valve blowdown rise + exponential decay + scavenging negative dip
      const riseStd = 1 - Math.exp(-t * 48);
      const decayStd = Math.exp(-t * 10.5);
      const scavStd = -0.22 * Math.exp(-Math.pow((t - 0.19) / 0.065, 2));
      this.pulseStd[i] = riseStd * decayStd * 1.45 + scavStd;

      // High-lift cam: sharper blowdown attack, punchier harmonics
      const riseHi = 1 - Math.exp(-t * 78);
      const decayHi = Math.exp(-t * 14.2);
      const scavHi = -0.28 * Math.exp(-Math.pow((t - 0.14) / 0.05, 2));
      this.pulseHi[i] = riseHi * decayHi * 1.72 + scavHi;

      // Intake induction pulse (softer, fuller low-mid thump)
      const inRise = 1 - Math.exp(-t * 28);
      const inDec = Math.exp(-t * 8.5);
      this.intakeTable[i] = inRise * inDec * 1.1;
    }

    // Ring buffer for physical runner length delays (up to 40 ms @ 48 kHz = 2048 samples)
    this.delayMask = 2047;
    this.cylBuf = [
      new Float32Array(2048),
      new Float32Array(2048),
      new Float32Array(2048),
      new Float32Array(2048),
    ];
    this.writeIdx = 0;

    // Two physically modeled 4-cylinder engine layouts:
    // 0: Toyota 4A-GE 20V Inline-4 (AE86) — near-equal tubular 4-2-1 header, 9000 RPM, VVT cam @ 5800 RPM
    // 1: Toyota/Subaru FA20 Flat-4 Boxer (GT86) — unequal-length headers (left bank short, right bank long -> real boxer rumble!), 7800 RPM
    this.profiles = [
      {
        redline: 8850,
        camOn: 5800,
        camOff: 5600,
        // Firing phase offsets in 720-deg cycle for cylinders 1,3,4,2
        firePhases: [0.0, 0.25, 0.5, 0.75],
        // Exhaust runner lengths in meters (slight real-world inequality gives raw metallic texture)
        runnersL: [0.54, 0.49, 0.50, 0.55],
        runnersR: [0.64, 0.59, 0.60, 0.65], // 10 cm stereo path offset
        intakeGain: 0.44,
        turbGain: 0.16,
      },
      {
        redline: 7750,
        camOn: 5200,
        camOff: 5000,
        // Flat-4 boxer firing order 1-3-2-4; cylinders 0 & 2 on right bank (long UEL pipe), 1 & 3 on left bank (short pipe)
        firePhases: [0.0, 0.25, 0.5, 0.75],
        runnersL: [0.46, 0.88, 0.49, 0.91],
        runnersR: [0.54, 0.94, 0.57, 0.97],
        intakeGain: 0.34,
        turbGain: 0.19,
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
    const profIdx = parameters.profile[0] >= 0.5 ? 1 : 0;
    const prof = this.profiles[profIdx];

    // High-lift cam hysteresis (no chatter hovering near changeover RPM)
    if (!this.camActive && rpm > prof.camOn && load > 0.45) this.camActive = true;
    else if (this.camActive && (rpm < prof.camOff || load < 0.25)) this.camActive = false;

    const exTable = this.camActive ? this.pulseHi : this.pulseStd;
    const dtBlock = frames / sr;

    // Model exhaust heat & overrun fuel for realistic decel exhaust pops/crackles!
    if (load > 0.55 && rpm > 3800) {
      this.exhaustHeat = Math.min(1, this.exhaustHeat + dtBlock * 0.28);
    } else {
      this.exhaustHeat = Math.max(0.15, this.exhaustHeat - dtBlock * 0.08);
    }

    // Lifting off throttle at mid/high RPM dumps brief unburned fuel into hot manifold
    if (this.prevLoad > 0.45 && load < 0.15 && rpm > 3600) {
      this.overrunFuel = Math.min(1, this.overrunFuel + 0.85);
    }
    if (shiftCut > 0.5 && rpm > 4200) {
      this.overrunFuel = Math.min(1, this.overrunFuel + 0.55);
    }
    this.prevLoad = load;
    this.overrunFuel = Math.max(0, this.overrunFuel - dtBlock * 0.95);
    this.popCooldown = Math.max(0, this.popCooldown - dtBlock);

    // Trigger occasional realistic exhaust burble/pop on overrun or shift cut
    if (this.popCooldown <= 0 && this.overrunFuel > 0.18 && this.exhaustHeat > 0.32 && load < 0.2) {
      if (Math.abs(this.nextRand()) < 0.18 * this.overrunFuel) {
        this.popEnv = 0.55 + Math.abs(this.nextRand()) * 0.45;
        this.popFreq = 95 + Math.abs(this.nextRand()) * 115;
        this.popCooldown = 0.065 + Math.abs(this.nextRand()) * 0.13;
      }
    }

    // 4-stroke cycle frequency = RPM / 120 (1 full 720-deg cycle every 2 crank turns)
    const cycleInc = (rpm / 120) / sr;
    const speedOfSound = 343.0;

    // Precompute per-cylinder delay samples & inverse-square distance attenuation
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

    // Mild idle roughness & cam-leveler gain
    const camBoost = this.camActive ? 1.24 : 1.0;
    const throttleAmp = (0.36 + load * 0.64) * (1 - shiftCut * 0.78) * camBoost;

    for (let i = 0; i < frames; i++) {
      this.phase += cycleInc;
      if (this.phase >= 1) this.phase -= 1;

      // Rev limiter soft random combustion cut near redline
      const cylIdx = (this.phase * 4) | 0;
      if (cylIdx !== this.lastCylIndex) {
        this.lastCylIndex = cylIdx;
        this.limiterDrop = rpm > prof.redline && Math.abs(this.nextRand()) < 0.65;
      }

      const fireMult = this.limiterDrop ? 0.12 : throttleAmp;

      // Write each cylinder's blowdown pressure into its physical delay line
      let intakeSum = 0;
      for (let c = 0; c < 4; c++) {
        const relP = this.phase - prof.firePhases[c];
        const pulse = this.sampleTable(exTable, relP) * fireMult;
        this.cylBuf[c][this.writeIdx] = pulse;
        // Intake pulse happens 180 deg (0.25 cycle) ahead of combustion, strong under wide-open throttle!
        intakeSum += this.sampleTable(this.intakeTable, relP + 0.5) * (0.14 + load * 0.86);
      }

      // Sum delayed & attenuated cylinder pulses at left & right tailpipes
      let sumL = 0;
      let sumR = 0;
      for (let c = 0; c < 4; c++) {
        sumL += this.cylBuf[c][(this.writeIdx - dL[c]) & this.delayMask] * gL[c];
        sumR += this.cylBuf[c][(this.writeIdx - dR[c]) & this.delayMask] * gR[c];
      }
      this.writeIdx = (this.writeIdx + 1) & this.delayMask;

      // Exhaust pipe radiation physics: pipe end radiates mix of pressure derivative + pressure + low-passed air turbulence
      const rawNoise = this.nextRand();
      this.noiseLP += (rawNoise - this.noiseLP) * 0.085;
      this.noiseLP2 += (this.noiseLP - this.noiseLP2) * 0.055;

      const derivL = (sumL - this.prevExL) * 6.2;
      const derivR = (sumR - this.prevExR) * 6.2;
      this.prevExL = sumL;
      this.prevExR = sumR;

      const turb = this.noiseLP2 * prof.turbGain * (0.35 + (rpm / 9000) * 0.9) * (0.4 + load * 0.6);
      let exL = sumL * 0.52 + derivL * 0.48 + turb;
      let exR = sumR * 0.52 + derivR * 0.48 - turb * 0.85;

      // DC block filter (prevents low-frequency cone excursion)
      const yL = exL - this.dcX_L + 0.996 * this.dcY_L;
      this.dcX_L = exL;
      this.dcY_L = yL;
      const yR = exR - this.dcX_R + 0.996 * this.dcY_R;
      this.dcX_R = exR;
      this.dcY_R = yR;

      // Overrun exhaust pop / crackle impulse
      let pop = 0;
      if (this.popEnv > 0.002) {
        this.popPhase += (this.popFreq * Math.PI * 2) / sr;
        pop = (Math.sin(this.popPhase) * 0.55 + this.noiseLP * 1.15) * this.popEnv * 0.72;
        this.popEnv *= 0.9972;
      }

      // Warm soft analog saturation (exhaust collector compression)
      const intakeMix = (intakeSum * 0.25 - 0.15) * prof.intakeGain * (0.2 + load * 0.8);
      const mixL = Math.tanh((yL * 0.58 + intakeMix + pop) * 1.18) * 0.68;
      const mixR = Math.tanh((yR * 0.58 + intakeMix + pop * 0.92) * 1.18) * 0.68;

      outL[i] = mixL;
      outR[i] = mixR;
    }

    return true;
  }
}

registerProcessor('touge-engine-processor', TougeEngineProcessor);
