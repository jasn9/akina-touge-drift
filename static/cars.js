import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { DRACOLoader } from './vendor/DRACOLoader.js';

// ============================================================================
// High-Poly GLB Exotic Supercars (Ferrari 458 Italia / SCPD Police Interceptor)
// + Sculpted 3D Initial D × MF Ghost Cars & Everyday Japanese Street Traffic
// Coordinate convention: +Z = Front, -Z = Rear, +Y = Up, +X = Left, -X = Right
// ============================================================================

let ferrariTemplate = null;
let conceptTemplate = null;
let carAssetsLoadPromise = null;

export function preloadCarAssets() {
  if (ferrariTemplate && conceptTemplate) return Promise.resolve(true);
  if (carAssetsLoadPromise) return carAssetsLoadPromise;

  carAssetsLoadPromise = new Promise((resolve) => {
    try {
      const draco = new DRACOLoader();
      draco.setDecoderPath('./static/vendor/draco/');
      draco.setDecoderConfig({ type: 'wasm' });

      const loader = new GLTFLoader();
      loader.setDRACOLoader(draco);

      const loadOne = (url) =>
        new Promise((res) => {
          loader.load(
            url,
            (gltf) => res(gltf.scene),
            undefined,
            (err) => {
              console.warn(`GLB preload failed for ${url}:`, err);
              res(null);
            }
          );
        });

      Promise.all([
        loadOne('./static/assets/models/ferrari.glb'),
        loadOne('./static/assets/models/concept_gt.glb'),
      ]).then(([ferrariScene, conceptScene]) => {
        ferrariTemplate = ferrariScene;
        conceptTemplate = conceptScene;
        resolve(Boolean(ferrariTemplate || conceptTemplate));
      });
    } catch (err) {
      console.warn('GLB loader init failed, using procedural fallback:', err);
      resolve(false);
    }
  });
  return carAssetsLoadPromise;
}

const CJK_SANS = '"Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", sans-serif';
const CJK_SERIF = '"Noto Serif CJK JP", "Hiragino Mincho ProN", "Yu Mincho", serif';

let sharedHeadlightPoolTex = null;
let sharedShadowTex = null;
let sharedRadialGlowTex = null;
let sharedRearGlassTex = null;
let sharedFlakeNormalTex = null;
let sharedCarbonTex = null;
let sharedRotorTex = null;

// Procedural automotive metallic micro-flake normal map: sparkles subtly underneath mirror-smooth clearcoat (NFS car paint look!)
function createMetallicFlakeNormalMap() {
  if (sharedFlakeNormalTex) return sharedFlakeNormalTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let rng = 1337421;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    // Fine random metallic flake orientation centered on neutral normal (128, 128, 255)
    const nx = (rand() - 0.5) * 34;
    const ny = (rand() - 0.5) * 34;
    d[idx] = Math.round(128 + nx);
    d[idx + 1] = Math.round(128 + ny);
    d[idx + 2] = 246;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  sharedFlakeNormalTex = tex;
  return tex;
}

// Procedural 2x2 diagonal twill carbon-fiber weave for rear diffusers & aero splitters
function createCarbonFiberTexture() {
  if (sharedCarbonTex) return sharedCarbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#12161e';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const shift = ((y / 8) % 2) * 4;
      const sx = (x + shift) % 64;
      const grad = ctx.createLinearGradient(sx, y, sx + 8, y + 4);
      grad.addColorStop(0, '#2a3242');
      grad.addColorStop(0.55, '#191f2a');
      grad.addColorStop(1, '#0e1118');
      ctx.fillStyle = grad;
      ctx.fillRect(sx, y, 7, 4);
      ctx.fillStyle = '#1e2532';
      ctx.fillRect((sx + 4) % 64, y + 4, 7, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  sharedCarbonTex = tex;
  return tex;
}

// Cross-drilled brushed steel brake rotor disc texture
function createBrakeRotorTexture() {
  if (sharedRotorTex) return sharedRotorTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b98ac';
  ctx.fillRect(0, 0, 128, 128);
  const cx = 64;
  const cy = 64;
  for (let r = 18; r < 60; r += 3) {
    ctx.strokeStyle = r % 6 === 0 ? 'rgba(230,238,248,0.28)' : 'rgba(40,48,60,0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Cross-drilled cooling holes + dark inner hat
  ctx.fillStyle = '#1e242e';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const rr of [34, 46, 54]) {
      const ang = a + (rr - 34) * 0.012;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedRotorTex = tex;
  return tex;
}

function createPaintMaterial({ color, roughness = 0.28, metalness = 0.16, clearcoat = 0.85, clearcoatRoughness = 0.11 }) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: Math.max(roughness, 0.24),
    metalness: Math.min(metalness, 0.24),
    clearcoat: Math.min(clearcoat, 0.88),
    clearcoatRoughness: Math.max(clearcoatRoughness, 0.10),
    envMapIntensity: 0.92,
  });
}

function createGlassMaterial(isRear = false) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: isRear ? 0xe8edf2 : 0x182334,
    roughness: 0.12,
    metalness: 0.16,
    clearcoat: 0.78,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });
  if (isRear) {
    mat.map = createRearGlassTexture();
  }
  return mat;
}

// Automotive rear-window defroster lines + ceramic dot-matrix frit border + smoked tint reflection
function createRearGlassTexture() {
  if (sharedRearGlassTex) return sharedRearGlassTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#182b47');
  grad.addColorStop(0.35, '#0b1424');
  grad.addColorStop(0.75, '#070d18');
  grad.addColorStop(1.0, '#04070e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine copper rear window defroster lines + twin vertical busbars
  ctx.fillStyle = 'rgba(218, 148, 92, 0.20)';
  for (let y = 38; y < 220; y += 13) {
    ctx.fillRect(24, y, 208, 1.5);
  }
  ctx.fillStyle = 'rgba(218, 148, 92, 0.14)';
  ctx.fillRect(24, 38, 2.5, 182);
  ctx.fillRect(229.5, 38, 2.5, 182);

  // Subtle ceramic dot-matrix frit band along upper & lower perimeter
  ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
  for (let x = 14; x < 244; x += 6) {
    ctx.fillRect(x, 12, 3, 3);
    ctx.fillRect(x, 18, 2.2, 2.2);
    ctx.fillRect(x, 238, 3, 3);
  }

  // Crisp black ceramic window seal border around edges
  ctx.strokeStyle = '#04060b';
  ctx.lineWidth = 18;
  ctx.strokeRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedRearGlassTex = tex;
  return tex;
}

function createRadialGlowTexture() {
  if (sharedRadialGlowTex) return sharedRadialGlowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.44)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.11)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  sharedRadialGlowTex = tex;
  return tex;
}

function createHeadlightPoolTexture() {
  if (sharedHeadlightPoolTex) return sharedHeadlightPoolTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  for (const cx of [90, 166]) {
    ctx.save();
    ctx.translate(cx, 385);
    ctx.scale(0.68, 1.62);
    const grad = ctx.createRadialGradient(0, 0, 8, 0, -60, 212);
    grad.addColorStop(0.0, 'rgba(235, 246, 255, 0.84)');
    grad.addColorStop(0.3, 'rgba(215, 234, 255, 0.38)');
    grad.addColorStop(0.68, 'rgba(180, 212, 255, 0.10)');
    grad.addColorStop(1.0, 'rgba(160, 200, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -40, 212, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  sharedHeadlightPoolTex = tex;
  return tex;
}

function createContactShadowTexture() {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // 1. Soft wide ambient-occlusion penumbra beneath the chassis
  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(1.0, 1.98);
  const outer = ctx.createRadialGradient(0, 0, 42, 0, 0, 124);
  outer.addColorStop(0.0, 'rgba(3, 5, 9, 0.88)');
  outer.addColorStop(0.54, 'rgba(3, 5, 9, 0.56)');
  outer.addColorStop(0.80, 'rgba(3, 5, 9, 0.18)');
  outer.addColorStop(1.0, 'rgba(3, 5, 9, 0.0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Crisp dark floorpan core shadow (grounds the body flush on daylight asphalt!)
  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(0.76, 1.72);
  const core = ctx.createRadialGradient(0, 0, 16, 0, 0, 96);
  core.addColorStop(0.0, 'rgba(1, 2, 5, 0.92)');
  core.addColorStop(0.68, 'rgba(2, 4, 8, 0.54)');
  core.addColorStop(1.0, 'rgba(2, 4, 8, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Four deep tire-patch contact occlusion pools (eliminates any "floating wheel" look)
  for (const [tx, ty] of [
    [66, 134],
    [190, 134],
    [66, 378],
    [190, 378],
  ]) {
    const tireGrad = ctx.createRadialGradient(tx, ty, 4, tx, ty, 32);
    tireGrad.addColorStop(0.0, 'rgba(0, 0, 2, 0.95)');
    tireGrad.addColorStop(0.55, 'rgba(1, 2, 5, 0.45)');
    tireGrad.addColorStop(1.0, 'rgba(1, 2, 5, 0.0)');
    ctx.fillStyle = tireGrad;
    ctx.beginPath();
    ctx.ellipse(tx, ty, 24, 38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  sharedShadowTex = tex;
  return tex;
}

function createPlateTexture(region, kana, number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f2f5f7';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#9aa6b2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);

  ctx.fillStyle = '#707c88';
  ctx.beginPath();
  ctx.arc(46, 22, 5, 0, Math.PI * 2);
  ctx.arc(210, 22, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#11582a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 32px ${CJK_SANS}`;
  ctx.fillText(region, 128, 34);
  ctx.font = `700 34px ${CJK_SANS}`;
  ctx.fillText(kana, 36, 86);
  ctx.font = '900 50px monospace';
  ctx.fillText(number, 146, 86);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFujiwaraDecalTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = '#12141a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 44px ${CJK_SERIF}`;
  ctx.fillText('藤原とうふ店', 196, 66);
  ctx.font = `700 28px ${CJK_SERIF}`;
  ctx.fillText('(自家用)', 418, 70);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTeamDecalTexture(kanji, english, { kanjiColor, engColor, accentColor }) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  ctx.fillStyle = accentColor;
  ctx.fillRect(30, 96, 452, 6);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = kanjiColor;
  ctx.font = `700 48px ${CJK_SANS}`;
  ctx.fillText(kanji, 32, 62);

  ctx.fillStyle = engColor;
  ctx.font = 'italic 900 50px sans-serif';
  ctx.fillText(english, 154, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createBadgeTexture(leftText, rightText, rightColor = '#e6222e') {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 192, 48);

  ctx.font = 'italic 900 28px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eef4ff';
  if (rightText) {
    ctx.fillText(leftText, 64, 25);
    ctx.fillStyle = rightColor;
    ctx.font = 'italic 900 32px sans-serif';
    ctx.fillText(rightText, 134, 25);
  } else {
    ctx.fillText(leftText, 96, 25);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// True 3D Multi-Station Lofted Automotive Mesh Builder
// Stations ordered REAR (-Z) -> FRONT (+Z).
// Each station produces a smooth 9-point symmetric ring with a true curved
// automotive dome crown (no center ridge!), flared shoulders, and tumblehome!
// ============================================================================
function makeBodyRing({ wBot, yBot, wMid, yMid, wTop, yTop, crown = 0.035 }) {
  // Ordered clockwise viewed from +Z:
  // Top-R -> Top-MidR -> Top-Center -> Top-MidL -> Top-L -> Mid-L -> Bot-L -> Bot-R -> Mid-R
  return [
    [-wTop, yTop],
    [-wTop * 0.56, yTop + crown * 0.78],
    [0, yTop + crown],
    [wTop * 0.56, yTop + crown * 0.78],
    [wTop, yTop],
    [wMid, yMid],
    [wBot, yBot],
    [-wBot, yBot],
    [-wMid, yMid],
  ];
}

function buildLoftedShell(stations, mat) {
  const numStations = stations.length;
  const ringLen = stations[0].ring.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let s = 0; s < numStations; s++) {
    const { z, ring } = stations[s];
    const vCoord = s / (numStations - 1);
    for (let k = 0; k < ringLen; k++) {
      positions.push(ring[k][0], ring[k][1], z);
      uvs.push(k / ringLen, vCoord);
    }
  }

  // Side & top/bottom quads (verified outward-facing winding: (A, D, C) & (A, C, B))
  for (let s = 0; s < numStations - 1; s++) {
    const row0 = s * ringLen;
    const row1 = (s + 1) * ringLen;
    for (let k = 0; k < ringLen; k++) {
      const nextK = (k + 1) % ringLen;
      const a = row0 + k;
      const b = row0 + nextK;
      const c = row1 + nextK;
      const d = row1 + k;
      indices.push(a, d, c);
      indices.push(a, c, b);
    }
  }

  // Rear end cap (normal -Z)
  const rearCenterIdx = positions.length / 3;
  let rearAvgY = 0;
  for (let k = 0; k < ringLen; k++) rearAvgY += stations[0].ring[k][1];
  rearAvgY /= ringLen;
  positions.push(0, rearAvgY, stations[0].z);
  uvs.push(0.5, 0.5);
  for (let k = 0; k < ringLen; k++) {
    const nextK = (k + 1) % ringLen;
    indices.push(rearCenterIdx, k, nextK);
  }

  // Front end cap (normal +Z)
  const frontCenterIdx = positions.length / 3;
  const lastRow = (numStations - 1) * ringLen;
  let frontAvgY = 0;
  for (let k = 0; k < ringLen; k++) frontAvgY += stations[numStations - 1].ring[k][1];
  frontAvgY /= ringLen;
  positions.push(0, frontAvgY, stations[numStations - 1].z);
  uvs.push(0.5, 0.5);
  for (let k = 0; k < ringLen; k++) {
    const nextK = (k + 1) % ringLen;
    indices.push(frontCenterIdx, lastRow + nextK, lastRow + k);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Curved, crowned 3D trapezoid glass pane matching the lofted cabin's exact dome arch with zero corner clipping!
function addTaperedGlassQuad(parent, { zBot, yBot, wBot, crownBot = 0.026, zTop, yTop, wTop, crownTop = 0.052, offset = 0.032, mat }) {
  const dz = zTop - zBot;
  const dy = yTop - yBot;
  const len = Math.hypot(dz, dy) || 1;
  // Outward normal in YZ plane always has ny >= 0
  let nz = dy / len;
  let ny = -dz / len;
  if (ny < 0) {
    ny = -ny;
    nz = -nz;
  }

  const oy = ny * offset;
  const oz = nz * offset;
  const isFront = nz > 0;
  const segs = 8;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const frac = i / segs; // 0 (right, -X) -> 1 (left, +X)
    const u = frac * 2 - 1; // -1 -> +1
    // Slightly fuller dome than cabin's 5-point arch so edges NEVER dip below cabin roof/shoulder
    const arch = 1 - 0.82 * u * u;
    const xBot = u * wBot;
    const xTop = u * wTop;
    const yb = yBot + crownBot * arch + oy;
    const yt = yTop + crownTop * arch + oy;
    const zb = zBot + oz;
    const zt = zTop + oz;

    positions.push(xBot, yb, zb);
    uvs.push(frac, 0);
    positions.push(xTop, yt, zt);
    uvs.push(frac, 1);
  }

  for (let i = 0; i < segs; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    if (isFront) {
      indices.push(b0, b1, t1, b0, t1, t0);
    } else {
      indices.push(b0, t1, b1, b0, t0, t1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  return mesh;
}

// Sculpted curved side windows conforming to exact cabin tumblehome + matte B-pillar divider!
function addTaperedSideWindows(parent, { zRearBot, zFrontBot, yBot, wBot, wMid, yMid, zRearTop, zFrontTop, yTop, wTop, bPillarZ = -0.35, mat, offset = 0.022 }) {
  const actualYMid = yMid ?? (yBot + yTop) * 0.55;
  const actualWMid = wMid ?? (wBot * 0.45 + wTop * 0.55 + 0.02);
  const zRearMid = zRearBot + (zRearTop - zRearBot) * ((actualYMid - yBot) / (yTop - yBot));
  const zFrontMid = zFrontBot + (zFrontTop - zFrontBot) * ((actualYMid - yBot) / (yTop - yBot));
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0b0e15, roughness: 0.55, metalness: 0.2 });

  for (const side of [-1, 1]) {
    const xBot = side * (wBot + offset);
    const xMid = side * (actualWMid + offset);
    const xTop = side * (wTop + offset);

    const pos = new Float32Array([
      // Bottom edge (0, 1)
      xBot, yBot, zRearBot,
      xBot, yBot, zFrontBot,
      // Mid curved edge (2, 3)
      xMid, actualYMid, zRearMid,
      xMid, actualYMid, zFrontMid,
      // Top edge (4, 5)
      xTop, yTop, zRearTop,
      xTop, yTop, zFrontTop,
    ]);
    const uvs = new Float32Array([
      0, 0, 1, 0,
      0, 0.55, 1, 0.55,
      0, 1, 1, 1,
    ]);
    // Outward normal points along +X (side=1) or -X (side=-1)
    const idx = side > 0
      ? [0, 3, 1, 0, 2, 3, 2, 5, 3, 2, 4, 5]
      : [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4];

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    parent.add(new THREE.Mesh(geo, mat));

    // Crisp slim black B-pillar trim dividing door glass & rear quarter window
    const pHalf = 0.032;
    const pxBot = side * (wBot + offset + 0.004);
    const pxMid = side * (actualWMid + offset + 0.004);
    const pxTop = side * (wTop + offset + 0.004);
    const pPos = new Float32Array([
      pxBot, yBot + 0.01, bPillarZ - pHalf,
      pxBot, yBot + 0.01, bPillarZ + pHalf,
      pxMid, actualYMid, bPillarZ - pHalf * 0.9 - 0.02,
      pxMid, actualYMid, bPillarZ + pHalf * 0.9 - 0.02,
      pxTop, yTop - 0.01, bPillarZ - pHalf * 0.85 - 0.04,
      pxTop, yTop - 0.01, bPillarZ + pHalf * 0.85 - 0.04,
    ]);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setIndex(idx);
    pGeo.computeVertexNormals();
    parent.add(new THREE.Mesh(pGeo, pillarMat));
  }
}

// Subtle rear hatch wiper blade (authentic JDM hatchback detail!)
function addRearWiper(parent, { y, z, angleX = 0.35 }) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x0c0f16, roughness: 0.65 });
  const grp = new THREE.Group();
  grp.position.set(0.08, y, z);
  grp.rotation.x = angleX;

  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 10), mat);
  pivot.rotation.x = Math.PI / 2;
  grp.add(pivot);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.02), mat);
  arm.position.set(-0.22, 0.055, -0.012);
  arm.rotation.z = -0.22;
  grp.add(arm);

  parent.add(grp);
}

// Subtle bucket-seat headrests + motorsport half roll-cage bar inside cabin for realism
function addInteriorSeats(parent, { z = -0.25, y = 0.98 }) {
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.8 });
  const cageMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.72 });
  for (const side of [-0.34, 0.34]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.12), seatMat);
    back.position.set(side, y, z);
    back.rotation.x = -0.18;
    parent.add(back);
  }
  // Rear harness / roll-cage crossbar visible subtly behind seats
  const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.06, 8), cageMat);
  crossBar.rotation.z = Math.PI / 2;
  crossBar.position.set(0, y + 0.04, z - 0.36);
  parent.add(crossBar);
}

