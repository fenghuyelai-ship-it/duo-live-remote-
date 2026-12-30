// 分岐点ダッシュ!! 後半戦（遠隔操作版）の3D・洞窟版⑤。表示ページが時刻を渡して1コマずつ描く。問題と答えはこのファイルに入っていない
import * as THREE from '../../se-test/lib/three.module.js';
import { buildUI, drawUI } from './ui_cave.js';
import { SET2, resolvePick, pointsFromMarks } from './feed.js';

// ---------- helpers ----------
let seed = 11;
function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
const ease = (a) => a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
const clamp01 = (a) => a < 0 ? 0 : a > 1 ? 1 : a;
const lerp = (a, b, k) => a + (b - a) * k;
const herm = (t, t0, d0, v0, t1, d1, v1) => { const h = t1 - t0, k = clamp01((t - t0) / h), k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * d0 + (k3 - 2 * k2 + k) * h * v0 + (-2 * k3 + 3 * k2) * d1 + (k3 - k2) * h * v1; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
// 鍋の柄の乱数（ほかの乱数の並びを変えないよう、柄だけ別にする）
let pseed = 7;
function prand() { pseed = (pseed * 16807) % 2147483647; return (pseed - 1) / 2147483646; }
// 金の稲穂1本を絵に描く（胴と蓋で共通）。kx,ky：1m あたりの画素、u0：根元の横位置(m)、y0：根元の絵の縦位置(画素)、s：大きさ、m：左右の向き(+1/-1)
function riceEar(x, kx, ky, u0, y0, s, m) {
  x.save(); x.setTransform(kx * s * m, 0, 0, -ky * s, u0 * kx, y0);
  x.lineCap = 'round';
  x.strokeStyle = '#8a6a1a'; x.lineWidth = 0.55; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(0.3, -6, 1.6, -10.5, 4.6, -10.4); x.bezierCurveTo(6.4, -10.2, 7.2, -8.4, 7.4, -6.4); x.stroke();
  x.strokeStyle = '#e8bf55'; x.lineWidth = 0.32; x.stroke();
  x.fillStyle = '#c9a03e'; x.beginPath(); x.moveTo(0.1, -1.2); x.quadraticCurveTo(-2.6, -4.8, -3.4, -8.6); x.quadraticCurveTo(-1.6, -5.2, 0.25, -2.6); x.closePath(); x.fill();
  x.beginPath(); x.moveTo(0.3, -3.2); x.quadraticCurveTo(2.8, -5.2, 3.4, -7.6); x.quadraticCurveTo(1.8, -5.8, 0.35, -4.2); x.closePath(); x.fill();
  const C = new THREE.CubicBezierCurve(new THREE.Vector2(1.6, -10.5), new THREE.Vector2(4.6, -10.6), new THREE.Vector2(6.8, -9.4), new THREE.Vector2(7.4, -6.4));
  for (let k = 0; k <= 13; k++) { const q = C.getPoint(k / 13), tg = C.getTangent(k / 13), a = Math.atan2(tg.y, tg.x), sz = 1 - 0.35 * k / 13;
    for (const side of [-1, 1]) { const ox = -tg.y * side * 0.42, oy = tg.x * side * 0.42;
      x.fillStyle = '#7a5a14'; x.beginPath(); x.ellipse(q.x + ox, q.y + oy, 0.56 * sz, 0.27 * sz, a + side * 0.55, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f0c95e'; x.beginPath(); x.ellipse(q.x + ox, q.y + oy, 0.46 * sz, 0.2 * sz, a + side * 0.55, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff0b0'; x.beginPath(); x.ellipse(q.x + ox - 0.1, q.y + oy - 0.05, 0.16 * sz, 0.07 * sz, a + side * 0.55, 0, Math.PI * 2); x.fill(); } }
  x.restore();
}

const QS = new URLSearchParams(location.search);
// ?pick=a|b なら正解と比べて正誤を自動で出す。?pick がなければ ?ans=ok|ng（既定は正解）に合う側を選んだことにする
const Q5 = SET2[4];
const { PICK, OK } = resolvePick(Q5, QS.get('pick'), null);
const KNOB = QS.get('knob') !== '0';          // 蓋のつまみ（?knob=0 で外せる）
const MARKS = (QS.get('marks') || 'oooo').split('');                // 道中①〜④の◯✕（見本の値）
const POINTS_BEFORE = QS.get('pt') != null ? +QS.get('pt') : pointsFromMarks(MARKS);   // この問題の前までの獲得ポイント（?pt がなければ ◯✕ から出す）

// ---------- timeline (seconds) ----------
const T_PICK = 3.0, T_GO = 4.4, T_OUT = 6.6, T_J = 11.6;                  // 監督の選択 / 発進 / 判定の地点
const T_GATE = T_J + 8.2, T_RAILEND = T_J + 12.4, T_STOP = T_J + 14.0;       // 正解：ドームの入口 / 線路の終わり / マウンドで止まる
const T_LAND = T_J + 9.0, T_BOUNCE = T_J + 9.7;                       // 不正解：着地 / はずんでからすべり始める
const T_WIDE0 = T_STOP + 1.8, T_LIGHT0 = T_STOP + 2.9, LIGHT_STEP = 0.55;   // 静けさのあと引きの画へ / 照明が順に点く
const T_LOOK0 = T_STOP + 6.3, T_LOOK1 = T_STOP + 7.9;                       // マウンドから見上げる
const T_FW = T_STOP + 8.1, T_PULL0 = T_FW + (OK ? 8.6 : 4.6), T_CUT = T_PULL0 + 0.4;   // 花火のあと、暗転をはさんで外からドーム全体を見る画に切り替える（T_PULL0 で暗くなり始め、T_CUT で切り替わる）
//                                          // 花火はじまり
const T_CARD = T_FW + (OK ? 15.4 : 9.0), T_END = T_CARD + 7.0;  // 結果カード（不正解は花火が1発だけなので早い）
const T_UIOUT = OK ? T_GATE + 0.4 : T_LAND - 0.8;                           // 問題文・ポイント枠を消す
window.S2_TIMES = { T_PICK, T_GO, T_J, T_STOP, T_LIGHT0, T_FW, T_CARD, T_END, T_UIOUT };

// ---------- renderer / scene ----------
const W = 1920, H = 1080;
const CAP = QS.has('cap');
const SCALE = QS.get('scale') ? +QS.get('scale') : 1;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: CAP });
renderer.setPixelRatio(SCALE); window.S2_RENDERER = renderer;
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const glBox = document.getElementById('gl');
glBox.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050818);
const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 3000);

// 夜の光：月明かり（外も中もうっすら青い）
const amb = new THREE.AmbientLight(0x48557e, 1.0); scene.add(amb);
const hemi = new THREE.HemisphereLight(0x4a5c92, 0x10141c, 0.95); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9fb4ff, 1.7); moon.position.set(-320, 300, -900); scene.add(moon);
// 球場の照明（最初は消えている）
const stadHemi = new THREE.HemisphereLight(0xf4f8ff, 0x35603a, 0); scene.add(stadHemi);
const stadDir = new THREE.DirectionalLight(0xffffff, 0); stadDir.position.set(40, 200, -446); stadDir.target.position.set(0, 0, -446); scene.add(stadDir, stadDir.target);
// 花火の照り返し
const fwLight = new THREE.AmbientLight(0xffffff, 0); scene.add(fwLight);

// ---------- materials ----------
const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95, flatShading: true });
const dirtMat = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1, flatShading: true });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.85 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x4f321c, roughness: 0.9 });
const steel = new THREE.MeshStandardMaterial({ color: 0xa9b2b8, metalness: 0.45, roughness: 0.32 });
const iron = new THREE.MeshStandardMaterial({ color: 0x45484b, metalness: 0.35, roughness: 0.55 });

// ---------- layout ----------
const YT = 42;                 // 丘の中のトンネルの高さ
const ZD = -480;               // やみぽドームの中心（＝マウンド）
const HW = 34;                 // 鍋のふちの高さ
const HPZ = -18.44, CBZ = 33.6;   // ドームの中の座標（マウンドが原点、+z がセンター方向）：本塁 / 建物の中心
const RS = 106, RIM = 114;      // 客席のいちばん外 / 鍋のふち（建物の中心からの半径）
const LID_R = 115, LID_TILT = 0.314;   // 蓋の半径 / 傾き（約18度）
const GAUGE = 0.5;
const moundY = (x, z) => { const r = Math.hypot(x, z - ZD); return r < 2.74 ? 0.25 * (0.5 + 0.5 * Math.cos(Math.PI * r / 2.74)) : 0; };

// ---------- sky ----------
{
  const n = 1800, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = rand() * Math.PI * 2, y = rand() * 0.98 + 0.02, r = Math.sqrt(1 - y * y), R = 1800;
    pos.set([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R], i * 3);
    const b = 0.35 + rand() * 0.65, w = rand(); col.set([b * (0.85 + 0.15 * w), b * 0.92, b * (1 - 0.15 * w)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false })));
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,252,235,1)'); gr.addColorStop(0.22, 'rgba(255,250,225,1)'); gr.addColorStop(0.27, 'rgba(190,205,255,0.35)'); gr.addColorStop(1, 'rgba(120,150,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }));
  m.position.set(-420, 520, -1500); m.scale.set(300, 300, 1); scene.add(m);
}
// 外の地面
{
  const g = new THREE.Mesh(new THREE.CircleGeometry(2600, 48), new THREE.MeshStandardMaterial({ color: 0x16261b, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.05; scene.add(g);
}
// 丘（中にトンネル）。表だけ描くので、中からは外がそのまま見える
{
  const g = new THREE.SphereGeometry(1, 56, 28, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.035 * Math.sin(x * 9 + z * 5) + 0.03 * Math.sin(y * 13 + x * 7) + 0.02 * Math.sin(z * 17); p.setXYZ(i, x * 150 * n, y * 75 * n, z * 121 * n); }
  g.computeVertexNormals();
  const hill = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1c2a1e, roughness: 1, flatShading: true }));
  hill.position.set(0, 0, 100); scene.add(hill);
}

// ---------- the tunnel in the hill (the cart is always running) ----------
const SH_P = 18, SH_Z0 = 0, SH_LEN = SH_P * 8, SH_MID = SH_Z0 + SH_LEN / 2;
const tun = new THREE.Group(); tun.position.y = YT; scene.add(tun);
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
  shaft.position.set(0, 2.0, SH_MID); tun.add(shaft);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(7.6, SH_LEN), dirtMat); gr.rotation.x = -Math.PI / 2; gr.position.set(0, 0.002, SH_MID); tun.add(gr);
  const m4 = new THREE.Matrix4(), nf = SH_LEN / 6;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 3.8, 0.3), woodMat, nf * 2);
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(5.9, 0.32, 0.36), woodDark, nf);
  for (let i = 0; i < nf; i++) { const z = SH_Z0 + 4 + i * 6; m4.makeTranslation(-2.8, 1.9, z); posts.setMatrixAt(i * 2, m4); m4.makeTranslation(2.8, 1.9, z); posts.setMatrixAt(i * 2 + 1, m4); m4.makeTranslation(0, 3.8, z); beams.setMatrixAt(i, m4); }
  tun.add(posts, beams);
  // 出口の木枠
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.6, 0.4), woodMat); p.position.set(s * 3.3, 2.3, 0.3); tun.add(p); }
  const b = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.42, 0.46), woodDark); b.position.set(0, 4.6, 0.3); tun.add(b);
}
const SH_LAMPS = [];
{
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xffa830, emissiveIntensity: 1.4 });
  const nl = SH_LEN / 9, g = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), glassMat, nl), m4 = new THREE.Matrix4();
  for (let i = 0; i < nl; i++) { const p = V(i % 2 ? 2.55 : -2.55, YT + 2.9, SH_Z0 + 7 + i * 9); SH_LAMPS.push(p); m4.makeTranslation(p.x, p.y - YT, p.z); g.setMatrixAt(i, m4); }
  tun.add(g);
}
const lampPool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb060, 0, 10, 1.6); scene.add(l); return l; });

