// 分岐点ダッシュ!! 後半戦（遠隔操作版）の3D・洞窟版①〜④。表示ページが時刻を渡して1コマずつ描く。問題と答えはこのファイルに入っていない
import * as THREE from '../../se-test/lib/three.module.js';
import { buildUI, drawUI } from './ui_cave.js';
import { SET2, resolvePick, pointsFromMarks } from './feed.js';

const QS = new URLSearchParams(location.search);
const QN = Math.min(4, Math.max(1, Math.round(+(QS.get('q') || 1)) || 1)), QQ = SET2[QN - 1];
const { PICK, OK } = resolvePick(QQ, QS.get('pick'), null);
const MARKS = (QS.get('marks') || 'oooo').split('').slice(0, QN - 1);
const POINTS_BEFORE = QS.get('pt') != null ? +QS.get('pt') : pointsFromMarks(MARKS);
const CAP = QS.has('cap'), SCALE = QS.get('scale') ? +QS.get('scale') : 1;
const FEINT = QN === 2;
// 時間割（秒）：監督の選択 / 発進 / 地面が崩れはじめる・線路が光りはじめる / ◯✕と帯の起点 / ［結末］ / 一本道のダッシュ / 終わり
const T_PICK = 3.0, T_GO_S = 4.4, T_J = 8.2, T_FEINT = FEINT ? 11.5 : null, T_V = FEINT ? 12.7 : 9.15, T_DASH = FEINT ? 17.3 : 13.9, T_END = T_DASH + 6.2;
window.S2_TIMES = { T_PICK, T_GO: T_GO_S, T_J, T_V, T_FEINT, T_DASH, T_CARD: 1e9, T_UIOUT: 1e9, T_END };
// [画面の秒, 演出の秒]（演出の秒は第1ステージの時間割）。判定の地点までは正解も不正解も同じ
const RUN = [[0, 0], [3.0, 0.5], [3.4, 0.75], [4.2, 0.95], [8.7, 2.2]];
const TIME_MAP = [...RUN, ...(FEINT
  ? [[9.9, 2.9], [11.5, 2.98], ...(OK ? [[12.2, 3.9], [12.9, 4.6], [14.2, 5.3], [14.9, 5.65], [16.2, 6.25], [16.9, 6.85], [17.3, 7.5]] : [[11.7, 3.05], [12.9, 3.9], [14.2, 4.8], [17.3, 5.2]])]
  : OK ? [[9.9, 3.3], [10.6, 3.6], [13.3, 4.7], [13.9, 5.0]] : [[9.9, 3.3], [11.0, 3.9], [13.9, 4.9]])];
const DASH_START = T_DASH;
const SIDE = OK && !FEINT ? -PICK : PICK;   // 穴のある側（1＝右）。②は正解でも穴のある道へ進む
const KIND_Q = FEINT ? (OK ? 'q4' : 'q4ng') : OK ? 'ok' : '';


// ---------- helpers ----------
let seed = 7;
function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function noisify(geo, amt, keepY = null) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 1.7 + z * 0.9) * 0.5 + Math.sin(y * 2.3 + x * 0.6) * 0.3 + (rand() - 0.5) * 0.6;
    p.setXYZ(i, x + n * amt * 0.5, keepY === 'flat' ? y : y + n * amt, z + n * amt * 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}
const ease = (a) => a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
const clamp01 = (a) => a < 0 ? 0 : a > 1 ? 1 : a;
const lerp = (a, b, k) => a + (b - a) * k;

const MODE_OK = KIND_Q.includes('ok');
const MODE_Q4 = KIND_Q.includes('q4');
const MODE_Q4NG = KIND_Q.includes('q4ng');
const MODE_Q5OK = KIND_Q.includes('q5ok'), MODE_Q5NG = KIND_Q.includes('q5ng');   // 5th question: the gate   // 4th question, wrong answer: hangs like the feint, then falls (game over)

// ---------- renderer / scene ----------
const W = 1920, H = 1080;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: CAP });
renderer.setPixelRatio(SCALE); window.S2_RENDERER = renderer;
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const glBox = document.getElementById('gl');
glBox.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140a05);
scene.fog = new THREE.FogExp2(0x1a0d06, 0.045);   // dark amber haze instead of a black hole at the far end

const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 100);
const CAM = new THREE.Vector3(0, 5.2, 12.5);
const LOOK = new THREE.Vector3(0, 0.9, -4);
camera.position.copy(CAM);
camera.lookAt(LOOK);

scene.add(new THREE.AmbientLight(0x5a4434, 0.42));
scene.add(new THREE.HemisphereLight(0x2a3548, 0x140c08, 0.5));   // cool sky side: shadows lean blue against the warm lanterns
const key = new THREE.SpotLight(0xffd7a0, 60, 26, Math.PI / 5, 0.6, 1.4);
key.position.set(0, 8, 9);
key.target.position.set(0.4, 0, 1.5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
scene.add(key, key.target);

// ---------- materials ----------
const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95, flatShading: true });
const rockDark = new THREE.MeshStandardMaterial({ color: 0x2c2119, roughness: 1, flatShading: true, side: THREE.DoubleSide });
const dirtMat = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1, flatShading: true });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.85 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x4f321c, roughness: 0.9 });
const steel = new THREE.MeshStandardMaterial({ color: 0xa9b2b8, metalness: 0.45, roughness: 0.32 });
const iron = new THREE.MeshStandardMaterial({ color: 0x45484b, metalness: 0.35, roughness: 0.55 });

// ---------- cave ----------
const tunnel = noisify(new THREE.CylinderGeometry(8.5, 8.5, 60, 48, 30, true), 0.9);
tunnel.rotateX(Math.PI / 2);
const tunnelMesh = new THREE.Mesh(tunnel, new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1, flatShading: true, side: THREE.BackSide }));
tunnelMesh.position.set(0, 4.2, -14);
scene.add(tunnelMesh);

// ---------- track curves ----------
const main = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 16), new THREE.Vector3(0, 0, 7), new THREE.Vector3(0, 0, 1.5)]);
// each branch bends out, then runs straight into its own tunnel (left / right of a rock divider)
const branchPts = (sx) => [[0, 1.5], [0.3, 0.2], [1.2, -1.8], [2.6, -4.2], [3.25, -7.2], [3.4, -11], [3.4, -17], [3.4, -24]].map(([x, z]) => new THREE.Vector3(sx * x, 0, z));
// leftC = the branch without the pit, rightC = the branch with the pit (names kept from the first version)
const leftC = new THREE.CatmullRomCurve3(branchPts(-SIDE));
const rightC = new THREE.CatmullRomCurve3(branchPts(SIDE));
// the pit timings were tuned on the old, shorter branch: keep the same distances in metres
const UK = new THREE.CatmullRomCurve3([[0, 0, 1.5], [0.3, 0, 0.2], [1.2, 0, -1.8], [2.8, 0, -4.2], [5.2, 0, -7.4], [8, 0, -10.4]].map(a => new THREE.Vector3(...a))).getLength() / rightC.getLength();
const GAUGE = 0.5;
// boulders along the walls (kept off the tracks)
const nearTrack = (x, z, r) => [leftC, rightC].some(c => { for (let i = 0; i <= 60; i++) { const p = c.getPointAt(i / 60); if (Math.hypot(p.x - x, p.z - z) < r + 1.5) return true; } return false; });
for (let i = 0; i < 26; i++) {
  const r = 0.4 + rand() * 1.2;
  const side = i % 2 ? 1 : -1;
  const x = side * (5.5 + rand() * 2.2), z = 6 - i * 1.3;
  const geo = noisify(new THREE.IcosahedronGeometry(r, 1), 0.25);
  if (nearTrack(x, z, r)) continue;
  const b = new THREE.Mesh(geo, rockMat);
  b.position.set(x, r * 0.4, z);
  b.castShadow = true; b.receiveShadow = true;
  scene.add(b);
}
// rock divider between the two tunnels
{
  const g = noisify(new THREE.BoxGeometry(3.0, 14, 40, 6, 20, 30), 0.35);
  const div = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1, flatShading: true }));
  div.position.set(0, 7, -29.6); div.castShadow = true; div.receiveShadow = true; scene.add(div);
  const nose = new THREE.Mesh(noisify(new THREE.ConeGeometry(1.9, 14, 10, 8), 0.3), rockMat);
  nose.position.set(0, 6.5, -9.6); nose.scale.set(0.85, 1, 0.85); scene.add(nose);
}

function offsetCurve(curve, u0, u1, off, n = 40) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = lerp(u0, u1, i / n);
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const nrm = new THREE.Vector3(-t.z, 0, t.x).normalize();
    pts.push(p.clone().addScaledVector(nrm, off).setY(0.16));
  }
  return new THREE.CatmullRomCurve3(pts);
}
function buildTrack(curve, u0, u1, group) {
  for (const s of [-GAUGE, GAUGE]) {
    const c = offsetCurve(curve, u0, u1, s);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(c, 60, 0.055, 6, false), steel);
    rail.castShadow = true; group.add(rail);
  }
  const len = curve.getLength() * (u1 - u0);
  const n = Math.max(1, Math.floor(len / 0.55));
  for (let i = 0; i <= n; i++) {
    const u = lerp(u0, u1, i / n);
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.24), i % 3 ? woodMat : woodDark);
    sl.position.set(p.x, 0.05, p.z);
    sl.rotation.y = Math.atan2(t.x, t.z);
    sl.castShadow = true; sl.receiveShadow = true;
    group.add(sl);
  }
}
const track = new THREE.Group(); scene.add(track);
buildTrack(main, 0, 1, track);
buildTrack(leftC, 0, 1, track);

