import * as THREE from '/static/vendor/three.module.min.js';

// ============================================================================
// Authentic Initial D 3D Car Models (AE86, FD3S, FC3S, BNR32)
// Coordinate convention: +Z = Front, -Z = Rear, +Y = Up, +X = Left, -X = Right
// ============================================================================

const CJK_SANS = '"Noto Sans CJK JP", "Hiragino Sans", "Yu Gothic", sans-serif';
const CJK_SERIF = '"Noto Serif CJK JP", "Hiragino Mincho ProN", "Yu Mincho", serif';

let sharedHeadlightPoolTex = null;
let sharedShadowTex = null;
let sharedRadialGlowTex = null;

function createPaintMaterial({ color, roughness = 0.22, metalness = 0.25, clearcoat = 1.0, clearcoatRoughness = 0.12 }) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity: 1.35,
  });
}

function createRadialGlowTexture() {
  if (sharedRadialGlowTex) return sharedRadialGlowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.10)');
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

  // Twin overlapping xenon-warm headlight pools projecting forward onto wet asphalt
  for (const cx of [90, 166]) {
    ctx.save();
    ctx.translate(cx, 385);
    ctx.scale(0.68, 1.62);
    const grad = ctx.createRadialGradient(0, 0, 8, 0, -60, 212);
    grad.addColorStop(0.0, 'rgba(235, 246, 255, 0.86)');
    grad.addColorStop(0.30, 'rgba(215, 234, 255, 0.40)');
    grad.addColorStop(0.68, 'rgba(180, 212, 255, 0.12)');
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

  ctx.save();
  ctx.translate(128, 256);
  ctx.scale(1.0, 2.0);
  const grad = ctx.createRadialGradient(0, 0, 32, 0, 0, 122);
  grad.addColorStop(0.0, 'rgba(2, 4, 8, 0.92)');
  grad.addColorStop(0.58, 'rgba(2, 4, 8, 0.62)');
  grad.addColorStop(1.0, 'rgba(2, 4, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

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

  // Classic Japanese white passenger plate
  ctx.fillStyle = '#f2f5f7';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#9aa6b2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);

  // Mounting bolts
  ctx.fillStyle = '#707c88';
  ctx.beginPath();
  ctx.arc(46, 22, 5, 0, Math.PI * 2);
  ctx.arc(210, 22, 5, 0, Math.PI * 2);
  ctx.fill();

  // Dark green Japanese plate typography
  ctx.fillStyle = '#11582a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 32px ${CJK_SANS}`;
  ctx.fillText(region, 128, 34);

  ctx.font = `700 34px ${CJK_SANS}`;
  ctx.fillText(kana, 36, 86);

  ctx.font = `900 50px monospace`;
  ctx.fillText(number, 146, 86);

  const tex = new THREE.CanvasTexture(c);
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
  tex.anisotropy = 4;
  return tex;
}

function createTeamDecalTexture(kanji, english, { kanjiColor, engColor, accentColor }) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  // Subtle underline slash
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
  tex.anisotropy = 4;
  return tex;
}

function createGtrBadgeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#12151d';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#c4cddb';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 56);

  ctx.fillStyle = '#e5ebf5';
  ctx.font = '900 32px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('GT', 14, 34);

  ctx.fillStyle = '#e6222e';
  ctx.font = 'italic 900 38px sans-serif';
  ctx.fillText('R', 72, 34);

  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Extrude a 2D [z, y] side profile along car width (X)
function extrudeSideProfile(points, width, bevel, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const b = Math.max(0, bevel);
  const depth = Math.max(0.06, width - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth * 0.5);
  // Rotate so shape X -> +Z (front), shape Y -> +Y (up), extrusion Z -> -X..+X
  geo.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

// Add front or rear sloped windshield offset along outward surface normal
// so ExtrudeGeometry cabin bevels never cover the glass!
function addAngledGlassPane(parent, { z1, y1, z2, y2, width, offset = 0.042, mat, thickness = 0.022 }) {
  const dz = z2 - z1;
  const dy = y2 - y1;
  const len = Math.hypot(dz, dy);
  const rotX = Math.atan2(dz, dy);

  let ny = -Math.sin(rotX);
  let nz = Math.cos(rotX);
  if (ny < 0) {
    ny = -ny;
    nz = -nz;
  }

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, len * 0.94, thickness), mat);
  mesh.position.set(0, (y1 + y2) * 0.5 + ny * offset, (z1 + z2) * 0.5 + nz * offset);
  mesh.rotation.x = rotX;
  parent.add(mesh);
  return mesh;
}

function addPlates(parent, { region, kana, number, frontZ, frontY, rearZ, rearY }) {
  const tex = createPlateTexture(region, kana, number);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const geo = new THREE.PlaneGeometry(0.42, 0.21);

  const front = new THREE.Mesh(geo, mat);
  front.position.set(0, frontY, frontZ);
  parent.add(front);

  const rear = new THREE.Mesh(geo, mat);
  rear.position.set(0, rearY, rearZ);
  rear.rotation.y = Math.PI;
  parent.add(rear);
}

