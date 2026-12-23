/* 佛陀一生・八處行履　主程式
   資料都在 data/ 資料夾：
   - data/stations.json   站表：8 站，一站一筆
   - data/points/站代號.json  點表：每站的點，每點分 佛／法／僧／現場／出處
   - data/photos.json     照片表：每站的照片檔名、作者、授權
   這個檔只負責「把資料畫出來」，改內容不用動這個檔。 */

const GROUPS = [
  ['佛', '這裡發生了什麼', 'g1'],
  ['法', '這裡說了什麼', 'g2'],
  ['僧', '後人如何認定與傳承', 'g3'],
  ['現場', '站在這裡看什麼', 'g4'],
];
const SECK = ['story', 'scripture', 'here', 'look', 'deep', 'ask', 'src'];
const DEFAULT_SEC = k => (k === 'deep' ? 1 : 2); // 2 顯示、1 收合、0 隱藏
const KEY = 'buddha_plan_v1', NK = 'buddha_notes_v1', RK = 'buddha_read_v1';
const NUM = '一二三四五六七八九十';

let ST = [], PT = {}, PH = {}, plan, notes = {}, readMark = {};

/* ---------- 讀資料庫 ----------
   資料庫檔：data/pilgrim.db（SQLite）。
   如果你在「改」頁改過，改過的版本存在這支手機（IndexedDB），會優先使用。 */
let SQL, db, PS = {}, PSRC = {}, usingLocal = false;
const IDB = {
  open() { return new Promise((ok, no) => { const r = indexedDB.open('buddha_pilgrim', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async get(k) { const d = await this.open(); return new Promise(ok => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); },
  async set(k, v) { const d = await this.open(); return new Promise((ok, no) => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = ok; tx.onerror = () => no(tx.error); }); },
  async del(k) { const d = await this.open(); return new Promise(ok => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = ok; tx.onerror = ok; }); },
};
const rows = (sql, p) => { const st = db.prepare(sql); if (p) st.bind(p); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; };
async function openDb() {
  if (!SQL) {
    try { SQL = await initSqlJs({ locateFile: f => 'lib/' + f }); }
    catch (e) { // 少數環境不允許 WebAssembly，改用純 JavaScript 版（較慢但一樣能用）
      await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'lib/sql-asm.js'; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
      SQL = await initSqlJs();
    }
  }
  let bytes = null;
  try { bytes = await IDB.get('db'); } catch (e) {}
  usingLocal = !!bytes;
  if (!bytes) { const r = await fetch('data/pilgrim.db', { cache: 'no-cache' }); if (!r.ok) throw new Error('data/pilgrim.db'); bytes = new Uint8Array(await r.arrayBuffer()); }
  db = new SQL.Database(bytes);
  db.run('PRAGMA foreign_keys=ON');
}
function readTables() {
  ST = rows('select * from stations order by life_order').map(s => ({ key: s.key, name: s.name, en: s.en, event: s.event, lifeOrder: s.life_order, plan: s.plan_file, planW: s.plan_w, planH: s.plan_h, intro: s.intro || '', mapNote: s.map_note || '' }));
  PH = {}; rows('select * from photos').forEach(m => { (PH[m.station] = PH[m.station] || {})[m.name] = { file: m.file, by: m.by || '', license: m.license || '', source: m.source || '#', licenseUrl: m.license_url }; });
  PT = {};
  ST.forEach(s => {
    PT[s.key] = rows('select * from points where station=? order by id', [s.key]).map(p => {
      const q = { id: p.id, name: p.name, kick: p.kick || '', summary: p.summary || '', photo: p.photo, offMap: !!p.off_map, x: p.x, y: p.y };
      ['佛', '法', '僧', '現場', '出處'].forEach(g => (q[g] = []));
      rows('select * from sections where station=? and point=? order by sort', [s.key, p.id]).forEach(x => q[x.grp] && q[x.grp].push({ key: x.key, title: x.title, html: x.html || '' }));
      q.links = rows('select passage from passage_links where station=? and point=?', [s.key, p.id]).map(r => r.passage);
      return q;
    });
  });
  PSRC = {}; rows('select * from sources').forEach(s => (PSRC[s.id] = s));
  PS = {}; rows('select * from passages').forEach(p => (PS[p.id] = { ...p, lines: [] }));
  rows('select * from passage_lines order by passage, sort').forEach(l => PS[l.passage] && PS[l.passage].lines.push(l));
}
/* 把一段（段落表）畫成經文框 */
function psgHTML(id) {
  const p = PS[id]; if (!p) return '<p class="hid">找不到段落 ' + esc(id) + '</p>';
  const s = PSRC[p.source];
  if (p.kind === '摘要') return '<div class="scr full"><p>' + esc(p.summary || '') + '</p><cite>' + (s ? esc(s.title) + (s.author ? '，' + esc(s.author) : '') : '') + (p.where_text ? '，' + esc(p.where_text) : '') + '（我的摘要）</cite></div>';
  const body = p.lines.map(l => '<div class="vs">' + (l.head ? '<span class="vt">' + esc(l.head) + '</span>' : '') + '<p>' + esc(l.text) + '</p></div>').join('');
  const cite = p.cite_html || ((s ? esc(s.title) : '') + (p.where_text ? '，' + esc(p.where_text) : '') + (s && s.license ? '。授權：' + esc(s.license) : ''));
  return '<div class="scr full">' + body + '<cite>' + cite + '</cite></div>';
}
const fillPsg = html => html.replace(/<div class="psg" data-id="([^"]+)"><\/div>/g, (_, id) => psgHTML(id));
// 注意：sql.js 匯出時會重開資料庫，外鍵檢查要重新打開
function exportDb() { const b = db.export(); db.run('PRAGMA foreign_keys=ON'); return b; }
async function saveLocal() { try { await IDB.set('db', exportDb()); usingLocal = true; return true; } catch (e) { return false; } }
async function loadAll() { await openDb(); readTables(); }

/* ---------- 個人設定（存在這支手機） ---------- */
const stOf = k => ST.find(s => s.key === k);
const ptOf = (k, id) => (PT[k] || []).find(p => p.id === id);
const perm = (a, ids) => Array.isArray(a) && a.length === ids.length && ids.every(i => a.includes(i));
function sanitize(o) {
  const STK = ST.map(s => s.key);
  const r = { mode: o && o.mode === 'field' ? 'field' : 'prep', fs: o && o.fs >= 0.9 && o.fs <= 1.7 ? +o.fs : 1, lh: o && o.lh >= 0.85 && o.lh <= 1.4 ? +o.lh : 1, pg: o && o.pg >= 0.5 && o.pg <= 2.5 ? +o.pg : 1,
    last: o && o.last && typeof o.last.k === 'string' ? { k: o.last.k, id: +o.last.id || 1 } : null,
    axis: o && o.axis === 'mine' ? 'mine' : 'life', route: STK.slice(), st: {} };
  if (o && perm(o.route, STK)) r.route = o.route.slice();
  for (const s of ST) {
    const ids = PT[s.key].map(p => p.id), x = o && o.st && o.st[s.key], e = { order: ids.slice(), sec: {} };
    if (x && perm(x.order, ids)) e.order = x.order.slice();
    if (x && x.sec && typeof x.sec === 'object')
      for (const p of Object.keys(x.sec)) { const q = x.sec[p]; if (q && typeof q === 'object') { e.sec[p] = {}; for (const k of SECK) if ([0, 1, 2].includes(q[k])) e.sec[p][k] = q[k]; } }
    r.st[s.key] = e;
  }
  return r;
}
const getJ = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { const t = document.getElementById('warn'); if (t) t.style.display = 'block'; } }
const savePlan = () => put(KEY, plan);
const secState = (sk, pid, k) => { const s = plan.st[sk].sec[pid]; return s && s[k] !== undefined ? s[k] : DEFAULT_SEC(k); };

