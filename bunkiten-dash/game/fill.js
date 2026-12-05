/* 分岐点ダッシュ!!：配信画面の文字・ポイント・ランプ・結果カードを、表示ページから渡された内容で入れ替える。
   演出ページ（ok3d / fail3d / q43d / q4ng3d / q5ok3d / q5ng3d）が読み込む。
   window.BD_FILL(c) を呼ぶと入れ替わる。c = {
     n: 何問目(1〜5), text: 問題文, a: Aの答え, b: Bの答え,
     pick: 'A'|'B'（監督の選択）, ok: 正解か,
     before: その問題の前のポイント, after: その問題のあとのポイント,
     hist: [true/false,...]（前の問題までの正誤）, hide: true なら文字を全部隠す（始まる前） } */
(function () {
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const RED = '#e3142d', GRN = '#088a4c';

/* 長い文字は、枠に収まるまで少しずつ小さくする（いちばん小さくても min px） */
function fit(el, max, min) {
  if (!el) return;
  el.style.fontSize = max + 'px';
  const box = el.parentElement;
  for (let s = max; s >= min; s -= 2) {
    el.style.fontSize = s + 'px';
    if (el.scrollWidth <= el.clientWidth + 1 && box.scrollHeight <= box.clientHeight + 1) return;
  }
}
const pct = (s) => (s / 9 * 100).toFixed(2) + '%';   // 演出は 9 秒の時間割（1% = 0.09 秒）

const lampHTML = {
  o: '<div style="width:58px;height:58px;border-radius:50%;background:#088a4c;border:4px solid #3fc07a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:900">◯</div>',
  x: '<div style="width:58px;height:58px;border-radius:50%;background:#b3121f;border:4px solid #ff7a7a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:900">✕</div>',
  f: (i) => `<div style="width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,0.06);border:4px solid rgba(242,207,110,0.3);box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:30px;font-weight:900;color:rgba(242,207,110,0.5)">${i}</div>`,
  cur: (i, ok) => `<div style="position:relative;width:58px;height:58px">
    <div class="cpick abs" style="left:0;top:0;width:58px;height:58px;border-radius:50%;background:#3a2a10;border:4px solid #f2cf6e;box-sizing:border-box;box-shadow:0 0 16px 4px rgba(242,207,110,0.55);display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900;color:#f2cf6e">${i}</div>
    ${ok ? '<div class="cver abs" style="left:0;top:0;width:58px;height:58px;border-radius:50%;background:#088a4c;border:4px solid #3fc07a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900">◯</div>'
         : '<div class="cver abs" style="left:0;top:0;width:58px;height:58px;border-radius:50%;background:#b3121f;border:4px solid #ff7a7a;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:900">✕</div>'}
  </div>`
};

function result(c) {
  const R = window.RESULT; if (!R) return;
  $$('.veil,.card,.bd-result-style').forEach(e => e.remove());
  const w0 = $('.shake > .bdfade'); if (w0) { w0.replaceWith(...w0.childNodes); }
  const ok = R.clear, pts = c.after, perfect = ok && pts >= 10;
  const at = R.at, cardAt = at + (ok ? 0.5 : 0.3), cardIn = cardAt + 0.4, cnt0 = cardIn + 0.3, cnt1 = cnt0 + Math.max(0.4, Math.min(1.3, 0.13 * pts)), stamp = cnt1 + 0.2;
  window.RESULT_TIMES = { at, cardAt, cnt0, cnt1, stamp: perfect ? stamp : null, pts };
  const st = document.createElement('style'); st.className = 'bd-result-style';
  st.textContent = `
  @property --pt { syntax: '<integer>'; initial-value: 0; inherits: false; }
  .bdfade { animation: bdfade 9s linear forwards; } @keyframes bdfade { 0%,${pct(cardAt - 0.2)} { opacity:1 } ${pct(cardAt)},100% { opacity:0 } }
  .veil { opacity:0; animation: bdveil 9s linear forwards; } @keyframes bdveil { ${ok
      ? `0%,${pct(at)} { opacity:0; background:#fff } ${pct(at + 0.5)} { opacity:1; background:#fff } ${pct(at + 0.9)},100% { opacity:.88; background:#fff6dc }`
      : `0%,${pct(at)} { opacity:0 } ${pct(at + 0.25)},100% { opacity:.82 }`} }
  .card { opacity:0; animation: bdcard 9s cubic-bezier(.2,.8,.2,1) forwards; } @keyframes bdcard { 0%,${pct(cardAt)} { opacity:0; transform:translateY(40px) scale(.96) } ${pct(cardIn)},100% { opacity:1; transform:none } }
  .count { animation: bdcn 9s linear forwards; counter-reset: pt var(--pt); } .count::after { content: counter(pt); }
  @keyframes bdcn { 0%,${pct(cnt0)} { --pt: 0 } ${pct(cnt1)},100% { --pt: ${pts} } }
  .stamp { opacity:0; animation: bdst 9s ease-out forwards; } @keyframes bdst { 0%,${pct(stamp - 0.13)} { opacity:0; transform:rotate(-12deg) scale(2.2) } ${pct(stamp)} { opacity:1; transform:rotate(-12deg) scale(.92) } ${pct(stamp + 0.13)},100% { opacity:1; transform:rotate(-12deg) scale(1) } }`;
  document.head.append(st);
  // 5問ぶんの◯✕（遊ばなかった問題は「－」）
  const marks = [0, 1, 2, 3, 4].map(i => i < c.n - 1 ? (c.hist[i] ? 'o' : 'x') : i === c.n - 1 ? (c.ok ? 'o' : 'x') : '-');
  const lamps = marks.map((m, i) => {
    const col = m === 'o' ? ['#088a4c', '#3fc07a', '◯'] : m === 'x' ? ['#b3121f', '#ff7a7a', '✕'] : ['rgba(128,128,128,.25)', 'rgba(128,128,128,.45)', '－'];
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="width:96px;height:96px;border-radius:50%;background:${col[0]};border:6px solid ${col[1]};box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:52px;font-weight:900;color:#fff">${col[2]}</div><div style="font-size:30px;font-weight:900;color:${ok ? '#6b5a3a' : '#c9b48a'}">第${i + 1}問</div></div>`;
  }).join('');
  const stage = $('.shake');
  // 結果カードが出る前に、問題文・答えの帯・ポイント枠・結果の帯を消す（文字の上に文字を重ねない）
  const wrap = document.createElement('div'); wrap.className = 'abs bdfade'; wrap.style.cssText = 'left:0;top:0;width:1920px;height:1080px';
  [...stage.children].forEach(e => { if (!/ワイプ/.test(e.textContent)) wrap.append(e); });
  stage.prepend(wrap);
  stage.insertAdjacentHTML('beforeend', `<div class="abs veil" style="left:0;top:0;width:1920px;height:1080px;background:${ok ? '#fff' : '#0b0705'}"></div>
  <div class="abs card" style="left:300px;top:200px;width:1200px;height:760px;box-sizing:border-box;border-radius:40px;padding:8px;background:linear-gradient(160deg,#f6d77a 0%,#b8862c 38%,#f2cf6e 62%,#8a5f1a 100%);box-shadow:0 24px 60px rgba(0,0,0,.45)">
    <div style="position:relative;width:100%;height:100%;box-sizing:border-box;border-radius:32px;background:${ok ? '#fffaf0' : '#1d1510'};display:flex;flex-direction:column;align-items:center;padding:40px 56px">
      <div style="font-size:40px;font-weight:900;color:${ok ? '#8a5f1a' : '#c9b48a'};letter-spacing:.06em">DUO MISSION!! 分岐点ダッシュ!!</div>
      <div class="num" style="font-size:132px;line-height:1.05;white-space:nowrap;color:${ok ? '#e3142d' : '#ff8a8a'};margin-top:8px">${ok ? 'MISSION CLEAR' : 'MISSION FAILED'}</div>
      <div style="display:flex;gap:28px;margin-top:28px">${lamps}</div>
      <div style="display:flex;align-items:baseline;gap:16px;margin-top:8px;color:${ok ? '#1a1a1a' : '#fff'}"><span style="font-size:56px;font-weight:900">獲得ポイント</span><span class="num count" style="font-size:160px;line-height:.9;color:${ok ? '#b8862c' : '#ffe08a'}"></span><span style="font-size:64px;font-weight:900">pt</span></div>
      ${ok ? '' : '<div style="font-size:44px;font-weight:900;color:#c9b48a;margin-top:4px">獲得ポイントはそのまま</div>'}
      ${perfect ? '<div class="abs stamp" style="left:400px;bottom:14px;border:10px solid #e3142d;border-radius:24px;padding:4px 28px;color:#e3142d;font-size:60px;font-family:Barlow Condensed,sans-serif;font-style:italic;font-weight:800;background:rgba(255,250,240,.9)">PERFECT!!</div>' : ''}
    </div>
  </div>`);
}