// right branch: before the pit / over the pit (falls) / after the pit
function uAtZ(curve, z) { let best = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const u = i / 400; const d = Math.abs(curve.getPointAt(u).z - z); if (d < bd) { bd = d; best = u; } } return best; }
const U0 = uAtZ(rightC, -5.6), U1 = uAtZ(rightC, -8.6);  // the pit sits well down the branch
buildTrack(rightC, 0, U0, track);
buildTrack(rightC, U1, 1, track);

// ---------- ground with a hole ----------
const holePts = [];
const HOLE_W = 1.55;
for (let i = 0; i <= 12; i++) { // left edge of hole along the curve
  const u = lerp(U0 - 0.01, U1 + 0.01, i / 12), p = rightC.getPointAt(u), t = rightC.getTangentAt(u);
  const nrm = new THREE.Vector3(-t.z, 0, t.x).normalize();
  holePts.push(p.clone().addScaledVector(nrm, -HOLE_W - Math.sin(i) * 0.12));
}
for (let i = 12; i >= 0; i--) {
  const u = lerp(U0 - 0.01, U1 + 0.01, i / 12), p = rightC.getPointAt(u), t = rightC.getTangentAt(u);
  const nrm = new THREE.Vector3(-t.z, 0, t.x).normalize();
  holePts.push(p.clone().addScaledVector(nrm, HOLE_W + Math.cos(i * 1.3) * 0.14));
}
const groundShape = new THREE.Shape([new THREE.Vector2(-30, 30), new THREE.Vector2(30, 30), new THREE.Vector2(30, -50), new THREE.Vector2(-30, -50)]);
groundShape.holes.push(new THREE.Path(holePts.map(p => new THREE.Vector2(p.x, -p.z))));
const groundGeo = new THREE.ShapeGeometry(groundShape, 4);
groundGeo.rotateX(-Math.PI / 2);
const ground = new THREE.Mesh(groundGeo, dirtMat);
ground.receiveShadow = true;
scene.add(ground);
// pit walls: jagged rock going down into darkness
const DEPTH = 9;
const wallPos = [];
const pitC = rightC.getPointAt((U0 + U1) / 2);
for (let i = 0; i < holePts.length; i++) {
  const a = holePts[i], b = holePts[(i + 1) % holePts.length];
  const steps = 6;
  for (let k = 0; k < steps; k++) {
    const y0 = -DEPTH * k / steps, y1 = -DEPTH * (k + 1) / steps;
    const j0 = (rand() - 0.5) * 0.35, j1 = (rand() - 0.5) * 0.35;
    const A0 = [a.x + j0, y0, a.z], B0 = [b.x + j0, y0, b.z], A1 = [pitC.x + (a.x - pitC.x) * Math.pow(0.86, k + 1) + j1, y1, pitC.z + (a.z - pitC.z) * Math.pow(0.86, k + 1)], B1 = [pitC.x + (b.x - pitC.x) * Math.pow(0.86, k + 1) + j1, y1, pitC.z + (b.z - pitC.z) * Math.pow(0.86, k + 1)];
    A0[0] = pitC.x + (a.x - pitC.x) * Math.pow(0.86, k) + j0; A0[2] = pitC.z + (a.z - pitC.z) * Math.pow(0.86, k); B0[0] = pitC.x + (b.x - pitC.x) * Math.pow(0.86, k) + j0; B0[2] = pitC.z + (b.z - pitC.z) * Math.pow(0.86, k);
    wallPos.push(...A0, ...B0, ...A1, ...B0, ...B1, ...A1);
  }
}
const wallGeo = new THREE.BufferGeometry();
wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
const wallCol = [];
for (let i = 0; i < wallPos.length; i += 3) {
  const d = Math.min(1, -wallPos[i + 1] / 1.8); // 0 at the rim → 1 at 1.8 deep
  const k = Math.pow(1 - d, 2.2);
  wallCol.push(0.06 * k, 0.04 * k, 0.03 * k);
}
wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(wallCol, 3));
scene.add(new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
const pitFloorShape = new THREE.Shape(holePts.map(p => new THREE.Vector2(p.x, -p.z)));
const pitFloor = new THREE.Mesh(new THREE.ShapeGeometry(pitFloorShape), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
pitFloor.geometry.rotateX(-Math.PI / 2); pitFloor.position.y = -DEPTH + 0.2; scene.add(pitFloor);
// broken edge rocks around the rim
for (let i = 0; i < holePts.length; i += 2) {
  const r = 0.16 + rand() * 0.22;
  const m = new THREE.Mesh(noisify(new THREE.DodecahedronGeometry(r, 0), 0.05), rockMat);
  m.position.set(holePts[i].x, r * 0.3, holePts[i].z);
  m.castShadow = true; scene.add(m);
}
// dangling broken rail ends at the near edge
for (const s of [-GAUGE, GAUGE]) {
  const p = rightC.getPointAt(U0), t = rightC.getTangentAt(U0);
  const nrm = new THREE.Vector3(-t.z, 0, t.x).normalize();
  const end = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), steel);
  end.position.copy(p).addScaledVector(nrm, s).addScaledVector(t, 0.28).setY(0.02);
  end.rotation.set(Math.PI / 2 + 0.55, Math.atan2(t.x, t.z), 0);
  end.visible = false; end.userData.broken = true;
  scene.add(end);
}

// lid: the ground + track that covers the pit until it collapses
const lid = new THREE.Group(); scene.add(lid);
const lidShape = new THREE.Shape(holePts.map(p => new THREE.Vector2(p.x, -p.z)));
const lidGeo = new THREE.ShapeGeometry(lidShape, 2); lidGeo.rotateX(-Math.PI / 2);
const lidGround = new THREE.Mesh(lidGeo, dirtMat); lidGround.receiveShadow = true;
lid.add(lidGround);
buildTrack(rightC, U0, U1, lid);
const pitCenter = rightC.getPointAt((U0 + U1) / 2);
lid.children.forEach(c => { c.position.sub(pitCenter); });
lid.position.copy(pitCenter);
const debris = [];
for (let i = 0; i < 14; i++) {
  const r = 0.12 + rand() * 0.25;
  const m = new THREE.Mesh(noisify(new THREE.DodecahedronGeometry(r, 0), 0.04), i % 2 ? dirtMat : rockMat);
  const u = lerp(U0, U1, rand()), p = rightC.getPointAt(u);
  m.userData.base = new THREE.Vector3(p.x + (rand() - 0.5) * 1.8, 0.05, p.z);
  m.userData.spin = new THREE.Vector3(rand() * 6, rand() * 6, rand() * 6);
  m.userData.delay = rand() * 0.25;
  m.visible = false; scene.add(m); debris.push(m);
}

// ---------- correct-answer effects: glowing rails + gold sparkles ----------
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb53a, transparent: true, opacity: 0.95, fog: false, toneMapped: false });
const glowHaloMat = new THREE.MeshBasicMaterial({ color: 0xff9a20, transparent: true, opacity: 0.25, fog: false, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
const glowRails = [];
for (const sOff of [-GAUGE, GAUGE]) {
  const c = offsetCurve(leftC, 0, 0.95, sOff, 80);
  const g = new THREE.TubeGeometry(c, 160, 0.075, 6, false);
  const m = new THREE.Mesh(g, glowMat); m.position.y = 0.02; m.visible = false;
  scene.add(m); glowRails.push(m);
  const h = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.17, 6, false), glowHaloMat); h.position.y = 0.02; h.visible = false;
  scene.add(h); glowRails.push(h);
}
const glowRailsR = [];
for (const sOff of [-GAUGE, GAUGE]) {
  const c = offsetCurve(rightC, 0, 0.95, sOff, 80);
  const m = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.075, 6, false), glowMat); m.position.y = 0.02; m.visible = false;
  scene.add(m); glowRailsR.push(m);
  const h = new THREE.Mesh(new THREE.TubeGeometry(c, 160, 0.17, 6, false), glowHaloMat); h.position.y = 0.02; h.visible = false;
  scene.add(h); glowRailsR.push(h);
}
const railLight = new THREE.PointLight(0xffc46a, 0, 7, 1.6); scene.add(railLight);
const sparkTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 10); r.addColorStop(0, 'rgba(255,255,235,1)'); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[30, 2.2], [2.2, 30]]) { const lg = g.createRadialGradient(32, 32, 0, 32, 32, 30); lg.addColorStop(0, 'rgba(255,240,190,1)'); lg.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = lg; g.fillRect(32 - w, 32 - h, w * 2, h * 2); }
  return new THREE.CanvasTexture(c); })();
const sparks = [];
for (let i = 0; i < 40; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xffc84a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false, toneMapped: false }));
  sp.userData.dir = new THREE.Vector3((rand() - 0.5) * 3, 0.6 + rand() * 1.2, (rand() - 0.5) * 3);
  sp.userData.delay = rand() * 0.5; sp.userData.size = 0.12 + rand() * 0.2; sp.userData.ph = rand() * 6.28;
  scene.add(sp); sparks.push(sp);
}

