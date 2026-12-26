// ひとことボード：入力ページと表示ページで共通の決まり
// 文言は {n:通し番号, id:書いた端末, text:文言} で持つ。番号が大きいほうが新しい。
(function(){
  const MAX=60,LINES=6;
  const seg=(typeof Intl!=='undefined'&&Intl.Segmenter)?new Intl.Segmenter('ja',{granularity:'grapheme'}):null;
  const chars=s=>seg?Array.from(seg.segment(s),x=>x.segment):Array.from(s);
  const count=s=>chars(s).filter(c=>c!=='\n').length;
  // 改行をそろえ、見えない制御文字と文字の向きを変える記号を除く
  function tidy(s){
    return String(s==null?'':s).replace(/\r\n?|[\u2028\u2029]/g,'\n').replace(/\t/g,' ')
      .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'')
      .split('\n').map(l=>l.replace(/\s+$/,'')).join('\n').replace(/\n{3,}/g,'\n\n').replace(/^\n+|\s+$/g,'');
  }
  const lines=s=>s?s.split('\n').length:0;
  const fits=s=>count(s)<=MAX&&lines(s)<=LINES&&s.length<=600;
  const zero=()=>({n:0,id:'',text:''});
  // 届いたデータの形を確かめる。おかしければ null
  function read(m){
    if(!m||typeof m!=='object'||!Number.isSafeInteger(m.n)||m.n<0||typeof m.id!=='string'||typeof m.text!=='string')return null;
    const text=tidy(m.text);if(!fits(text))return null;
    return {n:m.n,id:m.id.slice(0,16),text};
  }
  const newer=(a,b)=>a.n>b.n||(a.n===b.n&&a.id>b.id);
  const same=(a,b)=>a.n===b.n&&a.id===b.id;
  const load=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
  const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
  // お試しページ（try.html）の中にいるときだけ、つながりの記録を渡す
  const note=(who,d)=>{try{if(parent!==window&&parent.hkNote)parent.hkNote(who,d);}catch(e){}};
  window.HK={note,MAX,LINES,count,lines,tidy,fits,zero,read,newer,same,load,save};
})();
