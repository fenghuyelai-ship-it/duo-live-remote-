(function(){
'use strict';
const Q=new URLSearchParams(location.search);
const LAYER=(document.body.dataset.layer||'all');document.body.classList.add('L-'+LAYER);
const MONITOR=Q.has('monitor');           // 操作画面の中のモニター（音なし）
const $=id=>document.getElementById(id);
const stage=$('stage'),board=$('board'),fx=$('fx'),dim=$('dim');
const SUITS=[['♠','g'],['♥','r'],['♦','r'],['♣','g']];
const COLORS={r:'#e3142d',g:'#088a4c'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- 画面を窓の大きさに合わせる（OBSでは1920×1080のまま） ---------- */
function fit(){const s=Math.min(innerWidth/1920,innerHeight/1080);stage.style.transform=s===1?'':`scale(${s})`;}
addEventListener('resize',fit);fit();

/* ---------- 位置（お嬢のレイアウト図に準拠） ---------- */
const COLX=[48,512,976,1440],ROWY=[72,392,712];
const SLOTS=[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[3,1],[0,2],[1,2],[2,2],[3,2]].map(([c,r])=>({x:COLX[c],y:ROWY[r]}));
const ZOOM={x:304,y:144,w:1104,h:752};   // 右の合計欄とのすき間32

/* ---------- 問題ファイルの読み取り（操作画面と同じ書式） ---------- */
function parseMondai(t){
  const out=[];String(t||'').split(/^\s*-{3,}\s*$/m).forEach(b=>{
    const lines=b.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(!lines.length)return;
    let ans=0;const q=[];
    lines.forEach(l=>{const m=l.match(/^正答\s*[:：]\s*([0-9０-９]+)/);if(m)ans=parseInt(m[1].replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)),10);else q.push(l);});
    out.push({lines:q.slice(0,3),answer:ans});
  });
  return out.slice(0,11).map((q,i)=>({id:'q'+(i+1),lines:q.lines,answer:q.answer,status:'idle'}));
}

/* ---------- 効果音（bj_sound.js） ---------- */
BJS.setAllow(()=>!(MONITOR||LAYER==='back'));
const sfx=(n,f)=>BJS.sfx(n,f),stopSounds=()=>BJS.stopSounds();

/* ---------- 表示中の状態 ---------- */
let S={questions:parseMondai(window.BJ_MONDAI_TEXT),focus:null,total:0,result:null,base:null,challenger:'',ticker:''};
let shownTotal=0,busy=false,pending=null,lastFx=-1,abortFx=0;

function suitOf(i){return SUITS[i%4];}
function stageScale(){const m=/scale\(([\d.]+)\)/.exec(stage.style.transform||'');return m?+m[1]:1;}
function fitLines(el,maxW,maxH,base){
  // 1行5文字×3行が基準。はみ出しそうなら全体を縮める
  el.style.fontSize=base+'px';
  // 中央寄せではみ出た分は scrollWidth に出ないので、行ごとの幅を測る
  let w=0;[...el.children].forEach(c=>{const r=document.createRange();r.selectNodeContents(c);w=Math.max(w,r.getBoundingClientRect().width/(stageScale()||1));});
  const h=el.scrollHeight;const k=Math.min(1,maxW/Math.max(w,1),maxH/h);
  if(k<1)el.style.fontSize=Math.floor(base*k)+'px';
}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function cardHTML(q,i,big){
  const [s,c]=suitOf(i);const col=COLORS[c];
  return `<div class="inner" style="--sc:${col}">
    <div class="face front" style="--sc:${col}">
      <div class="corner tl">?<small>${s}</small></div><div class="corner br">?<small>${s}</small></div>
      <div class="qtext">${q.lines.map(l=>`<div>${esc(l)}</div>`).join('')}</div>
    </div>
    <div class="face back" style="--sc:${col}">
      <div class="corner tl">${q.answer}<small>${s}</small></div><div class="corner br">${q.answer}<small>${s}</small></div>
      ${big?'':'<div class="opentag">OPEN</div>'}
      <div class="ans">${q.answer}</div><div class="anssuit">${s}</div>
      <div class="ansq">${esc(q.lines.join(' '))}</div>
    </div></div><div class="shine"></div>`;
}
function buildBoard(){
  board.innerHTML='';
  S.questions.forEach((q,i)=>{
    const p=SLOTS[i];if(!p)return;
    const d=document.createElement('div');d.className='card';d.id='card_'+q.id;d.style.left=p.x+'px';d.style.top=p.y+'px';
    d.innerHTML=cardHTML(q,i,false);board.appendChild(d);
    fitLines(d.querySelector('.qtext'),432-112,288-64,64);   // 左右56の余白（角の記号と離す）
    {const aq=d.querySelector('.ansq');let f=30;aq.style.fontSize=f+'px';while(f>24&&aq.scrollHeight>aq.clientHeight+1){f-=2;aq.style.fontSize=f+'px';}}
  });
}
let boardKey='';
function render(){
  if(!dealing){document.body.classList.toggle('prestart',S.started===false);}
  const key=JSON.stringify(S.questions.map(q=>[q.id,q.lines,q.answer]));
  if(key!==boardKey){boardKey=key;buildBoard();}
  S.questions.forEach(q=>{
    const d=$('card_'+q.id);if(!d)return;
    d.classList.toggle('done',q.status==='done');
    d.classList.toggle('away',S.focus===q.id);
    d.classList.toggle('dimmed',!!S.focus&&S.focus!==q.id);
    d.classList.toggle('grey',(S.result==='stop'||S.result==='bust')&&q.status!=='done');
  });
  // 拡大表示（再読み込み直後などは演出なしで置く）
  const z=fx.querySelector('.zoom');
  if(S.focus&&!z){const qi=S.questions.findIndex(q=>q.id===S.focus);if(qi>=0){makeZoom(qi,true);dim.className='on';}}
  if(!S.focus&&z){z.remove();}
  if(!S.focus&&!fx.querySelector('.big'))dim.className='';
  setTotal(S.tut?S.tut.total:S.total,false);
  renderTut();
  $('who').innerHTML=S.challenger?`<span>ゲストDUO</span>${esc(S.challenger)}`:'<span>DUO MISSION!!</span>BLACK JACK';
  $('tickText').textContent=tickerText();
  const jb=$('jbadge');jb.style.display=S.judge?'block':'none';jb.textContent=S.judge==='challenger'?'ゲストDUOの勝ち':S.judge==='house'?'運営の勝ち':S.judge==='draw'?'引き分け':'';jb.style.color=S.judge==='house'?'#e3142d':S.judge==='draw'?'#4a5560':'#088a4c';
  const b=S.base;$('house').style.visibility=(S.result==='bj'||S.result==='bust')?'hidden':'';  // BJ・バーストは運営のダイスなし：基礎点の「？」も出さない
  $('house').classList.toggle('unset',!(b&&b.shown));$('house').classList.toggle('hbust',!!(b&&b.shown&&b.value>21));$('houseVal').textContent=(b&&b.shown)?b.value:'？';$('houseLbl').innerHTML=(b&&b.shown&&b.value>21)?'HOUSE<br>BUST':'HOUSE<br>基礎点';
  if(S.wipeLabel!==undefined)$('wipeLabel').textContent=S.wipeLabel||'GUEST DUO';
  applyWipe();
  $('wipeLabel').style.display=(S.wipeLabel==='')?'none':'';
}
/* ---------- ルール説明（2026-12-04 お嬢：配る前・演出はなし・さらっと） ---------- */
const TUT_CARD={id:'tut',lines:['たこの足は','何本？'],answer:8,status:'done'};
const TUT_SPOTS=[[{x:32,y:56,w:1856,h:960}],[{x:304,y:112,w:1088,h:760}],[{x:512,y:392,w:432,h:288},{x:1440,y:248,w:432,h:128}],[{x:512,y:392,w:432,h:288},{x:1440,y:248,w:432,h:128}],[{x:736,y:336,w:448,h:288}],[]];
let tutEl=null,tutKey='';
let tutPrev=null,tutPrevI=-1;  // 前の場面の光の場所（次の場所へ滑らせる）
function renderTut(){
  const t=S.tut&&S.started===false?S.tut:null;
  const key=t?JSON.stringify(t):'';if(key===tutKey)return;tutKey=key;
  if(!tutEl){tutEl=document.createElement('div');tutEl.id='tut';document.body.appendChild(tutEl);}
  document.body.classList.toggle('tutsum',!!(t&&t.i>=2&&t.i<=3));
  if(!t){tutEl.innerHTML='';tutEl.style.display='none';tutPrev=null;tutPrevI=-1;return;}
  tutEl.style.display='block';
  /* 2026-12-04 小さな動き（お嬢）：光は前の場所から滑って移る／見出しは横から入る／カードはふわっと・めくり・＋8はポン／STOPは弾む。どれも1秒以内 */
  const sp=TUT_SPOTS[t.i]||[],first=!tutPrev,from=tutPrev||sp,D='0.45s';  // 説明のはじめは小さい四角から広げず、その場にふわっと出す
  const fromOf=(r,k)=>from[k]||from[0]||{x:r.x+r.w/2-40,y:r.y+r.h/2-40,w:80,h:80};
  const holes=sp.map((r,k)=>{const f=fromOf(r,k);return `<rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="24" fill="#000">`+
    ['x','y','width','height'].map((a,n)=>`<animate attributeName="${a}" from="${[f.x,f.y,f.w,f.h][n]}" to="${[r.x,r.y,r.w,r.h][n]}" dur="${D}" fill="freeze" calcMode="spline" keySplines=".2 .8 .2 1" keyTimes="0;1"/>`).join('')+`</rect>`;}).join('');
  const rings=sp.map((r,k)=>{const f=fromOf(r,k);return `<div class="tring" data-to="${r.x-8},${r.y-8},${r.w+16},${r.h+16}" style="left:${f.x-8}px;top:${f.y-8}px;width:${f.w+16}px;height:${f.h+16}px"></div>`;}).join('');
  let extra='';
  if(t.i===1){extra+=`<div class="zoom tzoom tpop" style="left:320px;top:144px;width:1056px;height:640px">${cardHTML(Object.assign({},TUT_CARD,{status:'idle'}),0,true)}<div class="zribbon">CHOOSE!</div><div class="zsub">この問題に挑戦！</div></div>`;}  // 本番の拡大と同じ見た目・同じ文字の大きさ（答えはまだ）
  if(t.i>=2&&t.i<=3){extra+=`<div class="card done tcard${t.i===2&&tutPrevI===1?' tflip':''}" style="left:512px;top:392px">${cardHTML(TUT_CARD,0,false)}</div>`;}
  if(t.i===2){extra+=`<div class="tplus tbang">＋8</div>`;}
  if(t.i===4){extra+=`<div class="tstop tbounce"><b>STOP</b><span>好きなところで</span></div>`;}
  tutEl.innerHTML=`<svg width="1920" height="1080" class="tdim${first?' tfade':''}"><defs><mask id="tmask"><rect width="1920" height="1080" fill="#fff"/>${holes}</mask></defs>
    <rect width="1920" height="1080" fill="rgba(8,20,14,${sp.length?.62:.35})" mask="url(#tmask)"/></svg>${extra}${rings}
    <div class="thead tslide"><span class="tstep">ルール説明 ${t.i+1}/${t.n}</span>${esc(t.title)}</div>`;
  const zq=tutEl.querySelector('.tzoom .qtext');if(zq)fitLines(zq,1056-220,640-180,172);
  const q=tutEl.querySelector('.tcard .qtext');if(q)fitLines(q,432-112,288-64,64);
  requestAnimationFrame(()=>requestAnimationFrame(()=>tutEl.querySelectorAll('.tring').forEach(e=>{const [x,y,w,h]=e.dataset.to.split(',');Object.assign(e.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});})));
  // 小さな音（読み直したときの途中の場面では鳴らさない）
  if(t.i!==tutPrevI&&(tutPrevI!==-1||t.i===0)){sfx('tutnext');if(t.i===2){setTimeout(()=>sfx('tutpop'),720);setTotal(0,false);setTimeout(()=>{if(S.tut&&S.tut.i===2)setTotal(8,false);},900);}if(t.i===4)setTimeout(()=>sfx('tutstop'),120);}  // ＋8はカードのあと、合計はそのあと（カード→＋8→合計の順）
  tutPrev=sp.length?sp:tutPrev;tutPrevI=t.i;
}
function tickerText(){
  if(S.ticker)return S.ticker;
  const t=S.total;
  if(S.judge==='challenger')return '★ ゲストDUOの勝ち！ おめでとうございます！ ★ ゲストDUO '+t+(t>21?'（バースト）':'')+(S.base&&S.base.shown?' ／ 運営 '+S.base.value:'');
  if(S.judge==='house')return '運営の勝ち！ ゲストDUO '+t+(t>21?'（バースト）':'')+(S.base&&S.base.shown?' ／ 運営 '+S.base.value:'')+' ― またの挑戦をお待ちしております';
  if(S.judge==='draw')return '引き分け！ ゲストDUO '+t+' ／ 運営 '+(S.base&&S.base.shown?S.base.value:'');
  if(S.result==='bj'||(t===21&&!S.result))return '♠♥ ブラックジャック達成！ おめでとうございます！ ♦♣';
  if(S.result==='bust')return 'バースト… 合計 '+t+'（21オーバー）';
  if(S.result==='stop')return 'ストップ！ 合計 '+t+' で勝負！';
  if(t>21)return 'バースト… 合計 '+t+'（21オーバー）';
  if(t>=18)return '⚠ DANGER ZONE ⚠ あと '+(21-t)+' でブラックジャック！ 次の1問、引くか止めるか――';
  return '好きな問題を選んで、正答の数字を積み上げよう ♠ 合計21でブラックジャック ♥ 22以上はバースト ♦ ストップはいつでもOK ♣';
}
function setTotal(n,anim){
  shownTotal=n;$('tnum').textContent=n;
  const t=$('total');t.classList.remove('warn','danger','bj','bust','stop');
  const left=21-n;$('tleft').textContent=n>21?(n-21)+'オーバー':(left===0?'ぴったり！':'あと'+left);
  if(S.result==='bj'||n===21)t.classList.add('bj');
  else if(S.result==='bust'||n>21)t.classList.add('bust');
  else if(S.result==='stop')t.classList.add('stop');
  else if(n>=18)t.classList.add('danger');
  else if(n>=15)t.classList.add('warn');
  $('tbadge').textContent=t.classList.contains('bj')?'BLACK JACK':t.classList.contains('bust')?'BUST':t.classList.contains('stop')?'STOP':'';
  $('felt').classList.toggle('dz',n>=18&&n<21&&!S.result);
}
// 20のときは心音（演出中以外）
setInterval(()=>{if(!busy&&shownTotal===20&&!S.result)sfx('heart');},2000);