// ---------- supports & lanterns ----------
function frame(z, x = 0, rotY = 0) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.32), woodMat);
    post.position.set(s * 3.4, 2.3, 0); post.castShadow = true; g.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.36, 0.4), woodDark);
  beam.position.set(0, 4.6, 0); g.add(beam);
  g.position.set(x, 0, z); g.rotation.y = rotY;
  scene.add(g);
  return g;
}
[8.5].forEach(z => frame(z));
frame(-11.2, -3.4, 0).scale.set(0.62, 0.86, 1); frame(-11.2, 3.4, 0).scale.set(0.62, 0.86, 1);
const haloTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,190,90,0.55)'); r.addColorStop(0.4, 'rgba(255,150,50,0.18)'); r.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const cageMat = new THREE.MeshStandardMaterial({ color: 0x2a2624, metalness: 0.3, roughness: 0.7 });
function lanternBody(x, y, z) {
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xffa830, emissiveIntensity: 1.2 }));
  glass.position.set(x, y, z); scene.add(glass);
  for (const [dx, dz] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), cageMat); b.position.set(x + dx, y, z + dz); scene.add(b); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 4), cageMat); cap.position.set(x, y + 0.22, z); cap.rotation.y = Math.PI / 4; scene.add(cap);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); halo.position.set(x, y, z); halo.scale.set(1.3, 1.3, 1); scene.add(halo);
}
function lantern(x, y, z, power = 9) {
  lanternBody(x, y, z);
  const glass = { position: new THREE.Vector3() };
  const l = new THREE.PointLight(0xffb060, power, 9, 1.6);
  l.position.set(x, y - 0.1, z); scene.add(l);
}
lantern(-5.6, 3.0, 3.6, 8); lantern(5.6, 3.0, 3.6, 8);
// (the pair at z -5.4 was removed: it sat right under the wipe in the pit close-up)
// lights at the two tunnel mouths beyond the fork
lantern(-5.4, 3.0, -10.4, 9); lantern(5.4, 3.0, -10.4, 9); lantern(-1.9, 3.3, -9.2, 7); lantern(1.9, 3.3, -9.2, 7);
// faint glow deep in each tunnel mouth

// dim red light at the bottom of the pit to sell depth
const pitGlow = { intensity: 0 };   // (the red light at the bottom was invisible; kept as a no-op)

// ---------- cart with two directors ----------
function directorTexture(label, shade) {
  { const im = window.S2_DIR && window.S2_DIR[label.endsWith('1') ? 0 : 1];   // 操作ページで選んだ立ち絵（下をそろえて枠に収める）
    if (im) { const c = document.createElement('canvas'); c.width = 512; c.height = 800; const k = Math.min(512 / im.width, 800 / im.height), w = im.width * k, h = im.height * k; c.getContext('2d').drawImage(im, (512 - w) / 2, 800 - h, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; } }
  const c = document.createElement('canvas'); c.width = 256; c.height = 400;
  const g = c.getContext('2d');
  g.fillStyle = shade;
  g.beginPath(); g.arc(128, 120, 92, Math.PI, 0); g.lineTo(220, 380); g.quadraticCurveTo(220, 396, 204, 396); g.lineTo(52, 396); g.quadraticCurveTo(36, 396, 36, 380); g.lineTo(36, 120); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
  g.fillText(label, 128, 230); g.font = 'bold 24px sans-serif'; g.fillText('（ダミー）', 128, 268);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildOpenCart(cart, woodMat, ironMat) {
  const inner = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: 0.95, side: THREE.DoubleSide });
  const plank = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 1 });
  const H = 0.78, Y0 = 0.42, T = 0.07, LEAN = 0.14;
  const wall = (w, d, x, z, rx, rz) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), woodMat); m.position.y = H / 2; g.add(m);
    // inner face, darker
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w > d ? w - 0.02 : d - 0.02, H - 0.02), inner);
    if (w > d) { f.position.set(0, H / 2, -Math.sign(z) * (d / 2 + 0.002)); if (z > 0) f.rotation.y = Math.PI; }
    else { f.rotation.y = Math.PI / 2; f.position.set(-Math.sign(x) * (w / 2 + 0.002), H / 2, 0); if (x < 0) f.rotation.y = -Math.PI / 2; }
    g.add(f);
    // plank seams on the outside and inside
    for (let i = 1; i < 4; i++) {
      const y = H * i / 4;
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w + 0.01 : d + 0.01, 0.018, 0.004), plank);
      if (w > d) { s1.position.set(0, y, Math.sign(z) * (d / 2 + 0.003)); }
      else { s1.rotation.y = Math.PI / 2; s1.position.set(Math.sign(x) * (w / 2 + 0.003), y, 0); }
      g.add(s1);
      const s2 = s1.clone();
      if (w > d) s2.position.z = -Math.sign(z) * (d / 2 + 0.004); else s2.position.x = -Math.sign(x) * (w / 2 + 0.004);
      g.add(s2);
    }
    g.position.set(x, Y0, z); g.rotation.set(rx, 0, rz); return g;
  };
  cart.add(wall(1.86, T, 0, 0.6, -LEAN, 0));   // front (facing camera)
  cart.add(wall(1.86, T, 0, -0.6, LEAN, 0));   // back
  cart.add(wall(T, 1.26, 0.86, 0, 0, -LEAN));  // side
  cart.add(wall(T, 1.26, -0.86, 0, 0, LEAN));  // side
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 1.22), inner); floor.position.y = Y0 + 0.04; cart.add(floor);
  for (let i = -2; i <= 2; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 1.2), plank); s.position.set(i * 0.32, Y0 + 0.083, 0); cart.add(s); }
  // iron bands + top rim (four bars)
  const yTop = Y0 + H * Math.cos(LEAN), out = H * Math.sin(LEAN);
  [[1.86 + 2 * out, 0.07, 0.07, 0, 0.6 + out], [1.86 + 2 * out, 0.07, 0.07, 0, -0.6 - out], [0.07, 0.07, 1.26 + 2 * out, 0.86 + out, 0], [0.07, 0.07, 1.26 + 2 * out, -0.86 - out, 0]]
    .forEach(([w, h, d, x, z]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ironMat); b.position.set(x, yTop, z); cart.add(b); });
  [0.58, 0.88].forEach(y => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, 0.03), ironMat); b.position.set(0, y, 0.64 + (y - Y0) * Math.tan(LEAN)); b.rotation.x = -LEAN; cart.add(b);
                              const c = b.clone(); c.position.z *= -1; c.rotation.x = LEAN; cart.add(c); });
  // corner brackets
  [[0.88, 0.62], [-0.88, 0.62], [0.88, -0.62], [-0.88, -0.62]].forEach(([x, z]) => { const k = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, 0.1), ironMat); k.position.set(x * (1 + out / 1.5), Y0 + H / 2, z * (1 + out / 1.5)); cart.add(k); });
  // a little ore in the corners
  for (let i = 0; i < 9; i++) {
    const r = 0.06 + ((i * 37) % 7) * 0.012;
    const o = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshStandardMaterial({ color: i % 3 ? 0x6b5a4a : 0xc9a24a, roughness: i % 3 ? 1 : 0.4, metalness: i % 3 ? 0 : 0.6, flatShading: true }));
    const cx = i % 2 ? 0.62 : -0.62, cz = i % 4 < 2 ? 0.42 : -0.42;
    o.position.set(cx + ((i * 13) % 5 - 2) * 0.05, Y0 + 0.1 + r * 0.6, cz + ((i * 7) % 5 - 2) * 0.04); o.rotation.set(i, i * 2, i * 3); cart.add(o);
  }
  // chassis + wheels
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.1), ironMat); chassis.position.y = 0.36; cart.add(chassis);
  [-0.62, 0.62].forEach(x => [-0.42, 0.42].forEach(z => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 16), ironMat); w.rotation.z = Math.PI / 2; w.position.set(x, 0.24, z); cart.add(w); }));
}

function makeCart() {
  const cart = new THREE.Group();
  buildOpenCart(cart, woodMat, iron);
  const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.03), new THREE.MeshBasicMaterial({ map: directorTexture('監督1', '#4a5258'), transparent: true, alphaTest: 0.5, color: 0xffeedd }));
  const d2 = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.03), new THREE.MeshBasicMaterial({ map: directorTexture('監督2', '#5f686e'), transparent: true, alphaTest: 0.5, color: 0xffeedd }));
  d1.geometry.translate(0, 0.515, 0); d2.geometry.translate(0, 0.515, 0);
  d1.scale.setScalar(1.4); d2.scale.setScalar(1.4);
  d1.position.set(-0.36, 0.5, 0.06); d2.position.set(0.36, 0.5, 0.0);   // slightly apart in depth: no flicker where they overlap
  d1.userData.bill = d2.userData.bill = true;
  cart.add(d1, d2);
  const cl = new THREE.PointLight(0xffc080, 5, 7, 1.6); cl.position.set(0, 1.7, -0.9); cart.add(cl);   // a lamp on the cart: lights the walls as it runs
  scene.add(cart);
  return cart;
}
const cart = makeCart();
const cart2 = makeCart(); cart2.visible = false;