/* ---------- 小工具 ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function photo(k, name) { return name && PH[k] && PH[k][name]; }
function creditHTML(m) {
  if (!m) return '';
  const lic = m.license.match(/CC (BY(?:-SA)?) ([\d.]+)/);
  const lu = lic ? 'https://creativecommons.org/licenses/' + lic[1].toLowerCase() + '/' + lic[2] + '/' : m.licenseUrl || '#';
  return '照片：' + m.by + '，<a href="' + lu + '" target="_blank" rel="noopener">' + m.license + '</a>，<a href="' + m.source + '" target="_blank" rel="noopener">Wikimedia Commons</a>。已裁切、縮小。';
}
function hashParts() { return (location.hash || '#').slice(1).split('/').map(decodeURIComponent); }
function firstStation() { return ST[0].key; }
function nav(active, k) {
  const L = plan.last && stOf(plan.last.k) && ptOf(plan.last.k, plan.last.id) ? plan.last : null;
  k = k || (L ? L.k : firstStation());
  const first = L && L.k === k ? L.id : plan.st[k].order[0];
  const a = (n, href, b, t) => '<a' + (active === n ? ' class="on"' : '') + ' href="' + href + '"><b>' + b + '</b>' + t + '</a>';
  document.getElementById('nav').innerHTML = a('home', '#', '入', '總覽') + a('map', '#map/' + k, '行', '平面圖') + a('pt', '#pt/' + k + '/' + first, '觀', '細看') + a('prep', '#prep', '備', '備課') + a('edit', '#edit', '改', '資料');
}
/* 閱讀設定：字級、行距、段落間距三條滑桿，存在這支手機，每頁都套用 */
const RS = [['fs', '字級', 0.9, 1.7, 0.05], ['lh', '行距', 0.85, 1.4, 0.05], ['pg', '段距', 0.5, 2.5, 0.1]];
function applyRS() { const s = document.documentElement.style; s.setProperty('--fs', plan.fs); s.setProperty('--lh', plan.lh); s.setProperty('--pg', plan.pg); }
function fontSeg() {
  return '<details class="rs"' + (fontSeg.open ? ' open' : '') + ' ontoggle="fontSeg.open=this.open"><summary>閱讀設定：字級、行距、段距</summary>' + RS.map(([k, l, mn, mx, st]) =>
    '<div class="rsl"><span>' + l + '</span><button data-rs="' + k + '" data-d="-1" aria-label="' + l + '小一點">－</button><input type="range" data-rs="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + plan[k] + '" aria-label="' + l + '"><button data-rs="' + k + '" data-d="1" aria-label="' + l + '大一點">＋</button></div>').join('') +
    '<button class="btn" data-rs0="1">回到預設</button></details>';
}

/* ---------- 入：總覽 ---------- */
function viewHome() {
  const mine = plan.axis === 'mine';
  const keys = mine ? plan.route : ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).map(s => s.key);
  let h = '<div class="hd"><span>菩提邦印度朝聖</span><small>入・總覽</small></div><h1>佛陀一生，八處行履</h1><p class="sub">每一處聖地，都分佛、法、僧三面來讀，再走進遺址。</p>';
  h += '<div class="mode"><span>' + (mine ? '依照實際行程排列，可以調整' : '依照佛陀一生的順序') + '</span><div class="seg"><button data-a="life" class="' + (mine ? '' : 'on') + '">佛陀一生</button><button data-a="mine" class="' + (mine ? 'on' : '') + '">我的行程</button></div></div>';
  h += '<div class="ord" style="margin-top:14px">' + keys.map((k, i) => {
    const s = stOf(k), n = PT[k].length;
    const mv = mine ? '<button data-u="' + i + '" ' + (i === 0 ? 'disabled' : '') + ' aria-label="上移">↑</button><button data-d="' + i + '" ' + (i === keys.length - 1 ? 'disabled' : '') + ' aria-label="下移">↓</button>' : '';
    return '<div class="row st"><a class="stl" href="#map/' + k + '"><span class="no">' + (i + 1) + '</span><span class="nm">' + s.name + '<small>' + s.event + '・' + n + ' 點</small></span></a>' + mv + '</div>';
  }).join('') + '</div>';
  h += '<p class="foot" id="warn" style="display:none;color:#a2331f">手機的儲存空間不夠，剛才的設定可能沒存下。</p>';
  h += '<p class="foot">「我的行程」可以用 ↑↓ 排成實際走的順序，只有排列，內容不變。選擇存在這支手機上。</p>';
  if (usingLocal) h += '<div class="bk"><b>你正在看手機上改過的資料</b><br>還沒傳上 GitHub 之前，只有這支手機看得到。到「改」頁可以下載資料庫檔。</div>';
  h += '<div class="bk"><b>先加到主畫面，再開始寫筆記</b><br>從主畫面打開才是離線版，筆記也存在那一份裡；在瀏覽器分頁寫的筆記不會帶過去。<br>iPhone：用 Safari 打開，按「分享」→「加入主畫面」。<br>Android：用 Chrome 打開，按右上「⋮」→「加到主畫面」或「安裝應用程式」。</div>';
  h += '<p class="offline" id="offline"></p>';
  document.getElementById('root').innerHTML = h;
  nav('home');
  showOffline();
}