/* ---------- 緑のテーブル（スタート前） ---------- */
(function(){
  const f=document.createElement('div');f.id='feltbg';
  let h='';SLOTS.forEach(p=>{h+=`<div class="slot" style="left:${p.x}px;top:${p.y}px"></div>`;});
  h+=`<svg width="1920" height="1080"><defs><path id="arc" d="M520 690 A 520 300 0 0 0 1440 690"/></defs>
    <text font-family="Georgia,serif" font-weight="700" font-size="42" letter-spacing="6" fill="rgba(255,255,255,.16)"><textPath href="#arc" startOffset="50%" text-anchor="middle">DUO MISSION!! · BLACK JACK · 21</textPath></text></svg>`;
  f.innerHTML=h;$('bg').appendChild(f);
  const d=document.createElement('div');d.id='deal';stage.insertBefore(d,$('wipe'));
})();
let dealing=false;
/* 大会ロゴ：このフォルダに bj_logo.png を置くと、配るカードの裏の丸に入る */
let LOGO=null;(function(){const im=new Image();im.onload=()=>{LOGO=im.src;document.documentElement.style.setProperty('--logo',`url("${im.src}")`);};im.src='bj_logo.png';})();
function backCard(){const c=document.createElement('div');c.className='dealcard'+(LOGO?' haslogo':'');c.innerHTML='<i></i>';return c;}