// dust sprites
const dustTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(96,74,56,0.8)'); r.addColorStop(0.5, 'rgba(80,62,46,0.35)'); r.addColorStop(1, 'rgba(90,70,54,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const dust = [];
for (let i = 0; i < 16; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0 }));
  s.userData.dir = new THREE.Vector3((rand() - 0.5) * 2.2, 1.2 + rand() * 1.8, (rand() - 0.5) * 1.6);
  s.userData.delay = rand() * 0.35;
  scene.add(s); dust.push(s);
}

// ---------- placement along the path ----------
function placeOn(obj, curve, u, lift = 0) {
  const p = curve.getPointAt(clamp01(u)), t = curve.getTangentAt(clamp01(u));
  obj.position.set(p.x, lift, p.z);
  obj.rotation.set(0, Math.atan2(t.x, t.z) + Math.PI, 0);
}
const mainLen = main.getLength();
const START_U = uAtZ(main, 5.2);
function pathPoint(s, branch = rightC, endU = U0 + 0.06 * UK) { // main from START_U, then the branch up to endU
  const mainPart = (1 - START_U) * mainLen, brPart = endU * branch.getLength();
  const d = s * (mainPart + brPart);
  if (d < mainPart) return { curve: main, u: START_U + d / mainLen };
  return { curve: branch, u: (d - mainPart) / branch.getLength() };
}

