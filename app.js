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

let ST = [], PT = {}, PH = {}, TH = {}, PR = {}, RD = {}, DM = [], TD = [], VD = [], HAS = new Set(), plan, notes = {}, readMark = {};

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
  ST = rows('select * from stations order by life_order').map(s => ({ key: s.key, name: s.name, en: s.en, event: s.event, lifeOrder: s.life_order, plan: s.plan_file, planW: s.plan_w, planH: s.plan_h, intro: s.intro || '', mapNote: s.map_note || '', line: s.line || '', teach: s.teach || '', verseNo: s.verse_no || 0, verseNote: s.verse_note || '' }));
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
  HAS = new Set(rows("select name from sqlite_master where type='table'").map(r => r.name));
  // 法義、現場三件事、延伸閱讀、教理地圖（手機上改過的舊資料庫沒有這幾張表，就當作空的）
  const rs = (q, p) => { try { return rows(q, p); } catch (e) { return []; } };
  TH = {}; rs('select * from themes').forEach(t => (TH[t.station] = { ...t, pts: [] }));
  rs('select * from theme_points order by station, sort').forEach(p => TH[p.station] && TH[p.station].pts.push(p));
  PR = {}; rs('select * from practice').forEach(r => ((PR[r.station] = PR[r.station] || {})[r.kind] = r.text));
  RD = {}; rs('select * from readings order by station, sort').forEach(r => (RD[r.station] = RD[r.station] || []).push(r));
  DM = rs('select * from doctrine_map order by sort');
  TD = rs('select * from trip_days order by day').map(d => ({ ...d, spots: rs('select * from trip_spots where day=? order by sort', [d.day]) }));
  VD = rs('select * from videos order by sort');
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
  return '<div class="scr full"><button class="sunb" data-sun="1" aria-pressed="' + (plan.sun ? 'true' : 'false') + '" title="在陽光下看：改成淺色底">日光</button>' + body + '<cite>' + cite + '</cite></div>';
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
  const STK = ST.map(s => s.key), TRK = [...new Set(TD.map(d => d.station).filter(k => STK.includes(k)))];
  STK.forEach(k => { if (!TRK.includes(k)) TRK.push(k); }); // 旅行社行程的站序；沒去的站留在最後
  const r = { mode: o && o.mode === 'field' ? 'field' : 'prep', fs: o && o.fs >= 0.9 && o.fs <= 1.7 ? +o.fs : 1, lh: o && o.lh >= 0.85 && o.lh <= 1.4 ? +o.lh : 1, pg: o && o.pg >= 0.5 && o.pg <= 2.5 ? +o.pg : 1,
    last: o && o.last && typeof o.last.k === 'string' ? { k: o.last.k, id: +o.last.id || 1 } : null,
    axis: o && o.axis === 'mine' ? 'mine' : 'life', route: TRK, st: {},
    date: o && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : '', sun: !!(o && o.sun) };
  if (o && perm(o.route, STK) && o.route.join() !== STK.join()) r.route = o.route.slice();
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
function applyRS() { const s = document.documentElement.style; s.setProperty('--fs', plan.fs); s.setProperty('--lh', plan.lh); s.setProperty('--pg', plan.pg); document.documentElement.classList.toggle('sun', !!plan.sun); document.querySelectorAll('[data-sun]').forEach(b => b.setAttribute('aria-pressed', plan.sun ? 'true' : 'false')); }
function fontSeg() {
  return '<details class="rs"' + (fontSeg.open ? ' open' : '') + ' ontoggle="fontSeg.open=this.open"><summary>閱讀設定：字級、行距、段距</summary>' + RS.map(([k, l, mn, mx, st]) =>
    '<div class="rsl"><span>' + l + '</span><button data-rs="' + k + '" data-d="-1" aria-label="' + l + '小一點">－</button><input type="range" data-rs="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + plan[k] + '" aria-label="' + l + '"><button data-rs="' + k + '" data-d="1" aria-label="' + l + '大一點">＋</button></div>').join('') +
    '<button class="btn" data-rs0="1">回到預設</button></details>';
}

/* ---------- 入：總覽 ---------- */
function viewHome() {
  const mine = plan.axis === 'mine';
  const keys = mine ? plan.route : ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).map(s => s.key);
  let h = '<div class="hd"><span>印度朝聖</span><small>入・總覽</small></div><h1>佛陀一生，八處行履</h1><p class="sub">每一處聖地，都分佛、法、僧三面來讀，再走進遺址。</p>';
  h += countdown() + '<a class="ovm" href="#atlas" aria-label="打開八處地圖"><div id="ovm"></div><span>八處在哪裡　<b>打開地圖 →</b></span></a>';
  if (TD.length) h += '<a class="dlink" href="#prep/trip"><small>行程與線上朝聖</small><b>十二天，每天走哪裡 →</b><span>每天的景點，點了就到那一點的經文與故事</span></a>';
  h += '<div class="mode"><span>' + (mine ? '依照實際行程排列，可以調整' : '依照佛陀一生的順序') + '</span><div class="seg"><button data-a="life" class="' + (mine ? '' : 'on') + '">佛陀一生</button><button data-a="mine" class="' + (mine ? 'on' : '') + '">我的行程</button></div></div>';
  h += '<div class="ord" style="margin-top:14px">' + keys.map((k, i) => {
    const s = stOf(k), n = PT[k].length;
    const mv = mine ? '<button data-u="' + i + '" ' + (i === 0 ? 'disabled' : '') + ' aria-label="上移">↑</button><button data-d="' + i + '" ' + (i === keys.length - 1 ? 'disabled' : '') + ' aria-label="下移">↓</button>' : '';
    return '<div class="row st"><a class="stl" href="#map/' + k + '"><span class="no">' + (i + 1) + '</span><span class="nm">' + s.name + '<small>' + s.event + '・' + n + ' 點</small>' + (s.line ? '<em class="ln">' + esc(s.line) + '</em>' : '') + '</span></a>' + mv + '</div>';
  }).join('') + '</div>';
  h += '<p class="foot" id="warn" style="display:none;color:#a2331f">手機的儲存空間不夠，剛才的設定可能沒存下。</p>';
  h += '<p class="foot">「我的行程」已照十二天行程的先後排好，也可以用 ↑↓ 自己調整，只有排列，內容不變。選擇存在這支手機上。</p>';
  if (usingLocal) h += '<div class="bk"><b>你正在看手機上改過的資料</b><br>還沒傳上 GitHub 之前，只有這支手機看得到。到「改」頁可以下載資料庫檔。</div>';
  h += '<div class="bk"><b>先加到主畫面，再開始寫筆記</b><br>從主畫面打開才是離線版，筆記也存在那一份裡；在瀏覽器分頁寫的筆記不會帶過去。<br>iPhone：用 Safari 打開，按「分享」→「加入主畫面」。<br>Android：用 Chrome 打開，按右上「⋮」→「加到主畫面」或「安裝應用程式」。</div>';
  h += '<p class="offline" id="offline"></p>';
  document.getElementById('root').innerHTML = h;
  nav('home');
  showOffline();
  const dep = document.getElementById('dep');
  dep.onchange = () => { plan.date = /^\d{4}-\d{2}-\d{2}$/.test(dep.value) ? dep.value : ''; savePlan(); const t = document.createElement('div'); t.innerHTML = countdown(); document.getElementById('cdt').innerHTML = t.querySelector('#cdt').innerHTML; dep.previousSibling.textContent = plan.date ? '改出發日' : '點這裡設定'; };
  loadAtlas().then(() => { const el = document.getElementById('ovm'); if (el) el.innerHTML = miniMap(); }).catch(() => {});
}
/* 倒數：出發日存在這支手機 */
function countdown() {
  let t = '還沒設定出發日';
  if (plan.date) {
    const [y, m, dd] = plan.date.split('-'), n = new Date();
    const d = Math.round((new Date(+y, m - 1, +dd) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    t = d > 0 ? '出發日 ' + (+m) + ' 月 ' + (+dd) + ' 日，還有 <b>' + d + '</b> 天' : d === 0 ? '今天出發' : d > -12 ? '朝聖第 <b>' + (1 - d) + '</b> 天' : '這趟朝聖已經圓滿';
  }
  return '<div class="cd"><span id="cdt">' + t + '</span><label>' + (plan.date ? '改出發日' : '點這裡設定') + '<input type="date" id="dep" value="' + (plan.date || '') + '"></label></div>';
}

/* ---------- 行：平面圖 ---------- */
let sel = {};
function viewMap(k) {
  const S = stOf(k) || ST[0]; k = S.key; const SP = plan.st[k];
  if (!sel[k]) sel[k] = SP.order[0];
  let h = '<div class="hd"><span>' + S.name + '</span><small>行・平面圖</small></div><h1>在這裡走一圈</h1><p class="sub">' + S.intro + '點圖上數字看那一點，下面可以自己排順序。</p>';
  const vl = S.verseNo && PS.P055 && PS.P055.lines.find(l => l.sort === S.verseNo);
  if (vl) h += '<div class="vrs"><small>《八大靈塔名號經》說這一處</small><p>' + esc(vl.text.replace(/[；。]$/, '')) + '</p>' + (S.verseNote ? '<span>' + esc(S.verseNote) + '</span>' : '') + '</div>';
  h += '<div class="mapbox" id="mapbox"><div class="map" id="map"><img alt="' + S.name + '遺址平面圖" src="' + S.plan + '"><svg id="route" viewBox="0 0 ' + S.planW + ' ' + S.planH + '" preserveAspectRatio="none"></svg></div></div>';
  h += '<div class="tools"><span>圖的上方是北</span><button class="btn" id="zoom">放大看</button><a class="btn" href="#atlas/' + k + '">在大地圖上看</a></div><div class="card" id="card"></div><div class="crd" id="crd"></div>';
  h += '<div class="sec">我的走法<small>點一列看那一點</small></div><div class="ord" id="ord"></div><div style="margin:10px 12px 0"><button class="btn" id="rst" style="width:100%">還原預設順序</button></div>';
  h += practiceHTML(k);
  if (TH[k]) h += '<a class="dlink" href="#prep/dharma/' + k + '"><small>這一站的法義</small><b>' + esc(TH[k].title) + '</b><span>要點、經句、延伸閱讀 →</span></a>';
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
/* 沒有照片的點：把平面圖裁到那一點附近；手機轉向時依新的寬度重算 */
function placeCrop() {
  const el = document.querySelector('.pcrop'); if (!el) return;
  const d = el.dataset, W = el.clientWidth, H = 210, iw = Math.min(W, 520) * 2.6, ih = iw * d.h / d.w;
  const ox = Math.min(0, Math.max(W - iw, W / 2 - iw * d.x / 100)), oy = Math.min(0, Math.max(H - ih, H / 2 - ih * d.y / 100));
  el.style.backgroundSize = iw + 'px ' + ih + 'px'; el.style.backgroundPosition = ox + 'px ' + oy + 'px';
  const i = el.firstChild; i.style.left = (ox + iw * d.x / 100) + 'px'; i.style.top = (oy + ih * d.y / 100) + 'px';
}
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
      h += '<div class="pcrop" data-w="' + S.planW + '" data-h="' + S.planH + '" data-x="' + p.x + '" data-y="' + p.y + '" style="height:210px;background-image:url(' + S.plan + ')"><i></i></div>';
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
  document.getElementById('root').innerHTML = h; placeCrop();
  plan.last = { k, id }; savePlan(); nav('pt', k);
  const ta = document.getElementById('note');
  ta.oninput = () => { const v = ta.value; if (v.trim()) notes[nk] = v; else delete notes[nk]; put(NK, notes); };
  viewPoint.cur = { k, id };
}

/* ---------- 備：行前讀經文 ---------- */
function prepTabs(on) {
  const t = (k, href, l) => '<a class="btn' + (on === k ? ' fill' : '') + '" href="' + href + '">' + l + '</a>';
  return '<div class="mode"><span>' + { st: '依佛陀一生排列', book: '依書目排列', dh: '每一站的法義與書單', tr: '十二天每天走哪裡' }[on] + '</span><div class="seg">' + t('st', '#prep', '依站') + t('book', '#prep/book', '依書') + t('dh', '#prep/dharma', '法義') + t('tr', '#prep/trip', '行程') + '</div></div>';
}
function viewPrep(a, b) {
  if (a === 'book') return prepByBook();
  if (a === 'dharma') return prepDharma(b);
  if (a === 'trip') return prepTrip(b);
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
  let h = '<div class="hd"><span>印度朝聖</span><small>備・行前讀</small></div><h1>行前讀經文</h1><p class="sub">把每一點的原典集中在這裡，依佛陀一生排列。讀過的打勾。</p>';
  h += prepTabs('st') + fontSeg() + '<div class="bar">已讀 ' + done + ' ／ ' + tot + ' 段</div><div class="jump">' + jump + '</div>' + body;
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
  const books = rows("select s.id, s.title, s.author, s.era, s.kind, s.note, count(distinct ps.passage) n from sources s join passage_sources ps on ps.source=s.id group by s.id order by (s.kind like '%遊記%') desc, s.kind desc, n desc");
  let h = '<div class="hd"><span>印度朝聖</span><small>備・依書看</small></div><h1>依書看</h1><p class="sub">同一本書寫到的段落放在一起。這一頁是用資料庫查出來的。</p>';
  h += prepTabs('book') + fontSeg();
  h += '<div class="jump">' + books.map(b => '<a href="#prep/book" data-jump="bk_' + b.id + '">' + esc(b.title) + '（' + b.n + '）</a>').join('') + '</div>';
  books.forEach(b => {
    h += '<h2 class="stn" id="bk_' + b.id + '">' + esc(b.title) + (b.note ? '<small>（' + esc(b.note) + '）</small>' : '') + '</h2><div class="ev">' + esc([b.era, b.author, b.kind].filter(Boolean).join('・')) + '・' + b.n + ' 段</div>';
    rows("select distinct p.id, p.where_text from passages p join passage_sources ps on ps.passage=p.id where ps.source=? order by p.where_text", [b.id]).forEach(ps => {
      const at = rows("select l.station, l.point, st.name sn, pt.name pn from passage_links l join stations st on st.key=l.station join points pt on pt.station=l.station and pt.id=l.point where l.passage=? order by st.life_order, l.point", [ps.id]);
      h += '<div class="pn"><h3>' + at.map(x => '<a href="#pt/' + x.station + '/' + x.point + '">' + esc(x.sn) + '・' + esc(x.pn) + '</a>').join('　') + '</h3>' + psgHTML(ps.id) + '</div>';
    });
  });
  document.getElementById('root').innerHTML = h;
  nav('prep');
}


/* ---------- 現場三件事（觀想・誦念・自問） ---------- */
function practiceHTML(k) {
  const p = PR[k]; if (!p) return '';
  return '<div class="sec">在這裡做三件事<small>觀想・誦念・自問</small></div><div class="do3">' + ['觀想', '誦念', '自問'].filter(x => p[x]).map(x => '<div><b>' + x + '</b><span>' + esc(p[x]) + '</span></div>').join('') + '</div>';
}

/* ---------- 備：法義（每站的主題、要點、經句、延伸閱讀、教學連結） ---------- */
function prepDharma(focus) {
  const list = ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).filter(s => TH[s.key]);
  let h = '<div class="hd"><span>印度朝聖</span><small>備・法義</small></div><h1>每一站的法義</h1><p class="sub">每一處聖地適合想的一個主題，附經句與延伸閱讀。先看教理地圖，知道哪個教理在哪一站。</p>';
  h += prepTabs('dh') + fontSeg();
  if (!list.length) h += '<div class="bk"><b>這支手機上的資料庫是舊版</b><br>法義、書單、教理地圖在新版資料庫裡。請按畫面下方的「資料更新」；如果你在手機上改過資料，先到「改」頁下載自己的版本。</div>';
  if (DM.length) {
    h += '<div class="sec">教理地圖<small>哪個教理在哪一站</small></div><div class="dmap">' + DM.map(r => '<div class="dm"><b>' + esc(r.topic) + '</b><span>' + String(r.stations).split(/\s+/).filter(stOf).map(k => '<a href="#prep/dharma/' + k + '" data-jump="dh_' + k + '">' + stOf(k).name + '</a>').join('、') + '</span><small>' + esc(r.note || '') + '</small></div>').join('') + '</div>';
  }
  if (PS.P055) h += '<div class="sec">八大靈塔名號經<small>八處聖地，一句一處</small></div><div class="pn">' + psgHTML('P055') + '</div>';
  h += '<div class="jump">' + list.map(s => '<a href="#prep/dharma/' + s.key + '" data-jump="dh_' + s.key + '">' + s.name + '</a>').join('') + '</div>';
  list.forEach(s => {
    const t = TH[s.key];
    h += '<h2 class="stn" id="dh_' + s.key + '">' + s.name + '</h2><div class="ev">' + esc(s.en || '') + '・' + esc(s.event) + '</div>';
    h += '<section class="blk dh"><h3 class="tt">' + esc(t.title) + '</h3>' + (t.intro ? '<p>' + esc(t.intro) + '</p>' : '');
    if (t.diagram === 'four_truths') h += fourTruths();
    h += t.pts.map(p => '<div class="tp"><b>' + esc(p.head) + '</b><p>' + esc(p.text) + '</p></div>').join('');
    if (t.quote) h += '<div class="scr full"><div class="vs"><p>' + esc(t.quote) + '</p></div><cite>' + esc(t.quote_cite || '') + (/CBETA|T\d\d/.test(t.quote_cite || '') ? '。經文依 CBETA 電子佛典，授權 <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-hant" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a>' : '') + '</cite></div>';
    h += '</section>';
    const rd = RD[s.key] || [];
    if (rd.length) h += '<section class="blk"><h2><i>讀</i>延伸閱讀</h2><ul class="rdl">' + rd.map(r => '<li><span class="kd">' + esc(r.kind) + '</span><div><b>' + esc(r.title) + '</b>' + (r.ref ? '<small>' + esc(r.ref) + '</small>' : '') + (r.note ? '<p>' + esc(r.note) + '</p>' : '') + '</div></li>').join('') + '</ul></section>';
    if (s.teach) h += '<section class="blk"><h2><i>教</i>教學連結</h2><p>' + esc(s.teach) + '</p></section>';
    h += '<p class="more"><a href="#map/' + s.key + '">→ 到' + s.name + '的平面圖與現場三件事</a></p>';
  });
  document.getElementById('root').innerHTML = h;
  nav('prep');
  if (focus && stOf(focus)) setTimeout(() => { const el = document.getElementById('dh_' + focus); if (el) el.scrollIntoView(); }, 30);
}
/* ---------- 備：行程（日期由這支手機上設定的出發日推算，不寫進公開的資料庫） ---------- */
function tripDate(n) {
  if (!plan.date) return '';
  const [y, m, d] = plan.date.split('-'), t = new Date(+y, m - 1, +d + n - 1);
  return (t.getMonth() + 1) + '/' + t.getDate() + '（' + '日一二三四五六'[t.getDay()] + '）';
}
function prepTrip(focus) {
  let h = '<div class="hd"><span>印度朝聖</span><small>備・行程</small></div><h1>十二天的行程</h1><p class="sub">每天的景點與看點。有「→」的可以點進去，讀那一點的經文與故事。</p>';
  h += prepTabs('tr') + fontSeg();
  if (!TD.length) h += '<div class="bk"><b>這支手機上的資料庫是舊版</b><br>行程與影片在新版資料庫裡。請按畫面下方的「資料更新」；如果你在手機上改過資料，先到「改」頁下載自己的版本。</div>';
  else {
    h += '<div class="bar">' + (plan.date ? '日期依你設定的出發日推算' : '<a href="#">到總覽設定出發日</a>，這裡就會顯示每天的日期') + '</div>';
    h += '<div class="jump">' + TD.map(d => '<a href="#prep/trip/' + d.day + '" data-jump="day_' + d.day + '">第 ' + d.day + ' 天</a>').join('') + '<a href="#prep/trip/video" data-jump="day_video">影片</a></div>';
    TD.forEach(d => {
      const s = stOf(d.station), dt = tripDate(d.day);
      h += '<section class="trd" id="day_' + d.day + '"><div class="dn"><b>第 ' + d.day + ' 天</b>' + (dt ? '<span>' + dt + '</span>' : '') + '<em>菩提邦</em>' + (s ? '<a href="#map/' + s.key + '">' + s.name + '・' + s.event + '</a>' : '') + '</div><h3>' + esc(d.route) + '</h3>' + (d.wear ? '<p class="tw">' + esc(d.wear) + '</p>' : '');
      if (d.spots.length) h += '<ul>' + d.spots.map(x => {
        const ok = x.station && ptOf(x.station, x.point), t = '<b>' + esc(x.name) + (ok ? ' <i>→</i>' : '') + '</b>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '');
        return '<li>' + (ok ? '<a href="#pt/' + x.station + '/' + x.point + '">' + t + '</a>' : '<div>' + t + '</div>') + '</li>';
      }).join('') + '</ul>';
      if (d.note) h += '<p class="tn">' + esc(d.note) + '</p>';
      h += '</section>';
    });
    h += '<p class="foot">每天的路線與穿著依菩提邦行前說明會影片，景點細節參考<a href="https://ibudhi-india.tw/india-pilgrimage-12th/" target="_blank" rel="noopener">官網 12 日行程頁</a>（2026/12/30 整理）。航班、日期與順序以旅行社最後通知為準。</p>';
  }
  if (VD.length) {
    h += '<h2 class="stn" id="day_video">線上朝聖</h2><div class="ev">釋密寶「尋根—佛陀八大聖地」影集，要連網才能看</div><section class="trd"><ul>' + VD.map(v => { const s = stOf(v.station); return '<li><a href="' + esc(v.url) + '" target="_blank" rel="noopener"><b>' + esc(v.title) + ' <i>▶</i></b><small>' + (s ? '看這一站：' + s.name : '') + (v.note ? '。' + esc(v.note) : '') + '</small></a></li>'; }).join('') + '</ul></section>';
    const miss = ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).filter(s => !VD.some(v => v.station === s.key)).map(s => s.name);
    h += '<p class="foot">' + (miss.length ? '這套影集沒有收錄' + miss.join('、') + '。' : '') + '影片出自<a href="https://course.purnima.org/origin/" target="_blank" rel="noopener">影集網站</a>。</p>';
  }
  document.getElementById('root').innerHTML = h;
  nav('prep');
  if (focus) setTimeout(() => { const el = document.getElementById('day_' + focus); if (el) el.scrollIntoView(); }, 30);
}
/* 鹿野苑：四聖諦像醫生看病，處方是八正道 */
function fourTruths() {
  const F = [['苦', '診斷', '應遍知'], ['集', '病因', '應斷'], ['滅', '痊癒', '應證'], ['道', '處方', '應修']];
  const E = [['正見', 0], ['正思惟', 0], ['正語', 1], ['正業', 1], ['正命', 1], ['正精進', 2], ['正念', 2], ['正定', 2]];
  const C = ['#3f5a4c', '#7f5428', '#8a3b24'], G = ['慧', '戒', '定'];
  const R = 112, r0 = 34, cx = 140, cy = 140;
  let w = '';
  E.forEach(([n, g], i) => {
    const a0 = (i * 45 - 90 - 22.5) * Math.PI / 180, a1 = (i * 45 - 90 + 22.5) * Math.PI / 180, am = (i * 45 - 90) * Math.PI / 180;
    const p = (rr, a) => (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1);
    w += '<path d="M' + p(r0, a0) + ' L' + p(R, a0) + ' A' + R + ' ' + R + ' 0 0 1 ' + p(R, a1) + ' L' + p(r0, a1) + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + p(r0, a0) + 'Z" fill="' + C[g] + '" fill-opacity="1" stroke="#efe7d4" stroke-width="2"/>';
    const tx = cx + 76 * Math.cos(am), ty = cy + 76 * Math.sin(am);
    w += '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" fill="#f6efe1" font-size="' + (n.length > 2 ? 13 : 15) + '" font-weight="700" letter-spacing="1">' + n + '</text>';
  });
  for (let i = 0; i < 8; i++) { const a = (i * 45 - 90 + 22.5) * Math.PI / 180; w += '<circle cx="' + (cx + (R + 9) * Math.cos(a)).toFixed(1) + '" cy="' + (cy + (R + 9) * Math.sin(a)).toFixed(1) + '" r="3.2" fill="#8a3b24"/>'; }
  const svg = '<svg viewBox="0 0 280 280" class="ftw" role="img" aria-label="八正道法輪：慧、戒、定"><circle cx="140" cy="140" r="' + (R + 9) + '" fill="none" stroke="#3a2a1c" stroke-width="1.6"/><circle cx="140" cy="140" r="' + (R + 2) + '" fill="none" stroke="#3a2a1c" stroke-width=".8"/>' + w + '<circle cx="140" cy="140" r="' + (r0 - 3) + '" fill="#efe7d4" stroke="#3a2a1c" stroke-width="1.4"/><text x="140" y="140" text-anchor="middle" dominant-baseline="central" fill="#3a2a1c" font-size="14" font-weight="700">八正道</text></svg>';
  return '<div class="ft4">' + F.map(([a, b, c]) => '<div><b>' + a + '</b><span>' + b + '</span><em>' + c + '</em></div>').join('') + '</div><div class="ftc">' + svg + '<div class="lg">' + G.map((g, i) => '<span><i style="background:' + C[i] + '"></i>' + g + '</span>').join('') + '</div></div>';
}