window.BD_FILL = function (c) {
  const stage = $('.stage'); if (!stage) return;
  stage.style.visibility = c.hide ? 'hidden' : 'visible';
  const kind = document.body.dataset.kind;   // ok / fail / q4 / q4ng / q5ok / q5ng
  // 問題
  $$('.f-n').forEach(e => e.textContent = c.n);
  const q = $('.f-q'); if (q) { q.textContent = c.text || ''; fit(q, 60, 44); }
  $$('.f-a').forEach(e => e.textContent = c.a || '');
  $$('.f-b').forEach(e => e.textContent = c.b || '');
  $$('.slideA .f-a, .slideB .f-b').forEach(e => fit(e, 60, 44));
  const fitLine = (e, max, min) => { e.style.whiteSpace = 'nowrap'; e.style.overflow = 'hidden'; e.style.textOverflow = 'ellipsis'; e.style.minWidth = '0'; e.style.flex = '0 1 auto';
    for (let s = max; s >= min; s -= 2) { e.style.fontSize = s + 'px'; if (e.scrollWidth <= e.clientWidth + 1) break; } };
  // 「監督の選択」の札と、答えの帯の札：選んだ方にだけ付ける
  $$('.pick, .verdict, .chiptag').forEach(e => e.remove());
  const P = c.pick === 'A' ? $('.slideA') : $('.slideB'), col = c.pick === 'A' ? RED : GRN;
  if (P) P.insertAdjacentHTML('afterbegin', `<div class="pick abs" style="left:24px;top:-34px;background:${col};color:#fff;font-size:40px;font-weight:900;border-radius:14px;padding:2px 20px">監督の選択</div>`);
  // 選ばなかった方の箱を薄くする「dimA」は、箱がはける動きを上書きして箱が残ってしまうことがあるので使わない
  $$('.dimA').forEach(e => e.classList.remove('dimA'));
  const chips = $$('.chip'), ch = chips[c.pick === 'A' ? 0 : 1];
  const ch2 = chips[c.pick === 'A' ? 1 : 0];
  if (ch2 && kind === 'fail') ch2.insertAdjacentHTML('beforeend', `<span class="chiptag cver" style="margin-left:auto;flex:none;background:${GRN};color:#fff;border-radius:12px;padding:0 14px;white-space:nowrap">◯ 正解</span>`);
  if (ch) ch.insertAdjacentHTML('beforeend', `<span class="chiptag" style="margin-left:auto;flex:none;position:relative;display:inline-block;width:220px;height:60px"><span class="cpick abs" style="right:0;top:0;background:${col};color:#fff;border-radius:12px;padding:0 14px;white-space:nowrap">監督の選択</span><span class="cver abs" style="right:0;top:0;background:${c.ok ? GRN : '#1a1a1a'};color:#fff;border-radius:12px;padding:0 14px;white-space:nowrap">${c.ok ? '◯ 正解！' : '✕ 不正解'}</span></span>`);
  $$('.chip .f-a, .chip .f-b').forEach(e => fitLine(e, 44, 32));
  // ポイント枠
  const sg = $('.f-stage'); if (sg) sg.textContent = '第' + c.n + '問 ';
  const L = $('.f-lamps');
  if (L) L.innerHTML = [1, 2, 3, 4, 5].map(i => i < c.n ? (c.hist[i - 1] ? lampHTML.o : lampHTML.x) : i === c.n ? lampHTML.cur(i, c.ok) : lampHTML.f(i)).join('');
  const p4 = $('.p4'), p2 = $('.p2'), half = $('.half');
  if (p4) p4.textContent = c.before;
  if (p2) p2.textContent = c.after;
  const zero = kind === 'fail' && c.before === 0;   // 0pt のときは ÷2 を出さない
  if (half) half.style.display = zero ? 'none' : '';
  // 結果の帯
  const b1 = $('.f-b1'); if (b1) b1.textContent = b1.textContent.replace(/^[AB] の先は/, c.pick + ' の先は');
  const b2a = $('.f-b2a'), b2b = $('.f-b2b');
  if (kind === 'fail') { if (zero) { b2a.textContent = 'まだ 0pt…'; b2b.textContent = '第' + (c.n + 1) + '問で取り返せ！'; } else { b2a.textContent = '気を取り直して…'; b2b.textContent = '第' + (c.n + 1) + '問へ再出発！'; } }
  if (kind === 'ok' && b2b) b2b.textContent = '第' + (c.n + 1) + '問へ！';
  if (kind === 'q4ng' && b2b) b2b.textContent = '獲得 ' + c.after + 'pt はそのまま！';
  // 文字の大きさ合わせは、配信用の字体が読み込まれてからもう一度やり直す（先に別の字体で測ると、あとで文字がはみ出して「…」で切れる）
  const refit = () => {
    if (q) fit(q, 60, 44);
    $$('.slideA .f-a, .slideB .f-b').forEach(e => fit(e, 60, 44));
    $$('.chip .f-a, .chip .f-b').forEach(e => fitLine(e, 44, 32));
    [b2a, b2b].forEach(e => { if (e) fitLine(e, e === b2b ? 72 : 44, 36); });
  };
  refit();
  if (document.fonts) { document.fonts.ready.then(refit); setTimeout(refit, 1500); setTimeout(refit, 4000); }
  result(c);
  window.BD_CONTENT = c;
};

/* 箱が左右から戻ってくる（表示ページが［第○問を出す］で呼ぶ。演出の時計とは別に動く） */
window.BD_INTRO = function () {
  const o = { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)', id: 'free', fill: 'backwards' };
  const a = $('.slideA'), b = $('.slideB'), q = $('.f-qband'), pl = $('.f-plate');
  if (a) a.animate([{ translate: '-980px 0' }, { translate: '0 0' }], o);
  if (b) b.animate([{ translate: '980px 0' }, { translate: '0 0' }], o);
  if (q) q.animate([{ translate: '0 -260px' }, { translate: '0 0' }], Object.assign({}, o, { delay: 0 }));
  if (pl) pl.animate([{ opacity: 0.4 }, { opacity: 1 }], Object.assign({}, o, { duration: 500 }));
};
})();