/* ---------- ワイプの場所（透明の穴・枠） ---------- */
const WIPE_DEF={x:1464,y:16,w:384,h:216,r:16,hole:true,frame:false};   // 2026-12-03 白い枠はなし（お嬢）。場所だけ空けておく。16:9（解答一致と同じ）、右の列の中で左右24の余白
function applyWipe(){
  const w=Object.assign({},WIPE_DEF,S.wipe||{});
  const x=+w.x,y=+w.y,W=+w.w,H=+w.h,r=Math.max(0,Math.min(+w.r||0,W/2,H/2));
  const f=$('wipe');
  Object.assign(f.style,{left:x+'px',top:y+'px',width:W+'px',height:H+'px',borderRadius:r+'px',display:w.frame?'':'none'});
  const bg=$('bg');
  const d=`M0 0H1920V1080H0Z M${x+r} ${y}H${x+W-r}A${r} ${r} 0 0 1 ${x+W} ${y+r}V${y+H-r}A${r} ${r} 0 0 1 ${x+W-r} ${y+H}H${x+r}A${r} ${r} 0 0 1 ${x} ${y+H-r}V${y+r}A${r} ${r} 0 0 1 ${x+r} ${y}Z`;
  const cp=`path(evenodd, '${d}')`;
  if(w.hole&&LAYER==='back')bg.style.clipPath=cp;else bg.style.clipPath='';
  // ワイプはOBSでいちばん上に置く（2026-12-02 共通仕様）ので、暗転・演出はワイプの場所をよけなくてよい
}
/* ---------- 待機中のキラッ ---------- */
let gi=0;setInterval(()=>{if(busy)return;const cs=[...board.children].filter(c=>!c.classList.contains('done'));if(!cs.length)return;const c=cs[gi++%cs.length];c.classList.remove('glint');void c.offsetWidth;c.classList.add('glint');},1100);

/* ---------- 拡大カード ---------- */
function rectOfSlot(i){const p=SLOTS[i];return{x:p.x,y:p.y,w:432,h:288};}
function makeZoom(qi,still){
  const q=S.questions[qi];
  const z=document.createElement('div');z.className='zoom';z.dataset.id=q.id;
  z.innerHTML=cardHTML(q,qi,true)+'<div class="zribbon">CHOOSE!</div><div class="zsub">この問題に挑戦！</div>';
  Object.assign(z.style,{left:ZOOM.x+'px',top:ZOOM.y+'px',width:ZOOM.w+'px',height:ZOOM.h+'px'});
  fx.appendChild(z);
  fitLines(z.querySelector('.qtext'),ZOOM.w-220,ZOOM.h-180,172);
  if(!still){
    const r=rectOfSlot(qi);
    z.style.transformOrigin='0 0';
    z.style.transform=`translate(${r.x-ZOOM.x}px,${r.y-ZOOM.y}px) scale(${r.w/ZOOM.w},${r.h/ZOOM.h})`;
    z.querySelector('.zribbon').style.opacity=0;z.querySelector('.zsub').style.opacity=0;
    void z.offsetWidth;
    z.style.transition='transform .55s cubic-bezier(.2,1.3,.4,1)';z.style.transform='none';
    setTimeout(()=>{z.querySelectorAll('.zribbon,.zsub').forEach(e=>{e.style.transition='opacity .25s';e.style.opacity=1;});},380);
  }
  return z;
}
async function shrinkZoomTo(z,qi){
  const r=rectOfSlot(qi);
  z.style.transformOrigin='0 0';
  z.style.transition='transform .55s cubic-bezier(.5,0,.3,1)';
  z.style.transform=`translate(${r.x-ZOOM.x}px,${r.y-ZOOM.y}px) scale(${r.w/ZOOM.w},${r.h/ZOOM.h})`;
  await sleep(560);z.remove();
}