/* ---------- 地圖：一張地圖一路放大（資料在 atlas.js） ---------- */
function loadAtlas() {
  if (window.ATLAS) return Promise.resolve();
  if (!loadAtlas.p) loadAtlas.p = new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'atlas.js'; sc.onload = ok; sc.onerror = () => { loadAtlas.p = null; no(new Error('atlas.js')); }; document.head.appendChild(sc); });
  return loadAtlas.p;
}
const ATL_DEFS = '<defs><radialGradient id="plain" cx="55%" cy="55%" r="75%"><stop offset="0" stop-color="#f0e7d3"/><stop offset=".7" stop-color="#e7dcc2"/><stop offset="1" stop-color="#ddd0b2"/></radialGradient><pattern id="hills" width="9" height="6" patternUnits="userSpaceOnUse"><rect width="9" height="6" fill="#dccfae"/><path d="M1 5 L3 2 L5 5" fill="none" stroke="#b3a07a" stroke-width=".6"/><path d="M5.5 3 L7 1 L8.5 3" fill="none" stroke="#c4b28c" stroke-width=".5"/></pattern><pattern id="steps" width="1" height=".6" patternUnits="userSpaceOnUse"><rect width="1" height=".6" fill="#d2c19e"/><path d="M0 .58 H1" stroke="#6b5640" stroke-width=".08"/></pattern></defs>';
/* 總覽頁的小地圖：只畫河流、國界與八站；站名位置避開相鄰的站 */
const MINI = { sankasya: ['middle', 0, -26], shravasti: ['middle', -12, -26], lumbini: ['middle', 12, -26], kushinagar: ['start', 22, 10], vaishali: ['start', 22, 10], rajgir: ['start', 22, 10], bodhgaya: ['end', -22, 10], sarnath: ['middle', 0, 44] };
function miniMap() {
  const A = window.ATLAS, xs = A.st.map(s => s.x), ys = A.st.map(s => s.y);
  const x0 = Math.min(...xs) - 60, x1 = Math.max(...xs) + 150, y0 = Math.min(...ys) - 62, y1 = Math.max(...ys) + 36;
  const life = ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).map(s => s.key);
  const mk = A.st.map(s => { const n = life.indexOf(s.k) + 1, S = stOf(s.k); return '<g><circle cx="' + s.x + '" cy="' + s.y + '" r="17" fill="#8a3b24" stroke="#f4efe4" stroke-width="3"/><text x="' + s.x + '" y="' + s.y + '" dy=".36em" text-anchor="middle" fill="#f4efe4" font-size="21" font-weight="700">' + n + '</text><text class="mn" x="' + (s.x + (MINI[s.k] || [0, 0])[1]) + '" y="' + (s.y + (MINI[s.k] || [0, 0, -26])[2]) + '" text-anchor="' + (MINI[s.k] || ['middle'])[0] + '" font-size="30">' + (S ? S.name : '') + '</text></g>'; }).join('');
  return '<svg class="atl-mini" viewBox="' + x0 + ' ' + y0 + ' ' + (x1 - x0) + ' ' + (y1 - y0) + '" role="img" aria-label="八處聖地在恆河平原上的位置">' + ATL_DEFS + A.world + mk + '</svg>';
}
function viewAtlas(focus) {
  const root = document.getElementById('root');
  root.innerHTML = '<div class="atl" id="atl"><div class="atl-hd"><small>八處行履・地圖</small><b id="alv">遠看・恆河平原</b></div><div class="wip">地圖讀取中……</div></div>';
  nav(focus && stOf(focus) ? 'map' : 'home', focus && stOf(focus) ? focus : undefined); document.body.classList.add('atlas-on');
  loadAtlas().then(() => atlasDraw(focus)).catch(() => { const w = document.querySelector('#atl .wip'); if (w) w.textContent = '地圖讀不到，請連網後再打開一次。'; });
}
function atlasDraw(focus) {
  const A = window.ATLAS, box = document.getElementById('atl'); if (!box) return;
  const life = ST.slice().sort((a, b) => a.lifeOrder - b.lifeOrder).map(s => s.key);
  // 每一站一塊寺區圖（公尺）；菩提伽耶另有 1892 年實測圖
  const SITES = [{ k: 'bodhgaya', bx: A.bx, by: A.by, svg: A.site, approx: A.approx, src: A.src || {}, ext: [-0.08, -0.12, 0.07, 0.2] }]
    .concat(Object.keys(A.sites || {}).map(k => Object.assign({ k }, A.sites[k])));
  const back = focus && stOf(focus) ? '<a class="atl-bk" href="#map/' + focus + '">← 回到' + stOf(focus).name + '</a>' : '<a class="atl-bk" href="#">← 回總覽</a>';
  box.innerHTML = '<div class="atl-hd"><small>八處行履・地圖</small><b id="alv"></b>' + back + '</div><svg id="asvg" class="L0">' + ATL_DEFS + '<g id="aw">' + A.world + '</g>' + SITES.map(z => '<g id="' + (z.k === 'bodhgaya' ? 'as' : 'as-' + z.k) + '" class="site" data-k="' + z.k + '" style="display:none"></g>').join('') + '</svg>' +
    '<div class="atl-z"><button id="azi" aria-label="放大">＋</button><button id="azo" aria-label="縮小">－</button><button id="aza" class="t">全圖</button></div>' +
    '<div class="atl-t"><div class="atl-sc"><span id="asct"></span><i id="ascb"></i></div><button class="chip on" id="atsv">1892 實測圖</button><button class="chip on" id="atpt">點位</button><button class="chip" id="atcr">出處</button><a class="atl-osm" id="aosm" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>' +
    '<div class="atl-card" id="acard"></div><div class="atl-toast" id="atoast"></div>';
  const svg = document.getElementById('asvg'), world = document.getElementById('aw');
  // 一站的寺區圖第一次要顯示時才放進頁面，手機比較不吃力
  const fill = z => { if (z.done) return; z.done = 1; z.g.innerHTML = z.svg; z.sl = [...z.g.querySelectorAll('.lb')]; z.pts = [...z.g.querySelectorAll('.pt')];
    const ORD = plan.st[z.k] ? plan.st[z.k].order : []; z.pts.forEach(g => { const t = g.querySelector('.pn'), n = ORD.indexOf(+g.dataset.id); if (t && n >= 0) t.textContent = n + 1; }); };
  SITES.forEach(z => { z.g = document.getElementById(z.k === 'bodhgaya' ? 'as' : 'as-' + z.k); z.sl = []; z.pts = []; });
  const siteOf = k => SITES.find(z => z.k === k);
  // 站號依佛陀一生
  world.querySelectorAll('.stn').forEach(g => { const t = g.querySelector('.no'); if (t) t.textContent = life.indexOf(g.dataset.k) + 1; });
  // 點號依你在平面圖排的順序，和平面圖、卡片一致
  const wl = [...world.querySelectorAll('.lb')], stns = [...world.querySelectorAll('.stn')], cts = [...world.querySelectorAll('.ct')], pts = { forEach: f => SITES.forEach(z => z.pts.forEach(f)) };
  let Wd = 0, Ht = 0; const st = { cx: 0, cy: 0, s: 1 }; const SMIN = 0.2, SMAX = 90000;
  const size = () => { const r = svg.getBoundingClientRect(); Wd = r.width || innerWidth; Ht = r.height || innerHeight; };
  // 全圖：右側留給按鈕，站名多半寫在站的右邊，右邊多留一些
  const fit = () => { const xs = A.st.map(s => s.x), ys = A.st.map(s => s.y), x0 = Math.min(...xs) - 70, x1 = Math.max(...xs) + 250, y0 = Math.min(...ys) - 70, y1 = Math.max(...ys) + 70;
    st.s = Math.min((Wd - 64) / (x1 - x0), (Ht - 150) / (y1 - y0)); st.cx = (x0 + x1) / 2 + 32 / st.s; st.cy = (y0 + y1) / 2 - 10 / st.s; };
  const level = s => (s < 14 ? 0 : s < 350 ? 1 : s < 3500 ? 2 : 3);
  // 一站的全部點放進畫面要多大；放大到它的三分之一就開始顯示這一站的寺區圖
  const siteFit = z => { const e = z.ext, w = Math.max(e[2] - e[0], 0.12) + 0.1, h = Math.max(e[3] - e[1], 0.12) + 0.1; return { cx: z.bx + (e[0] + e[2]) / 2, cy: z.by + (e[1] + e[3]) / 2, s: Math.min((Wd - 60) / w, (Ht - 190) / h, 6000) }; };
  const minS = z => (z.k === 'bodhgaya' ? 350 : Math.min(350, siteFit(z).s * 0.3));
  const nameOf = k => (stOf(k) || {}).name || '';
  const fk = () => plan.fs || 1;
  let lastS = 0, lastK = 0, lastOn = '', raf = 0;
  const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; apply(); }); };
  function apply() {
    if (!svg.isConnected) { cancelAnimationFrame(anim); return; }
    const s = st.s, ss = s / 1000, k = fk();
    world.setAttribute('transform', 'translate(' + (Wd / 2 - st.cx * s) + ' ' + (Ht / 2 - st.cy * s) + ') scale(' + s + ')');
    let near = null, nd = 1e9;
    const vr = Math.hypot(Wd, Ht) / s / 2;
    for (const z of SITES) { z.on = s >= minS(z) && Math.hypot(z.bx - st.cx, z.by - st.cy) < vr + (z.k === 'lumbini' ? 30 : 4); if (z.on) fill(z); z.g.setAttribute('transform', 'translate(' + (Wd / 2 + (z.bx - st.cx) * s) + ' ' + (Ht / 2 + (z.by - st.cy) * s) + ') scale(' + ss + ')'); z.g.style.display = z.on ? 'inline' : 'none';
      const d = Math.hypot(z.bx - st.cx, z.by - st.cy); if (d < nd) { nd = d; near = z; } }
    for (const g of stns) { const z = siteOf(g.dataset.k); g.style.display = z && z.on ? 'none' : ''; }
    const L = level(s); svg.setAttribute('class', 'L' + L + (s < 1.3 ? ' dense' : '') + (s >= 300 ? ' fine' : '') + (atlasDraw.nos ? ' nosurvey' : '') + (atlasDraw.nop ? ' nopts' : ''));
    const lvT = L === 0 ? '遠看・恆河平原' : near && near.on ? (L === 3 ? '細部・' : '寺區・') + nameOf(near.k) : '近看・' + (near && nd < 60 ? nameOf(near.k) + '一帶' : '恆河平原');
    const alv = document.getElementById('alv'); if (alv.textContent !== lvT) alv.textContent = lvT;
    document.getElementById('aosm').hidden = L < 1 && !SITES.some(z => z.on);
    const on = SITES.map(z => z.on ? 1 : 0).join(''); if (s === lastS && k === lastK && on === lastOn) return; lastS = s; lastK = k; lastOn = on;
    for (const t of wl) { const z = +t.dataset.s * k / s; t.setAttribute('font-size', z); t.setAttribute('stroke-width', z * 0.28); }
    for (const t of SITES.flatMap(z => z.on ? z.sl : [])) { const z = +t.dataset.s * k / ss; t.setAttribute('font-size', z); t.setAttribute('stroke-width', z * 0.28); }
    for (const g of stns) g.querySelector('.sh').setAttribute('r', 12 * Math.min(k, 1.2) / s);
    for (const c of cts) c.setAttribute('r', 2.6 / s);
    for (const g of SITES.flatMap(z => z.on ? z.pts : [])) { const r = 14 * Math.min(k, 1.2) / ss; g.querySelector('.pc').setAttribute('r', r); g.querySelector('.ph').setAttribute('r', r * 1.25); g.querySelector('.pn').setAttribute('font-size', r * 1.15); if (g.classList.contains('ap')) { const c = g.querySelector('.pc'); c.setAttribute('stroke-width', r * 0.18); c.setAttribute('stroke-dasharray', r * 0.5 + ' ' + r * 0.32); } }
    // 擠在一起的點合成一顆，標上號碼範圍；點一下會放大分開
    for (const z of SITES) { if (!z.on) continue; const v = z.pts.map(g => { const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform')), t = g.querySelector('.pn'); if (!g.dataset.n) g.dataset.n = t.textContent; return { g, x: +m[1] * ss, y: +m[2] * ss, n: +g.dataset.n }; }).sort((p, q) => p.n - q.n);
      const used = new Set(); for (const p of v) { if (used.has(p)) continue; const grp = v.filter(q => !used.has(q) && Math.hypot(q.x - p.x, q.y - p.y) < 24 * Math.min(k, 1.2)); grp.forEach(q => used.add(q));
        const t = p.g.querySelector('.pn'), ns = grp.map(q => q.n).sort((x, y) => x - y), r = 14 * Math.min(k, 1.2) / ss;
        if (grp.length > 1) { p.g.classList.add('grp'); t.textContent = ns.every((x, i) => !i || x === ns[i - 1] + 1) ? ns[0] + '–' + ns[ns.length - 1] : ns.join(','); t.setAttribute('font-size', r * (t.textContent.length > 3 ? 0.62 : 0.8)); p.g.querySelector('.pc').setAttribute('r', r * 1.15); }
        else { p.g.classList.remove('grp'); t.textContent = p.g.dataset.n; }
        p.g.style.display = ''; grp.slice(1).forEach(q => { q.g.style.display = 'none'; q.g.classList.remove('grp'); q.g.querySelector('.pn').textContent = q.g.dataset.n; }); } }
    const km = 90 / s, steps = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]; let d = steps[0]; for (const v of steps) if (v <= km) d = v;
    document.getElementById('ascb').style.width = d * s + 'px'; document.getElementById('asct').textContent = d >= 1 ? d + ' 公里' : Math.round(d * 1000) + ' 公尺';
  }
  const clampS = s => Math.max(SMIN, Math.min(SMAX, s));
  const zoomAt = (px, py, f, lazy) => { const s2 = clampS(st.s * f), wx = st.cx + (px - Wd / 2) / st.s, wy = st.cy + (py - Ht / 2) / st.s; st.s = s2; st.cx = wx - (px - Wd / 2) / s2; st.cy = wy - (py - Ht / 2) / s2; if (lazy) req(); else apply(); };
  let anim = 0;
  const flyTo = (cx, cy, s, ms = 1100) => {
    cancelAnimationFrame(anim); const a = { ...st }, t0 = performance.now(), l0 = Math.log(a.s), l1 = Math.log(clampS(s));
    const step = t => { if (!svg.isConnected) return; let k = Math.min(1, (t - t0) / ms); k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; const sv = Math.exp(l0 + (l1 - l0) * k);
      const w = Math.abs(l1 - l0) < 1e-6 ? k : (1 / a.s - 1 / sv) / (1 / a.s - 1 / Math.exp(l1)); const kk = isFinite(w) ? Math.min(1, Math.max(0, w)) : k;
      st.s = sv; st.cx = a.cx + (cx - a.cx) * kk; st.cy = a.cy + (cy - a.cy) * kk; apply(); if (k < 1) anim = requestAnimationFrame(step); };
    anim = requestAnimationFrame(step);
  };
  const toast = t => { const el = document.getElementById('atoast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (el.style.display = 'none'), 2600); };
  const card = html => { const c = document.getElementById('acard'); c.innerHTML = html; c.classList.toggle('open', !!html); };
  const openPt = (id, g) => {
    const k = g.closest('.site').dataset.k, z = siteOf(k), p = ptOf(k, id); if (!p) return; pts.forEach(x => x.classList.remove('sel')); g.classList.add('sel');
    const n = plan.st[k].order.indexOf(id) + 1, sc = z.src && z.src[id];
    card('<small>' + esc(nameOf(k)) + '・第 ' + n + ' 點</small><h3>' + esc(p.name) + '</h3><p>' + esc(p.summary) + '</p>' + (sc ? '<p class="ap' + (z.approx.includes(id) ? '' : ' ok') + '">' + esc(sc) + '</p>' : '') + '<div class="row2"><a class="btn fill" href="#pt/' + k + '/' + id + '">讀這一點 →</a><button class="btn" data-ax="1">收起來</button></div>');
  };
  const openSt = k => {
    const S = stOf(k); if (!S) return;
    const z = siteOf(k); if (z) { const f = k === 'bodhgaya' ? { cx: A.bx, cy: A.by, s: 2600 } : siteFit(z); flyTo(f.cx, f.cy, f.s);
      card(k === 'bodhgaya' ? '' : '<small>' + (life.indexOf(k) + 1) + '・' + esc(S.event) + '</small><h3>' + esc(S.name) + '</h3><p>點圖上的數字看每一點的位置依據。</p><div class="row2"><a class="btn fill" href="#map/' + k + '">到平面圖 →</a><button class="btn" data-ax="1">收起來</button></div>'); return; }
    card('<small>' + (life.indexOf(k) + 1) + '・' + esc(S.event) + '</small><h3>' + esc(S.name) + '</h3>' + (S.line ? '<p>' + esc(S.line) + '</p>' : '') + '<p class="ap">這一站還沒有放大圖，先看平面圖。</p><div class="row2"><a class="btn fill" href="#map/' + k + '">到平面圖 →</a><button class="btn" data-ax="1">收起來</button></div>');
  };
  const P = new Map(); let moved = 0, lastTap = 0, pinch = null, downT = 0;
  svg.addEventListener('pointerdown', e => { svg.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; downT = Date.now(); cancelAnimationFrame(anim); if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; } });
  svg.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; const p = P.get(e.pointerId), dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (P.size === 1) { st.cx -= dx / st.s; st.cy -= dy / st.s; moved += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; req(); }
    else if (P.size === 2 && pinch && pinch.d > 0) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = svg.getBoundingClientRect(); zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d / pinch.d, 1); pinch.d = d; moved += 99; } });
  const up = e => { if (!P.has(e.pointerId)) return; P.delete(e.pointerId); if (P.size < 2) pinch = null;
    if (P.size === 0 && moved < 8 && Date.now() - downT < 400) { const r = svg.getBoundingClientRect(), now = Date.now(); if (now - lastTap < 300) { zoomAt(e.clientX - r.left, e.clientY - r.top, 2.2); lastTap = 0; return; } lastTap = now; tap(e); } };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => { e.preventDefault(); const r = svg.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015), 1); }, { passive: false });
  // 點擊：找手指附近 30px 內最近的站或點（圓本身太小，手指不好點中）
  function tap(e) {
    const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, L = level(st.s), c = [];
    const sx = wx => Wd / 2 + (wx - st.cx) * st.s, sy = wy => Ht / 2 + (wy - st.cy) * st.s;
    if (!atlasDraw.nop) SITES.forEach(z => { if (z.on) z.pts.forEach(g => { if (g.style.display === 'none') return; const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform')); if (m) c.push({ g, pt: 1, x: sx(z.bx) + m[1] * st.s / 1000, y: sy(z.by) + m[2] * st.s / 1000 }); }); });
    stns.forEach(g => { const z = siteOf(g.dataset.k); if (z && z.on) return; c.push({ g, x: sx(+g.dataset.x), y: sy(+g.dataset.y) }); });
    c.forEach(o => (o.d = Math.hypot(o.x - x, o.y - y)));
    const near = c.filter(o => o.d < 30).sort((a, b) => a.d - b.d);
    if (near.length > 1 && near[0].pt && near[1].pt && Math.hypot(near[0].x - near[1].x, near[0].y - near[1].y) < 28) { zoomAt((near[0].x + near[1].x) / 2, (near[0].y + near[1].y) / 2, 3); return; }
    const o = near[0];
    if (o && o.pt && o.g.classList.contains('grp')) { zoomAt(o.x, o.y, 3); return; }
    if (o && o.pt) { openPt(+o.g.dataset.id, o.g); return; }
    if (o) { openSt(o.g.dataset.k); return; }
    card(''); pts.forEach(x => x.classList.remove('sel'));
  }
  box.addEventListener('click', e => { if (e.target.closest('[data-ax]')) { card(''); pts.forEach(x => x.classList.remove('sel')); } });
  document.getElementById('azi').onclick = () => zoomAt(Wd / 2, Ht / 2, 2);
  document.getElementById('azo').onclick = () => zoomAt(Wd / 2, Ht / 2, 0.5);
  document.getElementById('aza').onclick = () => { const a = { ...st }; fit(); const t = { ...st }; Object.assign(st, a); flyTo(t.cx, t.cy, t.s); };
  const tg = (id, key) => { const b = document.getElementById(id); b.classList.toggle('on', !atlasDraw[key]); b.onclick = () => { atlasDraw[key] = !atlasDraw[key]; b.classList.toggle('on', !atlasDraw[key]); apply(); }; };
  tg('atsv', 'nos'); tg('atpt', 'nop');
  size(); fit();
  const f = A.st.find(s => s.k === focus);
  const fz = siteOf(focus);
  if (focus === 'bodhgaya') { st.cx = A.bx; st.cy = A.by; st.s = 2600; }
  else if (fz) Object.assign(st, siteFit(fz));
  else if (f) { st.cx = f.x; st.cy = f.y; st.s = Math.max(st.s, 2.4); }
  apply();
  if (f && !fz) openSt(focus);
  svg.addEventListener('gesturestart', e => e.preventDefault());
  document.getElementById('atcr').onclick = () => card('<small>出處</small><h3>這張地圖的資料</h3><p>河流、國界、城市：Natural Earth（公有領域）。</p><p>菩提伽耶寺區：依 Alexander Cunningham 1892 年《Mahabodhi》附圖 Plate XVIII 描繪（公有領域）。</p><p>菩提伽耶大塔中心、阿尼密沙塔、寶屋、目支鄰陀龍王池、今日正門、今日寺區範圍，寺區周邊的建築、圍牆、道路、步道、綠地，伽耶一帶的尼連禪河與帕古河河床、池塘、主要道路、鐵路、聚落，牧羊女塔、毘濕奴足跡寺、前正覺山；其他七站的寺區與周邊（建築、道路、水池、河流、林地）和大部分點位：© OpenStreetMap contributors，依 ODbL 1.0 授權（<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a>），資料在 2026 年 12 月下載；把它畫成地圖的程式放在 GitHub 的 tools/mapgen。</p><p>各點的依據寫在點的卡片裡。虛線圈的點是約略位置；找不到可靠位置的點（拘尸那羅的須跋、舍衛城的提婆達多陷地獄處、毘舍離的庵羅女園）地圖上不標。幾個點擠在一起時會合成一顆，標「1–4」這樣的號碼，點一下就放大分開。</p><p class="ap">1892 年的圖和今天的地圖有幾公尺的差，菩提樹照舊圖畫。</p><div class="row2"><button class="btn" data-ax="1">收起來</button></div>');
  // 轉向時：看全圖的，重新排滿；已經放大的，中心點不動
  onresize = () => { if (!document.getElementById('asvg')) { onresize = null; return; }
    const a = { ...st }, same = () => Math.abs(st.s / a.s - 1) < 0.01 && Math.abs(st.cx - a.cx) * a.s < 2 && Math.abs(st.cy - a.cy) * a.s < 2;
    const auto = [fit].concat(SITES.filter(z => z.k !== 'bodhgaya').map(z => () => Object.assign(st, siteFit(z)))).find(f => { f(); return same(); });
    Object.assign(st, a); size(); if (auto) auto(); apply(); };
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
  ['themes', '法義主題表', '一站一個主題'],
  ['theme_points', '法義要點表', '每站的法義要點'],
  ['practice', '現場三件事', '觀想、誦念、自問'],
  ['readings', '延伸閱讀表', '每站的書單'],
  ['doctrine_map', '教理地圖', '哪個教理在哪一站'],
  ['trip_days', '行程表', '一天一列'],
  ['trip_spots', '行程景點表', '每天的景點，對到點表'],
  ['videos', '影片表', '線上朝聖影集'],
  ['help', '欄位說明', '每個欄位是什麼意思'],
];
const tblName = t => (TBL.find(x => x[0] === t) || [t, t])[1];
const LONG = new Set(['html', 'text', 'summary', 'intro', 'map_note', 'cite_html', 'note', 'meaning', 'quote', 'quote_cite', 'teach']);
function editMsg(s, bad) { const e = document.getElementById('emsg'); if (e) { e.textContent = s; e.style.color = bad ? '#a2331f' : '#2f5b4a'; } }
async function afterChange(msg) { const ok = await saveLocal(); readTables(); editMsg(ok ? msg : '改好了，但這支手機存不下來（可能是無痕模式）。請現在就到「改」頁下載資料庫檔，不然關掉就不見了。', !ok); }

function viewEdit(t, rid) {
  if (t === 'sql') return viewSql();
  if (t && TBL.some(x => x[0] === t) && HAS.has(t)) return rid ? editRow(t, rid) : editList(t);
  let h = '<div class="hd"><span>印度朝聖</span><small>改・資料庫</small></div><h1>改資料</h1><p class="sub">這個工具的內容都在一個資料庫檔裡。點一張表就能看、改、新增。改的東西先存在這支手機。</p>';
  h += '<div class="ord">' + TBL.filter(x => HAS.has(x[0])).map(([k, n, d]) => '<div class="row st"><a class="stl" href="#edit/' + k + '"><span class="nm">' + n + '<small>' + k + '・' + d + '・' + rows('select count(*) c from ' + k)[0].c + ' 列</small></span></a></div>').join('') + '</div>';
  if (TBL.some(x => !HAS.has(x[0]))) h += '<p class="foot">這支手機上的資料庫是舊版，還沒有法義、書單等新表。要看新內容，請按畫面下方的「資料更新」，或到這頁丟掉手機上的修改。</p>';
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
  ['每一站的書單有幾本', "select s.name, r.kind, count(*) 本數\nfrom readings r join stations s on s.key = r.station\ngroup by s.key, r.kind order by s.life_order;"],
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
  const h = `<div class="hd"><span>印度朝聖</span><small>說明</small></div><h1>怎麼改資料</h1>
<section class="blk"><h2><i>一</i>資料庫長什麼樣子</h2>
<p>所有內容都在 <b>data/pilgrim.db</b> 這一個檔裡，裡面有幾張表，用「代號」串起來：</p>
<ul><li><b>站表</b> stations：8 站，代號如 lumbini</li><li><b>點表</b> points：每站的點，用「站代號＋第幾點」認</li><li><b>書目表</b> sources：一本書一列，代號如 T2087</li><li><b>段落表</b> passages＋<b>段落文字表</b> passage_lines：一段原文，代號如 P001</li><li><b>對應表</b> passage_links：哪一段對到哪一點</li><li><b>段落內容表</b> sections：每點的佛、法、僧、現場</li><li><b>照片表</b> photos：圖檔放在 img 資料夾</li><li><b>法義主題表</b> themes＋<b>法義要點表</b> theme_points：每站一個主題</li><li><b>現場三件事</b> practice、<b>延伸閱讀表</b> readings、<b>教理地圖</b> doctrine_map</li><li><b>行程表</b> trip_days＋<b>行程景點表</b> trip_spots、<b>影片表</b> videos</li></ul>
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
  document.body.classList.remove('atlas-on');
  if (v === 'map') viewMap(a);
  else if (v === 'pt') viewPoint(a, b);
  else if (v === 'prep') viewPrep(a, b);
  else if (v === 'atlas') viewAtlas(a);
  else if (v === 'edit') viewEdit(a, b);
  else if (v === 'help') viewHelp();
  else viewHome();
}
document.addEventListener('click', e => {
  const j = e.target.closest('[data-jump]');
  if (j) { e.preventDefault(); freshNav = false; const t = document.getElementById(j.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth' }); return; }
  const b = e.target.closest('button'); if (!b) return;
  const y = scrollY;
  if (b.dataset.sun) { plan.sun = !plan.sun; savePlan(); applyRS(); return; }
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
/* 手機轉向：版面寬度變了，畫面最上面那一段文字要留在原處，才不會找不到剛才讀到哪裡 */
let topEl = null, topY = 0, lastW = innerWidth, turning = 0;
function markTop() {
  if (turning) return;
  const r = document.getElementById('root'), b = r.getBoundingClientRect(); topEl = null;
  if (scrollY < 5) return;
  for (let y = 12; y < innerHeight / 2 && !topEl; y += 16) { const e = document.elementFromPoint(b.left + b.width / 2, y); if (e && e !== r && r.contains(e)) topEl = e; }
  // 一整段很長時，記住讀到這一段的百分之幾
  if (topEl) { const t = topEl.getBoundingClientRect(); topY = t.height && t.top < 0 ? -t.top / t.height : 0; }
}
let markT = 0;
addEventListener('scroll', () => { if (!/\/new$/.test(curHash)) SCR[curHash] = scrollY; clearTimeout(markT); markT = setTimeout(markTop, 120); }, { passive: true });
addEventListener('resize', () => {
  if (innerWidth === lastW) return; // 只有高度變（鍵盤、網址列）不處理
  lastW = innerWidth; placeCrop(); clearTimeout(markT); clearTimeout(turning);
  const el = topEl && topEl.isConnected ? topEl : null, keep = () => { if (el) { const t = el.getBoundingClientRect(); scrollTo(0, scrollY + t.top + t.height * topY - (topY ? 0 : 12)); } };
  keep(); turning = setTimeout(() => { keep(); turning = 0; markTop(); }, 250);
});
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
const APPV = '2026.12.31a', DBTAG = 'pilgrim_db_tag', DBDATE = 'pilgrim_db_date';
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
