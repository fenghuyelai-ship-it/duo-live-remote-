// 解答一致させまSHOW（遠隔操作版）：画像・自分の効果音の置き場（この端末の IndexedDB）と、VDO.Ninja で小分けに送る部品
// 画像や音は公開リポジトリに置かず、操作する端末で選んで、表示ページへ直接送る。
(function(){
  const DB='duomatch_assets', ST='files';
  let dbp=null;
  function db(){
    if(dbp)return dbp;
    dbp=new Promise((res,rej)=>{
      let r;try{r=indexedDB.open(DB,1);}catch(e){rej(e);return;}
      r.onupgradeneeded=()=>{r.result.createObjectStore(ST);};
      r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
    });
    return dbp;
  }
  async function get(id){
    try{const d=await db();return await new Promise(res=>{const q=d.transaction(ST).objectStore(ST).get(id);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null);});}
    catch(e){return null;}
  }
  async function put(id,val){
    try{const d=await db();await new Promise(res=>{const t=d.transaction(ST,'readwrite');t.objectStore(ST).put(val,id);t.oncomplete=res;t.onerror=res;});return true;}
    catch(e){return false;}
  }
  async function hashOf(str){
    const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));
    return Array.from(new Uint8Array(b).slice(0,10),x=>x.toString(16).padStart(2,'0')).join('');
  }
  // データURL → 画面で使えるURL（Blob URL）。同じidは使い回す
  const urls={};
  function urlOf(id,dataUrl){
    if(urls[id])return urls[id];
    try{
      const m=/^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl);
      const bin=m[2]?atob(m[3]):decodeURIComponent(m[3]);
      const u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
      urls[id]=URL.createObjectURL(new Blob([u8],{type:m[1]||'application/octet-stream'}));
    }catch(e){urls[id]=dataUrl;}
    return urls[id];
  }
  async function url(id){const v=await get(id);return v?urlOf(id,v.data):null;}
  // 小分けにして送る（VDO.Ninja のデータの通り道は1回に送れる量が限られるため）
  const CHUNK=30000;
  function split(id,v){
    const s=v.data,n=Math.max(1,Math.ceil(s.length/CHUNK)),out=[];
    for(let i=0;i<n;i++)out.push({kind:'chunk',id,i,n,name:v.name||'',type:v.type||'',part:s.slice(i*CHUNK,(i+1)*CHUNK)});
    return out;
  }
  // 受け取り側：そろったら保存して知らせる
  const parts={};
  async function receive(c,onDone){
    if(!c||!c.id||typeof c.part!=='string')return;
    const p=parts[c.id]||(parts[c.id]={n:c.n,got:0,arr:new Array(c.n)});
    if(p.arr[c.i]!=null)return;
    p.arr[c.i]=c.part;p.got++;
    if(p.got<p.n)return;
    delete parts[c.id];
    const data=p.arr.join('');
    if(await hashOf(data)!==c.id)return; // 途中で崩れたものは捨てる（もう一度お願いする）
    await put(c.id,{data,name:c.name,type:c.type});
    onDone&&onDone(c.id);
  }
  window.DuoAssets={get,put,url,urlOf,hashOf,split,receive};
})();
