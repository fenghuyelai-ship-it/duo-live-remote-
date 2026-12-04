/* DUO MISSION!!「分岐点ダッシュ!!」効果音（表示ページと操作ページの試し聞きで共通）
   合成音（ファイル不要）＋ se フォルダの音（CC0）への差し替え。
   走行音（下地）とレールの継ぎ目の音は、トロッコの速さに合わせて鳴り続ける。 */
(function(){
'use strict';
let AC=null,VOL=0.8,ALLOW=()=>true,FORCE=false,MASTER=null;
function ac(){if(!FORCE&&!ALLOW())return null;if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return null;}
  MASTER=AC.createGain();MASTER.gain.value=1;MASTER.connect(AC.destination);}
  if(AC.state==='suspended')AC.resume();return AC;}
const out=()=>MASTER;
/* ---- 合成音の部品 ---- */
function tone(f,t0,d,type,v,f2){const a=ac();if(!a)return;const o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,a.currentTime+t0);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,a.currentTime+t0+d);g.gain.setValueAtTime(0.0001,a.currentTime+t0);g.gain.exponentialRampToValueAtTime(Math.max(0.0002,(v||.3)*VOL*GAIN),a.currentTime+t0+.01);
  g.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+t0+d);o.connect(g).connect(out());o.start(a.currentTime+t0);o.stop(a.currentTime+t0+d+.05);}
let NB=null;function noiseBuf(a){if(!NB||NB.sampleRate!==a.sampleRate){const n=a.sampleRate*2|0;NB=a.createBuffer(1,n,a.sampleRate);const c=NB.getChannelData(0);let last=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;last=(last+0.02*w)/1.02;c[i]=w*0.7+last*3;}}return NB;}
function noise(t0,d,v,type,f0,f1,q){const a=ac();if(!a)return;const s=a.createBufferSource();s.buffer=noiseBuf(a);s.loop=true;
  const f=a.createBiquadFilter();f.type=type||'highpass';f.Q.value=q||0.8;f.frequency.setValueAtTime(f0||1200,a.currentTime+t0);if(f1)f.frequency.exponentialRampToValueAtTime(f1,a.currentTime+t0+d);
  const g=a.createGain();g.gain.setValueAtTime(0.0001,a.currentTime+t0);g.gain.exponentialRampToValueAtTime(Math.max(0.0002,(v||.2)*VOL*GAIN),a.currentTime+t0+Math.min(.04,d/3));g.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+t0+d);
  s.connect(f).connect(g).connect(out());s.start(a.currentTime+t0,Math.random());s.stop(a.currentTime+t0+d+.05);}