function addPopUpHeadlights(parent, { bodyMat, trimMat, x, y, z, width = 0.38 }) {
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff7dc });
  for (const side of [-1, 1]) {
    const grp = new THREE.Group();
    grp.position.set(side * x, y, z);

    // Raised wedge lid
    const hood = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.34), bodyMat);
    hood.position.set(0, 0.04, -0.02);
    hood.rotation.x = 0.14;
    grp.add(hood);

    // Dark recessed bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.94, 0.14, 0.06), trimMat);
    bezel.position.set(0, 0.02, 0.14);
    grp.add(bezel);

    // Warm-white glowing headlamp lens
    const lens = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.105, 0.04), lensMat);
    lens.position.set(0, 0.02, 0.165);
    grp.add(lens);

    parent.add(grp);
  }
}

function addSideMirrors(parent, { mat, x, y, z }) {
  const stemGeo = new THREE.BoxGeometry(0.14, 0.05, 0.08);
  const capGeo = new THREE.BoxGeometry(0.18, 0.11, 0.15);
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(stemGeo, mat);
    stem.position.set(side * x, y, z);
    const cap = new THREE.Mesh(capGeo, mat);
    cap.position.set(side * (x + 0.1), y + 0.03, z - 0.02);
    parent.add(stem, cap);
  }
}

function addExhausts(parent, positions) {
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e4,
    metalness: 0.85,
    roughness: 0.22,
  });
  const boreMat = new THREE.MeshBasicMaterial({ color: 0x101218 });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff7b1a,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    color: 0x7ce4ff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const boostFlames = [];
  for (const [ex, ey, ez, radius = 0.065, angleY = 0] of positions) {
    const grp = new THREE.Group();
    grp.position.set(ex, ey, ez);
    grp.rotation.y = angleY;

    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, 0.24, 12), pipeMat);
    pipe.rotation.x = Math.PI / 2;
    grp.add(pipe);

    const bore = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.04, 10), boreMat);
    bore.rotation.x = Math.PI / 2;
    bore.position.z = -0.11;
    grp.add(bore);

    // Drift-boost exhaust afterfire cone (points backward -Z)
    const flameGroup = new THREE.Group();
    flameGroup.position.z = -0.14;
    flameGroup.visible = false;

    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.55, 0.72, 8), flameOuterMat);
    outerCone.rotation.x = -Math.PI / 2;
    outerCone.position.z = -0.36;
    flameGroup.add(outerCone);

    const coreCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.9, 0.42, 8), flameCoreMat);
    coreCone.rotation.x = -Math.PI / 2;
    coreCone.position.z = -0.21;
    flameGroup.add(coreCone);

    grp.add(flameGroup);
    parent.add(grp);
    boostFlames.push(flameGroup);
  }
  return boostFlames;
}

function addWheels(root, { wheelbaseFront, wheelbaseRear, trackHalf, rimColor, lipColor = 0xdbe2ec, spokes = 5 }) {
  const radius = 0.34;
  const width = 0.27;

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.92, metalness: 0.04 });

  const barrelGeo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width * 0.84, 14);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x0c0e13, roughness: 0.6, metalness: 0.25 });

  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.45,
    roughness: 0.28,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: lipColor,
    metalness: 0.72,
    roughness: 0.22,
  });

  const lipGeo = new THREE.TorusGeometry(radius * 0.64, 0.024, 8, 18);
  lipGeo.rotateY(Math.PI / 2);

  const hubGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.045, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const spokeThick = spokes >= 8 ? 0.04 : 0.056;
  const spokeGeo = new THREE.BoxGeometry(0.028, radius * 0.56, spokeThick);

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

    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    spinGroup.add(new THREE.Mesh(tireGeo, tireMat));
    spinGroup.add(new THREE.Mesh(barrelGeo, barrelMat));

    const outerFaceX = sideSign * width * 0.46;
    const lip = new THREE.Mesh(lipGeo, lipMat);
    lip.position.x = outerFaceX;
    spinGroup.add(lip);

    const hub = new THREE.Mesh(hubGeo, rimMat);
    hub.position.x = outerFaceX;
    spinGroup.add(hub);

    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      const rMid = radius * 0.32;
      spoke.position.set(outerFaceX, Math.cos(a) * rMid, Math.sin(a) * rMid);
      spoke.rotation.x = a;
      spinGroup.add(spoke);
    }

    root.add(pivot);
    if (isFront) frontPivots.push(pivot);
    wheelSpins.push(spinGroup);
  }

  return { frontPivots, wheelSpins };
}

