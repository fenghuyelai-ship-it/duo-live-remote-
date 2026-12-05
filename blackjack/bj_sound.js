/* DUO MISSION!! BLACK JACK 効果音（配信画面と操作画面の試し聞きで共通）
   合成音（ファイル不要）＋ se フォルダの音声ファイルへの差し替え */
(function(){
'use strict';
let ALLOW=()=>true;
let AC=null,VOL=0.6;
function ac(){if(!FORCE&&!ALLOW())return null;if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return null;}}if(AC.state==='suspended')AC.resume();return AC;}
function tone(f,t0,d,type,v,f2){const a=ac();if(!a)return;const o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,a.currentTime+t0);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,a.currentTime+t0+d);g.gain.setValueAtTime(0.0001,a.currentTime+t0);g.gain.exponentialRampToValueAtTime((v||.3)*VOL,a.currentTime+t0+.01);
  g.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+t0+d);o.connect(g).connect(a.destination);o.start(a.currentTime+t0);o.stop(a.currentTime+t0+d+.05);}
function noise(t0,d,v,hp){const a=ac();if(!a)return;const n=a.sampleRate*d|0,b=a.createBuffer(1,n,a.sampleRate),c=b.getChannelData(0);for(let i=0;i<n;i++)c[i]=(Math.random()*2-1)*(1-i/n);
  const s=a.createBufferSource();s.buffer=b;const f=a.createBiquadFilter();f.type='highpass';f.frequency.value=hp||1200;const g=a.createGain();g.gain.value=(v||.2)*VOL;s.connect(f).connect(g).connect(a.destination);s.start(a.currentTime+t0);}
const SFX={
  zoom(){noise(0,.18,.25,2500);tone(660,.12,.12,'triangle',.25);},
  flip(){noise(0,.08,.35,800);tone(220,0,.08,'square',.12);},
  coin(){tone(1568,0,.18,'sine',.25);tone(2093,.07,.25,'sine',.22);},
  tick(){tone(1200,0,.04,'square',.06);},
  heart(){tone(62,0,.16,'sine',.7);tone(55,.2,.16,'sine',.5);},
  stop(){tone(180,0,.25,'square',.25,90);tone(523,.18,.4,'triangle',.18);tone(659,.18,.4,'triangle',.15);tone(784,.18,.5,'triangle',.15);},
  bj(){[523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.09,.35,'triangle',.25));[0,.15,.3,.45,.6,.75].forEach(t=>tone(2000+Math.random()*1200,.5+t,.15,'sine',.12));tone(1047,.55,1.0,'sawtooth',.06);},
  bust(){tone(400,0,.9,'sawtooth',.22,60);noise(.05,.5,.35,3000);tone(300,1.1,.18,'sine',.25,520);},
  roll(){for(let i=0;i<14;i++)noise(i*.1+Math.random()*.05,.04,.25,1800);},
  land(){tone(140,0,.12,'sine',.5);noise(0,.06,.25,600);},
  ok(){tone(880,0,.12,'sine',.25);tone(1320,.1,.2,'sine',.25);},
  deal(){noise(0,.09,.28,2600);tone(900,.02,.05,'triangle',.06);},
  flipl(){noise(0,.05,.18,1400);},
  start(){[392,523,659,784].forEach((f,i)=>tone(f,i*.07,.28,'triangle',.2));},
  drum(){for(let i=0;i<22;i++)noise(i*.07,.05,.18+i*.012,300);},
  win(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.12,.5,'triangle',.25));tone(1047,.5,1.2,'triangle',.2);tone(1319,.5,1.2,'triangle',.16);},
  lose(){tone(392,0,.35,'triangle',.25);tone(370,.35,.35,'triangle',.25);tone(349,.7,.35,'triangle',.25);tone(330,1.05,.9,'triangle',.25,300);},
  draw(){tone(660,0,.3,'sine',.25);tone(660,.35,.6,'sine',.25);}
};
SFX.hbust=SFX.bust;
/* ゲストDUOのBUSTの余韻（2026-12-05 お嬢：候補A「テレビの砂嵐」に決定）。
   音程の出ない広い帯域のノイズに不規則な揺れをのせ、「ざざっ……ざざ……さーっ」と消える。
   BUSTの音が合成音でもファイルでも、そのあとに必ず重ねる（「鳴らさない」のときは鳴らさない） */
