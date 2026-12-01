// DUO Live!! 遠隔操作：VDO.Ninja の部屋（データだけ）につなぐ共通部品
// 部屋の名前と合言葉はアドレスの「#」より後ろ（#r=部屋&p=合言葉）で渡す。#より後ろはサーバーに送られない。
(function(){
  const clean=s=>String(s||'').replace(/[^A-Za-z0-9_-]/g,'');
  const cleanPw=s=>String(s||'').replace(/[^A-Za-z0-9]/g,'').slice(0,49);
  function readHash(){
    const h=(location.hash||'').replace(/^#/,'');const p=new URLSearchParams(h);
    return {room:clean(p.get('r')),pw:cleanPw(p.get('p'))};
  }
  function makeHash(room,pw){return '#r='+encodeURIComponent(clean(room))+'&p='+encodeURIComponent(cleanPw(pw));}
  function randomWord(n){const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';const a=new Uint32Array(n);crypto.getRandomValues(a);return Array.from(a,x=>c[x%c.length]).join('');}
  // つなぐ：onData(データ, 送り主UUID), onEvent(できごと)
  function connect(room,pw,label,onData,onEvent){
    const ifr=document.createElement('iframe');
    ifr.allow='autoplay;fullscreen';
    ifr.style.cssText='position:fixed;right:0;bottom:0;width:2px;height:2px;border:0;opacity:.01;pointer-events:none';
    ifr.src='https://vdo.ninja/?room='+encodeURIComponent(clean(room))+'&cleanish&dataonly&label='+encodeURIComponent(label)+'#p='+encodeURIComponent(cleanPw(pw));
    document.body.appendChild(ifr);
    function handler(e){
      if(e.source!==ifr.contentWindow)return;
      const d=e.data||{};
      if('dataReceived' in d&&d.dataReceived&&d.dataReceived.duoLive)onData(d.dataReceived.duoLive,d.UUID);
      if('action' in d&&onEvent)onEvent(d);
    }
    addEventListener('message',handler);
    return {
      iframe:ifr,
      send(obj){try{ifr.contentWindow.postMessage({sendData:{duoLive:obj},type:'pcs'},'*');return true;}catch(e){return false;}},
      close(){removeEventListener('message',handler);ifr.remove();}
    };
  }
  window.DuoVdo={clean,cleanPw,readHash,makeHash,randomWord,connect};
})();