let GAIN=1;
const SFX={
  clack(){noise(0,.05,.5,'bandpass',900,0,1.2);tone(150,0,.08,'sine',.35);noise(.13,.05,.4,'bandpass',700,0,1.2);tone(120,.13,.08,'sine',.3);},
  rumble(){noise(0,1.6,.5,'lowpass',220,160,.7);},
  pick(){tone(880,0,.14,'sine',.28);tone(1320,.11,.28,'sine',.26);},
  go(){noise(0,.75,.45,'bandpass',300,2600,1.4);tone(110,0,.5,'sawtooth',.06,220);},
  crumble(){noise(0,1.3,.6,'lowpass',500,120,.8);for(let i=0;i<9;i++){const t=.05+i*.11+Math.random()*.06;noise(t,.06,.35,'bandpass',600+Math.random()*900,0,2);}tone(55,0,.9,'sine',.5,38);},
  ah(){tone(311,0,.22,'square',.14);tone(466,0,.22,'square',.12);tone(622,.0,.26,'triangle',.12);},
  fall(){tone(900,0,1.3,'triangle',.22,110);noise(0,1.3,.25,'bandpass',2400,300,1);},
  land(){tone(70,0,.6,'sine',.7,40);noise(0,.35,.45,'lowpass',400,120,.7);},
  wrong(){tone(140,0,.6,'sawtooth',.22);tone(147,0,.6,'square',.1);},
  half(){tone(392,0,.32,'triangle',.24);tone(370,.32,.32,'triangle',.24);tone(349,.64,.32,'triangle',.24);tone(330,.96,.8,'triangle',.24,290);},
  glow(){for(let i=0;i<14;i++){const t=i*.08+Math.random()*.04;tone(1800+Math.random()*2400,t,.35,'sine',.10);}tone(1047,0,1.2,'triangle',.06);},
  ok(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.09,.4,'triangle',.24));tone(1319,.36,.7,'sine',.12);},
  coin(){tone(1568,0,.18,'sine',.25);tone(2093,.07,.3,'sine',.22);},
  feint(){noise(0,1.6,.35,'bandpass',300,3000,2);tone(180,0,1.6,'sawtooth',.07,720);},
  creak(){tone(95,0,.55,'sawtooth',.08,140);tone(140,.22,.4,'sawtooth',.06,95);noise(0,.55,.12,'bandpass',900,600,6);},
  catch(){[310,780,1210,1740].forEach((f,i)=>tone(f,0,.7-i*.1,'sine',.22-i*.04));noise(0,.12,.4,'highpass',1800);tone(80,0,.3,'sine',.5);},
  dash(){noise(0,1.4,.5,'bandpass',200,3200,1.2);tone(70,0,1.2,'sawtooth',.06,140);},
  brake(){tone(2500,0,1.0,'sawtooth',.05,1800);tone(3100,0,1.0,'sawtooth',.035,2300);noise(0,1.0,.25,'bandpass',4200,2800,6);},
  next(){noise(0,.35,.3,'bandpass',800,3000,1.2);},
  drum(){for(let i=0;i<20;i++)noise(i*.05,.045,.22+i*.006,'bandpass',1700,0,1.4);tone(70,0,1.0,'sine',.12);},
  gate(){noise(0,.06,.5,'bandpass',2600,0,3);tone(420,0,.12,'square',.12);tone(1100,.08,.3,'triangle',.18,700);noise(.12,.05,.4,'bandpass',1800,0,3);},
  light(){[784,988,1175,1568].forEach((f,i)=>tone(f,i*.09,1.3,'sine',.15));noise(0,1.3,.12,'highpass',5000,9000);},
  crash(){tone(60,0,.55,'sine',.85,32);noise(0,.5,.65,'lowpass',1400,180,.7);for(let i=0;i<7;i++)noise(.03+Math.random()*.25,.05,.35,'bandpass',800+Math.random()*1800,0,2);},
  clear(){[523,659,784].forEach((f,i)=>tone(f,i*.13,.2,'square',.12));tone(1047,.39,1.0,'square',.14);tone(523,.39,1.0,'triangle',.14);tone(784,.39,1.0,'triangle',.1);},
  over(){[392,370,349].forEach((f,i)=>tone(f,i*.36,.34,'sawtooth',.12));tone(330,1.08,1.1,'sawtooth',.12,210);},
  count(){tone(1500,0,.045,'square',.08);},
  stamp(){tone(95,0,.3,'sine',.65,55);noise(0,.14,.55,'lowpass',900);}
};
/* ---- くり返し（ドラムロール）：結末の合図を待つ間ずっと鳴らす ---- */
let LOOP=null;
function loop(n){loopStop();if(!ALLOW())return;const c=SOUNDS[n]||{};if(c.mode==='off')return;const vol=typeof c.vol==='number'?c.vol:1;
  const a=ac();if(!a)return;
  if(c.mode==='file'&&c.file){const L={n,src:null,gain:null,dead:false};LOOP=L;
    loadBuf(c.file).then(buf=>{if(L.dead)return;const s=a.createBufferSource();s.buffer=buf;s.loop=true;const g=a.createGain();g.gain.value=VOL*vol;s.connect(g).connect(out());s.start();L.src=s;L.gain=g;rep({n,mode:'file',file:c.file,res:a.state==='running'?'ok':'blocked'});})
      .catch(()=>{if(!L.dead){LOOP=null;loopSynth(n,vol);}});return;}
  loopSynth(n,vol);}
function loopSynth(n,vol){const once=()=>{GAIN=vol;try{SFX[n]&&SFX[n]();}catch(e){}GAIN=1;};once();LOOP={n,iv:setInterval(once,1000),dead:false};rep({n,mode:'synth',res:AC&&AC.state==='running'?'ok':'blocked'});}
function loopStop(){if(!LOOP)return;const L=LOOP;LOOP=null;L.dead=true;if(L.iv)clearInterval(L.iv);
  if(L.gain&&AC){try{L.gain.gain.setTargetAtTime(0,AC.currentTime,.05);}catch(e){}setTimeout(()=>{try{L.src&&L.src.stop();}catch(e){}},300);}}
/* ---- 音ファイル（se/ の中）を Web Audio で鳴らす ---- */
const BUF={};
function loadBuf(file){const a=AC;if(!a)return Promise.reject();
  if(!BUF[file])BUF[file]=fetch(BASE+encodeURIComponent(file)).then(r=>{if(!r.ok)throw new Error('404');return r.arrayBuffer();})
    .then(b=>new Promise((res,rej)=>a.decodeAudioData(b,res,rej))).catch(e=>{delete BUF[file];throw e;});
  return BUF[file];}
let BASE='se/';
const SRC=new Set();
function playBuf(file,vol,opt){return loadBuf(file).then(buf=>{const a=AC;const s=a.createBufferSource();s.buffer=buf;if(opt&&opt.rate)s.playbackRate.value=opt.rate;
  const g=a.createGain();g.gain.value=Math.max(0,VOL*vol*(opt&&opt.gain!=null?opt.gain:1));s.connect(g).connect(out());s.onended=()=>SRC.delete(s);SRC.add(s);s.start();return a.state;});}
