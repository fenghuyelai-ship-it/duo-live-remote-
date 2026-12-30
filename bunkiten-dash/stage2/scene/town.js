// 分岐点ダッシュ!! 後半戦（遠隔操作版）の3D・街並み版。表示ページが時刻を渡して1コマずつ描く。問題と答えはこのファイルに入っていない
import * as THREE from '../../se-test/lib/three.module.js';
import { buildUI, drawUI } from './ui_town.js';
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
const QN = Math.min(5, Math.max(1, Math.round(+(QS.get('q') || 5)) || 5)), ROAD = QN < 5;
const QQ = SET2[QN - 1];
const { PICK, OK } = resolvePick(QQ, QS.get('pick'), null);
const KNOB = QS.get('knob') !== '0';          // 蓋のつまみ（?knob=0 で外せる）
const MARKS = (QS.get('marks') || 'oooo').split('').slice(0, QN - 1);   // この問題より前の◯✕（見本の値）
const POINTS_BEFORE = QS.get('pt') != null ? +QS.get('pt') : pointsFromMarks(MARKS);   // この問題の前までの獲得ポイント（?pt がなければ ◯✕ から出す）

// ---------- timeline (seconds) ----------
const T_PICK = 3.0, T_GO = 4.4, T_OUT = 6.6, T_J = 11.6;                  // 監督の選択 / 発進 / 坂の上り口 / 判定の地点
const T_GATE = T_J + 8.2, T_RAILEND = T_J + 12.4, T_STOP = T_J + 14.0;       // 正解：ドームの入口 / 線路の終わり / マウンドで止まる
const T_LAND = T_J + 9.0, T_BOUNCE = T_J + 9.7;                       // 不正解：着地 / はずんでからすべり始める
const T_WIDE0 = T_STOP + 1.8, T_LIGHT0 = T_STOP + 2.9, LIGHT_STEP = 0.55;   // 静けさのあと引きの画へ / 照明が順に点く
const T_LOOK0 = T_STOP + 6.3, T_LOOK1 = T_STOP + 7.9;                       // マウンドから見上げる
const T_FW = T_STOP + 8.1, T_PULL0 = T_FW + (OK ? 8.6 : 4.6), T_CUT = T_PULL0 + 0.4;   // 花火のあと、暗転をはさんで外からドーム全体を見る画に切り替える（T_PULL0 で暗くなり始め、T_CUT で切り替わる）
//                                          // 花火はじまり
// 道中（?q=1〜4）：不正解のマンホール。落ちる / 先のマンホールのふたが飛ぶ / トロッコが飛び出す / 着地
//   T_FEINT が［結末］の区切り。ここまでは正解・不正解で画も文字も同じ。ここで本番の合図を待てばよい（今は時間で自動に流れる）。
//   T_FEINT から、正解は「…と思いきや！？」→ はね飛んだふたが戻ってきて穴をふさぎ、線路がつながって走りつづける。
//   不正解は「…やっぱりダメだー！」→ そのままドボン → 今までどおり先のマンホールから飛び出す（落ちてからの流れは T_FEINT の分だけ遅らせるだけ）
const FEINT = ROAD && QN === 2, T_HANG = T_J + 0.6, T_FEINT = FEINT ? T_J + 3.2 : null;   // 縁で止まる / ［結末］
const T_MH = T_J + 0.22, FD = FEINT ? T_FEINT - T_MH : 0, T_FALL = T_MH + FD;            // 不正解で落ちはじめる時刻（フェイントでは T_FEINT）
const T_POP = T_J + 2.55 + FD, T_EMERGE = T_J + 2.7 + FD, T_RELAND = T_J + 3.35 + FD;
const T_REV = FEINT ? T_FEINT + 0.45 : T_J;   // 正解の見せ場（金色の線路・カメラが上がる）の始まり。フェイントではふたが戻ったとき
const T_CARD = ROAD ? 1e9 : T_FW + (OK ? 15.4 : 9.0), T_END = ROAD ? T_J + 8.5 + FD : T_CARD + 7.0;  // 結果カード（不正解は花火が1発だけなので早い）。道中は出さない
const T_UIOUT = ROAD ? 1e9 : OK ? T_GATE + 0.4 : T_LAND - 0.8;                           // 問題文・ポイント枠を消す（道中は消さない）
window.S2_TIMES = { T_PICK, T_GO, T_J, T_STOP, T_LIGHT0, T_FW, T_CARD, T_END, T_UIOUT, T_FEINT };   // T_FEINT：フェイントの［結末］（道中②のみ。ほかは null）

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
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.85 });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x4f321c, roughness: 0.9 });
const steel = new THREE.MeshStandardMaterial({ color: 0xa9b2b8, metalness: 0.45, roughness: 0.32 });
const iron = new THREE.MeshStandardMaterial({ color: 0x45484b, metalness: 0.35, roughness: 0.55 });

// ---------- layout ----------
const YT = 0;                  // 線路の高さ（商店街の路面）
const ZD = -480;               // やみぽドームの中心（＝マウンド）
const HW = 34;                 // 鍋のふちの高さ
const HPZ = -18.44, CBZ = 33.6;   // ドームの中の座標（マウンドが原点、+z がセンター方向）：本塁 / 建物の中心
const RS = 106, RIM = 114;      // 客席のいちばん外 / 鍋のふち（建物の中心からの半径）
const LID_R = 115, LID_TILT = 0.314;   // 蓋の半径 / 傾き（約18度）
const GAUGE = 0.5;
const moundY = (x, z) => { const r = Math.hypot(x, z - ZD); return r < 2.74 ? 0.25 * (0.5 + 0.5 * Math.cos(Math.PI * r / 2.74)) : 0; };
// 商店街：待ち時間はトロッコが 36m の範囲をくり返し走る。通りの並び（店・街灯・提灯・枕木）は 36m ごとに同じなので、くり返しの継ぎ目は見えない
const SH_P = 36;
const ROAD_W = 6, WALK_W = 3, XB = ROAD_W + WALK_W;    // 車道の半分の幅 / 歩道の幅 / 建物の並ぶ線（通りの中心から）
const ZC0 = 456, ZC1 = -300;                             // 商店街の通りの始まりと終わり（その先はドームの前の広場）
const NP = Math.round((ZC0 - ZC1) / SH_P);
// くり返さない物（分かれ道・坂・ジェットコースター・ドーム・ドームのまわりの街）は far にまとめる。
// 待ち時間のあいだは、トロッコとの距離を一定に保つ（far をトロッコと一緒にずらす）。発進したら本来の位置に戻す
const ZREF = 56;
const far = new THREE.Group(); scene.add(far);
const FOG_COL = 0x070a18, FOG_D = 0.0055;
scene.fog = new THREE.FogExp2(FOG_COL, FOG_D);