/* ---------- 合計のカウントアップと飛ぶ＋N ---------- */
async function flyPlus(n,col,from){
  const p=document.createElement('div');p.className='plus';p.style.setProperty('--sc',col);p.textContent='+'+n;
  const tx=1656,ty=312;   // 合計欄のまん中
  Object.assign(p.style,{left:(from.x-60)+'px',top:(from.y-60)+'px',transition:'none'});fx.appendChild(p);
  // チップがいっしょに飛ぶ
  const chips=[];for(let i=0;i<5;i++){const c=document.createElement('div');c.className='chip';c.style.setProperty('--cc',i%2?COLORS.r:COLORS.g);
    Object.assign(c.style,{left:(from.x+Math.random()*80-40)+'px',top:(from.y+Math.random()*60)+'px'});fx.appendChild(c);chips.push(c);}
  p.animate([{transform:'scale(.3)',opacity:0},{transform:'scale(1.15)',opacity:1,offset:.5},{transform:'scale(1)',opacity:1}],{duration:280,fill:'forwards'});
  await sleep(300);
  const dx=tx-from.x,dy=ty-from.y;
  p.animate([{transform:'translate(0,0) scale(1)'},{transform:`translate(${dx*.5}px,${dy*.5-220}px) scale(.9)`,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(.45)`,opacity:.2}],{duration:620,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'});
  chips.forEach((c,i)=>c.animate([{transform:'translate(0,0) rotate(0)'},{transform:`translate(${dx*.5+i*14}px,${dy*.5-260+i*12}px) rotate(200deg)`,offset:.5},{transform:`translate(${tx-parseFloat(c.style.left)}px,${ty-parseFloat(c.style.top)}px) rotate(400deg)`,opacity:0}],{duration:620+i*60,easing:'cubic-bezier(.4,0,.6,1)',fill:'forwards'}));
  await sleep(640);p.remove();setTimeout(()=>chips.forEach(c=>c.remove()),400);
}
async function countTo(n){
  const from=shownTotal;const steps=Math.abs(n-from);if(!steps){setTotal(n);return;}
  const per=Math.max(45,Math.min(90,600/steps));
  for(let v=from+(n>from?1:-1);;v+=(n>from?1:-1)){setTotal(v);sfx('tick');await sleep(per);if(v===n)break;}
  const t=$('total');t.classList.remove('pop');void t.offsetWidth;t.classList.add('pop');
}

/* ---------- 紙吹雪 ---------- */
let confAnim=0;
function confetti(ms){
  const cv=$('confetti'),cx=cv.getContext('2d');const P=[];const shapes=['■','♠','♥','♦','♣','●'];
  for(let i=0;i<140;i++)P.push({x:Math.random()*1920,y:-Math.random()*600-40,vx:Math.random()*4-2,vy:3+Math.random()*5,r:Math.random()*6.28,vr:Math.random()*.2-.1,s:20+Math.random()*26,
    c:['#e3142d','#088a4c','#f5c542','#e3142d','#088a4c','#ffffff'][i%6],t:shapes[i%6]});
  const id=++confAnim;const t0=performance.now();
  (function step(now){if(id!==confAnim)return;const el=now-t0;cx.clearRect(0,0,1920,1080);
    const fade=el>ms-800?Math.max(0,(ms-el)/800):1;
    P.forEach(p=>{p.x+=p.vx+Math.sin((el+p.y)/300)*1.2;p.y+=p.vy;p.r+=p.vr;cx.save();cx.globalAlpha=fade;cx.translate(p.x,p.y);cx.rotate(p.r);cx.fillStyle=p.c;
      cx.strokeStyle='rgba(0,0,0,.12)';cx.font=`900 ${p.s}px sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.fillText(p.t,0,0);cx.restore();});
    if(el<ms)requestAnimationFrame(step);else cx.clearRect(0,0,1920,1080);})(t0);
}
function stopConfetti(){confAnim++;const cv=$('confetti');cv.getContext('2d').clearRect(0,0,1920,1080);}