function addRearDiffuser(parent, { z, width, y = 0.23, strakes = 4 }) {
  const diffMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createCarbonFiberTexture(),
    roughness: 0.38,
    metalness: 0.35,
    envMapIntensity: 1.15,
  });
  const pan = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.24), diffMat);
  pan.position.set(0, y, z + 0.06);
  parent.add(pan);

  // Subtle horizontal upper splitter lip separating bumper paint from carbon diffuser
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x0c0f15, roughness: 0.45, metalness: 0.4 });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.022, 0.08), lipMat);
  lip.position.set(0, y + 0.068, z - 0.045);
  parent.add(lip);

  for (let i = 0; i < strakes; i++) {
    const t = strakes === 1 ? 0 : (i / (strakes - 1)) * 2 - 1;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.26), diffMat);
    fin.position.set(t * (width * 0.38), y - 0.01, z + 0.02);
    parent.add(fin);
  }
}

function addPlates(parent, { region, kana, number, frontZ, frontY, rearZ, rearY }) {
  const tex = createPlateTexture(region, kana, number);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const geo = new THREE.PlaneGeometry(0.42, 0.21);

  // Thin dark license plate backing frame on front
  const frontFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.235, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: 0.6 })
  );
  frontFrame.position.set(0, frontY, frontZ - 0.008);
  parent.add(frontFrame);

  const front = new THREE.Mesh(geo, mat);
  front.position.set(0, frontY, frontZ);
  parent.add(front);

  // Dark recessed rear license plate pocket + upper overhang shadow brow
  const pocketMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.72 });
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.27, 0.042), pocketMat);
  pocket.position.set(0, rearY, rearZ + 0.018);
  parent.add(pocket);

  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.024, 0.062), pocketMat);
  brow.position.set(0, rearY + 0.125, rearZ - 0.002);
  parent.add(brow);

  // Subtle crisp white LED plate lamp bar tucked under the brow (classic NFS night rear detail!)
  const lampStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.012, 0.014),
    new THREE.MeshBasicMaterial({ color: 0xeef5ff })
  );
  lampStrip.position.set(0, rearY + 0.112, rearZ - 0.014);
  lampStrip.name = 'plateLampStrip';
  parent.add(lampStrip);

  const rear = new THREE.Mesh(geo, mat);
  rear.position.set(0, rearY, rearZ - 0.005);
  rear.rotation.y = Math.PI;
  parent.add(rear);
}

function addPopUpHeadlights(parent, { bodyMat, trimMat, x, y, z, width = 0.36 }) {
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff });
  for (const side of [-1, 1]) {
    const grp = new THREE.Group();
    grp.position.set(side * x, y, z);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(width, 0.13, 0.30), bodyMat);
    hood.position.set(0, 0.025, -0.02);
    hood.rotation.x = 0.16;
    grp.add(hood);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.125, 0.05), trimMat);
    bezel.position.set(0, 0.018, 0.122);
    grp.add(bezel);

    const lens = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.09, 0.035), lensMat);
    lens.position.set(0, 0.018, 0.145);
    grp.add(lens);

    parent.add(grp);
  }
}

function addAeroMirrors(parent, { mat, x, y, z }) {
  const stemGeo = new THREE.BoxGeometry(0.14, 0.045, 0.07);
  const capGeo = new THREE.SphereGeometry(0.085, 10, 8);
  capGeo.scale(1.25, 0.72, 1.05);
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(stemGeo, mat);
    stem.position.set(side * x, y, z);
    stem.rotation.z = side * 0.2;
    const cap = new THREE.Mesh(capGeo, mat);
    cap.position.set(side * (x + 0.095), y + 0.025, z - 0.02);
    parent.add(stem, cap);
  }
}

// Crisp glare-free taillight helper (removed hazy red rear bloom planes per user feedback)
function addTaillightBloom() {
  return [];
}

// Crisp MF Ghost official race number decal (e.g. #86, #9, #4, #12)
function createMfgNumberTexture(numberText, { textColor = '#ffffff', strokeColor = 'rgba(10,14,22,0.75)' } = {}) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 160);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 116px sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = strokeColor;
  ctx.strokeText(String(numberText), 128, 76);
  ctx.fillStyle = textColor;
  ctx.fillText(String(numberText), 128, 76);

  // Small MFG series stripe underneath
  ctx.fillStyle = '#e51d2e';
  ctx.fillRect(68, 134, 120, 8);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function addExhausts(parent, positions) {
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0xdce4f0,
    metalness: 0.9,
    roughness: 0.16,
  });
  const burntTipMat = new THREE.MeshStandardMaterial({
    color: 0x5c8cff,
    metalness: 0.85,
    roughness: 0.22,
  });
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x0a0c12 });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1a,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0x7ce4ff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const boostFlames = [];
  for (const [ex, ey, ez, radius = 0.068, angleY = 0] of positions) {
    const grp = new THREE.Group();
    grp.position.set(ex, ey, ez);
    grp.rotation.y = angleY;

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.1, 0.24, 14), pipeMat);
    pipe.rotation.x = Math.PI / 2;
    grp.add(pipe);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, 0.06, 14), burntTipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = -0.105;
    grp.add(tip);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.74, radius * 0.74, 0.04, 12), boreMat);
    bore.rotation.x = Math.PI / 2;
    bore.position.z = -0.12;
    grp.add(bore);

    const flameGroup = new THREE.Group();
    flameGroup.position.z = -0.15;
    flameGroup.visible = false;

    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.65, 0.78, 8), flameOuterMat);
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.z = -0.39;
    flameGroup.add(outerCone);

    const coreCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.95, 0.46, 8), flameCoreMat);
    coreCone.rotation.x = -Math.PI / 2;
    coreCone.position.z = -0.23;
    flameGroup.add(coreCone);

    grp.add(flameGroup);
    parent.add(grp);
    boostFlames.push(flameGroup);
  }
  return boostFlames;
}

// Recessed dark wheel wells + tucked deep-dish wheels that stay cleanly inside the fenders while driving & steering!
function addWheels(root, tiltGroup, { wheelbaseFront, wheelbaseRear, trackHalf, rimColor, lipColor = 0xd6dee8, spokes = 5, caliperColor = 0xc9424b }) {
  const radius = 0.34;
  const width = 0.24;

  // Dark inner wheel well liners tucked cleanly inside the fenders (prevents daylight leaking through arches)
  const wellGeo = new THREE.CylinderGeometry(radius + 0.045, radius + 0.045, 0.30, 14, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  const wellBackGeo = new THREE.CircleGeometry(radius + 0.032, 14);
  wellBackGeo.rotateY(Math.PI / 2);
  const wellMat = new THREE.MeshBasicMaterial({ color: 0x11151c, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    for (const wz of [wheelbaseFront, wheelbaseRear]) {
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(side * (trackHalf - 0.04), radius, wz);
      well.rotation.x = -Math.PI / 2;
      tiltGroup.add(well);

      const backPlate = new THREE.Mesh(wellBackGeo, wellMat);
      backPlate.position.set(side * (trackHalf - 0.18), radius, wz);
      tiltGroup.add(backPlate);
    }
  }

  // Open-ended tire tread + flush donut sidewalls so wheels sit tucked inside the fender lip
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24, 1, true);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.88, metalness: 0.04, side: THREE.DoubleSide });

  const sidewallDiskGeo = new THREE.RingGeometry(radius * 0.62, radius, 24);
  sidewallDiskGeo.rotateY(Math.PI / 2);

  // Flush rounded tire shoulder sidewall torus (stays strictly inside tire half-width)
  const sidewallGeo = new THREE.TorusGeometry(radius * 0.83, 0.030, 8, 22);
  sidewallGeo.rotateY(Math.PI / 2);

  // Deep recessed dark inner wheel dish (leaves room for visible rotor, caliper & spokes)
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width * 0.35, 18);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 0.62, metalness: 0.22 });

  const rotorGeo = new THREE.CylinderGeometry(radius * 0.53, radius * 0.53, 0.022, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf2,
    map: createBrakeRotorTexture(),
    roughness: 0.32,
    metalness: 0.72,
  });

  const caliperGeo = new THREE.BoxGeometry(0.046, 0.125, 0.08);
  const caliperMat = new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.38, metalness: 0.25 });

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.44,
    roughness: 0.30,
    envMapIntensity: 1.05,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: lipColor,
    metalness: 0.72,
    roughness: 0.22,
    envMapIntensity: 1.15,
  });

  const lipGeo = new THREE.TorusGeometry(radius * 0.63, 0.017, 10, 22);
  lipGeo.rotateY(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.04, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const spokeThick = spokes >= 8 ? 0.042 : 0.060;
  const spokeGeo = new THREE.BoxGeometry(0.026, radius * 0.60, spokeThick);

  const frontPivots = [];
  const wheelSpins = [];
  const coords = [
    [trackHalf, radius, wheelbaseFront, true, 1],
    [-trackHalf, radius, wheelbaseFront, true, -1],
    [trackHalf, radius, wheelbaseRear, false, 1],
    [-trackHalf, radius, wheelbaseRear, false, -1],
  ];

  for (const [wx, wy, wz, isFront, sideSign] of coords) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);

    // Non-spinning colored brake caliper tucked cleanly behind the spokes
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(sideSign * width * 0.16, 0.04, isFront ? -0.11 : 0.11);
    pivot.add(caliper);

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    spinGroup.add(new THREE.Mesh(tireGeo, tireMat));

    // Hollow outer & inner tire sidewall rings
    const outerDisk = new THREE.Mesh(sidewallDiskGeo, tireMat);
    outerDisk.position.x = sideSign * width * 0.48;
    spinGroup.add(outerDisk);

    const innerDisk = new THREE.Mesh(sidewallDiskGeo, tireMat);
    innerDisk.position.x = -sideSign * width * 0.48;
    spinGroup.add(innerDisk);

    // Recessed inner barrel shifted inward away from outer wheel face
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.x = -sideSign * width * 0.22;
    spinGroup.add(barrel);

    const outerSidewall = new THREE.Mesh(sidewallGeo, tireMat);
    outerSidewall.position.x = sideSign * width * 0.36;
    spinGroup.add(outerSidewall);

    // Metallic ventilated brake rotor disc clearly visible behind spokes
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = sideSign * width * 0.12;
    spinGroup.add(rotor);

    // Flush outer lip + recessed spokes + center hub (never sticks past tire wall)
    const outerFaceX = sideSign * width * 0.40;
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.x = sideSign * width * 0.44;
    spinGroup.add(lip);

    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.position.x = outerFaceX - sideSign * 0.025;
    spinGroup.add(hub);

    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      const rMid = radius * 0.31;
      spoke.position.set(outerFaceX - sideSign * 0.032, Math.cos(a) * rMid, Math.sin(a) * rMid);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }

    root.add(pivot);
    if (isFront) frontPivots.push(pivot);
    wheelSpins.push(spinGroup);
  }

  return { frontPivots, wheelSpins };
}

function addWheelArchFlares(parent, { x, frontZ, rearZ, radius = 0.40, mat }) {
  const archGeo = new THREE.TorusGeometry(radius, 0.036, 8, 18, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const wz of [frontZ, rearZ]) {
      const arch = new THREE.Mesh(archGeo, mat);
      arch.position.set(side * x, 0.35, wz);
      parent.add(arch);
    }
  }
}

function addGroundLighting(root, modelId, isPlayer) {
  // Grounded ambient-occlusion contact shadow directly under the chassis (no flashy neon underglow!)
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 5.05),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.015, 0);
  root.add(shadowMesh);

  // Subtle realistic warm-white headlight road projection (Night & Sunset only)
  const poolMat = new THREE.MeshBasicMaterial({
    map: createHeadlightPoolTexture(),
    transparent: true,
    opacity: isPlayer ? 0.48 : 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 16.5), poolMat);
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(0, 0.032, 9.6);
  root.add(poolMesh);

  return {
    setNightLights(mode) {
      const isDay = mode === 'day';
      const isSunset = mode === 'sunset';
      poolMesh.visible = !isDay;
      shadowMesh.material.opacity = isDay ? 0.62 : isSunset ? 0.68 : 0.80;
      if (isSunset) {
        poolMat.opacity = isPlayer ? 0.22 : 0.12;
      } else if (!isDay) {
        poolMat.opacity = isPlayer ? 0.48 : 0.28;
      }
    },
  };
}