function staticNoise(t0,d,v,hp,lp,env,grit){const a=ac();if(!a)return;const sr=a.sampleRate,n=sr*d|0,b=a.createBuffer(1,n,sr),c=b.getChannelData(0);
  let g=1,tg=1,k=0;for(let i=0;i<n;i++){if(--k<=0){k=(sr*(.006+Math.random()*.03))|0;tg=1-grit*Math.random();}g+=(tg-g)*.004;c[i]=(Math.random()*2-1)*g*env(i/n);}
  const s=a.createBufferSource();s.buffer=b;const h=a.createBiquadFilter();h.type='highpass';h.frequency.value=hp;const l=a.createBiquadFilter();l.type='lowpass';l.frequency.value=lp;
  const gg=a.createGain();gg.gain.value=v*VOL;s.connect(h).connect(l).connect(gg).connect(a.destination);s.start(a.currentTime+t0);}
function bustTail(){
  const att=(x,a,r)=>Math.min(1,x/a)*Math.pow(1-x,r);
  staticNoise(.03,.42,.55,250,7000,x=>att(x,.04,.8),.55);   // ざざっ
  staticNoise(.62,.34,.34,250,6500,x=>att(x,.08,1),.55);    // ……ざざ
  staticNoise(1.05,1.0,.20,300,5500,x=>att(x,.15,2.2),.4);  // ……さーっと消える
}
/* ルール説明の小さな音（2026-12-04 お嬢）：場面が変わる＝めくり（ピロッ）／＋8＝ポップ（ポポン）／STOPの札＝電子音（ピッ） */
SFX.tutnext=function(){noise(0,.05,.14,2200);tone(1175,.02,.07,'triangle',.16);tone(1568,.07,.09,'triangle',.14);};
SFX.tutpop=function(){tone(520,0,.07,'sine',.28,820);tone(780,.08,.08,'sine',.26,1180);};
SFX.tutstop=function(){tone(1480,0,.1,'square',.09);};
/* 効果音の差し替え：操作画面④設定 → state.sounds = {名前:{mode:'synth'|'file'|'off', file:'○○.mp3', vol:0〜2}}
   file のときは このフォルダの se/ の中のファイルを鳴らす。読めなければ合成音に戻す */
const AUD={},PLAYING=new Set();let SOUNDS={},FORCE=false;
let REPORT=null;function rep(o){try{if(REPORT)REPORT(o);}catch(e){}}
function playFile(n,file,vol,fallback){
  let base=AUD[file];if(!base){base=new Audio('se/'+encodeURIComponent(file));base.preload='auto';AUD[file]=base;}
  const a=base.cloneNode();a.volume=Math.max(0,Math.min(1,VOL*vol));let done=false;
  a.onended=()=>PLAYING.delete(a);a.onerror=()=>{PLAYING.delete(a);if(done)return;done=true;fallback('fallback');};
  PLAYING.add(a);const p=a.play();
  if(p&&p.then)p.then(()=>{if(done)return;done=true;rep({n,mode:'file',file,res:'ok',vol:a.volume});}).catch(err=>{PLAYING.delete(a);if(done)return;done=true;
    if(err&&err.name==='NotAllowedError')rep({n,mode:'file',file,res:'blocked'});else fallback('fallback');});
}
/* iPad（Safari）では、音声ファイルを1つずつ鳴らすと「タップしていない」と止められる。
   音のオンにした AudioContext の上で鳴らせば、1回タップしたあとはずっと鳴る。読めないときは今までの鳴らし方に戻す */
const BUF={},SRC=new Set();
function loadBuf(file){const a=AC;if(!a)return Promise.reject();
  if(!BUF[file])BUF[file]=fetch('se/'+encodeURIComponent(file)).then(r=>{if(!r.ok)throw new Error('404');return r.arrayBuffer();})
    .then(b=>new Promise((res,rej)=>a.decodeAudioData(b,res,rej))).catch(e=>{delete BUF[file];throw e;});
  return BUF[file];}