/* ---------- 演出 ---------- */
let FALLS=[];  // BUSTで落としたカードの動き（演出の終わりで元に戻す）
function clearFxLayer(keepZoom){endBig();FALLS.forEach(a=>{try{a.cancel();}catch(e){}});FALLS=[];[...fx.children].forEach(c=>{if(keepZoom&&c.classList.contains('zoom'))return;c.remove();});stopConfetti();}
/* 遠隔版：表示ページには、めくる前の正答を送らない。拡大・めくりの合図に入ってくる正答をここで入れる */
function setAns(f){if(f&&f.answer!=null){const i=S.questions.findIndex(q=>q.id===f.id);if(i>=0&&S.questions[i].answer!==f.answer){S.questions=S.questions.map((q,j)=>j===i?Object.assign({},q,{answer:f.answer}):q);}}}
async function fxZoom(f){
  setAns(f);
  const z=fx.querySelector('.zoom');
  if(z){const old=S.questions.findIndex(q=>q.id===z.dataset.id);z.remove();}
  const qi=S.questions.findIndex(q=>q.id===f.id);if(qi<0)return;
  makeZoom(qi,false);S.focus=f.id;render();dim.className='on';sfx('zoom');
  await sleep(650);
}
async function fxUnzoom(){
  const z=fx.querySelector('.zoom');if(z){const qi=S.questions.findIndex(q=>q.id===z.dataset.id);if(qi>=0)await shrinkZoomTo(z,qi);else z.remove();}
  S.focus=null;render();dim.className='';
}
async function fxReveal(f,my){
  setAns(f);
  const qi=S.questions.findIndex(q=>q.id===f.id);if(qi<0)return;
  let z=fx.querySelector('.zoom');
  if(!z||z.dataset.id!==f.id){if(z)z.remove();S.focus=f.id;render();dim.className='on';z=fx.querySelector('.zoom')||makeZoom(qi,true);}
  const col=COLORS[suitOf(qi)[1]];
  // 溜め → めくり
  z.style.transformOrigin='50% 50%';z.style.transition='transform .28s ease-in';z.style.transform='scale(.94)';
  await sleep(300);if(my!==abortFx)return;
  z.style.transition='transform .35s cubic-bezier(.3,1.6,.5,1)';z.style.transform='none';
  z.classList.add('half');sfx('flip');z.querySelectorAll('.zribbon,.zsub').forEach(e=>e.style.opacity=0);
  await sleep(270);z.querySelector('.inner').style.transition='none';z.classList.add('flip');void z.offsetWidth;
  z.querySelector('.inner').style.transition='transform .34s cubic-bezier(.3,1.5,.5,1)';z.classList.remove('half');
  await sleep(420);if(my!==abortFx)return;
  sfx('coin');
  await flyPlus(f.answer,col,{x:ZOOM.x+ZOOM.w/2,y:ZOOM.y+ZOOM.h/2-60});if(my!==abortFx)return;
  await countTo(f.total);
  await sleep(450);if(my!==abortFx)return;
  // 盤面へ戻す
  const card=$('card_'+f.id);
  await shrinkZoomTo(z,qi);
  S.focus=null;S.total=f.total;const q=S.questions[qi];q.status='done';
  if(card){card.classList.add('done');card.classList.remove('away');}
  render();dim.className='';
}
async function fxStop(f,my){
  busyBig();sfx('stop');
  const t=document.createElement('div'),b=document.createElement('div');t.className='stopband top';b.className='stopband bot';fx.append(t,b);
  void t.offsetWidth;t.style.height='208px';b.style.height='208px';
  const big=document.createElement('div');big.className='big';big.style.top='290px';
  big.innerHTML=`<div class="stopsign slam">STOP</div><div class="bigword slam" style="font-family:var(--font-jp);font-size:140px;color:#fff;-webkit-text-stroke:14px #067a43;paint-order:stroke fill;text-shadow:0 8px 20px rgba(0,0,0,.35)">ここで勝負！</div><br><div class="bigsub fadein">合計 ${f.total}</div>`;
  big.style.top='245px';fx.appendChild(big);
  dim.className='strong';
  await sleep(2900);if(my!==abortFx)return;
  t.style.height='0';b.style.height='0';big.style.transition='opacity .4s';big.style.opacity=0;dim.className='';await sleep(480);clearFxLayer(true);
}
async function fxBJ(f,my){
  busyBig();sfx('bj');dim.className='strong';
  const rays=document.createElement('div');rays.className='rays';fx.appendChild(rays);void rays.offsetWidth;rays.style.opacity=1;
  confetti(5200);
  // めくったカードが扇形に集まる
  const done=S.questions.map((q,i)=>({q,i})).filter(o=>o.q.status==='done');
  const n=done.length;const fans=[];
  done.forEach((o,k)=>{const [s,c]=suitOf(o.i);const el=document.createElement('div');el.className='fan';el.style.setProperty('--sc',COLORS[c]);el.textContent=o.q.answer;
    const p=SLOTS[o.i];Object.assign(el.style,{left:(p.x+90)+'px',top:(p.y-25)+'px',transform:'scale(.6)'});fx.appendChild(el);fans.push({el,k,p});});
  await sleep(60);
  fans.forEach(({el,k,p})=>{const ang=(k-(n-1)/2)*12;const dx=960-125-(p.x+90)+(k-(n-1)/2)*70,dy=640-(p.y-25)+Math.abs(k-(n-1)/2)*12;
    el.style.transform=`translate(${dx}px,${dy}px) rotate(${ang}deg) scale(.8)`;});
  await sleep(500);if(my!==abortFx)return;
  const big=document.createElement('div');big.className='big';big.style.top='256px';
  big.innerHTML=`<div class="bigword pophi" style="font-size:210px;color:#ffd84a;-webkit-text-stroke:9px #7a1200;paint-order:stroke fill;text-shadow:0 8px 0 #b0001a,0 18px 30px rgba(0,0,0,.55)">BLACK JACK!!</div>
    <br><div class="bigsub fadein" style="font-size:100px;color:#ffd84a">21 達成！</div>`;
  fx.appendChild(big);
  await sleep(4300);if(my!==abortFx)return;
  [rays,big,...fans.map(f=>f.el)].forEach(e=>{e.style.transition='opacity .5s';e.style.opacity=0;});dim.className='';await sleep(520);clearFxLayer(true);
}
async function fxBust(f,my){
  busyBig(false);sfx('bust');dim.className='strong';
  const t=$('total');t.classList.remove('shake');void t.offsetWidth;t.classList.add('shake');
  // 合計欄にひび
  const cr=document.createElementNS('http://www.w3.org/2000/svg','svg');cr.setAttribute('class','crack');cr.setAttribute('width','432');cr.setAttribute('height','128');
  Object.assign(cr.style,{left:'1440px',top:'248px'});
  cr.innerHTML='<path d="M215 0 L200 40 L230 62 L190 92 L210 134 M200 40 L140 30 M230 62 L300 52 L340 80 M190 92 L120 110" stroke="#5a6470" stroke-width="5" fill="none" stroke-linecap="round"/>';
  fx.appendChild(cr);
  const vg=document.createElement('div');vg.className='vignette';fx.appendChild(vg);void vg.offsetWidth;vg.style.opacity=1;
  await sleep(350);if(my!==abortFx)return;
  const big=document.createElement('div');big.className='big';big.style.top='300px';
  big.innerHTML=`<div class="bigword slam" style="--rot:-6deg;font-size:260px;color:#e3142d;-webkit-text-stroke:12px #fff;paint-order:stroke fill;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))">BUST!!</div>
    <br><div class="bigsub fadein" style="color:#fff">21オーバー… 合計 ${f.total}</div>`;
  fx.appendChild(big);
  // めくったカードが落ちる
  S.questions.forEach(q=>{if(q.status!=='done')return;const c=$('card_'+q.id);if(!c)return;
    FALLS.push(c.animate([{transform:'translate(0,0) rotate(0)'},{transform:`translate(${Math.random()*120-60}px,${1100-parseFloat(c.style.top)}px) rotate(${Math.random()*80-40}deg)`}],{duration:1500+Math.random()*500,easing:'cubic-bezier(.5,0,.9,.6)',delay:300+Math.random()*400,fill:'forwards'}));});
  await sleep(3300);if(my!==abortFx)return;
  big.style.transition='opacity .4s';big.style.opacity=0;vg.style.opacity=0;dim.className='';await sleep(450);clearFxLayer(true);
}
function busyBig(hideTotal){const z=fx.querySelector('.zoom');if(z)z.remove();document.body.classList.add('bigfx');document.body.classList.toggle('hidetotal',hideTotal!==false);}
function endBig(){document.body.classList.remove('bigfx','hidetotal');}

/* ダイス */
const PIPS={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
function faceHTML(n){let h='';for(let i=1;i<=9;i++)h+=PIPS[n].includes(i)?'<i></i>':'<span></span>';return h;}
const ROT={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],2:[-90,0],5:[90,0]};
/* 10面ダイス（2026-12-04 作り直し）：五角形のトラペゾヘドロンを3Dモデルとして計算し、見えている面だけを描く。
   数字は各面の向きに合わせて斜めに貼る（遠近で縮む）。6と9は下線で見分ける。止まったときは出た目の面が正面 */
