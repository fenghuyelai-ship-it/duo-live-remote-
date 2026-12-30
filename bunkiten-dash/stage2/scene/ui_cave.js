// 分岐点ダッシュ!! 後半戦（遠隔操作版）の文字まわり・洞窟版。表示ページが時刻を渡して1コマずつ描く。問題と答えはこのファイルに入っていない
const clamp01 = (a) => a < 0 ? 0 : a > 1 ? 1 : a;
const ease = (a) => a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
const fade = (t, a, b) => clamp01((t - a) / (b - a));
const RED = '#e3142d', GREEN = '#088a4c';
let el = {};

// 文字の幅をはかって、1行に入るいちばん大きい文字の大きさを選ぶ（どれも入らなければ最小にして折り返す）
let measureCtx = null;
function textWidth(text, px) {
  try {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    if (measureCtx) { measureCtx.font = `900 ${px}px 'Noto Sans JP', sans-serif`; return measureCtx.measureText(text).width; }
  } catch (e) { /* 測れないときは下の目安で */ }
  let w = 0; for (const ch of text) w += /[\x20-\x7e]/.test(ch) ? 0.58 : 1;   // 目安：全角1文字＝1em、半角＝0.58em
  return w * px;
}
const fit = (text, maxW, sizes) => sizes.find((px) => textWidth(text, px) <= maxW) ?? sizes[sizes.length - 1];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
const darkLamp = (n, size, fs) => `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#2a2016;border:4px solid #5a4a30;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:${fs}px;font-weight:900;color:#6a5a40">${n}</div>`;

const lampHTML = (m, size, fs) => m === 'o'
  ? `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#088a4c;border:${size > 60 ? 6 : 4}px solid #3fc07a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:${fs}px;font-weight:900;color:#fff">◯</div>`
  : `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#b3121f;border:${size > 60 ? 6 : 4}px solid #ff7a7a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:${fs}px;font-weight:900;color:#fff">✕</div>`;

