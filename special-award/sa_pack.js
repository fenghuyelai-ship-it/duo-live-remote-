// DUO Live!! 特殊賞（遠隔版）：絵と補正のまとめ（パック）
// ・絵は端末の中だけに持つ（リポジトリには置かない）。保存先はこの端末のブラウザ（IndexedDB）と、書き出したファイル。
// ・補正は2段：土台（その人の絵そのものの位置・大きさ・左右反転）＋ 演出ごと（その演出のときだけの位置・大きさ）。
// ・補正の数字は「枠の高さに対する割合」で持つ。枠の位置や大きさをあとで変えても、補正は残る。
(function () {
  const MAX_PX = 1000;           // 読み込むときに縮める大きさ（長い辺）
  const FILE_KIND = 'duo-sa-pack';
  const zero = () => ({ x: 0, y: 0, s: 1 });
  const num = (v, d, lo, hi) => { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };

  function emptyPack() { return { kind: FILE_KIND, v: 1, savedAt: '', people: {} }; }
  function sanitize(p) {
    const o = emptyPack(); if (!p || typeof p !== 'object' || p.kind !== FILE_KIND) return o;
    o.savedAt = String(p.savedAt || '');
    const C = window.SA_CONFIG;
    for (const pid of Object.keys(C.people)) {
      const a = p.people && p.people[pid]; if (!a || typeof a.img !== 'string' || !/^data:image\/(png|webp|jpeg);base64,/.test(a.img)) continue;
      const q = { img: a.img, w: num(a.w, 1, 1, 4000), h: num(a.h, 1, 1, 4000), hash: window.SaLink.hash(a.img), name: String(a.name || '').slice(0, 80),
        base: { x: num(a.base && a.base.x, 0, -3, 3), y: num(a.base && a.base.y, 0, -3, 3), s: num(a.base && a.base.s, 1, 0.1, 5), flip: !!(a.base && a.base.flip) },
        slots: {}, done: {} };
      for (const sl of C.slots) {
        const c = a.slots && a.slots[sl.id];
        if (c) q.slots[sl.id] = { x: num(c.x, 0, -3, 3), y: num(c.y, 0, -3, 3), s: num(c.s, 1, 0.1, 5) };
        if (a.done && a.done[sl.id]) q.done[sl.id] = true;
      }
      o.people[pid] = q;
    }
    return o;
  }
  // 表示ページへ送る分（絵そのものは入れない。絵は指紋で引く）
  function meta(pack) {
    const o = {};
    for (const pid in pack.people) { const a = pack.people[pid]; o[pid] = { hash: a.hash, w: a.w, h: a.h, base: a.base, slots: a.slots }; }
    return o;
  }

  /* ---- 絵を読み込む：まわりの透明な余白を切り落とし、縮めて PNG にする ---- */
  function loadImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => { try { res(trimAndShrink(im, file.name)); } catch (e) { rej(e); } finally { URL.revokeObjectURL(url); } };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('画像として読めませんでした')); };
      im.src = url;
    });
  }
  function trimAndShrink(im, name) {
    const W = im.naturalWidth, H = im.naturalHeight; if (!W || !H) throw new Error('画像の大きさが分かりません');
    // 余白さがしは小さくした絵で行う（大きい絵でも端末が重くならないように）
    const k = Math.min(1, 600 / Math.max(W, H)), sw = Math.max(1, Math.round(W * k)), sh = Math.max(1, Math.round(H * k));
    const c0 = document.createElement('canvas'); c0.width = sw; c0.height = sh;
    const x0 = c0.getContext('2d', { willReadFrequently: true }); x0.drawImage(im, 0, 0, sw, sh);
    const d = x0.getImageData(0, 0, sw, sh).data;
    let l = sw, r = -1, t = sh, b = -1;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (d[(y * sw + x) * 4 + 3] > 8) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    if (r < 0) throw new Error('絵がすべて透明です');
    const pad = 2;
    const sx = Math.max(0, Math.floor((l - pad) / k)), sy = Math.max(0, Math.floor((t - pad) / k));
    const ex = Math.min(W, Math.ceil((r + 1 + pad) / k)), ey = Math.min(H, Math.ceil((b + 1 + pad) / k));
    const cw = ex - sx, ch = ey - sy, z = Math.min(1, MAX_PX / Math.max(cw, ch));
    const ow = Math.max(1, Math.round(cw * z)), oh = Math.max(1, Math.round(ch * z));
    const c = document.createElement('canvas'); c.width = ow; c.height = oh;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, sx, sy, cw, ch, 0, 0, ow, oh);
    const img = c.toDataURL('image/png');
    return { img, w: ow, h: oh, hash: window.SaLink.hash(img), name: String(name || '').slice(0, 80),
      trimmed: { from: W + '×' + H, to: cw + '×' + ch, opaque: !hasAlpha(d) },
      base: { x: 0, y: 0, s: 1, flip: false }, slots: {}, done: {} };
  }
  function hasAlpha(d) { for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; }

  /* ---- 置き方：枠（画面での位置）と補正から、絵の位置と大きさを出す ----
     もと：絵の高さ＝枠の高さ、下そろえ、左右は枠の真ん中。そこから 土台 → 演出ごと の順に動かす。
     x・y は枠の高さに対する割合（右・下が＋）。mirror の枠では左右を逆にする。 */
  function place(frame, person, slotId) {
    const b = person.base || { x: 0, y: 0, s: 1 }, c = (person.slots && person.slots[slotId]) || zero();
    const s = b.s * c.s, h = frame.h * s, w = h * person.w / person.h;
    const dir = frame.mirror ? -1 : 1;
    const cx = frame.x + frame.w / 2 + dir * (b.x + c.x) * frame.h;
    const bottom = frame.y + frame.h + (b.y + c.y) * frame.h;
    return { left: cx - w / 2, top: bottom - h, width: w, height: h, flip: !!b.flip !== !!frame.mirror };
  }
  // 枠からどれだけはみ出しているか（切れる向きを返す）
  function overflow(frame, r) {
    const o = [];
    if (r.top < frame.y - 0.5) o.push('上'); if (r.top + r.height > frame.y + frame.h + 0.5) o.push('下');
    if (r.left < frame.x - 0.5) o.push('左'); if (r.left + r.width > frame.x + frame.w + 0.5) o.push('右');
    return o;
  }
  // 演出の枠に、だれを置くか（side＝そのカットインのDUOの側、atk＝ターニングの攻撃側）
  function cast(slot, sides, side, atk) {
    const C = window.SA_CONFIG, duo = id => C.duos.find(d => d.id === id) || { members: [] };
    const other = s => s === 'home' ? 'visitor' : 'home';
    const a = atk || side, out = [];
    for (const f of slot.frames) {
      const m = /^(self|atk|def)([12])$/.exec(f.who); if (!m) continue;
      const sd = m[1] === 'self' ? side : m[1] === 'atk' ? a : other(a);
      out.push({ frame: f, pid: duo(sides[sd]).members[Number(m[2]) - 1], side: sd });
    }
    return out;
  }

  /* ---- この端末に覚える（IndexedDB）。採点ページと補正ページで同じ保存先を使う ---- */
  function idb(name) {
    return new Promise((res, rej) => {
      const q = indexedDB.open(name, 1);
      q.onupgradeneeded = () => q.result.createObjectStore('kv');
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  }
  function store(name) {
    const tx = async (mode, fn) => { const db = await idb(name); return new Promise((res, rej) => { const t = db.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { db.close(); res(r && r.result); }; t.onerror = () => { db.close(); rej(t.error); }; }); };
    return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)), keys: () => tx('readonly', s => s.getAllKeys()) };
  }
  const local = store('duoSA_pack_v1');
  async function loadLocal() { try { return sanitize(await local.get('pack')); } catch (e) { return emptyPack(); } }
  async function saveLocal(pack) { try { await local.set('pack', pack); return true; } catch (e) { return false; } }

  /* ---- ファイルに書き出す・読み込む ---- */
  function exportFile(pack) {
    const p = Object.assign({}, pack, { savedAt: new Date().toISOString() });
    const d = new Date(), z = n => String(n).padStart(2, '0');
    const name = 'duo_tokushusho_e_' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '_' + z(d.getHours()) + z(d.getMinutes()) + '.duosa.json';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return { name, savedAt: p.savedAt };
  }
  async function importFile(file) {
    let o; try { o = JSON.parse(await file.text()); } catch (e) { throw new Error('ファイルを読めませんでした（書き出したファイルを選んでください）'); }
    if (!o || o.kind !== FILE_KIND) throw new Error('特殊賞の絵のファイルではありません');
    return sanitize(o);
  }

  window.SaPack = { emptyPack, sanitize, meta, loadImage, place, overflow, cast, store, loadLocal, saveLocal, exportFile, importFile, zero };
})();