function addWheelArchFlares(parent, { x, frontZ, rearZ, radius = 0.41, mat }) {
  const archGeo = new THREE.TorusGeometry(radius, 0.038, 6, 14, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const wz of [frontZ, rearZ]) {
      const arch = new THREE.Mesh(archGeo, mat);
      arch.position.set(side * x, 0.35, wz);
      parent.add(arch);
    }
  }
}

function addHeadlightPoolAndShadow(root, modelId, isPlayer) {
  // Soft under-car contact shadow
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.45, 4.95),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.058, 0);
  root.add(shadowMesh);

  // Subtle NFS Underground neon underglow reflection on wet midnight asphalt
  const underglowColors = {
    ae86: 0x32e0ff,
    fd3s: 0xffb300,
    fc3s: 0x86c8ff,
    r32: 0xff223c,
  };
  const underglowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 5.5),
    new THREE.MeshBasicMaterial({
      map: createRadialGlowTexture(),
      color: underglowColors[modelId] || 0x32e0ff,
      transparent: true,
      opacity: isPlayer ? 0.34 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  underglowMesh.rotation.x = -Math.PI / 2;
  underglowMesh.position.set(0, 0.068, 0);
  root.add(underglowMesh);

  // Soft radial-gradient xenon twin headlight pool hugging the wet road at y = 0.09
  const poolMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.6, 17.5),
    new THREE.MeshBasicMaterial({
      map: createHeadlightPoolTexture(),
      transparent: true,
      opacity: isPlayer ? 0.62 : 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  poolMesh.rotation.x = -Math.PI / 2;
  poolMesh.position.set(0, 0.09, 10.1);
  root.add(poolMesh);

  // Crimson taillight/brake wet-asphalt reflection pool behind the rear bumper
  const brakeGlowMat = new THREE.MeshBasicMaterial({
    map: createRadialGlowTexture(),
    color: 0xff1e34,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const brakeGlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2), brakeGlowMat);
  brakeGlowMesh.rotation.x = -Math.PI / 2;
  brakeGlowMesh.position.set(0, 0.082, -3.45);
  root.add(brakeGlowMesh);

  return { brakeGlowMat };
}

// ============================================================================
// 1. AE86 — Takumi Fujiwara's Toyota Sprinter Trueno GT-APEX (Panda 3-Door)
// ============================================================================
function buildAE86(tiltGroup, root) {
  const pandaWhite = createPaintMaterial({ color: 0xf4f7fc, roughness: 0.22, metalness: 0.18, clearcoat: 1.0, clearcoatRoughness: 0.1 });
  const pandaBlack = createPaintMaterial({ color: 0x161a24, roughness: 0.34, metalness: 0.24, clearcoat: 0.65, clearcoatRoughness: 0.2 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.72, metalness: 0.08 });
  const glassMat = createPaintMaterial({ color: 0x0d182d, roughness: 0.06, metalness: 0.85, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xb01622 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf4931d });
  const fogMat = new THREE.MeshBasicMaterial({ color: 0xffd32b });
  const reverseMat = new THREE.MeshBasicMaterial({ color: 0xdce4f0 });

  // Lower black panda skirt & bumpers (y: 0.24..0.56)
  const lowerProfile = [
    [2.12, 0.28],
    [2.14, 0.54],
    [-2.12, 0.56],
    [-2.10, 0.29],
    [-1.78, 0.24],
    [1.80, 0.24],
  ];
  tiltGroup.add(extrudeSideProfile(lowerProfile, 1.86, 0.03, pandaBlack));

  // Upper panda white wedge body (y: 0.54..0.88)
  const upperProfile = [
    [2.08, 0.54],
    [2.02, 0.73],
    [1.42, 0.80],
    [0.78, 0.83],
    [-2.08, 0.88],
    [-2.10, 0.55],
  ];
  tiltGroup.add(extrudeSideProfile(upperProfile, 1.86, 0.03, pandaWhite));

  // Signature black beltline molding strip around waist
  const beltStripe = new THREE.Mesh(new THREE.BoxGeometry(1.885, 0.075, 4.18), pandaBlack);
  beltStripe.position.set(0, 0.62, 0.0);
  tiltGroup.add(beltStripe);

  // 3-door hatchback cabin profile
  const cabinProfile = [
    [0.80, 0.82],
    [0.16, 1.29],
    [-0.98, 1.30],
    [-1.94, 0.88],
  ];
  tiltGroup.add(extrudeSideProfile(cabinProfile, 1.56, 0.035, pandaWhite));

  // Side windows protruding cleanly from cabin sides
  const sideWinProfile = [
    [0.62, 0.88],
    [0.16, 1.23],
    [-0.92, 1.24],
    [-1.62, 0.90],
  ];
  tiltGroup.add(extrudeSideProfile(sideWinProfile, 1.59, 0.012, glassMat));

  // Thin black B-pillars on side glass
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.09), pandaBlack);
    pillar.position.set(side * 0.79, 1.06, -0.35);
    pillar.rotation.x = 0.06;
    tiltGroup.add(pillar);
  }

  // Front & rear angled glass panes offset +0.042m along outward normal
  addAngledGlassPane(tiltGroup, { z1: 0.79, y1: 0.83, z2: 0.16, y2: 1.29, width: 1.44, offset: 0.042, mat: glassMat });
  addAngledGlassPane(tiltGroup, { z1: -1.92, y1: 0.89, z2: -0.98, y2: 1.30, width: 1.40, offset: 0.042, mat: glassMat });

  // Black wheel-arch flares
  addWheelArchFlares(tiltGroup, { x: 0.925, frontZ: 1.26, rearZ: -1.24, radius: 0.40, mat: pandaBlack });

  // Raised pop-up headlights
  addPopUpHeadlights(tiltGroup, { bodyMat: pandaWhite, trimMat: pandaBlack, x: 0.58, y: 0.79, z: 1.82, width: 0.38 });

  // Front nose trim, twin yellow lower bumper fog lamps & corner signals (proud of +0.03 bevel)
  const noseSlot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.06), pandaBlack);
  noseSlot.position.set(0, 0.67, 2.09);
  tiltGroup.add(noseSlot);

  const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.06), rubberMat);
  lowerIntake.position.set(0, 0.36, 2.165);
  tiltGroup.add(lowerIntake);

  for (const side of [-1, 1]) {
    const fog = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.05), fogMat);
    fog.position.set(side * 0.54, 0.42, 2.18);
    tiltGroup.add(fog);

    const turn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.05), amberMat);
    turn.position.set(side * 0.76, 0.52, 2.172);
    tiltGroup.add(turn);
  }

  // Black rubber hatch ducktail spoiler
  const ducktail = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 0.24), rubberMat);
  ducktail.position.set(0, 0.93, -1.98);
  ducktail.rotation.x = 0.24;
  tiltGroup.add(ducktail);

  // Kouki rear taillight bar (dark garnish + red main + amber outer + white reverse)
  const tailBarBg = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.06), rubberMat);
  tailBarBg.position.set(0, 0.73, -2.13);
  tiltGroup.add(tailBarBg);

  for (const side of [-1, 1]) {
    const redLens = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.04), tailMat);
    redLens.position.set(side * 0.48, 0.73, -2.155);
    tiltGroup.add(redLens);

    const amberOuter = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), amberMat);
    amberOuter.position.set(side * 0.78, 0.73, -2.155);
    tiltGroup.add(amberOuter);

    const revLens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.04), reverseMat);
    revLens.position.set(side * 0.19, 0.73, -2.155);
    tiltGroup.add(revLens);
  }

  // Canon 藤原とうふ店 (自家用) decal on the RIGHT (-X) door ONLY at x = -0.945!
  const tofuTex = createFujiwaraDecalTexture();
  const tofuDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.29),
    new THREE.MeshBasicMaterial({ map: tofuTex, transparent: true })
  );
  tofuDecal.position.set(-0.945, 0.74, 0.06);
  tofuDecal.rotation.y = -Math.PI / 2;
  tiltGroup.add(tofuDecal);

  addSideMirrors(tiltGroup, { mat: pandaBlack, x: 0.80, y: 0.92, z: 0.56 });
  addPlates(tiltGroup, {
    region: '群馬 55',
    kana: 'お',
    number: '13-954',
    frontZ: 2.205,
    frontY: 0.39,
    rearZ: -2.165,
    rearY: 0.43,
  });

  // Single chrome exhaust
  const boostFlames = addExhausts(tiltGroup, [[0.52, 0.25, -2.16, 0.062, 0]]);
  // 8-spoke dark gunmetal RS Watanabe wheels
  const { frontPivots, wheelSpins } = addWheels(root, {
    wheelbaseFront: 1.26,
    wheelbaseRear: -1.24,
    trackHalf: 0.88,
    rimColor: 0x3b424e,
    lipColor: 0xdce4ef,
    spokes: 8,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xff243a : 0x9e1522);
    },
  };
}

