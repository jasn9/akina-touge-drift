import * as THREE from '/static/vendor/three.module.min.js';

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
const HUD_TIME = document.getElementById('hud-time');
const HUD_TOTAL_DRIFT = document.getElementById('hud-total-drift');
const HUD_SPEED = document.getElementById('hud-speed');
const HUD_RPM = document.getElementById('hud-rpm');
const HUD_GEAR = document.getElementById('hud-gear');
const BAR_THROTTLE = document.getElementById('bar-throttle');
const BAR_BRAKE = document.getElementById('bar-brake');
const BAR_DRIFT = document.getElementById('bar-drift');
const DRIFT_BANNER = document.getElementById('drift-banner');
const DRIFT_COMBO = document.getElementById('drift-combo');
const DRIFT_ANGLE = document.getElementById('drift-angle');
const STANDINGS_EL = document.getElementById('standings');
const MINIMAP_CANVAS = document.getElementById('minimap');
const MINIMAP_CTX = MINIMAP_CANVAS.getContext('2d');
const LEADERBOARD_EL = document.getElementById('leaderboard-list');
const FINISH_SUMMARY = document.getElementById('finish-summary');
const OVERLAY_TITLE = document.getElementById('overlay-title');
const OVERLAY_SUBTITLE = document.getElementById('overlay-subtitle');
const SUM_POS = document.getElementById('sum-pos');
const SUM_TIME = document.getElementById('sum-time');
const SUM_DRIFT = document.getElementById('sum-drift');

// ---- Input State ----
const keys = {
  throttle: false,
  brake: false,
  left: false,
  right: false,
  drift: false,
};

let cameraMode = 0; // 0: Chase, 1: Wide Drift, 2: Hood
let soundEnabled = true;