// ============================================================================
// 1. AE86 — Takumi Fujiwara's Toyota Sprinter Trueno GT-APEX (Sculpted 3-Door)
// ============================================================================
function buildAE86(tiltGroup, root) {
  const pandaWhite = createPaintMaterial({ color: 0xe4e8ee, roughness: 0.28, metalness: 0.14, clearcoat: 0.82, clearcoatRoughness: 0.12 });
  const pandaBlack = createPaintMaterial({ color: 0x222731, roughness: 0.36, metalness: 0.20, clearcoat: 0.65, clearcoatRoughness: 0.18 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.72, metalness: 0.08 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa6343e });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xdca04c });
  const fogMat = new THREE.MeshBasicMaterial({ color: 0xe6cb78 });
  const reverseMat = new THREE.MeshBasicMaterial({ color: 0xd8e0e8 });

  // Sculpted lower panda-black skirt & wraparound tapered bumpers
  const lowerStations = [
    { z: -2.14, ring: makeBodyRing({ wBot: 0.80, yBot: 0.27, wMid: 0.88, yMid: 0.42, wTop: 0.86, yTop: 0.56, crown: 0.01 }) },
    { z: -1.90, ring: makeBodyRing({ wBot: 0.88, yBot: 0.24, wMid: 0.94, yMid: 0.40, wTop: 0.93, yTop: 0.56, crown: 0.01 }) },
    { z: -1.24, ring: makeBodyRing({ wBot: 0.91, yBot: 0.23, wMid: 0.97, yMid: 0.41, wTop: 0.96, yTop: 0.56, crown: 0.01 }) },
    { z: 0.0,   ring: makeBodyRing({ wBot: 0.88, yBot: 0.22, wMid: 0.93, yMid: 0.40, wTop: 0.92, yTop: 0.55, crown: 0.01 }) },
    { z: 1.26,  ring: makeBodyRing({ wBot: 0.90, yBot: 0.23, wMid: 0.96, yMid: 0.40, wTop: 0.95, yTop: 0.55, crown: 0.01 }) },
    { z: 1.94,  ring: makeBodyRing({ wBot: 0.86, yBot: 0.24, wMid: 0.92, yMid: 0.39, wTop: 0.90, yTop: 0.54, crown: 0.01 }) },
    { z: 2.15,  ring: makeBodyRing({ wBot: 0.78, yBot: 0.28, wMid: 0.86, yMid: 0.40, wTop: 0.84, yTop: 0.53, crown: 0.01 }) },
  ];
  tiltGroup.add(buildLoftedShell(lowerStations, pandaBlack));

  // Sculpted upper panda-white wedge body with flared haunches & gently crowned hood
  const upperStations = [
    { z: -2.10, ring: makeBodyRing({ wBot: 0.87, yBot: 0.55, wMid: 0.89, yMid: 0.74, wTop: 0.83, yTop: 0.88, crown: 0.02 }) },
    { z: -1.80, ring: makeBodyRing({ wBot: 0.93, yBot: 0.55, wMid: 0.95, yMid: 0.75, wTop: 0.88, yTop: 0.89, crown: 0.025 }) },
    { z: -1.24, ring: makeBodyRing({ wBot: 0.96, yBot: 0.55, wMid: 0.98, yMid: 0.75, wTop: 0.89, yTop: 0.89, crown: 0.025 }) },
    { z: 0.0,   ring: makeBodyRing({ wBot: 0.92, yBot: 0.54, wMid: 0.94, yMid: 0.73, wTop: 0.86, yTop: 0.86, crown: 0.02 }) },
    { z: 0.82,  ring: makeBodyRing({ wBot: 0.93, yBot: 0.54, wMid: 0.95, yMid: 0.72, wTop: 0.87, yTop: 0.84, crown: 0.025 }) },
    { z: 1.26,  ring: makeBodyRing({ wBot: 0.95, yBot: 0.54, wMid: 0.96, yMid: 0.71, wTop: 0.87, yTop: 0.81, crown: 0.03 }) },
    { z: 1.88,  ring: makeBodyRing({ wBot: 0.90, yBot: 0.53, wMid: 0.90, yMid: 0.68, wTop: 0.82, yTop: 0.75, crown: 0.025 }) },
    { z: 2.11,  ring: makeBodyRing({ wBot: 0.84, yBot: 0.52, wMid: 0.83, yMid: 0.62, wTop: 0.76, yTop: 0.68, crown: 0.015 }) },
  ];
  tiltGroup.add(buildLoftedShell(upperStations, pandaWhite));

  // Signature black beltline molding stripe hugging the waist
  const beltStations = [
    { z: -2.09, ring: makeBodyRing({ wBot: 0.89, yBot: 0.58, wMid: 0.90, yMid: 0.615, wTop: 0.89, yTop: 0.65, crown: 0 }) },
    { z: -1.24, ring: makeBodyRing({ wBot: 0.975, yBot: 0.58, wMid: 0.985, yMid: 0.615, wTop: 0.975, yTop: 0.65, crown: 0 }) },
    { z: 0.0,   ring: makeBodyRing({ wBot: 0.945, yBot: 0.57, wMid: 0.952, yMid: 0.605, wTop: 0.945, yTop: 0.64, crown: 0 }) },
    { z: 1.26,  ring: makeBodyRing({ wBot: 0.968, yBot: 0.57, wMid: 0.975, yMid: 0.605, wTop: 0.968, yTop: 0.64, crown: 0 }) },
    { z: 2.08,  ring: makeBodyRing({ wBot: 0.855, yBot: 0.55, wMid: 0.86, yMid: 0.585, wTop: 0.855, yTop: 0.615, crown: 0 }) },
  ];
  tiltGroup.add(buildLoftedShell(beltStations, pandaBlack));

  // Tapered 3-door hatchback greenhouse with true automotive tumblehome (roof narrower than beltline!)
  const cabinStations = [
    { z: -1.94, ring: makeBodyRing({ wBot: 0.82, yBot: 0.87, wMid: 0.80, yMid: 0.89, wTop: 0.76, yTop: 0.91, crown: 0.02 }) },
    { z: -0.96, ring: makeBodyRing({ wBot: 0.83, yBot: 0.87, wMid: 0.74, yMid: 1.12, wTop: 0.63, yTop: 1.29, crown: 0.045 }) },
    { z: 0.16,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.85, wMid: 0.73, yMid: 1.11, wTop: 0.62, yTop: 1.28, crown: 0.045 }) },
    { z: 0.82,  ring: makeBodyRing({ wBot: 0.83, yBot: 0.83, wMid: 0.81, yMid: 0.84, wTop: 0.77, yTop: 0.86, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, pandaWhite));

  // Tapered front windshield & rear hatch glass (curved dome + defroster lines!) + sloped side windows
  addTaperedGlassQuad(tiltGroup, { zBot: 0.74, yBot: 0.875, wBot: 0.69, crownBot: 0.025, zTop: 0.18, yTop: 1.275, wTop: 0.56, crownTop: 0.048, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.84, yBot: 0.925, wBot: 0.68, crownBot: 0.024, zTop: -0.98, yTop: 1.285, wTop: 0.56, crownTop: 0.048, offset: 0.032, mat: rearGlassMat });
  addRearWiper(tiltGroup, { y: 0.97, z: -1.82, angleX: 0.36 });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.60, zFrontBot: 0.62, yBot: 0.89, wBot: 0.825,
    yMid: 1.11, wMid: 0.742,
    zRearTop: -0.92, zFrontTop: 0.16, yTop: 1.25, wTop: 0.635,
    bPillarZ: -0.32,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.25, y: 1.0 });

  // Wheel arch flares
  addWheelArchFlares(tiltGroup, { x: 0.955, frontZ: 1.26, rearZ: -1.24, radius: 0.40, mat: pandaBlack });

  // Raised pop-up headlights & front fog lamps
  addPopUpHeadlights(tiltGroup, { bodyMat: pandaWhite, trimMat: pandaBlack, x: 0.55, y: 0.77, z: 1.80, width: 0.36 });

  const noseSlot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.06), pandaBlack);
  noseSlot.position.set(0, 0.64, 2.09);
  tiltGroup.add(noseSlot);

  for (const side of [-1, 1]) {
    const fog = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.05), fogMat);
    fog.position.set(side * 0.50, 0.41, 2.15);
    tiltGroup.add(fog);

    const turn = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.075, 0.05), amberMat);
    turn.position.set(side * 0.71, 0.50, 2.12);
    tiltGroup.add(turn);
  }

  // Sculpted black rubber hatch ducktail spoiler with subtle center kick
  const ducktail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.24), rubberMat);
  ducktail.position.set(0, 0.94, -1.96);
  ducktail.rotation.x = 0.24;
  tiltGroup.add(ducktail);

  // Kouki rear taillight bar + black horizontal trim ribs + chrome TRUENO rear badge + crimson glow bloom!
  const tailBarBg = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.23, 0.06), rubberMat);
  tailBarBg.position.set(0, 0.73, -2.105);
  tiltGroup.add(tailBarBg);

  for (const side of [-1, 1]) {
    const redOuter = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.13, 0.04), tailMat);
    redOuter.position.set(side * 0.54, 0.73, -2.13);
    tiltGroup.add(redOuter);

    const redInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.04), tailMat);
    redInner.position.set(side * 0.33, 0.73, -2.13);
    tiltGroup.add(redInner);

    const amberOuter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.04), amberMat);
    amberOuter.position.set(side * 0.73, 0.73, -2.13);
    tiltGroup.add(amberOuter);

    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.04), reverseMat);
    revLens.position.set(side * 0.16, 0.73, -2.13);
    tiltGroup.add(revLens);
  }

  // Signature Kouki horizontal black pinstripe across the taillight lenses
  const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.016, 0.048), rubberMat);
  tailStripe.position.set(0, 0.73, -2.132);
  tiltGroup.add(tailStripe);

  const truenoBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.11),
    new THREE.MeshBasicMaterial({ map: createBadgeTexture('TRUENO', '', '#ffffff'), transparent: true })
  );
  truenoBadge.position.set(0, 0.855, -2.115);
  truenoBadge.rotation.y = Math.PI;
  tiltGroup.add(truenoBadge);

  const bloomMats = addTaillightBloom(tiltGroup, [
    [0.46, 0.73, -2.17, 0.86, 0.42],
    [-0.46, 0.73, -2.17, 0.86, 0.42],
  ]);

  // Rear diffuser + single chrome/burnt-titanium exhaust
  addRearDiffuser(tiltGroup, { z: -2.06, width: 1.38, y: 0.26, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [[0.50, 0.24, -2.16, 0.064, 0.06]]);

  // Canon 藤原とうふ店 (自家用) decal on the RIGHT (-X) door ONLY!
  const tofuTex = createFujiwaraDecalTexture();
  const tofuDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.14, 0.27),
    new THREE.MeshBasicMaterial({ map: tofuTex, transparent: true })
  );
  tofuDecal.position.set(-0.955, 0.73, 0.04);
  tofuDecal.rotation.y = -Math.PI / 2;
  tiltGroup.add(tofuDecal);

  addAeroMirrors(tiltGroup, { mat: pandaBlack, x: 0.79, y: 0.91, z: 0.56 });
  addPlates(tiltGroup, {
    region: '群馬 55',
    kana: 'お',
    number: '13-954',
    frontZ: 2.165,
    frontY: 0.39,
    rearZ: -2.14,
    rearY: 0.44,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.26,
    wheelbaseRear: -1.24,
    trackHalf: 0.78,
    rimColor: 0x525b6a,
    lipColor: 0xcfd7e2,
    spokes: 8,
    caliperColor: 0xc9424b,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
      for (const m of bloomMats) m.opacity = active ? 0.82 : 0.34;
    },
  };
}

// ============================================================================
// 2. FD3S — Keisuke Takahashi's Mazda RX-7 Type R (Sculpted Curvaceous Fastback)
// ============================================================================
function buildFD3S(tiltGroup, root) {
  const yellowMat = createPaintMaterial({ color: 0xdeb94f, roughness: 0.25, metalness: 0.20, clearcoat: 0.85, clearcoatRoughness: 0.11 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.48, metalness: 0.20 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa6343e });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xdca04c });

  // Curvaceous low-slung FD3S body with wide sculpted rear haunches & coke-bottle waist!
  const bodyStations = [
    { z: -2.16, ring: makeBodyRing({ wBot: 0.82, yBot: 0.27, wMid: 0.90, yMid: 0.56, wTop: 0.84, yTop: 0.82, crown: 0.03 }) },
    { z: -1.86, ring: makeBodyRing({ wBot: 0.92, yBot: 0.24, wMid: 1.00, yMid: 0.57, wTop: 0.92, yTop: 0.85, crown: 0.035 }) },
    { z: -1.26, ring: makeBodyRing({ wBot: 0.94, yBot: 0.23, wMid: 1.03, yMid: 0.58, wTop: 0.94, yTop: 0.86, crown: 0.035 }) },
    { z: -0.10, ring: makeBodyRing({ wBot: 0.89, yBot: 0.22, wMid: 0.95, yMid: 0.55, wTop: 0.88, yTop: 0.81, crown: 0.03 }) },
    { z: 0.72,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.22, wMid: 0.97, yMid: 0.54, wTop: 0.89, yTop: 0.78, crown: 0.035 }) },
    { z: 1.32,  ring: makeBodyRing({ wBot: 0.93, yBot: 0.23, wMid: 0.99, yMid: 0.52, wTop: 0.89, yTop: 0.75, crown: 0.04 }) },
    { z: 1.94,  ring: makeBodyRing({ wBot: 0.87, yBot: 0.24, wMid: 0.92, yMid: 0.46, wTop: 0.83, yTop: 0.65, crown: 0.03 }) },
    { z: 2.18,  ring: makeBodyRing({ wBot: 0.76, yBot: 0.27, wMid: 0.82, yMid: 0.41, wTop: 0.74, yTop: 0.54, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, yellowMat));

  // Carbon chin splitter & side skirts
  const chinLip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.34), trimMat);
  chinLip.position.set(0, 0.22, 2.02);
  tiltGroup.add(chinLip);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.85), trimMat);
    skirt.position.set(side * 0.93, 0.23, 0.0);
    tiltGroup.add(skirt);
  }

  // Sleek teardrop bubble cabin with dramatic tumblehome
  const cabinStations = [
    { z: -1.86, ring: makeBodyRing({ wBot: 0.80, yBot: 0.84, wMid: 0.76, yMid: 0.86, wTop: 0.70, yTop: 0.87, crown: 0.025 }) },
    { z: -0.78, ring: makeBodyRing({ wBot: 0.82, yBot: 0.82, wMid: 0.71, yMid: 1.05, wTop: 0.58, yTop: 1.19, crown: 0.05 }) },
    { z: 0.02,  ring: makeBodyRing({ wBot: 0.80, yBot: 0.80, wMid: 0.70, yMid: 1.05, wTop: 0.58, yTop: 1.20, crown: 0.05 }) },
    { z: 0.74,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.77, wMid: 0.78, yMid: 0.79, wTop: 0.74, yTop: 0.80, crown: 0.025 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, yellowMat));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.68, yBot: 0.815, wBot: 0.67, crownBot: 0.028, zTop: 0.04, yTop: 1.195, wTop: 0.53, crownTop: 0.054, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.75, yBot: 0.885, wBot: 0.64, crownBot: 0.028, zTop: -0.80, yTop: 1.195, wTop: 0.53, crownTop: 0.054, offset: 0.032, mat: rearGlassMat });
  addRearWiper(tiltGroup, { y: 0.91, z: -1.72, angleX: 0.34 });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.34, zFrontBot: 0.54, yBot: 0.82, wBot: 0.815,
    yMid: 1.05, wMid: 0.715,
    zRearTop: -0.72, zFrontTop: 0.04, yTop: 1.16, wTop: 0.59,
    bPillarZ: -0.44,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.3, y: 0.94 });

  // Raised pop-up headlights + smiling front mouth + bumper combo lights
  addPopUpHeadlights(tiltGroup, { bodyMat: yellowMat, trimMat, x: 0.56, y: 0.70, z: 1.78, width: 0.35 });

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.16, 0.07), trimMat);
  mouth.position.set(0, 0.35, 2.16);
  tiltGroup.add(mouth);

  for (const side of [-1, 1]) {
    const combo = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.05), amberMat);
    combo.position.set(side * 0.62, 0.47, 2.13);
    tiltGroup.add(combo);

    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.24), trimMat);
    vent.position.set(side * 0.96, 0.44, 0.84);
    tiltGroup.add(vent);
  }

  // Sculpted curved Type-R yellow rear wing with pylons & swept endplates
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.065, 0.30), yellowMat);
  wingBlade.position.set(0, 1.11, -1.96);
  wingBlade.rotation.x = 0.08;
  tiltGroup.add(wingBlade);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.28, 0.22), yellowMat);
    pylon.position.set(side * 0.58, 0.97, -1.94);
    tiltGroup.add(pylon);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.20, 0.36), yellowMat);
    endplate.position.set(side * 0.91, 1.09, -1.96);
    tiltGroup.add(endplate);
  }

  // Full-width smoked taillight bar with 3 glowing round crimson pods per side (6 total!) + bloom
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.20, 0.06), trimMat);
  tailBar.position.set(0, 0.68, -2.145);
  tiltGroup.add(tailBar);

  const podGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16);
  podGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const ox of [0.36, 0.54, 0.71]) {
      const pod = new THREE.Mesh(podGeo, tailMat);
      pod.position.set(side * ox, 0.68, -2.172);
      tiltGroup.add(pod);
    }
  }

  const bloomMats = addTaillightBloom(tiltGroup, [
    [0.54, 0.68, -2.21, 0.92, 0.42],
    [-0.54, 0.68, -2.21, 0.92, 0.42],
  ]);

  // Rear diffuser + angled single large exhaust
  addRearDiffuser(tiltGroup, { z: -2.08, width: 1.44, y: 0.25, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [[-0.56, 0.24, -2.19, 0.076, -0.14]]);

  // 赤城 RedSuns side decals (positioned cleanly proud of the curved coke-bottle waist!)
  const redsunsTex = createTeamDecalTexture('赤城', 'RedSuns', {
    kanjiColor: '#16181f',
    engColor: '#c91b26',
    accentColor: '#16181f',
  });
  const decalMat = new THREE.MeshBasicMaterial({ map: redsunsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.21), decalMat);
    decal.position.set(side * 0.985, 0.58, -0.14);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addAeroMirrors(tiltGroup, { mat: yellowMat, x: 0.78, y: 0.87, z: 0.44 });
  addPlates(tiltGroup, {
    region: '群馬 33',
    kana: 'よ',
    number: '63-887',
    frontZ: 2.20,
    frontY: 0.36,
    rearZ: -2.165,
    rearY: 0.43,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.28,
    wheelbaseRear: -1.26,
    trackHalf: 0.82,
    rimColor: 0xcfa94a,
    lipColor: 0xe4d4a6,
    spokes: 5,
    caliperColor: 0xc94848,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
      for (const m of bloomMats) m.opacity = active ? 0.82 : 0.34;
    },
  };
}

// ============================================================================
// 3. FC3S — Ryosuke Takahashi's Mazda Savanna RX-7 ∞ III (Sculpted Wedge)
// ============================================================================
function buildFC3S(tiltGroup, root) {
  const whiteMat = createPaintMaterial({ color: 0xe4e8ef, roughness: 0.26, metalness: 0.16, clearcoat: 0.84, clearcoatRoughness: 0.12 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x20252f, roughness: 0.48, metalness: 0.18 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa6343e });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xdca04c });

  // Sculpted late-80s wedge coupe body with flared fenders & tapered nose/tail
  const bodyStations = [
    { z: -2.16, ring: makeBodyRing({ wBot: 0.82, yBot: 0.28, wMid: 0.90, yMid: 0.56, wTop: 0.84, yTop: 0.84, crown: 0.02 }) },
    { z: -1.86, ring: makeBodyRing({ wBot: 0.90, yBot: 0.24, wMid: 0.96, yMid: 0.57, wTop: 0.89, yTop: 0.86, crown: 0.025 }) },
    { z: -1.26, ring: makeBodyRing({ wBot: 0.92, yBot: 0.23, wMid: 0.98, yMid: 0.58, wTop: 0.91, yTop: 0.86, crown: 0.025 }) },
    { z: 0.0,   ring: makeBodyRing({ wBot: 0.89, yBot: 0.23, wMid: 0.94, yMid: 0.56, wTop: 0.87, yTop: 0.82, crown: 0.025 }) },
    { z: 1.28,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.23, wMid: 0.97, yMid: 0.54, wTop: 0.88, yTop: 0.77, crown: 0.03 }) },
    { z: 1.94,  ring: makeBodyRing({ wBot: 0.86, yBot: 0.25, wMid: 0.91, yMid: 0.48, wTop: 0.82, yTop: 0.68, crown: 0.025 }) },
    { z: 2.18,  ring: makeBodyRing({ wBot: 0.78, yBot: 0.28, wMid: 0.84, yMid: 0.43, wTop: 0.75, yTop: 0.56, crown: 0.015 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, whiteMat));

  // Signature black wraparound beltline molding
  const beltStations = [
    { z: -2.14, ring: makeBodyRing({ wBot: 0.91, yBot: 0.56, wMid: 0.915, yMid: 0.59, wTop: 0.91, yTop: 0.625, crown: 0 }) },
    { z: -1.26, ring: makeBodyRing({ wBot: 0.985, yBot: 0.56, wMid: 0.992, yMid: 0.59, wTop: 0.985, yTop: 0.625, crown: 0 }) },
    { z: 0.0,   ring: makeBodyRing({ wBot: 0.95, yBot: 0.55, wMid: 0.956, yMid: 0.58, wTop: 0.95, yTop: 0.615, crown: 0 }) },
    { z: 1.28,  ring: makeBodyRing({ wBot: 0.975, yBot: 0.54, wMid: 0.982, yMid: 0.57, wTop: 0.975, yTop: 0.605, crown: 0 }) },
    { z: 2.13,  ring: makeBodyRing({ wBot: 0.855, yBot: 0.52, wMid: 0.86, yMid: 0.545, wTop: 0.855, yTop: 0.575, crown: 0 }) },
  ];
  tiltGroup.add(buildLoftedShell(beltStations, trimMat));

  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.28), trimMat);
  frontLip.position.set(0, 0.23, 2.04);
  tiltGroup.add(frontLip);

  // Tapered fastback greenhouse
  const cabinStations = [
    { z: -1.94, ring: makeBodyRing({ wBot: 0.82, yBot: 0.85, wMid: 0.78, yMid: 0.87, wTop: 0.72, yTop: 0.88, crown: 0.02 }) },
    { z: -0.84, ring: makeBodyRing({ wBot: 0.82, yBot: 0.84, wMid: 0.72, yMid: 1.07, wTop: 0.60, yTop: 1.22, crown: 0.045 }) },
    { z: 0.06,  ring: makeBodyRing({ wBot: 0.81, yBot: 0.82, wMid: 0.71, yMid: 1.06, wTop: 0.59, yTop: 1.22, crown: 0.045 }) },
    { z: 0.74,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.79, wMid: 0.79, yMid: 0.81, wTop: 0.74, yTop: 0.82, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, whiteMat));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.67, yBot: 0.835, wBot: 0.67, crownBot: 0.025, zTop: 0.08, yTop: 1.215, wTop: 0.54, crownTop: 0.048, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.83, yBot: 0.895, wBot: 0.65, crownBot: 0.024, zTop: -0.86, yTop: 1.215, wTop: 0.55, crownTop: 0.048, offset: 0.032, mat: rearGlassMat });
  addRearWiper(tiltGroup, { y: 0.92, z: -1.80, angleX: 0.34 });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.60, zFrontBot: 0.54, yBot: 0.85, wBot: 0.815,
    yMid: 1.07, wMid: 0.722,
    zRearTop: -0.78, zFrontTop: 0.08, yTop: 1.18, wTop: 0.605,
    bPillarZ: -0.40,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.28, y: 0.96 });

  // Asymmetric off-center Turbo II hood scoop (left side of hood, +X)
  const scoopHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.52), whiteMat);
  scoopHousing.position.set(0.28, 0.80, 1.22);
  scoopHousing.rotation.x = 0.08;
  tiltGroup.add(scoopHousing);

  const scoopOpening = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.06), trimMat);
  scoopOpening.position.set(0.28, 0.81, 1.48);
  tiltGroup.add(scoopOpening);

  addPopUpHeadlights(tiltGroup, { bodyMat: whiteMat, trimMat, x: 0.56, y: 0.74, z: 1.84, width: 0.36 });

  const frontIntake = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.07), trimMat);
  frontIntake.position.set(0, 0.36, 2.16);
  tiltGroup.add(frontIntake);

  for (const side of [-1, 1]) {
    const turn = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.05), amberMat);
    turn.position.set(side * 0.64, 0.48, 2.14);
    tiltGroup.add(turn);
  }

  // Subtle white contoured hatch lip spoiler
  const lipSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.075, 0.22), whiteMat);
  lipSpoiler.position.set(0, 0.89, -2.02);
  lipSpoiler.rotation.x = 0.16;
  tiltGroup.add(lipSpoiler);

  // Smoked rear panel with twin square crimson tail clusters per side + bloom
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 0.06), trimMat);
  tailPanel.position.set(0, 0.69, -2.145);
  tiltGroup.add(tailPanel);

  for (const side of [-1, 1]) {
    for (const ox of [0.34, 0.56]) {
      const sqLens = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), tailMat);
      sqLens.position.set(side * ox, 0.69, -2.172);
      tiltGroup.add(sqLens);
    }
    const amberOuter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), amberMat);
    amberOuter.position.set(side * 0.74, 0.69, -2.172);
    tiltGroup.add(amberOuter);
  }

  const bloomMats = addTaillightBloom(tiltGroup, [
    [0.48, 0.69, -2.21, 0.88, 0.42],
    [-0.48, 0.69, -2.21, 0.88, 0.42],
  ]);

  // Rear diffuser + dual symmetrical chrome exhausts
  addRearDiffuser(tiltGroup, { z: -2.08, width: 1.42, y: 0.25, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [
    [0.56, 0.24, -2.19, 0.064, 0],
    [-0.56, 0.24, -2.19, 0.064, 0],
  ]);

  // 赤城 RedSuns decals
  const redsunsTex = createTeamDecalTexture('赤城', 'RedSuns', {
    kanjiColor: '#141822',
    engColor: '#d41c28',
    accentColor: '#d41c28',
  });
  const decalMat = new THREE.MeshBasicMaterial({ map: redsunsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.23), decalMat);
    decal.position.set(side * 0.948, 0.70, -0.10);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addAeroMirrors(tiltGroup, { mat: whiteMat, x: 0.78, y: 0.89, z: 0.46 });
  addPlates(tiltGroup, {
    region: '群馬 58',
    kana: 'ぬ',
    number: '13-137',
    frontZ: 2.20,
    frontY: 0.37,
    rearZ: -2.165,
    rearY: 0.43,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.28,
    wheelbaseRear: -1.26,
    trackHalf: 0.80,
    rimColor: 0xd4dce6,
    lipColor: 0xe6ecf4,
    spokes: 5,
    caliperColor: 0xc9424b,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
      for (const m of bloomMats) m.opacity = active ? 0.82 : 0.34;
    },
  };
}