export function buildUI({ OK, PICK, POINTS_BEFORE, MARKS, Q, QN = 5, FEINT = false }) {
  const stage = document.getElementById('stage');
  const pickA = PICK < 0, L = pickA ? 'A' : 'B', pc = pickA ? RED : GREEN;
  const prev = MARKS.slice(0, QN - 1);
  const road = QN < 5, half = Math.round(POINTS_BEFORE / 2);
  const final = OK ? POINTS_BEFORE + 2 : road ? half : POINTS_BEFORE, marks = [...prev, OK ? 'o' : 'x'];
  const qFs = fit(Q.q, 850, [60, 44]), panFs = (t) => fit(t, 610, [60, 44]), chipFs = (t) => fit(t, 440, [44, 32]);
  const panel = (id, letter, text, col, left) => `
  <div id="${id}" class="abs" style="left:${left}px;top:266px;width:712px;height:546px;box-sizing:border-box;background:#fff;border:10px solid ${col};border-radius:48px;box-shadow:0 10px 0 #000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:0 40px;text-align:center">
    <div class="pickTag abs" style="left:24px;top:-34px;background:${col};color:#fff;font-size:40px;font-weight:900;border-radius:14px;padding:2px 20px;opacity:0">監督の選択</div>
    <div class="num" style="font-size:150px;line-height:0.9;color:${col}">${letter}</div>
    <div style="font-size:${panFs(text)}px;font-weight:900;line-height:1.3">${esc(text)}</div>
  </div>`;
  const chip = (id, letter, text, col, left, chosen) => `
  <div id="${id}" class="abs" style="left:${left}px;top:252px;width:800px;box-sizing:border-box;background:#fff;border:6px solid ${col};border-radius:20px;box-shadow:0 6px 0 #000;padding:4px 24px;display:flex;align-items:center;gap:16px;font-size:44px;font-weight:900;opacity:0">
    <span class="num" style="font-size:64px;color:${col};line-height:1">${letter}</span><span style="font-size:${chipFs(text)}px">${esc(text)}</span>
    ${chosen ? `<span style="margin-left:auto;position:relative;display:inline-block;width:220px;height:60px"><span id="cpick" class="abs" style="right:0;top:0;background:${col};color:#fff;border-radius:12px;padding:0 14px;white-space:nowrap">監督の選択</span><span id="cver" class="abs" style="right:0;top:0;background:${OK ? GREEN : '#1a1a1a'};color:#fff;border-radius:12px;padding:0 14px;white-space:nowrap;opacity:0">${OK ? '◯ 正解！' : '✕ 不正解'}</span></span>` : ''}
  </div>`;
  stage.innerHTML = `
  <div id="qband" class="abs" style="left:400px;top:45px;width:1120px;height:186px;box-sizing:border-box;background:#fff;border:4px solid #000;border-radius:40px;box-shadow:0 8px 0 #000;display:flex;align-items:center;gap:28px;padding:0 40px">
    <div style="flex:none;display:flex;align-items:baseline;justify-content:center;gap:4px;width:160px;height:120px;box-sizing:border-box;padding-top:4px;border-radius:22px;background:${RED};color:#fff"><div style="font-size:40px;font-weight:900">Q</div><div class="num" style="font-size:96px;line-height:1">${QN}</div></div>
    <div id="qtext" style="font-size:${qFs}px;font-weight:900;line-height:1.15">${esc(Q.q)}</div>
  </div>
  ${panel('panA', 'A', Q.a, RED, 108)}${panel('panB', 'B', Q.b, GREEN, 1110)}
  ${chip('chipA', 'A', Q.a, RED, 130, pickA)}${chip('chipB', 'B', Q.b, GREEN, 990, !pickA)}
  <div id="big" class="abs" style="left:0;top:330px;width:1920px;text-align:center;font-size:110px;font-weight:900;color:#fff;-webkit-text-stroke:12px #000;paint-order:stroke fill;opacity:0;transform-origin:50% 100%">${FEINT ? 'あっ！' : OK ? (road ? '線路は…つながっていた！' : '') : road ? 'あっ！' : '線路が…ない！？'}</div>
  ${FEINT ? `<div id="big2" class="abs" style="left:0;top:330px;width:1920px;text-align:center;font-size:110px;font-weight:900;color:${OK ? '#ffe08a' : '#fff'};-webkit-text-stroke:12px #000;paint-order:stroke fill;opacity:0;transform-origin:50% 100%">${OK ? '…と思いきや！？' : '…やっぱりダメだー！'}</div>` : ''}
  <div id="plate" class="abs" style="left:1226px;top:828px;width:668px;height:228px;box-sizing:border-box;padding:7px;border-radius:26px;background:linear-gradient(160deg,#f6d77a 0%,#b8862c 38%,#f2cf6e 62%,#8a5f1a 100%);box-shadow:0 10px 24px rgba(0,0,0,0.6)">
    <div style="position:relative;width:100%;height:100%;box-sizing:border-box;border-radius:20px;background:radial-gradient(120% 140% at 30% 0%,#3a2a1e 0%,#1d1510 60%,#120c08 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,0.08),inset 0 -6px 14px rgba(0,0,0,0.6);padding:10px 40px 12px 26px;color:#fff">
      <div style="display:flex;align-items:baseline;justify-content:space-between;font-size:40px;font-weight:900;color:#f2cf6e;letter-spacing:0.02em;border-bottom:3px solid rgba(242,207,110,0.35);padding-bottom:4px"><span>第${QN}問 <span style="color:#c9b48a">／ 全5問</span></span><span style="color:#c9b48a">1問 2pt</span></div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px">
        <div style="display:flex;gap:10px">${prev.map(m => lampHTML(m, 58, 30)).join('')}
          <div style="position:relative;width:58px;height:58px">
            <div id="lampNow" class="abs" style="left:0;top:0;width:58px;height:58px;border-radius:50%;background:#3a2a10;border:4px solid #f2cf6e;box-sizing:border-box;box-shadow:0 0 16px 4px rgba(242,207,110,0.55);display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900;color:#f2cf6e">${QN}</div>
            <div id="lampVer" class="abs" style="left:0;top:0;opacity:0">${lampHTML(OK ? 'o' : 'x', 58, 32)}</div>
          </div>${Array.from({ length: 5 - QN }, (_, i) => darkLamp(QN + 1 + i, 58, 30)).join('')}
        </div>
        <div style="display:flex;align-items:baseline;gap:6px;position:relative">
          <div style="position:relative;width:110px;height:118px"><div id="pts" class="num abs" style="right:0;bottom:-8px;font-size:128px;line-height:1;color:#ffe08a;text-shadow:0 0 18px rgba(255,200,80,0.55),0 3px 0 #7a5417">${POINTS_BEFORE}</div></div>
          <div style="font-size:44px;font-weight:900;color:#f2cf6e">pt</div>
          <div id="plus" class="abs" style="left:-10px;top:-92px;background:${OK ? GREEN : '#b3121f'};color:#fff;font-size:48px;font-weight:900;border-radius:14px;padding:0 16px;border:3px solid ${OK ? '#3fc07a' : '#ff7a7a'};opacity:0">${OK ? '+2' : '÷2'}</div>
        </div>
      </div>
    </div>
  </div>
  <div id="band" class="abs" style="left:30px;top:846px;width:800px;box-sizing:border-box;background:rgba(10,10,10,0.95);border:4px solid ${OK ? '#ffd84a' : '#ff8a8a'};border-radius:28px;padding:16px 32px;color:#fff;transform:translateX(-900px)">
    <div style="font-size:44px;font-weight:900;white-space:nowrap">${L} の先は…${road ? (OK ? 'まっすぐつづく線路！' : '線路が途切れていた！') : OK ? '球場へつづく線路！' : '線路が途切れていた！'}</div>
    <div class="num" style="font-size:112px;line-height:1;color:${OK ? '#ffd84a' : '#ff8a8a'};white-space:nowrap">${OK ? '正解 +2pt' : road ? '不正解 ÷2' : '不正解'}</div>
  </div>
  ${road ? `<div id="band2" class="abs" style="left:30px;top:846px;width:800px;box-sizing:border-box;background:rgba(10,10,10,0.95);border:4px solid #ffd84a;border-radius:28px;padding:16px 32px;color:#fff;transform:translateX(-900px)">
    <div style="font-size:44px;font-weight:900;white-space:nowrap">${QN === 4 && OK ? 'いよいよ…' : OK ? 'このまま奥へ…' : final === 0 ? 'まだ 0pt…' : '気を取り直して…'}</div>
    <div style="font-size:72px;font-weight:900;line-height:1.3;color:#ffd84a;white-space:nowrap">${QN === 4 ? '最終問題へ！' : OK ? `第${QN + 1}問へ！` : final === 0 ? `第${QN + 1}問で取り返せ！` : `第${QN + 1}問へ再出発！`}</div>
  </div>` : ''}
  <div id="veil" class="abs" style="left:0;top:0;width:1920px;height:1080px;background:#04060f;opacity:0"></div>
  <div id="card" class="abs" style="left:360px;top:190px;width:1200px;height:740px;box-sizing:border-box;border-radius:40px;padding:8px;background:linear-gradient(160deg,#f6d77a 0%,#b8862c 38%,#f2cf6e 62%,#8a5f1a 100%);box-shadow:0 24px 60px rgba(0,0,0,.6);opacity:0">
    <div style="position:relative;width:100%;height:100%;box-sizing:border-box;border-radius:32px;background:radial-gradient(120% 120% at 50% 0%,#1b2a55 0%,#0c1430 60%,#070b1c 100%);display:flex;flex-direction:column;align-items:center;padding:40px 56px;color:#fff">
      <div style="font-size:40px;font-weight:900;color:#f2cf6e;letter-spacing:.06em">DUO MISSION 分岐点ダッシュ!!</div>
      <div class="num" style="font-size:120px;line-height:1.05;white-space:nowrap;color:#ffe08a;margin-top:6px">RESULT</div>
      <div style="display:flex;gap:28px;margin-top:26px">${marks.map((m, i) => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px">${lampHTML(m, 96, 52)}<div style="font-size:30px;font-weight:900;color:#c9d2ee">第${i + 1}問</div></div>`).join('')}</div>
      <div style="display:flex;align-items:baseline;gap:16px;margin-top:22px"><span style="font-size:56px;font-weight:900">獲得ポイント</span><span id="count" class="num" style="font-size:160px;line-height:.9;color:#ffe08a;min-width:150px;text-align:right">0</span><span style="font-size:64px;font-weight:900">pt</span></div>
      ${final >= 10 ? `<div id="stamp" class="abs num" style="right:30px;top:268px;border:10px solid ${RED};border-radius:24px;padding:4px 28px;color:#ff5a6a;border-color:#ff5a6a;font-size:60px;background:rgba(10,14,34,.85);opacity:0">PERFECT!!</div>` : ''}
    </div>
  </div>