// ---------- the endless straight shaft (the cart is always running) ----------
// Everything in the shaft repeats every 18 units, so the cart can loop forever without a visible jump.
const SH_P = 18, SH_Z0 = 16, SH_LEN = SH_P * 8, SH_Z1 = SH_Z0 + SH_LEN, SH_MID = (SH_Z0 + SH_Z1) / 2;
{
  const g = new THREE.CylinderGeometry(3.9, 3.9, SH_LEN, 30, SH_LEN / 0.75, true);
  g.rotateX(Math.PI / 2);
  const pa = g.attributes.position, TAU = Math.PI * 2;
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), wz = pa.getZ(i) + SH_MID, th = Math.atan2(y, x);
    const n = 0.30 * Math.sin(th * 5 + TAU * wz / SH_P) + 0.20 * Math.sin(th * 9 - TAU * 3 * wz / SH_P) + 0.12 * Math.sin(th * 14 + TAU * 6 * wz / SH_P) + 0.08 * Math.sin(th * 23 - TAU * 9 * wz / SH_P);
    const s = 1 + n / 3.9; pa.setXY(i, x * s, y * s);
  }
  g.computeVertexNormals();
  const shaft = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1, flatShading: true, side: THREE.BackSide }));
  shaft.position.set(0, 2.0, SH_MID); scene.add(shaft);
}
const mouthShape = new THREE.Shape([new THREE.Vector2(-20, -6), new THREE.Vector2(20, -6), new THREE.Vector2(20, 20), new THREE.Vector2(-20, 20)]);
const mouthHole = new THREE.Path(); mouthHole.absarc(0, 2.0, 3.9, 0, Math.PI * 2, false); mouthShape.holes.push(mouthHole);
const mouth = new THREE.Mesh(noisify(new THREE.ShapeGeometry(mouthShape, 24), 0.25), new THREE.MeshStandardMaterial({ color: 0x3c2d20, roughness: 1, flatShading: true, side: THREE.DoubleSide }));
mouth.position.z = SH_Z0; scene.add(mouth);
frame(SH_Z0 - 0.4).scale.set(0.78, 0.85, 1);  // timber frame at the shaft mouth
const shGround = new THREE.Mesh(new THREE.PlaneGeometry(7.6, SH_LEN), dirtMat);
shGround.rotation.x = -Math.PI / 2; shGround.position.set(0, 0.002, SH_MID); shGround.receiveShadow = true; scene.add(shGround);
for (const sx of [-GAUGE, GAUGE]) {
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, SH_LEN, 6), steel);
  r.rotation.x = Math.PI / 2; r.position.set(sx, 0.16, SH_MID); scene.add(r);
}
{
  const n = SH_LEN / 0.6, m4 = new THREE.Matrix4();
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.09, 0.24), woodMat, n);
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const j = i % 30, r1 = Math.sin(j * 12.9898) * 0.5, r2 = Math.sin(j * 78.233) * 0.5, r3 = Math.sin(j * 37.719) * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r2 * 0.1); sc.set(1 + r3 * 0.14, 1, 1); pv.set(r3 * 0.05, 0.05, SH_Z0 + 0.3 + i * 0.6 + r1 * 0.16); m4.compose(pv, q, sc); sl.setMatrixAt(i, m4); }
  sl.receiveShadow = true; scene.add(sl);
  const nf = SH_LEN / 6;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 3.8, 0.3), woodMat, nf * 2);
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(5.9, 0.32, 0.36), woodDark, nf);
  for (let i = 0; i < nf; i++) {
    const z = SH_Z0 + 4 + i * 6;
    m4.makeTranslation(-2.8, 1.9, z); posts.setMatrixAt(i * 2, m4);
    m4.makeTranslation(2.8, 1.9, z); posts.setMatrixAt(i * 2 + 1, m4);
    m4.makeTranslation(0, 3.8, z); beams.setMatrixAt(i, m4);
  }
  scene.add(posts, beams);
}
const SH_LAMPS = [];
{
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xffa830, emissiveIntensity: 1.4 });
  const nl = SH_LEN / 9;
  const g = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), glassMat, nl), m4 = new THREE.Matrix4();
  for (let i = 0; i < nl; i++) { const p = new THREE.Vector3(i % 2 ? 2.55 : -2.55, 2.9, SH_Z0 + 7 + i * 9); SH_LAMPS.push(p); m4.makeTranslation(p.x, p.y, p.z); g.setMatrixAt(i, m4); }
  scene.add(g);
}
const lampPool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb060, 0, 10, 1.6); scene.add(l); return l; });
const sparkOrangeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.3, 'rgba(255,170,60,0.9)'); r.addColorStop(1, 'rgba(255,110,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const wheelSparks = [];
for (let i = 0; i < 36; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkOrangeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
  sp.userData = { off: rand(), side: i % 2 ? 0.62 : -0.62, vx: (rand() - 0.5) * 2.4, vy: 1.2 + rand() * 2.2, vz: 1 + rand() * 3, size: 0.08 + rand() * 0.12 };
  scene.add(sp); wheelSparks.push(sp);
}
const speedCv = document.createElement('canvas'); speedCv.width = 1920; speedCv.height = 1080;
Object.assign(speedCv.style, { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', pointerEvents: 'none' });
document.getElementById('gl').appendChild(speedCv);
const speedCtx = speedCv.getContext('2d');
const SPEED_LINES = Array.from({ length: 90 }, () => ({ a: rand() * Math.PI * 2, ph: rand(), w: 1 + rand() * 2.5, sp: 0.8 + rand() * 0.6 }));
function drawSpeedLines(time, amt) {
  speedCtx.clearRect(0, 0, 1920, 1080);
  amt = clamp01((amt - 0.45) / 0.55);
  if (amt <= 0.02) return;
  const cx = 960, cy = 470;
  for (const L of SPEED_LINES) {
    const q = (time * 1.9 * L.sp + L.ph) % 1;
    const r0 = 460 + q * 900, len = 90 + q * 320;
    speedCtx.strokeStyle = `rgba(255,236,200,${(0.05 + q * 0.28) * amt})`;
    speedCtx.lineWidth = L.w * (0.6 + q);
    speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(L.a) * r0, cy + Math.sin(L.a) * r0 * 0.62);
    speedCtx.lineTo(cx + Math.cos(L.a) * (r0 + len), cy + Math.sin(L.a) * (r0 + len) * 0.62);
    speedCtx.stroke();
  }
}

// ---------- motion helpers ----------
const DASH_V = 26, CRUISE_V = 7;                 // units per real second
const LOOP_A = 56;                               // the cruising cart loops between z 56 and 74
const wrapZ = (z) => LOOP_A + (((z - LOOP_A) % SH_P) + SH_P) % SH_P;
let REAL = 0;                                    // real (screen) time of the current frame
function invRemap(s) { const m = TIME_MAP; if (!m) return s; for (let i = 1; i < m.length; i++) if (s <= m[i][1]) { const [a0, b0] = m[i - 1], [a1, b1] = m[i]; return b1 === b0 ? a0 : a0 + (a1 - a0) * (s - b0) / (b1 - b0); } return m[m.length - 1][0]; }
const slopeAt = (s) => (invRemap(s + 0.01) - invRemap(s - 0.01)) / 0.02;   // real seconds per sequence second
const herm = (t, t0, d0, v0, t1, d1, v1) => { const h = t1 - t0, k = clamp01((t - t0) / h), k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * d0 + (k3 - 2 * k2 + k) * h * v0 + (-2 * k3 + 3 * k2) * d1 + (k3 - k2) * h * v1; };
// route = the straight (z, from far back to the junction at z 1.5) followed by a branch; d = distance past the junction
function placeRoute(obj, d, branch) {
  if (d <= 0) { obj.position.set(0, 0, 1.5 - d); obj.rotation.set(0, 0, 0); return; }
  const u = clamp01(d / branch.getLength()), p = branch.getPointAt(u), t = branch.getTangentAt(u);
  obj.position.set(p.x, 0, p.z); obj.rotation.set(0, Math.atan2(t.x, t.z) + Math.PI, 0);
}
function rattle(obj, time, amt) {
  obj.position.y += (Math.abs(Math.sin(time * 23)) * 0.06 + Math.abs(Math.sin(time * 37 + 1)) * 0.03) * amt;
  obj.rotateZ((Math.sin(time * 17) * 0.03 + Math.sin(time * 29) * 0.015) * amt);
  obj.rotateX(Math.sin(time * 13) * 0.02 * amt);
}
const _tmp = new THREE.Object3D();
function chaseView(o, back = 4.4, up = 2.15, ahead = 9) {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion); fwd.y = 0; fwd.normalize();
  const base = new THREE.Vector3(o.position.x, 0, o.position.z);
  return { pos: base.clone().addScaledVector(fwd, -back).setY(up), look: base.clone().addScaledVector(fwd, ahead).setY(0.72) };
}
// the gentle side-to-side sway while cruising; fades out over 0.6 s after the go (SEQ_T = sequence time, null in the dash)
let SEQ_T = null, SWAY_W = null;
function setCam(pos, look, shake, time, fov) {
  const w = SWAY_W != null ? SWAY_W : SEQ_T != null ? 1 - clamp01((SEQ_T - T_GO) / 0.6) : 0;
  if (w > 0) { pos = pos.clone(); look = look.clone(); pos.x += Math.sin(REAL * 1.05) * 0.4 * w; look.x += Math.sin(REAL * 1.05 + 0.5) * 0.15 * w; }
  camera.position.set(pos.x + Math.sin(time * 71) * shake, pos.y + Math.cos(time * 93) * shake, pos.z);
  camera.lookAt(look);
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
function shaftLights() {
  const cz = camera.position.z;
  const near = SH_LAMPS.filter(p => p.z < cz + 4).sort((a, b) => Math.abs(a.z - cz + 6) - Math.abs(b.z - cz + 6)).slice(0, 4);
  lampPool.forEach((l, i) => { const p = near[i]; if (p && cz > SH_Z0 - 6) { l.position.set(p.x, p.y - 0.1, p.z); l.intensity = 9; } else l.intensity = 0; });
}
function hideSparks() { wheelSparks.forEach(s => s.material.opacity = 0); }
function resetForkScene() {
  lid.visible = true; lid.position.copy(pitCenter); lid.rotation.set(0, 0, 0);
  debris.forEach(m => m.visible = false); dust.forEach(x => x.material.opacity = 0); pitGlow.intensity = 0;
  scene.children.forEach(o => { if (o.userData.broken) o.visible = false; });
  glowRails.forEach(m => m.visible = false); glowRailsR.forEach(m => m.visible = false); railLight.intensity = 0;
  sparks.forEach(sp => sp.material.opacity = 0);
}
// cruising while the question is up (sequence time < T_GO), then a run from the shaft to a target on the branch
const T_GO = 1.0;
const cruisePhase = () => window.CRUISE_PHASE != null ? window.CRUISE_PHASE : 70;
function cruise(obj) { const z = wrapZ(cruisePhase() - CRUISE_V * REAL); window.__cruiseZ = z; obj.position.set(0, 0, z); obj.rotation.set(0, 0, 0); rattle(obj, REAL, 0.45); }
function goStart() { const z = window.__cruiseZ != null ? window.__cruiseZ : wrapZ(cruisePhase() - CRUISE_V * invRemap(T_GO)); return { d: 1.5 - z, v: CRUISE_V * slopeAt(T_GO) }; }
function approachD(t, t1, d1, v1real) { const g = goStart(); return herm(t, T_GO, g.d, g.v, t1, d1, v1real * slopeAt(t1)); }
function realSpeed(fn, t) { const e = 0.005; return Math.abs(fn(t + e) - fn(t - e)) / (2 * e) / slopeAt(t); }
function frameFx(speed, shakeBase = 0) {
  window.CART_SPEED = speed;
  const sp01 = clamp01(speed / DASH_V);
  drawSpeedLines(REAL, sp01);
  shaftLights();
  return { shake: shakeBase + 0.05 * sp01, fov: 46 + 14 * sp01 };
}

// ---------- per-frame entry ----------
function remapTime(t) { // stretch pauses: TIME_MAP = [[screenTime, sequenceTime], ...]
  const m = TIME_MAP; if (!m) return t;
  for (let i = 1; i < m.length; i++) if (t <= m[i][0]) { const [a0, b0] = m[i - 1], [a1, b1] = m[i]; return b0 + (b1 - b0) * (t - a0) / (a1 - a0); }
  return m[m.length - 1][1];
}
function render3D(real) {
  // WALL: a clock that keeps running even while the sequence is held (live playback). Video export leaves it unset.
  REAL = window.WALL != null ? window.WALL : real;
  if (window.HOLD_SEQ != null) real = window.HOLD_SEQ;   // 合図待ちで止める秒（scene2.js と同じく画面の秒）
  if (window.WALL == null) window.__cruiseZ = null;       // 時間を飛ばしても、同じ時刻なら同じ画になるように
  const t = remapTime(real);
  const DS = DASH_START;
  const bo = cutFade;
  if (DS != null && bo) { const g = real < DS ? clamp01(1 - (DS - real) / 0.2) : clamp01(1 - (real - DS) / 0.3); bo.style.opacity = g; }
  if (window.FORCE_DASH != null) return renderDash(window.FORCE_DASH);   // the display page carries a running dash over to the next question's page
  if (DS != null && real >= DS) return renderDash(window.DASH_D != null ? window.DASH_D : real - DS);
  renderer.shadowMap.autoUpdate = true; SEQ_T = t; SWAY_W = null;
  cart2.visible = false; hideSparks();
  if (!(MODE_Q5OK || MODE_Q5NG)) hideQ5();
  if (MODE_Q5OK || MODE_Q5NG) renderQ5(t, MODE_Q5OK); else if (MODE_OK) renderOK(t); else if (MODE_Q4NG) renderQ4NG(t); else if (MODE_Q4) renderQ4(t); else renderFail(t);
  renderer.render(scene, camera);
  return true;
}

// light the rails from u0 (the judgement point) forward; the tube geometry covers u 0..0.95
function revealFrom(m, u0, k) { const n = m.geometry.index.count, a = Math.floor(n * clamp01(u0 / 0.95) / 3) * 3, b = Math.floor((a + (n - a) * k) / 3) * 3; m.geometry.setDrawRange(a, Math.max(0, b - a)); }
// edge of the pit on the right branch, as a distance past the junction
const EDGE_U = U0 + 0.06 * UK;
const D_EDGE = EDGE_U * rightC.getLength();
const camPitPos = new THREE.Vector3(pitCenter.x - 0.4 * SIDE, 6.2, pitCenter.z + 4.2), camPitLook = new THREE.Vector3(pitCenter.x, -0.6, pitCenter.z - 0.3);
function edgeChase() { placeRoute(_tmp, D_EDGE, rightC); _tmp.updateMatrixWorld(); return chaseView(_tmp, 5.0, 2.9); }

function renderFail(t) {
  cart.visible = t < 3.3;
  let speed = CRUISE_V;
  const dOf = (x) => approachD(x, 2.35, D_EDGE, 6);
  if (t < T_GO) cruise(cart);
  else if (t < 2.35) { placeRoute(cart, dOf(t), rightC); speed = realSpeed(dOf, t); rattle(cart, REAL, clamp01(speed / 14)); }
  else {
    const k = clamp01((t - 2.35) / 0.85);
    placeOn(cart, rightC, U0 + (0.06 + k * 0.05) * UK);
    cart.position.y = -k * k * 7.5; cart.rotateX(-k * 1.1); cart.rotateZ(k * 0.25 * SIDE); speed = 0;
  }
  // camera: chase → look down into the pit
  let pos, look;
  if (t < 2.3) ({ pos, look } = chaseView(cart, lerp(4.4, 5.0, clamp01(t - 1.3)), lerp(2.15, 2.9, clamp01(t - 1.3))));
  else { const k = ease((t - 2.3) / 0.7), c = edgeChase(); pos = c.pos.lerp(camPitPos, k); look = c.look.lerp(camPitLook, k); }
  const fx = frameFx(speed, (t > 3.1 && t < 3.45) ? (1 - (t - 3.1) / 0.35) * 0.07 : 0);
  setCam(pos, look, fx.shake, REAL, fx.fov);
  // ground collapses 2.05–2.7
  const lk = clamp01((t - 2.05) / 0.65);
  lid.visible = lk < 1;
  lid.position.set(pitCenter.x, -lk * lk * 6, pitCenter.z); lid.rotation.set(lk * 0.5, 0, -lk * 0.35);
  debris.forEach(m => { const k = clamp01((t - 2.05 - m.userData.delay) / 0.9); m.visible = k > 0 && k < 1; m.position.copy(m.userData.base).setY(0.05 - k * k * 7); m.rotation.set(m.userData.spin.x * k, m.userData.spin.y * k, m.userData.spin.z * k); });
  scene.children.forEach(o => { if (o.userData.broken) o.visible = t > 2.2; });
  pitGlow.intensity = t > 2.2 ? 3 : 0;
  dust.forEach(s => { const k = clamp01((t - 3.0 - s.userData.delay) / 1.1); s.material.opacity = k > 0 ? (1 - k) * 0.38 : 0; const sc = 0.5 + k * 1.5; s.scale.set(sc, sc, sc); s.position.set(pitCenter.x + s.userData.dir.x * k, -0.4 + s.userData.dir.y * k, pitCenter.z + s.userData.dir.z * k); });
  glowRails.forEach(m => m.visible = false); glowRailsR.forEach(m => m.visible = false); railLight.intensity = 0;
  sparks.forEach(sp => sp.material.opacity = 0);
}

function renderOK(t) {
  resetForkScene();
  const L = leftC.getLength(), DB = 0.6 * L;
  // same run as the miss up to the judgement point (no early give-away), then on into the tunnel
  const dOf = (x) => x < 2.35 ? approachD(x, 2.35, D_EDGE, 6) : herm(x, 2.35, D_EDGE, 6 * slopeAt(2.35), 5.0, DB, 15 * slopeAt(5.0));
  let speed = CRUISE_V;
  if (t < T_GO) cruise(cart);
  else { placeRoute(cart, dOf(t), leftC); speed = realSpeed(dOf, t); rattle(cart, REAL, clamp01(speed / 14)); }
  cart.visible = true;
  const { pos, look } = chaseView(cart, lerp(4.4, 5.0, clamp01(t - 1.3)), lerp(2.15, 2.9, clamp01(t - 1.3)), t < 2.3 ? 9 : 10);
  const fx = frameFx(speed);
  setCam(pos, look, fx.shake, REAL, fx.fov);
  // golden rails ahead 1.9–2.7, fade 4.4–5.0
  const reveal = clamp01((t - 2.05) / 0.8), fade = 1 - clamp01((t - 4.4) / 0.6);
  glowRails.forEach(m => { m.visible = reveal > 0 && fade > 0; revealFrom(m, EDGE_U - 0.03, reveal); });
  glowMat.opacity = 0.95 * fade; glowHaloMat.opacity = 0.25 * fade;
  const rp = leftC.getPointAt(clamp01(EDGE_U + (0.95 - EDGE_U) * reveal)); railLight.position.set(rp.x, 0.8, rp.z); railLight.intensity = reveal > 0 ? 9 * fade : 0;
  const cp = cart.position.clone();
  sparks.forEach(sp => { const q = clamp01((t - 2.6 - sp.userData.delay) / 1.0); sp.material.opacity = q > 0 && q < 1 ? Math.sin(q * Math.PI) * (0.5 + 0.5 * Math.sin(REAL * 40 + sp.userData.ph)) : 0; const sz = sp.userData.size * (0.6 + q); sp.scale.set(sz, sz, sz); sp.position.copy(cp).add(new THREE.Vector3(sp.userData.dir.x * q, 1.0 + sp.userData.dir.y * q, sp.userData.dir.z * q)); });
}

function renderQ4(t) {
  const L = rightC.getLength();
  cart.visible = true;
  let tip = 0, drop = 0, speed = CRUISE_V, onRoute = false, dR = 0, u = 0;
  const dOf = (x) => approachD(x, 2.35, D_EDGE, 6);
  const rollU = (x) => { const k0 = clamp01((x - 4.9) / 2.8), k = k0 * k0 * (1.5 - 0.5 * k0); return lerp(EDGE_U + 0.03 * UK, 0.6, k); };
  if (t < T_GO) { cruise(cart); }
  else if (t < 2.35) { onRoute = true; dR = dOf(t); speed = realSpeed(dOf, t); }
  else if (t < 2.95) { const k = clamp01((t - 2.35) / 0.6); u = EDGE_U + k * 0.03 * UK; tip = k * 0.75; drop = k * k * 1.3; speed = 0; }
  else if (t < 3.9) { u = EDGE_U + 0.03 * UK; tip = 0.75 + Math.sin(REAL * 7) * 0.025 + Math.sin(REAL * 23) * 0.008; drop = 1.3 + Math.sin(REAL * 5.3) * 0.02; speed = 0; }
  else if (t < 4.6) { const k = ease((t - 3.9) / 0.7); u = EDGE_U + 0.03 * UK; tip = 0.75 * (1 - k); drop = 1.3 * (1 - k); speed = 0; }
  else { u = rollU(t); speed = Math.abs(rollU(t + 0.005) - rollU(t - 0.005)) / 0.01 * L / slopeAt(t); }
  if (t >= T_GO) {
    if (onRoute) placeRoute(cart, dR, rightC); else placeOn(cart, rightC, u);
    cart.position.y = -drop; cart.rotateX(-tip); cart.rotateZ(tip * 0.2 * SIDE);
    if (tip === 0 && drop === 0) rattle(cart, REAL, clamp01(speed / 14));
  }
  // the ground over the pit: collapses, then flies back
  let lk;
  if (t < 2.05) lk = 0; else if (t < 2.7) lk = (t - 2.05) / 0.65; else if (t < 3.9) lk = 1; else if (t < 4.6) lk = 1 - ease((t - 3.9) / 0.7); else lk = 0;
  lk = Math.min(lk, 0.42);
  lid.visible = true; lid.position.set(pitCenter.x, -lk * lk * 14, pitCenter.z); lid.rotation.set(lk * 0.9, 0, -lk * 0.6);
  debris.forEach(m => { let k; if (t < 3.9) k = clamp01((t - 2.05 - m.userData.delay) / 0.9) * 0.5; else k = 0.5 * (1 - ease(clamp01((t - 3.9) / 0.6))); m.visible = k > 0.001; m.position.copy(m.userData.base).setY(0.05 - k * k * 10); m.rotation.set(m.userData.spin.x * k, m.userData.spin.y * k, m.userData.spin.z * k); });
  const open = t > 2.2 && t < 4.5;
  scene.children.forEach(o => { if (o.userData.broken) o.visible = open; });
  pitGlow.intensity = open ? 3 : 0;
  dust.forEach(d => d.material.opacity = 0);
  const reveal = clamp01((t - 4.4) / 0.8), fade = 1 - clamp01((t - 7.3) / 0.6);
  glowRailsR.forEach(m => { m.visible = reveal > 0 && fade > 0; revealFrom(m, EDGE_U - 0.03, reveal); });
  glowRails.forEach(m => m.visible = false);
  glowMat.opacity = 0.95 * fade; glowHaloMat.opacity = 0.25 * fade;
  const rp = rightC.getPointAt(clamp01(EDGE_U + (0.95 - EDGE_U) * reveal)); railLight.position.set(rp.x, 0.8, rp.z); railLight.intensity = reveal > 0 ? 9 * fade : 0;
  const cp = cart.position.clone();
  sparks.forEach(sp => { const q = clamp01((t - 4.3 - sp.userData.delay) / 1.1); sp.material.opacity = q > 0 && q < 1 ? Math.sin(q * Math.PI) * (0.5 + 0.5 * Math.sin(REAL * 40 + sp.userData.ph)) : 0; const sz = sp.userData.size * (0.6 + q); sp.scale.set(sz, sz, sz); sp.position.copy(cp).add(new THREE.Vector3(sp.userData.dir.x * q, 1.0 + sp.userData.dir.y * q, sp.userData.dir.z * q)); });
  // camera: chase → pit → chase
  let pos, look;
  if (t < 2.3) ({ pos, look } = chaseView(cart, lerp(4.4, 5.0, clamp01(t - 1.3)), lerp(2.15, 2.9, clamp01(t - 1.3))));
  else if (t < 4.7) { const k = ease((t - 2.3) / 0.7), c = edgeChase(); pos = c.pos.lerp(camPitPos, k); look = c.look.lerp(camPitLook, k); }
  else { const k = ease((t - 4.7) / 0.9); const saveY = cart.position.y; cart.position.y = 0; const c = chaseView(cart, 5.0, 2.9, 10); cart.position.y = saveY; pos = camPitPos.clone().lerp(c.pos, k); look = camPitLook.clone().lerp(c.look, k); }
  const fx = frameFx(speed, (t > 4.5 && t < 4.75) ? (1 - (t - 4.5) / 0.25) * 0.05 : 0);
  setCam(pos, look, fx.shake, REAL, fx.fov);
}

function renderQ4NG(t) {
  if (t < 3.0) { renderQ4(Math.min(t, 2.99)); if (t < 2.99) return; }
  // …やっぱりダメだー！ the cart slips off and falls
  const k = clamp01((t - 3.05) / 0.85);
  placeOn(cart, rightC, EDGE_U + (0.03 + k * 0.04) * UK);
  cart.visible = t < 3.95;
  cart.position.y = -1.3 - k * k * 7; cart.rotateX(-(0.75 + k * 0.6)); cart.rotateZ((0.15 + k * 0.2) * SIDE);
  lid.visible = true; lid.position.set(pitCenter.x, -0.42 * 0.42 * 14, pitCenter.z); lid.rotation.set(0.42 * 0.9, 0, -0.42 * 0.6);
  scene.children.forEach(o => { if (o.userData.broken) o.visible = true; });
  dust.forEach(s => { const q = clamp01((t - 3.7 - s.userData.delay) / 1.1); s.material.opacity = q > 0 ? (1 - q) * 0.38 : 0; const sc = 0.5 + q * 1.5; s.scale.set(sc, sc, sc); s.position.set(pitCenter.x + s.userData.dir.x * q, -0.4 + s.userData.dir.y * q, pitCenter.z + s.userData.dir.z * q); });
  glowRails.forEach(m => m.visible = false); glowRailsR.forEach(m => m.visible = false); railLight.intensity = 0; sparks.forEach(sp => sp.material.opacity = 0);
  const fx = frameFx(0, (t > 3.75 && t < 4.1) ? (1 - (t - 3.75) / 0.35) * 0.07 : 0);
  setCam(camPitPos.clone(), camPitLook.clone(), fx.shake, REAL, fx.fov);
}

// ---------- Q5: a gate stands in front of each tunnel ----------
const GATE_Z = -9.45, STOP_Z = -7.7;
function buildGate(branch) {
  const g = new THREE.Group();
  const u = uAtZ(branch, GATE_Z), p = branch.getPointAt(u), tg = branch.getTangentAt(u);
  g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(tg.x, tg.z) + Math.PI;
  const stone = new THREE.MeshStandardMaterial({ color: 0x4d4036, roughness: 0.95, flatShading: true });
  for (const sx of [-1, 1]) { const post = new THREE.Mesh(noisify(new THREE.BoxGeometry(0.42, 3.5, 0.5, 2, 4, 2), 0.04), stone); post.position.set(sx * 1.72, 1.75, 0); post.castShadow = true; g.add(post); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.42, 0.56), woodDark); lintel.position.set(0, 3.42, 0); g.add(lintel);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.34, 0.06), new THREE.MeshStandardMaterial({ color: 0xb8862c, metalness: 0.5, roughness: 0.4 })); plate.position.set(0, 3.42, 0.3); g.add(plate);
  const leaves = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 1.5, 0, 0); g.add(pivot);
    const leaf = new THREE.Group(); leaf.position.x = -sx * 0.74; pivot.add(leaf);
    for (let i = 0; i < 5; i++) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 0.14), i % 2 ? woodMat : woodDark); pl.position.set(-0.6 + i * 0.3, 1.52, 0); pl.castShadow = true; leaf.add(pl); }
    for (const y of [0.45, 1.5, 2.55]) { const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.17), iron); band.position.set(0, y, 0); leaf.add(band);
      for (const x of [-0.6, -0.2, 0.2, 0.6]) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), iron); st.position.set(x, y, 0.1); leaf.add(st); } }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), iron); ring.position.set(sx * -0.55, 1.35, 0.12); leaf.add(ring);
    pivot.userData.sx = sx; leaves.push(pivot);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 0.16), iron); bar.position.set(0, 1.55, 0.16); g.add(bar);
  g.visible = false; scene.add(g);
  return { g, leaves, bar, u };
}
const gateL = buildGate(leftC), gateR = buildGate(rightC);
// a warm light on the face of the gate the cart heads for (only used in the 5th question)
const gateLight = new THREE.PointLight(0xffc080, 0, 9, 1.4); scene.add(gateLight);
[gateL, gateR].forEach(G => { for (const sx of [-1, 1]) {   // small lanterns hung on the gate posts (hidden with the gate)
  const gl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xffa830, emissiveIntensity: 1.3 })); gl.position.set(sx * 1.72, 2.95, 0.45); G.g.add(gl);
  const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); h.position.copy(gl.position); h.scale.set(1.1, 1.1, 1); G.g.add(h); } });