const D10=(()=>{
  const H=1.0,c36=Math.cos(Math.PI/5),Z=H*(1-c36)/(1+c36),R=1.0;
  const U=[],L=[];for(let k=0;k<5;k++){const a=2*Math.PI*k/5,b=a+Math.PI/5;U.push([R*Math.cos(a),R*Math.sin(a),Z]);L.push([R*Math.cos(b),R*Math.sin(b),-Z]);}
  const T=[0,0,H],B=[0,0,-H];const F=[];
  const TOP=[1,7,3,9,5],BOT=[10,4,8,2,6];   // 向かい合う面の和は11
  for(let k=0;k<5;k++){F.push({v:[T,U[k],L[k],U[(k+1)%5]],n:TOP[k],apex:T});F.push({v:[B,L[k],U[(k+1)%5],L[(k+1)%5]],n:BOT[k],apex:B});}
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nrm=a=>{const l=Math.hypot(...a);return[a[0]/l,a[1]/l,a[2]/l];};
  F.forEach(f=>{const c=[0,0,0];f.v.forEach(p=>{c[0]+=p[0]/4;c[1]+=p[1]/4;c[2]+=p[2]/4;});f.c=c;let n=nrm(cross(sub(f.v[1],f.v[0]),sub(f.v[3],f.v[0])));if(dot(n,c)<0)n=n.map(x=>-x);f.nm=n;
    f.up=nrm(sub(f.apex,c));});   // 数字の「上」＝面のとがった頂点の向き
  const mul=(A,B)=>A.map(r=>[0,1,2].map(j=>r[0]*B[0][j]+r[1]*B[1][j]+r[2]*B[2][j])),ap=(M,v)=>[dot(M[0],v),dot(M[1],v),dot(M[2],v)];
  const rotAxis=(ax,t)=>{const [x,y,z]=nrm(ax),c=Math.cos(t),s=Math.sin(t),C=1-c;return[[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]];};
  // 出た目 v の面を正面（少し上向き）に、数字がまっすぐ読める向きにする回転
  function finalFor(v){const f=F.find(q=>q.n===v);const n=f.nm,u=f.up,r=cross(u,n);   // 面の座標系（右・上・法線）
    const M=[r,u,n];                                   // 面→(右,上,手前) へ
    const tilt=rotAxis([1,0,0],-0.42);                 // 少し上から見下ろす（立体に見せる）
    return mul(tilt,M);}
  const LIGHT=nrm([-0.45,0.6,0.85]);
  function build(){const NS='http://www.w3.org/2000/svg';const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','-130 -130 260 260');svg.setAttribute('width','240');svg.setAttribute('height','240');svg.setAttribute('class','d10svg');
    const g=document.createElementNS(NS,'g');svg.appendChild(g);
    const els=F.map(()=>{const grp=document.createElementNS(NS,'g');const p=document.createElementNS(NS,'polygon');const t=document.createElementNS(NS,'text');t.setAttribute('text-anchor','middle');t.setAttribute('dominant-baseline','central');t.setAttribute('class','d10n');const u=document.createElementNS(NS,'rect');u.setAttribute('class','d10u');u.setAttribute('x','-13');u.setAttribute('y','21');u.setAttribute('width','26');u.setAttribute('height','5');u.setAttribute('rx','2');grp.appendChild(p);grp.appendChild(t);grp.appendChild(u);g.appendChild(grp);return{grp,p,t,u};});
    return{svg,g,els};}
  function draw(o,M){const S=96,P=4.2;   // 大きさと遠近（カメラの距離）
    const proj=v=>{const w=ap(M,v);const k=P/(P-w[2]);return[w[0]*S*k,-w[1]*S*k,w[2]];};
    const order=F.map((f,i)=>({f,i,z:ap(M,f.c)[2]})).sort((a,b)=>a.z-b.z);
    order.forEach(({f,i},rank)=>{const e=o.els[i];o.g.appendChild(e.grp);
      const nz=ap(M,f.nm);if(nz[2]<=0.02){e.grp.style.display='none';return;}e.grp.style.display='';
      const pts=f.v.map(proj);e.p.setAttribute('points',pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' '));
      const lam=Math.max(0,dot(nz,LIGHT)),sh=0.5+0.5*lam;const col=`rgb(${Math.round(255*sh)},${Math.round(250*sh)},${Math.round(246*sh)})`;
      e.p.setAttribute('fill',col);
      // 数字：面の上に貼る（右と上の向きを投影して、変形行列にする）
      const c=proj(f.c),uu=proj(f.c.map((x,j)=>x+f.up[j]*0.1)),rr=cross(f.up,f.nm),rp=proj(f.c.map((x,j)=>x+rr[j]*0.1));
      const ux=(uu[0]-c[0])/0.1/S,uy=(uu[1]-c[1])/0.1/S,rx=(rp[0]-c[0])/0.1/S,ry=(rp[1]-c[1])/0.1/S;
      const off=0.06;  // 数字を面のまん中より少し下（広いほう）へ
      e.t.setAttribute('transform',`matrix(${rx},${ry},${-ux},${-uy},${(c[0]-ux*S*off).toFixed(2)},${(c[1]-uy*S*off).toFixed(2)})`);
      e.t.textContent=f.n;const op=Math.min(1,nz[2]*2.2).toFixed(2);e.t.setAttribute('opacity',op);
      e.u.setAttribute('transform',e.t.getAttribute('transform'));e.u.style.display=(f.n===6||f.n===9)?'':'none';e.u.setAttribute('opacity',op);});}  // 6と9の下線は自前で描く
  // 転がす：最後の向き × （減っていく回転）。終わりにぴたりと止まる
  function roll(o,v,ms,done){const Mf=finalFor(v);const ax=nrm([Math.random()-.5,Math.random()-.5,Math.random()-.5]);const turns=(3+Math.random()*1.5)*2*Math.PI;const t0=performance.now();
    (function step(){const e=Math.min(1,(performance.now()-t0)/ms);const k=1-Math.pow(1-e,3);draw(o,mul(Mf,rotAxis(ax,turns*(1-k))));if(e<1)requestAnimationFrame(step);else if(done)done();})();}
  return{build,draw,roll,finalFor};
})();
function setDN(el,n){el.textContent=n;}
async function fxDice(f,my){
  busyBig();dim.className='strong';
  const row=document.createElement('div');row.className='diceRow';fx.appendChild(row);
  const faces=f.faces||6;const cubes=[];
  f.dice.forEach((v,i)=>{
    const d=document.createElement('div');d.className='die';
    if(faces===6){d.innerHTML=`<div class="cube">${[1,2,3,4,5,6].map(n=>`<div class="f f${n}">${faceHTML(n)}</div>`).join('')}</div>`;}
    else if(faces===10){const o=D10.build();d.appendChild(o.svg);d.classList.add('d10');d._d10=o;D10.draw(o,D10.finalFor(v));}  // 2026-12-04 10面ダイスは3Dモデルから描く（お嬢）
    else{d.innerHTML=`<div class="dchip"><span class="dn">?</span><small>D${faces}</small></div>`;}
    row.appendChild(d);cubes.push({d,v});
    d.animate([{transform:`translate(${-1400+i*120}px,-200px) rotate(-400deg)`},{transform:'translate(0,0) rotate(0)'}],{duration:900,easing:'cubic-bezier(.2,.9,.3,1)'});
  });
  sfx('roll');
  if(faces===6){
    cubes.forEach(({d,v},i)=>{const c=d.querySelector('.cube');const [rx,ry]=ROT[v];
      c.style.transform=`rotateX(${Math.random()*360}deg) rotateY(${Math.random()*360}deg)`;void c.offsetWidth;
      c.style.transition=`transform ${1.7+i*.25}s cubic-bezier(.15,.7,.25,1)`;
      c.style.transform=`rotateX(${rx+720+360*i}deg) rotateY(${ry+1080}deg)`;});
  }else{
    const t0=performance.now();cubes.forEach(({d,v},i)=>{if(d._d10){D10.roll(d._d10,v,1700+i*250,()=>d.classList.add('landed'));return;}const el=d.querySelector('.dchip .dn');(function spin(){const e=performance.now()-t0;if(e<1700+i*250){setDN(el,1+Math.floor(Math.random()*faces));setTimeout(spin,70+e/30);}else setDN(el,v);})();});
  }
  await sleep(1800+(f.dice.length-1)*250);if(my!==abortFx)return;
  sfx('land');
  const sum=document.createElement('div');sum.className='diceSum';
  const parts=f.dice.join(' ＋ ')+(f.add?` ＋ ${f.add}`:'');
  const hb=f.value>21;
  sum.innerHTML=`<div><span class="eq fadein">${parts} ＝</span><span class="hv pophi" ${hb?'style="color:#e3142d"':''}>${f.value}</span></div><div class="cap fadein">運営（HOUSE）の基礎点</div>`;
  fx.appendChild(sum);
  if(hb){await sleep(900);if(my!==abortFx)return;sfx('hbust');
    const st=document.createElement('div');st.className='big';st.style.top='210px';
    st.innerHTML='<div class="bigword slam" style="--rot:-6deg;font-size:128px;color:#e3142d;-webkit-text-stroke:10px #fff;paint-order:stroke fill;filter:drop-shadow(0 10px 18px rgba(0,0,0,.45))">HOUSE BUST!!</div><br><div class="bigsub fadein">運営がバースト！</div>';
    fx.appendChild(st);row.style.transition='opacity .3s';row.style.opacity=0;sum.style.transition='opacity .3s';sum.style.opacity=0;
    await sleep(2400);if(my!==abortFx)return;st.style.transition='opacity .4s';st.style.opacity=0;}
  else{await sleep(2600);if(my!==abortFx)return;}
  S.base={value:f.value,shown:true};render();const h=$('house');h.classList.remove('pop');void h.offsetWidth;h.classList.add('pop');sfx('coin');
  [row,sum].forEach(e=>{e.style.transition='opacity .4s';e.style.opacity=0;});dim.className='';await sleep(450);row.remove();sum.remove();endBig();
}
async function fxJudge(f,my){
  busyBig();dim.className='strong';sfx('drum');
  const name=S.challenger||'ゲストDUO';
  const row=document.createElement('div');row.className='vsRow';
  const chNum=f.bust?`<div class="num bust">BUST</div>`:`<div class="num">${f.total}</div>`;
  row.innerHTML=`<div class="plate" id="plH" style="--pc:#e3142d"><div class="who">HOUSE</div><div class="jp">運営の基礎点</div>${f.hbust?`<div class="num bust">BUST</div>`:`<div class="num">${f.base}</div>`}</div>
    <div class="vs pophi">VS</div>
    <div class="plate" id="plC" style="--pc:#088a4c"><div class="who">GUEST DUO</div><div class="jp">${esc(name)}</div>${chNum}</div>`;
  const quick=f.bust||f.bj;  // バースト・ブラックジャックは点数を並べず、勝敗だけ出す
  if(!quick){fx.appendChild(row);
  $('plH').animate([{transform:'translateX(-900px)'},{transform:'translateX(0)'}],{duration:500,easing:'cubic-bezier(.2,1.2,.4,1)'});
  $('plC').animate([{transform:'translateX(900px)'},{transform:'translateX(0)'}],{duration:500,easing:'cubic-bezier(.2,1.2,.4,1)'});
  }
  await sleep(quick?900:1700);if(my!==abortFx)return;
  const w=f.winner;
  if(quick){}else if(w==='challenger'){$('plC').classList.add('win');$('plH').classList.add('lose');}
  else if(w==='house'){$('plH').classList.add('win');$('plC').classList.add('lose');}
  const j=document.createElement('div');j.className='judge'+(quick?' solo':'');
  const txt=w==='challenger'?'ゲストDUOの勝ち！':w==='house'?'運営の勝ち！':'引き分け！';
  const sub=w==='challenger'?(f.hbust?'運営がバースト！ ゲストDUOの勝利！':(f.bj||f.total===21&&!f.bust)?'ブラックジャックで勝利！':`${esc(name)} おめでとう！`):w==='house'?(f.bust?'バーストで運営の勝利…':'あと一歩…！'):'まさかの同点！';
  j.innerHTML=`<span class="jw slam ${w==='challenger'?'ch':w==='house'?'ho':'dr'}">${txt}</span><span class="js fadein">${sub}</span>`;
  fx.appendChild(j);
  if(w==='challenger'){sfx('win');confetti(4500);const r=document.createElement('div');r.className='rays';r.style.top='450px';fx.insertBefore(r,quick?j:row);void r.offsetWidth;r.style.opacity=1;}
  else if(w==='house'){sfx('lose');}else sfx('draw');
  await sleep(4300);if(my!==abortFx)return;
  [...fx.children].forEach(e=>{if(!e.classList.contains('zoom')){e.style.transition='opacity .5s';e.style.opacity=0;}});dim.className='';await sleep(520);clearFxLayer(true);
}
async function fxDeal(f,my){
  dealing=true;const B=document.body;B.classList.add('prestart','dealing');
  [...board.children].forEach(c=>c.classList.add('dealhide'));
  const dl=$('deal');dl.innerHTML='';
  sfx('start');
  // 前面：タイトル
  const t=document.createElement('div');t.className='dealtitle';
  t.innerHTML=`<div class="bigword pophi" style="font-size:170px;color:#ffd84a;-webkit-text-stroke:8px #063d22;paint-order:stroke fill;text-shadow:0 10px 24px rgba(0,0,0,.45)">BLACK JACK</div><br><div class="bigsub fadein">ゲーム スタート！</div>`;
  fx.appendChild(t);
  await sleep(1500);if(my!==abortFx)return;
  t.style.transition='opacity .35s';t.style.opacity=0;setTimeout(()=>t.remove(),400);
  // 背面：山札
  const DX=744,DY=396;const flying=[];
  for(let k=0;k<4;k++){const c=backCard();c.style.left=(DX-k*3)+'px';c.style.top=(DY-k*3)+'px';dl.appendChild(c);flying.push(c);}
  dl.animate([{opacity:0,transform:'scale(.8)'},{opacity:1,transform:'scale(1)'}],{duration:260,easing:'cubic-bezier(.3,1.5,.5,1)'});
  await sleep(350);if(my!==abortFx)return;
  // 配る
  const n=S.questions.length;const landed=[];
  for(let i=0;i<n;i++){
    const p=SLOTS[i];if(!p)continue;
    const c=backCard();c.style.left=DX+'px';c.style.top=DY+'px';dl.appendChild(c);
    const rot=(Math.random()*16-8).toFixed(1);
    c.animate([{transform:`translate(0,0) rotate(${rot*3}deg) scale(1.04)`},{transform:`translate(${p.x-DX}px,${p.y-DY}px) rotate(0deg) scale(1)`}],{duration:440,easing:'cubic-bezier(.2,.9,.3,1)',fill:'forwards'});
    sfx('deal');landed.push({c,i});
    if(i===n-1)flying.forEach(x=>x.remove());
    else if(n-i<=4&&flying.length)flying.pop().remove();
    await sleep(160);if(my!==abortFx)return;
  }
  await sleep(520);if(my!==abortFx)return;
  // めくって問題を見せる
  for(const {c,i} of landed){
    const q=S.questions[i];const real=q&&$('card_'+q.id);
    const T=`translate(${SLOTS[i].x-DX}px,${SLOTS[i].y-DY}px)`;c.getAnimations().forEach(a=>a.cancel());c.style.transform=T;c.animate([{transform:T+' scaleX(1)'},{transform:T+' scaleX(0)'}],{duration:140,easing:'ease-in',fill:'forwards'});
    sfx('flipl');
    setTimeout(()=>{c.remove();if(real){real.classList.remove('dealhide');real.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:180,easing:'cubic-bezier(.3,1.4,.5,1)'});}},140);
    await sleep(80);if(my!==abortFx)return;
  }
  await sleep(500);if(my!==abortFx)return;
  // テーブルが白に変わる
  S.started=true;B.classList.remove('prestart');sfx('coin');
  await sleep(950);
  B.classList.remove('dealing');dealing=false;
}
async function fxToast(f,my){
  const t=document.createElement('div');t.className='toast pophi';t.textContent=f.text||'接続テスト OK！';fx.appendChild(t);sfx('ok');
  await sleep(2600);t.style.transition='opacity .4s';t.style.opacity=0;await sleep(420);t.remove();
}