// ---------- track curves ----------
// 選んだ側（cs）へ分かれて上り、判定の地点（S_J）を過ぎて頂上、そのあと合流して球場へ下る
const TAIL = [[0, 34, -86], [10, 15, -112], [13, 6.5, -138], [5, 10, -160], [-6, 14.5, -178], [-11, 8, -204], [-9, 4, -236], [-2, 9, -262], [4, 4.5, -290], [1, 1.0, -312], [0, 0.16, -332], [0, 0.16, -390], [0, 0.16, -456]];
const HEAD = (cs) => [[0, YT, 20], [0, YT, 8], [cs * 2, YT + 0.5, -5], [cs * 6, YT + 4.2, -21], [cs * 7, YT + 12, -40], [cs * 7, YT + 14.2, -48], [cs * 6, YT + 11, -60], [cs * 2.4, YT - 2, -78]];
const mkCurve = (pts) => new THREE.CatmullRomCurve3(pts.map(a => V(...a)), false, 'centripetal');
function makeFrames(curve, n = 900) {
  const L = curve.getLength(), P = [], T = [], h = [], bank = [];
  for (let i = 0; i <= n; i++) { const u = i / n; P.push(curve.getPointAt(u)); const t = curve.getTangentAt(u).normalize(); T.push(t); h.push(Math.atan2(t.x, -t.z)); }
  const ds = L / n, w = 14;
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w); let d = h[b] - h[a]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; bank.push(Math.max(-0.5, Math.min(0.5, d / ((b - a) * ds) * 15))); }
  return { L, n, P, T, bank };
}
function frameAt(F, s) {
  if (s < 0) return { P: V(0, YT, 20 - s), F: V(0, 0, -1), R: V(1, 0, 0), U: V(0, 1, 0) };
  const f = clamp01(s / F.L) * F.n, i = Math.min(F.n - 1, Math.floor(f)), k = f - i;
  const P = F.P[i].clone().lerp(F.P[i + 1], k), Fw = F.T[i].clone().lerp(F.T[i + 1], k).normalize(), b = lerp(F.bank[i], F.bank[i + 1], k);
  const R0 = new THREE.Vector3().crossVectors(Fw, UP).normalize(), U0 = new THREE.Vector3().crossVectors(R0, Fw).normalize();
  const R = R0.clone().multiplyScalar(Math.cos(b)).addScaledVector(U0, -Math.sin(b)), U = U0.clone().multiplyScalar(Math.cos(b)).addScaledVector(R0, Math.sin(b));
  return { P, F: Fw, R, U };
}
const sAtZ = (F, z) => { let best = 0, bd = 1e9; for (let i = 0; i <= F.n; i++) { const d = Math.abs(F.P[i].z - z); if (d < bd) { bd = d; best = i; } } return best / F.n * F.L; };
const mainF = makeFrames(mkCurve([...HEAD(PICK), ...TAIL]));
const otherF = makeFrames(mkCurve([...HEAD(-PICK).slice(1), TAIL[0], TAIL[1]]), 400);
const S_J = sAtZ(mainF, -40), S_SEG1 = S_J + 27;            // 判定の地点 / 途切れる区間の終わり
const S_GATE = sAtZ(mainF, ZD + CBZ + RIM + 8), S_END = mainF.L;   // 鍋の外壁（入口）/ 線路の終わり（マウンドの24m手前）
const S_OUT0 = sAtZ(mainF, -1);                              // トンネルを出るところ
const S_OTHER_END = sAtZ(otherF, -86);

const _m4 = new THREE.Matrix4();
const basis = (f) => _m4.makeBasis(f.R, f.U, f.F.clone().negate());
function buildTrack3D(F, s0, s1, group, trestle) {
  const len = s1 - s0; if (len <= 0) return;
  for (const side of [-GAUGE, GAUGE]) {
    const pts = []; const n = Math.max(2, Math.ceil(len / 1.2));
    for (let i = 0; i <= n; i++) { const f = frameAt(F, lerp(s0, s1, i / n)); pts.push(f.P.clone().addScaledVector(f.R, side).addScaledVector(f.U, 0.16)); }
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.055, 6, false), steel));
    if (trestle) { const p2 = pts.map(p => p.clone().add(V(0, -0.3, 0))); group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p2), n, 0.11, 5, false), woodDark)); }
  }
  const ns = Math.max(1, Math.floor(len / 0.6));
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.09, 0.24), woodMat, ns + 1);
  for (let i = 0; i <= ns; i++) { const f = frameAt(F, lerp(s0, s1, i / ns)); basis(f).setPosition(f.P.clone().addScaledVector(f.U, 0.05)); sl.setMatrixAt(i, _m4); }
  group.add(sl);
  if (trestle) {
    const nb = Math.floor(len / 6), items = [];
    for (let i = 0; i <= nb; i++) { const f = frameAt(F, s0 + i * 6); if (f.P.y < 1.6 || f.P.z > -2) continue; items.push(f); }
    if (items.length) {
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1, 0.3), woodMat, items.length * 2), caps = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.26, 0.34), woodDark, items.length);
      const braces = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1, 0.16), woodDark, items.length);
      const q = new THREE.Quaternion(), sc = V(1, 1, 1);
      items.forEach((f, i) => {
        const hd = Math.atan2(f.F.x, f.F.z), Rh = V(Math.cos(hd), 0, -Math.sin(hd)), h = f.P.y - 0.3;
        q.setFromAxisAngle(UP, hd);
        for (const [j, sx] of [[0, -1], [1, 1]]) { _m4.compose(f.P.clone().addScaledVector(Rh, sx * 1.0).setY(h / 2), q, sc.set(1, h, 1)); posts.setMatrixAt(i * 2 + j, _m4); }
        _m4.compose(f.P.clone().setY(h - 0.05), q, sc.set(1, 1, 1)); caps.setMatrixAt(i, _m4);
        const bl = Math.min(h, 9), qb = new THREE.Quaternion().setFromAxisAngle(UP, hd).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.atan2(2.0, bl) * (i % 2 ? 1 : -1)));
        _m4.compose(f.P.clone().setY(h - bl / 2), qb, sc.set(1, Math.hypot(bl, 2.0), 1)); braces.setMatrixAt(i, _m4);
      });
      group.add(posts, caps, braces);
    }
  }
}
const track = new THREE.Group(); scene.add(track);
// トンネルの中のまっすぐな線路
{
  for (const sx of [-GAUGE, GAUGE]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, SH_LEN - 20, 6), steel); r.rotation.x = Math.PI / 2; r.position.set(sx, YT + 0.16, 20 + (SH_LEN - 20) / 2); track.add(r); }
  const n = (SH_LEN - 20) / 0.6, sl = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.09, 0.24), woodMat, n);
  for (let i = 0; i < n; i++) { _m4.makeTranslation(0, YT + 0.05, 20.3 + i * 0.6); sl.setMatrixAt(i, _m4); }
  track.add(sl);
}
buildTrack3D(mainF, 0, S_J + 1, track, true);
buildTrack3D(mainF, S_SEG1, S_GATE - 2, track, true);
buildTrack3D(mainF, S_GATE - 2, S_END, track, false);
buildTrack3D(otherF, 0, S_OTHER_END, track, true);
// 判定のあと、不正解なら崩れ落ちる区間（正解ならそのまま残る）
const seg = new THREE.Group(); scene.add(seg);
buildTrack3D(mainF, S_J + 1, S_SEG1, seg, true);
const segPivot = frameAt(mainF, S_J + 14).P.clone();
seg.children.forEach(c => c.position.sub(segPivot)); seg.position.copy(segPivot);