// ============================================================================
// 2. FD3S — Keisuke Takahashi's Mazda RX-7 Type R (Competition Yellow)
// ============================================================================
function buildFD3S(tiltGroup, root) {
  const yellowMat = createPaintMaterial({ color: 0xffca08, roughness: 0.18, metalness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.44, metalness: 0.22 });
  const glassMat = createPaintMaterial({ color: 0x0b1528, roughness: 0.05, metalness: 0.88, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xb01622 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xffa624 });

  // Low-slung curvaceous fastback body
  const bodyProfile = [
    [2.15, 0.28],
    [2.13, 0.50],
    [1.92, 0.65],
    [1.30, 0.74],
    [0.72, 0.78],
    [-1.40, 0.84],
    [-2.08, 0.82],
    [-2.14, 0.58],
    [-2.08, 0.27],
    [-1.68, 0.23],
    [1.76, 0.23],
  ];
  tiltGroup.add(extrudeSideProfile(bodyProfile, 1.92, 0.05, yellowMat));

  // Wide rear haunches / sculpted fenders
  const haunchGeo = new THREE.BoxGeometry(0.18, 0.34, 1.38);
  for (const side of [-1, 1]) {
    const haunch = new THREE.Mesh(haunchGeo, yellowMat);
    haunch.position.set(side * 0.90, 0.64, -1.24);
    tiltGroup.add(haunch);
  }

  // Dark front chin lip & side skirts
  const chinLip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.07, 0.32), trimMat);
  chinLip.position.set(0, 0.23, 2.02);
  tiltGroup.add(chinLip);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 1.85), trimMat);
    skirt.position.set(side * 0.95, 0.24, 0.0);
    tiltGroup.add(skirt);
  }

  // Teardrop fastback cabin
  const cabinProfile = [
    [0.74, 0.76],
    [0.02, 1.20],
    [-0.78, 1.19],
    [-1.88, 0.83],
  ];
  tiltGroup.add(extrudeSideProfile(cabinProfile, 1.50, 0.04, yellowMat));

  const sideWinProfile = [
    [0.54, 0.82],
    [0.02, 1.14],
    [-0.72, 1.13],
    [-1.38, 0.85],
  ];
  tiltGroup.add(extrudeSideProfile(sideWinProfile, 1.54, 0.012, glassMat));

  addAngledGlassPane(tiltGroup, { z1: 0.74, y1: 0.77, z2: 0.02, y2: 1.20, width: 1.38, offset: 0.042, mat: glassMat });
  addAngledGlassPane(tiltGroup, { z1: -1.86, y1: 0.84, z2: -0.78, y2: 1.19, width: 1.32, offset: 0.042, mat: glassMat });

  // Raised pop-up headlights
  addPopUpHeadlights(tiltGroup, { bodyMat: yellowMat, trimMat, x: 0.59, y: 0.71, z: 1.78, width: 0.36 });

  // Smiling FD3S front intake mouth + bumper combo lights (proud of +0.05 bevel)
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.07), trimMat);
  mouth.position.set(0, 0.35, 2.20);
  tiltGroup.add(mouth);

  for (const side of [-1, 1]) {
    const combo = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.05), amberMat);
    combo.position.set(side * 0.66, 0.49, 2.19);
    tiltGroup.add(combo);

    // Front fender side vent
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.24), trimMat);
    vent.position.set(side * 0.96, 0.44, 0.84);
    tiltGroup.add(vent);
  }

  // Curved yellow rear wing with endplates
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.07, 0.30), yellowMat);
  wingBlade.position.set(0, 1.10, -1.98);
  wingBlade.rotation.x = 0.08;
  tiltGroup.add(wingBlade);

  for (const side of [-1, 1]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.22), yellowMat);
    pylon.position.set(side * 0.64, 0.96, -1.96);
    tiltGroup.add(pylon);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.20, 0.36), yellowMat);
    endplate.position.set(side * 0.93, 1.08, -1.98);
    tiltGroup.add(endplate);
  }

  // Full-width smoked taillight bar with 3 glowing round crimson pods per side (6 total)
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.21, 0.06), trimMat);
  tailBar.position.set(0, 0.68, -2.185);
  tiltGroup.add(tailBar);

  const podGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.04, 14);
  podGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const ox of [0.38, 0.56, 0.74]) {
      const pod = new THREE.Mesh(podGeo, tailMat);
      pod.position.set(side * ox, 0.68, -2.212);
      tiltGroup.add(pod);
    }
  }

  // 赤城 RedSuns side decals on both sides
  const redsunsTex = createTeamDecalTexture('赤城', 'RedSuns', {
    kanjiColor: '#16181f',
    engColor: '#c91b26',
    accentColor: '#16181f',
  });
  const decalMat = new THREE.MeshBasicMaterial({ map: redsunsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.24), decalMat);
    decal.position.set(side * 0.975, 0.56, -0.05);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addSideMirrors(tiltGroup, { mat: yellowMat, x: 0.78, y: 0.87, z: 0.44 });
  addPlates(tiltGroup, {
    region: '群馬 33',
    kana: 'よ',
    number: '63-887',
    frontZ: 2.24,
    frontY: 0.36,
    rearZ: -2.208,
    rearY: 0.43,
  });

  // Single large angled exhaust
  const boostFlames = addExhausts(tiltGroup, [[-0.58, 0.25, -2.20, 0.076, -0.14]]);
  // Gold 5-spoke Mazdaspeed wheels
  const { frontPivots, wheelSpins } = addWheels(root, {
    wheelbaseFront: 1.28,
    wheelbaseRear: -1.26,
    trackHalf: 0.91,
    rimColor: 0xe3b53c,
    lipColor: 0xf4e0a8,
    spokes: 5,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xff2238 : 0xa01420);
    },
  };
}