// outside light behind the left (correct) gate
const outLight = new THREE.PointLight(0xfff0d0, 0, 22, 1.2); { const p = leftC.getPointAt(uAtZ(leftC, -11.5)); outLight.position.set(p.x, 2.2, p.z); } scene.add(outLight);
const outGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
const outGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.0), outGlowMat); { const p = leftC.getPointAt(uAtZ(leftC, -16)); outGlow.position.set(p.x, 1.9, p.z); } scene.add(outGlow);
const outHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xfff0c8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
outHalo.position.copy(outGlow.position).add(new THREE.Vector3(0, 0, 1.5)); outHalo.scale.set(9, 9, 1); scene.add(outHalo);
// splinters when the cart hits the closed gate
const splinters = [];
for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05 + rand() * 0.06, 0.04, 0.22 + rand() * 0.3), i % 2 ? woodMat : woodDark);
  m.userData = { v: new THREE.Vector3((rand() - 0.5) * 3, 1.2 + rand() * 2.4, 0.6 + rand() * 2.2), s: new THREE.Vector3(rand() * 9, rand() * 9, rand() * 9), d: rand() * 0.12 }; m.visible = false; scene.add(m); splinters.push(m); }
function hideQ5() { gateL.g.visible = gateR.g.visible = false; gateLight.intensity = 0; outLight.intensity = 0; outGlowMat.opacity = 0; outHalo.material.opacity = 0; splinters.forEach(m => m.visible = false); }
function brakeSparks(o, k, time) { // short shower at the wheels while braking hard
  wheelSparks.forEach((s, i) => {
    if (k <= 0 || i / wheelSparks.length > k) { s.material.opacity = 0; return; }
    const life = 0.3, a = (time + s.userData.off * life) % life;
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion).setY(0).normalize(), side = new THREE.Vector3(1, 0, 0).applyQuaternion(o.quaternion);
    s.position.copy(o.position).addScaledVector(side, s.userData.side).addScaledVector(back, 0.45 + s.userData.vz * a).add(new THREE.Vector3(s.userData.vx * a * 0.4, 0.2 + s.userData.vy * a - 6 * a * a, 0));
    s.material.opacity = 1 - a / life; const sz = s.userData.size * 1.3; s.scale.set(sz, sz, sz);
  });
}
function renderQ5(t, ok) {
  const br = ok ? leftC : rightC, gate = ok ? gateL : gateR, L = br.getLength();
  gateL.g.visible = gateR.g.visible = true;
  [gateL, gateR].forEach(G => { G.leaves.forEach(p => p.rotation.y = 0); G.bar.position.set(0, 1.55, 0.16); G.g.position.y = 0; });
  outLight.intensity = 0; outGlowMat.opacity = 0; outHalo.material.opacity = 0; splinters.forEach(m => m.visible = false);
  glowRails.forEach(m => m.visible = false); glowRailsR.forEach(m => m.visible = false); railLight.intensity = 0; sparks.forEach(sp => sp.material.opacity = 0);
  lid.visible = true; lid.position.copy(pitCenter); lid.rotation.set(0, 0, 0); debris.forEach(m => m.visible = false); dust.forEach(x => x.material.opacity = 0);
  scene.children.forEach(o => { if (o.userData.broken) o.visible = false; });
  const D_STOP = uAtZ(br, STOP_Z) * L, D_HIT = uAtZ(br, GATE_Z + 0.85) * L;
  const dOf = (x) => approachD(x, 2.6, D_STOP, 0);
  let speed = CRUISE_V, shake = 0;
  cart.visible = true;
  if (t < T_GO) cruise(cart);
  else if (t < 2.6) { placeRoute(cart, dOf(t), br); speed = realSpeed(dOf, t); rattle(cart, REAL, clamp01(speed / 14)); }
  else placeRoute(cart, D_STOP, br);
  const braking = t > 2.05 && t < 2.62;
  // camera: chase → a higher view that shows the gate
  const gp = gate.g.position, gateLook = new THREE.Vector3(gp.x, 1.7, gp.z);
  { const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gate.g.quaternion); gateLight.position.set(gp.x - fwd.x * 2.2, 3.0, gp.z - fwd.z * 2.2); gateLight.intensity = ok && t > 4.2 ? 0 : 7 * clamp01((t - 1.6) / 0.8); }
  const stopCart = new THREE.Object3D(); placeRoute(stopCart, D_STOP, br); stopCart.updateMatrixWorld();
  const gv = chaseView(stopCart, 6.4, 3.4); const gvPos = gv.pos;
  let pos, look;
  if (t < 2.0) ({ pos, look } = chaseView(cart, lerp(4.4, 5.0, clamp01(t - 1.3)), lerp(2.15, 2.9, clamp01(t - 1.3))));
  else { const c = chaseView(cart, 5.0, 2.9), k = ease((t - 2.0) / 0.8); pos = c.pos.lerp(gvPos, k); look = c.look.lerp(gateLook, k); if (t >= 2.6) { pos.addScaledVector(new THREE.Vector3().subVectors(gateLook, pos).normalize(), Math.min(1.2, (REAL % 1000) * 0)); } }
  if (t >= 2.6 && t < 2.95) { const br2 = 0.03 * Math.sin(REAL * 1.3); pos.y += br2; }   // breathing while held
  if (ok) {
    // unlock (bar lifts), doors swing open, light floods in, rails glow, then through into the light
    const kb = ease((t - 3.0) / 0.3); gate.bar.position.y = 1.55 + kb * 1.7;
    const ko = ease((t - 3.3) / 0.9); gate.leaves.forEach(p => p.rotation.y = p.userData.sx < 0 ? ko * 1.5 : -ko * 1.5);
    const kl = clamp01((t - 3.3) / 0.7); outLight.intensity = 38 * kl; outGlowMat.opacity = kl; outHalo.material.opacity = 0.85 * kl;
    const reveal = clamp01((t - 3.6) / 0.8);
    glowRails.forEach(m => { m.visible = reveal > 0; revealFrom(m, gate.u - 0.02, reveal); }); glowMat.opacity = 0.95; glowHaloMat.opacity = 0.25;
    if (t > 4.2) { const dRun = (x) => herm(x, 4.2, D_STOP, 0, 6.0, uAtZ(br, -21) * L, 16 * slopeAt(6.0)); placeRoute(cart, dRun(t), br); speed = realSpeed(dRun, t); rattle(cart, REAL, clamp01(speed / 14)); }
    const cp = cart.position.clone();
    sparks.forEach(sp => { const q = clamp01((t - 4.3 - sp.userData.delay) / 1.1); sp.material.opacity = q > 0 && q < 1 ? Math.sin(q * Math.PI) * (0.5 + 0.5 * Math.sin(REAL * 40 + sp.userData.ph)) : 0; const sz = sp.userData.size * (0.6 + q); sp.scale.set(sz, sz, sz); sp.position.copy(cp).add(new THREE.Vector3(sp.userData.dir.x * q, 1.0 + sp.userData.dir.y * q, sp.userData.dir.z * q)); });
    if (t > 4.2) { const k = ease((t - 4.2) / 0.8), c = chaseView(cart, 5.0, 2.6, 10); pos = pos.lerp(c.pos, k); look = look.lerp(c.look, k); }
    if (t > 3.3 && t < 3.6) shake = (1 - (t - 3.3) / 0.3) * 0.03;
  } else {
    // the gate only rattles … the cart lurches forward, slams into it, bounces back, and the ground gives way
    if (t > 3.0 && t < 3.5) { const w = Math.sin((t - 3.0) * 60) * 0.025 * (1 - (t - 3.0) / 0.5); gate.leaves.forEach(p => p.rotation.y = w * p.userData.sx); gate.bar.position.y = 1.55 + Math.abs(w) * 2; }
    let dC = D_STOP, tip = 0, drop = 0;
    if (t >= 3.5 && t < 3.8) { const k = (t - 3.5) / 0.3; dC = lerp(D_STOP, D_HIT, k * k); speed = 12; }
    else if (t >= 3.8 && t < 4.05) { const k = ease((t - 3.8) / 0.25); dC = lerp(D_HIT, D_STOP + 0.25, k); tip = -0.25 * Math.sin(k * Math.PI); }
    else if (t >= 4.05) dC = D_STOP + 0.25;
    if (t >= 3.5) placeRoute(cart, dC, br);
    if (t >= 3.8 && t < 4.4) { const k = clamp01((t - 3.8) / 0.25); gate.leaves.forEach(p => p.rotation.y = -0.07 * Math.sin(k * Math.PI) * p.userData.sx); }
    splinters.forEach(m => { const k = (t - 3.8 - m.userData.d) / 0.9; m.visible = k > 0 && k < 1; if (!m.visible) return;
      const o = new THREE.Vector3(gp.x + (rand() * 0), 1.2, gp.z + 0.4); m.position.set(o.x + m.userData.v.x * k * 0.8, o.y + m.userData.v.y * k - 4.5 * k * k, o.z + m.userData.v.z * k); m.rotation.set(m.userData.s.x * k, m.userData.s.y * k, m.userData.s.z * k); });
    // the ground (pit lid on the right branch) collapses under the cart
    const lk = clamp01((t - 4.05) / 0.6);
    lid.visible = lk < 1; lid.position.set(pitCenter.x, -lk * lk * 6, pitCenter.z); lid.rotation.set(lk * 0.5, 0, -lk * 0.35);
    scene.children.forEach(o => { if (o.userData.broken) o.visible = t > 4.15; });
    if (t > 4.15) { const k = clamp01((t - 4.15) / 0.85); drop = k * k * 7.5; tip = -k * 1.1; }
    cart.position.y -= drop; cart.rotateX(tip); if (t > 4.15) cart.rotateZ(clamp01((t - 4.15) / 0.85) * 0.25 * SIDE);
    cart.visible = t < 5.0;
    dust.forEach(s => { const q = clamp01((t - 4.8 - s.userData.delay) / 1.1); s.material.opacity = q > 0 ? (1 - q) * 0.38 : 0; const sc = 0.5 + q * 1.5; s.scale.set(sc, sc, sc); s.position.set(pitCenter.x + s.userData.dir.x * q, -0.4 + s.userData.dir.y * q, pitCenter.z + s.userData.dir.z * q); });
    if (t > 4.0) { const k = ease((t - 4.0) / 0.6); pos = pos.lerp(camPitPos, k); look = look.lerp(camPitLook, k); }
    if (t > 3.8 && t < 4.25) shake = (1 - (t - 3.8) / 0.45) * 0.09;
    if (t > 4.9 && t < 5.2) shake = (1 - (t - 4.9) / 0.3) * 0.05;
    speed = t < 3.8 && t >= 3.5 ? 12 : t < 2.6 ? speed : 0;
  }
  if (braking) brakeSparks(cart, clamp01(1 - (t - 2.05) / 0.57), REAL); else if (t >= 2.62) wheelSparks.forEach(s => s.material.opacity = 0);
  const fx = frameFx(speed, shake);
  setCam(pos, look, fx.shake, REAL, fx.fov);
}