// ============================================================================
// 4. R32 — Takeshi Nakazato's Nissan Skyline GT-R (BNR32 Muscular 3-Box Coupe)
// ============================================================================
function buildR32(tiltGroup, root) {
  const blackPearl = createPaintMaterial({ color: 0x354052, roughness: 0.26, metalness: 0.24, clearcoat: 0.82, clearcoatRoughness: 0.12 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.52, metalness: 0.20 });
  const intercoolerMat = new THREE.MeshStandardMaterial({ color: 0xc4d0de, roughness: 0.28, metalness: 0.72 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xebf1f8 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xdca04c });
  const tailRingMat = new THREE.MeshBasicMaterial({ color: 0xb03640 });
  const tailCoreMat = new THREE.MeshBasicMaterial({ color: 0x5c2026 });

  // Muscular 3-box BNR32 body with wide flared boxy fenders & flat horizontal trunk deck
  const bodyStations = [
    { z: -2.24, ring: makeBodyRing({ wBot: 0.84, yBot: 0.28, wMid: 0.92, yMid: 0.62, wTop: 0.86, yTop: 0.90, crown: 0.02 }) },
    { z: -1.92, ring: makeBodyRing({ wBot: 0.93, yBot: 0.24, wMid: 1.01, yMid: 0.62, wTop: 0.93, yTop: 0.91, crown: 0.025 }) },
    { z: -1.30, ring: makeBodyRing({ wBot: 0.95, yBot: 0.23, wMid: 1.03, yMid: 0.63, wTop: 0.94, yTop: 0.91, crown: 0.025 }) },
    { z: -0.05, ring: makeBodyRing({ wBot: 0.90, yBot: 0.23, wMid: 0.95, yMid: 0.60, wTop: 0.89, yTop: 0.88, crown: 0.02 }) },
    { z: 0.84,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.23, wMid: 0.96, yMid: 0.60, wTop: 0.90, yTop: 0.87, crown: 0.025 }) },
    { z: 1.34,  ring: makeBodyRing({ wBot: 0.94, yBot: 0.23, wMid: 1.01, yMid: 0.59, wTop: 0.92, yTop: 0.85, crown: 0.03 }) },
    { z: 2.04,  ring: makeBodyRing({ wBot: 0.88, yBot: 0.25, wMid: 0.94, yMid: 0.56, wTop: 0.87, yTop: 0.80, crown: 0.02 }) },
    { z: 2.25,  ring: makeBodyRing({ wBot: 0.80, yBot: 0.28, wMid: 0.88, yMid: 0.54, wTop: 0.82, yTop: 0.74, crown: 0.015 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, blackPearl));

  // Distinct 3-box notchback greenhouse (tapers inward at roof, ends cleanly at z = -1.34 leaving flat trunk deck!)
  const cabinStations = [
    { z: -1.34, ring: makeBodyRing({ wBot: 0.84, yBot: 0.89, wMid: 0.82, yMid: 0.91, wTop: 0.78, yTop: 0.92, crown: 0.02 }) },
    { z: -0.78, ring: makeBodyRing({ wBot: 0.84, yBot: 0.88, wMid: 0.75, yMid: 1.14, wTop: 0.64, yTop: 1.32, crown: 0.045 }) },
    { z: 0.24,  ring: makeBodyRing({ wBot: 0.84, yBot: 0.86, wMid: 0.74, yMid: 1.13, wTop: 0.64, yTop: 1.32, crown: 0.045 }) },
    { z: 0.84,  ring: makeBodyRing({ wBot: 0.84, yBot: 0.85, wMid: 0.82, yMid: 0.87, wTop: 0.78, yTop: 0.88, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, blackPearl));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.77, yBot: 0.895, wBot: 0.71, crownBot: 0.024, zTop: 0.26, yTop: 1.315, wTop: 0.58, crownTop: 0.048, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.27, yBot: 0.935, wBot: 0.71, crownBot: 0.024, zTop: -0.80, yTop: 1.315, wTop: 0.58, crownTop: 0.048, offset: 0.032, mat: rearGlassMat });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.16, zFrontBot: 0.64, yBot: 0.90, wBot: 0.835,
    yMid: 1.14, wMid: 0.752,
    zRearTop: -0.74, zFrontTop: 0.24, yTop: 1.28, wTop: 0.645,
    bPillarZ: -0.30,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.26, y: 1.03 });

  // Flush recessed R32 rectangular headlights + dark bezels + amber corner markers
  for (const side of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), darkTrim);
    bezel.position.set(side * 0.56, 0.70, 2.225);
    tiltGroup.add(bezel);

    const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.105, 0.05), headMat);
    headlamp.position.set(side * 0.55, 0.70, 2.24);
    tiltGroup.add(headlamp);

    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.065), amberMat);
    corner.position.set(side * 0.78, 0.70, 2.215);
    tiltGroup.add(corner);
  }

  // Slatted front grille + red GT-R badge
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.06), darkTrim);
  grilleBg.position.set(0, 0.71, 2.238);
  tiltGroup.add(grilleBg);

  for (const sy of [0.675, 0.71, 0.745]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.014, 0.07), blackPearl);
    slat.position.set(0, sy, 2.244);
    tiltGroup.add(slat);
  }

  const gtrBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.09),
    new THREE.MeshBasicMaterial({ map: createBadgeTexture('GT-', 'R', '#ff2436'), transparent: true })
  );
  gtrBadge.position.set(-0.20, 0.71, 2.282);
  tiltGroup.add(gtrBadge);

  // Visible finned silver intercooler core!
  const icFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.21, 0.06), darkTrim);
  icFrame.position.set(0, 0.36, 2.238);
  tiltGroup.add(icFrame);

  const intercooler = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.16, 0.045), intercoolerMat);
  intercooler.position.set(0, 0.36, 2.256);
  tiltGroup.add(intercooler);

  for (const fy of [0.315, 0.348, 0.38, 0.412]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.012, 0.055), darkTrim);
    fin.position.set(0, fy, 2.262);
    tiltGroup.add(fin);
  }

  // Tall boxy GT-R trunk spoiler
  const wingTop = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.08, 0.28), blackPearl);
  wingTop.position.set(0, 1.20, -2.04);
  tiltGroup.add(wingTop);

  for (const side of [-1, 1]) {
    const sideLeg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.30, 0.28), blackPearl);
    sideLeg.position.set(side * 0.84, 1.06, -2.04);
    tiltGroup.add(sideLeg);
  }

  // Unmistakable QUAD round crimson afterburner taillights (4 glowing rings + bloom!)
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.26, 0.05), darkTrim);
  rearPanel.position.set(0, 0.73, -2.23);
  tiltGroup.add(rearPanel);

  const ringGeo = new THREE.TorusGeometry(0.084, 0.027, 8, 22);
  const coreGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16);
  coreGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    for (const ox of [0.43, 0.69]) {
      const ring = new THREE.Mesh(ringGeo, tailRingMat);
      ring.position.set(side * ox, 0.73, -2.262);
      tiltGroup.add(ring);

      const core = new THREE.Mesh(coreGeo, tailCoreMat);
      core.position.set(side * ox, 0.73, -2.255);
      tiltGroup.add(core);
    }
  }

  const bloomMats = addTaillightBloom(tiltGroup, [
    [0.56, 0.73, -2.29, 0.96, 0.46],
    [-0.56, 0.73, -2.29, 0.96, 0.46],
  ]);

  const rearBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.09),
    new THREE.MeshBasicMaterial({ map: createBadgeTexture('GT-', 'R', '#ff2436'), transparent: true })
  );
  rearBadge.position.set(-0.62, 0.845, -2.255);
  rearBadge.rotation.y = Math.PI;
  tiltGroup.add(rearBadge);

  // Rear diffuser + single large exhaust
  addRearDiffuser(tiltGroup, { z: -2.16, width: 1.48, y: 0.25, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [[0.58, 0.24, -2.27, 0.078, 0]]);

  // 妙義 NightKids decals
  const nightKidsTex = createTeamDecalTexture('妙義', 'NightKids', {
    kanjiColor: '#dce4f2',
    engColor: '#ff3646',
    accentColor: '#dce4f2',
  });
  const nkMat = new THREE.MeshBasicMaterial({ map: nightKidsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.24), nkMat);
    decal.position.set(side * 0.96, 0.73, -0.04);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addAeroMirrors(tiltGroup, { mat: blackPearl, x: 0.82, y: 0.95, z: 0.54 });
  addPlates(tiltGroup, {
    region: '群馬 33',
    kana: 'に',
    number: '26-037',
    frontZ: 2.27,
    frontY: 0.54,
    rearZ: -2.25,
    rearY: 0.44,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.32,
    wheelbaseRear: -1.30,
    trackHalf: 0.83,
    rimColor: 0x7b8799,
    lipColor: 0xc2ccd8,
    spokes: 5,
    caliperColor: 0xd9b052,
  });

  return {
    tailMat: tailRingMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailRingMat.color.setHex(active ? 0xde4652 : 0xa6343e);
      tailCoreMat.color.setHex(active ? 0xd9666e : 0x5c2026);
      for (const m of bloomMats) m.opacity = active ? 0.86 : 0.36;
    },
  };
}

// ============================================================================
// 5. GT86 — Kanata Katagiri's #86 Toyota GT86 (MF Ghost Protagonist!)
// ============================================================================
function buildGT86(tiltGroup, root) {
  const redPaint = createPaintMaterial({ color: 0xb3343e, roughness: 0.25, metalness: 0.16, clearcoat: 0.85, clearcoatRoughness: 0.11 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0xe6eaf0, map: createCarbonFiberTexture(), roughness: 0.42, metalness: 0.26 });
  const matteGrilleMat = new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.76, metalness: 0.14 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xebf1f8 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0x9e323c });

  // Modern sculpted low-slung ZN6 Toyota GT86 body with wide flared fenders & aggressive front nose
  const bodyStations = [
    { z: -2.14, ring: makeBodyRing({ wBot: 0.83, yBot: 0.27, wMid: 0.91, yMid: 0.57, wTop: 0.85, yTop: 0.84, crown: 0.03 }) },
    { z: -1.84, ring: makeBodyRing({ wBot: 0.92, yBot: 0.24, wMid: 1.00, yMid: 0.58, wTop: 0.92, yTop: 0.87, crown: 0.035 }) },
    { z: -1.26, ring: makeBodyRing({ wBot: 0.94, yBot: 0.23, wMid: 1.02, yMid: 0.59, wTop: 0.93, yTop: 0.87, crown: 0.035 }) },
    { z: -0.05, ring: makeBodyRing({ wBot: 0.89, yBot: 0.22, wMid: 0.95, yMid: 0.56, wTop: 0.88, yTop: 0.83, crown: 0.03 }) },
    { z: 0.78,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.22, wMid: 0.97, yMid: 0.55, wTop: 0.89, yTop: 0.80, crown: 0.035 }) },
    { z: 1.32,  ring: makeBodyRing({ wBot: 0.93, yBot: 0.23, wMid: 1.00, yMid: 0.54, wTop: 0.90, yTop: 0.77, crown: 0.04 }) },
    { z: 1.94,  ring: makeBodyRing({ wBot: 0.88, yBot: 0.24, wMid: 0.93, yMid: 0.48, wTop: 0.84, yTop: 0.68, crown: 0.03 }) },
    { z: 2.18,  ring: makeBodyRing({ wBot: 0.78, yBot: 0.27, wMid: 0.84, yMid: 0.42, wTop: 0.76, yTop: 0.58, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, redPaint));

  // Gloss carbon front chin splitter & side aero skirts
  const chin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.06, 0.34), carbonMat);
  chin.position.set(0, 0.22, 2.02);
  tiltGroup.add(chin);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.075, 1.90), carbonMat);
    skirt.position.set(side * 0.93, 0.23, 0.0);
    tiltGroup.add(skirt);
  }

  // Sleek low-roof GT86 coupe greenhouse
  const cabinStations = [
    { z: -1.78, ring: makeBodyRing({ wBot: 0.81, yBot: 0.86, wMid: 0.77, yMid: 0.88, wTop: 0.71, yTop: 0.89, crown: 0.025 }) },
    { z: -0.76, ring: makeBodyRing({ wBot: 0.82, yBot: 0.84, wMid: 0.72, yMid: 1.07, wTop: 0.59, yTop: 1.22, crown: 0.048 }) },
    { z: 0.08,  ring: makeBodyRing({ wBot: 0.81, yBot: 0.82, wMid: 0.71, yMid: 1.07, wTop: 0.59, yTop: 1.22, crown: 0.048 }) },
    { z: 0.76,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.79, wMid: 0.79, yMid: 0.81, wTop: 0.75, yTop: 0.82, crown: 0.025 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, redPaint));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.71, yBot: 0.835, wBot: 0.68, crownBot: 0.028, zTop: 0.08, yTop: 1.225, wTop: 0.54, crownTop: 0.052, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.70, yBot: 0.905, wBot: 0.65, crownBot: 0.028, zTop: -0.78, yTop: 1.225, wTop: 0.54, crownTop: 0.052, offset: 0.032, mat: rearGlassMat });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.32, zFrontBot: 0.56, yBot: 0.84, wBot: 0.815,
    yMid: 1.07, wMid: 0.72,
    zRearTop: -0.72, zFrontTop: 0.08, yTop: 1.19, wTop: 0.60,
    bPillarZ: -0.40,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.28, y: 0.96 });

  // Aggressive wide GT86 recessed front grille, side brake ducts & flush swept-back LED headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.19, 0.07), matteGrilleMat);
  grille.position.set(0, 0.36, 2.155);
  tiltGroup.add(grille);

  for (const side of [-1, 1]) {
    const duct = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), matteGrilleMat);
    duct.position.set(side * 0.67, 0.37, 2.155);
    duct.rotation.y = side * -0.22;
    tiltGroup.add(duct);

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.16), matteGrilleMat);
    bezel.position.set(side * 0.54, 0.605, 2.06);
    bezel.rotation.set(0.30, side * -0.20, side * -0.05);
    tiltGroup.add(bezel);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.06), headMat);
    lamp.position.set(side * 0.55, 0.618, 2.115);
    lamp.rotation.set(0.30, side * -0.20, side * -0.05);
    tiltGroup.add(lamp);
  }

  // Carbon GT rear aero wing (Kanata's Blitz/SARD MFG spec wing!)
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.055, 0.28), carbonMat);
  wingBlade.position.set(0, 1.12, -1.96);
  wingBlade.rotation.x = 0.09;
  tiltGroup.add(wingBlade);
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.18), carbonMat);
    pylon.position.set(side * 0.56, 0.99, -1.94);
    tiltGroup.add(pylon);
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.32), carbonMat);
    endplate.position.set(side * 0.90, 1.11, -1.96);
    tiltGroup.add(endplate);
  }

  // Crisp GT86 smoked rear taillights (twin circular LED rings inside dark bezel — zero glare!)
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.20, 0.06), carbonMat);
  tailPanel.position.set(0, 0.71, -2.125);
  tiltGroup.add(tailPanel);

  const ringGeo = new THREE.TorusGeometry(0.065, 0.022, 8, 20);
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(ringGeo, tailMat);
    ring.position.set(side * 0.58, 0.71, -2.162);
    tiltGroup.add(ring);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.04), tailMat);
    bar.position.set(side * 0.38, 0.71, -2.156);
    tiltGroup.add(bar);
  }

  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.10),
    new THREE.MeshBasicMaterial({ map: createBadgeTexture('GT', '86', '#ffffff'), transparent: true })
  );
  badge.position.set(0, 0.825, -2.14);
  badge.rotation.y = Math.PI;
  tiltGroup.add(badge);

  // Rear diffuser + dual symmetrical burnt-titanium exhausts
  addRearDiffuser(tiltGroup, { z: -2.06, width: 1.44, y: 0.25, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [
    [0.54, 0.24, -2.17, 0.068, 0],
    [-0.54, 0.24, -2.17, 0.068, 0],
  ]);

  // Iconic MFG #86 white door number decals on both doors!
  const numTex = createMfgNumberTexture('86', { textColor: '#ffffff', strokeColor: 'rgba(10,12,18,0.85)' });
  const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true });
  for (const side of [-1, 1]) {
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), numMat);
    num.position.set(side * 0.985, 0.60, -0.05);
    num.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(num);
  }

  addAeroMirrors(tiltGroup, { mat: carbonMat, x: 0.78, y: 0.90, z: 0.48 });
  addPlates(tiltGroup, {
    region: '湘南 300',
    kana: 'な',
    number: '86-004',
    frontZ: 2.20,
    frontY: 0.35,
    rearZ: -2.15,
    rearY: 0.44,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.28,
    wheelbaseRear: -1.26,
    trackHalf: 0.82,
    rimColor: 0x4b5362,
    lipColor: 0xcfd7e2,
    spokes: 6,
    caliperColor: 0xc9424b,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
    },
  };
}