/* ---------- 行：平面圖 ---------- */
let sel = {};
function viewMap(k) {
  const S = stOf(k) || ST[0]; k = S.key; const SP = plan.st[k];
  if (!sel[k]) sel[k] = SP.order[0];
  let h = '<div class="hd"><span>' + S.name + '</span><small>行・平面圖</small></div><h1>在這裡走一圈</h1><p class="sub">' + S.intro + '點圖上數字看那一點，下面可以自己排順序。</p>';
  h += '<div class="mapbox" id="mapbox"><div class="map" id="map"><img alt="' + S.name + '遺址平面圖" src="' + S.plan + '"><svg id="route" viewBox="0 0 ' + S.planW + ' ' + S.planH + '" preserveAspectRatio="none"></svg></div></div>';
  h += '<div class="tools"><span>圖的上方是北</span><button class="btn" id="zoom">放大看</button></div><div class="card" id="card"></div><div class="crd" id="crd"></div>';
  h += '<div class="sec">我的走法<small>點一列看那一點</small></div><div class="ord" id="ord"></div><div style="margin:10px 12px 0"><button class="btn" id="rst" style="width:100%">還原預設順序</button></div>';
  h += '<p class="foot" id="warn" style="display:none;color:#a2331f">手機的儲存空間不夠，剛才的設定可能沒存下。</p><p class="foot">' + S.mapNote + '</p>';
  document.getElementById('root').innerHTML = h;
  nav('map', k);
  const draw = () => {
    const map = document.getElementById('map'); map.querySelectorAll('.pin').forEach(n => n.remove());
    const pts = [], O = SP.order;
    O.forEach((id, i) => {
      const p = ptOf(k, id); if (p.offMap) return;
      pts.push([p.x * S.planW / 100, p.y * S.planH / 100]);
      const b = document.createElement('button');
      b.className = 'pin' + (id === sel[k] ? ' on' : ''); b.style.left = p.x + '%'; b.style.top = p.y + '%'; b.textContent = i + 1;
      b.setAttribute('aria-label', '第' + (i + 1) + '點 ' + p.name); b.onclick = () => { sel[k] = id; draw(); center(p); };
      map.appendChild(b);
    });
    document.getElementById('route').innerHTML = pts.length > 1 ? '<polyline points="' + pts.map(q => q.join(',')).join(' ') + '" fill="none" stroke="#8a3b24" stroke-width="2.5" stroke-dasharray="7 6" opacity=".85"/>' : '';
    const p = ptOf(k, sel[k]), i = O.indexOf(sel[k]) + 1, m = photo(k, p.photo);
    document.getElementById('card').innerHTML = '<div class="im">' + (m ? '<img alt="" src="' + m.file + '">' : '<div class="ph0">照片待補</div>') + '</div><div><h3>第 ' + i + ' 點　' + p.name + '</h3><p>' + p.summary + '</p><a class="go" href="#pt/' + k + '/' + p.id + '">讀這一點 →</a></div>';
    document.getElementById('crd').innerHTML = creditHTML(m);
    document.getElementById('ord').innerHTML = O.map((id, n) => {
      const q = ptOf(k, id);
      return '<div class="row' + (id === sel[k] ? ' on' : '') + '" data-s="' + id + '"><span class="no">' + (n + 1) + '</span><span class="nm">' + q.name + '<small>' + (q.offMap ? '圖外' : '圖上') + '</small></span><button data-u="' + n + '" ' + (n === 0 ? 'disabled' : '') + ' aria-label="上移">↑</button><button data-d="' + n + '" ' + (n === O.length - 1 ? 'disabled' : '') + ' aria-label="下移">↓</button></div>';
    }).join('');
  };
  const center = p => {
    if (p.offMap) return; const b = document.getElementById('mapbox'), m = document.getElementById('map');
    b.scrollTo({ left: Math.max(0, m.offsetWidth * p.x / 100 - b.clientWidth / 2), top: Math.max(0, m.offsetHeight * p.y / 100 - b.clientHeight / 2), behavior: 'smooth' });
  };
  document.getElementById('ord').onclick = e => {
    const u = e.target.dataset.u, d = e.target.dataset.d, o = SP.order;
    if (u !== undefined) { const n = +u; [o[n - 1], o[n]] = [o[n], o[n - 1]]; savePlan(); draw(); }
    else if (d !== undefined) { const n = +d; [o[n + 1], o[n]] = [o[n], o[n + 1]]; savePlan(); draw(); }
    else { const r = e.target.closest('.row'); if (r) { sel[k] = +r.dataset.s; draw(); center(ptOf(k, sel[k])); } }
  };
  document.getElementById('rst').onclick = () => { SP.order = PT[k].map(p => p.id); savePlan(); draw(); };
  document.getElementById('zoom').onclick = e => {
    const m = document.getElementById('map'); m.classList.toggle('big'); document.getElementById('mapbox').classList.toggle('big');
    e.target.textContent = m.classList.contains('big') ? '縮小' : '放大看';
  };
  draw();
}