// ---- Audio Engine (Web Audio API synth: engine hum + drift tire screech) ----
class TougeAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.started = false;
  }

  init() {
    if (this.started) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 65;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 130;

      this.engineOsc.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      this.engineOsc2.start();

      // White noise buffer for tire screech
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1350;
      this.screechFilter.Q.value = 6.5;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;

      noise.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.ctx.destination);
      noise.start();

      this.started = true;
    } catch {
      this.started = false;
    }
  }

  update(speedNorm, throttle, driftIntensity, active) {
    if (!this.started || !this.ctx) return;
    if (this.ctx.state === 'suspended' && active && soundEnabled) {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    if (!active || !soundEnabled) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const baseFreq = 58 + speedNorm * 145 + (throttle ? 16 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.032 + speedNorm * 0.03, now, 0.08);

    const screechVol = Math.min(0.055, driftIntensity * 0.05);
    this.screechFilter.frequency.setTargetAtTime(1150 + driftIntensity * 550, now, 0.06);
    this.screechGain.gain.setTargetAtTime(screechVol, now, 0.05);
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

// ---- Track Helper ----
class TougeTrack {
  constructor(data) {
    this.name = data.name;
    this.roadWidth = data.roadWidth;
    this.halfWidth = data.roadWidth * 0.5;
    this.totalLaps = data.totalLaps || 3;
    this.totalLength = data.totalLength;
    this.points = data.points;
    this.rivals = data.rivals || [];
    this.n = this.points.length;

    // Precompute bounds for minimap
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    this.bounds = { minX, maxX, minZ, maxZ };
  }

  getPoint(idx) {
    const i = ((idx % this.n) + this.n) % this.n;
    return this.points[i];
  }

  // Right vector in Three.js Y-up (Forward x Up = Right)
  getRight(p) {
    return { x: -p.tz, z: p.tx };
  }

  // Find closest track point near hintIdx (or full scan if hintIdx < 0)
  findClosest(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx >= 0) {
      const window = 26;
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
    const nextP = this.getPoint(bestIdx + 1);
    const segLen = Math.hypot(nextP.x - p.x, nextP.z - p.z) || 1;
    const frac = clamp(along / segLen, -0.5, 0.99);
    const y = p.y + (nextP.y - p.y) * Math.max(0, frac);

    return {
      index: bestIdx,
      point: p,
      right: r,
      lateral,
      y,
      dist: Math.sqrt(bestDistSq),
    };
  }
}

// ---- Procedural Textures ----
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Dark mountain asphalt base
  ctx.fillStyle = '#20242d';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt grain
  for (let i = 0; i < 6500; i++) {
    const shade = 25 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Drainage gutter strips on far edges (classic Initial D gutter!)
  ctx.fillStyle = '#363c48';
  ctx.fillRect(0, 0, 22, 512);
  ctx.fillRect(490, 0, 22, 512);

  // Crisp white outer road lines
  ctx.fillStyle = '#e5ebf5';
  ctx.fillRect(28, 0, 10, 512);
  ctx.fillRect(474, 0, 10, 512);

  // Dashed amber-yellow touge center line
  ctx.fillStyle = '#f2b824';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(251, y, 10, 54);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#111624';
  ctx.fillRect(0, 0, 1024, 192);

  // Checkered strips top & bottom
  const sq = 24;
  for (let x = 0; x < 1024; x += sq) {
    const even = (x / sq) % 2 === 0;
    ctx.fillStyle = even ? '#ffffff' : '#111624';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = even ? '#111624' : '#ffffff';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  ctx.fillStyle = '#49e3ff';
  ctx.font = 'italic 900 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MT. AKINA  •  TOUGE DRIFT', 512, 98);

  return new THREE.CanvasTexture(c);
}

function createChevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#151822';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffae00';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(34, 22);
  ctx.lineTo(88, 64);
  ctx.lineTo(34, 106);
  ctx.stroke();
  return new THREE.CanvasTexture(c);
}

// ---- 3D Environment Builder ----
function buildEnvironment(scene, track) {
  // Twilight-midnight mountain sky & fog
  scene.background = new THREE.Color(0x090e1c);
  scene.fog = new THREE.FogExp2(0x090e1c, 0.0026);

  // Lights
  const hemi = new THREE.HemisphereLight(0x6d8fd6, 0x18211c, 0.85);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight(0xcfe0ff, 1.15);
  moonLight.position.set(160, 220, -120);
  scene.add(moonLight);

  // Moon & Stars
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(22, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xeaf2ff, fog: false })
  );
  moonMesh.position.set(360, 320, -280);
  scene.add(moonMesh);

  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42;
    const r = 680;
    starPos.push(
      r * Math.cos(theta) * Math.cos(phi),
      110 + r * Math.sin(phi),
      r * Math.sin(theta) * Math.cos(phi)
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xdbe7ff, size: 1.8, fog: false })
  );
  scene.add(stars);

  // Base dark valley ground below the mountain pass
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    new THREE.MeshLambertMaterial({ color: 0x0d1613 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -34, 240);
  scene.add(ground);

  // ---- Build Continuous Road Ribbon + Shoulder Embankments + Guardrails ----
  const pts = track.points;
  const n = track.n;
  const halfW = track.halfWidth;

  const roadPositions = [];
  const roadUVs = [];
  const roadIndices = [];

  const bankPositions = [];
  const bankIndices = [];

  const leftRailPts = [];
  const rightRailPts = [];

  let vAccum = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const r = track.getRight(p);
    if (i > 0) {
      const prev = pts[(i - 1) % n];
      vAccum += Math.hypot(p.x - prev.x, p.z - prev.z) / 18;
    }

    // Left edge (road - right * halfW) and Right edge (road + right * halfW)
    const lx = p.x - r.x * halfW;
    const lz = p.z - r.z * halfW;
    const rx = p.x + r.x * halfW;
    const rz = p.z + r.z * halfW;

    roadPositions.push(lx, p.y + 0.04, lz);
    roadPositions.push(rx, p.y + 0.04, rz);
    roadUVs.push(0, vAccum, 1, vAccum);

    // Embankment skirts sloping down to mountain terrain
    const outerL = halfW + 18;
    const outerR = halfW + 18;
    bankPositions.push(lx, p.y - 0.05, lz);
    bankPositions.push(p.x - r.x * outerL, p.y - 11.0, p.z - r.z * outerL);
    bankPositions.push(rx, p.y - 0.05, rz);
    bankPositions.push(p.x + r.x * outerR, p.y - 11.0, p.z + r.z * outerR);

    if (i < n) {
      const base = i * 2;
      // Upward-facing winding: (L0, R0, L1) & (R0, R1, L1)
      roadIndices.push(base, base + 1, base + 2);
      roadIndices.push(base + 1, base + 3, base + 2);

      const b = i * 4;
      // Left embankment
      bankIndices.push(b + 1, b, b + 5);
      bankIndices.push(b, b + 4, b + 5);
      // Right embankment
      bankIndices.push(b + 2, b + 3, b + 6);
      bankIndices.push(b + 3, b + 7, b + 6);

      // Guardrail polyline points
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

  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({
      map: createAsphaltTexture(),
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  scene.add(roadMesh);

  const bankGeo = new THREE.BufferGeometry();
  bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  bankGeo.setIndex(bankIndices);
  bankGeo.computeVertexNormals();
  const bankMesh = new THREE.Mesh(
    bankGeo,
    new THREE.MeshLambertMaterial({ color: 0x16241d, side: THREE.DoubleSide })
  );
  scene.add(bankMesh);

  // Guardrails (continuous steel beams + posts)
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xb7c2d4,
    metalness: 0.55,
    roughness: 0.4,
  });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6f7b8f });
  const postGeo = new THREE.BoxGeometry(0.22, 1.0, 0.22);

  for (const railList of [leftRailPts, rightRailPts]) {
    const curve = new THREE.CatmullRomCurve3(railList, true);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.16, 6, true), railMat);
    scene.add(tube);
  }

  // Posts, Apex Curbs, Hairpin Chevron Signs, Streetlights, and Pine Trees
  const postPositions = [];
  const curbRedMat = new THREE.MeshBasicMaterial({ color: 0xe63946 });
  const curbWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf1f5ff });
  const curbGeo = new THREE.BoxGeometry(0.95, 0.18, 3.6);

  const chevronTex = createChevronTexture();
  const chevronMat = new THREE.MeshBasicMaterial({ map: chevronTex });
  const chevronGeo = new THREE.BoxGeometry(2.0, 1.4, 0.18);

  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.5, 6);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x4b5568 });
  const lampHeadGeo = new THREE.SphereGeometry(0.38, 8, 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd07a });

  const treeTrunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6);
  const treeTrunkMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1e });
  const treeConeGeo = new THREE.ConeGeometry(3.4, 9.5, 7);
  const treeConeMat = new THREE.MeshLambertMaterial({ color: 0x123222 });

  const treesToPlace = [];

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const r = track.getRight(p);
    const heading = Math.atan2(p.tx, p.tz);

    // Guardrail posts every 2 points
    if (i % 2 === 0) {
      const rw = halfW + 0.6;
      postPositions.push([p.x - r.x * rw, p.y + 0.45, p.z - r.z * rw]);
      postPositions.push([p.x + r.x * rw, p.y + 0.45, p.z + r.z * rw]);
    }

    // High-curvature hairpin decorations (curbs + glowing outside chevron signs!)
    const absCurv = Math.abs(p.curvature);
    if (absCurv > 0.014) {
      // Inner apex curb
      const side = p.curvature > 0 ? 1 : -1; // curvature > 0 turns left or right depending on cross sign
      // Compute turn direction from cross(v1, v2): v1x*v2z - v1z*v2x > 0 means turning RIGHT (heading decreases)
      const innerSign = p.curvature > 0 ? 1 : -1;
      const curbMesh = new THREE.Mesh(curbGeo, i % 2 === 0 ? curbRedMat : curbWhiteMat);
      const cw = halfW - 0.55;
      curbMesh.position.set(p.x + r.x * cw * innerSign, p.y + 0.08, p.z + r.z * cw * innerSign);
      curbMesh.rotation.y = heading;
      scene.add(curbMesh);

      // Outside glowing amber chevron sign every 4 points
      if (i % 4 === 0 && absCurv > 0.02) {
        const outSign = -innerSign;
        const sw = halfW + 1.8;
        const sign = new THREE.Mesh(chevronGeo, chevronMat);
        sign.position.set(p.x + r.x * sw * outSign, p.y + 2.1, p.z + r.z * sw * outSign);
        sign.rotation.y = heading + (outSign > 0 ? Math.PI : 0);
        // Face oncoming traffic
        sign.lookAt(p.x - p.tx * 15, p.y + 2.1, p.z - p.tz * 15);
        scene.add(sign);
      }
    }

    // Sodium mountain street lamps along the pass
    if (i % 14 === 0) {
      const side = (i / 14) % 2 === 0 ? 1 : -1;
      const lw = halfW + 1.4;
      const px = p.x + r.x * lw * side;
      const pz = p.z + r.z * lw * side;

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(px, p.y + 3.7, pz);
      scene.add(pole);

      const bulb = new THREE.Mesh(lampHeadGeo, lampMat);
      bulb.position.set(p.x + r.x * (halfW - 0.5) * side, p.y + 7.4, p.z + r.z * (halfW - 0.5) * side);
      scene.add(bulb);
    }

    // Pine trees flanking the touge
    if (i % 3 === 0) {
      for (const side of [-1, 1]) {
        const offset = halfW + 6.5 + ((i * 17 + (side > 0 ? 9 : 3)) % 14);
        const tx = p.x + r.x * offset * side;
        const tz = p.z + r.z * offset * side;
        const ty = p.y - 1.2 - ((offset - halfW) * 0.25);
        treesToPlace.push([tx, ty, tz, 0.8 + ((i * 7) % 5) * 0.14]);
      }
    }
  }

  // Instanced guardrail posts for high FPS
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const dummy = new THREE.Object3D();
  postPositions.forEach((pos, idx) => {
    dummy.position.set(pos[0], pos[1], pos[2]);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(postInst);

  // Instanced pine trees for smooth 60 FPS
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

  // ---- Start / Finish Gantry Arch ----
  const p0 = pts[0];
  const r0 = track.getRight(p0);
  const gantry = new THREE.Group();
  gantry.position.set(p0.x, p0.y, p0.z);
  gantry.rotation.y = Math.atan2(p0.tx, p0.tz);

  const pillarGeo = new THREE.BoxGeometry(0.9, 9.5, 0.9);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x3b4458, metalness: 0.5, roughness: 0.4 });
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-halfW - 0.8, 4.75, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(halfW + 0.8, 4.75, 0);
  gantry.add(leftPillar, rightPillar);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(track.roadWidth + 2.5, 2.5, 0.6),
    new THREE.MeshBasicMaterial({ map: createBannerTexture() })
  );
  banner.position.set(0, 8.6, 0);
  gantry.add(banner);

  // Checkered start line strip on the asphalt
  const startLine = new THREE.Mesh(
    new THREE.PlaneGeometry(track.roadWidth - 1.2, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.set(0, 0.08, 0);
  gantry.add(startLine);

  scene.add(gantry);
}

// ---- Stylized 3D JDM Car Mesh Builder ----
function createCarMesh({ bodyColor, accentColor, isAE86 = false, hasSpoiler = true }) {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group(); // Separate group for body roll & pitch
  root.add(tiltGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.3,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.45,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x10192b,
    roughness: 0.1,
    metalness: 0.85,
  });

  // Lower chassis (black panda skirt on AE86!)
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.42, 4.32), accentMat);
  lower.position.set(0, 0.46, 0);
  tiltGroup.add(lower);

  // Upper body
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.44, 4.2), bodyMat);
  upper.position.set(0, 0.86, 0);
  tiltGroup.add(upper);

  // Iconic AE86 panda side stripe & black hood option
  if (isAE86) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, 4.22), accentMat);
    stripe.position.set(0, 0.69, 0);
    tiltGroup.add(stripe);
  }

  // Cabin & windows
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.05), bodyMat);
  cabin.position.set(0, 1.32, -0.22);
  tiltGroup.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.44, 2.12), glassMat);
  windshield.position.set(0, 1.3, -0.22);
  tiltGroup.add(windshield);

  // Rear Spoiler
  if (hasSpoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.09, 0.34), accentMat);
    wing.position.set(0, 1.34, -1.94);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.18), accentMat);
    strutL.position.set(-0.68, 1.18, -1.94);
    const strutR = strutL.clone();
    strutR.position.x = 0.68;
    tiltGroup.add(wing, strutL, strutR);
  }

  // Headlights (front is +Z)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.1), headMat);
  headL.position.set(0.62, 0.86, 2.12);
  const headR = headL.clone();
  headR.position.x = -0.62;
  tiltGroup.add(headL, headR);

  // Soft additive headlight beams projected onto the asphalt ahead
  const beamGeo = new THREE.ConeGeometry(2.6, 13, 12, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff2c2,
    transparent: true,
    opacity: isAE86 ? 0.13 : 0.08,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.position.set(0, 0.55, 8.6);
  tiltGroup.add(beam);

  // Taillights (brighten strongly when braking!)
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa01420 });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.1), tailMat);
  tailL.position.set(0.58, 0.86, -2.12);
  const tailR = tailL.clone();
  tailR.position.x = -0.58;
  tiltGroup.add(tailL, tailR);

  // Wheels (front wheels pivot when steering)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e4, metalness: 0.7, roughness: 0.3 });

  const frontPivots = [];
  const wheelCoords = [
    [0.95, 0.36, 1.32, true],
    [-0.95, 0.36, 1.32, true],
    [0.95, 0.36, -1.32, false],
    [-0.95, 0.36, -1.32, false],
  ];

  for (const [wx, wy, wz, isFront] of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim);
    root.add(pivot);
    if (isFront) frontPivots.push(pivot);
  }

  return { root, tiltGroup, tailMat, frontPivots };
}