// ============================================================================
// 6. R35 — #9 Shun Aiba's Nissan GT-R NISMO (MF Ghost Godly Fifteen)
// ============================================================================
function buildR35(tiltGroup, root) {
  const pearlWhite = createPaintMaterial({ color: 0xe4e8ee, roughness: 0.25, metalness: 0.18, clearcoat: 0.84, clearcoatRoughness: 0.11 });
  const carbonMat = createPaintMaterial({ color: 0x20252f, roughness: 0.42, metalness: 0.22, clearcoat: 0.65, clearcoatRoughness: 0.18 });
  const nismoRed = new THREE.MeshBasicMaterial({ color: 0xc4424c });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xebf1f8 });
  const tailRingMat = new THREE.MeshBasicMaterial({ color: 0xaa3640 });
  const tailCoreMat = new THREE.MeshBasicMaterial({ color: 0x5c2026 });

  // Muscular wide-body R35 GT-R NISMO proportions
  const bodyStations = [
    { z: -2.26, ring: makeBodyRing({ wBot: 0.86, yBot: 0.27, wMid: 0.95, yMid: 0.62, wTop: 0.89, yTop: 0.91, crown: 0.025 }) },
    { z: -1.92, ring: makeBodyRing({ wBot: 0.95, yBot: 0.24, wMid: 1.04, yMid: 0.63, wTop: 0.95, yTop: 0.92, crown: 0.03 }) },
    { z: -1.30, ring: makeBodyRing({ wBot: 0.97, yBot: 0.23, wMid: 1.05, yMid: 0.64, wTop: 0.96, yTop: 0.92, crown: 0.03 }) },
    { z: -0.05, ring: makeBodyRing({ wBot: 0.92, yBot: 0.23, wMid: 0.98, yMid: 0.61, wTop: 0.91, yTop: 0.89, crown: 0.025 }) },
    { z: 0.86,  ring: makeBodyRing({ wBot: 0.93, yBot: 0.23, wMid: 0.99, yMid: 0.61, wTop: 0.92, yTop: 0.87, crown: 0.03 }) },
    { z: 1.36,  ring: makeBodyRing({ wBot: 0.96, yBot: 0.23, wMid: 1.03, yMid: 0.59, wTop: 0.94, yTop: 0.84, crown: 0.035 }) },
    { z: 2.04,  ring: makeBodyRing({ wBot: 0.90, yBot: 0.24, wMid: 0.96, yMid: 0.54, wTop: 0.88, yTop: 0.76, crown: 0.025 }) },
    { z: 2.28,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.27, wMid: 0.88, yMid: 0.48, wTop: 0.82, yTop: 0.68, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, pearlWhite));

  // NISMO carbon aero kit + iconic crimson red lower accent pinstripes
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.34), carbonMat);
  splitter.position.set(0, 0.22, 2.12);
  tiltGroup.add(splitter);
  const redFrontStrip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.022, 0.04), nismoRed);
  redFrontStrip.position.set(0, 0.22, 2.285);
  tiltGroup.add(redFrontStrip);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.0), carbonMat);
    skirt.position.set(side * 0.96, 0.23, 0);
    tiltGroup.add(skirt);
    const redSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 1.96), nismoRed);
    redSkirt.position.set(side * 0.965, 0.22, 0);
    tiltGroup.add(redSkirt);
  }

  // Sculpted R35 fastback coupe greenhouse
  const cabinStations = [
    { z: -1.68, ring: makeBodyRing({ wBot: 0.84, yBot: 0.90, wMid: 0.80, yMid: 0.92, wTop: 0.75, yTop: 0.93, crown: 0.025 }) },
    { z: -0.78, ring: makeBodyRing({ wBot: 0.85, yBot: 0.89, wMid: 0.76, yMid: 1.15, wTop: 0.64, yTop: 1.32, crown: 0.048 }) },
    { z: 0.22,  ring: makeBodyRing({ wBot: 0.85, yBot: 0.87, wMid: 0.75, yMid: 1.14, wTop: 0.64, yTop: 1.32, crown: 0.048 }) },
    { z: 0.86,  ring: makeBodyRing({ wBot: 0.85, yBot: 0.85, wMid: 0.82, yMid: 0.87, wTop: 0.78, yTop: 0.88, crown: 0.025 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, pearlWhite));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.80, yBot: 0.895, wBot: 0.71, crownBot: 0.026, zTop: 0.24, yTop: 1.325, wTop: 0.58, crownTop: 0.052, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.60, yBot: 0.945, wBot: 0.70, crownBot: 0.026, zTop: -0.80, yTop: 1.325, wTop: 0.58, crownTop: 0.052, offset: 0.032, mat: rearGlassMat });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.32, zFrontBot: 0.64, yBot: 0.91, wBot: 0.845,
    yMid: 1.15, wMid: 0.76,
    zRearTop: -0.74, zFrontTop: 0.22, yTop: 1.29, wTop: 0.65,
    bPillarZ: -0.32,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.26, y: 1.03 });

  // Aggressive R35 blacked-out front grille + crimson GT-R badge + sharp swept LED headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.34, 0.10), carbonMat);
  grille.position.set(0, 0.44, 2.26);
  tiltGroup.add(grille);

  const gtrFrontBadge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.03), nismoRed);
  gtrFrontBadge.position.set(0, 0.54, 2.315);
  tiltGroup.add(gtrFrontBadge);

  for (const side of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.16), carbonMat);
    bezel.position.set(side * 0.66, 0.67, 2.19);
    bezel.rotation.set(0.22, side * -0.28, side * -0.06);
    tiltGroup.add(bezel);

    const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.075, 0.08), headMat);
    headlamp.position.set(side * 0.67, 0.685, 2.25);
    headlamp.rotation.set(0.22, side * -0.28, side * -0.06);
    tiltGroup.add(headlamp);
  }

  // Tall carbon NISMO GT-R wing
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.065, 0.30), carbonMat);
  wingBlade.position.set(0, 1.21, -2.06);
  tiltGroup.add(wingBlade);
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.30, 0.22), carbonMat);
    pylon.position.set(side * 0.68, 1.06, -2.06);
    tiltGroup.add(pylon);
    const endp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.20, 0.34), carbonMat);
    endp.position.set(side * 0.94, 1.19, -2.06);
    tiltGroup.add(endp);
  }

  // Unmistakable R35 quad round crimson tail rings (crisp, zero glare!)
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.26, 0.05), carbonMat);
  rearPanel.position.set(0, 0.75, -2.25);
  tiltGroup.add(rearPanel);

  const ringGeo = new THREE.TorusGeometry(0.086, 0.026, 8, 22);
  const coreGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16);
  coreGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const ox of [0.44, 0.72]) {
      const ring = new THREE.Mesh(ringGeo, tailRingMat);
      ring.position.set(side * ox, 0.75, -2.282);
      tiltGroup.add(ring);
      const core = new THREE.Mesh(coreGeo, tailCoreMat);
      core.position.set(side * ox, 0.75, -2.275);
      tiltGroup.add(core);
    }
  }

  // Rear diffuser + quad exhausts!
  addRearDiffuser(tiltGroup, { z: -2.18, width: 1.54, y: 0.25, strakes: 5 });
  const boostFlames = addExhausts(tiltGroup, [
    [0.64, 0.24, -2.28, 0.062, 0],
    [0.48, 0.24, -2.28, 0.062, 0],
    [-0.48, 0.24, -2.28, 0.062, 0],
    [-0.64, 0.24, -2.28, 0.062, 0],
  ]);

  // MFG #9 dark door numbers
  const numTex = createMfgNumberTexture('9', { textColor: '#121620', strokeColor: 'rgba(255,255,255,0.8)' });
  const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true });
  for (const side of [-1, 1]) {
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), numMat);
    num.position.set(side * 1.005, 0.64, -0.04);
    num.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(num);
  }

  addAeroMirrors(tiltGroup, { mat: carbonMat, x: 0.83, y: 0.96, z: 0.54 });
  addPlates(tiltGroup, {
    region: '小田原 33',
    kana: 'あ',
    number: '9-350',
    frontZ: 2.30,
    frontY: 0.46,
    rearZ: -2.275,
    rearY: 0.44,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.34,
    wheelbaseRear: -1.32,
    trackHalf: 0.84,
    rimColor: 0x2c323e,
    lipColor: 0xc44852,
    spokes: 6,
    caliperColor: 0xd9b052,
  });

  return {
    tailMat: tailRingMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailRingMat.color.setHex(active ? 0xde4652 : 0xa6343e);
      tailCoreMat.color.setHex(active ? 0xd9666e : 0x5c2026);
    },
  };
}

// ============================================================================
// 7. A110 — #4 Kouki Sawatari's Alpine A110 (MF Ghost Godly Fifteen)
// ============================================================================
function buildA110(tiltGroup, root) {
  const alpineBlue = createPaintMaterial({ color: 0x4278b8, roughness: 0.25, metalness: 0.24, clearcoat: 0.85, clearcoatRoughness: 0.11 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.48, metalness: 0.22 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xebf1f8 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa6343e });

  // Ultra-sleek curvaceous French mid-engine coupe
  const bodyStations = [
    { z: -2.10, ring: makeBodyRing({ wBot: 0.80, yBot: 0.26, wMid: 0.89, yMid: 0.55, wTop: 0.82, yTop: 0.81, crown: 0.03 }) },
    { z: -1.78, ring: makeBodyRing({ wBot: 0.90, yBot: 0.23, wMid: 0.98, yMid: 0.56, wTop: 0.90, yTop: 0.84, crown: 0.035 }) },
    { z: -1.22, ring: makeBodyRing({ wBot: 0.92, yBot: 0.22, wMid: 1.00, yMid: 0.57, wTop: 0.92, yTop: 0.84, crown: 0.035 }) },
    { z: -0.05, ring: makeBodyRing({ wBot: 0.87, yBot: 0.22, wMid: 0.93, yMid: 0.54, wTop: 0.86, yTop: 0.80, crown: 0.03 }) },
    { z: 0.72,  ring: makeBodyRing({ wBot: 0.89, yBot: 0.22, wMid: 0.95, yMid: 0.53, wTop: 0.87, yTop: 0.77, crown: 0.035 }) },
    { z: 1.28,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.23, wMid: 0.97, yMid: 0.51, wTop: 0.88, yTop: 0.74, crown: 0.04 }) },
    { z: 1.90,  ring: makeBodyRing({ wBot: 0.85, yBot: 0.24, wMid: 0.90, yMid: 0.45, wTop: 0.81, yTop: 0.64, crown: 0.03 }) },
    { z: 2.14,  ring: makeBodyRing({ wBot: 0.74, yBot: 0.27, wMid: 0.80, yMid: 0.40, wTop: 0.72, yTop: 0.54, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, alpineBlue));

  const cabinStations = [
    { z: -1.74, ring: makeBodyRing({ wBot: 0.78, yBot: 0.83, wMid: 0.74, yMid: 0.85, wTop: 0.68, yTop: 0.86, crown: 0.025 }) },
    { z: -0.74, ring: makeBodyRing({ wBot: 0.80, yBot: 0.81, wMid: 0.70, yMid: 1.04, wTop: 0.57, yTop: 1.18, crown: 0.048 }) },
    { z: 0.06,  ring: makeBodyRing({ wBot: 0.79, yBot: 0.79, wMid: 0.69, yMid: 1.04, wTop: 0.57, yTop: 1.18, crown: 0.048 }) },
    { z: 0.74,  ring: makeBodyRing({ wBot: 0.80, yBot: 0.76, wMid: 0.77, yMid: 0.78, wTop: 0.73, yTop: 0.79, crown: 0.025 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, alpineBlue));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.68, yBot: 0.805, wBot: 0.66, crownBot: 0.028, zTop: 0.06, yTop: 1.185, wTop: 0.52, crownTop: 0.052, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.66, yBot: 0.875, wBot: 0.63, crownBot: 0.028, zTop: -0.76, yTop: 1.185, wTop: 0.52, crownTop: 0.052, offset: 0.032, mat: rearGlassMat });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.26, zFrontBot: 0.54, yBot: 0.81, wBot: 0.80,
    yMid: 1.04, wMid: 0.70,
    zRearTop: -0.70, zFrontTop: 0.06, yTop: 1.15, wTop: 0.58,
    bPillarZ: -0.38,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.26, y: 0.93 });

  // Signature Alpine A110 QUAD nose lights (2 outer headlamps + 2 inner round rally pods!)
  const rallyGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 16);
  rallyGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.08), headMat);
    outer.position.set(side * 0.58, 0.58, 2.08);
    outer.rotation.y = side * -0.18;
    tiltGroup.add(outer);

    const inner = new THREE.Mesh(rallyGeo, headMat);
    inner.position.set(side * 0.30, 0.56, 2.12);
    tiltGroup.add(inner);
  }

  // Sleek horizontal Alpine X-signature LED rear tailbars
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.16, 0.05), darkTrim);
  tailPanel.position.set(0, 0.68, -2.09);
  tiltGroup.add(tailPanel);
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.04), tailMat);
    bar.position.set(side * 0.50, 0.68, -2.118);
    tiltGroup.add(bar);
  }

  // Center single racing exhaust + diffuser
  addRearDiffuser(tiltGroup, { z: -2.02, width: 1.38, y: 0.24, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [[0.0, 0.24, -2.14, 0.074, 0]]);

  // MFG #4 white door numbers
  const numTex = createMfgNumberTexture('4', { textColor: '#ffffff', strokeColor: 'rgba(8,20,48,0.8)' });
  const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true });
  for (const side of [-1, 1]) {
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.40), numMat);
    num.position.set(side * 0.965, 0.57, -0.06);
    num.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(num);
  }

  addAeroMirrors(tiltGroup, { mat: alpineBlue, x: 0.77, y: 0.86, z: 0.44 });
  addPlates(tiltGroup, {
    region: '横浜 300',
    kana: 'さ',
    number: '4-110',
    frontZ: 2.16,
    frontY: 0.35,
    rearZ: -2.115,
    rearY: 0.43,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.24,
    wheelbaseRear: -1.24,
    trackHalf: 0.80,
    rimColor: 0xcfd8e4,
    lipColor: 0xe6ecf4,
    spokes: 5,
    caliperColor: 0x568cc8,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
    },
  };
}