function playBuf(n,file,vol,fallback){
  loadBuf(file).then(buf=>{const a=AC;const s=a.createBufferSource();s.buffer=buf;const g=a.createGain();g.gain.value=Math.max(0,VOL*vol);
    s.connect(g).connect(a.destination);s.onended=()=>SRC.delete(s);SRC.add(s);s.start();
    rep({n,mode:'file',file,res:a.state==='running'?'ok':'blocked',vol:VOL*vol});})
  .catch(()=>{if(location.protocol==='file:')playFile(n,file,vol,fallback);else fallback('fallback');});
}
function stopSounds(){PLAYING.forEach(a=>{try{a.pause();}catch(e){}});PLAYING.clear();SRC.forEach(s=>{try{s.stop();}catch(e){}});SRC.clear();}
function sfx(n,force){
  if(!force&&!ALLOW())return;
  if(n==='bust'){const c0=SOUNDS[n]||{};if(c0.mode!=='off'){const v0=VOL;VOL=v0*(typeof c0.vol==='number'?c0.vol:1);FORCE=!!force;try{bustTail();}catch(e){}VOL=v0;FORCE=false;}}
  const c=SOUNDS[n]||{};const mode=c.mode||'synth';const vol=typeof c.vol==='number'?c.vol:1;
  if(mode==='off'){rep({n,mode:'off',res:'off'});return;}
  const synth=(why)=>{const v0=VOL;VOL=v0*vol;FORCE=!!force;let st='none';try{const a=ac();st=a?a.state:'none';SFX[n]&&SFX[n]();}catch(e){}VOL=v0;FORCE=false;
    rep({n,mode:'synth',file:why?c.file:undefined,res:st==='running'?(why||'ok'):'blocked'});};
  if(mode==='file'&&c.file){
    if(location.protocol!=='file:'){FORCE=!!force;const a=ac();FORCE=false;if(a){try{playBuf(n,c.file,vol,synth);}catch(e){synth('fallback');}return;}}
    try{playFile(n,c.file,vol,synth);}catch(e){synth('fallback');}return;}
  synth();
}


window.BJS={
  sfx,stopSounds,
  setVol(v){if(typeof v==='number')VOL=v;},
  setSounds(o){SOUNDS=o||{};if(AC&&location.protocol!=='file:')Object.values(SOUNDS).forEach(c=>{if(c&&c.mode==='file'&&c.file)loadBuf(c.file).catch(()=>{});});},
  setAllow(f){ALLOW=f;},
  onReport(f){REPORT=f;},
  audioState(){return AC?AC.state:'none';},
  unlock(){FORCE=true;const a=ac();FORCE=false;if(!a)return Promise.resolve('none');
    try{const b=a.createBuffer(1,1,22050),s=a.createBufferSource();s.buffer=b;s.connect(a.destination);s.start();}catch(e){}
    return a.resume().then(()=>a.state).catch(()=>a.state);},
  base:'se/',
  // 名前と見出し（操作画面の一覧の順）
  SLOTS:[
    ['tutnext','ルール説明：場面が変わる'],['tutpop','ルール説明：＋8が出る'],['tutstop','ルール説明：STOPの札'],
    ['start','スタート（カードを配りはじめる）'],['deal','カードが1枚置かれる'],['flipl','配ったカードがめくれる'],
    ['zoom','1回目のクリック（カードが拡大）'],['flip','2回目のクリック（カードがめくれる）'],['coin','加点のチップ・基礎点が決まる'],
    ['tick','合計のカウントアップ（1ずつ）'],['heart','心音（合計20のとき2秒ごと）'],
    ['stop','STOP'],['bj','BLACK JACK!!'],['bust','BUST!!（ゲストDUO）'],
    ['roll','ダイスが回る'],['land','ダイスが止まる'],['hbust','HOUSE BUST!!（運営）'],
    ['drum','勝敗発表のドラムロール'],['win','ゲストDUOの勝ち'],['lose','運営の勝ち'],['draw','引き分け'],
    ['ok','接続テスト']
  ]
};
})();