/* ---------- 觀：細看一點 ---------- */
function viewPoint(k, idStr) {
  const S = stOf(k) || ST[0]; k = S.key; const SP = plan.st[k];
  const id = ptOf(k, +idStr) ? +idStr : SP.order[0];
  const p = ptOf(k, id), n0 = SP.order.indexOf(id), m = photo(k, p.photo);
  const prev = SP.order[n0 - 1], next = SP.order[n0 + 1];
  const field = plan.mode === 'field';
  let h = '';
  if (m) h += '<div class="hero"><img alt="' + esc(p.name) + '" src="' + m.file + '">';
  else {
    h += '<div class="hero noph">';
    if (!p.offMap && S.plan) {
      const W = Math.min(document.documentElement.clientWidth, 520), H = 210, Z = 2.6, iw = W * Z, ih = iw * S.planH / S.planW;
      let ox = W / 2 - iw * p.x / 100, oy = H / 2 - ih * p.y / 100;
      ox = Math.min(0, Math.max(W - iw, ox)); oy = Math.min(0, Math.max(H - ih, oy));
      h += '<div class="pcrop" style="height:' + H + 'px;background-image:url(' + S.plan + ');background-size:' + iw + 'px ' + ih + 'px;background-position:' + ox + 'px ' + oy + 'px"><i style="left:' + (ox + iw * p.x / 100) + 'px;top:' + (oy + ih * p.y / 100) + 'px"></i></div>';
    }
  }
  h += '<div class="top"><span>' + S.name + '</span><small>第 ' + (n0 + 1) + ' 點 ／ 共 ' + SP.order.length + ' 點</small></div><div class="t"><div class="kick">' + p.kick + '</div><h1>' + p.name + '</h1><div class="one">' + p.summary + '</div></div></div>';
  if (m) h += '<div class="cr2">' + creditHTML(m) + '</div>';
  h += fontSeg();
  h += '<div class="mode"><span>' + (field ? '現場模式：照你備課時的選擇顯示' : '備課模式：每一段都能選現場要不要看') + '</span><div class="seg"><button data-m="prep" class="' + (field ? '' : 'on') + '">備課</button><button data-m="field" class="' + (field ? 'on' : '') + '">現場</button></div></div>';

  let n = 0;
  const block = sec => {
    const st = secState(k, id, sec.key);
    if (field && st === 0) return '';
    n++;
    const title = '<i>' + (NUM[n - 1] || n) + '</i>' + sec.title;
    const ctl = field ? '' : '<div class="sc"><span>現場</span><div class="seg" data-k="' + sec.key + '">' + [[2, '顯示'], [1, '收合'], [0, '隱藏']].map(([v, l]) => '<button data-v="' + v + '" class="' + (st === v ? 'on' : '') + '">' + l + '</button>').join('') + '</div></div>';
    let body; const b = fillPsg(sec.html);
    if (st === 0) body = '<p class="hid">現場不顯示這一段。想看，把「現場」改成顯示或收合。</p>';
    else if (sec.key === 'src') body = '<details class="c"><summary>展開出處與等級（要查證才需要）</summary><div class="in">' + b + '</div></details>';
    else if (sec.key === 'scripture' && field) { const mm = b.match(/<p class="field">[\s\S]*?<\/p>/); body = (mm ? mm[0] : '') + '<details class="c"><summary>讀全文</summary><div class="in">' + (mm ? b.replace(mm[0], '') : b) + '</div></details>'; }
    else if (st === 2) body = b;
    else body = '<details class="c"><summary>展開這一段</summary><div class="in">' + b + '</div></details>';
    return '<section class="blk' + (st === 0 ? ' off' : '') + '"><h2>' + title + '</h2>' + ctl + body + '</section>';
  };
  GROUPS.forEach(([g, sub, cls]) => {
    const secs = p[g] || [];
    const inner = secs.map(block).join('');
    if (!secs.length) {
      if (field) return;
      h += '<div class="grp ' + cls + '"><b>' + g[0] + '</b><span>' + g + '<small>' + sub + '</small></span></div><div class="todo">這一點的「' + g + '」還沒寫，待補。</div>';
      return;
    }
    if (!inner) return;
    h += '<div class="grp ' + cls + '"><b>' + g[0] + '</b><span>' + g + '<small>' + sub + '</small></span></div>' + inner;
  });
  if (p['出處'] && p['出處'].length) h += p['出處'].map(block).join('');

  // 對應表裡有、但段落內容沒放進來的段落：多半是你後來加的遊記或導覽書
  const used = new Set(); GROUPS.concat([['出處']]).forEach(([g]) => (p[g] || []).forEach(s => (s.html.match(/data-id="([^"]+)"/g) || []).forEach(x => used.add(x.slice(9, -1)))));
  const extra = (p.links || []).filter(x => !used.has(x));
  if (extra.length) h += '<div class="grp g2"><b>書</b><span>遊記與導覽書<small>資料庫裡對到這一點的其他段落</small></span></div>' + extra.map(x => { const ps = PS[x], s = ps && PSRC[ps.source]; return '<section class="blk"><h2>' + esc(s ? s.title : x) + (s && s.kind ? '<small style="font:400 13px var(--sans);color:var(--stone);margin-left:8px">' + esc(s.kind) + '</small>' : '') + '</h2>' + psgHTML(x) + '</section>'; }).join('');

  const nk = k + '_' + id;
  h += '<div class="note-box"><h3>我的筆記</h3><textarea id="note" placeholder="備課心得、想在現場念的句子、要問導覽老師的問題……">' + esc(notes[nk] || '') + '</textarea><small>自動存在這支手機上。到「備」頁可以備份。</small></div>';
  h += '<div class="pager">' + (prev ? '<a class="btn" href="#pt/' + k + '/' + prev + '">← ' + ptOf(k, prev).name + '</a>' : '<a class="btn" href="#map/' + k + '">← 回平面圖</a>') + (next ? '<a class="btn fill" href="#pt/' + k + '/' + next + '">' + ptOf(k, next).name + ' →</a>' : '<a class="btn" href="#map/' + k + '">回平面圖</a>') + '</div>';
  h += '<p class="foot" id="warn" style="display:none;color:#a2331f">手機的儲存空間不夠，剛才的設定可能沒存下。</p>';
  document.getElementById('root').innerHTML = h;
  plan.last = { k, id }; savePlan(); nav('pt', k);
  const ta = document.getElementById('note');
  ta.oninput = () => { const v = ta.value; if (v.trim()) notes[nk] = v; else delete notes[nk]; put(NK, notes); };
  viewPoint.cur = { k, id };
}

/* ---------- 備：行前讀經文 ---------- */
function viewPrep(a) {
  if (a === 'book') return prepByBook();
  let tot = 0, done = 0, body = '', jump = '';
  ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).forEach(s => {
    const ps = PT[s.key].filter(p => (p['法'] || []).some(x => x.key === 'scripture'));
    if (!ps.length) return;
    jump += '<a href="#prep" data-jump="st_' + s.key + '">' + s.name + '</a>';
    body += '<h2 class="stn" id="st_' + s.key + '">' + s.name + '</h2><div class="ev">' + s.en + '・' + s.event + '</div>';
    ps.forEach(p => {
      const rk = s.key + '_' + p.id, sc = p['法'].find(x => x.key === 'scripture'); tot++; if (readMark[rk]) done++;
      body += '<div class="pn"><h3>第 ' + p.id + ' 點　' + p.name + '</h3><p style="margin:0 0 6px">' + p.summary + '</p>' + fillPsg(sc.html) + '<label class="rd"><input type="checkbox" data-r="' + rk + '"' + (readMark[rk] ? ' checked' : '') + '>這一段我讀過了</label><a href="#pt/' + s.key + '/' + p.id + '">→ 到這一點的完整頁面</a></div>';
    });
  });
  let h = '<div class="hd"><span>菩提邦印度朝聖</span><small>備・行前讀</small></div><h1>行前讀經文</h1><p class="sub">把每一點的原典集中在這裡，依佛陀一生排列。讀過的打勾。</p>';
  h += '<div class="mode"><span>依佛陀一生排列</span><div class="seg"><a class="btn fill" href="#prep">依站</a><a class="btn" href="#prep/book">依書</a></div></div>' + fontSeg() + '<div class="bar">已讀 ' + done + ' ／ ' + tot + ' 段</div><div class="jump">' + jump + '</div>' + body;
  h += '<div class="bk"><b>備份我的筆記與設定</b><br>筆記、順序、勾選都存在這支手機的瀏覽器裡。清除瀏覽器資料（iPhone 的 Safari、Android 的 Chrome）會不見，出發前建議備份一次。<br><button class="btn" id="bkout">下載備份檔</button><label class="btn" style="display:inline-flex;align-items:center">從備份檔還原<input type="file" id="bkin" accept=".json,application/json" style="display:none"></label></div>';
  h += '<p class="foot" id="warn" style="display:none;color:#a2331f">手機的儲存空間不夠，剛才的設定可能沒存下。</p>';
  document.getElementById('root').innerHTML = h;
  nav('prep');
  document.getElementById('bkout').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'buddha-pilgrim', saved: new Date().toISOString(), plan, notes, read: readMark }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '朝聖筆記備份.json'; a.click();
  };
  document.getElementById('bkin').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => {
      const o = JSON.parse(t); if (o.app !== 'buddha-pilgrim') throw 0;
      plan = sanitize(o.plan); notes = o.notes && typeof o.notes === 'object' ? o.notes : {}; readMark = o.read && typeof o.read === 'object' ? o.read : {};
      savePlan(); put(NK, notes); put(RK, readMark); alert('已還原。'); route();
    }).catch(() => alert('這個檔不是朝聖工具的備份檔。'));
  };
}