// ============================================================================
// 8. CAYMAN — #12 Michael Beckenbauer's Porsche 718 Cayman S (MFG Champion)
// ============================================================================
function buildCayman(tiltGroup, root) {
  const gtSilver = createPaintMaterial({ color: 0xb8c2ce, roughness: 0.24, metalness: 0.28, clearcoat: 0.85, clearcoatRoughness: 0.11 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1c212b, roughness: 0.48, metalness: 0.22 });
  const glassMat = createGlassMaterial(false);
  const rearGlassMat = createGlassMaterial(true);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xebf1f8 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xa6343e });

  // Wide-hipped mid-engine Porsche 718 Cayman sculpted shell
  const bodyStations = [
    { z: -2.14, ring: makeBodyRing({ wBot: 0.83, yBot: 0.27, wMid: 0.92, yMid: 0.56, wTop: 0.85, yTop: 0.82, crown: 0.032 }) },
    { z: -1.82, ring: makeBodyRing({ wBot: 0.93, yBot: 0.24, wMid: 1.02, yMid: 0.57, wTop: 0.93, yTop: 0.85, crown: 0.036 }) },
    { z: -1.24, ring: makeBodyRing({ wBot: 0.95, yBot: 0.23, wMid: 1.04, yMid: 0.58, wTop: 0.95, yTop: 0.85, crown: 0.036 }) },
    { z: -0.05, ring: makeBodyRing({ wBot: 0.89, yBot: 0.22, wMid: 0.95, yMid: 0.55, wTop: 0.88, yTop: 0.81, crown: 0.03 }) },
    { z: 0.74,  ring: makeBodyRing({ wBot: 0.91, yBot: 0.22, wMid: 0.97, yMid: 0.54, wTop: 0.89, yTop: 0.78, crown: 0.035 }) },
    { z: 1.30,  ring: makeBodyRing({ wBot: 0.93, yBot: 0.23, wMid: 0.99, yMid: 0.52, wTop: 0.90, yTop: 0.75, crown: 0.04 }) },
    { z: 1.92,  ring: makeBodyRing({ wBot: 0.86, yBot: 0.24, wMid: 0.91, yMid: 0.45, wTop: 0.82, yTop: 0.64, crown: 0.03 }) },
    { z: 2.16,  ring: makeBodyRing({ wBot: 0.75, yBot: 0.27, wMid: 0.81, yMid: 0.40, wTop: 0.73, yTop: 0.53, crown: 0.02 }) },
  ];
  tiltGroup.add(buildLoftedShell(bodyStations, gtSilver));

  const cabinStations = [
    { z: -1.78, ring: makeBodyRing({ wBot: 0.80, yBot: 0.84, wMid: 0.76, yMid: 0.86, wTop: 0.70, yTop: 0.87, crown: 0.026 }) },
    { z: -0.76, ring: makeBodyRing({ wBot: 0.82, yBot: 0.82, wMid: 0.71, yMid: 1.05, wTop: 0.58, yTop: 1.19, crown: 0.05 }) },
    { z: 0.04,  ring: makeBodyRing({ wBot: 0.80, yBot: 0.80, wMid: 0.70, yMid: 1.05, wTop: 0.58, yTop: 1.20, crown: 0.05 }) },
    { z: 0.74,  ring: makeBodyRing({ wBot: 0.82, yBot: 0.77, wMid: 0.78, yMid: 0.79, wTop: 0.74, yTop: 0.80, crown: 0.026 }) },
  ];
  tiltGroup.add(buildLoftedShell(cabinStations, gtSilver));

  addTaperedGlassQuad(tiltGroup, { zBot: 0.68, yBot: 0.815, wBot: 0.67, crownBot: 0.028, zTop: 0.04, yTop: 1.205, wTop: 0.53, crownTop: 0.054, offset: 0.032, mat: glassMat });
  addTaperedGlassQuad(tiltGroup, { zBot: -1.70, yBot: 0.885, wBot: 0.64, crownBot: 0.028, zTop: -0.78, yTop: 1.205, wTop: 0.53, crownTop: 0.054, offset: 0.032, mat: rearGlassMat });
  addTaperedSideWindows(tiltGroup, {
    zRearBot: -1.30, zFrontBot: 0.54, yBot: 0.82, wBot: 0.815,
    yMid: 1.05, wMid: 0.715,
    zRearTop: -0.72, zFrontTop: 0.04, yTop: 1.16, wTop: 0.59,
    bPillarZ: -0.42,
    mat: glassMat, offset: 0.022,
  });
  addInteriorSeats(tiltGroup, { z: -0.28, y: 0.94 });

  // Porsche oval swept headlights + mid-engine side intakes
  const ovalGeo = new THREE.SphereGeometry(0.14, 12, 10);
  ovalGeo.scale(1.05, 0.55, 1.45);
  for (const side of [-1, 1]) {
    const headlamp = new THREE.Mesh(ovalGeo, headMat);
    headlamp.position.set(side * 0.60, 0.62, 1.94);
    headlamp.rotation.x = 0.28;
    tiltGroup.add(headlamp);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.34), darkTrim);
    intake.position.set(side * 0.98, 0.52, -0.72);
    tiltGroup.add(intake);
  }

  // GT4-style black rear wing + Porsche full-width dark accent bar & twin crimson LED bars
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.055, 0.26), darkTrim);
  wingBlade.position.set(0, 1.08, -1.96);
  tiltGroup.add(wingBlade);
  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.16), darkTrim);
    pylon.position.set(side * 0.52, 0.96, -1.95);
    tiltGroup.add(pylon);
  }

  const tailStrip = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.15, 0.05), darkTrim);
  tailStrip.position.set(0, 0.70, -2.13);
  tiltGroup.add(tailStrip);
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.04), tailMat);
    bar.position.set(side * 0.52, 0.70, -2.158);
    tiltGroup.add(bar);
  }

  // Center twin exhausts + diffuser
  addRearDiffuser(tiltGroup, { z: -2.06, width: 1.44, y: 0.24, strakes: 4 });
  const boostFlames = addExhausts(tiltGroup, [
    [0.10, 0.24, -2.17, 0.062, 0],
    [-0.10, 0.24, -2.17, 0.062, 0],
  ]);

  // MFG #12 dark door numbers
  const numTex = createMfgNumberTexture('12', { textColor: '#11151f', strokeColor: 'rgba(255,255,255,0.75)' });
  const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true });
  for (const side of [-1, 1]) {
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), numMat);
    num.position.set(side * 0.985, 0.59, -0.06);
    num.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(num);
  }

  addAeroMirrors(tiltGroup, { mat: gtSilver, x: 0.78, y: 0.87, z: 0.44 });
  addPlates(tiltGroup, {
    region: '品川 300',
    kana: 'み',
    number: '12-718',
    frontZ: 2.18,
    frontY: 0.35,
    rearZ: -2.155,
    rearY: 0.43,
  });

  const { frontPivots, wheelSpins } = addWheels(root, tiltGroup, {
    wheelbaseFront: 1.26,
    wheelbaseRear: -1.24,
    trackHalf: 0.82,
    rimColor: 0x454d5c,
    lipColor: 0xd6dee8,
    spokes: 5,
    caliperColor: 0xd9b052,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xde4652 : 0x9c323c);
    },
  };
}

// ============================================================================
// NFS Automotive Exterior Trim & Micro-Detail Layer (CHMSL 3rd brake light,
// crisp door panel shutlines & flush handles, shark-fin antennas, F1 center
// diffuser rain lights, motorsport tow hooks)
// ============================================================================
const NFS_DETAIL_SPECS = {
  ae86:   { chmslY: 1.325, chmslZ: -1.10, sideX: 0.942, handleY: 0.77, handleZ: -0.44, roofY: 1.335, roofZ: -0.78, sharkFin: false, f1Light: false, towHook: false, diffZ: -2.06 },
  fd3s:   { chmslY: 1.242, chmslZ: -0.94, sideX: 0.962, handleY: 0.75, handleZ: -0.42, roofY: 1.24,  roofZ: -0.62, sharkFin: false, f1Light: false, towHook: true,  diffZ: -2.08 },
  fc3s:   { chmslY: 1.265, chmslZ: -1.00, sideX: 0.952, handleY: 0.76, handleZ: -0.42, roofY: 1.265, roofZ: -0.68, sharkFin: false, f1Light: false, towHook: false, diffZ: -2.08 },
  r32:    { chmslY: 1.362, chmslZ: -0.92, sideX: 0.962, handleY: 0.79, handleZ: -0.42, roofY: 1.365, roofZ: -0.60, sharkFin: false, f1Light: false, towHook: false, diffZ: -2.16 },
  gt86:   { chmslY: 1.265, chmslZ: -0.93, sideX: 0.952, handleY: 0.75, handleZ: -0.40, roofY: 1.268, roofZ: -0.58, sharkFin: true,  f1Light: true,  towHook: true,  diffZ: -2.06 },
  r35:    { chmslY: 1.368, chmslZ: -0.92, sideX: 0.992, handleY: 0.79, handleZ: -0.40, roofY: 1.368, roofZ: -0.60, sharkFin: true,  f1Light: true,  towHook: true,  diffZ: -2.18 },
  a110:   { chmslY: 1.228, chmslZ: -0.90, sideX: 0.942, handleY: 0.73, handleZ: -0.40, roofY: 1.228, roofZ: -0.56, sharkFin: true,  f1Light: false, towHook: false, diffZ: -2.02 },
  cayman: { chmslY: 1.240, chmslZ: -0.92, sideX: 0.962, handleY: 0.74, handleZ: -0.40, roofY: 1.24,  roofZ: -0.58, sharkFin: true,  f1Light: false, towHook: false, diffZ: -2.06 },
};

function addNfsExteriorDetails(tiltGroup, modelId) {
  const spec = NFS_DETAIL_SPECS[modelId] || NFS_DETAIL_SPECS.ae86;
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.40, metalness: 0.35 });
  const chmslMat = new THREE.MeshBasicMaterial({ color: 0x6b222a });
  const f1RainMat = spec.f1Light ? new THREE.MeshBasicMaterial({ color: 0x8f2c36 }) : null;

  // 1. Crisp 3rd Center High-Mount Brake Light (CHMSL) mounted cleanly at upper rear glass edge
  const chmslGrp = new THREE.Group();
  chmslGrp.position.set(0, spec.chmslY, spec.chmslZ);
  chmslGrp.rotation.x = 0.24;
  const chmslHouse = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.032, 0.044), trimMat);
  const chmslLed = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.017, 0.022), chmslMat);
  chmslLed.position.set(0, 0, -0.018);
  chmslGrp.add(chmslHouse, chmslLed);
  tiltGroup.add(chmslGrp);

  // 2. Flush sculpted aero door handles on both flanks
  const handleGeo = new THREE.BoxGeometry(0.026, 0.026, 0.14);
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(handleGeo, trimMat);
    handle.position.set(side * (spec.sideX + 0.002), spec.handleY, spec.handleZ);
    tiltGroup.add(handle);
  }

  // 3. Modern gloss-black roof shark-fin antenna on MF Ghost sports cars
  if (spec.sharkFin) {
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.18, 0);
    finShape.lineTo(0.03, 0.075);
    finShape.lineTo(0, 0.062);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.022, bevelEnabled: false });
    finGeo.rotateY(Math.PI / 2);
    const fin = new THREE.Mesh(finGeo, trimMat);
    fin.position.set(-0.011, spec.roofY - 0.01, spec.roofZ + 0.08);
    tiltGroup.add(fin);
  }

  // 4. F1-style center rear diffuser rain / fog brake light (GT86 & R35 NISMO!)
  if (spec.f1Light && f1RainMat) {
    const f1House = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.045), trimMat);
    f1House.position.set(0, 0.25, spec.diffZ - 0.075);
    tiltGroup.add(f1House);
    const f1Led = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.048, 0.02), f1RainMat);
    f1Led.position.set(0, 0.25, spec.diffZ - 0.095);
    tiltGroup.add(f1Led);
  }

  // 5. Anodized motorsport rear tow hook ring tucked neatly clear of twin exhaust tips
  if (spec.towHook) {
    const hookMat = new THREE.MeshStandardMaterial({ color: 0xc2404a, roughness: 0.34, metalness: 0.55 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 6, 12), hookMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.28, 0.20, spec.diffZ - 0.09);
    tiltGroup.add(ring);
  }

  return {
    setBrakeActive(active) {
      chmslMat.color.setHex(active ? 0xde4652 : 0x6b222a);
      if (f1RainMat) f1RainMat.color.setHex(active ? 0xde4652 : 0x8f2c36);
    },
  };
}

// ============================================================================
// High-Poly Draco GLB Exotic Supercars & SCPD Police Interceptor (Ferrari 458)
// Real CAD-sculpted mesh with HDRI clearcoat paint, transparent glass interior,
// spinning & steering real GLB wheels inside sculpted arches, brake glow & N2O!
// ============================================================================
const EXOTIC_GLB_SPECS = {
  f458_red:    { body: 0xb82e38, rim: 0xc8d0da, trim: 0x1a1e26, caliper: 0xd8b24c, glass: 0x1e2838, isPolice: false, hasWing: false },
  f458_white:  { body: 0xe6eaf0, rim: 0x353c48, trim: 0x191d24, caliper: 0xc9444e, glass: 0x1a2434, isPolice: false, hasWing: false },
  f458_blue:   { body: 0x3466a8, rim: 0xd2dae4, trim: 0x181c24, caliper: 0xd8b24c, glass: 0x1a2434, isPolice: false, hasWing: true  },
  f458_silver: { body: 0xb4bec9, rim: 0x2e3440, trim: 0x181c24, caliper: 0xc9444e, glass: 0x1a2434, isPolice: false, hasWing: false },
  f458_gold:   { body: 0xd8b252, rim: 0x3a3630, trim: 0x191d24, caliper: 0x252b34, glass: 0x1a2434, isPolice: false, hasWing: false },
  police_458:  { body: 0x1c212b, rim: 0xc8d0da, trim: 0x151920, caliper: 0x4288e6, glass: 0x141c28, isPolice: true,  hasWing: false },
};

function buildExoticGlbCar(tiltGroup, root, spec) {
  const carClone = ferrariTemplate.clone(true);

  // ferrari.glb faces -Z natively; rotate PI around Y so nose faces +Z cleanly!
  const modelWrap = new THREE.Group();
  modelWrap.rotation.y = Math.PI;
  modelWrap.position.y = 0.01;
  modelWrap.add(carClone);
  tiltGroup.add(modelWrap);

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: spec.body,
    metalness: spec.isPolice ? 0.45 : 0.32,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.rim,
    metalness: 0.78,
    roughness: 0.24,
    envMapIntensity: 1.25,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: spec.glass,
    metalness: 0.22,
    roughness: 0.06,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xa62632,
    emissive: new THREE.Color(0x881420),
    emissiveIntensity: 0.62,
    roughness: 0.22,
    metalness: 0.15,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.trim,
    roughness: 0.48,
    metalness: 0.28,
    envMapIntensity: 0.85,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.88,
    metalness: 0.05,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: new THREE.Color(0xeef5ff),
    emissiveIntensity: 1.45,
    roughness: 0.12,
  });

  carClone.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mName = (obj.material.name || '').toLowerCase();
    const nName = (obj.name || '').toLowerCase();
    if (mName.includes('body_color') || nName === 'body') {
      obj.material = bodyPaintMat;
    } else if (mName.includes('glass_gray') || nName === 'glass') {
      obj.material = glassMat;
    } else if (mName.includes('taillight') || nName === 'lights_red') {
      obj.material = tailMat;
    } else if (mName.includes('projector') || nName === 'lights' || nName === 'leds') {
      obj.material = headMat;
    } else if (mName.includes('tire') || nName === 'tire') {
      obj.material = tireMat;
    } else if (nName.startsWith('rim_') || mName.includes('metal_chrome') || mName.includes('metal_gray')) {
      obj.material = rimMat;
    } else if (mName.includes('carbon') || mName.includes('plastic_gray') || nName === 'trim') {
      obj.material = trimMat;
    }
  });

  // Extract the 4 real GLB wheel nodes and wrap front wheels in steering pivots at their exact hub positions!
  const frontPivots = [];
  const wheelSpins = [];
  const rotorMat = new THREE.MeshStandardMaterial({
    map: createBrakeRotorTexture(),
    color: 0x9aa4b2,
    metalness: 0.78,
    roughness: 0.34,
    emissive: new THREE.Color(0xff4c18),
    emissiveIntensity: 0.0,
  });
  const rotorGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.045, 18);
  rotorGeo.rotateZ(Math.PI / 2);

  for (const wName of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
    const wNode = carClone.getObjectByName(wName);
    if (!wNode) continue;
    const isFront = wName === 'wheel_fl' || wName === 'wheel_fr';
    const isLeft = wName.endsWith('l');
    const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
    // Tuck brake rotor strictly inside the wheel hub barrel behind the spokes
    rotorMesh.position.x = isLeft ? -0.025 : 0.025;
    wNode.add(rotorMesh);
    if (isFront && wNode.parent) {
      const steerPivot = new THREE.Group();
      steerPivot.position.copy(wNode.position);
      wNode.parent.add(steerPivot);
      wNode.position.set(0, 0, 0);
      steerPivot.add(wNode);
      frontPivots.push(steerPivot);
    }
    wheelSpins.push(wNode);
  }

  // Sleek NFS blue-white Nitrous jets + warm amber downshift backfire pops aligned to the 458 triple center exhausts!
  const boostFlames = [];
  const backfireFlames = [];
  const nosOuterMat = new THREE.MeshBasicMaterial({
    color: 0x4ca6ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nosCoreMat = new THREE.MeshBasicMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const popOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c28,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const popCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c4,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const ex of [-0.085, 0, 0.085]) {
    const flameGroup = new THREE.Group();
    flameGroup.position.set(ex, 0.31, -2.25);
    flameGroup.visible = false;

    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.34, 8), nosOuterMat);
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.z = -0.17;
    flameGroup.add(outerCone);

    const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.20, 8), nosCoreMat);
    coreCone.rotation.x = -Math.PI / 2;
    coreCone.position.z = -0.10;
    flameGroup.add(coreCone);

    tiltGroup.add(flameGroup);
    boostFlames.push(flameGroup);

    const popGroup = new THREE.Group();
    popGroup.position.set(ex, 0.31, -2.25);
    popGroup.visible = false;
    const pOut = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.28, 7), popOuterMat);
    pOut.rotation.x = -Math.PI / 2;
    pOut.position.z = -0.14;
    popGroup.add(pOut);
    const pCore = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.16, 7), popCoreMat);
    pCore.rotation.x = -Math.PI / 2;
    pCore.position.z = -0.08;
    popGroup.add(pCore);
    tiltGroup.add(popGroup);
    backfireFlames.push(popGroup);
  }

  // Optional SCPD Police Interceptor aerodynamic roof LED lightbar!
  let policeLightbar = null;
  if (spec.isPolice) {
    const barGroup = new THREE.Group();
    barGroup.position.set(0, 1.21, -0.14);

    const housingMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.32, metalness: 0.55 });
    const redLedMat = new THREE.MeshBasicMaterial({ color: 0xe83848 });
    const blueLedMat = new THREE.MeshBasicMaterial({ color: 0x3888f0 });
    const whiteLedMat = new THREE.MeshBasicMaterial({ color: 0xf0f4f8 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.055, 0.20), housingMat);
    barGroup.add(base);

    const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.078, 0.19), redLedMat);
    redPod.position.set(-0.26, 0.025, 0);
    const centerPod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.074, 0.18), whiteLedMat);
    centerPod.position.set(0, 0.024, 0);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.078, 0.19), blueLedMat);
    bluePod.position.set(0.26, 0.025, 0);
    barGroup.add(redPod, centerPod, bluePod);

    // Subtle soft atmospheric lightbar halos (visible at distance so you spot the SCPD Interceptor!)
    const glowTex = createRadialGlowTexture();
    const redGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xff3a4c,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const blueGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x3b8eff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const redSprite = new THREE.Sprite(redGlowMat);
    redSprite.position.set(-0.28, 0.06, 0);
    redSprite.scale.set(0.95, 0.52, 1);
    const blueSprite = new THREE.Sprite(blueGlowMat);
    blueSprite.position.set(0.28, 0.06, 0);
    blueSprite.scale.set(0.95, 0.52, 1);
    barGroup.add(redSprite, blueSprite);

    tiltGroup.add(barGroup);
    policeLightbar = { redLedMat, blueLedMat, redGlowMat, blueGlowMat };
  }

  if (spec.hasWing) {
    addCarbonGtWing(tiltGroup, { y: 1.06, z: -2.02, width: 1.72, accentColor: spec.body });
  }

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    spinDir: -1, // GLB rotated PI on Y -> negative X spin rolls forward
    boostFlames,
    backfireFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xe83644 : 0x9c2430);
      tailMat.emissive.setHex(active ? 0xd82032 : 0x660e18);
      tailMat.emissiveIntensity = active ? 1.38 : 0.52;
    },
    setBrakeHeat(heat01) {
      const h = Math.max(0, Math.min(1, heat01));
      rotorMat.emissiveIntensity = h * h * 1.95;
      rotorMat.emissive.setRGB(1.0, 0.22 + h * 0.34, 0.04 + h * 0.06);
    },
    updateLightbar(timeSec) {
      if (!policeLightbar) return;
      const phase = Math.floor(timeSec * 8.5) % 4;
      const redOn = phase === 0 || phase === 1;
      const blueOn = phase === 2 || phase === 3;
      policeLightbar.redLedMat.color.setHex(redOn ? 0xff3b4e : 0x4a161e);
      policeLightbar.blueLedMat.color.setHex(blueOn ? 0x3c92ff : 0x162b4a);
      policeLightbar.redGlowMat.opacity = redOn ? 0.72 : 0.08;
      policeLightbar.blueGlowMat.opacity = blueOn ? 0.72 : 0.08;
    },
  };
}