// ---------- the dash between questions: full speed, then back to cruising (never stops) ----------
const DASH_RUN = 3.4, DASH_BRAKE = 1.6;
const dashV = (d) => d < DASH_RUN ? DASH_V : d < DASH_RUN + DASH_BRAKE ? lerp(DASH_V, CRUISE_V, (d - DASH_RUN) / DASH_BRAKE) : CRUISE_V;
const dashS = (d) => { // distance travelled
  if (d < DASH_RUN) return DASH_V * d;
  const b = Math.min(d - DASH_RUN, DASH_BRAKE), a = (DASH_V - CRUISE_V) / DASH_BRAKE;
  return DASH_V * DASH_RUN + DASH_V * b - 0.5 * a * b * b + CRUISE_V * Math.max(0, d - DASH_RUN - DASH_BRAKE);
};
function renderDash(d) {
  resetForkScene(); cart.visible = false;
  const v = dashV(d), sp01 = v / DASH_V;
  cart2.visible = true;
  cart2.position.set(0, 0, wrapZ(74 - dashS(d))); cart2.rotation.set(0, 0, 0);
  rattle(cart2, REAL, Math.max(0.45, sp01));
  const blend = clamp01((d - DASH_RUN - DASH_BRAKE) / 1.5), fast = clamp01((v - CRUISE_V) / (DASH_V - CRUISE_V));
  const braking = d > DASH_RUN && d < DASH_RUN + DASH_BRAKE;
  if (braking) cart2.rotateX(0.04 * Math.sin(Math.PI * (d - DASH_RUN) / DASH_BRAKE));
  const { pos, look } = chaseView(cart2, 4.4, lerp(2.15, 1.75, fast), 9);
  renderer.shadowMap.autoUpdate = false;
  pos.x += Math.sin(d * 1.6) * 0.35 * sp01 * (1 - blend); look.x += Math.sin(d * 1.6 + 0.6) * 0.2 * sp01 * (1 - blend);
  const fx = frameFx(v);
  SEQ_T = null; SWAY_W = blend;
  setCam(pos, look, fx.shake, REAL, fx.fov);
  camera.rotateZ(Math.sin(d * 9) * 0.006 * sp01 * (1 - blend));
  // wheel sparks: a few at full speed, a shower while slowing down
  const rate = braking ? 1 : d < DASH_RUN ? 0.35 : 0;
  const z = cart2.position.z;
  wheelSparks.forEach((s, i) => {
    const life = 0.32, a = (d + s.userData.off * life) % life;
    if ((i / wheelSparks.length) >= rate) { s.material.opacity = 0; return; }
    const z0 = z + (dashS(d) - dashS(Math.max(0, d - a))) + 0.45;
    s.position.set(s.userData.side + s.userData.vx * a, 0.2 + s.userData.vy * a - 6 * a * a, z0 + s.userData.vz * a);
    s.material.opacity = 1 - a / life;
    const sz = s.userData.size * (braking ? 1.4 : 1); s.scale.set(sz, sz, sz);
  });
  renderer.render(scene, camera);
  return true;
}

// the cruise phase to use after a dash that started at wall time dash0 (keeps the cart in the same place when the display switches pages)
window.phaseAfterDash = (dash0) => { const T = DASH_RUN + DASH_BRAKE; return 74 - (dashS(T) - CRUISE_V * T) + CRUISE_V * dash0; };
// ダッシュへの切り替えの暗転
const cutFade = document.createElement('div'); cutFade.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;background:#000;opacity:0;pointer-events:none';
glBox.appendChild(cutFade);
window.renderAt = function (real) { render3D(real); drawUI(window.HOLD_SEQ != null ? window.HOLD_SEQ : real, { OK, PICK, POINTS_BEFORE, MARKS, T: window.S2_TIMES }); return true; };
buildUI({ OK, PICK, POINTS_BEFORE, MARKS, Q: QQ, QN, FEINT });
window.S2_STATS = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries });
window.ready = true;
const T_START = QS.get('t') ? +QS.get('t') : 0;
renderAt(T_START);