/* 備：依書看（從資料庫查：每本書寫到哪些站、哪些點） */
function prepByBook() {
  const books = rows("select s.id, s.title, s.author, s.era, s.kind, count(distinct ps.passage) n from sources s join passage_sources ps on ps.source=s.id group by s.id order by s.kind desc, n desc");
  let h = '<div class="hd"><span>菩提邦印度朝聖</span><small>備・依書看</small></div><h1>依書看</h1><p class="sub">同一本書寫到的段落放在一起。這一頁是用資料庫查出來的。</p>';
  h += '<div class="mode"><span>依書目排列</span><div class="seg"><a class="btn" href="#prep">依站</a><a class="btn fill" href="#prep/book">依書</a></div></div>' + fontSeg();
  h += '<div class="jump">' + books.map(b => '<a href="#prep/book" data-jump="bk_' + b.id + '">' + esc(b.title) + '（' + b.n + '）</a>').join('') + '</div>';
  books.forEach(b => {
    h += '<h2 class="stn" id="bk_' + b.id + '">' + esc(b.title) + '</h2><div class="ev">' + esc([b.era, b.author, b.kind].filter(Boolean).join('・')) + '・' + b.n + ' 段</div>';
    rows("select distinct p.id, p.where_text from passages p join passage_sources ps on ps.passage=p.id where ps.source=? order by p.where_text", [b.id]).forEach(ps => {
      const at = rows("select l.station, l.point, st.name sn, pt.name pn from passage_links l join stations st on st.key=l.station join points pt on pt.station=l.station and pt.id=l.point where l.passage=? order by st.life_order, l.point", [ps.id]);
      h += '<div class="pn"><h3>' + at.map(x => '<a href="#pt/' + x.station + '/' + x.point + '">' + esc(x.sn) + '・' + esc(x.pn) + '</a>').join('　') + '</h3>' + psgHTML(ps.id) + '</div>';
    });
  });
  document.getElementById('root').innerHTML = h;
  nav('prep');
}


/* ---------- 改：在手機上直接改資料庫 ---------- */
const TBL = [
  ['sources', '書目表', '一本書一列'],
  ['passages', '段落表', '一段一列：出自哪本書、卷頁'],
  ['passage_lines', '段落文字表', '段落的原文，一小節一列'],
  ['passage_links', '對應表', '哪一段對到哪一點'],
  ['passage_sources', '段落與書', '一段同時引兩本書時用'],
  ['points', '點表', '53 個點'],
  ['sections', '段落內容表', '每點的佛、法、僧、現場、出處'],
  ['stations', '站表', '8 站'],
  ['photos', '照片表', '照片檔名與授權'],
  ['help', '欄位說明', '每個欄位是什麼意思'],
];
const tblName = t => (TBL.find(x => x[0] === t) || [t, t])[1];
const LONG = new Set(['html', 'text', 'summary', 'intro', 'map_note', 'cite_html', 'note', 'meaning']);
function editMsg(s, bad) { const e = document.getElementById('emsg'); if (e) { e.textContent = s; e.style.color = bad ? '#a2331f' : '#2f5b4a'; } }
async function afterChange(msg) { const ok = await saveLocal(); readTables(); editMsg(ok ? msg : '改好了，但這支手機存不下來（可能是無痕模式）。請現在就到「改」頁下載資料庫檔，不然關掉就不見了。', !ok); }

