/* DUO Live!! ゲームイベント共通の効果音（共通仕様7章）。音の一覧（LIB）は少数派ハンターと同じ。
   配信画面（match_show.html）と操作画面の両方が読み込む。 */
window.SFX=(function(){
  let AC=null,NB=null,VOL=.7,mute=false;
  const ac=()=>{try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}return AC};
  function tone(f,d,t=0,type='square',v=.07,f2=0){const a=ac();if(!a||VOL<=0)return;const o=a.createOscillator(),g=a.createGain(),n=a.currentTime+t;o.type=type;o.frequency.setValueAtTime(f,n);if(f2)o.frequency.exponentialRampToValueAtTime(f2,n+d);g.gain.setValueAtTime(v*VOL,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);o.connect(g).connect(a.destination);o.start(n);o.stop(n+d+.02)}
  function noise(d,t=0,v=.2,fq=2000,q=1,type='bandpass'){const a=ac();if(!a||VOL<=0)return;if(!NB){NB=a.createBuffer(1,a.sampleRate*2,a.sampleRate);const c=NB.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=Math.random()*2-1}
    const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain(),n=a.currentTime+t;s.buffer=NB;f.type=type;f.frequency.value=fq;f.Q.value=q;g.gain.setValueAtTime(v*VOL,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);s.connect(f).connect(g).connect(a.destination);s.start(n,Math.random());s.stop(n+d+.02)}
  /* CC0 の音（sfx フォルダの mp3。Kenney／OpenGameArt／Adbertiser SFX、すべて CC0。x_ はそれらを重ねた組み合わせ音）。音量はそろえてある。Web Audio で鳴らす（iPad でも1回タップ後に鳴る） */
  const BASE=(()=>{try{const c=document.currentScript&&document.currentScript.src;if(c)return c.replace(/[^/]*$/,'')+'sfx/';}catch(e){}return 'sfx/';})();
  const CC0={
   "x_drum18":["CC0：ドラムロール（1.8秒・だんだん大きく）", "mix"],
   "x_drum18_k":["CC0：ドラムロール（1.8秒・そのまま）", "mix"],
   "x_reveal_crash":["CC0：ジャン！（ヒット＋シンバル）", "mix"],
   "x_match_applause":["CC0：ピンポン＋拍手", "mix"],
   "x_match_tada":["CC0：タダー＋歓声", "mix"],
   "x_miss_aww":["CC0：ブブー＋「あ〜…」", "mix"],
   "x_perfect":["CC0：ファンファーレ＋大歓声＋拍手", "mix"],
   "x_zero":["CC0：ワワワワーン＋「あ〜…」", "mix"],
   "x_total_gong":["CC0：ゴング＋ドン", "mix"],
   "x_finish":["CC0：成功ジングル＋拍手", "mix"],
   "k_hit11":["CC0：ジングル「ジャン」HIT11", "kenney"],
   "k_hit15":["CC0：ジングル「ジャジャーン」HIT15", "kenney"],
   "k_hit03":["CC0：ジングル「ジャン」HIT03", "kenney"],
   "k_steel07":["CC0：スチールドラム STEEL07", "kenney"],
   "k_steel01":["CC0：スチールドラム STEEL01", "kenney"],
   "k_steel03":["CC0：スチールドラム STEEL03", "kenney"],
   "k_sax07":["CC0：サックス SAX07", "kenney"],
   "k_nes00":["CC0：ファミコン風 NES00", "kenney"],
   "k_conf1":["CC0：決定音（ピコン）", "kenney"],
   "k_conf2":["CC0：決定音（ピポン）", "kenney"],
   "k_conf3":["CC0：決定音（短い）", "kenney"],
   "k_error6":["CC0：エラー音（ブブッ）", "kenney"],
   "k_question1":["CC0：はてな音（ピロ？）", "kenney"],
   "k_tick2":["CC0：チッ（電子）", "kenney"],
   "k_tick1":["CC0：チッ（低め）", "kenney"],
   "k_bong":["CC0：ボン", "kenney"],
   "k_bookflip1":["CC0：本をめくる1", "kenney"],
   "k_bookflip2":["CC0：本をめくる2", "kenney"],
   "k_cardslide":["CC0：カードを滑らせる", "kenney"],
   "k_chiplay":["CC0：チップを置く", "kenney"],
   "k_coins":["CC0：コインを持つ（チャリ）", "kenney"],
   "k_bellheavy":["CC0：鐘のような重い音", "kenney"],
   "o_gong1":["CC0：ゴング1（ゴーン）", "oga"],
   "o_gong2":["CC0：ゴング2（ゴーン）", "oga"],
   "o_bell1":["CC0：ベル1（チーン）", "oga"],
   "o_bell2":["CC0：ベル2", "oga"],
   "o_bell3":["CC0：ベル3", "oga"],
   "o_paper1":["CC0：紙をめくる1", "oga"],
   "o_paper2":["CC0：紙をめくる2", "oga"],
   "o_paper3":["CC0：紙をめくる3", "oga"],
   "a_drum_roll":["CC0：ドラムロール", "adb"],
   "a_crash":["CC0：シンバル（ジャーン）", "adb"],
   "a_news_sting":["CC0：ニュースのジングル", "adb"],
   "a_reveal_stinger":["CC0：発表のジングル", "adb"],
   "a_tada":["CC0：ジャジャーン（タダー）", "adb"],
   "a_success_jingle_1":["CC0：成功ジングル1", "adb"],
   "a_success_jingle_2":["CC0：成功ジングル2", "adb"],
   "a_positive_chord":["CC0：明るい和音", "adb"],
   "a_fail_jingle":["CC0：失敗ジングル", "adb"],
   "a_question_hmm":["CC0：うーん？のジングル", "adb"],
   "a_mystery":["CC0：なぞのジングル", "adb"],
   "a_suspense_hit":["CC0：ドンッ（緊張）", "adb"],
   "a_wrong_buzzer":["CC0：ブブー（不正解ブザー）", "adb"],
   "a_error_buzz":["CC0：ブッ（短いブザー）", "adb"],
   "a_correct_1":["CC0：ピンポン（正解1）", "adb"],
   "a_correct_2":["CC0：ピンポン（正解2）", "adb"],
   "a_wah_wah_fail":["CC0：ワワワワーン（残念）", "adb"],
   "a_drum_hit_fail":["CC0：ズコー（ドラムのオチ）", "adb"],
   "a_slide_whistle_down":["CC0：ヒュ〜（下がる笛）", "adb"],
   "a_applause_1":["CC0：拍手1", "adb"],
   "a_applause_2":["CC0：拍手2", "adb"],
   "a_applause_short":["CC0：拍手（短い）", "adb"],
   "a_cheer":["CC0：歓声（ワーッ）", "adb"],
   "a_crowd_aww":["CC0：「あ〜…」（客席）", "adb"],
   "a_crowd_ooh":["CC0：「おお〜」（客席）", "adb"],
   "a_crowd_wow":["CC0：「わぁ！」（客席）", "adb"],
   "a_clock_tick":["CC0：時計（チクタク）", "adb"],
   "a_tick_1":["CC0：チッ（時計）", "adb"],
   "a_stopwatch":["CC0：ストップウォッチ", "adb"],
   "a_boxing_bell":["CC0：ゴング（カーン）", "adb"],
   "a_ding_success":["CC0：ピローン（成功）", "adb"],
   "a_ding_1":["CC0：チーン", "adb"],
   "a_level_up_1":["CC0：レベルアップ", "adb"],
   "a_coin_1":["CC0：コイン1（チャリン）", "adb"],
   "a_coin_2":["CC0：コイン2", "adb"],
   "a_cha_ching":["CC0：チャリーン（レジ）", "adb"],
   "a_sparkle_1":["CC0：キラキラ", "adb"],
   "a_reveal_glow_1":["CC0：キラーン（登場）", "adb"],
   "a_hit_cinematic_1":["CC0：ドーン（映画風）", "adb"],
   "a_impact_hard_1":["CC0：ドン（強い）", "adb"],
   "a_boom_1":["CC0：ドゴォン", "adb"],
   "a_pop_1":["CC0：ポンッ", "adb"],
   "a_pop_bubble_1":["CC0：ポコッ", "adb"],
   "a_bloop_1":["CC0：プルンッ", "adb"],
   "a_swipe_1":["CC0：シュッ（めくる）", "adb"],
   "a_suspense_sting":["CC0：ジャーン（緊張）", "adb"],
   "a_party_horn_1":["CC0：パーティーの笛", "adb"],
   "a_confetti_popper":["CC0：クラッカー", "adb"]
  };
  const BUF={};let report=null;
  function loadBuf(id){if(!BUF[id])BUF[id]=fetch(BASE+id+'.mp3').then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer();})
      .then(b=>new Promise((res,rej)=>{const a=ac();if(!a)return rej(new Error('noaudio'));a.decodeAudioData(b,res,rej);})).catch(e=>{delete BUF[id];throw e;});return BUF[id];}
  function playCC0(id,scene){const a=ac();if(!a){report&&report({scene,id,res:'blocked'});return;}
    loadBuf(id).then(buf=>{const s=a.createBufferSource(),g=a.createGain();s.buffer=buf;g.gain.value=Math.max(0,VOL);s.connect(g).connect(a.destination);s.start();
      report&&report({scene,id,res:a.state==='running'?'ok':'blocked'});})
    .catch(()=>{report&&report({scene,id,res:'missing'});});}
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
  {const f=LIB.file;delete LIB.file;Object.entries(CC0).forEach(([k,v])=>{LIB[k]=[v[0],()=>{}];});LIB.file=f;}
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
      if(src){const a=new Audio(src);a.volume=Math.max(0,Math.min(1,VOL));a.play().then(()=>report&&report({scene,id,res:'ok'})).catch(()=>report&&report({scene,id,res:'blocked'}));}else report&&report({scene,id,res:'missing'});return;}
    if(CC0[id]){playCC0(id,scene);return;}
    (LIB[id]||LIB.none)[1]();report&&report({scene,id,res:id==='none'?'none':((AC&&AC.state==='running')?'ok':'blocked')});}
  const preload=ids=>ids.filter(i=>CC0[i]).forEach(i=>loadBuf(i).catch(()=>{}));
  return{LIB,CC0,SCENES,DEF,play,resume:ac,setMute:m=>{mute=!!m},onPlayed:f=>{report=f},preload,state:()=>AC?AC.state:'none',BASE};
})();