// ============================================================================
// 3. FC3S — Ryosuke Takahashi's Mazda Savanna RX-7 ∞ III (Crystal White)
// ============================================================================
function buildFC3S(tiltGroup, root) {
  const whiteMat = createPaintMaterial({ color: 0xf2f6fd, roughness: 0.19, metalness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.09 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.44, metalness: 0.2 });
  const glassMat = createPaintMaterial({ color: 0x0c172b, roughness: 0.06, metalness: 0.86, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xb01622 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf5921d });

  // Late-80s sharp wedge coupe body
  const bodyProfile = [
    [2.16, 0.29],
    [2.14, 0.52],
    [1.98, 0.67],
    [1.36, 0.76],
    [0.70, 0.80],
    [-2.08, 0.85],
    [-2.14, 0.60],
    [-2.10, 0.28],
    [-1.72, 0.24],
    [1.78, 0.24],
  ];
  tiltGroup.add(extrudeSideProfile(bodyProfile, 1.88, 0.035, whiteMat));

  // Signature black wraparound beltline molding
  const beltline = new THREE.Mesh(new THREE.BoxGeometry(1.905, 0.075, 4.26), trimMat);
  beltline.position.set(0, 0.59, 0.01);
  tiltGroup.add(beltline);

  // Lower black front lip
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.07, 0.28), trimMat);
  frontLip.position.set(0, 0.24, 2.04);
  tiltGroup.add(frontLip);

  // Crisp fastback wedge cabin
  const cabinProfile = [
    [0.72, 0.79],
    [0.06, 1.22],
    [-0.84, 1.22],
    [-1.94, 0.85],
  ];
  tiltGroup.add(extrudeSideProfile(cabinProfile, 1.50, 0.035, whiteMat));

  // Wraparound glass greenhouse
  const sideWinProfile = [
    [0.54, 0.85],
    [0.06, 1.16],
    [-0.78, 1.16],
    [-1.66, 0.87],
  ];
  tiltGroup.add(extrudeSideProfile(sideWinProfile, 1.54, 0.012, glassMat));

  addAngledGlassPane(tiltGroup, { z1: 0.72, y1: 0.80, z2: 0.06, y2: 1.22, width: 1.38, offset: 0.042, mat: glassMat });
  addAngledGlassPane(tiltGroup, { z1: -1.92, y1: 0.86, z2: -0.84, y2: 1.22, width: 1.38, offset: 0.042, mat: glassMat });

  // Asymmetric off-center Turbo II hood scoop (left side of hood, +X)
  const scoopHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.085, 0.52), whiteMat);
  scoopHousing.position.set(0.28, 0.79, 1.22);
  scoopHousing.rotation.x = 0.08;
  tiltGroup.add(scoopHousing);

  const scoopOpening = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.06), trimMat);
  scoopOpening.position.set(0.28, 0.80, 1.48);
  tiltGroup.add(scoopOpening);

  // Raised pop-up headlights
  addPopUpHeadlights(tiltGroup, { bodyMat: whiteMat, trimMat, x: 0.59, y: 0.74, z: 1.84, width: 0.38 });

  // Front rectangular bumper intake + amber signals (proud of +0.035 bevel)
  const frontIntake = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.07), trimMat);
  frontIntake.position.set(0, 0.36, 2.198);
  tiltGroup.add(frontIntake);

  for (const side of [-1, 1]) {
    const turn = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.05), amberMat);
    turn.position.set(side * 0.68, 0.49, 2.195);
    tiltGroup.add(turn);
  }

  // Subtle white lip spoiler on rear hatch edge
  const lipSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.075, 0.22), whiteMat);
  lipSpoiler.position.set(0, 0.89, -2.02);
  lipSpoiler.rotation.x = 0.16;
  tiltGroup.add(lipSpoiler);

  // Smoked rear panel with twin square crimson tail clusters per side
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.06), trimMat);
  tailPanel.position.set(0, 0.69, -2.172);
  tiltGroup.add(tailPanel);

  for (const side of [-1, 1]) {
    for (const ox of [0.36, 0.58]) {
      const sqLens = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), tailMat);
      sqLens.position.set(side * ox, 0.69, -2.198);
      tiltGroup.add(sqLens);
    }
    const amberOuter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), amberMat);
    amberOuter.position.set(side * 0.78, 0.69, -2.198);
    tiltGroup.add(amberOuter);
  }

  // 赤城 RedSuns decals on both sides
  const redsunsTex = createTeamDecalTexture('赤城', 'RedSuns', {
    kanjiColor: '#141822',
    engColor: '#d41c28',
    accentColor: '#d41c28',
  });
  const decalMat = new THREE.MeshBasicMaterial({ map: redsunsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.24), decalMat);
    decal.position.set(side * 0.955, 0.71, -0.10);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addSideMirrors(tiltGroup, { mat: whiteMat, x: 0.78, y: 0.89, z: 0.46 });
  addPlates(tiltGroup, {
    region: '群馬 58',
    kana: 'ぬ',
    number: '13-137',
    frontZ: 2.238,
    frontY: 0.37,
    rearZ: -2.192,
    rearY: 0.43,
  });

  // Dual symmetrical chrome exhausts
  const boostFlames = addExhausts(tiltGroup, [
    [0.58, 0.25, -2.19, 0.064, 0],
    [-0.58, 0.25, -2.19, 0.064, 0],
  ]);

  // Silver 5-spoke wheels
  const { frontPivots, wheelSpins } = addWheels(root, {
    wheelbaseFront: 1.28,
    wheelbaseRear: -1.26,
    trackHalf: 0.89,
    rimColor: 0xe2eaf5,
    lipColor: 0xf6faff,
    spokes: 5,
  });

  return {
    tailMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailMat.color.setHex(active ? 0xff2238 : 0xa01420);
    },
  };
}