// ---------- sky ----------
{
  const n = 1800, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const th = rand() * Math.PI * 2, y = rand() * 0.98 + 0.02, r = Math.sqrt(1 - y * y), R = 1800;
    pos.set([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R], i * 3);
    const b = 0.35 + rand() * 0.65, w = rand(); col.set([b * (0.85 + 0.15 * w), b * 0.92, b * (1 - 0.15 * w)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, fog: false })));
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,252,235,1)'); gr.addColorStop(0.22, 'rgba(255,250,225,1)'); gr.addColorStop(0.27, 'rgba(190,205,255,0.35)'); gr.addColorStop(1, 'rgba(120,150,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  m.position.set(-420, 520, -1500); m.scale.set(300, 300, 1); scene.add(m);
}
// 外の地面（アスファルト）
{
  const g = new THREE.Mesh(new THREE.CircleGeometry(2600, 48), new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -0.05; scene.add(g);
}
// 2〜3階の店が並ぶ通り。日よけのテント・袖看板・電柱と電線・通りに渡した赤い提灯・暖かい色の街灯
const crand = (() => { let sd = 3; return () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; }; })();   // 街の乱数（ほかの乱数の並びを変えない）
const cpick = (a) => a[Math.floor(crand() * a.length)];
const grand = (() => { let sd = 5; return () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; }; })();   // 店の中の品物だけの乱数（街の並びを変えない）
const mkCv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const mkTex = (c, rx = 1, ry = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; };
const WALLS = ['#5a4a3c', '#4e4236', '#605040', '#463c34', '#54483a', '#4a4440', '#5e5248'], LITC = ['#e8b070', '#f0c088', '#d8a060', '#e0b890'];
// 建物の外壁の絵：幅 w(m) × 高さ h(m)。窓は階ごと。光っている窓だけを emissiveMap に描く
function facade(w, h, opt = {}) {
  const ppm = 24, W = Math.min(1024, Math.ceil(w * ppm)), H = Math.min(2048, Math.ceil(h * ppm)), kx = W / w, ky = H / h;
  const a = mkCv(W, H), e = mkCv(W, H), x = a.getContext('2d'), y = e.getContext('2d');
  x.fillStyle = opt.wall || cpick(WALLS); x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H);
  for (let i = 0; i < W * H / 60; i++) { x.fillStyle = crand() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)'; x.fillRect(crand() * W, crand() * H, 3, 3); }
  const fh = opt.floor || 3.2, nf = Math.floor(h / fh), lit = opt.lit ?? 0.5;
  const ww = opt.winW || 1.2, gap = opt.winGap || 1.1, nc = Math.max(1, Math.floor((w - gap) / (ww + gap))), m = (w - nc * ww - (nc - 1) * gap) / 2;
  for (let f = opt.shop === false ? 0 : 1; f < nf; f++) {
    const rowLit = crand() < 0.2 ? 0 : 1;
    for (let c = 0; c < nc; c++) {
      const px = (m + c * (ww + gap)) * kx, py = H - (f + 0.8) * fh * ky, pw = ww * kx, ph = fh * 0.5 * ky, on = rowLit && crand() < lit;
      x.fillStyle = '#2a2420'; x.fillRect(px - 3, py - 3, pw + 6, ph + 6);
      const col = on ? cpick(LITC) : '#1c2230'; x.fillStyle = col; x.fillRect(px, py, pw, ph);
      if (on) { y.fillStyle = col; y.globalAlpha = 0.5 + 0.5 * crand(); y.fillRect(px, py, pw, ph); y.globalAlpha = 1;
        x.fillStyle = 'rgba(70,40,30,0.55)'; x.fillRect(px, py, pw * 0.22, ph); x.fillRect(px + pw * 0.78, py, pw * 0.22, ph); y.fillStyle = 'rgba(0,0,0,0.6)'; y.fillRect(px, py, pw * 0.22, ph); y.fillRect(px + pw * 0.78, py, pw * 0.22, ph); }   // カーテン
      x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(px - 3, py + ph + 3, pw + 6, 4);
    }
  }
  if (opt.shop !== false) {   // 1階：お店の明かり（のれん・格子）かシャッター
    const sh = 3.2 * ky, kind = opt.shopKind || (crand() < 0.7 ? 'open' : 'shutter');
    if (kind === 'shutter') { x.fillStyle = '#6a6e74'; x.fillRect(4, H - sh, W - 8, sh); x.fillStyle = '#4e5258'; for (let i = 0; i < sh; i += 6) x.fillRect(4, H - sh + i, W - 8, 2); }
    else {
      const col = opt.shopCol || cpick(LITC);
      for (const c2 of [x, y]) { const gr = c2.createLinearGradient(0, H - sh, 0, H); gr.addColorStop(0, '#fff0d0'); gr.addColorStop(0.25, col); gr.addColorStop(1, '#5a3418'); c2.fillStyle = gr; c2.fillRect(6, H - sh + 6, W - 12, sh - 6); }   // 中の明かり（上が明るい）
      for (let i = 0; i < 3; i++) { const sy = H - sh + sh * (0.42 + i * 0.18); x.fillStyle = 'rgba(40,24,14,0.85)'; x.fillRect(6, sy, W - 12, 3); y.fillStyle = 'rgba(0,0,0,0.6)'; y.fillRect(6, sy, W - 12, 3);   // 棚と品物
        for (let u = 10; u < W - 16; u += 6 + grand() * 10) { const gh = 4 + grand() * 12; x.fillStyle = ['#b03020', '#2a6a3a', '#d8b040', '#3a4a8a', '#e8e0d0'][Math.floor(grand() * 5)]; x.fillRect(u, sy - gh, 4 + grand() * 6, gh); y.fillStyle = 'rgba(0,0,0,0.35)'; y.fillRect(u, sy - gh, 6, gh); } }
      x.fillStyle = 'rgba(50,34,24,0.8)'; y.fillStyle = 'rgba(0,0,0,0.8)';
      for (let i = 0; i < W - 12; i += 1.2 * kx) { x.fillRect(6 + i, H - sh + 6, 3, sh); y.fillRect(6 + i, H - sh + 6, 3, sh); }   // 柱（細く、間を広く）
      const nc2 = opt.noren || cpick(['#1a3a7a', '#7a1a14', '#2a4a2a', '#ead9b0']); x.fillStyle = nc2; y.fillStyle = '#000';            // のれん
      for (let i = 0; i < 4; i++) { const lx = W * 0.3 + i * W * 0.1; x.fillRect(lx, H - sh + 8, W * 0.09, sh * 0.32); y.fillRect(lx, H - sh + 8, W * 0.09, sh * 0.32); }
    }
    x.fillStyle = '#2a201a'; x.fillRect(0, H - sh - 0.5 * ky, W, 0.5 * ky);   // 1階と2階のあいだの庇の帯
    facade.lastOpen = kind !== 'shutter';
  } else facade.lastOpen = false;
  return new THREE.MeshStandardMaterial({ map: mkTex(a), emissiveMap: mkTex(e), emissive: 0xffffff, emissiveIntensity: opt.glow ?? 0.75, roughness: 0.85 });
}
const roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 1 });
// 箱の6面のうち同じ材質の面をまとめる（描く回数を減らす。見た目は同じ）
function mergeGroups(geo, mats) { const uniq = [...new Set(mats)], idx = geo.index.array, out = [], groups = [];
  uniq.forEach((m, mi) => { const start = out.length; geo.groups.forEach((g) => { if (mats[g.materialIndex] === m) for (let i = g.start; i < g.start + g.count; i++) out.push(idx[i]); }); groups.push({ start, count: out.length - start, materialIndex: mi }); });
  geo.setIndex(out); geo.clearGroups(); groups.forEach((g) => geo.addGroup(g.start, g.count, g.materialIndex)); return [geo, uniq]; }