// 正解のとき：判定の地点から先の線路が金色に光る
const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb53a, transparent: true, opacity: 0.95, toneMapped: false });
const glowHaloMat = new THREE.MeshBasicMaterial({ color: 0xff9a20, transparent: true, opacity: 0.25, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
const glowRails = [];
for (const side of [-GAUGE, GAUGE]) {
  const pts = []; for (let i = 0; i <= 110; i++) { const f = frameAt(mainF, S_J - 1 + i * 1.4); pts.push(f.P.clone().addScaledVector(f.R, side).addScaledVector(f.U, 0.18)); }
  const c = new THREE.CatmullRomCurve3(pts);
  for (const [r, m] of [[0.075, glowMat], [0.2, glowHaloMat]]) { const me = new THREE.Mesh(new THREE.TubeGeometry(c, 330, r, 6, false), m); me.visible = false; scene.add(me); glowRails.push(me); }
}
const railLight = new THREE.PointLight(0xffc46a, 0, 26, 1.5); scene.add(railLight);

// ---------- やみぽドーム ----------
// 中の造りは実在の球場を参考にした（2026-12-13 作り直し）：
//   グラウンドは両翼100m・中堅122mの扇形。外野フェンスは高さ4m。本塁の後ろは約18m。
//   客席は、ゆるやかな1階席（約15度）→ ぐるりと回る通路 → 2階席（約30度）。前は約61度の急な壁だった。
//   センターはバックスクリーン（濃い緑）とスコアボード。内野にはダグアウト、両翼にはポール。
const dome = new THREE.Group(); dome.position.set(0, 0, ZD); scene.add(dome);
const fencePts = (() => {   // フェンスの線（上から見た形。x, z）。右半分を並べて左右対称にする
  const R = [[0, HPZ + 122]];
  for (const a of [22, 44, 62]) R.push([74.4 * Math.sin(a * Math.PI / 180), 29.2 + 74.4 * Math.cos(a * Math.PI / 180)]);
  R.push([70.7, 52.3], [62.2, 39.6], [49.5, 16.9], [30.4, -10.7], [12.7, -31.2], [0, HPZ - 18]);
  return [...R, ...R.slice(1, -1).reverse().map(([x, z]) => [-x, z])];
})();
const fenceC = new THREE.CatmullRomCurve3(fencePts.map(([x, z]) => V(x, z, 0)), true, 'centripetal');
const sbMat = [];   // ビジョンの画面（照明と一緒に明るくなる）
{
  // --- グラウンド ---
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), sc = S / (2 * RS), X = (x) => S / 2 + x * sc, Z = (z) => S / 2 + (z - CBZ) * sc;
  g.fillStyle = '#15171c'; g.fillRect(0, 0, S, S);
  const path = () => { g.beginPath(); for (let k = 0; k <= 400; k++) { const p = fenceC.getPoint(k / 400); k ? g.lineTo(X(p.x), Z(p.y)) : g.moveTo(X(p.x), Z(p.y)); } g.closePath(); };
  g.save(); path(); g.clip();
  for (let i = 0; i < 44; i++) { g.fillStyle = i % 2 ? '#2f7a3a' : '#2a6e34'; g.fillRect(0, i * S / 44, S, S / 44 + 1); }
  g.strokeStyle = '#84623f'; g.lineWidth = 9.4 * sc; path(); g.stroke();   // フェンスぞいの土（ウォーニングトラック）
  const B = 19.4;
  g.save(); g.beginPath(); g.moveTo(X(0), Z(HPZ - 3.2)); g.lineTo(X(-60), Z(HPZ - 3.2 + 60)); g.lineTo(X(60), Z(HPZ - 3.2 + 60)); g.closePath(); g.clip();
  g.fillStyle = '#8a6844'; g.beginPath(); g.arc(X(0), Z(0), 29 * sc, 0, Math.PI * 2); g.fill(); g.restore();
  g.fillStyle = '#2d7437'; g.beginPath(); g.moveTo(X(0), Z(HPZ + 3.4)); g.lineTo(X(-B + 3.2), Z(HPZ + B)); g.lineTo(X(0), Z(HPZ + 2 * B - 3.4)); g.lineTo(X(B - 3.2), Z(HPZ + B)); g.closePath(); g.fill();
  g.fillStyle = '#8a6844'; g.beginPath(); g.arc(X(0), Z(0), 2.74 * sc, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(X(0), Z(HPZ), 4 * sc, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f2f2ea'; g.lineWidth = 0.24 * sc; g.beginPath(); g.moveTo(X(0), Z(HPZ)); g.lineTo(X(-70.7), Z(HPZ + 70.7)); g.moveTo(X(0), Z(HPZ)); g.lineTo(X(70.7), Z(HPZ + 70.7)); g.stroke();
  g.lineWidth = 0.14 * sc; for (const s of [-1, 1]) g.strokeRect(X(s * 1.15) - 0.6 * sc, Z(HPZ) - 0.9 * sc, 1.2 * sc, 1.8 * sc);   // バッターボックス
  g.fillStyle = '#f6f6ee'; for (const [x, z] of [[-B, HPZ + B], [0, HPZ + 2 * B], [B, HPZ + B]]) { g.save(); g.translate(X(x), Z(z)); g.rotate(Math.PI / 4); g.fillRect(-0.3 * sc, -0.3 * sc, 0.6 * sc, 0.6 * sc); g.restore(); }
  g.fillRect(X(-0.3), Z(-0.08), 0.6 * sc, 0.16 * sc); g.beginPath(); g.moveTo(X(-0.22), Z(HPZ + 0.2)); g.lineTo(X(0.22), Z(HPZ + 0.2)); g.lineTo(X(0.22), Z(HPZ)); g.lineTo(X(0), Z(HPZ - 0.22)); g.lineTo(X(-0.22), Z(HPZ)); g.closePath(); g.fill();
  g.restore();
  const ft = new THREE.CanvasTexture(c); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
  const f = new THREE.Mesh(new THREE.PlaneGeometry(2 * RS, 2 * RS), new THREE.MeshStandardMaterial({ map: ft, roughness: 1 })); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.01, CBZ); dome.add(f);
  const md = new THREE.Mesh(new THREE.SphereGeometry(2.74, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 1 })); md.scale.y = 0.25 / 2.74; dome.add(md);

  // --- 客席（建物の中心から見た角度ごとに断面を作る）---
  const N = 180, dPhi = Math.PI * 2 / N, RF = new Array(N).fill(0), cnt = new Array(N).fill(0);
  for (let k = 0; k < 8000; k++) { const p = fenceC.getPoint(k / 8000), i = ((Math.round(Math.atan2(p.x, p.y - CBZ) / dPhi) % N) + N) % N; RF[i] += Math.hypot(p.x, p.y - CBZ); cnt[i]++; }
  for (let i = 0; i < N; i++) RF[i] = cnt[i] ? RF[i] / cnt[i] : 0;
  for (let i = 0; i < N; i++) if (!RF[i]) { let a = i, b = i; while (!RF[(a + N) % N]) a--; while (!RF[b % N]) b++; RF[i] = lerp(RF[(a + N) % N], RF[b % N], (i - a) / (b - a)); }
  const POLE_PHI = Math.atan2(70.7, 52.3 - CBZ), LOWER = 15 * Math.PI / 180, UPPER = 30 * Math.PI / 180;
  const prof = (i) => {   // 断面：[フェンスからの奥行き, 高さ]
    const ii = ((i % N) + N) % N, rf = RF[ii], D = RS - rf, a = Math.abs(Math.atan2(Math.sin(ii * dPhi), Math.cos(ii * dPhi)));
    const hf = lerp(4.0, 1.4, clamp01((a - POLE_PHI) / 0.12)), sL = Math.max(16, Math.min(28, D * 0.52)), yL = hf + Math.tan(LOWER) * sL, sU = sL + 4.5, yU0 = yL + 2.8, yU = yU0 + Math.tan(UPPER) * Math.max(0, D - sU);
    return { rf, phi: i * dPhi, pts: [[0, 0], [0, hf], [sL, yL], [sU, yL], [sU, yU0], [D, yU], [D, HW], [RIM - rf, HW]] };
  };
  const GATE = (i) => { const ii = ((i % N) + N) % N; return ii < 3 || ii >= N - 3; };   // センターの入口（左右6度ずつ）
  const seatTex = (seat) => { const cv = document.createElement('canvas'); cv.width = 272; cv.height = 32; const x = cv.getContext('2d'); x.fillStyle = '#1a2a4e'; x.fillRect(0, 0, 272, 32); x.fillStyle = '#0f1a33'; x.fillRect(0, 0, 272, 9);
    x.fillStyle = seat; for (let k = 0; k < 16; k++) x.fillRect(k * 16 + 2, 12, 12, 17); x.fillStyle = '#5a6070'; x.fillRect(256, 0, 16, 32);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, ...o });
  // 客席の出入口（簡易版・2026-12-13）：通路の奥の壁に、暗い出入口の絵をくり返し貼るだけ（ぐるりと18か所）。形は作っていない
  const doorTex = (() => { const cv = document.createElement('canvas'); cv.width = 192; cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#16233f'; x.fillRect(0, 0, 192, 64);
    x.fillStyle = '#04060a'; x.fillRect(72, 10, 48, 54); x.fillStyle = '#8a93a8'; x.fillRect(68, 6, 56, 5);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 3, 0.85 / 2.8); t.anisotropy = 8; return t; })();
  const mats = [M({ color: 0x0f4a34 }), M({ map: seatTex('#3560b8') }), M({ color: 0x6a6f78 }), M({ map: doorTex }), M({ map: seatTex('#2c4f9c') }), M({ color: 0x2a3142 }), M({ color: 0x5a3a26 })];
  const eyeMat = M({ color: 0x0c2a20, roughness: 1 }), blackMat = new THREE.MeshBasicMaterial({ color: 0x05070a, side: THREE.DoubleSide });
  const vtx = (P, k, ymin = 0) => { const [s, y] = P.pts[k], r = P.rf + s; return [r * Math.sin(P.phi), Math.max(y, ymin), CBZ + r * Math.cos(P.phi)]; };
  const strip = (j, mat, gate) => {
    const pos = [], uv = [];
    for (let i = 0; i < N; i++) { if (GATE(i) !== gate) continue; const A = prof(i), Bp = prof(i + 1), ym = gate ? 5.2 : 0;
      const a0 = vtx(A, j, ym), a1 = vtx(A, j + 1, ym), b0 = vtx(Bp, j, ym), b1 = vtx(Bp, j + 1, ym);
      const len = Math.hypot(A.pts[j + 1][0] - A.pts[j][0], A.pts[j + 1][1] - A.pts[j][1]) / 0.85, u0 = i * 54 / N, u1 = (i + 1) * 54 / N;
      pos.push(...a0, ...b0, ...a1, ...b0, ...b1, ...a1); uv.push(u0, 0, u1, 0, u0, len, u1, 0, u1, len, u0, len); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.computeVertexNormals(); dome.add(new THREE.Mesh(ge, mat));
  };
  for (let j = 0; j < 7; j++) { strip(j, mats[j], false); if (j < 6) strip(j, eyeMat, true); else strip(j, mats[j], true); }
  // センターの入口：通路の天井と両側の壁
  { const q = (pts, mat) => { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute([...pts[0], ...pts[1], ...pts[2], ...pts[1], ...pts[3], ...pts[2]], 3)); dome.add(new THREE.Mesh(ge, mat)); };
    const pt = (phi, r, y) => [r * Math.sin(phi), y, CBZ + r * Math.cos(phi)], a = 3 * dPhi, r0 = RF[0] - 0.2, r1 = RIM + 10;
    q([pt(-a, r0, 5.2), pt(a, r0, 5.2), pt(-a, r1, 5.2), pt(a, r1, 5.2)], blackMat);
    for (const s of [-1, 1]) q([pt(s * a, r0, 0), pt(s * a, r1, 0), pt(s * a, r0, 5.2), pt(s * a, r1, 5.2)], blackMat); }

  // --- 両翼のポール・ダグアウト・スコアボード ---
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 18, 8), new THREE.MeshStandardMaterial({ color: 0xf2c400, roughness: 0.6 })); pole.position.set(s * 70.9, 9, 52.5); dome.add(pole);
    const dg = new THREE.Group(); dg.position.set(s * 21.9, 0, -20.5); dg.rotation.y = -s * Math.PI / 4; dome.add(dg);   // フェンスにそって置き、口をグラウンドへ向ける
    const hole = new THREE.Mesh(new THREE.BoxGeometry(15, 2.2, 3.2), new THREE.MeshStandardMaterial({ color: 0x070a10, roughness: 1 })); hole.position.set(0, 1.1, -1.2); dg.add(hole);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.28, 4.2), new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.8 })); roof.position.set(0, 2.34, -0.9); dg.add(roof);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(13, 0.45, 0.5), new THREE.MeshStandardMaterial({ color: 0x3560b8, roughness: 0.8 })); bench.position.set(0, 0.5, -1.9); dg.add(bench);
  }
  //   実在のドームにならう：外野の上をぐるりと横切る横長のメインビジョン（横 約126m × 高さ7.5m）、その下のセンターに小さめの画面（20m × 4.5m）、
  //   外野フェンスの上3分の1（1.28m）に帯のリボンビジョン（左右あわせて約107m）。照明と一緒に点く。前の小さなスコアボード（44m × 11m の板1枚）はやめた
  {
    const scr = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }); sbMat.push(m); return m; };
    const FONT = '"Noto Sans JP", sans-serif', frameMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.9, side: THREE.DoubleSide });
    // 壁にそって曲がった帯（中から見て、左から右へ読める向き）
    const band = (half, y0, y1, r, mat) => { const pos = [], uv = [], n = 72;
      for (let i = 0; i < n; i++) { const p0 = lerp(half, -half, i / n), p1 = lerp(half, -half, (i + 1) / n), u0 = i / n, u1 = (i + 1) / n;
        const a = (p, y) => [r * Math.sin(p), y, CBZ + r * Math.cos(p)];
        pos.push(...a(p0, y0), ...a(p1, y0), ...a(p0, y1), ...a(p1, y0), ...a(p1, y1), ...a(p0, y1)); uv.push(u0, 0, u1, 0, u0, 1, u1, 0, u1, 1, u0, 1); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); dome.add(new THREE.Mesh(ge, mat)); };
    // メインビジョン
    { const W = 4096, H = 244, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
      x.fillStyle = '#060a14'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < W; i += 8) { x.fillStyle = 'rgba(255,255,255,0.025)'; x.fillRect(i, 0, 2, H); }   // LEDの粒っぽさ
      const g1 = x.createLinearGradient(1340, 0, 2756, 0); g1.addColorStop(0, '#3a1408'); g1.addColorStop(0.5, '#7a2a10'); g1.addColorStop(1, '#3a1408'); x.fillStyle = g1; x.fillRect(1340, 0, 1416, H);
      x.fillStyle = '#ffd36a'; x.fillRect(1340, 0, 10, H); x.fillRect(2746, 0, 10, H); x.fillRect(0, 0, W, 8); x.fillRect(0, H - 8, W, 8);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#fff4d0'; x.font = `900 188px ${FONT}`; x.fillText('やみぽドーム', 2048, H / 2 + 6);
      x.fillStyle = '#9fd0ff'; x.font = `900 150px ${FONT}`; x.fillText('DUO MISSION', 670, H / 2 + 6);
      x.fillStyle = '#ffe07a'; x.fillText('分岐点ダッシュ!!', 3426, H / 2 + 6);
      const half = 125.6 / 2 / (RS - 1.0);
      band(half, 24.5, 32.0, RS - 1.0, scr(cv)); band(half + 0.012, 24.0, 32.5, RS - 0.6, frameMat); }
    // センターの下の画面
    { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 230; const x = cv.getContext('2d'); x.fillStyle = '#060a14'; x.fillRect(0, 0, 1024, 230);
      x.strokeStyle = '#ffd36a'; x.lineWidth = 8; x.strokeRect(4, 4, 1016, 222); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ffffff'; x.font = `900 120px ${FONT}`; x.fillText('FINAL QUESTION', 512, 122);
      const half = 10 / (RS - 1.0); band(half, 19.6, 24.1, RS - 1.1, scr(cv)); }
    // リボンビジョン（外野フェンスの上の帯）
    { const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 96; const x = cv.getContext('2d'); x.fillStyle = '#081226'; x.fillRect(0, 0, 2048, 96);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 78px ${FONT}`;
      ['やみぽドーム', '★', 'DUO MISSION', '★'].forEach((s, i) => { x.fillStyle = i % 2 ? '#ff7a5a' : i ? '#9fd0ff' : '#ffd36a'; x.fillText(s, [330, 730, 1260, 1850][i], 52); });
      const mat = scr(cv); mat.map.wrapS = THREE.RepeatWrapping;
      // 広告の看板（簡易版・2026-12-13）：外野フェンスの下の部分に、絵1枚を貼るだけ。まんなかの1枚は「BULLPEN」の扉（ブルペンは扉だけの簡易版）
      const av = document.createElement('canvas'); av.width = 4096; av.height = 176; { const x = av.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle';
        const AD = [['DUO Live!!', '#16307a', '#ffffff'], ['雑炊杯', '#8a2a1a', '#ffe9b0'], ['BULLPEN', '#4a5058', '#e8eaee'], ['やみぽドーム', '#0f4a34', '#ffd36a'], ['DUO MISSION', '#3a1c6a', '#ffffff'], ['分岐点ダッシュ!!', '#7a5a10', '#fff4d0']], w = 4096 / AD.length;
        AD.forEach(([s, bg, fg], i) => { x.fillStyle = '#0f4a34'; x.fillRect(i * w, 0, w, 176); x.fillStyle = bg; x.fillRect(i * w + 14, 12, w - 28, 152); x.fillStyle = fg; x.font = `900 ${s.length > 7 ? 84 : 104}px ${FONT}`; x.fillText(s, i * w + w / 2, 94);
          if (s === 'BULLPEN') { x.strokeStyle = '#1c2026'; x.lineWidth = 6; x.strokeRect(i * w + 14, 12, w - 28, 152); x.beginPath(); x.moveTo(i * w + w / 2, 12); x.lineTo(i * w + w / 2, 40); x.moveTo(i * w + w / 2, 148); x.lineTo(i * w + w / 2, 164); x.stroke(); } }); }
      const at = new THREE.CanvasTexture(av); at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 8; at.wrapS = THREE.RepeatWrapping;
      const adMat = new THREE.MeshStandardMaterial({ map: at, roughness: 0.9, side: THREE.DoubleSide });
      for (const [bm, Y0, Y1, REP] of [[mat, 2.72, 4.0, 26.75], [adMat, 0.35, 2.65, 53.5]]) for (const sgn of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= 6000; k++) { const p = fenceC.getPoint(k / 6000); if (sgn * p.x <= 0) continue; const ph = Math.abs(Math.atan2(p.x, p.y - CBZ)); if (ph < 0.12 || ph > POLE_PHI - 0.02) continue; pts.push({ x: p.x, z: p.y, ph }); }
        pts.sort((a, b) => b.ph - a.ph);   // ポールのそばから、センターの方へ
        const pos = [], uv = [], L = 53.5; let d = 0;
        const P = (q, y) => { const dx = -q.x, dz = CBZ - q.z, n = Math.hypot(dx, dz); return [q.x + dx / n * 0.14, y, q.z + dz / n * 0.14]; };
        for (let i = 0; i + 1 < pts.length && d < L; i++) { const a = pts[i], b = pts[i + 1], d1 = d + Math.hypot(b.x - a.x, b.z - a.z), U = (dd) => (sgn > 0 ? dd : L - dd) / REP;
          const [A0, A1, B0, B1] = sgn > 0 ? [a, a, b, b] : [b, b, a, a], uA = sgn > 0 ? U(d) : U(d1), uB = sgn > 0 ? U(d1) : U(d);
          pos.push(...P(A0, Y0), ...P(B0, Y0), ...P(A1, Y1), ...P(B0, Y0), ...P(B1, Y1), ...P(A1, Y1)); uv.push(uA, 0, uB, 0, uA, 1, uB, 0, uB, 1, uA, 1); d = d1; }
        const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.computeVertexNormals(); dome.add(new THREE.Mesh(ge, bm));
      } }
  }
  // --- バックネット（簡易版・2026-12-13）：本塁の後ろに、うすい網の絵を貼った板1枚。?net=0 で外せる ---
  if (QS.get('net') !== '0') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.strokeStyle = 'rgba(210,220,235,0.9)'; x.lineWidth = 2; x.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(36 / 0.9, 15.6 / 0.9); t.anisotropy = 8;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(36, 15.6), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 1 })); net.position.set(0, 1.4 + 7.8, HPZ - 17.4); dome.add(net);
  }   // 柱は立てない（本塁の後ろからの引きの画で、手前に太く映りこんでしまうため）
  //     形（断面・入口の切れ目・取っ手の形）は前のまま。柄だけを貼りかえ（柄の乱数は専用。花火などの並びは変わらない）
  const pot = new THREE.Group(); pot.position.set(0, 0, CBZ); dome.add(pot);
  const L2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));
  const BODY = [[RIM, HW], [RIM + 4.5, 28], [RIM + 8, 21], [RIM + 8, 15], [RIM + 3.5, 8], [RIM - 1, 5.2], [RIM - 5, 3], [RIM - 14, 0]], ph0 = 3 * dPhi;
  const BS = [0]; for (let j = 1; j < BODY.length; j++) BS.push(BS[j - 1] + Math.hypot(BODY[j][0] - BODY[j - 1][0], BODY[j][1] - BODY[j - 1][1]));
  const BL = BS[BS.length - 1];   // 断面に沿った長さ(m)
  const W = 4096, H = 1024, CIRC = 2 * Math.PI * (RIM + 6), kx = W / CIRC, ky = H / BL, Y = (d) => H * (1 - d / BL);   // 絵の上＝鍋の底
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H; const x = bc.getContext('2d');
  x.fillStyle = '#1d5238'; x.fillRect(0, 0, W, H);                                   // 地：緑のうわぐすり（濃淡のむら）
  for (let i = 0; i < 1400; i++) { const u = prand() * W, d = prand() * BL; x.fillStyle = prand() < 0.5 ? 'rgba(60,140,95,0.10)' : 'rgba(8,30,20,0.12)'; x.fillRect(u, Y(d) - prand() * 60, 2 + prand() * 10, 20 + prand() * 120); }
  const dB = BL - 7.5; x.fillStyle = '#9a7a58'; x.fillRect(0, 0, W, Y(dB));          // 底：素焼き（うわぐすりのたれた境目）
  x.fillStyle = '#1d5238'; for (let u = 0; u < W; u += 10 + prand() * 30) { const h = (0.4 + prand() * 1.6) * ky, w = (0.6 + prand() * 1.4) * kx; x.beginPath(); x.ellipse(u, Y(dB), w, h, 0, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 2500; i++) { x.fillStyle = prand() < 0.5 ? 'rgba(60,40,24,0.25)' : 'rgba(200,170,130,0.2)'; x.fillRect(prand() * W, prand() * Y(dB + 0.8), 2, 2); }
  x.fillStyle = '#3e2414'; x.fillRect(0, Y(2.2), W, H - Y(2.2));                    // 口のふち：濃い茶
  x.fillStyle = '#d9ae4a'; x.fillRect(0, Y(3.4), W, 0.45 * ky); x.fillRect(0, Y(dB - 2.4), W, 0.45 * ky);   // 金の帯
  const NE = 34; for (let i = 0; i < NE; i++) { const u = (i + 0.5) / NE * CIRC, m = i % 2 ? -1 : 1, s = 1.75 + 0.3 * ((i * 7) % 3) / 2;   // 金の稲穂（向きを交互に一周）
    riceEar(x, kx, ky, u, Y(BL - 16 - (i % 3) * 1.0), s, m); if (i % 2 === 0) riceEar(x, kx, ky, u + 7 * m, Y(BL - 16.5), s * 0.75, m); }
  const btx = new THREE.CanvasTexture(bc); btx.colorSpace = THREE.SRGBColorSpace; btx.anisotropy = 8; btx.wrapS = THREE.RepeatWrapping;
  const potMat = new THREE.MeshStandardMaterial({ map: btx, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide });
  // 絵の位置：横は建物のまわりの角度、縦はふちからの長さ（形はそのままで、柄がゆがまず、入口の上もつながるように）
  const potUV = (geo, np, p0, pl) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setX(i, (p0 + uv.getX(i) * pl) / (2 * Math.PI)); uv.setY(i, BS[i % np] / BL); } return geo; };
  pot.add(new THREE.Mesh(potUV(new THREE.LatheGeometry(L2(BODY), 96, ph0, Math.PI * 2 - ph0 * 2), BODY.length, ph0, Math.PI * 2 - ph0 * 2), potMat));
  pot.add(new THREE.Mesh(potUV(new THREE.LatheGeometry(L2(BODY.slice(0, 6)), 4, -ph0, ph0 * 2), 6, -ph0, ph0 * 2), potMat));   // 入口の上をふさぐ
  const earMat = new THREE.MeshStandardMaterial({ color: 0x1d5238, roughness: 0.45 });   // 取っ手：胴と同じ緑
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), earMat); h.scale.set(14, 5.4, 22); h.position.set(s * (RIM + 13), 23, 0); pot.add(h); }
}
// 蓋：傾いた鍋の蓋（最初から最後まで傾いたまま・動かさない）
{
  const lid = new THREE.Group(); lid.position.set(0, HW, CBZ - LID_R); lid.rotation.x = -LID_TILT; dome.add(lid);
  // 土鍋の蓋：厚みのある焼き物。上はこんもり丸く、ふちは厚く丸め、下の面もふくらみに沿ってへこむ
  const hh = 38, K = LID_R / 90, LIDP = [];
  for (let k = 0; k <= 16; k++) { const r = 86 * K * k / 16; LIDP.push([r, 5 + (hh - 5) * Math.pow(1 - (r / (86 * K)) ** 2, 0.85)]); }   // 上の面（中心→ふち）
  LIDP.push([89 * K, 3.6], [90.6 * K, 1.2], [90.4 * K, -1.6], [88.2 * K, -3.6], [85 * K, -4]);                                          // 厚いふち
  for (let k = 0; k <= 12; k++) { const r = 82 * K * (1 - k / 12); LIDP.push([r, -3.4 + 24 * Math.pow(1 - (r / (82 * K)) ** 2, 0.85)]); }  // 下の面（ふち→中心）
  const NV = LIDP.length - 1, TOP = 16, LIP = 21, S = [0];   // 断面に沿った長さ（上の中心→ふち→下の中心）。絵の縦位置はこの長さで決める
  for (let j = 1; j <= NV; j++) S.push(S[j - 1] + Math.hypot(LIDP[j][0] - LIDP[j - 1][0], LIDP[j][1] - LIDP[j - 1][1]));
  const LT = S[NV], sAtR = (r) => { for (let j = 1; j <= TOP; j++) if (LIDP[j][0] >= r) return lerp(S[j - 1], S[j], (r - LIDP[j - 1][0]) / (LIDP[j][0] - LIDP[j - 1][0])); return S[TOP]; };
  const LW = 4096, LH = 2048, ky = LH / LT, Y = (s) => LH * (1 - s / LT);   // 絵の下＝蓋のてっぺん
  const c = document.createElement('canvas'); c.width = LW; c.height = LH; const g = c.getContext('2d');
  g.fillStyle = '#c9b48c'; g.fillRect(0, 0, LW, Y(S[LIP]));                                   // 下の面：前のまま生成り
  g.fillStyle = '#1d5238'; g.fillRect(0, Y(S[TOP]), LW, LH - Y(S[TOP]));                     // 上の面：緑のうわぐすり
  for (let i = 0; i < 1400; i++) { const u = prand() * LW, d = prand() * S[TOP]; g.fillStyle = prand() < 0.5 ? 'rgba(60,140,95,0.10)' : 'rgba(8,30,20,0.12)'; g.fillRect(u, Y(d) - prand() * 60, 2 + prand() * 10, 20 + prand() * 120); }
  g.fillStyle = '#3e2414'; g.fillRect(0, Y(S[LIP]), LW, Y(S[TOP]) - Y(S[LIP]));               // 厚いふち：胴の口と同じ濃い茶
  for (const [r, w] of [[104, 0.55], [58, 0.55], [21, 0.45]]) { g.fillStyle = '#d9ae4a'; g.fillRect(0, Y(sAtR(r)) - w * ky / 2, LW, w * ky); }   // 金の帯
  const RM = 88, CIRC = 2 * Math.PI * RM, kx = LW / CIRC, s0 = sAtR(101);                     // 金の稲穂の輪（根元はふち側、穂はつまみの方へ）
  for (let i = 0; i < 26; i++) { const u = (i + 0.5) / 26 * CIRC, m = i % 2 ? -1 : 1, s = 1.75 + 0.3 * ((i * 7) % 3) / 2;
    riceEar(g, kx, ky, u, Y(s0 - (i % 3) * 1.0), s, m); if (i % 2 === 0) riceEar(g, kx, ky, u + 7 * m, Y(s0 - 0.5), s * 0.75, m); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.wrapS = THREE.RepeatWrapping;
  const capGeo = new THREE.LatheGeometry(LIDP.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), 96);
  { const uv = capGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, S[i % (NV + 1)] / LT); }   // 縦の位置を断面に沿った長さに（形はそのまま）
  const cap = new THREE.Mesh(capGeo, new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide }));
  cap.position.set(0, 4, LID_R); lid.add(cap);
  if (KNOB) {   // つまみ：胴の取っ手と同じ緑に金の帯
    const km = new THREE.MeshStandardMaterial({ color: 0x1d5238, roughness: 0.45 }), kg = new THREE.MeshStandardMaterial({ color: 0xd9ae4a, roughness: 0.4, metalness: 0.4 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(9 * K, 12 * K, 8, 28), km); stem.position.set(0, 4 + hh + 2.6, LID_R); lid.add(stem);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(14 * K, 12.5 * K, 5.5, 28), km); top.position.set(0, 4 + hh + 8.6, LID_R); lid.add(top);
    const kband = new THREE.Mesh(new THREE.CylinderGeometry(13.62 * K, 13.2 * K, 1.3, 28, 1, true), kg); kband.position.set(0, 4 + hh + 9.0, LID_R); lid.add(kband);
  }
}
// 照明（6基。鍋のふちの上に立つ）
const BANK_PHI = [0.4, -0.4, 1.2, -1.2, 2.2, -2.2], banks = [];
{
  const hc = document.createElement('canvas'); hc.width = hc.height = 128; const hg = hc.getContext('2d'); const r = hg.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(235,245,255,0.75)'); r.addColorStop(0.5, 'rgba(200,225,255,0.18)'); r.addColorStop(1, 'rgba(180,210,255,0)'); hg.fillStyle = r; hg.fillRect(0, 0, 128, 128);
  const haloTex = new THREE.CanvasTexture(hc);
  BANK_PHI.forEach((phi) => {
    const g = new THREE.Group(); g.position.set(Math.sin(phi) * (RS + 3), HW, CBZ + Math.cos(phi) * (RS + 3)); g.rotation.y = phi + Math.PI; dome.add(g);
    for (const sx of [-6, 6]) { const pole = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10, 0.8), iron); pole.position.set(sx, 5, 0); g.add(pole); }
    const panel = new THREE.Mesh(new THREE.BoxGeometry(19, 7.4, 0.9), new THREE.MeshBasicMaterial({ color: 0x1a1d22 })); panel.position.set(0, 12, 0.6); panel.rotation.x = 0.3; g.add(panel);
    const lamps = [];
    for (let rr = 0; rr < 3; rr++) for (let cc = 0; cc < 8; cc++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.86, 12), new THREE.MeshBasicMaterial({ color: 0x2a2e35, toneMapped: false })); l.position.set(-7.7 + cc * 2.2, 9.8 + rr * 2.2, 1.14 + (rr - 1) * 0.68); l.rotation.x = 0.3; g.add(l); lamps.push(l); }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); halo.position.set(0, 12, 2.4); halo.scale.set(38, 24, 1); g.add(halo);
    banks.push({ lamps, halo });
  });
}

// ---------- cart with two directors ----------
function directorTexture(label, shade) {
  { const im = window.S2_DIR && window.S2_DIR[label.endsWith('1') ? 0 : 1];   // 操作ページで選んだ立ち絵（下をそろえて枠に収める）
    if (im) { const c = document.createElement('canvas'); c.width = 512; c.height = 800; const k = Math.min(512 / im.width, 800 / im.height), w = im.width * k, h = im.height * k; c.getContext('2d').drawImage(im, (512 - w) / 2, 800 - h, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; } }
  const c = document.createElement('canvas'); c.width = 256; c.height = 400; const g = c.getContext('2d');
  g.fillStyle = shade; g.beginPath(); g.arc(128, 120, 92, Math.PI, 0); g.lineTo(220, 380); g.quadraticCurveTo(220, 396, 204, 396); g.lineTo(52, 396); g.quadraticCurveTo(36, 396, 36, 380); g.lineTo(36, 120); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(label, 128, 230); g.font = 'bold 24px sans-serif'; g.fillText('（ダミー）', 128, 268);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildOpenCart(cart, woodMat, ironMat) {
  const inner = new THREE.MeshStandardMaterial({ color: 0x4a2f1a, roughness: 0.95, side: THREE.DoubleSide });
  const plank = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 1 });
  const Hh = 0.78, Y0 = 0.42, T = 0.07, LEAN = 0.14;
  const wall = (w, d, x, z, rx, rz) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, Hh, d), woodMat); m.position.y = Hh / 2; g.add(m);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w > d ? w - 0.02 : d - 0.02, Hh - 0.02), inner);
    if (w > d) { f.position.set(0, Hh / 2, -Math.sign(z) * (d / 2 + 0.002)); if (z > 0) f.rotation.y = Math.PI; }
    else { f.rotation.y = Math.PI / 2; f.position.set(-Math.sign(x) * (w / 2 + 0.002), Hh / 2, 0); if (x < 0) f.rotation.y = -Math.PI / 2; }
    g.add(f);
    for (let i = 1; i < 4; i++) {
      const y = Hh * i / 4, s1 = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w + 0.01 : d + 0.01, 0.018, 0.004), plank);
      if (w > d) s1.position.set(0, y, Math.sign(z) * (d / 2 + 0.003)); else { s1.rotation.y = Math.PI / 2; s1.position.set(Math.sign(x) * (w / 2 + 0.003), y, 0); }
      g.add(s1); const s2 = s1.clone(); if (w > d) s2.position.z = -Math.sign(z) * (d / 2 + 0.004); else s2.position.x = -Math.sign(x) * (w / 2 + 0.004); g.add(s2);
    }
    g.position.set(x, Y0, z); g.rotation.set(rx, 0, rz); return g;
  };
  cart.add(wall(1.86, T, 0, 0.6, -LEAN, 0), wall(1.86, T, 0, -0.6, LEAN, 0), wall(T, 1.26, 0.86, 0, 0, -LEAN), wall(T, 1.26, -0.86, 0, 0, LEAN));
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 1.22), inner); floor.position.y = Y0 + 0.04; cart.add(floor);
  const yTop = Y0 + Hh * Math.cos(LEAN), out = Hh * Math.sin(LEAN);
  [[1.86 + 2 * out, 0.07, 0.07, 0, 0.6 + out], [1.86 + 2 * out, 0.07, 0.07, 0, -0.6 - out], [0.07, 0.07, 1.26 + 2 * out, 0.86 + out, 0], [0.07, 0.07, 1.26 + 2 * out, -0.86 - out, 0]]
    .forEach(([w, h, d, x, z]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ironMat); b.position.set(x, yTop, z); cart.add(b); });
  [0.58, 0.88].forEach(y => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, 0.03), ironMat); b.position.set(0, y, 0.64 + (y - Y0) * Math.tan(LEAN)); b.rotation.x = -LEAN; cart.add(b); const c = b.clone(); c.position.z *= -1; c.rotation.x = LEAN; cart.add(c); });
  [[0.88, 0.62], [-0.88, 0.62], [0.88, -0.62], [-0.88, -0.62]].forEach(([x, z]) => { const k = new THREE.Mesh(new THREE.BoxGeometry(0.1, Hh, 0.1), ironMat); k.position.set(x * (1 + out / 1.5), Y0 + Hh / 2, z * (1 + out / 1.5)); cart.add(k); });
  for (let i = 0; i < 9; i++) {
    const r = 0.06 + ((i * 37) % 7) * 0.012;
    const o = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), new THREE.MeshStandardMaterial({ color: i % 3 ? 0x6b5a4a : 0xc9a24a, roughness: i % 3 ? 1 : 0.4, metalness: i % 3 ? 0 : 0.6, flatShading: true }));
    const cx = i % 2 ? 0.62 : -0.62, cz = i % 4 < 2 ? 0.42 : -0.42; o.position.set(cx + ((i * 13) % 5 - 2) * 0.05, Y0 + 0.1 + r * 0.6, cz + ((i * 7) % 5 - 2) * 0.04); o.rotation.set(i, i * 2, i * 3); cart.add(o);
  }
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.1), ironMat); chassis.position.y = 0.36; cart.add(chassis);
  [-0.62, 0.62].forEach(x => [-0.42, 0.42].forEach(z => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 16), ironMat); w.rotation.z = Math.PI / 2; w.position.set(x, 0.24, z); cart.add(w); }));
}
const cart = new THREE.Group();
{
  buildOpenCart(cart, woodMat, iron);
  const mk = (label, shade) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.03), new THREE.MeshBasicMaterial({ map: directorTexture(label, shade), transparent: true, alphaTest: 0.5, color: 0xd8d2cc, side: THREE.DoubleSide })); d.geometry.translate(0, 0.515, 0); d.scale.setScalar(1.4); return d; };
  const d1 = mk('監督1', '#4a5258'), d2 = mk('監督2', '#5f686e');
  d1.position.set(-0.36, 0.5, 0.06); d2.position.set(0.36, 0.5, 0.0); cart.add(d1, d2);
  const cl = new THREE.PointLight(0xffc080, 5, 8, 1.6); cl.position.set(0, 1.7, -0.9); cart.add(cl);
  scene.add(cart);
}

// ---------- particles ----------
const dustTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(170,140,105,0.85)'); r.addColorStop(0.5, 'rgba(150,122,92,0.38)'); r.addColorStop(1, 'rgba(140,112,84,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const sparkTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const starTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 10); r.addColorStop(0, 'rgba(255,255,235,1)'); r.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[30, 2.2], [2.2, 30]]) { const lg = g.createRadialGradient(32, 32, 0, 32, 32, 30); lg.addColorStop(0, 'rgba(255,240,190,1)'); lg.addColorStop(1, 'rgba(255,190,60,0)'); g.fillStyle = lg; g.fillRect(32 - w, 32 - h, w * 2, h * 2); } return new THREE.CanvasTexture(c); })();
const goldSparks = [];
for (let i = 0; i < 40; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xffc84a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false })); sp.userData = { dir: V((rand() - 0.5) * 3, 0.6 + rand() * 1.2, (rand() - 0.5) * 3), delay: rand() * 0.5, size: 0.14 + rand() * 0.22, ph: rand() * 6.28 }; scene.add(sp); goldSparks.push(sp); }
const wheelSparks = [];
for (let i = 0; i < 30; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xffb050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); sp.userData = { off: rand(), side: i % 2 ? 0.62 : -0.62, vx: (rand() - 0.5) * 2.4, vy: 1.2 + rand() * 2.2, vz: 1 + rand() * 3, size: 0.1 + rand() * 0.14 }; scene.add(sp); wheelSparks.push(sp); }
// speed lines
const speedCv = document.createElement('canvas'); speedCv.width = 1920; speedCv.height = 1080;
Object.assign(speedCv.style, { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', pointerEvents: 'none' });
glBox.appendChild(speedCv);
// 画を切り替えるときの暗転（夜空の色）
const cutFade = document.createElement('div');
Object.assign(cutFade.style, { position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px', background: '#050818', opacity: '0', pointerEvents: 'none' });
glBox.appendChild(cutFade);
const speedCtx = speedCv.getContext('2d');
const SPEED_LINES = Array.from({ length: 90 }, () => ({ a: rand() * Math.PI * 2, ph: rand(), w: 1 + rand() * 2.5, sp: 0.8 + rand() * 0.6 }));
function drawSpeedLines(time, amt) {
  speedCtx.clearRect(0, 0, 1920, 1080); amt = clamp01((amt - 0.45) / 0.55); if (amt <= 0.02) return;
  const cx = 960, cy = 470;
  for (const L of SPEED_LINES) { const q = (time * 1.9 * L.sp + L.ph) % 1, r0 = 460 + q * 900, len = 90 + q * 320;
    speedCtx.strokeStyle = `rgba(225,236,255,${(0.05 + q * 0.26) * amt})`; speedCtx.lineWidth = L.w * (0.6 + q); speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(L.a) * r0, cy + Math.sin(L.a) * r0 * 0.62); speedCtx.lineTo(cx + Math.cos(L.a) * (r0 + len), cy + Math.sin(L.a) * (r0 + len) * 0.62); speedCtx.stroke(); }
}

// ---------- motion ----------
const CRUISE_V = 7, V_J = 24, DASH_V = 40;
const LOOP_A = 56, wrapZ = (z) => LOOP_A + (((z - LOOP_A) % SH_P) + SH_P) % SH_P;
let REAL = 0;
const cruiseZ = (real) => wrapZ(70 - CRUISE_V * real);
const goS = () => 20 - (window.WALL != null && window.__cruiseZ != null ? window.__cruiseZ : cruiseZ(T_GO));
// 線路の上の位置（道のり s）。判定の地点までは正解も不正解も同じ
function sOf(t) {
  if (t < T_OUT) return herm(t, T_GO, goS(), CRUISE_V, T_OUT, S_OUT0 + 2, 11);     // 加速してトンネルを飛び出す
  if (t < T_J) return herm(t, T_OUT, S_OUT0 + 2, 11, T_J, S_J, V_J);                 // 木組みの坂をゆっくり上って、判定の地点へ
  if (t < T_GATE) return herm(t, T_J, S_J, V_J, T_GATE, S_GATE, 34);
  return herm(t, T_GATE, S_GATE, 34, T_RAILEND, S_END, 16);
}
const END_P = frameAt(mainF, S_END).P;                  // 線路の終わり（z = -306）
// すべって止まる：半回転しながらマウンドへ（止まったとき、見上げる方＝蓋のすき間の方を向く）
function slidePose(t, t0, z0, x0 = 0) {
  const D = z0 - ZD, d = herm(t, t0, 0, 16, T_STOP, D, 0), k = clamp01(d / D);
  const x = (x0 * (1 - ease(k)) + 1.8 * Math.sin(Math.PI * k)) * PICK, z = z0 - d;
  return { pos: V(x, moundY(x, z), z), yaw: Math.PI * ease(k) * PICK, roll: 0.1 * Math.sin(Math.PI * k) * PICK, k };
}
// 不正解：空を飛ぶ道すじ
const J_P = frameAt(mainF, S_J).P, LAND_X = 9, BOUNCE_X = 8;   // 不正解は線路の横の芝に着地する
const flyC = new THREE.CatmullRomCurve3([J_P, V(PICK * 6.2, 70, -90), V(PICK * 3.5, 88, -150), V(PICK * 1, 96, -215), V(0, 92, -275), V(0, 74, -332), V(PICK * 3, 50, -368), V(PICK * 7, 18, -400), V(PICK * LAND_X, 0.2, -418)], false, 'centripetal');
const flyU = (t) => { const k = clamp01((t - T_J) / (T_LAND - T_J)); return clamp01(k + 0.055 * Math.sin(2 * Math.PI * k)); };
const LAND_Z = -418, BOUNCE_Z = -430;   // センターの芝に着地（マウンドの62m先）
// 画像は同じフォルダの s2_fail.png を差し替える（?img=ファイル名 でも変えられる）。高さは ?imgh=（メートル、初期値 64）
const IMG_U = 0.6, IMG_H = QS.get('imgh') ? +QS.get('imgh') : 64;
let T_IMG = T_LAND; for (let x = T_J; x < T_LAND; x += 0.01) if (flyU(x) >= IMG_U) { T_IMG = x; break; }
let failImg = null;
if (!OK && QS.get('img')) {
  const tex = await new Promise((res) => new THREE.TextureLoader().load(QS.get('img'), res, undefined, () => res(null)));
  if (tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    const asp = tex.image.width / tex.image.height;
    failImg = new THREE.Mesh(new THREE.PlaneGeometry(IMG_H * asp, IMG_H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0 }));
    const p = flyC.getPointAt(IMG_U), q = flyC.getPointAt(IMG_U - 0.05);
    failImg.position.copy(p); failImg.lookAt(q); failImg.visible = false; scene.add(failImg);
  }
}

function applyPose(o, f) { o.quaternion.setFromRotationMatrix(basis(f)); o.position.copy(f.P); }
function rattle(o, time, amt) {
  o.position.y += (Math.abs(Math.sin(time * 23)) * 0.06 + Math.abs(Math.sin(time * 37 + 1)) * 0.03) * amt;
  o.rotateZ((Math.sin(time * 17) * 0.03 + Math.sin(time * 29) * 0.015) * amt); o.rotateX(Math.sin(time * 13) * 0.02 * amt);
}
// カートの状態（t だけで決まる）
function cartState(t) {
  if (t < T_GO) { const z = cruiseZ(REAL); window.__cruiseZ = z; return { f: frameAt(mainF, 20 - z), speed: CRUISE_V, rat: 0.45, phase: 'cruise' }; }
  if (OK || t < T_J) {
    if (t < T_RAILEND) { const s = sOf(t), v = Math.abs(sOf(t + 0.01) - sOf(t - 0.01)) / 0.02; return { f: frameAt(mainF, s), s, speed: v, rat: clamp01(v / 16), phase: t < T_J ? 'climb' : s < S_GATE ? 'coaster' : 'field' }; }
    const sp = slidePose(t, T_RAILEND, END_P.z); return { slide: sp, speed: t < T_STOP ? 16 * (1 - sp.k) : 0, phase: t < T_STOP ? 'slide' : 'stop' };
  }
  if (t < T_LAND) { const u = flyU(t), P = flyC.getPointAt(u), F = flyC.getTangentAt(u).normalize(); const R = new THREE.Vector3().crossVectors(F, UP).normalize(), U = new THREE.Vector3().crossVectors(R, F).normalize(); const b = 0.22 * Math.sin((t - T_J) * 1.9) + 0.06 * Math.sin((t - T_J) * 5.3);
    return { f: { P, F, R: R.clone().multiplyScalar(Math.cos(b)).addScaledVector(U, -Math.sin(b)), U: U.clone().multiplyScalar(Math.cos(b)).addScaledVector(R, Math.sin(b)) }, speed: 34, rat: 0, phase: 'fly' }; }
  if (t < T_BOUNCE) { const k = (t - T_LAND) / (T_BOUNCE - T_LAND); return { hop: { pos: V(PICK * lerp(LAND_X, BOUNCE_X, k), 1.5 * Math.sin(Math.PI * k), lerp(LAND_Z, BOUNCE_Z, k)), pitch: 0.28 * (1 - k) * Math.cos(Math.PI * k) }, speed: 16, phase: 'hop' }; }
  const sp = slidePose(t, T_BOUNCE, BOUNCE_Z, BOUNCE_X); return { slide: sp, speed: t < T_STOP ? 16 * (1 - sp.k) : 0, phase: t < T_STOP ? 'slide' : 'stop' };
}
function placeCart(st) {
  if (st.f) { applyPose(cart, st.f); if (st.rat) rattle(cart, REAL, st.rat); }
  else if (st.hop) { cart.position.copy(st.hop.pos); cart.rotation.set(st.hop.pitch, 0, 0); }
  else { cart.position.copy(st.slide.pos); cart.rotation.set(0, st.slide.yaw, st.slide.roll); }
}
// すべるときの土けむり（あらかじめ道すじに並べておく）
const dustPuffs = [];
{
  const add = (t0, pos, big) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0x6a5a4c, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { t0, pos, vel: V((rand() - 0.5) * 2.6, 0.5 + rand() * 1.6, (rand() - 0.5) * 2.6 + 1.2), big, life: 1.3 + rand() * 0.7 }; scene.add(s); dustPuffs.push(s); };
  const t0 = OK ? T_RAILEND : T_BOUNCE, z0 = OK ? END_P.z : BOUNCE_Z;
  for (let i = 0; i < 46; i++) { const te = lerp(t0, T_STOP - 0.05, i / 46), p = slidePose(te, t0, z0, OK ? 0 : BOUNCE_X).pos; add(te, p.clone().add(V((rand() - 0.5) * 1.6, 0.25, (rand() - 0.5) * 1.2)), 1); }
  if (!OK) for (let i = 0; i < 16; i++) add(T_LAND + rand() * 0.08, V(PICK * LAND_X + (rand() - 0.5) * 2.4, 0.3, LAND_Z + (rand() - 0.5) * 2), 1.8);
}

// ---------- fireworks ----------
const FW_PLANE_UP = V(0, Math.cos(0.44), -Math.sin(0.44));   // 見上げる向きにほぼ正面を向ける
const fib = (n) => { const a = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.399963; a.push(V(Math.cos(th) * r, y, Math.sin(th) * r)); } return a; };
function ballPattern() {   // 野球のボール：白い輪かく＋赤いぬい目
  const pts = [];
  for (let i = 0; i < 84; i++) { const a = i / 84 * Math.PI * 2; pts.push({ x: Math.cos(a), y: Math.sin(a), c: [1, 1, 1] }); }
  for (const sg of [-1, 1]) for (let i = 0; i <= 26; i++) { const a = lerp(-0.92, 0.92, i / 26), x = sg * (1.42 - 0.98 * Math.cos(a)), y = 0.98 * Math.sin(a) * 0.98; if (x * x + y * y < 0.93) { pts.push({ x, y, c: [1, 0.16, 0.14] }); if (i % 2 === 0) { const nx = sg * Math.cos(a), ny = -Math.sin(a) * sg * sg; pts.push({ x: x - nx * 0.1, y: y + ny * 0.0 + 0.0, c: [1, 0.3, 0.26] }); } } }
  for (let i = 0; i < 46; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 0.9; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, c: [0.55, 0.57, 0.62] }); }
  return pts;
}
function glovePattern() {  // グラブ（2026-12-13 作り直し）：ずんぐりした革の形。指のあいだは浅い切れこみ＋ぬい目、親指とのあいだに網、ポケットに白いボール
  const pts = [], LEATHER = [1, 0.6, 0.2], LACE = [1, 0.86, 0.5];
  const out = [[-0.38, -1.0], [0.30, -1.0], [0.52, -0.72], [0.70, -0.40], [1.02, -0.12], [1.12, 0.28], [0.98, 0.52], [0.80, 0.46], [0.56, 0.78], [0.50, 0.98], [0.36, 1.08], [0.22, 0.98], [0.17, 0.86], [0.10, 1.10], [-0.04, 1.16], [-0.18, 1.08], [-0.23, 0.92], [-0.32, 1.06], [-0.46, 1.06], [-0.56, 0.94], [-0.60, 0.78], [-0.70, 0.84], [-0.84, 0.76], [-0.90, 0.58], [-0.94, 0.2], [-0.90, -0.25], [-0.74, -0.66], [-0.52, -0.92]];
  const c = new THREE.CatmullRomCurve3(out.map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.4);
  for (let i = 0; i < 170; i++) { const p = c.getPointAt(i / 170); pts.push({ x: p.x, y: p.y, c: LEATHER }); }
  const line = (x0, y0, x1, y1, n, col) => { for (let i = 0; i <= n; i++) pts.push({ x: lerp(x0, x1, i / n), y: lerp(y0, y1, i / n), c: col }); };
  line(0.17, 0.80, 0.12, 0.36, 5, LEATHER); line(-0.23, 0.86, -0.20, 0.40, 5, LEATHER); line(-0.60, 0.72, -0.50, 0.32, 5, LEATHER);   // 指のあいだのぬい目
  { const A = [0.56, 0.78], B = [0.80, 0.46], C = [0.66, 0.10], D = [0.44, 0.36], L = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];   // 親指とのあいだの網（格子）
    for (const k of [0.3, 0.65]) { const p = L(A, D, k), q = L(B, C, k); line(p[0], p[1], q[0], q[1], 5, LACE); const r = L(A, B, k), s = L(D, C, k); line(r[0], r[1], s[0], s[1], 6, LACE); }
    line(D[0], D[1], C[0], C[1], 5, LEATHER); }
  line(-0.46, -0.80, 0.38, -0.80, 9, LACE);   // 手首のベルト
  const bx = -0.14, by = -0.12, br = 0.30;   // ポケットのボール
  for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; pts.push({ x: bx + Math.cos(a) * br, y: by + Math.sin(a) * br, c: [1, 1, 1] }); }
  for (const sg of [-1, 1]) for (let i = 0; i <= 8; i++) { const a = lerp(-0.8, 0.8, i / 8), x = sg * (1.42 - 0.98 * Math.cos(a)), y = 0.96 * Math.sin(a); if (x * x + y * y < 0.9) pts.push({ x: bx + x * br, y: by + y * br, c: [1, 0.2, 0.16] }); }
  for (let i = 0; i < 10; i++) { const a = rand() * 6.283, r = Math.sqrt(rand()) * 0.8; pts.push({ x: bx + Math.cos(a) * r * br, y: by + Math.sin(a) * r * br, c: [0.8, 0.8, 0.84] }); }
  return pts;
}
function glovePatternOld() {  // （前の形。使っていない）グラブ：指4本＋親指＋あみ
  const out = [[-0.5, -1.0], [0.42, -1.0], [0.62, -0.62], [0.9, -0.38], [1.06, -0.02], [0.96, 0.3], [0.76, 0.3], [0.66, 0.06], [0.56, 0.2], [0.6, 0.72], [0.48, 0.96], [0.3, 0.9], [0.24, 0.5], [0.2, 0.92], [0.06, 1.06], [-0.1, 0.94], [-0.12, 0.52], [-0.2, 0.9], [-0.36, 0.98], [-0.5, 0.84], [-0.48, 0.42], [-0.58, 0.68], [-0.74, 0.72], [-0.86, 0.54], [-0.8, 0.1], [-0.84, -0.42], [-0.7, -0.8]];
  const c = new THREE.CatmullRomCurve3(out.map(([x, y]) => V(x, y, 0)), true, 'catmullrom', 0.5), pts = [];
  for (let i = 0; i < 150; i++) { const p = c.getPointAt(i / 150); pts.push({ x: p.x, y: p.y - 0.02, c: [1, 0.62, 0.2] }); }
  for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push({ x: lerp(0.62, 0.78, k), y: lerp(0.1, 0.28, k) + 0.0, c: [1, 0.85, 0.5] }); }                 // あみ
  for (let i = 0; i <= 16; i++) { const a = lerp(3.5, 5.9, i / 16); pts.push({ x: 0.02 + 0.42 * Math.cos(a), y: -0.2 + 0.34 * Math.sin(a), c: [1, 0.8, 0.45] }); }   // ポケット
  for (let i = 0; i <= 8; i++) pts.push({ x: lerp(-0.5, 0.42, i / 8), y: -0.82, c: [1, 0.85, 0.5] });                                                  // 手首のベルト
  return pts;
}
function batPattern() {   // バット（2026-12-13）：ななめに立てた木のバット。グリップエンド・細い持ち手（テープ巻き）・太い先
  const pts = [], WOOD = [1, 0.78, 0.36], TAPE = [1, 1, 1], ax = [0.62, 0.78], nx = [-0.78, 0.62], LEN = 2.5;   // ax：軸の向き、nx：太さの向き
  const w = (s) => s < 0.035 ? 0.1 : s < 0.42 ? 0.045 : s < 0.74 ? lerp(0.045, 0.135, ease((s - 0.42) / 0.32)) : 0.135;
  const P = (s, k) => ({ x: ax[0] * (s - 0.5) * LEN + nx[0] * k, y: ax[1] * (s - 0.5) * LEN + nx[1] * k });
  for (let i = 0; i <= 74; i++) { const s = i / 74; for (const sg of [-1, 1]) pts.push({ ...P(s, sg * w(s)), c: WOOD }); }
  for (let i = 0; i <= 6; i++) { const k = lerp(-0.1, 0.1, i / 6); pts.push({ ...P(-0.004, k), c: WOOD }); }                                   // グリップエンド
  for (let i = 0; i <= 8; i++) { const a = lerp(-Math.PI / 2, Math.PI / 2, i / 8); pts.push({ ...P(1 + 0.05 * Math.cos(a), 0.135 * Math.sin(a)), c: WOOD }); }   // 先の丸み
  for (let j = 0; j < 7; j++) { const s = 0.07 + j * 0.045; for (let i = 0; i <= 2; i++) pts.push({ ...P(s + (i - 1) * 0.012, lerp(-0.04, 0.04, i / 2)), c: TAPE }); }   // テープ巻き
  for (let i = 0; i <= 9; i++) pts.push({ ...P(lerp(0.78, 0.94, i / 9), 0.06), c: [1, 0.95, 0.75] });                                           // つや
  return pts;
}
const FWS = [];
function addFW(t0, kind, x, y, R, color, ext = false) {   // ext：ドームの外から見る花火（ドームの真上あたり）
  const c = V(x, y, ext ? ZD + CBZ - 60 : ZD + 330), col = new THREE.Color(color);
  let pat;
  if (kind === 'round') pat = fib(240).map((d, i) => ({ d, c: i % 9 === 0 ? [1, 1, 1] : [col.r, col.g, col.b] }));
  else if (kind === 'sad') pat = fib(22).map((d) => ({ d, c: [col.r, col.g, col.b] }));   // しょぼい花火：火の粉がちょっとだけ
  else pat = (kind === 'ball' ? ballPattern() : kind === 'bat' ? batPattern() : glovePattern()).map(p => ({ d: V(p.x, 0, 0).addScaledVector(ext ? UP : FW_PLANE_UP, p.y), c: p.c }));
  const n = pat.length + 1, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: (kind === 'sad' ? 6.4 : kind === 'round' ? 5.6 : 6.4) * (ext ? 1.6 : 1), map: sparkTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  FWS.push({ t0, kind, c, R, pat, pts, col, tw: pat.map(() => rand() * 6.28), rise: kind === 'sad' ? 2.4 : 0.9 });
}
if (!OK) addFW(T_FW + 2.9, 'sad', 0, 150, 18, 0xf0a060);
else {
  let t = T_FW;
  addFW(t + 0.9, 'round', -74, 150, 50, 0xffc04a);
  addFW(t + 2.0, 'round', 76, 158, 52, 0xff5a6a);
  addFW(t + 2.9, 'round', 2, 184, 58, 0x6ad0ff);
  addFW(t + 4.6, 'ball', -50, 160, 58, 0xffffff);
  addFW(t + 6.8, 'bat', 56, 152, 52, 0xffc860);
  // ここからはドームの外から見る（カメラが蓋のすき間から外へ抜ける）
  addFW(t + 10.5, 'round', -140, 214, 62, 0x8affa0, true);
  addFW(t + 10.9, 'round', 142, 220, 62, 0xff8ad8, true);
  addFW(t + 11.3, 'round', 0, 286, 68, 0xffe07a, true);
  addFW(t + 12.0, 'ball', -78, 226, 74, 0xffffff, true);
  glovePattern().forEach(() => rand());
  addFW(t + 12.7, 'round', -196, 186, 48, 0xffc04a, true);
  addFW(t + 12.9, 'round', 196, 188, 48, 0x6ad0ff, true);
}
function drawFireworks(t) {
  let glow = 0, gr = 0, gg = 0, gb = 0;
  for (const fw of FWS) {
    const a = t - fw.t0, sad = fw.kind === 'sad', shaped = fw.kind !== 'round' && !sad, total = sad ? 1.5 : shaped ? 3.1 : 2.5;
    if (a < -fw.rise || a > total) { fw.pts.visible = false; continue; }
    fw.pts.visible = true;
    const pos = fw.pts.geometry.attributes.position, col = fw.pts.geometry.attributes.color;
    if (a < 0 && sad) {   // ひゅるる……：ふらふらしながら、だんだん勢いがなくなる
      const k = 1 + a / fw.rise, e = 1 - Math.pow(1 - k, 2.2), y = fw.c.y - 120 * (1 - e), wob = Math.sin(k * 26) * (2 + 7 * k), dim = 0.75 - 0.35 * k;
      for (let i = 0; i < pos.count; i++) { pos.setXYZ(i, fw.c.x + wob - Math.sin((k - i * 0.012) * 26) * 0 + (i % 10) * 0.0, y - (i % 10) * 0.7, fw.c.z); const b = i < 10 ? (1 - (i % 10) / 10) * dim : 0; col.setXYZ(i, b, b * 0.8, b * 0.55); }
      fw.pts.material.opacity = 1;
    } else if (sad) {     // ぽすっ：小さくひらいて、すぐしおれて落ちる
      const ex = 1 - Math.pow(1 - clamp01(a / 0.3), 2), fade = 1 - clamp01((a - 0.35) / 0.9), wob = Math.sin(26) * 9;
      for (let i = 0; i < fw.pat.length; i++) { const d = fw.pat[i].d, r = fw.R * ex * (0.6 + 0.4 * Math.sin(fw.tw[i] * 3)); pos.setXYZ(i + 1, fw.c.x + wob + d.x * r, fw.c.y + d.y * r * 0.7 - 16 * a * a, fw.c.z + d.z * r); const b = fade * (0.55 + 0.25 * Math.sin(a * 30 + fw.tw[i])); col.setXYZ(i + 1, fw.pat[i].c[0] * b, fw.pat[i].c[1] * b, fw.pat[i].c[2] * b); }
      pos.setXYZ(0, fw.c.x + wob, fw.c.y, fw.c.z); const cb = Math.max(0, 0.6 - a / 0.2); col.setXYZ(0, cb, cb, cb);
      fw.pts.material.opacity = 1; glow += 0.04 * fade; gr += fw.col.r * fade; gg += fw.col.g * fade; gb += fw.col.b * fade;
    } else if (a < 0) {   // 打ち上がる光
      const k = 1 + a / 0.9, y = fw.c.y - 120 * (1 - k) * (1 - k * 0.2);
      for (let i = 0; i < pos.count; i++) { pos.setXYZ(i, fw.c.x + Math.sin(k * 9 + i) * 0.5 * (i ? 1 : 0), y - (i % 14) * 0.9, fw.c.z); const b = i < 14 ? (1 - (i % 14) / 14) * 0.9 : 0; col.setXYZ(i, b, b * 0.85, b * 0.6); }
      fw.pts.material.opacity = 1;
    } else {
      const ex = shaped ? 1 - Math.pow(1 - clamp01(a / 0.45), 3) : 1 - Math.pow(1 - clamp01(a / 1.1), 3);
      const fadeStart = shaped ? 2.0 : 1.25, fade = 1 - clamp01((a - fadeStart) / (total - fadeStart));
      const droop = shaped ? Math.max(0, a - 1.6) : a, gy = shaped ? 4.5 * droop * droop : 5.5 * droop * droop;
      for (let i = 0; i < fw.pat.length; i++) {
        const p = fw.pat[i], d = p.d, r = fw.R * ex * (shaped ? 1 : 0.86 + 0.14 * Math.sin(fw.tw[i] * 3));
        pos.setXYZ(i + 1, fw.c.x + d.x * r, fw.c.y + d.y * r - gy, fw.c.z + d.z * r);
        const twk = 0.72 + 0.28 * Math.sin(a * 22 + fw.tw[i]), flash = a < 0.18 ? 1.6 : 1, b = fade * twk * flash;
        col.setXYZ(i + 1, p.c[0] * b, p.c[1] * b, p.c[2] * b);
      }
      pos.setXYZ(0, fw.c.x, fw.c.y, fw.c.z); const cb = Math.max(0, 1 - a / 0.25); col.setXYZ(0, cb, cb, cb);
      fw.pts.material.opacity = 1;
      const gk = Math.max(0, 1 - a / 1.6) * fade; glow += gk * 0.5; gr += fw.col.r * gk; gg += fw.col.g * gk; gb += fw.col.b * gk;
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
  fwLight.intensity = Math.min(0.9, glow);
  if (glow > 0) { const m = Math.max(gr, gg, gb, 0.001); fwLight.color.setRGB(gr / m, gg / m, gb / m); }
}

// ---------- camera ----------
function chase(f, back, up, ahead, rollK) {
  const mu = UP.clone().lerp(f.U, 0.55).normalize();
  return { pos: f.P.clone().addScaledVector(f.F, -back).addScaledVector(mu, up), look: f.P.clone().addScaledVector(f.F, ahead).addScaledVector(UP, 0.72), up: UP.clone().lerp(f.U, rollK).normalize() };
}
const STOP_CAM = { pos: V(3.0 * -PICK, 1.5, ZD - 7.6), look: V(0, 1.25, ZD), fov: 40 };
const WIDE_CAM = { pos: V(0, 12, ZD - 54), look: V(0, 20, ZD + 90), fov: 58 };   // 本塁の後ろの1階席から
const MOUND_CAM = { pos: V(2.8 * -PICK, 1.0, ZD - 8.0), look: V(0, 62, ZD + 125), fov: 52 };
const mix = (A, B, k) => ({ pos: A.pos.clone().lerp(B.pos, k), look: A.look.clone().lerp(B.look, k), fov: lerp(A.fov, B.fov, k) });
// 花火のあと：外からドーム全体を見る画（2026-12-13 作り直し。すき間を飛び抜けてふり返る動きはやめ、暗転をはさんで切り替える。カメラはゆっくり引くだけ）
const EXT_POS = V(40 * -PICK, 124, ZD + CBZ + 396);
function extCam(t) {
  const back = 14 * (1 - Math.exp(-(t - T_CUT) / 6));
  return { pos: EXT_POS.clone().add(V(0, back * 0.25, back)), look: V(0, 142, ZD + CBZ - 30), fov: 50 };
}
function setCam(c, shake) {
  camera.up.copy(c.up || UP);
  camera.position.set(c.pos.x + Math.sin(REAL * 71) * shake, c.pos.y + Math.cos(REAL * 93) * shake, c.pos.z);
  camera.lookAt(c.look);
  if (Math.abs(camera.fov - c.fov) > 0.01) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
}

// ---------- per-frame entry ----------
window.renderAt = function (real) {
  REAL = window.WALL != null ? window.WALL : real;
  const t = window.HOLD_SEQ != null ? window.HOLD_SEQ : real;
  const st = cartState(t);
  if (window.S2_RATE != null && window.S2_RATE < 1) { st.speed *= window.S2_RATE; if (st.rat) st.rat = st.rat * window.S2_RATE + 0.12 * (1 - window.S2_RATE); }
  window.CART_SPEED = /cruise|climb|coaster|field|road|emerge/.test(st.phase) ? st.speed : 0;
  placeCart(st);
  cart.visible = true;
  const sp01 = clamp01(st.speed / DASH_V);
  let cam, shake = 0.045 * sp01;

  // --- camera ---
  if (st.phase === 'cruise' || st.phase === 'climb' || st.phase === 'coaster' || st.phase === 'field') {
    const out = clamp01(((st.s ?? -99) - S_OUT0) / 30);
    const c = chase(st.f, lerp(4.4, 5.6, out), lerp(2.15, 2.7, out), lerp(9, 14, out), st.phase === 'coaster' ? 0.7 : 0.4);
    if (t < T_GO + 0.6) { const w = 1 - clamp01((t - T_GO) / 0.6); c.pos.x += Math.sin(REAL * 1.05) * 0.4 * w; c.look.x += Math.sin(REAL * 1.05 + 0.5) * 0.15 * w; }
    cam = { ...c, fov: 46 + 16 * sp01 };
    // トンネルを出た直後：カメラがふわりと上がって、月明かりのドーム全体を見せる（判定の前なので、正解も不正解も同じ）
    // （2026-12-13 作り直し）横へ離れず、トロッコの後ろについたまま、まっすぐ上へ上がって見下ろし、またまっすぐ下りてくる
    const w = ease((t - (T_OUT + 0.3)) / 1.3) * (1 - ease((t - (T_J - 2.5)) / 1.3));
    if (QS.get('crane') === '1' && w > 0 && t < T_J) { cam.pos = cam.pos.clone().add(V(0, 22 * w, 0)); cam.look = cam.look.clone().lerp(V(0, 30, ZD + CBZ), w); cam.fov = lerp(cam.fov, 40, w); cam.up = cam.up.clone().lerp(UP, w).normalize(); shake *= 1 - w; }
  } else if (st.phase === 'fly') {
    const k = clamp01((t - T_J) / (T_LAND - T_J)), P = st.f.P, gap = V(0, 72, ZD + CBZ + 112);
    const pos = P.clone().add(V(2.4 * PICK * (1 - k) + Math.sin(t * 0.9) * 0.6, lerp(2.2, 3.4, Math.sin(Math.PI * k)), lerp(7.5, 9.5, Math.sin(Math.PI * k))));
    const look = P.clone().add(V(0, 0.6, -6)).lerp(gap, 0.38 * (1 - ease((k - 0.55) / 0.3)));
    cam = { pos, look, fov: lerp(50, 62, Math.sin(Math.PI * clamp01(k * 1.2))) }; shake = 0.03;
  } else if (st.phase === 'hop') {
    const P = cart.position; cam = { pos: P.clone().add(V(1.2 * -PICK, 3.0, 8.5)), look: P.clone().add(V(0, 0.6, -5)), fov: 52 };
    shake = 0.14 * (1 - clamp01((t - T_LAND) / 0.45));
  } else {
    const t0 = OK ? T_RAILEND : T_BOUNCE, k = ease((t - t0) / (T_STOP - t0)), P = cart.position;
    // （2026-12-13 作り直し）すべるトロッコのまわりを、後ろから前へぐるりと回りこむ。トロッコを画面のまんなかに置いたまま、止まったときの画（STOP_CAM）にぴたりとつながる
    const a0 = OK ? 0 : 0.14, r0 = OK ? 5.6 : 8.6, h0 = OK ? 2.7 : 3.0, ang = lerp(a0, 2.766, k), rad = lerp(r0, 8.17, k);
    cam = { pos: V(P.x - PICK * Math.sin(ang) * rad, lerp(h0, 1.5, k) + 0.5 * Math.sin(Math.PI * k), P.z + Math.cos(ang) * rad), look: V(P.x * (1 - k), lerp(0.72, 1.25, k), P.z - 6 * (1 - k)), fov: lerp(OK ? 50 : 52, STOP_CAM.fov, k) };
    if (st.phase === 'slide') shake = 0.05 * (1 - k);
    if (t >= T_STOP) {
      const push = { pos: STOP_CAM.pos.clone().lerp(STOP_CAM.look, 0.06 * clamp01((t - T_STOP) / 1.8)), look: STOP_CAM.look, fov: STOP_CAM.fov };
      const wide = { pos: WIDE_CAM.pos.clone().add(V(Math.sin((t - T_WIDE0) * 0.22) * 2.2, 0, 0)), look: WIDE_CAM.look, fov: WIDE_CAM.fov };
      const mound = { pos: MOUND_CAM.pos.clone().add(V(Math.sin(t * 0.31) * 0.12, Math.sin(t * 0.23) * 0.05, 0)), look: MOUND_CAM.look, fov: MOUND_CAM.fov };
      if (t < T_WIDE0) cam = push; else if (t < T_LOOK0) cam = mix(push, wide, ease((t - T_WIDE0) / 1.1)); else cam = mix(wide, mound, ease((t - T_LOOK0) / (T_LOOK1 - T_LOOK0)));
      if (t >= T_CUT) cam = extCam(t);
      shake = 0;
    }
  }
  // 判定の瞬間：不正解は地面のゆれ、着地のゆれ
  if (!OK && t > T_J - 0.3 && t < T_J + 0.3) shake += 0.05;
  setCam(cam, shake);
  drawSpeedLines(REAL, st.phase === 'stop' ? 0 : sp01 * (st.phase === 'fly' ? 0.75 : 1));

  // --- tunnel lamps ---
  { const cz = camera.position.z, near = SH_LAMPS.filter(p => p.z < cz + 4).sort((a, b) => Math.abs(a.z - cz + 6) - Math.abs(b.z - cz + 6)).slice(0, 3);
    lampPool.forEach((l, i) => { const p = near[i]; if (p && cz > -8) { l.position.set(p.x, p.y - 0.1, p.z); l.intensity = 9; } else l.intensity = 0; }); }

  // --- 途切れる区間 ---
  if (OK) { seg.visible = true; seg.position.copy(segPivot); seg.rotation.set(0, 0, 0); }
  else { const k = clamp01((t - (T_J - 0.3)) / 1.3); seg.visible = k < 1; seg.position.set(segPivot.x, segPivot.y - k * k * 46, segPivot.z); seg.rotation.set(-k * 0.55, 0, k * 0.3 * PICK); }

  // --- 正解：金色の線路ときらめき ---
  const reveal = OK ? clamp01((t - T_J) / 1.0) : 0, gfade = 1 - clamp01((t - (T_J + 3.6)) / 0.8);
  glowRails.forEach(m => { m.visible = reveal > 0 && gfade > 0; if (m.visible) { const n = m.geometry.index.count; m.geometry.setDrawRange(0, Math.floor(n * reveal / 3) * 3); } });
  glowMat.opacity = 0.95 * gfade; glowHaloMat.opacity = 0.25 * gfade;
  if (reveal > 0 && gfade > 0) { railLight.position.copy(cart.position).add(V(0, 1, -6)); railLight.intensity = 12 * gfade; } else railLight.intensity = 0;
  const cp = cart.position;
  goldSparks.forEach(sp => { const q = OK ? clamp01((t - T_J - 0.2 - sp.userData.delay) / 1.1) : 0; sp.material.opacity = q > 0 && q < 1 ? Math.sin(q * Math.PI) * (0.5 + 0.5 * Math.sin(REAL * 40 + sp.userData.ph)) : 0; const sz = sp.userData.size * (0.6 + q); sp.scale.set(sz, sz, sz); sp.position.set(cp.x + sp.userData.dir.x * q, cp.y + 1.0 + sp.userData.dir.y * q, cp.z + sp.userData.dir.z * q); });

  // --- 車輪の火花（正解：球場の中でブレーキ）---
  const brk = OK && t > T_RAILEND - 1.6 && t < T_RAILEND + 0.25 ? 1 : 0;
  wheelSparks.forEach((s, i) => {
    if (!brk || i / wheelSparks.length > 0.9) { s.material.opacity = 0; return; }
    const life = 0.3, a = (REAL + s.userData.off * life) % life;
    s.position.set(cp.x + s.userData.side + s.userData.vx * a * 0.4, cp.y + 0.2 + s.userData.vy * a - 6 * a * a, cp.z + 0.45 + s.userData.vz * a);
    s.material.opacity = 1 - a / life; const sz = s.userData.size * 1.3; s.scale.set(sz, sz, sz);
  });

  // --- 土けむり ---
  dustPuffs.forEach(s => { const u = s.userData, a = t - u.t0; if (a <= 0 || a >= u.life) { s.material.opacity = 0; return; } const k = a / u.life; s.material.opacity = (1 - k) * 0.5 * Math.min(1, a / 0.12); const sc = (0.8 + k * 3.2) * u.big; s.scale.set(sc, sc, sc); s.position.set(u.pos.x + u.vel.x * a, u.pos.y + u.vel.y * a * (1 - 0.3 * k), u.pos.z + u.vel.z * a); });

  // --- 照明が順に点く ---
  let on = 0;
  banks.forEach((b, i) => { const a = t - (T_LIGHT0 + i * LIGHT_STEP), k = a <= 0 ? 0 : a < 0.08 ? 1.5 : a < 0.16 ? 0.5 : 1; on += Math.min(1, k); const c = k <= 0 ? 0x2a2e35 : 0xffffff; b.lamps.forEach(l => l.material.color.setHex(k > 0 && k < 1 ? 0xb8c4d8 : c)); b.halo.material.opacity = 0.7 * Math.min(1.2, k); });
  const lit = on / banks.length;
  stadHemi.intensity = 1.5 * lit; stadDir.intensity = 1.25 * lit; sbMat.forEach(m => m.color.setScalar(lit));   // 照明が点くまでは消えている（静けさのあいだは文字を出さない）

  // --- 不正解：巨大な画像。判定のあと空に現れ、飛び込んだ瞬間に消える ---
  if (failImg) { const a = clamp01((t - (T_J + 0.5)) / 0.5), gone = t >= T_IMG; failImg.visible = a > 0 && !gone; failImg.material.opacity = a; }

  cutFade.style.opacity = Math.max(0, 1 - Math.abs(t - T_CUT) / (t < T_CUT ? 0.4 : 0.6));

  drawFireworks(t);
  drawUI(t, { OK, PICK, POINTS_BEFORE, MARKS, T: window.S2_TIMES });
  renderer.render(scene, camera);
  return true;
};

buildUI({ OK, PICK, POINTS_BEFORE, MARKS, Q: Q5, QN: 5 });
window.S2_INFO = { S_J, S_GATE, S_END, coaster: S_GATE - S_J };
window.S2_STATS = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries });   // 重さの目安（1コマで描く回数と三角形の数）
window.ready = true;
const T_START = QS.get('t') ? +QS.get('t') : 0;
renderAt(T_START);