function addCarbonGtWing(parent, { y = 1.08, z = -1.96, width = 1.74, accentColor = 0xb82e38 } = {}) {
  const wingGrp = new THREE.Group();
  const carbonMat = new THREE.MeshStandardMaterial({
    map: createCarbonFiberTexture(),
    color: 0x2a303a,
    roughness: 0.34,
    metalness: 0.36,
    envMapIntensity: 0.9,
  });
  const endplateMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.25,
    metalness: 0.28,
    clearcoat: 0.9,
    envMapIntensity: 1.1,
  });

  // Sculpted airfoil main wing blade
  const blade = new THREE.Mesh(new THREE.BoxGeometry(width, 0.038, 0.26), carbonMat);
  blade.position.set(0, y, z);
  blade.rotation.x = 0.09;
  wingGrp.add(blade);

  // Twin swan-neck aluminum/carbon uprights
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.24, 0.14), carbonMat);
    strut.position.set(side * (width * 0.27), y - 0.12, z + 0.04);
    strut.rotation.x = -0.18;
    wingGrp.add(strut);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.115, 0.28), endplateMat);
    endplate.position.set(side * (width * 0.5), y - 0.005, z);
    wingGrp.add(endplate);
  }
  parent.add(wingGrp);
}

// ============================================================================
// High-Poly Draco GLB Closed-Roof Hypercar Coupe (Khronos Concept GT — CC-BY-4.0)
// Gives every rival & selectable Exotic a distinct, console-grade coupe silhouette!
// ============================================================================
const CONCEPT_GLB_SPECS = {
  apex_silver:  { body: 0xc2ccd8, accent: 0x1d222c, rim: 0x2e3440, caliper: 0xc9424b, glass: 0x162030, hasWing: false },
  apex_cobalt:  { body: 0x2a5c9e, accent: 0x181c24, rim: 0xd6dee8, caliper: 0xd8b24c, glass: 0x151e2c, hasWing: true  },
  apex_gold:    { body: 0xc99c3c, accent: 0x1c1f26, rim: 0x2b303a, caliper: 0x20252e, glass: 0x16202e, hasWing: false },
  apex_emerald: { body: 0x256b54, accent: 0x181e22, rim: 0xd0d8e0, caliper: 0xd8b24c, glass: 0x142028, hasWing: true  },
  apex_crimson: { body: 0x9e2432, accent: 0x1b1e26, rim: 0xcfd6e0, caliper: 0xd8b24c, glass: 0x18202c, hasWing: false },
};

function buildConceptGlbCar(tiltGroup, root, spec) {
  const carClone = conceptTemplate.clone(true);

  // concept_gt.glb faces +Z natively via its root -90deg X node; uniform 0.94 scale matches 458 road footprint!
  const modelWrap = new THREE.Group();
  modelWrap.scale.setScalar(0.94);
  modelWrap.position.y = 0.0;
  modelWrap.add(carClone);
  tiltGroup.add(modelWrap);

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: spec.body,
    metalness: 0.36,
    roughness: 0.20,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.40,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accent,
    metalness: 0.30,
    roughness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: spec.rim,
    metalness: 0.80,
    roughness: 0.22,
    envMapIntensity: 1.30,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.caliper,
    metalness: 0.35,
    roughness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: spec.glass,
    metalness: 0.22,
    roughness: 0.06,
    transparent: true,
    opacity: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.55,
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xb02834,
    emissive: new THREE.Color(0x901420),
    emissiveIntensity: 0.65,
    roughness: 0.20,
    metalness: 0.15,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: new THREE.Color(0xeef5ff),
    emissiveIntensity: 1.5,
    roughness: 0.12,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.88,
    metalness: 0.05,
  });

  carClone.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mName = (obj.material.name || '').toLowerCase();
    const nName = (obj.name || '').toLowerCase();
    if (mName.includes('paint 1')) {
      obj.material = bodyPaintMat;
    } else if (mName.includes('paint 2') || mName.includes('panel sides')) {
      obj.material = accentMat;
    } else if (mName === 'glass' || nName.includes('windshield') || nName.includes('window')) {
      obj.material = glassMat;
    } else if (mName.includes('brakelight') || nName.includes('taillight')) {
      obj.material = tailMat;
    } else if (mName.includes('headlight')) {
      obj.material = headMat;
    } else if (mName.includes('rim')) {
      obj.material = rimMat;
    } else if (mName === 'brake') {
      obj.material = caliperMat;
    } else if (mName.includes('tire')) {
      obj.material = tireMat;
    }
  });

  // Straighten & reparent the 4 GLB wheels cleanly into world-aligned modelWrap pivots (axle = X, steer = Y)!
  modelWrap.updateMatrixWorld(true);
  const frontPivots = [];
  const wheelSpins = [];
  const rotorMat = new THREE.MeshStandardMaterial({
    map: createBrakeRotorTexture(),
    color: 0x9aa4b2,
    metalness: 0.78,
    roughness: 0.34,
    emissive: new THREE.Color(0xff4c18),
    emissiveIntensity: 0.0,
  });
  const rotorGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.045, 18);
  rotorGeo.rotateZ(Math.PI / 2);

  for (const wName of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']) {
    const wNode = carClone.getObjectByName(wName);
    if (!wNode) continue;
    const worldPos = new THREE.Vector3();
    wNode.getWorldPosition(worldPos);
    const localPos = modelWrap.worldToLocal(worldPos);

    if (wNode.parent) wNode.parent.remove(wNode);
    wNode.position.set(0, 0, 0);
    wNode.rotation.set(0, 0, 0);

    const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
    wNode.add(rotorMesh);

    const isFront = wName === 'WheelFrontL' || wName === 'WheelFrontR';
    if (isFront) {
      const steerPivot = new THREE.Group();
      steerPivot.position.copy(localPos);
      steerPivot.add(wNode);
      modelWrap.add(steerPivot);
      frontPivots.push(steerPivot);
    } else {
      const rearPivot = new THREE.Group();
      rearPivot.position.copy(localPos);
      rearPivot.add(wNode);
      modelWrap.add(rearPivot);
    }
    wheelSpins.push(wNode);
  }

  // Optional sculpted Carbon GT Rear Wing for race-spec Concept GT trims!
  if (spec.hasWing) {
    addCarbonGtWing(tiltGroup, { y: 0.99, z: -1.66, width: 1.72, accentColor: spec.body });
  }

  // Twin blue-white Nitrous jets + warm amber downshift backfire pops aligned to the Concept GT rear diffuser!
  const boostFlames = [];
  const backfireFlames = [];
  const nosOuterMat = new THREE.MeshBasicMaterial({
    color: 0x4ca6ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const nosCoreMat = new THREE.MeshBasicMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const popOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff8c28,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const popCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c4,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const ex of [-0.36, 0.36]) {
    const flameGroup = new THREE.Group();
    flameGroup.position.set(ex, 0.34, -2.06);
    flameGroup.visible = false;

    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.36, 8), nosOuterMat);
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.z = -0.18;
    flameGroup.add(outerCone);

    const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 8), nosCoreMat);
    coreCone.rotation.x = -Math.PI / 2;
    coreCone.position.z = -0.11;
    flameGroup.add(coreCone);

    tiltGroup.add(flameGroup);
    boostFlames.push(flameGroup);

    const popGroup = new THREE.Group();
    popGroup.position.set(ex, 0.34, -2.06);
    popGroup.visible = false;
    const pOut = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.30, 7), popOuterMat);
    pOut.rotation.x = -Math.PI / 2;
    pOut.position.z = -0.15;
    popGroup.add(pOut);
    const pCore = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 7), popCoreMat);
    pCore.rotation.x = -Math.PI / 2;
    pCore.position.z = -0.09;
    popGroup.add(pCore);
    tiltGroup.add(popGroup);
    backfireFlames.push(popGroup);
  }

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    spinDir: 1, // Concept GT faces +Z natively -> +X spin rolls forward!
    boostFlames,
    backfireFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xea3646 : 0xa0222e);
      tailMat.emissive.setHex(active ? 0xdc2034 : 0x6c101a);
      tailMat.emissiveIntensity = active ? 1.42 : 0.56;
    },
    setBrakeHeat(heat01) {
      const h = Math.max(0, Math.min(1, heat01));
      rotorMat.emissiveIntensity = h * h * 1.95;
      rotorMat.emissive.setRGB(1.0, 0.22 + h * 0.34, 0.04 + h * 0.06);
    },
    updateLightbar: null,
  };
}