// ---- Drift Smoke & Skid Mark Particle Pool ----
class DriftEffects {
  constructor(scene) {
    this.smokePool = [];
    this.smokeIdx = 0;
    const smokeGeo = new THREE.DodecahedronGeometry(0.45, 0);
    for (let i = 0; i < 140; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdde5f5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.smokePool.push({ mesh, mat, life: 0, maxLife: 0.65, vx: 0, vy: 0, vz: 0 });
    }

    // Skid marks pool (flat dark quads placed right on road)
    this.skidPool = [];
    this.skidIdx = 0;
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    for (let i = 0; i < 320; i++) {
      const mesh = new THREE.Mesh(skidGeo, skidMat);
      mesh.visible = false;
      scene.add(mesh);
      this.skidPool.push(mesh);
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
      p.mat.opacity = ratio * 0.42;
    }
  }

  clearSkids() {
    for (const m of this.skidPool) m.visible = false;
  }
}

// ---- Car Physics & AI Controller ----
class Racer {
  constructor({ id, name, color, accent, isPlayer, startIndex, laneOffset, skill = 1.0 }, scene, track) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.isPlayer = isPlayer;
    this.laneOffset = laneOffset;
    this.skill = skill;
    this.track = track;

    this.visual = createCarMesh({
      bodyColor: color,
      accentColor: accent,
      isAE86: isPlayer,
      hasSpoiler: !isPlayer,
    });
    scene.add(this.visual.root);