const city = { lamps: [], lanterns: [], shopPools: [] };
{
  // 通りの区画ごとに同じ並びを置く（InstancedMesh）
  const place = (geo, mats, list, parent = scene) => { if (Array.isArray(mats)) [geo, mats] = mergeGroups(geo.clone(), mats); const im = new THREE.InstancedMesh(geo, mats, list.length), m4 = new THREE.Matrix4(); list.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, m4); }); parent.add(im); return im; };
  const each = (fn) => { const l = []; for (let k = 0; k < NP; k++) { const r = fn(ZC1 + k * SH_P); if (r) l.push(...[].concat(r)); } return l; };
  // 道路・歩道
  {
    const c = mkCv(512, 1024), x = c.getContext('2d'), k = 512 / (2 * ROAD_W), Z = 1024 / 18;   // 路面の絵は1枚18m
    x.fillStyle = '#2c2a2a'; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 9000; i++) { const g = 30 + crand() * 40; x.fillStyle = `rgba(${g},${g},${g + 4},0.5)`; x.fillRect(crand() * 512, crand() * 1024, 2, 2); }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(10,10,12,0.25)'; x.beginPath(); x.ellipse(crand() * 512, crand() * 1024, 10 + crand() * 40, 6 + crand() * 20, crand() * 3, 0, 7); x.fill(); }   // 補修のあと
    const mh = (cx, cz, r) => { x.fillStyle = '#3a3c40'; x.beginPath(); x.arc(cx, cz, r, 0, 7); x.fill(); x.strokeStyle = '#55585e'; x.lineWidth = 4; x.stroke();
      x.strokeStyle = '#2a2c30'; x.lineWidth = 2; for (let a = 0; a < 6; a++) { x.beginPath(); x.arc(cx, cz, r * (0.25 + a * 0.12), 0, 7); x.stroke(); } };
    mh(256 + 3.9 * k, Z * 5, 0.75 * k); mh(256 - 3.9 * k, Z * 13, 0.75 * k);   // 飾りのマンホール（道中の問題のマンホールの前ぶれ）
    const road = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROAD_W, ZC0 - ZC1), new THREE.MeshStandardMaterial({ map: mkTex(c, 1, (ZC0 - ZC1) / 18), roughness: 0.8 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.005, (ZC0 + ZC1) / 2); scene.add(road);
    const w = mkCv(64, 64), y = w.getContext('2d'); y.fillStyle = '#4e4a46'; y.fillRect(0, 0, 64, 64); y.strokeStyle = '#3a3836'; y.lineWidth = 2; y.strokeRect(1, 1, 62, 62);
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(WALK_W, 0.18, ZC0 - ZC1), new THREE.MeshStandardMaterial({ map: mkTex(w, WALK_W, ZC0 - ZC1), roughness: 0.9 }));
      walk.position.set(s * (ROAD_W + WALK_W / 2), 0.09, (ZC0 + ZC1) / 2); scene.add(walk);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.2, ZC0 - ZC1), new THREE.MeshStandardMaterial({ color: 0x8a8a88, roughness: 0.8 })); curb.position.set(s * (ROAD_W + 0.12), 0.1, (ZC0 + ZC1) / 2); scene.add(curb);
    }
  }
  // 店（左右で並びを変える。くり返し18mの中に4軒ずつ）
  const shop = (side, zc, w, h, d, opt = {}) => {
    const fm = facade(w, h, opt); if (facade.lastOpen) city.shopPools.push(side * (XB - 1.1), zc, w); const sm = facade(d, h, { ...opt, shop: false, wall: undefined, lit: 0.25 });
    const mats = [sm, sm, roofMat, roofMat, sm, sm]; mats[side < 0 ? 0 : 1] = fm;   // 通り側が正面
    place(new THREE.BoxGeometry(d, h, w), mats, each((z) => V(side * (XB + d / 2), h / 2, z + zc)));
    // 屋根の上の小物（給水タンク・物干し台）
    if (opt.tank) place(new THREE.CylinderGeometry(0.8, 0.8, 1.6, 10), new THREE.MeshStandardMaterial({ color: 0x7a7e84, roughness: 0.7 }), each((z) => V(side * (XB + d * 0.6), h + 1.3, z + zc)));
  };
  shop(-1, 2.5, 5, 8, 10, { winW: 1.6, winGap: 0.8, noren: '#7a1a14' }); shop(-1, 7.5, 5, 10, 10, { tank: true }); shop(-1, 12.5, 5, 7, 10, { floor: 3.4, winW: 1.8 }); shop(-1, 16.5, 3, 9.5, 10, { winW: 1.0, winGap: 0.6, shopKind: 'shutter' });
  shop(1, 2, 4, 9, 10, { shopKind: 'shutter' }); shop(1, 6.5, 5, 7.5, 10, { floor: 3.4, winW: 1.8, noren: '#1a3a7a' }); shop(1, 11.5, 5, 11, 10, { tank: true }); shop(1, 16, 4, 8, 10, { noren: '#ead9b0' });
  // 後ろの18m（くり返しの後半）は別の並び
  shop(-1, 20, 4, 10.5, 10, { floor: 3.4, noren: '#ead9b0' }); shop(-1, 24.5, 5, 7, 10, { winW: 1.8, shopKind: 'shutter' }); shop(-1, 29.5, 5, 9, 10, { noren: '#2a4a2a', winW: 1.4 }); shop(-1, 34, 4, 12, 10, { tank: true, floor: 3.0 });
  shop(1, 20.5, 5, 8, 10, { noren: '#7a1a14', winW: 1.6, winGap: 0.8 }); shop(1, 25, 4, 10, 10, { floor: 3.3 }); shop(1, 29.5, 5, 7.5, 10, { winW: 1.8, noren: '#1a3a7a' }); shop(1, 34, 4, 9.5, 10, { shopKind: 'shutter', tank: true });
  // 日よけのテント
  const awn = (side, zc, w, col) => { const g = new THREE.BoxGeometry(1.6, 0.12, w - 0.3); g.rotateZ(side * 0.35); place(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }), each((z) => V(side * (XB - 0.75), 3.25, z + zc))); };
  awn(-1, 2.5, 5, 0xb02a2a); awn(-1, 12.5, 5, 0x2a6a3a); awn(1, 6.5, 5, 0xc08a20); awn(1, 16, 4, 0x2a4a8a);
  awn(-1, 20, 4, 0xc0602a); awn(-1, 29.5, 5, 0x8a2a5a); awn(1, 20.5, 5, 0x2a6a6a); awn(1, 29.5, 5, 0xb08a2a);
  // 袖看板（壁から通りへ突き出す）と、1階の上の横長の看板
  const sign = (side, zc, y, h, text, bg, fg) => {
    const c = mkCv(128, 512), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 128, 512); x.strokeStyle = fg; x.lineWidth = 8; x.strokeRect(6, 6, 116, 500);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const n = [...text].length, fs = Math.min(96, 440 / n); x.font = `900 ${fs}px "Noto Sans JP", sans-serif`;
    [...text].forEach((ch, i) => x.fillText(ch, 64, 256 + (i - (n - 1) / 2) * fs * 1.05));
    const t = mkTex(c), mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: 0.6 });
    const g = new THREE.BoxGeometry(0.3, h, 1.2), uv = g.attributes.uv;   // 通りの前後から読める向きに
    place(g, mat, each((z) => V(side * (XB - 0.7), y, z + zc)));
  };
  sign(-1, 5.1, 5.6, 3.2, '駄菓子', '#f4ead0', '#b0201a'); sign(1, 9, 6, 3.6, '雑炊', '#7a1a14', '#fff0c0'); sign(-1, 14.6, 6, 3.6, 'やみぽ', '#1a3a7a', '#ffe9a0'); sign(1, 13.7, 5.6, 3, '銭湯', '#0f4a34', '#ffffff');
  sign(-1, 22.3, 6.2, 3.4, '喫茶', '#3a2414', '#ffd9a0'); sign(1, 27.3, 5.8, 3.4, 'たい焼', '#f0e6c8', '#8a2a14'); sign(-1, 32, 6.4, 3.6, 'とうふ', '#ffffff', '#1a3a7a'); sign(1, 32, 6, 3.2, 'DUO', '#16307a', '#ffffff');
  const board = (side, zc, w, text, bg, fg) => {
    const c = mkCv(512, 96), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, 96); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.min(70, 860 / [...text].length)}px "Noto Sans JP", sans-serif`; x.fillText(text, 256, 52);
    const t = mkTex(c), mat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.7 });
    const g = new THREE.PlaneGeometry(w, w * 96 / 512); g.rotateY(-side * Math.PI / 2); place(g, mat, each((z) => V(side * (XB - 0.02), 3.75, z + zc)));
  };
  board(-1, 7.5, 4.4, '金物 たなか', '#e8e0cc', '#2a2a2a'); board(1, 11.5, 4.4, 'やきとり', '#3a1a10', '#ffd36a'); board(-1, 12.5, 4.4, '八百屋', '#f0e6c8', '#1a5a2a'); board(1, 2, 3.6, 'たばこ', '#c02020', '#ffffff');
  board(-1, 20, 3.6, 'コロッケ', '#f0d890', '#6a2a10'); board(-1, 29.5, 4.4, '花屋', '#e8f0e0', '#2a6a3a'); board(1, 25, 3.6, '洋品店', '#2a2a3a', '#e8e0ff'); board(1, 29.5, 4.4, 'くすり', '#ffffff', '#c02020');
  // 自動販売機（光る）
  { const c = mkCv(64, 128), x = c.getContext('2d'); x.fillStyle = '#e8eef4'; x.fillRect(0, 0, 64, 128); x.fillStyle = '#2a6ac0'; x.fillRect(0, 0, 64, 24); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { x.fillStyle = cpick(['#c02020', '#2a8a3a', '#e0a020', '#3a5ac0', '#ffffff']); x.fillRect(5 + i * 11, 30 + r * 24, 8, 16); }
    const t = mkTex(c), m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.45 }), body = new THREE.MeshStandardMaterial({ color: 0x8a1e22, roughness: 0.6 });
    const vm = (front) => { const a = [body, body, body, body, body, body]; a[front] = m; return a; };   // 通り側の面だけ光る（左の列は +x、右の列は -x が正面）
    place(new THREE.BoxGeometry(0.8, 1.8, 1.0), vm(0), each((z) => V(-(XB - 0.45), 0.9 + 0.18, z + 9.8)));
    place(new THREE.BoxGeometry(0.8, 1.8, 1.0), vm(1), [...each((z) => V(XB - 0.45, 0.9 + 0.18, z + 4.4)), ...each((z) => V(XB - 0.45, 0.9 + 0.18, z + 31.2))]); }
  // 電柱と電線
  const poleM = new THREE.MeshStandardMaterial({ color: 0x6a6a66, roughness: 0.9 }), wireM = new THREE.MeshBasicMaterial({ color: 0x0a0a0c });
  const pl = each((z) => [V(-(ROAD_W + 0.7), 4.5, z), V(ROAD_W + 0.7, 4.5, z + 9), V(-(ROAD_W + 0.7), 4.5, z + 18), V(ROAD_W + 0.7, 4.5, z + 27)]);
  place(new THREE.CylinderGeometry(0.16, 0.2, 9, 8), poleM, pl);
  place(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleM, pl.map(p => V(p.x, 8.4, p.z)));
  for (const s of [-1, 1]) for (const dx of [-0.6, 0.6]) {   // 電線：通りに沿ってたるむ線
    const pts = []; for (let i = 0; i <= NP * 6; i++) { const z = ZC1 + i / 6 * SH_P, ph = (((z - ZC1 - (s < 0 ? 0 : 9)) % 18) + 18) % 18 / 18; pts.push(V(s * (ROAD_W + 0.7) + dx, 8.3 - 0.6 * Math.sin(Math.PI * ph), z)); }
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), NP * 12, 0.02, 3, false), wireM));
  }
  // 街灯（暖かい色）。トロッコに近い街灯だけ、本物の明かり（lampPool）を置く
  { const H = 5.5, poleM2 = new THREE.MeshStandardMaterial({ color: 0x40444a, metalness: 0.5, roughness: 0.5 }), headM = new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xffc070, emissiveIntensity: 2.5 });
    const pp = each((z) => [V(-(ROAD_W + 0.6), H / 2, z + 2), V(ROAD_W + 0.6, H / 2, z + 11), V(-(ROAD_W + 0.6), H / 2, z + 20), V(ROAD_W + 0.6, H / 2, z + 29)]);
    place(new THREE.CylinderGeometry(0.09, 0.13, H, 8), poleM2, pp);
    place(new THREE.BoxGeometry(1.0, 0.18, 0.5), headM, pp.map(p => V(p.x - Math.sign(p.x) * 0.55, H, p.z)));
    for (const p of pp) city.lamps.push(V(p.x - Math.sign(p.x) * 0.6, H - 0.3, p.z));
    // 明かりのたまり（地面に置く光の絵。本物の明かりは近くの4つだけなので、全部の街灯と開いているお店の前に置く）
    const pc = mkCv(128, 128), px = pc.getContext('2d'), pg = px.createRadialGradient(64, 64, 0, 64, 64, 64); pg.addColorStop(0, 'rgba(255,190,110,1)'); pg.addColorStop(0.35, 'rgba(255,160,80,0.55)'); pg.addColorStop(1, 'rgba(255,140,60,0)'); px.fillStyle = pg; px.fillRect(0, 0, 128, 128);
    const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace;
    const pmat = (o) => new THREE.MeshBasicMaterial({ map: ptex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const g1 = new THREE.PlaneGeometry(10, 10); g1.rotateX(-Math.PI / 2);
    place(g1, pmat(0.55), each((z) => [V(-(ROAD_W - 0.3), 0.2, z + 2), V(ROAD_W - 0.3, 0.2, z + 11), V(-(ROAD_W - 0.3), 0.2, z + 20), V(ROAD_W - 0.3, 0.2, z + 29)]));
    for (let i = 0; i < city.shopPools.length; i += 3) { const [x0, zc, w] = city.shopPools.slice(i, i + 3), g2 = new THREE.PlaneGeometry(3.2, w * 1.1); g2.rotateX(-Math.PI / 2); place(g2, pmat(0.4), each((z) => V(x0, 0.19, z + zc))); } }
  // 通りの上に渡した赤い提灯（1本の綱に9個。坂・ジェットコースターとぶつかる綱は、その場所だけ隠す）
  {
    const lan = (() => { const c = mkCv(16, 64), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#ff6a30'); gr.addColorStop(0.5, '#ffb070'); gr.addColorStop(1, '#ff5020'); x.fillStyle = gr; x.fillRect(0, 0, 16, 64);
      x.fillStyle = 'rgba(120,20,10,0.55)'; for (let v = 10; v < 56; v += 5) x.fillRect(0, v, 16, 1); x.fillStyle = '#111'; x.fillRect(0, 0, 16, 6); x.fillRect(0, 58, 16, 6);   // 骨と、上下の黒い輪
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ color: 0xffffff, map: t, emissive: 0xff2a10, emissiveMap: t, emissiveIntensity: 1.25, roughness: 0.6 }); })(), rope = new THREE.MeshBasicMaterial({ color: 0x14100c });
    for (let k = 0; k < NP; k++) city.lanterns.push(ZC1 + k * SH_P + 4.5, ZC1 + k * SH_P + 22.5);   // 18mおきに1本
    const NL = 9, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 10, 8).scale(1, 1.3, 1), lan, city.lanterns.length * NL), rm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 3).rotateZ(Math.PI / 2), rope, city.lanterns.length * (NL + 1));
    city.lanternMesh = im; city.ropeMesh = rm; city.lanternPos = []; city.ropePos = [];
    for (const z of city.lanterns) {
      const lp = [], rp = [], xs = [-ROAD_W - 0.6, ...Array.from({ length: NL }, (_, i) => -ROAD_W + 0.8 + i * (2 * ROAD_W - 1.6) / (NL - 1)), ROAD_W + 0.6], ys = xs.map((x) => 6.6 - 1.0 * Math.cos(Math.PI * x / (2 * ROAD_W + 1.2)));
      for (let i = 1; i <= NL; i++) lp.push(V(xs[i], ys[i] - 0.42, z));
      for (let i = 0; i <= NL; i++) { const a = V(xs[i], ys[i], z), b = V(xs[i + 1], ys[i + 1], z); rp.push({ c: a.clone().add(b).multiplyScalar(0.5), len: a.distanceTo(b), ang: Math.atan2(b.y - a.y, b.x - a.x) }); }
      city.lanternPos.push(lp); city.ropePos.push(rp);
    }
    scene.add(im, rm);
    { const hc = mkCv(64, 64), hx = hc.getContext('2d'), hg = hx.createRadialGradient(32, 32, 0, 32, 32, 32); hg.addColorStop(0, 'rgba(255,190,120,1)'); hg.addColorStop(0.28, 'rgba(255,110,50,0.45)'); hg.addColorStop(1, 'rgba(255,60,20,0)'); hx.fillStyle = hg; hx.fillRect(0, 0, 64, 64);
      const ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace;
      city.haloMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.1, 2.3), new THREE.MeshBasicMaterial({ map: ht, transparent: true, opacity: 1.0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }), city.lanterns.length * NL);
      scene.add(city.haloMesh); }
  }
  // 奥の街（店の裏の高い建物。遠くの灯り）
  { // 1か所ずつ別のメッシュにして、街の最後で（乱数の並びを変えないよう）別の窓の絵をはる（2026-12-22 見直し：坂の上から見ると窓が全部同じだったため）
    const t1 = facade(14, 34, { shop: false, lit: 0.45, glow: 0.7 }), t2 = facade(14, 22, { shop: false, lit: 0.5, glow: 0.7, floor: 3.0 });
    const g1 = new THREE.BoxGeometry(14, 34, 14); g1.translate(0, 17, 0); const g2 = new THREE.BoxGeometry(14, 22, 14); g2.translate(0, 11, 0);
    city.backSlots = [];
    for (const [x, dz] of [[-(XB + 24), 6], [XB + 30, 14], [-(XB + 36), 27], [XB + 26, 31]]) city.backSlots.push({ h: 34, im: place(g1, [t1, t1, roofMat, roofMat, t1, t1], each((z) => V(x, 0, z + dz))) });
    for (const [x, dz] of [[-(XB + 34), 15], [XB + 22, 5], [-(XB + 22), 22], [XB + 36, 21]]) city.backSlots.push({ h: 22, im: place(g2, [t2, t2, roofMat, roofMat, t2, t2], each((z) => V(x, 0, z + dz))) }); }
  // ---- ここから下はくり返さない物（far）----
  // ドームの前の広場と、ドームのまわりの街
  {
    const plaza = new THREE.Mesh(new THREE.RingGeometry(113, 170, 64), new THREE.MeshStandardMaterial({ color: 0x24262c, roughness: 0.95 })); plaza.rotation.x = -Math.PI / 2; plaza.position.set(0, 0.02, ZD + CBZ); far.add(plaza);   // ドームの中（球場のグラウンド）と重なると黒くまだらになるので、輪の形にして中をくり抜く
    const mats = [0, 1, 2, 3, 4].map((i) => { const f = facade(16, 28, { shop: false, lit: 0.45, glow: 0.8, floor: 3.2 }); return [f, f, roofMat, roofMat, f, f]; });
    const lists = mats.map(() => []);
    for (let i = 0; i < 520; i++) {
      const a = crand() * Math.PI * 2, r = 175 + Math.pow(crand(), 0.8) * 560, x = Math.sin(a) * r, z = ZD + CBZ + Math.cos(a) * r;
      if (z > ZC1 - 10 && Math.abs(x) < 80) continue;                     // 商店街の通り（と店の裏の建物）にはかからないように
      const w = 10 + crand() * 14, d = 10 + crand() * 14, h = 8 + Math.pow(crand(), 2) * 38;
      lists[i % 5].push({ x, z, w, d, h, ry: a });
    }
    lists.forEach((l, j) => { const [gm2, mm2] = mergeGroups(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mats[j]), im = new THREE.InstancedMesh(gm2, mm2, l.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
      l.forEach((b, i) => { q.setFromAxisAngle(UP, b.ry); m4.compose(V(b.x, 0, b.z), q, V(b.w, b.h, b.d)); im.setMatrixAt(i, m4); }); far.add(im); });
    // 商店街の出口のアーチ「やみぽ商店街」
    const arch = new THREE.Group(); arch.position.set(0, 0, ZC1 + 2); far.add(arch);
    const am = new THREE.MeshStandardMaterial({ color: 0x8a2a1a, roughness: 0.6, metalness: 0.2 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.5, 0.5), am); p.position.set(s * (ROAD_W + 0.4), 4.75, 0); arch.add(p); }
    const c = mkCv(1024, 160), x = c.getContext('2d'); x.fillStyle = '#7a1a14'; x.fillRect(0, 0, 1024, 160); x.strokeStyle = '#ffd36a'; x.lineWidth = 10; x.strokeRect(8, 8, 1008, 144);
    x.fillStyle = '#fff0c0'; x.font = '900 104px "Noto Sans JP", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('やみぽ商店街', 512, 86);
    const t = mkTex(c), bm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.1 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(2 * ROAD_W + 1.4, 2.0, 0.4), [am, am, am, am, bm, bm]); band.position.set(0, 9.6, 0); arch.add(band);
  }
}
{ const opts = [null, { lit: 0.4, floor: 3.4 }, { lit: 0.5, winW: 1.6, winGap: 0.9 }, { lit: 0.35, floor: 3.0 }, null, { lit: 0.45, winW: 1.0 }, { lit: 0.55, floor: 3.3 }, { lit: 0.4, winW: 1.5, winGap: 1.2 }];
  city.backSlots.forEach((b, i) => { if (!opts[i]) return; const t = facade(14, b.h, { shop: false, glow: 0.7, ...opts[i] }); b.im.material = b.im.material.map((m) => (m === roofMat ? roofMat : t)); }); }
const lampPool = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffb868, 0, 16, 1.4); scene.add(l); return l; });

// ---------- track curves ----------
// 最終問題：商店街の通りから、選んだ側（cs）へ分かれて木組みの坂を上り、判定の地点（S_J）を過ぎて頂上、そのあと合流して商店街の上をジェットコースターで球場へ下る
//   （2026-12-22 街にしたので、坂は路面から約30mまで。左右の幅と高さは通り（車道の幅 12m）と店の高さに合わせた）
const TAIL = [[0, 14, -86], [4, 6.5, -112], [4.5, 3.2, -138], [2, 8, -160], [-2.5, 12, -178], [-4.5, 6, -204], [-4, 3.2, -236], [-1, 7.5, -262], [2, 3.8, -290], [0.5, 1.0, -312], [0, 0.16, -332], [0, 0.16, -390], [0, 0.16, -456]];
const HEAD = (cs) => [[0, YT, 20], [0, YT, 8], [cs * 2, YT + 0.6, -5], [cs * 4.5, YT + 9, -21], [cs * 4.6, YT + 26, -40], [cs * 4.6, YT + 30, -48], [cs * 3.6, YT + 27, -60], [cs * 1.5, YT + 18, -78]];
// 道中：分かれ道で A（左）/ B（右）の線路に分かれ、また合流する。どちらの線路にも大きなマンホール（判定の地点のすぐ先）
const MH_Z = -30.5, EXIT_Z = -80, LANE_X = 2.8;
const ROADPATH = (cs) => [[0, YT, 20], [0, YT, 12], [cs * 1.0, YT, 2], [cs * 2.6, YT, -10], [cs * LANE_X, YT, -18], [cs * LANE_X, YT, -44], [cs * 2.6, YT, -52], [cs * 1.0, YT, -64], [0, YT, -74], [0, YT, -86], [0, YT, -160], [0, YT, -620]];
const mkCurve = (pts) => new THREE.CatmullRomCurve3(pts.map(a => V(...a)), false, 'centripetal');
function makeFrames(curve, n = 900) {
  const L = curve.getLength(), P = [], T = [], h = [], bank = [];
  for (let i = 0; i <= n; i++) { const u = i / n; P.push(curve.getPointAt(u)); const t = curve.getTangentAt(u).normalize(); T.push(t); h.push(Math.atan2(t.x, -t.z)); }
  const ds = L / n, w = 14, BK = ROAD ? 0 : 15;   // 道中は路面なので、かたむけない
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w); let d = h[b] - h[a]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; bank.push(Math.max(-0.5, Math.min(0.5, d / ((b - a) * ds) * BK))); }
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
const mainF = ROAD ? makeFrames(mkCurve(ROADPATH(PICK)), 1400) : makeFrames(mkCurve([...HEAD(PICK), ...TAIL]));
const otherF = ROAD ? makeFrames(mkCurve(ROADPATH(-PICK).slice(1, 10)), 500) : makeFrames(mkCurve([...HEAD(-PICK).slice(1), TAIL[0], TAIL[1]]), 400);
const S_J = sAtZ(mainF, ROAD ? MH_Z + 2.4 : -40), S_SEG1 = S_J + 27;            // 判定の地点 / 途切れる区間の終わり
const S_GATE = sAtZ(mainF, ZD + CBZ + RIM + 8), S_END = mainF.L;   // 鍋の外壁（入口）/ 線路の終わり（マウンドの24m手前）
const S_OUT0 = sAtZ(mainF, -1);                              // 坂の上り口
const S_OTHER_END = sAtZ(otherF, -86);
const S_MH = sAtZ(mainF, MH_Z), S_HANG = S_MH - 1.15, S_EXIT = sAtZ(mainF, EXIT_Z), S_LAND = sAtZ(mainF, EXIT_Z - 6.5);   // 道中：落ちるマンホール / 出てくるマンホール / 着地
// 通りに渡した提灯の綱が、坂・ジェットコースターの線路とぶつかるか（z はくり返さない物の本来の座標）。
// トロッコ（監督の頭まで約2m）が下をくぐれる高さ、または線路が提灯より上を通るなら隠さない
const LANTERN_HIT = (() => {
  if (ROAD) return () => false;
  const hz = new Map(); for (const F of [mainF, otherF]) for (const P of F.P) { const k = Math.round(P.z); if (!hz.has(k)) hz.set(k, []); hz.get(k).push(P.y); }
  return (z) => { let lo = 1e9, hi = -1e9; for (let d = -2; d <= 2; d++) for (const y of hz.get(Math.round(z) + d) || []) { lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi >= 2.6 && lo <= 7.4; };
})();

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
const track = new THREE.Group(); far.add(track);
// 商店街の通りのまっすぐな線路。レールは far に入れる（ずらしても同じに見える）。
// 枕木は街と同じくり返しで置き、far の線路の始まり（z=20）より手前の分だけ出す（renderAt で数を変える）
{
  for (const sx of [-GAUGE, GAUGE]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, ZC0 - 20, 6), steel); r.rotation.x = Math.PI / 2; r.position.set(sx, YT + 0.16, 20 + (ZC0 - 20) / 2); track.add(r); }
}
const SLP_TOP = ZC0, SLP_N = Math.floor((ZC0 - ZC1) / 0.6);
const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.09, 0.24), woodMat, SLP_N);
for (let i = 0; i < SLP_N; i++) { _m4.makeTranslation(0, YT + 0.05, SLP_TOP - i * 0.6); sleepers.setMatrixAt(i, _m4); }
scene.add(sleepers);
// 判定のあと、不正解なら崩れ落ちる区間（正解ならそのまま残る）。最終問題だけ
const seg = new THREE.Group(); far.add(seg);
let segPivot = V(0, 0, 0);
// 道中のマンホール：線路はマンホールの上だけ切っておき、その部分の線路はふたにのせる（ふたが飛ぶと線路ごと飛ぶ）
const MH_R = 1.3, manholes = [];
if (!ROAD) {
  buildTrack3D(mainF, 0, S_J + 1, track, true);
  buildTrack3D(mainF, S_SEG1, S_GATE - 2, track, true);
  buildTrack3D(mainF, S_GATE - 2, S_END, track, false);
  buildTrack3D(otherF, 0, S_OTHER_END, track, true);
  buildTrack3D(mainF, S_J + 1, S_SEG1, seg, true);
  segPivot = frameAt(mainF, S_J + 14).P.clone();
  seg.children.forEach(c => c.position.sub(segPivot)); seg.position.copy(segPivot);
} else {
  const coverTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#4a4c52'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.strokeStyle = '#6a6e76'; x.lineWidth = 8; x.stroke();
    x.strokeStyle = '#34363c'; x.lineWidth = 5; for (let a = 0; a < 5; a++) { x.beginPath(); x.arc(128, 128, 30 + a * 19, 0, 7); x.stroke(); }
    for (let a = 0; a < 12; a++) { const q = a / 12 * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(q) * 30, 128 + Math.sin(q) * 30); x.lineTo(128 + Math.cos(q) * 106, 128 + Math.sin(q) * 106); x.stroke(); }
    x.fillStyle = '#5a5e66'; x.beginPath(); x.arc(128, 128, 30, 0, 7); x.fill(); x.fillStyle = '#2a2c30'; x.font = '900 30px "Noto Sans JP", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('やみぽ', 128, 130);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const coverMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.55, metalness: 0.5 }), rimMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7, metalness: 0.4 }), backMat = new THREE.MeshStandardMaterial({ color: 0x6a6e76, roughness: 0.8, metalness: 0.2 });
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const addMH = (F, s, kind) => {
    const f = frameAt(F, s), P = f.P.clone(); P.y = 0;
    const rim = new THREE.Mesh(new THREE.RingGeometry(MH_R, MH_R + 0.22, 40), rimMat); rim.rotation.x = -Math.PI / 2; rim.position.set(P.x, 0.02, P.z); far.add(rim);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(MH_R, 40), holeMat); hole.rotation.x = -Math.PI / 2; hole.position.set(P.x, 0.015, P.z); hole.visible = false; far.add(hole);
    const cover = new THREE.Group(); cover.position.set(P.x, 0, P.z); far.add(cover);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(MH_R, MH_R, 0.08, 40), [backMat, coverMat, backMat]); lid.position.y = 0.04; cover.add(lid);
    const g = new THREE.Group(); buildTrack3D(F, s - MH_R, s + MH_R, g, false); g.children.forEach(c => c.position.sub(P)); cover.add(g);   // ふたの上の線路
    const m = { P, cover, hole, kind, F, s }; manholes.push(m); return m;
  };
  const a = addMH(mainF, S_MH, 'fall'), b = addMH(otherF, sAtZ(otherF, MH_Z), 'other'), e = addMH(mainF, S_EXIT, 'exit');
  // 線路：マンホールの上だけ切る
  buildTrack3D(mainF, 0, S_MH - MH_R, track, false); buildTrack3D(mainF, S_MH + MH_R, S_EXIT - MH_R, track, false); buildTrack3D(mainF, S_EXIT + MH_R, mainF.L, track, false);
  const s0 = sAtZ(otherF, 7), s1 = sAtZ(otherF, -70), sm = sAtZ(otherF, MH_Z);
  buildTrack3D(otherF, s0, sm - MH_R, track, false); buildTrack3D(otherF, sm + MH_R, s1, track, false);
  // 分かれ道の看板（A は左・赤、B は右・緑。第1ステージと同じ色）
  const gantry = new THREE.Group(); gantry.position.set(0, 0, -5); far.add(gantry);
  const gm = new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.5, roughness: 0.5 });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7.6, 0.3), gm); p.position.set(sx * 5.6, 3.8, 0); gantry.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.35, 0.35), gm); beam.position.set(0, 7.4, 0); gantry.add(beam);
  for (const [L, col, sx] of [['A', '#e3142d', -1], ['B', '#088a4c', 1]]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 200; const x = c.getContext('2d');
    x.fillStyle = col; x.fillRect(0, 0, 256, 200); x.strokeStyle = '#ffffff'; x.lineWidth = 12; x.strokeRect(10, 10, 236, 180);
    x.fillStyle = '#ffffff'; x.font = '900 150px "Barlow Condensed", "Noto Sans JP", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(L, 128, 108);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.6 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.16), [gm, gm, gm, gm, pm, gm]); panel.position.set(sx * LANE_X, 6.0, 0.1); gantry.add(panel);
    // 分かれたあとの線路わきの立て看板（つり看板が問題の帯に隠れたあとも、どちらの線路か分かるように）
    for (const z of [-14, -25]) { const bd = new THREE.Group(); bd.position.set(sx * (LANE_X + 1.55), 0, z); far.add(bd);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), gm); post.position.y = 0.65; bd.add(post);
      const pn = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.0, 0.1), [gm, gm, gm, gm, pm, gm]); pn.position.y = 1.65; pn.rotation.y = -sx * 0.25; bd.add(pn); }
  }
}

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
const hangLight = FEINT ? new THREE.PointLight(0xffd8a8, 0, 14, 1.4) : null; if (hangLight) scene.add(hangLight);   // フェイント：宙ぶらりんのトロッコを照らす（正解・不正解で同じ）

// ---------- やみぽドーム ----------
// 中の造りは実在の球場を参考にした（2026-12-13 作り直し）：
//   グラウンドは両翼100m・中堅122mの扇形。外野フェンスは高さ4m。本塁の後ろは約18m。
//   客席は、ゆるやかな1階席（約15度）→ ぐるりと回る通路 → 2階席（約30度）。前は約61度の急な壁だった。
//   センターはバックスクリーン（濃い緑）とスコアボード。内野にはダグアウト、両翼にはポール。
const dome = new THREE.Group(); dome.position.set(0, 0, ZD); far.add(dome); dome.visible = !ROAD;   // 道中はドームを出さない（遠くて霧に隠れる）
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
  const cl = new THREE.PointLight(0xffc080, 5, 8, 1.6); cl.position.set(0, 1.7, -0.9); cart.add(cl); cart.userData.light = cl;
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
let speedDirty = true;   // 何も描いていないときは消し直さない（重さ対策）
function drawSpeedLines(time, amt) {
  amt = clamp01((amt - 0.45) / 0.55); if (amt <= 0.02 && !speedDirty) return;
  speedCtx.clearRect(0, 0, 1920, 1080); speedDirty = false; if (amt <= 0.02) return; speedDirty = true;
  const cx = 960, cy = 470;
  for (const L of SPEED_LINES) { const q = (time * 1.9 * L.sp + L.ph) % 1, r0 = 460 + q * 900, len = 90 + q * 320;
    speedCtx.strokeStyle = `rgba(225,236,255,${(0.05 + q * 0.26) * amt})`; speedCtx.lineWidth = L.w * (0.6 + q); speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(L.a) * r0, cy + Math.sin(L.a) * r0 * 0.62); speedCtx.lineTo(cx + Math.cos(L.a) * (r0 + len), cy + Math.sin(L.a) * (r0 + len) * 0.62); speedCtx.stroke(); }
}

// ---------- motion ----------
const CRUISE_V = 7, V_J = 24, DASH_V = 40;
const LOOP_A = 38, wrapZ = (z) => LOOP_A + (((z - LOOP_A) % SH_P) + SH_P) % SH_P;
let REAL = 0;
// 待ち時間を止めていた（HOLD_SEQ）ときは、止めを解いてから T_GO までのあいだにトロッコの速さを少し変えて、T_GO で ZREF に合わせる。
// こうすると発進したあと far（看板・坂・ドーム）をずらさなくてよく、遠くだけが急に迫って見えることがない
const cruiseZ = (real) => wrapZ(ZREF + CRUISE_V * (T_GO - real));
let relT = 0, relDelta = null;
function cruiseNow(t) {
  const z = cruiseZ(REAL);
  if (window.HOLD_SEQ != null) { relT = window.HOLD_SEQ; relDelta = null; return z; }
  if (t <= relT) return z;
  if (relDelta == null) { const zgo = cruiseZ(REAL + (T_GO - t)); relDelta = ((ZREF - zgo + 24) % SH_P + SH_P) % SH_P - 24; }   // -24〜+12：逆走しない向きにとる
  return wrapZ(z + relDelta * ease((t - relT) / (T_GO - relT)));
}
const goS = () => 20 - ZREF;
// 線路の上の位置（道のり s）。判定の地点までは正解も不正解も同じ
function sOf(t) {
  if (t < T_OUT) return herm(t, T_GO, goS(), CRUISE_V, T_OUT, S_OUT0 + 2, 11);     // 加速して商店街を走り、坂の上り口へ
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
if (!ROAD && !OK && QS.get('img')) {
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
// 道中（?q=1〜4）：分かれ道を走って判定の地点へ。正解はそのまま走りつづける。
// 不正解はマンホールのふたが開いて落ち、先のマンホールのふたを飛ばして飛び出し、線路に戻って走りつづける
function roadS(t) {
  if (t < T_J) return herm(t, T_GO, goS(), CRUISE_V, T_J, S_J, FEINT ? 5.5 : 14);
  if (FEINT && (OK || t < T_RELAND)) {   // フェイント：ブレーキをかけて穴の縁で止まる → 正解だけ、ふたが戻ってから走り出す（不正解は飛び出して着地したあと、下の今までどおりの走り）
    if (t < T_HANG) return herm(t, T_J, S_J, 5.5, T_HANG, S_HANG, 0);
    const t0 = T_FEINT + 0.7; if (!OK || t < t0) return S_HANG;
    const t1 = t0 + 2.4, s1 = S_HANG + 6 * 2.4, t2 = t1 + 3, s2 = s1 + (12 + 7) / 2 * 3;
    return t < t1 ? herm(t, t0, S_HANG, 0, t1, s1, 12) : t < t2 ? herm(t, t1, s1, 12, t2, s2, 7) : s2 + 7 * (t - t2); }
  if (OK || t >= T_RELAND) { const t0 = OK ? T_J : T_RELAND, s0 = OK ? S_J : S_LAND, v0 = OK ? 14 : 9, t1 = t0 + 4.5, s1 = s0 + (v0 + 7) / 2 * 4.5;
    return t < t1 ? herm(t, t0, s0, v0, t1, s1, 7) : s1 + 7 * (t - t1); }
  return herm(t, T_J, S_J, 14, T_MH, S_MH, 9);
}
const hangPitch = (t) => -0.3 * ease((t - (T_HANG - 0.15)) / 0.35) - 0.035 * Math.sin(Math.PI * 2 * 0.8 * Math.max(0, t - T_HANG + (window.S2_HANG || 0))) * ease((t - T_HANG) / 0.4);   // 前のめりで、ぐらぐら
function roadState(t) {
  if (FEINT && t >= T_J && t < (OK ? T_FEINT + 0.7 : T_FALL)) {   // フェイント：縁で宙ぶらりん（正解・不正解で同じ）。正解はふたが戻ると起き上がる
    const s = roadS(t), f = frameAt(mainF, s), r = OK ? ease((t - (T_FEINT + 0.38)) / 0.2) : 0, P = f.P.clone().add(V(0, OK ? 0.12 * Math.sin(Math.PI * clamp01((t - (T_FEINT + 0.4)) / 0.3)) : 0, 0));
    const v = t < T_HANG ? Math.abs(roadS(t + 0.01) - roadS(t - 0.01)) / 0.02 : 0;
    return { fall: { f, P, pitch: t < T_HANG - 0.15 ? 0 : hangPitch(t) * (1 - r) }, speed: v, phase: 'hang' };
  }
  if (OK || t < T_MH || t >= T_RELAND) {
    const s = roadS(t), v = Math.abs(roadS(t + 0.01) - roadS(t - 0.01)) / 0.02, f = frameAt(mainF, s);
    if (!OK && t < T_RELAND + 0.35) f.P = f.P.clone().add(V(0, 0.3 * Math.sin(Math.PI * clamp01((t - T_RELAND) / 0.35)), 0));   // 着地ではずむ
    const bump = Math.abs(s - S_MH) < MH_R || Math.abs(s - S_EXIT) < MH_R ? 1.6 : 1;                                             // ふたの上でがたん
    return { f, s, speed: v, rat: clamp01(v / 16) * bump + 0.25, phase: 'road' };
  }
  if (FEINT && t < T_EMERGE) {   // フェイントの不正解：宙ぶらりんから、そのままドボン
    const dt = t - T_FALL, f = frameAt(mainF, S_HANG + 1.0 * ease(dt / 0.45)), p0 = hangPitch(T_FALL);
    return { fall: { f, P: f.P.clone().add(V(0, -12 * dt * dt, 0)), pitch: Math.max(-1.1, p0 - 2.6 * dt) }, speed: 0, phase: 'fall', hidden: dt > 0.8 };
  }
  if (t < T_EMERGE) {   // 落ちる：前のめりに穴へ
    const dt = t - T_MH, dd = Math.max(0, dt - 0.12), f = frameAt(mainF, S_MH + 2.2 * dt * Math.max(0, 1 - dt)), P = f.P.clone().add(V(0, -12 * dd * dd, 0));
    return { fall: { f, P, pitch: dt < 0.12 ? -0.12 * Math.sin(Math.PI * dt / 0.12) : -Math.min(1.1, 2.6 * dd) }, speed: 0, phase: 'fall', hidden: dt > 0.85 };
  }
  // 飛び出す：先のマンホールから勢いよく飛び出して、線路に着地
  const k = clamp01((t - T_EMERGE) / (T_RELAND - T_EMERGE)), f = frameAt(mainF, lerp(S_EXIT, S_LAND, k));
  return { fall: { f, P: f.P.clone().add(V(0, -2.6 + 2.6 * k + 3.0 * Math.sin(Math.PI * k), 0)), pitch: 0.5 * Math.cos(Math.PI * k) * (1 - k) }, speed: 9, phase: 'emerge' };
}
// カートの状態（t だけで決まる）
function cartState(t) {
  if (t < T_GO) { const z = cruiseNow(t); window.__cruiseZ = z; return { f: frameAt(mainF, 20 - z), speed: CRUISE_V, rat: 0.45, phase: 'cruise' }; }
  if (ROAD) return roadState(t);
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
  // トロッコを隠すときも明かりの数は変えない（数が変わると全部の材質の作り直しが起き、落ちる瞬間に一瞬止まるため）
  { const show = !st.hidden; if (cart.userData.shown !== show) { cart.userData.shown = show; cart.children.forEach((c) => { if (!c.isLight) c.visible = show; }); cart.userData.light.intensity = show ? 5 : 0; } }
  if (st.f) { applyPose(cart, st.f); if (st.rat) rattle(cart, REAL, st.rat); }
  else if (st.fall) { applyPose(cart, st.fall.f); cart.position.copy(st.fall.P); cart.rotateX(st.fall.pitch); }
  else if (st.hop) { cart.position.copy(st.hop.pos); cart.rotation.set(st.hop.pitch, 0, 0); }
  else { cart.position.copy(st.slide.pos); cart.rotation.set(0, st.slide.yaw, st.slide.roll); }
}
// すべるときの土けむり（あらかじめ道すじに並べておく）
const dustPuffs = [];
{
  const add = (t0, pos, big) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dustTex, color: 0x6a5a4c, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { t0, pos, vel: V((rand() - 0.5) * 2.6, 0.5 + rand() * 1.6, (rand() - 0.5) * 2.6 + 1.2), big, life: 1.3 + rand() * 0.7 }; scene.add(s); dustPuffs.push(s); };
  if (ROAD) {
    if (!OK) { const l = frameAt(mainF, S_LAND).P; for (let i = 0; i < 6; i++) add(T_RELAND + rand() * 0.08, l.clone().add(V((rand() - 0.5) * 1.4, 0.2, (rand() - 0.5) * 1.0)), 0.8); }
  } else {
  const t0 = OK ? T_RAILEND : T_BOUNCE, z0 = OK ? END_P.z : BOUNCE_Z;
  for (let i = 0; i < 46; i++) { const te = lerp(t0, T_STOP - 0.05, i / 46), p = slidePose(te, t0, z0, OK ? 0 : BOUNCE_X).pos; add(te, p.clone().add(V((rand() - 0.5) * 1.6, 0.25, (rand() - 0.5) * 1.2)), 1); }
  if (!OK) for (let i = 0; i < 16; i++) add(T_LAND + rand() * 0.08, V(PICK * LAND_X + (rand() - 0.5) * 2.4, 0.3, LAND_Z + (rand() - 0.5) * 2), 1.8);
  }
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
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: (kind === 'sad' ? 6.4 : kind === 'round' ? 5.6 : 6.4) * (ext ? 1.6 : 1), map: sparkTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true, fog: false }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts);
  FWS.push({ t0, kind, c, R, pat, pts, col, tw: pat.map(() => rand() * 6.28), rise: kind === 'sad' ? 2.4 : 0.9 });
}
if (ROAD) { /* 道中は花火なし */ }
else if (!OK) addFW(T_FW + 2.9, 'sad', 0, 150, 18, 0xf0a060);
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
  { const k = ROAD ? 0 : ease((t - (T_GATE - 1.5)) / 1.5); amb.intensity = lerp(0.5, 1.0, k); hemi.intensity = lerp(0.45, 0.95, k); }
  // くり返さない物（far）：待ち時間はトロッコとの距離を一定に保ち、発進したら 1.2 秒で本来の位置へ
  const DZ = t < T_GO ? cruiseNow(t) - ZREF : (20 - goS() - ZREF) * (1 - ease((t - T_GO) / 1.2));
  far.position.z = DZ;
  scene.fog.density = ROAD ? FOG_D : FOG_D * (1 - ease((t - T_OUT) / (T_J + 4 - T_OUT)));   // 遠くは夜霧。最終問題は坂を上るころから晴れてドームが見えてくる
  const st = cartState(t);
  if (window.S2_RATE != null && window.S2_RATE < 1) { st.speed *= window.S2_RATE; if (st.rat) st.rat = st.rat * window.S2_RATE + 0.12 * (1 - window.S2_RATE); }
  window.CART_SPEED = /cruise|climb|coaster|field|road|emerge/.test(st.phase) ? st.speed : 0;
  placeCart(st);
  const sp01 = clamp01(st.speed / DASH_V);
  let cam, shake = 0.045 * sp01;

  // --- camera ---
  if (ROAD && st.phase !== 'cruise' && (FEINT ? t < T_HANG || (OK ? t >= T_FEINT + 1.4 : t >= T_RELAND + 1.1) : OK || t < T_MH || t >= T_RELAND + 1.1)) {   // 道中：トロッコの後ろからついていく
    const lift = OK ? ease((t - (T_REV - 0.2)) / 0.6) * (1 - ease((t - (T_REV + 2.6)) / 0.9)) : 0;   // 正解：金色の線路が監督の向こうまで見えるよう、少しだけ上から
    cam = { ...chase(st.f || st.fall.f, 4.4 + 0.8 * lift, 2.15 + 1.3 * lift, 9 + 7 * lift, 0.4), fov: 46 + 16 * sp01 };
  } else if (ROAD && st.phase !== 'cruise') {   // 道中の不正解：穴をのぞきこむ → 先のマンホールへ → 飛び出しを見る → またトロッコの後ろへ
    const T_A = FEINT ? T_HANG : T_MH, cMH = chase(frameAt(mainF, FEINT ? S_HANG : S_MH - 0.1), 4.4, 2.15, 9, 0.4), H = manholes[0].P, E = manholes[2].P;   // フェイントは縁で止まったところから穴をのぞく
    const a = ease((t - T_A) / 0.7); let A = { pos: cMH.pos.clone().add(V(0, 1.4 * a, 1.2 * a)), look: cMH.look.clone().lerp(H.clone().add(V(0, -0.3, -1.5)), ease((t - T_A) / 0.5)), fov: 46 };
    if (FEINT) {   // フェイント：縁で止まったら、横（2本の線路のあいだ）から見る。穴の上に前のめりで宙ぶらりんなのが分かるように（正解・不正解で同じ）
      const B = { pos: V(PICK * (LANE_X - 5.0), 2.9, H.z + 4.6), look: V(PICK * LANE_X, 0.4, H.z + 0.3), fov: 46 };
      A = mix({ ...chase(st.fall ? st.fall.f : st.f, 4.4, 2.15, 9, 0.4), fov: 46 }, B, ease((t - T_HANG) / 0.8)); }
    const X = { pos: E.clone().add(V(-PICK * 1.8, 2.3, 6.6)), look: E.clone().add(V(0, 1.6, -2.5)), fov: 54 };
    const X2 = t > T_EMERGE ? { ...X, look: X.look.clone().lerp((st.fall ? st.fall.P : st.f.P).clone().add(V(0, 0.8, 0)), 0.6 * ease((t - T_EMERGE) / 0.4)) } : X;
    if (FEINT && OK && t >= T_FEINT + 0.5) {   // フェイントの正解：穴をのぞく画から、少し上からついていく画へ
      const lift = ease((t - (T_REV - 0.2)) / 0.6), c = chase(st.f || st.fall.f, 4.4 + 0.8 * lift, 2.15 + 1.3 * lift, 9 + 7 * lift, 0.4);
      cam = mix(A, { ...c, fov: 46 + 16 * sp01 }, ease((t - (T_FEINT + 0.5)) / 0.9));
    } else if (t < T_FALL + 1.38) { cam = A; shake = 0.08 * (1 - clamp01((t - T_A) / 0.5)); if (FEINT && t >= T_FEINT) shake += 0.07 * (1 - clamp01((t - T_FEINT) / 0.4)); }
    else if (t < T_RELAND + 0.1) { cam = mix(A, X2, ease((t - (T_FALL + 1.38)) / (T_POP - 0.3 - (T_FALL + 1.38)))); shake = t > T_POP - 0.25 ? 0.12 * (1 - clamp01((t - T_POP) / 0.7)) : 0; if (t > T_RELAND) shake += 0.08 * (1 - clamp01((t - T_RELAND) / 0.3)); }
    else { const c = chase(st.f, 4.4, 2.15, 9, 0.4), XL = { ...X, look: X.look.clone().lerp(st.f.P.clone().add(V(0, 0.8, 0)), 0.6) }; cam = mix(XL, { ...c, fov: 46 + 16 * sp01 }, ease((t - (T_RELAND + 0.1)) / 1.0)); }
  } else if (st.phase === 'cruise' || st.phase === 'climb' || st.phase === 'coaster' || st.phase === 'field') {
    const out = clamp01(((st.s ?? -99) - S_OUT0) / 30);
    const c = chase(st.f, lerp(4.4, 5.6, out), lerp(2.15, 2.7, out), lerp(9, 14, out), st.phase === 'coaster' ? 0.7 : 0.4);
    if (t < T_GO + 0.6) { const w = 1 - clamp01((t - T_GO) / 0.6); c.pos.x += Math.sin(REAL * 1.05) * 0.4 * w; c.look.x += Math.sin(REAL * 1.05 + 0.5) * 0.15 * w; }
    cam = { ...c, fov: 46 + 16 * sp01 };
    // 坂を上りはじめた直後：カメラがふわりと上がって、月明かりのドーム全体を見せる（判定の前なので、正解も不正解も同じ）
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
  if ((!OK || FEINT) && t > T_J - 0.3 && t < T_J + 0.3) shake += 0.05;
  setCam(cam, shake);
  drawSpeedLines(REAL, st.phase === 'stop' ? 0 : sp01 * (st.phase === 'fly' ? 0.75 : 1));

  // --- 街灯：カメラに近い街灯だけ本物の明かりにする ---
  //     （2026-12-22 見直し）前後の窓に入る街灯だけを使い、窓の端では明るさを0まで下げてから入れ替える（9mごとに明かりがぱっと点かないように）
  { const cp0 = camera.position, near = city.lamps.filter(p => { const r = p.z - cp0.z; return r > -18 && r < 14; });
    lampPool.forEach((l, i) => { const p = near[i]; if (!p) { l.intensity = 0; return; } const r = p.z - cp0.z, d = p.distanceTo(cp0);
      l.position.copy(p); l.intensity = 7 * (1 - ease((-r - 13) / 5)) * (1 - ease((r - 9) / 5)) * (1 - ease((d - 30) / 10)); }); }
  // --- 枕木（くり返し）：far の線路の始まりより手前の分だけ ---
  sleepers.count = Math.max(0, Math.min(SLP_N, Math.ceil((SLP_TOP - (20 + DZ) - 0.15) / 0.6)));
  // --- 提灯：坂・ジェットコースターとぶつかる綱だけ隠す ---
  //     待ち時間のあいだは隠さない（流れてくる綱が遠くで消えたり出たりすると、くり返しの継ぎ目に見えるため）。
  //     発進したら、ぶつかる綱だけを 0.6 秒で小さくして消す（そのころ A・B の箱が画面をはけていく）
  { const q = new THREE.Quaternion(), sc = V(1, 1, 1), ZX = V(0, 0, 1), shrink = 1 - ease((t - T_GO) / 0.6), key = !ROAD && t >= T_GO ? shrink : 1;
    if (city.lanternKey !== key) { city.lanternKey = key;   // 変わったときだけ書き直す（重さ対策）
    city.lanterns.forEach((z, k) => { const g = !ROAD && t >= T_GO && LANTERN_HIT(z) ? shrink : 1;
      city.lanternPos[k].forEach((p, i) => { _m4.compose(p, q.identity(), sc.set(g, g, g)); city.lanternMesh.setMatrixAt(k * 9 + i, _m4); city.haloMesh.setMatrixAt(k * 9 + i, _m4); });
      city.ropePos[k].forEach((r, i) => { q.setFromAxisAngle(ZX, r.ang); _m4.compose(r.c, q, sc.set(g * r.len, g, g)); city.ropeMesh.setMatrixAt(k * 10 + i, _m4); }); });
    city.lanternMesh.instanceMatrix.needsUpdate = true; city.ropeMesh.instanceMatrix.needsUpdate = true; city.haloMesh.instanceMatrix.needsUpdate = true; } }
  // --- 道中のマンホール ---
  if (ROAD) manholes.forEach((m) => {
    const t0 = m.kind === 'fall' ? T_J + 0.02 : m.kind === 'exit' ? T_POP : 1e9, on = (!OK || (FEINT && m.kind === 'fall')) && t >= t0, dt = t - t0;
    m.hole.visible = on; m.cover.position.copy(m.P); m.cover.rotation.set(0, 0, 0);
    if (!OK && m.kind === 'exit' && t > T_POP - 0.4 && t < T_POP) { const r = (t - (T_POP - 0.4)) / 0.4; m.cover.position.y = 0.07 * r * Math.abs(Math.sin(t * 55)); m.cover.rotation.set(0.05 * r * Math.sin(t * 47), 0, 0.05 * r * Math.sin(t * 61)); }   // 飛ぶ前にガタガタ
    if (!on || m.kind === 'other') return;
    // ふた：落ちる方は横へはね飛ばされる（カメラの前をふさがない高さ）。出てくる方は真上へ高く飛ぶ
    const T = m.kind === 'fall' ? 0.6 : 1.5, v0 = m.kind === 'fall' ? 3.0 : 12, g = 2 * v0 / T, side = m.kind === 'fall' ? PICK * 3.4 : PICK * 4.8, k = Math.min(dt, T), u = k / T;
    m.cover.position.set(m.P.x + side * (1 - (1 - u) * (1 - u)), Math.max(0, v0 * k - 0.5 * g * k * k), m.P.z + (m.kind === 'exit' ? -3.0 : -1.0) * u);
    m.cover.rotation.set((m.kind === 'fall' ? 2 : 4) * Math.PI * k / T, 0, dt > T ? 0.06 * Math.sin(30 * (dt - T)) * Math.exp(-3 * (dt - T)) : 0.4 * Math.sin(Math.PI * k / T) * Math.sign(side));
    if (FEINT && OK && m.kind === 'fall' && t >= T_FEINT) {   // フェイントの正解：はね飛んだふたが、くるっと戻ってきて穴をふさぐ（線路ごと元どおり）
      const r = clamp01((t - T_FEINT) / 0.42), e = ease(r), a = t - (T_FEINT + 0.42);
      m.cover.position.set(lerp(m.P.x + side, m.P.x, e), 1.9 * Math.sin(Math.PI * r), lerp(m.P.z - 1.0, m.P.z, e));
      m.cover.rotation.set(-2 * Math.PI * e, 0, a > 0 ? 0.05 * Math.sin(34 * a) * Math.exp(-5 * a) : -0.3 * Math.sin(Math.PI * r) * Math.sign(side));
      m.hole.visible = r < 1;
    }
  });

  if (hangLight) { const H = manholes[0].P; hangLight.position.set(PICK * (LANE_X - 2.2), 3.2, H.z + 1.6); hangLight.intensity = 9 * ease((t - T_HANG) / 0.6) * (1 - ease((t - (T_FEINT + 0.9)) / 0.8)); }
  // --- 途切れる区間 ---
  if (OK) { seg.visible = true; seg.position.copy(segPivot); seg.rotation.set(0, 0, 0); }
  else { const k = clamp01((t - (T_J - 0.3)) / 1.3); seg.visible = k < 1; seg.position.set(segPivot.x, segPivot.y - k * k * 46, segPivot.z); seg.rotation.set(-k * 0.55, 0, k * 0.3 * PICK); }

  // --- 正解：金色の線路ときらめき ---
  const reveal = OK ? clamp01((t - T_REV) / 1.0) : 0, gfade = 1 - clamp01((t - (T_REV + 3.6)) / 0.8);
  glowRails.forEach(m => { m.visible = reveal > 0 && gfade > 0; if (m.visible) { const n = m.geometry.index.count; m.geometry.setDrawRange(0, Math.floor(n * reveal / 3) * 3); } });
  glowMat.opacity = 0.95 * gfade; glowHaloMat.opacity = 0.25 * gfade;
  if (reveal > 0 && gfade > 0) { railLight.position.copy(cart.position).add(V(0, 1, -6)); railLight.intensity = 12 * gfade; } else railLight.intensity = 0;
  const cp = cart.position;
  goldSparks.forEach(sp => { const q = OK ? clamp01((t - T_REV - 0.2 - sp.userData.delay) / 1.1) : 0; sp.material.opacity = q > 0 && q < 1 ? Math.sin(q * Math.PI) * (0.5 + 0.5 * Math.sin(REAL * 40 + sp.userData.ph)) : 0; const sz = sp.userData.size * (0.6 + q); sp.scale.set(sz, sz, sz); sp.position.set(cp.x + sp.userData.dir.x * q, cp.y + 1.0 + sp.userData.dir.y * q, cp.z + sp.userData.dir.z * q); sp.visible = sp.material.opacity > 0; });

  // --- 車輪の火花（正解：球場の中でブレーキ）---
  const brk = !ROAD && OK && t > T_RAILEND - 1.6 && t < T_RAILEND + 0.25 ? 1 : 0;
  wheelSparks.forEach((s, i) => {
    s.visible = !!brk && i / wheelSparks.length <= 0.9; if (!s.visible) { s.material.opacity = 0; return; }
    const life = 0.3, a = (REAL + s.userData.off * life) % life;
    s.position.set(cp.x + s.userData.side + s.userData.vx * a * 0.4, cp.y + 0.2 + s.userData.vy * a - 6 * a * a, cp.z + 0.45 + s.userData.vz * a);
    s.material.opacity = 1 - a / life; const sz = s.userData.size * 1.3; s.scale.set(sz, sz, sz);
  });

  // --- 土けむり ---
  dustPuffs.forEach(s => { const u = s.userData, a = t - u.t0; s.visible = a > 0 && a < u.life; if (!s.visible) { s.material.opacity = 0; return; } const k = a / u.life; s.material.opacity = (1 - k) * 0.5 * Math.min(1, a / 0.12); const sc = (0.8 + k * 3.2) * u.big; s.scale.set(sc, sc, sc); s.position.set(u.pos.x + u.vel.x * a, u.pos.y + u.vel.y * a * (1 - 0.3 * k), u.pos.z + u.vel.z * a); });

  // --- 照明が順に点く ---
  let on = 0;
  banks.forEach((b, i) => { const a = t - (T_LIGHT0 + i * LIGHT_STEP), k = a <= 0 ? 0 : a < 0.08 ? 1.5 : a < 0.16 ? 0.5 : 1; on += Math.min(1, k); const c = k <= 0 ? 0x2a2e35 : 0xffffff; b.lamps.forEach(l => l.material.color.setHex(k > 0 && k < 1 ? 0xb8c4d8 : c)); b.halo.material.opacity = 0.7 * Math.min(1.2, k); b.halo.visible = k > 0; });
  const lit = on / banks.length;
  stadHemi.intensity = 1.5 * lit; stadDir.intensity = 1.25 * lit; sbMat.forEach(m => m.color.setScalar(lit));   // 照明が点くまでは消えている（静けさのあいだは文字を出さない）

  // --- 不正解：巨大な画像。判定のあと空に現れ、飛び込んだ瞬間に消える ---
  if (failImg) { const a = clamp01((t - (T_J + 0.5)) / 0.5), gone = t >= T_IMG; failImg.visible = a > 0 && !gone; failImg.material.opacity = a; }

  cutFade.style.opacity = Math.max(0, 1 - Math.abs(t - T_CUT) / (t < T_CUT ? 0.4 : 0.6));

  drawFireworks(t);
  drawUI(window.S2_UIT != null ? window.S2_UIT : t, { OK, PICK, POINTS_BEFORE, MARKS, T: window.S2_TIMES });
  renderer.render(scene, camera);
  return true;
};

// 開いたときに、あとで出てくる物の描き方（シェーダー）と絵を先に用意しておく（本番の途中で一瞬止まらないように）
{ const tmp = []; scene.traverse((o) => { if (!o.visible && o !== dome) { tmp.push(o); o.visible = true; } }); renderer.compile(scene, camera);
  scene.traverseVisible((o) => { if ((o.isSprite || o.isPoints || tmp.includes(o)) && o.material && o.material.map) renderer.initTexture(o.material.map); }); tmp.forEach((o) => { o.visible = false; }); }
buildUI({ OK, PICK, POINTS_BEFORE, MARKS, Q: QQ, QN, FEINT });
window.S2_ZREF = ZREF; window.S2_LOOP = SH_P;
window.S2_INFO = { S_J, S_GATE, S_END, coaster: S_GATE - S_J };
window.S2_STATS = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries });   // 重さの目安（1コマで描く回数と三角形の数）
window.ready = true;
const T_START = QS.get('t') ? +QS.get('t') : 0;
renderAt(T_START);