`;
  for (const id of ['qband', 'panA', 'panB', 'chipA', 'chipB', 'cpick', 'cver', 'big', 'plate', 'lampNow', 'lampVer', 'pts', 'plus', 'band', 'veil', 'card', 'count', 'stamp', 'big2', 'band2']) el[id] = document.getElementById(id);
  el.pickTag = (pickA ? el.panA : el.panB).querySelector('.pickTag');
  el.final = final; el.road = road; el.half = half;
}

export function drawUI(t, { OK, POINTS_BEFORE, T }) {
  const { T_PICK, T_GO, T_J, T_UIOUT, T_CARD, T_FEINT } = T;
  const TV = T.T_V != null ? T.T_V : T_FEINT != null ? T_FEINT : T_J;   // ◯✕・帯・ポイントの起点（フェイントでは［結末］から）
  const out = 1 - fade(t, T_UIOUT, T_UIOUT + 0.4);
  el.qband.style.opacity = out;
  const sl = ease(fade(t, T_GO, T_GO + 0.33));
  el.panA.style.transform = `translateX(${-980 * sl}px)`; el.panB.style.transform = `translateX(${980 * sl}px)`;
  el.panA.style.opacity = el.panB.style.opacity = t < T_GO + 0.5 ? 1 : 0;
  el.pickTag.style.opacity = t >= T_PICK ? 1 : 0;
  const ch = fade(t, T_GO + 0.12, T_GO + 0.35);
  for (const c of [el.chipA, el.chipB]) { c.style.opacity = ch * out; c.style.transform = `translateY(${-20 * (1 - ch)}px)`; }
  const ver = t >= TV + 0.3;
  el.cpick.style.opacity = ver ? 0 : 1; el.cver.style.opacity = ver ? 1 : 0;
  el.lampNow.style.opacity = ver ? 0 : 1; el.lampVer.style.opacity = ver ? 1 : 0;
  // 判定のひとこと（道中①③④の正解「線路は…つながっていた！」だけは、◯・帯・ポイントが出そろったあとに出す）
  { const a = t - (OK && el.road && T_FEINT == null ? TV + 1.9 : T_J + 0.05), o = a < 0 ? 0 : 1 - fade(a, 1.35, 1.6), s = a < 0 ? 0.6 : a < 0.1 ? 0.8 + 3.2 * a : a < 0.2 ? 1.12 - 1.2 * (a - 0.1) : 1; el.big.style.opacity = o; el.big.style.transform = `scale(${s})`; }
  if (el.big2) { const a = t - (T_FEINT + 0.05), o = a < 0 ? 0 : 1 - fade(a, 1.35, 1.6), s = a < 0 ? 0.6 : a < 0.1 ? 0.8 + 3.2 * a : a < 0.2 ? 1.12 - 1.2 * (a - 0.1) : 1; el.big2.style.opacity = o; el.big2.style.transform = `scale(${s})`; }
  // 結果の帯
  { const i = ease(fade(t, TV + 0.9, TV + 1.2)), o = ease(fade(t, TV + 4.2, TV + 4.5)); el.band.style.transform = `translateX(${-900 * (1 - i) - 900 * o}px)`; }
  // ダッシュに入ったら、次の問題へ向かう帯に入れ替える（第1ステージと同じ）
  if (el.band2) { const i = ease(fade(t, T.T_DASH + 0.4, T.T_DASH + 0.8)); el.band2.style.transform = `translateX(${-900 * (1 - i)}px)`; }
  // ポイント枠
  el.plate.style.opacity = out;
  if (OK || el.road) { const k = fade(t, TV + 1.5, TV + 1.7); el.pts.textContent = k >= 0.5 ? el.final : POINTS_BEFORE; el.pts.style.transform = `scale(${1 + 0.4 * Math.sin(Math.PI * k)})`;
    const a = t - (TV + 1.1); el.plus.style.opacity = a < 0 ? 0 : 1 - fade(a, 0.9, 1.1); el.plus.style.transform = `scale(${a < 0 ? 0.5 : a < 0.1 ? 0.5 + 7 * a : 1})`; }
  // 結果カード（花火のあと）
  el.veil.style.opacity = 0.78 * fade(t, T_CARD - 0.7, T_CARD);
  { const k = ease(fade(t, T_CARD, T_CARD + 0.45)); el.card.style.opacity = k; el.card.style.transform = `translateY(${40 * (1 - k)}px) scale(${0.96 + 0.04 * k})`; }
  el.count.textContent = Math.round(el.final * ease(fade(t, T_CARD + 0.9, T_CARD + 2.5)));
  if (el.stamp) { const a = t - (T_CARD + 3.1); el.stamp.style.opacity = a < 0 ? 0 : 1; el.stamp.style.transform = `rotate(-10deg) scale(${a < 0 ? 2.2 : a < 0.14 ? 2.2 - 9.1 * a : a < 0.28 ? 0.92 + 0.57 * (a - 0.14) : 1})`; }
}