// ============================================================================
// Public Factory: createInitialDCar(modelId, { isPlayer })
// Supports High-Poly GLB Exotics (f458_*, police_458, apex_*) + Initial D & MF Ghost!
// ============================================================================
export function createInitialDCar(modelId, { isPlayer = false } = {}) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const { setNightLights: setGroundNightLights } = addGroundLighting(root, modelId, isPlayer);

  const exoticSpec = EXOTIC_GLB_SPECS[modelId];
  const conceptSpec = CONCEPT_GLB_SPECS[modelId];
  let parts;
  let isGlb = false;

  if (conceptSpec && conceptTemplate) {
    parts = buildConceptGlbCar(tiltGroup, root, conceptSpec);
    isGlb = true;
  } else if (exoticSpec && ferrariTemplate) {
    parts = buildExoticGlbCar(tiltGroup, root, exoticSpec);
    isGlb = true;
  } else {
    switch (modelId) {
      case 'fd3s':
        parts = buildFD3S(tiltGroup, root);
        break;
      case 'fc3s':
        parts = buildFC3S(tiltGroup, root);
        break;
      case 'r32':
        parts = buildR32(tiltGroup, root);
        break;
      case 'gt86':
      case 'f458_red':
      case 'f458_white':
      case 'f458_blue':
      case 'f458_silver':
      case 'f458_gold':
      case 'police_458':
        parts = buildGT86(tiltGroup, root);
        break;
      case 'apex_silver':
      case 'apex_cobalt':
      case 'apex_gold':
      case 'apex_emerald':
      case 'apex_crimson':
      case 'r35':
        parts = buildR35(tiltGroup, root);
        break;
      case 'a110':
        parts = buildA110(tiltGroup, root);
        break;
      case 'cayman':
        parts = buildCayman(tiltGroup, root);
        break;
      case 'ae86':
      default:
        parts = buildAE86(tiltGroup, root);
        break;
    }
  }

  const nfsDetails = isGlb ? { setBrakeActive() {} } : addNfsExteriorDetails(tiltGroup, modelId);

  // Locate rear license plate lamp strip so it glows crisply at sunset/night
  const plateLampStrip = tiltGroup.getObjectByName('plateLampStrip');

  // Enable real-time directional shadows on opaque meshes (skip heavy AI GLB shadow pass for smooth mobile FPS; contact shadows stay active!)
  root.traverse((obj) => {
    if (obj.isMesh && obj.material && !obj.material.transparent) {
      obj.castShadow = !isGlb || isPlayer;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    tiltGroup,
    tailMat: parts.tailMat,
    frontPivots: parts.frontPivots,
    wheelSpins: parts.wheelSpins,
    spinDir: parts.spinDir || 1,
    boostFlames: parts.boostFlames,
    backfireFlames: parts.backfireFlames || null,
    updateLightbar: parts.updateLightbar || null,
    setNightLights(mode) {
      setGroundNightLights(mode);
      if (plateLampStrip) {
        plateLampStrip.visible = mode !== 'day';
      }
    },
    setBrakeLights(active) {
      parts.setBrakeLights(active);
      nfsDetails.setBrakeActive(active);
    },
    setBrakeHeat(heat01) {
      if (parts.setBrakeHeat) parts.setBrakeHeat(heat01);
    },
  };
}

// ============================================================================
// Public Factory: createTrafficCar(style, colorHex)
// Everyday Japanese street traffic (commuter sedan, boxy Kei van, compact hatch)
// with soft eye-friendly muted paint, tucked wheels, and realistic road lighting!
// ============================================================================
export function createTrafficCar(style = 'sedan', colorHex = 0x9aa4ae) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  root.add(body);

  const paintMat = createPaintMaterial({
    color: colorHex,
    roughness: 0.30,
    metalness: 0.22,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.68, metalness: 0.16 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4dce6, roughness: 0.20, metalness: 0.85, envMapIntensity: 1.25 });
  const glassMat = createGlassMaterial(false);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf4f0e0,
    emissive: new THREE.Color(0xfff4d8),
    emissiveIntensity: 0.6,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xa4343e,
    emissive: new THREE.Color(0x8a1824),
    emissiveIntensity: 0.45,
    roughness: 0.22,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xd88e34,
    emissive: new THREE.Color(0x9a5614),
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  // Grounded soft contact shadow under traffic car
  const shadowLen = style === 'kei' ? 4.2 : style === 'hatch' ? 4.35 : style === 'van' ? 5.0 : 4.85;
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.38, shadowLen),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.015, 0);
  root.add(shadowMesh);

  // Soft headlight pool projected ahead (visible at dusk/night, helps spot oncoming traffic!)
  const poolMat = new THREE.MeshBasicMaterial({
    map: createHeadlightPoolTexture(),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 13.0), poolMat);
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(0, 0.032, 7.6);
  root.add(poolMesh);

  let wheelbaseFront = 1.24;
  let wheelbaseRear = -1.24;
  let trackHalf = 0.74;
  let rearZ = -2.05;
  let frontZ = 2.05;
  let mirrorY = 0.96;
  let mirrorZ = 0.56;
  let mirrorX = 0.86;
  let roofY = 1.38;

  if (style === 'kei') {
    // Iconic boxy Japanese Kei tall-wagon (Honda N-Box / Suzuki Every silhouette)
    wheelbaseFront = 1.12;
    wheelbaseRear = -1.10;
    trackHalf = 0.68;
    rearZ = -1.78;
    frontZ = 1.76;
    mirrorY = 0.98;
    mirrorZ = 0.84;
    mirrorX = 0.82;
    roofY = 1.58;

    const lower = [
      { z: -1.78, ring: makeBodyRing({ wBot: 0.76, yBot: 0.26, wMid: 0.80, yMid: 0.56, wTop: 0.78, yTop: 0.88, crown: 0.015 }) },
      { z: -1.20, ring: makeBodyRing({ wBot: 0.78, yBot: 0.24, wMid: 0.82, yMid: 0.56, wTop: 0.80, yTop: 0.88, crown: 0.015 }) },
      { z:  0.80, ring: makeBodyRing({ wBot: 0.78, yBot: 0.24, wMid: 0.82, yMid: 0.56, wTop: 0.80, yTop: 0.88, crown: 0.015 }) },
      { z:  1.45, ring: makeBodyRing({ wBot: 0.76, yBot: 0.25, wMid: 0.79, yMid: 0.54, wTop: 0.76, yTop: 0.82, crown: 0.02 }) },
      { z:  1.76, ring: makeBodyRing({ wBot: 0.70, yBot: 0.28, wMid: 0.74, yMid: 0.50, wTop: 0.71, yTop: 0.72, crown: 0.015 }) },
    ];
    body.add(buildLoftedShell(lower, paintMat));

    const cabin = [
      { z: -1.70, ring: makeBodyRing({ wBot: 0.77, yBot: 0.87, wMid: 0.75, yMid: 1.24, wTop: 0.70, yTop: 1.56, crown: 0.03 }) },
      { z: -0.90, ring: makeBodyRing({ wBot: 0.78, yBot: 0.87, wMid: 0.75, yMid: 1.25, wTop: 0.70, yTop: 1.58, crown: 0.035 }) },
      { z:  0.76, ring: makeBodyRing({ wBot: 0.78, yBot: 0.87, wMid: 0.74, yMid: 1.24, wTop: 0.69, yTop: 1.56, crown: 0.035 }) },
      { z:  1.30, ring: makeBodyRing({ wBot: 0.75, yBot: 0.82, wMid: 0.73, yMid: 0.85, wTop: 0.70, yTop: 0.88, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(cabin, paintMat));

    addTaperedGlassQuad(body, { zBot: 1.24, yBot: 0.88, wBot: 0.63, crownBot: 0.02, zTop: 0.78, yTop: 1.54, wTop: 0.61, crownTop: 0.035, offset: 0.028, mat: glassMat });
    addTaperedGlassQuad(body, { zBot: -1.68, yBot: 0.90, wBot: 0.64, crownBot: 0.02, zTop: -1.58, yTop: 1.52, wTop: 0.60, crownTop: 0.032, offset: 0.034, mat: glassMat });
    addTaperedSideWindows(body, {
      zRearBot: -1.52, zFrontBot: 1.04, yBot: 0.90, wBot: 0.775,
      yMid: 1.24, wMid: 0.752,
      zRearTop: -1.48, zFrontTop: 0.74, yTop: 1.50, wTop: 0.705,
      bPillarZ: -0.10, mat: glassMat, offset: 0.02,
    });
  } else if (style === 'hatch') {
    // Everyday Japanese compact hatchback (Honda Fit / Toyota Vitz)
    wheelbaseFront = 1.18;
    wheelbaseRear = -1.16;
    trackHalf = 0.73;
    rearZ = -1.88;
    frontZ = 1.92;
    mirrorY = 0.95;
    mirrorZ = 0.56;
    mirrorX = 0.84;
    roofY = 1.40;

    const lower = [
      { z: -1.88, ring: makeBodyRing({ wBot: 0.76, yBot: 0.27, wMid: 0.83, yMid: 0.56, wTop: 0.79, yTop: 0.86, crown: 0.02 }) },
      { z: -1.16, ring: makeBodyRing({ wBot: 0.83, yBot: 0.24, wMid: 0.88, yMid: 0.56, wTop: 0.83, yTop: 0.87, crown: 0.025 }) },
      { z:  0.00, ring: makeBodyRing({ wBot: 0.82, yBot: 0.24, wMid: 0.87, yMid: 0.55, wTop: 0.82, yTop: 0.85, crown: 0.025 }) },
      { z:  1.18, ring: makeBodyRing({ wBot: 0.82, yBot: 0.24, wMid: 0.87, yMid: 0.54, wTop: 0.81, yTop: 0.80, crown: 0.03 }) },
      { z:  1.92, ring: makeBodyRing({ wBot: 0.72, yBot: 0.27, wMid: 0.78, yMid: 0.46, wTop: 0.72, yTop: 0.64, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(lower, paintMat));

    const cabin = [
      { z: -1.74, ring: makeBodyRing({ wBot: 0.78, yBot: 0.85, wMid: 0.75, yMid: 0.90, wTop: 0.70, yTop: 0.94, crown: 0.025 }) },
      { z: -1.04, ring: makeBodyRing({ wBot: 0.80, yBot: 0.86, wMid: 0.72, yMid: 1.16, wTop: 0.63, yTop: 1.38, crown: 0.045 }) },
      { z:  0.24, ring: makeBodyRing({ wBot: 0.80, yBot: 0.84, wMid: 0.72, yMid: 1.15, wTop: 0.63, yTop: 1.38, crown: 0.045 }) },
      { z:  0.96, ring: makeBodyRing({ wBot: 0.79, yBot: 0.80, wMid: 0.76, yMid: 0.82, wTop: 0.72, yTop: 0.84, crown: 0.025 }) },
    ];
    body.add(buildLoftedShell(cabin, paintMat));

    addTaperedGlassQuad(body, { zBot: 0.90, yBot: 0.84, wBot: 0.65, crownBot: 0.024, zTop: 0.26, yTop: 1.36, wTop: 0.56, crownTop: 0.045, offset: 0.028, mat: glassMat });
    addTaperedGlassQuad(body, { zBot: -1.66, yBot: 0.94, wBot: 0.64, crownBot: 0.024, zTop: -1.06, yTop: 1.36, wTop: 0.56, crownTop: 0.045, offset: 0.028, mat: glassMat });
    addTaperedSideWindows(body, {
      zRearBot: -1.46, zFrontBot: 0.74, yBot: 0.87, wBot: 0.795,
      yMid: 1.14, wMid: 0.725,
      zRearTop: -1.00, zFrontTop: 0.24, yTop: 1.33, wTop: 0.635,
      bPillarZ: -0.24, mat: glassMat, offset: 0.02,
    });
  } else if (style === 'suv') {
    // Modern Japanese crossover SUV (higher beltline, wider stance, twin roof rails)
    wheelbaseFront = 1.32;
    wheelbaseRear = -1.30;
    trackHalf = 0.80;
    rearZ = -2.18;
    frontZ = 2.18;
    mirrorY = 1.08;
    mirrorZ = 0.64;
    mirrorX = 0.94;
    roofY = 1.62;

    const lower = [
      { z: -2.18, ring: makeBodyRing({ wBot: 0.84, yBot: 0.30, wMid: 0.92, yMid: 0.64, wTop: 0.88, yTop: 0.96, crown: 0.02 }) },
      { z: -1.30, ring: makeBodyRing({ wBot: 0.90, yBot: 0.28, wMid: 0.96, yMid: 0.66, wTop: 0.92, yTop: 0.98, crown: 0.025 }) },
      { z:  0.00, ring: makeBodyRing({ wBot: 0.90, yBot: 0.28, wMid: 0.96, yMid: 0.66, wTop: 0.92, yTop: 0.96, crown: 0.025 }) },
      { z:  1.32, ring: makeBodyRing({ wBot: 0.89, yBot: 0.28, wMid: 0.95, yMid: 0.64, wTop: 0.90, yTop: 0.92, crown: 0.03 }) },
      { z:  2.18, ring: makeBodyRing({ wBot: 0.78, yBot: 0.32, wMid: 0.85, yMid: 0.56, wTop: 0.80, yTop: 0.78, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(lower, paintMat));

    const cabin = [
      { z: -1.96, ring: makeBodyRing({ wBot: 0.87, yBot: 0.96, wMid: 0.82, yMid: 1.28, wTop: 0.73, yTop: 1.56, crown: 0.04 }) },
      { z: -1.10, ring: makeBodyRing({ wBot: 0.89, yBot: 0.97, wMid: 0.83, yMid: 1.30, wTop: 0.74, yTop: 1.60, crown: 0.045 }) },
      { z:  0.34, ring: makeBodyRing({ wBot: 0.89, yBot: 0.95, wMid: 0.82, yMid: 1.28, wTop: 0.73, yTop: 1.58, crown: 0.045 }) },
      { z:  1.12, ring: makeBodyRing({ wBot: 0.87, yBot: 0.92, wMid: 0.84, yMid: 0.94, wTop: 0.80, yTop: 0.96, crown: 0.025 }) },
    ];
    body.add(buildLoftedShell(cabin, paintMat));

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.055, 2.05), trimMat);
      rail.position.set(side * 0.64, 1.63, -0.58);
      body.add(rail);
    }

    addTaperedGlassQuad(body, { zBot: 1.04, yBot: 0.95, wBot: 0.72, crownBot: 0.024, zTop: 0.36, yTop: 1.55, wTop: 0.64, crownTop: 0.045, offset: 0.028, mat: glassMat });
    addTaperedGlassQuad(body, { zBot: -1.94, yBot: 1.00, wBot: 0.70, crownBot: 0.024, zTop: -1.78, yTop: 1.52, wTop: 0.62, crownTop: 0.04, offset: 0.032, mat: glassMat });
    addTaperedSideWindows(body, {
      zRearBot: -1.76, zFrontBot: 0.86, yBot: 0.98, wBot: 0.885,
      yMid: 1.28, wMid: 0.825,
      zRearTop: -1.58, zFrontTop: 0.34, yTop: 1.52, wTop: 0.735,
      bPillarZ: -0.28, mat: glassMat, offset: 0.02,
    });
  } else if (style === 'van') {
    // Classic Japanese commercial highway delivery van (Toyota HiAce silhouette)
    wheelbaseFront = 1.38;
    wheelbaseRear = -1.36;
    trackHalf = 0.78;
    rearZ = -2.32;
    frontZ = 2.24;
    mirrorY = 1.12;
    mirrorZ = 1.48;
    mirrorX = 0.92;
    roofY = 1.85;

    const lower = [
      { z: -2.32, ring: makeBodyRing({ wBot: 0.84, yBot: 0.28, wMid: 0.88, yMid: 0.62, wTop: 0.87, yTop: 0.96, crown: 0.015 }) },
      { z: -1.36, ring: makeBodyRing({ wBot: 0.86, yBot: 0.26, wMid: 0.90, yMid: 0.62, wTop: 0.89, yTop: 0.96, crown: 0.015 }) },
      { z:  1.10, ring: makeBodyRing({ wBot: 0.86, yBot: 0.26, wMid: 0.90, yMid: 0.62, wTop: 0.89, yTop: 0.96, crown: 0.015 }) },
      { z:  1.88, ring: makeBodyRing({ wBot: 0.84, yBot: 0.28, wMid: 0.88, yMid: 0.60, wTop: 0.86, yTop: 0.90, crown: 0.02 }) },
      { z:  2.24, ring: makeBodyRing({ wBot: 0.78, yBot: 0.30, wMid: 0.82, yMid: 0.56, wTop: 0.80, yTop: 0.82, crown: 0.015 }) },
    ];
    body.add(buildLoftedShell(lower, paintMat));

    const cabin = [
      { z: -2.28, ring: makeBodyRing({ wBot: 0.86, yBot: 0.95, wMid: 0.84, yMid: 1.40, wTop: 0.78, yTop: 1.82, crown: 0.03 }) },
      { z: -0.90, ring: makeBodyRing({ wBot: 0.87, yBot: 0.95, wMid: 0.85, yMid: 1.42, wTop: 0.79, yTop: 1.84, crown: 0.035 }) },
      { z:  1.30, ring: makeBodyRing({ wBot: 0.87, yBot: 0.95, wMid: 0.84, yMid: 1.40, wTop: 0.78, yTop: 1.82, crown: 0.035 }) },
      { z:  1.96, ring: makeBodyRing({ wBot: 0.84, yBot: 0.88, wMid: 0.82, yMid: 0.92, wTop: 0.79, yTop: 0.96, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(cabin, paintMat));

    addTaperedGlassQuad(body, { zBot: 1.92, yBot: 0.94, wBot: 0.72, crownBot: 0.02, zTop: 1.34, yTop: 1.76, wTop: 0.68, crownTop: 0.035, offset: 0.028, mat: glassMat });
    addTaperedGlassQuad(body, { zBot: -2.26, yBot: 1.04, wBot: 0.70, crownBot: 0.02, zTop: -2.18, yTop: 1.72, wTop: 0.66, crownTop: 0.03, offset: 0.034, mat: glassMat });
    addTaperedSideWindows(body, {
      zRearBot: -1.96, zFrontBot: 1.66, yBot: 1.00, wBot: 0.865,
      yMid: 1.38, wMid: 0.845,
      zRearTop: -1.92, zFrontTop: 1.28, yTop: 1.70, wTop: 0.79,
      bPillarZ: 0.45, mat: glassMat, offset: 0.02,
    });
  } else {
    // Classic Japanese 4-door street commuter sedan (Toyota Corolla / Crown)
    wheelbaseFront = 1.28;
    wheelbaseRear = -1.26;
    trackHalf = 0.76;
    rearZ = -2.14;
    frontZ = 2.14;
    mirrorY = 0.98;
    mirrorZ = 0.56;
    mirrorX = 0.88;
    roofY = 1.39;

    const lower = [
      { z: -2.14, ring: makeBodyRing({ wBot: 0.78, yBot: 0.27, wMid: 0.85, yMid: 0.58, wTop: 0.80, yTop: 0.88, crown: 0.02 }) },
      { z: -1.26, ring: makeBodyRing({ wBot: 0.86, yBot: 0.24, wMid: 0.92, yMid: 0.59, wTop: 0.86, yTop: 0.89, crown: 0.025 }) },
      { z:  0.00, ring: makeBodyRing({ wBot: 0.85, yBot: 0.24, wMid: 0.91, yMid: 0.58, wTop: 0.85, yTop: 0.87, crown: 0.025 }) },
      { z:  1.28, ring: makeBodyRing({ wBot: 0.85, yBot: 0.24, wMid: 0.91, yMid: 0.56, wTop: 0.84, yTop: 0.82, crown: 0.03 }) },
      { z:  2.14, ring: makeBodyRing({ wBot: 0.74, yBot: 0.27, wMid: 0.80, yMid: 0.48, wTop: 0.74, yTop: 0.66, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(lower, paintMat));

    const cabin = [
      { z: -1.42, ring: makeBodyRing({ wBot: 0.82, yBot: 0.88, wMid: 0.78, yMid: 0.90, wTop: 0.74, yTop: 0.92, crown: 0.02 }) },
      { z: -0.78, ring: makeBodyRing({ wBot: 0.82, yBot: 0.88, wMid: 0.74, yMid: 1.15, wTop: 0.64, yTop: 1.36, crown: 0.042 }) },
      { z:  0.30, ring: makeBodyRing({ wBot: 0.82, yBot: 0.86, wMid: 0.74, yMid: 1.14, wTop: 0.64, yTop: 1.36, crown: 0.042 }) },
      { z:  0.96, ring: makeBodyRing({ wBot: 0.81, yBot: 0.83, wMid: 0.78, yMid: 0.85, wTop: 0.74, yTop: 0.86, crown: 0.02 }) },
    ];
    body.add(buildLoftedShell(cabin, paintMat));

    addTaperedGlassQuad(body, { zBot: 0.90, yBot: 0.87, wBot: 0.68, crownBot: 0.024, zTop: 0.32, yTop: 1.34, wTop: 0.58, crownTop: 0.042, offset: 0.028, mat: glassMat });
    addTaperedGlassQuad(body, { zBot: -1.36, yBot: 0.93, wBot: 0.68, crownBot: 0.024, zTop: -0.80, yTop: 1.34, wTop: 0.58, crownTop: 0.042, offset: 0.028, mat: glassMat });
    addTaperedSideWindows(body, {
      zRearBot: -1.20, zFrontBot: 0.74, yBot: 0.89, wBot: 0.815,
      yMid: 1.14, wMid: 0.745,
      zRearTop: -0.74, zFrontTop: 0.30, yTop: 1.31, wTop: 0.645,
      bPillarZ: -0.22, mat: glassMat, offset: 0.02,
    });
  }

  // Front grille with chrome bar, lower bumper air intake, sculpted side mirrors, shark-fin antenna & dual-lens lighting!
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.06), trimMat);
  grille.position.set(0, style === 'suv' ? 0.60 : 0.48, frontZ - 0.01);
  body.add(grille);

  const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.028, 0.07), chromeMat);
  chromeBar.position.set(0, style === 'suv' ? 0.62 : 0.50, frontZ);
  body.add(chromeBar);

  const lowerDam = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.11, 0.06), trimMat);
  lowerDam.position.set(0, 0.32, frontZ - 0.02);
  body.add(lowerDam);

  const rearBumperTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.10, 0.06), trimMat);
  rearBumperTrim.position.set(0, 0.31, rearZ + 0.01);
  body.add(rearBumperTrim);

  if (style === 'sedan' || style === 'hatch' || style === 'suv') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.18), paintMat);
    fin.position.set(0, roofY + 0.04, -0.78);
    fin.rotation.x = 0.25;
    body.add(fin);
  }

  for (const side of [-1, 1]) {
    // Sculpted side wing mirrors
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.12), paintMat);
    mirrorCap.position.set(side * mirrorX, mirrorY, mirrorZ);
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.06), trimMat);
    mirrorStalk.position.set(side * (mirrorX - 0.08), mirrorY - 0.02, mirrorZ);
    body.add(mirrorCap, mirrorStalk);

    // Dual-lens front headlights + subtle amber corner indicator
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.055), headMat);
    hl.position.set(side * 0.49, style === 'suv' ? 0.66 : 0.58, frontZ - 0.01);
    const hlAmber = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.055), amberMat);
    hlAmber.position.set(side * 0.64, style === 'suv' ? 0.66 : 0.58, frontZ - 0.025);
    body.add(hl, hlAmber);

    // Compact crisp dual-tone rear taillights + amber turn corner
    const tlY = style === 'van' ? 0.78 : style === 'suv' ? 0.76 : 0.68;
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.125, 0.055), tailMat);
    tl.position.set(side * 0.48, tlY, rearZ + 0.01);
    const tlAmber = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.055), amberMat);
    tlAmber.position.set(side * 0.65, tlY + 0.01, rearZ + 0.02);
    body.add(tl, tlAmber);
  }

  addPlates(body, {
    region: '群馬 500',
    kana: 'さ',
    number: String(1000 + Math.floor((colorHex % 8900))).slice(0, 2) + '-' + String(10 + (colorHex % 89)),
    frontZ: frontZ + 0.015,
    frontY: 0.36,
    rearZ: rearZ - 0.01,
    rearY: 0.46,
  });

  // Realistic tucked multi-spoke alloy wheels + dark recessed wheel-well liners (stay 100% inside arches!)
  const wRad = style === 'suv' ? 0.35 : 0.32;
  const wWid = 0.21;
  const tireGeo = new THREE.CylinderGeometry(wRad, wRad, wWid, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1c2028, roughness: 0.88, metalness: 0.05 });
  const rimRingGeo = new THREE.CylinderGeometry(wRad * 0.66, wRad * 0.66, wWid + 0.008, 16);
  rimRingGeo.rotateZ(Math.PI / 2);
  const rimInnerGeo = new THREE.CylinderGeometry(wRad * 0.58, wRad * 0.58, wWid + 0.014, 16);
  rimInnerGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(wWid + 0.022, wRad * 1.18, 0.042);
  const hubCapGeo = new THREE.CylinderGeometry(wRad * 0.16, wRad * 0.16, wWid + 0.028, 10);
  hubCapGeo.rotateZ(Math.PI / 2);
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd6, roughness: 0.28, metalness: 0.72, envMapIntensity: 1.15 });
  const innerHubMat = new THREE.MeshStandardMaterial({ color: 0x1e232b, roughness: 0.65, metalness: 0.35 });
  const wellMat = new THREE.MeshBasicMaterial({ color: 0x0b0d12 });
  const wellGeo = new THREE.CylinderGeometry(wRad * 1.08, wRad * 1.08, 0.14, 16);
  wellGeo.rotateZ(Math.PI / 2);

  const wheelSpins = [];
  for (const [wx, wz] of [
    [trackHalf, wheelbaseFront],
    [-trackHalf, wheelbaseFront],
    [trackHalf, wheelbaseRear],
    [-trackHalf, wheelbaseRear],
  ]) {
    // Dark recessed wheel-well liner tucked inward behind each wheel
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.set(wx - Math.sign(wx) * 0.09, wRad + 0.02, wz);
    body.add(well);

    const spinGroup = new THREE.Group();
    spinGroup.position.set(wx, wRad, wz);
    spinGroup.add(new THREE.Mesh(tireGeo, tireMat));
    spinGroup.add(new THREE.Mesh(rimRingGeo, alloyMat));
    spinGroup.add(new THREE.Mesh(rimInnerGeo, innerHubMat));
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(spokeGeo, alloyMat);
      sp.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(sp);
    }
    spinGroup.add(new THREE.Mesh(hubCapGeo, alloyMat));
    root.add(spinGroup);
    wheelSpins.push(spinGroup);
  }

  root.traverse((obj) => {
    if (obj.isMesh && obj.material && !obj.material.transparent) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    wheelSpins,
    halfL: style === 'kei' ? 1.80 : style === 'hatch' ? 1.92 : style === 'van' ? 2.30 : style === 'suv' ? 2.20 : 2.15,
    halfW: style === 'kei' ? 0.82 : style === 'hatch' ? 0.88 : style === 'suv' ? 0.96 : 0.92,
    setNightLights(mode) {
      const isDay = mode === 'day';
      const isSunset = mode === 'sunset';
      poolMesh.visible = !isDay;
      poolMat.opacity = isSunset ? 0.14 : 0.28;
      shadowMesh.material.opacity = isDay ? 0.64 : 0.78;
      tailMat.color.setHex(isDay ? 0xa03a42 : 0xd4424e);
      tailMat.emissiveIntensity = isDay ? 0.25 : isSunset ? 0.68 : 0.95;
      headMat.color.setHex(isDay ? 0xe6e4da : 0xfff8e6);
      headMat.emissiveIntensity = isDay ? 0.25 : isSunset ? 1.15 : 1.55;
      amberMat.emissiveIntensity = isDay ? 0.18 : 0.65;
    },
  };
}