    this.reset(startIndex, laneOffset);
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

    // Telemetry / drift state
    this.speed = 0;
    this.slipAngleDeg = 0;
    this.isDrifting = false;
    this.driftCombo = 0;
    this.totalDriftScore = 0;
    this.driftBoostTimer = 0;
    this.smokeTimer = 0;

    // Lap progress tracking
    this.trackIndex = startIndex;
    this.lap = 1;
    this.maxIndexThisLap = startIndex;
    this.totalProgress = startIndex;
    this.finished = false;
    this.finishTime = 0;

    // Last controls (for HUD bars & brake lights)
    this.ctrl = { throttle: 0, brake: 0, steer: 0, drift: false };
    this.syncMesh(0);
  }

  // Compute AI inputs using look-ahead spline point & upcoming hairpin curvature
  computeAIControls(playerProgress) {
    const lookAhead = 10;
    const targetP = this.track.getPoint(this.trackIndex + lookAhead);
    const r = this.track.getRight(targetP);
    const tx = targetP.x + r.x * this.laneOffset;
    const tz = targetP.z + r.z * this.laneOffset;

    const desiredHeading = Math.atan2(tx - this.x, tz - this.z);
    const angleDiff = wrapAngle(desiredHeading - this.heading);
    const steer = clamp(angleDiff * 2.1, -1, 1);

    // Scan upcoming curvature to brake & drift smoothly around hairpins
    let peakCurv = 0;
    for (let k = 2; k <= 20; k++) {
      const c = Math.abs(this.track.getPoint(this.trackIndex + k).curvature);
      if (c > peakCurv) peakCurv = c;
    }

    // Mild rubber-banding so rivals stay fun & competitive
    const gap = playerProgress - this.totalProgress;
    const rubberBand = clamp(1.0 + gap * 0.0025, 0.88, 1.12);

    const maxStraightSpeed = 52 * this.skill * rubberBand;
    const targetSpeed = clamp(maxStraightSpeed * (1.0 - peakCurv * 14.5), 22, maxStraightSpeed);

    const forwardSpeed = this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading);
    const throttle = forwardSpeed < targetSpeed ? 1 : 0.15;
    const brake = forwardSpeed > targetSpeed + 6 ? 0.85 : 0;
    const drift = peakCurv > 0.022 && Math.abs(angleDiff) > 0.22 && forwardSpeed > 22;

    return { throttle, brake, steer, drift };
  }

  update(dt, inputCtrl, effects, raceElapsed, playerProgress) {
    const ctrl = this.isPlayer ? inputCtrl : this.computeAIControls(playerProgress);
    this.ctrl = ctrl;

    // Forward & Right basis vectors (Three.js Y-up: Forward = (sin h, cos h), Right = (-cos h, sin h))
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = -Math.cos(this.heading);
    const rz = Math.sin(this.heading);

    // Decompose world velocity into car-local forward and lateral components
    let forwardVel = this.vx * fx + this.vz * fz;
    let lateralVel = this.vx * rx + this.vz * rz;

    // 1. Throttle & Brake / Reverse
    const boostMult = this.driftBoostTimer > 0 ? 1.18 : 1.0;
    if (this.driftBoostTimer > 0) this.driftBoostTimer = Math.max(0, this.driftBoostTimer - dt);

    const maxForward = (this.isPlayer ? 58 : 54) * boostMult;
    const accel = (this.isPlayer ? 36 : 33) * boostMult;
    const brakeDecel = 56;

    if (ctrl.throttle > 0) {
      // Slightly gentler acceleration near top speed
      const speedFactor = clamp(1 - (forwardVel / maxForward) * 0.55, 0.2, 1.1);
      forwardVel += ctrl.throttle * accel * speedFactor * dt;
    }

    if (ctrl.brake > 0) {
      if (forwardVel > 1.5) {
        forwardVel = Math.max(0, forwardVel - ctrl.brake * brakeDecel * dt);
      } else {
        // Gentle reverse when stopped
        forwardVel = Math.max(-14, forwardVel - ctrl.brake * 18 * dt);
      }
    }

    // Natural rolling & aerodynamic drag
    forwardVel -= forwardVel * 0.24 * dt;

    // 2. Steering & Drift Dynamics
    const absForward = Math.abs(forwardVel);
    const speedSteerScale = clamp(absForward / 10, 0, 1);
    const dirSign = forwardVel >= -0.2 ? 1 : -1;

    // Initiate drift with Handbrake (SPACE) OR aggressive turn-in while braking at speed
    const wantsDrift =
      (ctrl.drift && absForward > 13) ||
      (ctrl.brake > 0.3 && Math.abs(ctrl.steer) > 0.6 && absForward > 24);

    // Target yaw rate is higher during drift so the rear kicks out smoothly
    const baseTurnRate = wantsDrift ? 2.55 : 1.95;
    const targetAngVel = ctrl.steer * baseTurnRate * speedSteerScale * dirSign;

    // Smooth yaw response (feels weighty, easy to counter-steer!)
    const yawSmooth = wantsDrift ? 6.5 : 10.0;
    this.angularVel += (targetAngVel - this.angularVel) * clamp(yawSmooth * dt, 0, 1);
    this.heading = wrapAngle(this.heading + this.angularVel * dt);

    // Recompute basis after heading update so velocity naturally lags behind nose (= true slip!)
    const nfx = Math.sin(this.heading);
    const nfz = Math.cos(this.heading);
    const nrx = -Math.cos(this.heading);
    const nrz = Math.sin(this.heading);

    // Reconstruct world velocity BEFORE lateral grip decay, then re-project onto new heading
    const worldVx = fx * forwardVel + rx * lateralVel;
    const worldVz = fz * forwardVel + rz * lateralVel;

    let newForward = worldVx * nfx + worldVz * nfz;
    let newLateral = worldVx * nrx + worldVz * nrz;

    // Lateral grip: LOW while drifting (car slides sideways!), HIGH when gripping
    const lateralGrip = wantsDrift ? 1.85 : 7.6;
    newLateral *= Math.exp(-lateralGrip * dt);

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

    // 3. Track Projection, Elevation & Guardrail Containment
    const closest = this.track.findClosest(this.x, this.z, this.trackIndex);
    this.y = closest.y;

    const maxLat = this.track.halfWidth - 1.25;
    if (Math.abs(closest.lateral) > maxLat) {
      const sign = Math.sign(closest.lateral);
      const excess = Math.abs(closest.lateral) - maxLat;
      // Push smoothly back inside guardrail
      this.x -= closest.right.x * sign * excess;
      this.z -= closest.right.z * sign * excess;

      // Remove outward velocity component and scrub a bit of speed
      const vOut = this.vx * closest.right.x * sign + this.vz * closest.right.z * sign;
      if (vOut > 0) {
        this.vx -= closest.right.x * sign * vOut * 1.15;
        this.vz -= closest.right.z * sign * vOut * 1.15;
      }
      this.vx *= 0.92;
      this.vz *= 0.92;

      // Guardrail tap interrupts active drift combo
      if (this.isPlayer && this.driftCombo > 120) {
        this.totalDriftScore += Math.floor(this.driftCombo * 0.5);
        this.driftCombo = 0;
      }
    }

    // 4. Slip Angle, Drift Scoring & Visual Effects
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
        // Rear wheel positions in world space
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
      // Bank combo & grant satisfying mini drift-exit boost!
      if (this.driftCombo > 80) {
        this.totalDriftScore += Math.floor(this.driftCombo);
        this.driftBoostTimer = 0.65;
      }
      this.driftCombo = 0;
    }

    // 5. Lap & Progress Accounting
    const prevIdx = this.trackIndex;
    const newIdx = closest.index;
    const n = this.track.n;

    // Detect crossing start/finish forward (from near end of loop to near 0)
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

    this.trackIndex = newIdx;
    this.totalProgress = (this.lap - 1) * n + newIdx;

    // 6. Sync 3D Car Visuals (position, yaw, wheel steering, body roll, brake lights)
    this.steerAngle += (ctrl.steer * 0.48 - this.steerAngle) * clamp(14 * dt, 0, 1);
    this.syncMesh(newLateral);
  }

  syncMesh(lateralVel) {
    this.visual.root.position.set(this.x, this.y, this.z);
    this.visual.root.rotation.y = this.heading;

    // Body roll leans outside the turn during drifts
    const targetRoll = clamp(lateralVel * 0.012 + this.ctrl.steer * 0.04, -0.14, 0.14);
    const targetPitch = (this.ctrl.brake > 0 ? 0.035 : 0) - (this.ctrl.throttle > 0 ? 0.025 : 0);
    this.visual.tiltGroup.rotation.z = targetRoll;
    this.visual.tiltGroup.rotation.x = targetPitch;

    for (const pivot of this.visual.frontPivots) {
      pivot.rotation.y = this.steerAngle;
    }

    // Taillights glow bright crimson when braking or drifting
    this.visual.tailMat.color.setHex(this.ctrl.brake > 0.1 || this.ctrl.drift ? 0xff2238 : 0x7d101c);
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

async function fetchLeaderboard() {
  try {
    const res = await fetch('/api/leaderboard');
    const data = await res.json();
    renderLeaderboard(data.entries || []);
  } catch {
    LEADERBOARD_EL.textContent = 'No records yet.';
  }
}

async function submitScore(driver, driftScore, timeSec, position) {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ driver, driftScore, raceTime: timeSec, position }),
    });
    const data = await res.json();
    renderLeaderboard(data.entries || []);
  } catch {
    // Ignore transient network errors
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

function setupInput() {
  const setKey = (code, down) => {
    if (code === 'KeyW' || code === 'ArrowUp') keys.throttle = down;
    if (code === 'KeyS' || code === 'ArrowDown') keys.brake = down;
    if (code === 'KeyA' || code === 'ArrowLeft') keys.left = down;
    if (code === 'KeyD' || code === 'ArrowRight') keys.right = down;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') keys.drift = down;
  };

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === DRIVER_INPUT) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    setKey(e.code, true);

    if (e.code === 'KeyC' && raceState === 'racing') {
      cameraMode = (cameraMode + 1) % 3;
    } else if (e.code === 'KeyR' && raceState === 'racing' && player) {
      // Snap player cleanly back to centerline at current track index
      const p = track.getPoint(player.trackIndex);
      player.x = p.x;
      player.y = p.y;
      player.z = p.z;
      player.heading = Math.atan2(p.tx, p.tz);
      player.vx = 0;
      player.vz = 0;
      player.angularVel = 0;
      player.driftCombo = 0;
    } else if (e.code === 'KeyM') {
      soundEnabled = !soundEnabled;
    } else if (e.code === 'Enter' && raceState !== 'racing') {
      startRace();
    }
  });

  window.addEventListener('keyup', (e) => setKey(e.code, false));
  window.addEventListener('blur', () => {
    keys.throttle = keys.brake = keys.left = keys.right = keys.drift = false;
  });

  START_BTN.addEventListener('click', startRace);
}

