// DUO Live!! 特殊賞（遠隔版）：合図と絵の通り道
// ふだんは VDO.Ninja の部屋（../vdo_common.js）。アドレスに ?local=1 を付けると、同じブラウザの中だけで
// つながる（作業場での確認用。本番では使わない）。
// 絵は大きいので、小さく切って順に送り、受け取った側が「そろった／足りない」を返事する。
(function () {
  const CHUNK = 12000;      // 1回に送る文字数
  const PER_TICK = 4, TICK_MS = 30;

  // 短い指紋（同じ絵かどうかの見分け用。暗号の強さは要らない）
  function hash(str) {
    let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0') + '_' + str.length.toString(36);
  }

  // role：'control'（採点ページ）／'display'（表示ページ）
  function open(opt) {
    const { room, pw, role, local, onMsg, onAsset } = opt;
    const me = role + '_' + Math.random().toString(36).slice(2, 8);
    let raw = null, bc = null, vdo = null, closed = false;
    const inbox = {};       // 受け取り途中の絵 hash → {n, parts[], got}
    const outbox = {};      // 送り途中の絵 hash → {parts[], onProgress, onDone, timer}

    function deliver(m) {
      if (closed || !m || m.sa !== 1 || m.from === me) return;
      if (m.to && m.to !== role) return;
      switch (m.t) {
        case 'ah': inbox[m.hash] = { n: m.n, parts: new Array(m.n), got: 0 }; return;
        case 'ac': { const b = inbox[m.hash]; if (b && m.i >= 0 && m.i < b.n && b.parts[m.i] === undefined) { b.parts[m.i] = m.d; b.got++; } return; }
        case 'ae': {
          const b = inbox[m.hash];
          if (!b) { send({ t: 'aneed', hash: m.hash, all: true }); return; }
          const miss = []; for (let i = 0; i < b.n; i++) if (b.parts[i] === undefined) miss.push(i);
          if (miss.length) { send({ t: 'aneed', hash: m.hash, miss: miss.slice(0, 400) }); return; }
          const data = b.parts.join(''); delete inbox[m.hash];
          if (hash(data) !== m.hash) { send({ t: 'aneed', hash: m.hash, all: true }); return; }
          send({ t: 'aok', hash: m.hash });
          onAsset && onAsset(m.hash, data);
          return;
        }
        case 'aok': { const o = outbox[m.hash]; if (o) { clearInterval(o.timer); delete outbox[m.hash]; o.onDone && o.onDone(true); } return; }
        case 'aneed': { const o = outbox[m.hash]; if (o) pump(m.hash, m.all ? null : m.miss); return; }
      }
      onMsg && onMsg(m);
    }

    if (local) {
      bc = new BroadcastChannel('duoSA_local_' + room);
      bc.onmessage = e => deliver(e.data);
      raw = m => bc.postMessage(m);
    } else {
      vdo = window.DuoVdo.connect(room, pw, role, m => deliver(m));
      raw = m => vdo.send(m);
    }
    function send(m) { if (closed) return false; m.sa = 1; m.from = me; try { raw(m); return true; } catch (e) { return false; } }

    // 絵を送る。list が null なら全部、配列ならその番号だけ送り直す
    function pump(h, list) {
      const o = outbox[h]; if (!o) return;
      clearInterval(o.timer);
      const idx = list || o.parts.map((_, i) => i);
      let k = 0;
      if (!list) send({ t: 'ah', hash: h, n: o.parts.length });
      o.timer = setInterval(() => {
        for (let j = 0; j < PER_TICK && k < idx.length; j++, k++) send({ t: 'ac', hash: h, i: idx[k], d: o.parts[idx[k]] });
        o.onProgress && o.onProgress(Math.min(1, k / idx.length));
        if (k >= idx.length) { clearInterval(o.timer); send({ t: 'ae', hash: h }); o.endAt = Date.now(); }
      }, TICK_MS);
    }
    function pushAsset(h, data, onProgress, onDone) {
      if (outbox[h]) return;
      const parts = []; for (let i = 0; i < data.length; i += CHUNK) parts.push(data.slice(i, i + CHUNK));
      outbox[h] = { parts, onProgress, onDone, timer: 0, endAt: 0 };
      pump(h, null);
    }
    // 返事が来ないまま止まった送信を片づける（相手が読み直されたときなど）。次の status でまた送られる
    const sweep = setInterval(() => {
      for (const h in outbox) { const o = outbox[h]; if (o.endAt && Date.now() - o.endAt > 6000) { delete outbox[h]; o.onDone && o.onDone(false); } }
    }, 2000);

    return {
      send, pushAsset,
      sending: () => Object.keys(outbox),
      iframe: vdo && vdo.iframe,
      close() { closed = true; clearInterval(sweep); for (const h in outbox) clearInterval(outbox[h].timer); bc && bc.close(); vdo && vdo.close(); }
    };
  }
  window.SaLink = { open, hash };
})();