let SOUNDS={},REPORT=null;const rep=o=>{try{REPORT&&REPORT(o);}catch(e){}};
function sfx(n,force,opt){
  if(!force&&!ALLOW())return;
  const c=SOUNDS[n]||{};const mode=c.mode||'synth';const vol=typeof c.vol==='number'?c.vol:1;
  if(mode==='off'){if(!(opt&&opt.quiet))rep({n,mode:'off',res:'off'});return;}
  const synth=(why)=>{FORCE=!!force;let st='none';try{const a=ac();st=a?a.state:'none';GAIN=vol*(opt&&opt.gain!=null?opt.gain:1);SFX[n]&&SFX[n]();}catch(e){}GAIN=1;FORCE=false;
    if(!(opt&&opt.quiet))rep({n,mode:'synth',file:why?c.file:undefined,res:st==='running'?(why||'ok'):'blocked'});};
  if(mode==='file'&&c.file){FORCE=!!force;const a=ac();FORCE=false;if(!a){synth();return;}
    playBuf(c.file,vol,opt).then(st=>{if(!(opt&&opt.quiet))rep({n,mode:'file',file:c.file,res:st==='running'?'ok':'blocked'});}).catch(()=>synth('fallback'));return;}
  synth();
}
/* ---- 走っている間の音：下地（ループ）＋レールの継ぎ目（速さに合わせて「ガタン、ゴトン」） ---- */
let RUN={src:null,gain:null,key:'',level:0,nextClack:0,lastT:0};
function rumbleStart(){const a=AC;if(!a)return;const c=SOUNDS.rumble||{};const key=(c.mode||'synth')+':'+(c.file||'');
  if(RUN.src&&RUN.key===key)return;rumbleStop();if(c.mode==='off')return;RUN.key=key;
  const g=a.createGain();g.gain.value=0;g.connect(out());RUN.gain=g;
  if(c.mode==='file'&&c.file){loadBuf(c.file).then(buf=>{if(RUN.gain!==g)return;const s=a.createBufferSource();s.buffer=buf;s.loop=true;s.connect(g);s.start();RUN.src=s;}).catch(()=>{RUN.key='';});RUN.src={stop(){}};}
  else{const s=a.createBufferSource();s.buffer=noiseBuf(a);s.loop=true;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=190;f.Q.value=.6;s.connect(f).connect(g);s.start();RUN.src=s;RUN.filter=f;}
}
function rumbleStop(){try{RUN.src&&RUN.src.stop();}catch(e){}try{RUN.gain&&RUN.gain.disconnect();}catch(e){}RUN.src=null;RUN.gain=null;RUN.key='';}
/* speed: 単位/秒（ふだん7・全速26）。0で止まる */
function running(speed,now){
  const a=AC;if(!a||a.state!=='running'||!ALLOW()){return;}
  rumbleStart();
  const sp=Math.max(0,Math.min(1.2,speed/26));
  if(RUN.gain){const c=SOUNDS.rumble||{};const vol=typeof c.vol==='number'?c.vol:1;const target=speed>0.5?VOL*vol*(0.25+0.6*sp):0;RUN.gain.gain.setTargetAtTime(target,a.currentTime,.12);
    if(RUN.src&&RUN.src.playbackRate)RUN.src.playbackRate.setTargetAtTime(c.mode==='file'?0.8+0.45*sp:1,a.currentTime,.2);
    if(RUN.filter)RUN.filter.frequency.setTargetAtTime(150+250*sp,a.currentTime,.2);}
  // ガタンゴトン：レール1本ぶん（約6）ごとに2回
  if(speed>0.5){if(!RUN.nextClack||now<RUN.lastT)RUN.nextClack=now+.2;RUN.lastT=now;
    if(now>=RUN.nextClack){sfx('clack',false,{quiet:true,gain:0.55+0.45*sp,rate:0.9+0.25*sp});RUN.nextClack=now+Math.max(.2,6/speed);}}
  else RUN.nextClack=0;
}
function runningStop(){if(RUN.gain&&AC)RUN.gain.gain.setTargetAtTime(0,AC.currentTime,.1);RUN.nextClack=0;}
function stopSounds(){SRC.forEach(s=>{try{s.stop();}catch(e){}});SRC.clear();}
window.BDS={
  sfx,stopSounds,running,runningStop,loop,loopStop,
  setVol(v){if(typeof v==='number')VOL=v;},
  setBase(b){BASE=b;},
  setSounds(o){const old=JSON.stringify(SOUNDS.rumble||{});SOUNDS=o||{};if(JSON.stringify(SOUNDS.rumble||{})!==old)rumbleStop();
    if(AC)Object.values(SOUNDS).forEach(c=>{if(c&&c.mode==='file'&&c.file)loadBuf(c.file).catch(()=>{});});},
  setAllow(f){ALLOW=f;},
  onReport(f){REPORT=f;},
  audioState(){return AC?AC.state:'none';},
  unlock(){FORCE=true;const a=ac();FORCE=false;if(!a)return Promise.resolve('none');
    try{const b=a.createBuffer(1,1,22050),s=a.createBufferSource();s.buffer=b;s.connect(a.destination);s.start();}catch(e){}
    return a.resume().then(()=>a.state).catch(()=>a.state);}
};
})();