/* ---------- 合図の受け取り ---------- */
async function playOne(f,my){
  switch(f.name){
    case 'zoom':return fxZoom(f);
    case 'unzoom':return fxUnzoom(f);
    case 'reveal':return fxReveal(f,my);
    case 'stop':return fxStop(f,my);
    case 'bj':return fxBJ(f,my);
    case 'bust':return fxBust(f,my);
    case 'dice':return fxDice(f,my);
    case 'toast':return fxToast(f,my);
    case 'judge':return fxJudge(f,my);
    case 'deal':S.tut=null;renderTut();return fxDeal(f,my);  // 配り始めたらルール説明は消す
  }
}
function applyState(st){
  if(!st)return;
  S.questions=st.questions||S.questions;S.focus=st.focus||null;S.total=st.total||0;S.result=st.result||null;S.base=st.base||null;
  S.tut=st.tut||null;S.challenger=st.challenger||'';S.ticker=st.ticker||'';S.wipeLabel=st.wipeLabel;S.started=(st.started===undefined)?true:!!st.started;if(st.wipe)S.wipe=st.wipe;S.judge=st.judge||null;
  BJS.setVol(st.volume);if(st.sounds)BJS.setSounds(st.sounds);
  if(st.style){const r=document.documentElement.style;if(st.style.fontJP)r.setProperty('--font-jp',st.style.fontJP);if(st.style.fontNum)r.setProperty('--font-num',st.style.fontNum);}
}
async function handle(m){
  if(!m||m.app!=='duobj')return;
  document.body.classList.remove('nolink');
  if(m.cmd==='sfx'){ // 効果音の試し聞き（OBSで鳴らす）
    if(m.state){BJS.setVol(m.state.volume);if(m.state.sounds)BJS.setSounds(m.state.sounds);}
    if(!MONITOR&&LAYER!=='back')sfx(m.name,true);return;
  }
  if(m.cmd==='clear'){ // 演出を止める：すぐに今の状態へ
    abortFx++;stopSounds();pending=null;clearFxLayer(false);dim.className='';
    dealing=false;document.body.classList.remove('dealing');$('deal').innerHTML='';[...board.children].forEach(c=>c.classList.remove('dealhide'));
    applyState(m.state);boardKey='';render();busy=false;return;
  }
  const fxl=(m.fx&&m.fxId>lastFx)?m.fx:null;
  if(busy){pending=m;if(fxl){queue.push(m);}return;}
  if(fxl){
    lastFx=m.fxId;busy=true;const my=abortFx;
    // 演出の前の状態（＝この合図で変わる前）を保ちながら演出し、最後に新しい状態へ
    for(const f of fxl){if(my!==abortFx)break;await playOne(f,my);}
    busy=false;if(my!==abortFx)return;
    applyState(m.state);render();
    const next=queue.shift();if(next){pending=null;handle(next);return;}
    if(pending){const p=pending;pending=null;handle(p);}
  }else{
    applyState(m.state);render();
  }
}
const queue=[];
// ① OBS（obs-browser の emit_event）
addEventListener('duobj',e=>handle(e.detail));
// ② 同じブラウザ（予備方式・モニター）
try{const bc=new BroadcastChannel('duobj');bc.onmessage=e=>handle(e.data);}catch(e){}
addEventListener('message',e=>{if(e.data&&e.data.app==='duobj')handle(e.data);});
addEventListener('storage',e=>{if(e.key==='duobj_msg'&&e.newValue){try{handle(JSON.parse(e.newValue));}catch(_){}}});
// 開いた直後：同じブラウザなら最後の状態を拾う
try{const last=localStorage.getItem('duobj_msg');if(last){const m=JSON.parse(last);applyState(m.state);}}catch(e){}
if(Q.has('clear'))document.body.classList.add('clear');
render();
window.__bj={handle,S};
})();