function viewEdit(t, rid) {
  if (t === 'sql') return viewSql();
  if (t && TBL.some(x => x[0] === t)) return rid ? editRow(t, rid) : editList(t);
  let h = '<div class="hd"><span>菩提邦印度朝聖</span><small>改・資料庫</small></div><h1>改資料</h1><p class="sub">這個工具的內容都在一個資料庫檔裡。點一張表就能看、改、新增。改的東西先存在這支手機。</p>';
  h += '<div class="ord">' + TBL.map(([k, n, d]) => '<div class="row st"><a class="stl" href="#edit/' + k + '"><span class="nm">' + n + '<small>' + k + '・' + d + '・' + rows('select count(*) c from ' + k)[0].c + ' 列</small></span></a></div>').join('') + '</div>';
  h += '<div class="bk"><b>改完之後</b><br>' + (usingLocal ? '這支手機上有你改過的版本。' : '目前用的是網路上的版本，還沒改過。') + '<br><button class="btn fill" id="dl">下載資料庫檔</button><a class="btn" href="#edit/sql" style="display:inline-flex;align-items:center;text-decoration:none">練習查詢</a><a class="btn" href="#help" style="display:inline-flex;align-items:center;text-decoration:none">怎麼改、怎麼上傳</a>' + (usingLocal ? '<br><button class="btn" id="reset">丟掉手機上的修改，用回網路版</button>' : '') + '<p class="vers">工具版本 ' + APPV + (localStorage.getItem(DBDATE) ? '・資料庫 ' + fmtDate(localStorage.getItem(DBDATE)) + ' 版' : '') + '</p></div><p class="foot" id="emsg"></p>';
  document.getElementById('root').innerHTML = h; nav('edit');
  document.getElementById('dl').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportDb()], { type: 'application/x-sqlite3' })); a.download = 'pilgrim.db'; a.click();
  };
  const r = document.getElementById('reset');
  if (r) r.onclick = async () => { if (!confirm('手機上的修改會全部丟掉，確定嗎？')) return; await IDB.del('db'); await openDb(); readTables(); route(); };
}
function cols(t) { return rows('PRAGMA table_info(' + t + ')'); }
function editList(t) {
  const cs = cols(t), show = cs.slice(0, 4).map(c => c.name);
  let h = '<div class="hd"><span>' + tblName(t) + '</span><small>改・' + t + '</small></div><h1>' + tblName(t) + '</h1>';
  h += '<div style="margin:0 20px"><input id="q" placeholder="搜尋這張表" style="width:100%;min-height:44px;padding:0 12px;border:1px solid var(--wood);background:#fbf7ee;font-size:16px"></div>';
  h += '<div style="margin:10px 20px"><a class="btn fill" href="#edit/' + t + '/new" style="display:inline-flex;align-items:center;text-decoration:none">新增一列</a>　<a href="#edit">← 回所有的表</a></div><div class="ord" id="lst"></div>';
  document.getElementById('root').innerHTML = h; nav('edit');
  const draw = q => {
    const all = rows('select rowid _r, * from ' + t + ' order by rowid');
    const f = q ? all.filter(r => Object.values(r).some(v => String(v == null ? '' : v).includes(q))) : all;
    document.getElementById('lst').innerHTML = f.slice(0, 200).map(r => '<div class="row st"><a class="stl" href="#edit/' + t + '/' + r._r + '"><span class="nm" style="font-size:15px">' + esc(show.map(c => r[c]).filter(v => v != null && v !== '').join('・').slice(0, 60)) + '</span></a></div>').join('') + (f.length > 200 ? '<p class="foot">只列前 200 列，用搜尋縮小範圍。</p>' : '');
  };
  document.getElementById('q').oninput = e => draw(e.target.value.trim());
  draw('');
}
function editRow(t, rid) {
  const cs = cols(t), isNew = rid === 'new';
  const r = isNew ? {} : (rows('select * from ' + t + ' where rowid=?', [+rid])[0] || {});
  const hp = {}; rows('select col, meaning from help where tbl=?', [t]).forEach(x => (hp[x.col] = x.meaning));
  let h = '<div class="hd"><span>' + tblName(t) + '</span><small>' + (isNew ? '新增' : '修改') + '</small></div><h1>' + (isNew ? '新增一列' : '修改這一列') + '</h1>';
  h += '<div style="margin:0 20px">' + cs.map(c => {
    const v = r[c.name] == null ? '' : r[c.name];
    const lab = '<label style="display:block;margin-top:14px;font:700 15px var(--serif);color:var(--wood)">' + c.name + (c.pk ? '（代號）' : '') + (c.notnull ? '　必填' : '') + '</label>' + (hp[c.name] ? '<small style="display:block;color:var(--stone)">' + esc(hp[c.name]) + '</small>' : '');
    const inp = LONG.has(c.name) || String(v).length > 60
      ? '<textarea data-c="' + c.name + '" style="width:100%;min-height:' + (c.name === 'html' ? 220 : 110) + 'px;padding:10px;border:1px solid var(--rule);background:#fbf7ee;font:400 16px/1.7 var(--sans)">' + esc(v) + '</textarea>'
      : '<input data-c="' + c.name + '" value="' + esc(v) + '" style="width:100%;min-height:44px;padding:0 10px;border:1px solid var(--rule);background:#fbf7ee;font-size:16px">';
    return lab + inp;
  }).join('') + '</div>';
  h += '<div style="margin:20px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn fill" id="sv">存起來</button>' + (isNew ? '' : '<button class="btn" id="dlr" style="color:#a2331f;border-color:#a2331f">刪除這一列</button>') + '<a class="btn" href="#edit/' + t + '" style="display:inline-flex;align-items:center;text-decoration:none">回列表</a></div><p class="foot" id="emsg"></p>';
  document.getElementById('root').innerHTML = h; nav('edit');
  editDirty = false; document.querySelectorAll('[data-c]').forEach(el => (el.oninput = () => (editDirty = true)));
  const val = c => { const el = document.querySelector('[data-c="' + c.name + '"]'); const s = el.value; if (s === '') return null; if (/INT|REAL/.test(c.type) && !isNaN(+s)) return +s; return s; };
  document.getElementById('sv').onclick = async () => {
    let newId;
    try {
      const names = cs.map(c => c.name), vals = cs.map(val);
      if (isNew) { db.run('insert into ' + t + '(' + names.join(',') + ') values(' + names.map(() => '?').join(',') + ')', vals); newId = rows('select last_insert_rowid() r')[0].r; }
      else db.run('update ' + t + ' set ' + names.map(n => n + '=?').join(',') + ' where rowid=?', vals.concat([+rid]));
    } catch (e) { editMsg('沒存成：' + e.message + '（多半是代號重複、必填空白，或對不到別張表的代號）', true); return; }
    editDirty = false;
    if (isNew) { history.replaceState(null, '', '#edit/' + t + '/' + newId); curHash = location.hash; }
    await afterChange('存好了，存在這支手機上。');
  };
  const d = document.getElementById('dlr');
  if (d) d.onclick = async () => {
    if (!confirm('確定刪除這一列？')) return;
    try { db.run('delete from ' + t + ' where rowid=?', [+rid]); }
    catch (e) { editMsg('刪不掉：' + e.message + '（別張表還用到它，要先改那邊）', true); return; }
    editDirty = false; await afterChange('刪掉了。'); location.hash = '#edit/' + t;
  };
}
const EXAMPLES = [
  ['玄奘寫到鹿野苑的段落', "select l.passage, p.where_text, pt.name\nfrom passage_links l\njoin passages p on p.id = l.passage\njoin passage_sources ps on ps.passage = p.id\njoin points pt on pt.station = l.station and pt.id = l.point\nwhere l.station = 'sarnath' and ps.source = 'T2087';"],
  ['每一站有幾點、幾段經文', "select s.name, count(distinct pt.id) 點數, count(distinct l.passage) 段數\nfrom stations s\nleft join points pt on pt.station = s.key\nleft join passage_links l on l.station = s.key\ngroup by s.key order by s.life_order;"],
  ['還沒有「僧」的點', "select pt.station, pt.id, pt.name from points pt\nwhere not exists (select 1 from sections x where x.station = pt.station and x.point = pt.id and x.grp = '僧');"],
  ['還沒有照片的點', "select station, id, name from points where photo is null or photo = '';"],
  ['每本書被引用幾段', "select s.title, count(*) 段數 from passage_sources ps join sources s on s.id = ps.source group by s.id order by 段數 desc;"],
];
function viewSql() {
  let h = '<div class="hd"><span>練習查詢</span><small>改・SQL</small></div><h1>練習查詢</h1><p class="sub">用 SQL 問資料庫問題。先點一個例子，看懂再自己改。只用 select 不會改到資料。</p>';
  h += '<div class="jump">' + EXAMPLES.map((e, i) => '<a href="#edit/sql" data-ex="' + i + '">' + e[0] + '</a>').join('') + '</div>';
  h += '<div style="margin:10px 20px"><textarea id="sq" style="width:100%;min-height:150px;padding:10px;border:1px solid var(--wood);background:#fbf7ee;font:400 16px/1.6 ui-monospace,Menlo,monospace">' + esc(EXAMPLES[0][1]) + '</textarea><button class="btn fill" id="go" style="margin-top:8px">執行</button></div><div id="res" class="tbl" style="margin:0 20px"></div><p class="foot" id="emsg"></p>';
  document.getElementById('root').innerHTML = h; nav('edit');
  document.querySelectorAll('[data-ex]').forEach(a => (a.onclick = e => { e.preventDefault(); document.getElementById('sq').value = EXAMPLES[+a.dataset.ex][1]; }));
  document.getElementById('go').onclick = async () => {
    const q = document.getElementById('sq').value;
    try {
      const res = db.exec(q);
      const changed = db.getRowsModified();
      document.getElementById('res').innerHTML = res.length ? res.map(r => '<table><tr>' + r.columns.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr>' + r.values.slice(0, 300).map(v => '<tr>' + v.map(x => '<td>' + esc(x == null ? '' : String(x).slice(0, 120)) + '</td>').join('') + '</tr>').join('') + '</table><p class="foot">' + r.values.length + ' 列</p>').join('') : '';
      if (!/^\s*select/i.test(q) && changed) await afterChange('改了 ' + changed + ' 列，存在這支手機上。'); else editMsg(res.length ? '' : '沒有查到資料。');
    } catch (e) { editMsg('這句 SQL 有錯：' + e.message, true); }
  };
}

/* ---------- 說明 ---------- */
function viewHelp() {
  const h = `<div class="hd"><span>菩提邦印度朝聖</span><small>說明</small></div><h1>怎麼改資料</h1>
<section class="blk"><h2><i>一</i>資料庫長什麼樣子</h2>
<p>所有內容都在 <b>data/pilgrim.db</b> 這一個檔裡，裡面有幾張表，用「代號」串起來：</p>
<ul><li><b>站表</b> stations：8 站，代號如 lumbini</li><li><b>點表</b> points：每站的點，用「站代號＋第幾點」認</li><li><b>書目表</b> sources：一本書一列，代號如 T2087</li><li><b>段落表</b> passages＋<b>段落文字表</b> passage_lines：一段原文，代號如 P001</li><li><b>對應表</b> passage_links：哪一段對到哪一點</li><li><b>段落內容表</b> sections：每點的佛、法、僧、現場</li><li><b>照片表</b> photos：圖檔放在 img 資料夾</li></ul>
<p>例：要加一段義淨的遊記到鹿野苑第 1 點，就是 書目表加一本 → 段落表加一段 → 段落文字表放原文 → 對應表加一列「這段、sarnath、1」。</p></section>
<section class="blk"><h2><i>二</i>在手機上改</h2><ol>
<li>到下方「改」頁，點一張表，點一列就能改；「新增一列」加新的。</li>
<li>按「存起來」。改的東西先存在這支手機，工具馬上看得到。</li>
<li>改完到「改」頁按「下載資料庫檔」，名字是 pilgrim.db。iPhone 會存到「檔案」App 的下載項目；Android 會存到「下載」資料夾（在「檔案」或「Files」App 裡）。</li>
<li>打開 GitHub 網頁，進 <b>buddha-holy-sites</b> 這個 repo，點 data 資料夾 → Add file → Upload files，選剛下載的 pilgrim.db，按 Commit changes 取代舊檔。</li>
<li>過一兩分鐘，其他裝置連網打開工具就會是新版。</li></ol></section>
<section class="blk"><h2><i>三</i>在電腦上改</h2><ol>
<li>安裝免費軟體 DB Browser for SQLite（官網 sqlitebrowser.org）。</li>
<li>從 GitHub 下載 data/pilgrim.db，用 DB Browser 打開。</li>
<li>「瀏覽資料」分頁選一張表，直接在格子裡改；「執行 SQL」分頁可以下查詢。</li>
<li>改完一定要按「寫入變更」（Ctrl＋S），不然沒有存進檔案。</li>
<li>照上面第 4 步，把檔案上傳到 GitHub 取代舊檔。</li></ol></section>
<section class="blk"><h2><i>四</i>要小心的地方</h2><ul>
<li>代號不能重複，也不能打錯；對應表裡的站代號、點號要真的存在，不然存不進去。</li>
<li>手機和電腦不要同時各改一份，最後上傳的會蓋掉另一份。</li>
<li>現代導覽書有版權，工具會公開在網路上，只放書名、頁碼和自己的摘要（段落表的 kind 填「摘要」）。</li>
<li>CBETA 的原文可以放，記得在書目表寫授權 CC BY-NC-SA 4.0。</li></ul></section>
<div class="pager"><a class="btn" href="#edit">← 回改資料</a></div>`;
  document.getElementById('root').innerHTML = h; nav('edit');
}

/* ---------- 離線狀態 ---------- */
function showOffline() {
  const el = document.getElementById('offline'); if (!el) return;
  if (!('serviceWorker' in navigator)) { el.textContent = ''; return; }
  try {
    navigator.serviceWorker.getRegistration().then(r => {
      el.textContent = r && r.active ? '已存好離線版：沒有網路也能打開。' : '第一次打開，正在存離線版……';
    }).catch(() => { el.textContent = ''; });
  } catch (e) { el.textContent = ''; }
}

/* ---------- 換頁 ---------- */
function route() {
  const [v, a, b] = hashParts();
  applyRS();
  if (v === 'map') viewMap(a);
  else if (v === 'pt') viewPoint(a, b);
  else if (v === 'prep') viewPrep(a);
  else if (v === 'edit') viewEdit(a, b);
  else if (v === 'help') viewHelp();
  else viewHome();
}
document.addEventListener('click', e => {
  const j = e.target.closest('[data-jump]');
  if (j) { e.preventDefault(); const t = document.getElementById(j.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth' }); return; }
  const b = e.target.closest('button'); if (!b) return;
  const y = scrollY;
  if (b.dataset.rs0) { plan.fs = 1; plan.lh = 1; plan.pg = 1; savePlan(); applyRS(); document.querySelectorAll('input[data-rs]').forEach(i => (i.value = plan[i.dataset.rs])); return; }
  if (b.dataset.rs) { const it = RS.find(r => r[0] === b.dataset.rs); plan[it[0]] = Math.min(it[3], Math.max(it[2], Math.round((plan[it[0]] + it[4] * b.dataset.d) * 100) / 100)); savePlan(); applyRS(); const i = document.querySelector('input[data-rs="' + it[0] + '"]'); if (i) i.value = plan[it[0]]; return; }
  if (b.dataset.m) { plan.mode = b.dataset.m; savePlan(); route(); scrollTo(0, y); return; }
  if (b.dataset.a) { plan.axis = b.dataset.a; savePlan(); route(); return; }
  if (b.dataset.v && viewPoint.cur && b.parentNode.dataset.k) {
    const { k, id } = viewPoint.cur; (plan.st[k].sec[id] = plan.st[k].sec[id] || {})[b.parentNode.dataset.k] = +b.dataset.v;
    savePlan(); route(); scrollTo(0, y); return;
  }
  if (!location.hash || location.hash === '#') {
    const r = plan.route, u = b.dataset.u, d = b.dataset.d;
    if (u !== undefined) { const n = +u; [r[n - 1], r[n]] = [r[n], r[n - 1]]; savePlan(); route(); }
    else if (d !== undefined) { const n = +d; [r[n + 1], r[n]] = [r[n], r[n + 1]]; savePlan(); route(); }
  }
});
document.addEventListener('input', e => {
  const r = e.target.closest('input[data-rs]'); if (!r) return;
  plan[r.dataset.rs] = +r.value; applyRS();
});
document.addEventListener('change', e => {
  if (e.target.closest('input[data-rs]')) { savePlan(); return; }
  const c = e.target.closest('input[data-r]'); if (!c) return;
  if (c.checked) readMark[c.dataset.r] = 1; else delete readMark[c.dataset.r];
  put(RK, readMark); const y = scrollY; route(); scrollTo(0, y);
});
/* 返回、前進時回到上次讀到的位置；點連結開新頁一律從頂端開始 */
const SCR = {}; let curHash = location.hash, freshNav = false;
addEventListener('scroll', () => { if (!/\/new$/.test(curHash)) SCR[curHash] = scrollY; }, { passive: true });
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) freshNav = true; }, true);
let editDirty = false;
addEventListener('hashchange', () => {
  if (editDirty && !confirm('這一列還沒存，要離開嗎？離開的話剛才打的字會不見。')) { history.replaceState(null, '', curHash); freshNav = false; return; }
  editDirty = false; curHash = location.hash; route();
  scrollTo(0, freshNav ? 0 : (SCR[curHash] || 0)); freshNav = false;
});
addEventListener('beforeunload', e => { if (editDirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- 開始 ---------- */
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
loadAll().then(() => {
  plan = sanitize(getJ(KEY));
  notes = getJ(NK) || {}; readMark = getJ(RK) || {};
  route();
}).catch(err => {
  document.getElementById('root').innerHTML = '<div class="wip">資料讀不到：' + esc(err.message) + '<br>請連網後重新打開一次。</div>';
});
/* ---------- 接收更新 ----------
   打開時先用手機裡存好的版本（快、沒網路也能用），有網路才在背景看 GitHub 上有沒有新版：
   工具本身（畫面、程式）有新版 → 底下出現提示，按「更新」才換。
   資料庫（pilgrim.db）有新版 → 一樣提示；手機上有改過的資料時，先提醒你下載自己的版本。
   沒網路、或檢查失敗，就什麼都不顯示。 */
const APPV = '2026.12.23b', DBTAG = 'pilgrim_db_tag', DBDATE = 'pilgrim_db_date';
let swReg = null;
function updBar(html) {
  let b = document.getElementById('upd');
  if (!b) { b = document.createElement('div'); b.id = 'upd'; b.className = 'upd'; document.body.appendChild(b); }
  b.innerHTML = html; document.body.classList.add('has-upd'); return b;
}
function closeUpd(kind) { try { sessionStorage.setItem('upd_later_' + kind, '1'); } catch (e) {} const b = document.getElementById('upd'); if (b) b.remove(); document.body.classList.remove('has-upd'); }
function later(kind) { try { return sessionStorage.getItem('upd_later_' + kind) === '1'; } catch (e) { return false; } }
function showToolUpd() {
  if (later('tool') || !swReg || !swReg.waiting) return;
  const b = updBar('<b>工具有新版</b><span>畫面或功能更新了，你的筆記和資料不受影響。</span><div><button class="btn fill" id="u1">更新</button><button class="btn" id="u0">以後再說</button></div>');
  b.querySelector('#u0').onclick = () => closeUpd('tool');
  b.querySelector('#u1').onclick = () => { b.querySelector('#u1').textContent = '更新中……'; swReg.waiting.postMessage('skip'); };
}
function fmtDate(s) { const d = s ? new Date(s) : null; return d && !isNaN(d) ? (d.getMonth() + 1) + '/' + d.getDate() : ''; }
function showDataUpd(tag, mod) {
  if (later('data') || document.getElementById('upd')) return; // 一次只出現一個提示；工具更新會重開，下次再提示資料
  const when = fmtDate(mod);
  const b = updBar('<b>資料庫有新版' + (when ? '（' + when + ' 上傳）' : '') + '</b>' +
    (usingLocal ? '<span>這支手機上也有你改過的資料，更新會蓋掉它。如果網路上的新版就是你剛上傳的，直接更新就好；不確定的話先下載你的版本留底。</span>' : '<span>更新後就會看到 GitHub 上最新的內容。</span>') +
    (usingLocal ? '<div><button class="btn fill" id="u2">先下載我的版本</button><button class="btn" id="u1">更新</button>' : '<div><button class="btn fill" id="u1">更新</button>') + '<button class="btn" id="u0">以後再說</button></div>');
  b.querySelector('#u0').onclick = () => closeUpd('data');
  const u2 = b.querySelector('#u2'); if (u2) u2.onclick = () => downloadDb();
  b.querySelector('#u1').onclick = async () => {
    if (usingLocal && !confirm('更新會蓋掉這支手機上改過的資料。確定要更新嗎？')) return;
    const btn = b.querySelector('#u1'); btn.textContent = '下載中……';
    try {
      const r = await fetch('data/pilgrim.db?fresh=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      const buf = await r.arrayBuffer();
      new SQL.Database(new Uint8Array(buf)).close(); // 先確認是能打開的資料庫檔
      if ('caches' in self) { const c = await caches.open('pilgrim-data'); await c.put(new URL('data/pilgrim.db', location.href).href, new Response(buf, { headers: { 'Content-Type': 'application/x-sqlite3' } })); }
      try { await IDB.del('db'); } catch (e) {}
      try { localStorage.setItem(DBTAG, tag); if (mod) localStorage.setItem(DBDATE, mod); } catch (e) {}
      location.reload();
    } catch (e) { btn.textContent = '更新'; b.querySelector('span').textContent = '這次沒下載成功（網路不穩？），等一下再按一次。'; }
  };
}
async function checkUpdates() {
  if (location.protocol !== 'https:' || !navigator.onLine) return;
  try {
    swReg = await navigator.serviceWorker.getRegistration();
    if (swReg) {
      if (swReg.waiting && navigator.serviceWorker.controller) showToolUpd();
      swReg.addEventListener('updatefound', () => { const w = swReg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showToolUpd(); }); });
      swReg.update().catch(() => {});
    }
  } catch (e) {}
  try {
    const r = await fetch('data/pilgrim.db?fresh=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
    if (!r.ok) return;
    const tag = r.headers.get('etag') || r.headers.get('last-modified') || '', mod = r.headers.get('last-modified') || '';
    if (!tag) return;
    const old = localStorage.getItem(DBTAG);
    if (!old) { localStorage.setItem(DBTAG, tag); if (mod) localStorage.setItem(DBDATE, mod); return; } // 第一次：記下現在這版
    if (old !== tag) showDataUpd(tag, mod);
  } catch (e) {}
}
function downloadDb() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportDb()], { type: 'application/x-sqlite3' })); a.download = 'pilgrim.db'; a.click();
}
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  try {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then(() => { setTimeout(showOffline, 1500); setTimeout(checkUpdates, 2500); }).catch(() => {});
  } catch (e) {}
  addEventListener('online', () => setTimeout(checkUpdates, 1000));
}