// ============================================================================
// 4. R32 — Takeshi Nakazato's Nissan Skyline GT-R (BNR32 Black Pearl)
// ============================================================================
function buildR32(tiltGroup, root) {
  // Glossy Black Pearl clearcoat catches midnight moonlight, neon horizon & streetlights cleanly
  const blackPearl = createPaintMaterial({ color: 0x262f42, roughness: 0.18, metalness: 0.44, clearcoat: 1.0, clearcoatRoughness: 0.08 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x12161f, roughness: 0.5, metalness: 0.24 });
  const intercoolerMat = new THREE.MeshStandardMaterial({ color: 0xc8d5e8, roughness: 0.24, metalness: 0.85 });
  const glassMat = createPaintMaterial({ color: 0x0c182c, roughness: 0.05, metalness: 0.88, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8e2 });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf49620 });
  const tailRingMat = new THREE.MeshBasicMaterial({ color: 0xc41422 });
  const tailCoreMat = new THREE.MeshBasicMaterial({ color: 0x5c0a12 });

  // Muscular 3-box notchback coupe body with distinct flat horizontal trunk deck
  const bodyProfile = [
    [2.22, 0.28],
    [2.22, 0.72],
    [2.10, 0.82],
    [0.82, 0.87],
    [-1.25, 0.90],
    [-2.18, 0.90],
    [-2.22, 0.76],
    [-2.18, 0.28],
    [-1.78, 0.24],
    [1.82, 0.24],
  ];
  tiltGroup.add(extrudeSideProfile(bodyProfile, 1.92, 0.032, blackPearl));

  // Flared boxy GT-R fenders front & rear
  for (const side of [-1, 1]) {
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 1.12), blackPearl);
    frontFender.position.set(side * 0.92, 0.56, 1.32);
    tiltGroup.add(frontFender);

    const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 1.32), blackPearl);
    rearFender.position.set(side * 0.93, 0.59, -1.28);
    tiltGroup.add(rearFender);
  }

  // Distinct 3-box notchback greenhouse (ends cleanly at z = -1.34 leaving flat trunk deck)
  const cabinProfile = [
    [0.82, 0.86],
    [0.24, 1.33],
    [-0.78, 1.33],
    [-1.34, 0.90],
  ];
  tiltGroup.add(extrudeSideProfile(cabinProfile, 1.56, 0.032, blackPearl));

  const sideWinProfile = [
    [0.64, 0.91],
    [0.24, 1.27],
    [-0.74, 1.27],
    [-1.16, 0.93],
  ];
  tiltGroup.add(extrudeSideProfile(sideWinProfile, 1.60, 0.012, glassMat));

  // B-pillar on side windows
  for (const side of [-1, 1]) {
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.10), darkTrim);
    bPillar.position.set(side * 0.805, 1.09, -0.26);
    tiltGroup.add(bPillar);
  }

  addAngledGlassPane(tiltGroup, { z1: 0.82, y1: 0.87, z2: 0.24, y2: 1.33, width: 1.44, offset: 0.042, mat: glassMat });
  addAngledGlassPane(tiltGroup, { z1: -1.34, y1: 0.90, z2: -0.78, y2: 1.33, width: 1.42, offset: 0.042, mat: glassMat });

  // Fixed rectangular headlights + amber outer corner markers (proud of +0.032 bevel)
  for (const side of [-1, 1]) {
    const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.06), headMat);
    headlamp.position.set(side * 0.62, 0.72, 2.256);
    tiltGroup.add(headlamp);

    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.08), amberMat);
    corner.position.set(side * 0.88, 0.72, 2.238);
    tiltGroup.add(corner);
  }

  // Slatted front grille + red GT-R badge
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.15, 0.06), darkTrim);
  grilleBg.position.set(0, 0.72, 2.255);
  tiltGroup.add(grilleBg);

  for (const sy of [0.68, 0.72, 0.76]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.015, 0.07), blackPearl);
    slat.position.set(0, sy, 2.26);
    tiltGroup.add(slat);
  }

  const gtrBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.11),
    new THREE.MeshBasicMaterial({ map: createGtrBadgeTexture() })
  );
  gtrBadge.position.set(-0.22, 0.72, 2.298);
  tiltGroup.add(gtrBadge);

  // Lower GT-R bumper opening with visible silver intercooler core!
  const icFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 0.06), darkTrim);
  icFrame.position.set(0, 0.36, 2.255);
  tiltGroup.add(icFrame);

  const intercooler = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.17, 0.045), intercoolerMat);
  intercooler.position.set(0, 0.36, 2.275);
  tiltGroup.add(intercooler);

  // Horizontal fin lines across intercooler
  for (const fy of [0.31, 0.345, 0.38, 0.415]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.012, 0.055), darkTrim);
    fin.position.set(0, fy, 2.28);
    tiltGroup.add(fin);
  }

  // Tall boxy GT-R trunk spoiler
  const wingTop = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.28), blackPearl);
  wingTop.position.set(0, 1.19, -2.04);
  tiltGroup.add(wingTop);

  for (const side of [-1, 1]) {
    const sideLeg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.30, 0.28), blackPearl);
    sideLeg.position.set(side * 0.87, 1.05, -2.04);
    tiltGroup.add(sideLeg);
  }

  // Unmistakable QUAD round crimson afterburner taillights (4 glowing rings!)
  const rearPanel = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.26, 0.05), darkTrim);
  rearPanel.position.set(0, 0.73, -2.248);
  tiltGroup.add(rearPanel);

  const ringGeo = new THREE.TorusGeometry(0.086, 0.028, 8, 20);
  const coreGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.03, 14);
  coreGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    for (const ox of [0.46, 0.72]) {
      const ring = new THREE.Mesh(ringGeo, tailRingMat);
      ring.position.set(side * ox, 0.73, -2.278);
      tiltGroup.add(ring);

      const core = new THREE.Mesh(coreGeo, tailCoreMat);
      core.position.set(side * ox, 0.73, -2.272);
      tiltGroup.add(core);
    }
  }

  // Rear GT-R badge on right trunk lid
  const rearBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.09),
    new THREE.MeshBasicMaterial({ map: createGtrBadgeTexture() })
  );
  rearBadge.position.set(-0.62, 0.84, -2.268);
  rearBadge.rotation.y = Math.PI;
  tiltGroup.add(rearBadge);

  // 妙義 NightKids decals on both sides
  const nightKidsTex = createTeamDecalTexture('妙義', 'NightKids', {
    kanjiColor: '#dce4f2',
    engColor: '#ff3646',
    accentColor: '#dce4f2',
  });
  const nkMat = new THREE.MeshBasicMaterial({ map: nightKidsTex, transparent: true });
  for (const side of [-1, 1]) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.25), nkMat);
    decal.position.set(side * 0.975, 0.73, -0.02);
    decal.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tiltGroup.add(decal);
  }

  addSideMirrors(tiltGroup, { mat: blackPearl, x: 0.82, y: 0.96, z: 0.54 });
  addPlates(tiltGroup, {
    region: '群馬 33',
    kana: 'に',
    number: '26-037',
    frontZ: 2.288,
    frontY: 0.55,
    rearZ: -2.268,
    rearY: 0.44,
  });

  // Single large exhaust
  const boostFlames = addExhausts(tiltGroup, [[0.58, 0.25, -2.27, 0.078, 0]]);

  // Gunmetal 5-spoke forged wheels
  const { frontPivots, wheelSpins } = addWheels(root, {
    wheelbaseFront: 1.32,
    wheelbaseRear: -1.30,
    trackHalf: 0.92,
    rimColor: 0x7b8799,
    lipColor: 0xcbd5e2,
    spokes: 5,
  });

  return {
    tailMat: tailRingMat,
    frontPivots,
    wheelSpins,
    boostFlames,
    setBrakeLights(active) {
      tailRingMat.color.setHex(active ? 0xff243a : 0xb81422);
      tailCoreMat.color.setHex(active ? 0xff4c58 : 0x560a12);
    },
  };
}

// ============================================================================
// Public Factory: createInitialDCar(modelId, { isPlayer })
// ============================================================================
export function createInitialDCar(modelId, { isPlayer = false } = {}) {
  const root = new THREE.Group();
  const tiltGroup = new THREE.Group();
  root.add(tiltGroup);

  const { brakeGlowMat } = addHeadlightPoolAndShadow(root, modelId, isPlayer);

  let parts;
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
    case 'ae86':
    default:
      parts = buildAE86(tiltGroup, root);
      break;
  }

  return {
    root,
    tiltGroup,
    tailMat: parts.tailMat,
    frontPivots: parts.frontPivots,
    wheelSpins: parts.wheelSpins,
    boostFlames: parts.boostFlames,
    setBrakeLights(active) {
      parts.setBrakeLights(active);
      brakeGlowMat.opacity = active ? 0.66 : 0.22;
    },
  };
}