function startRace() {
  audio.init();
  effects.clearSkids();
  raceTime = 0;
  raceState = 'racing';

  // Reset all 4 cars onto the Mount Akina starting grid (only 1 controlled by user!)
  player.reset(2, 4.0);
  track.rivals.forEach((cfg, idx) => {
    racers[idx + 1].reset(cfg.startIndex, cfg.laneOffset);
  });

  // Snap camera right behind AE86
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  camPos.set(player.x - fx * 11, player.y + 4.8, player.z - fz * 11);
  camLook.set(player.x + fx * 12, player.y + 1.4, player.z + fz * 12);

  OVERLAY.classList.add('hidden');
  FINISH_SUMMARY.classList.add('hidden');
  HUD.classList.remove('hidden');
}

function resolveCarCollisions() {
  const minDist = 2.65;
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i];
      const b = racers[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < minDist) {
        const nx = dx / d;
        const nz = dz / d;
        const overlap = (minDist - d) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        // Gentle elastic bump
        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const rel = rvx * nx + rvz * nz;
        if (rel < 0) {
          const imp = -rel * 0.45;
          a.vx -= nx * imp;
          a.vz -= nz * imp;
          b.vx += nx * imp;
          b.vz += nz * imp;
        }
      }
    }
  }
}

function updateCamera(dt) {
  if (!player) return;

  if (raceState !== 'racing') {
    // Scenic orbit over starting grid while on menu/finish
    const t = performance.now() * 0.00025;
    camera.position.set(
      player.x + Math.sin(t) * 16,
      player.y + 7.2,
      player.z + Math.cos(t) * 16
    );
    camera.lookAt(player.x, player.y + 1.2, player.z + 4);
    return;
  }

  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);

  if (cameraMode === 2) {
    // Hood / bumper view
    camera.position.set(player.x + fx * 1.1, player.y + 1.55, player.z + fz * 1.1);
    camera.lookAt(player.x + fx * 26, player.y + 1.1, player.z + fz * 26);
    camera.fov += (70 - camera.fov) * clamp(6 * dt, 0, 1);
    camera.updateProjectionMatrix();
    return;
  }

  // Blend heading & velocity direction so camera swings cinematically into drifts
  let dirX = fx;
  let dirZ = fz;
  if (player.speed > 8) {
    const vNormX = player.vx / player.speed;
    const vNormZ = player.vz / player.speed;
    dirX = fx * 0.55 + vNormX * 0.45;
    dirZ = fz * 0.55 + vNormZ * 0.45;
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len;
    dirZ /= len;
  }

  const distBack = cameraMode === 1 ? 13.5 : 9.4;
  const height = cameraMode === 1 ? 5.6 : 3.9;

  const targetCamX = player.x - dirX * distBack;
  const targetCamY = player.y + height;
  const targetCamZ = player.z - dirZ * distBack;

  const followLerp = clamp(8.5 * dt, 0, 1);
  camPos.x += (targetCamX - camPos.x) * followLerp;
  camPos.y += (targetCamY - camPos.y) * followLerp;
  camPos.z += (targetCamZ - camPos.z) * followLerp;

  const lookTargetX = player.x + dirX * 14;
  const lookTargetY = player.y + 1.3;
  const lookTargetZ = player.z + dirZ * 14;

  camLook.x += (lookTargetX - camLook.x) * clamp(12 * dt, 0, 1);
  camLook.y += (lookTargetY - camLook.y) * clamp(12 * dt, 0, 1);
  camLook.z += (lookTargetZ - camLook.z) * clamp(12 * dt, 0, 1);

  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Subtle speed-sensitive FOV
  const targetFov = 62 + clamp((player.speed / 58) * 14, 0, 14);
  camera.fov += (targetFov - camera.fov) * clamp(5 * dt, 0, 1);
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

  // Draw winding Akina track outline
  ctx.beginPath();
  track.points.forEach((p, idx) => {
    const px = mapX(p.x);
    const py = mapY(p.z);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.strokeStyle = '#6c82b0';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Start/finish marker
  const p0 = track.points[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(p0.x) - 4, mapY(p0.z) - 2, 8, 4);

  // Draw AI rivals first, then player on top
  for (const car of racers) {
    if (car.isPlayer) continue;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.z), 3.6, 0, Math.PI * 2);
    ctx.fillStyle = car.color;
    ctx.fill();
  }

  if (player) {
    ctx.beginPath();
    ctx.arc(mapX(player.x), mapY(player.z), 5.0, 0, Math.PI * 2);
    ctx.fillStyle = '#49e3ff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function updateHUD() {
  if (!player) return;

  // Sort standings by total progress
  const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
  const pos = sorted.findIndex((c) => c.isPlayer) + 1;

  HUD_POS.innerHTML = `${pos}<small>/${racers.length}</small>`;
  HUD_LAP.innerHTML = `${Math.min(player.lap, track.totalLaps)}<small>/${track.totalLaps}</small>`;
  HUD_TIME.textContent = formatTime(raceTime);
  HUD_TOTAL_DRIFT.textContent = Math.floor(player.totalDriftScore).toLocaleString();

  // Speedometer (scale internal m/s to arcade touge KM/H, max ~190 km/h)
  const kmh = Math.round(player.speed * 3.25);
  HUD_SPEED.textContent = kmh;

  const gear = kmh < 35 ? 1 : kmh < 72 ? 2 : kmh < 112 ? 3 : kmh < 150 ? 4 : 5;
  HUD_GEAR.textContent = gear;
  const gearMin = [0, 0, 32, 68, 108, 145][gear];
  const gearMax = [0, 38, 76, 118, 156, 195][gear];
  const rpmPct = clamp(((kmh - gearMin) / (gearMax - gearMin)) * 100, 12, 100);
  HUD_RPM.style.width = `${rpmPct}%`;

  BAR_THROTTLE.style.width = `${player.ctrl.throttle * 100}%`;
  BAR_BRAKE.style.width = `${player.ctrl.brake * 100}%`;
  BAR_DRIFT.style.width = player.ctrl.drift || player.isDrifting ? '100%' : '0%';

  if (player.isDrifting || player.driftCombo > 25) {
    DRIFT_BANNER.classList.remove('hidden');
    DRIFT_COMBO.textContent = `+${Math.floor(player.driftCombo).toLocaleString()}`;
    DRIFT_ANGLE.textContent = `${Math.round(player.slipAngleDeg)}°`;
  } else {
    DRIFT_BANNER.classList.add('hidden');
  }

  STANDINGS_EL.innerHTML = sorted
    .map(
      (c, i) =>
        `<div class="standing-row ${c.isPlayer ? 'is-player' : ''}">
          <span><span class="standing-dot" style="background:${c.isPlayer ? '#49e3ff' : c.color}"></span>${i + 1}. ${escapeHtml(c.name)}</span>
          <span class="mono">L${Math.min(c.lap, track.totalLaps)}</span>
        </div>`
    )
    .join('');

  drawMinimap();

  // Handle Race Finish
  if (player.finished && raceState === 'racing') {
    raceState = 'finished';
    const finalScore = Math.floor(player.totalDriftScore);
    const driverName = DRIVER_INPUT.value.trim() || 'Takumi';

    OVERLAY_TITLE.textContent = 'TOUGE COMPLETE!';
    OVERLAY_SUBTITLE.textContent = `You crossed Mt. Akina in ${ordinal(pos)} place!`;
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
    };

    for (const car of racers) {
      car.update(dt, playerInput, effects, raceTime, player.totalProgress);
    }
    resolveCarCollisions();
    effects.update(dt);
    updateHUD();

    const driftIntensity = player.isDrifting ? clamp(player.slipAngleDeg / 40, 0.25, 1) : 0;
    audio.update(clamp(player.speed / 58, 0, 1), playerInput.throttle > 0, driftIntensity, true);
  } else {
    audio.update(0, false, 0, false);
  }

  updateCamera(dt);
  renderer.render(scene, camera);
}

async function init() {
  setupInput();
  fetchLeaderboard();

  // Fetch Initial D Mount Akina track spline & rival configs from Python HTTP server
  const res = await fetch('/api/track');
  const trackData = await res.json();
  track = new TougeTrack(trackData);

  // Setup Three.js Renderer, Scene & Camera
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 1200);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  CONTAINER.appendChild(renderer.domElement);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  buildEnvironment(scene, track);
  effects = new DriftEffects(scene);

  // Create 1 User-Controlled Car (AE86 Trueno) + 3 AI Rivals
  player = new Racer(
    {
      id: 'ae86',
      name: 'You (AE86 Trueno)',
      color: '#f5f7fb',
      accent: '#151820',
      isPlayer: true,
      startIndex: 2,
      laneOffset: 4.0,
    },
    scene,
    track
  );
  racers.push(player);

  for (const rCfg of track.rivals) {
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

  drawMinimap();
  lastTimestamp = performance.now();
  requestAnimationFrame(animate);
}

init().catch((err) => {
  console.error('Failed to initialize game:', err);
  OVERLAY_SUBTITLE.textContent = `Error loading track from Python server: ${err.message}`;
});
