/* DUO Live!! ゲームイベント共通の効果音（共通仕様7章）。音の一覧（LIB）は少数派ハンターと同じ。
   配信画面（match_show.html）と操作画面の両方が読み込む。 */
window.SFX=(function(){
  let AC=null,NB=null,VOL=.7,mute=false;
  const ac=()=>{try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}return AC};
  function tone(f,d,t=0,type='square',v=.07,f2=0){const a=ac();if(!a||VOL<=0)return;const o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=type;o.frequency.setValueAtTime(f,n);if(f2)o.frequency.exponentialRampToValueAtTime(f2,n+d);g.gain.setValueAtTime(v*VOL,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(g).connect(a.destination);o.start(n);o.stop(n+d+.02)}
  function noise(d,t=0,v=.2,fq=2000,q=1,type='bandpass'){const a=ac();if(!a||VOL<=0)return;if(!NB){NB=a.createBuffer(1,a.sampleRate*2,a.sampleRate);const c=NB.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=Math.random()*2-1}
    const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain(),n=a.currentTime+t;s.buffer=NB;f.type=type;f.frequency.value=fq;f.Q.value=q;g.gain.setValueAtTime(v*VOL,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);s.connect(f).connect(g).connect(a.destination);s.start(n,Math.random());s.stop(n+d+.02)}
  const LIB={
   none:['なし',()=>{}],
   chime:['チャイム（ピンポン）',()=>{tone(660,.12);tone(990,.3,.12)}],
   quiz:['出題音（ジャジャン）',()=>{tone(392,.12,0,'sawtooth',.06);tone(523,.12,0,'sawtooth',.05);tone(784,.45,.14,'sawtooth',.06);tone(1047,.45,.14,'sawtooth',.05)}],
   pop:['ポップ（ポポン）',()=>{tone(880,.07,0,'sine',.14,1320);tone(1320,.1,.09,'sine',.14,1760)}],
   coin:['コイン（チャリーン）',()=>{tone(988,.08,0,'square',.06);tone(1319,.45,.08,'square',.06)}],
   rise:['上がる音（ヒュイーン）',()=>tone(300,.6,0,'sawtooth',.05,1800)],
   whistle:['ホイッスル（ピーッ）',()=>{tone(2100,.5,0,'sine',.1);tone(2160,.5,0,'sine',.05)}],
   gong:['ゴング（ゴーン）',()=>{tone(110,1.6,0,'sine',.3);tone(165,1.2,0,'sine',.14);tone(233,.9,0,'sine',.07)}],
   buzzer:['ブザー（ブーッ）',()=>{tone(150,.6,0,'sawtooth',.09);tone(155,.6,0,'square',.05)}],
   end:['終了音（テーテン）',()=>{tone(440,.15);tone(300,.45,.15)}],
   tick:['電子音（ピッ）',()=>tone(1250,.05,0,'sine',.1)],
   wood:['木の音（コッ）',()=>tone(700,.05,0,'square',.08,450)],
   clock:['時計（チッ）',()=>noise(.04,0,.5,4500,3)],
   flip:['めくり（ピロッ）',()=>{tone(520,.08);tone(780,.14,.08)}],
   swish:['風切り（シュッ）',()=>noise(.28,0,.4,1500,.7)],
   drum:['ドラムロール（電子）',()=>{for(let i=0;i<11;i++)tone(120+i*6,.05,i*.055,'triangle',.14);tone(880,.22,.66)}],
   snare:['ドラムロール（スネア＋シンバル）',()=>{for(let i=0;i<14;i++)noise(.05,i*.045,.25+i*.02,1800,1);noise(.9,.66,.3,6000,.5,'highpass')}],
   fan:['ファンファーレ（短い）',()=>{[523,659,784,1047].forEach((f,i)=>tone(f,.2,i*.11));tone(1047,.7,.46)}],
   fan2:['ファンファーレ（パッパッパッパーン）',()=>{[0,.15,.3].forEach(t=>tone(523,.12,t,'sawtooth',.06));tone(659,.13,.45,'sawtooth',.06);tone(784,.8,.6,'sawtooth',.06);tone(1047,.8,.6,'square',.04)}],
   cheer:['歓声（ワーッ）',()=>{for(let i=0;i<32;i++)noise(.14,i*.04,.12,700+Math.random()*2600,2)}],
   sad:['残念（ポワワワーン）',()=>[392,370,349,330].forEach((f,i)=>tone(f,i===3?.7:.22,i*.25,'sawtooth',.05))],
   boing:['ビヨーン',()=>tone(200,.5,0,'sine',.18,600)],
   file:['自分の音ファイル',()=>{}]
  };
  /* 解答一致させまSHOW の場面（演出 fx と1対1）。3つ目がはじめの音 */
  const SCENES=[
   ['question','出題（Q.○のカード）','quiz'],
   ['ready','書けた！','pop'],
   ['drum','蓋を開ける前のドラムロール','snare'],
   ['reveal','「それではお二方の回答は！？」のジャン','quiz'],
   ['open','蓋がめくれる','flip'],
   ['match','一致！','fan'],
   ['miss','不一致','buzzer'],
   ['consult','協議中に入る','whistle'],
   ['tick','協議中の時計（1秒ごと）','clock'],
   ['verdict','協議の判定','chime'],
   ['count','ポイントのカウント','tick'],
   ['total','最終結果の合計ドン','gong'],
   ['finish','最終結果（ふつう）','fan'],
   ['perfect','全問一致（10pt）','fan2'],
   ['zero','全問ズレ（0pt）','sad'],
   ['title','称号','coin'],
   ['test','テスト表示','pop']
  ];
  const DEF=Object.fromEntries(SCENES.map(s=>[s[0],s[2]]));
  /* st：{sfx:{場面:音の名前}, sfxFile:{場面:ファイル名}, sfxVol:0〜1.5} */
  function play(scene,st,localUrl){if(mute)return;st=st||{};VOL=st.sfxVol??.7;
    const id=(st.sfx||{})[scene]||DEF[scene]||'none';
    if(id==='file'){const n=(st.sfxFile||{})[scene];const src=localUrl||(n?(window.SFX_SRC?window.SFX_SRC(n):'sfx/'+encodeURIComponent(n)):'');
      if(src){const a=new Audio(src);a.volume=Math.max(0,Math.min(1,VOL));a.play().catch(()=>{});}return;}
    (LIB[id]||LIB.none)[1]();}
  return{LIB,SCENES,DEF,play,resume:ac,setMute:m=>{mute=!!m}};
})();
