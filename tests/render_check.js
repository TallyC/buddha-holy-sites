// Render every route and check page text against the database (layer 1: 網頁和資料庫一致).
const fs=require('fs'),path=require('path');const {JSDOM}=require('jsdom');const initSql=require('sql.js');
const ROOT=require('path').resolve(process.argv[2]||'.');
const html=fs.readFileSync(ROOT+'/index.html','utf8').replace(/<script src=[^>]+><\/script>/g,'');
const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
w.initSqlJs=o=>initSql({locateFile:f=>require.resolve('sql.js/dist/'+f)});
w.fetch=async u=>{const p=path.join(ROOT,String(u).replace('http://localhost/','').split('?')[0]);const b=fs.readFileSync(p);return {ok:true,headers:{get:()=>null},json:async()=>JSON.parse(b),arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}};
w.scrollTo=()=>{};w.indexedDB=require('fake-indexeddb').indexedDB;w.alert=m=>console.log('ALERT',m);w.confirm=()=>true;w.Element.prototype.scrollTo=()=>{};w.Element.prototype.scrollIntoView=()=>{};w.console=console;w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};
w.eval(fs.readFileSync(ROOT+'/app.js','utf8'));w.eval(fs.readFileSync(ROOT+'/atlas.js','utf8'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let fail=0;const F=(...a)=>{fail++;console.log('FAIL',...a)};w.addEventListener('error',e=>F('js error',e.message));
(async()=>{
 await sleep(1500);
 const SQL=await initSql({locateFile:f=>require.resolve('sql.js/dist/'+f)});const db=new SQL.Database(fs.readFileSync(ROOT+'/data/pilgrim.db'));
 const q=(s,p=[])=>{const st=db.prepare(s);st.bind(p);const r=[];while(st.step())r.push(st.getAsObject());st.free();return r};
 const root=()=>w.document.getElementById('root');
 const go=async h=>{w.location.hash=h;await sleep(60);};
 const bad=/找不到段落|undefined|NaN|\[object|&lt;br|<br>(?=[^<]*<\/p>)|&lt;\/?(cite|div|a)\b/;
 const routes=['#','#prep','#prep/book','#prep/dharma','#prep/dharma/sarnath','#prep/trip','#prep/trip/6','#atlas','#atlas/bodhgaya','#atlas/rajgir','#edit','#edit/sql','#help'];
 q('select key from stations').forEach(s=>routes.push('#map/'+s.key));
 for(const h of routes){await go(h);const ih=root().innerHTML;if(ih.length<200)F('short page',h);const m=ih.match(bad);if(m)F('suspicious',h,ih.slice(Math.max(0,m.index-60),m.index+60));}
 for(const p of q('select station,id from points')){
   await go('#pt/'+p.station+'/'+p.id);const r=root();const ih=r.innerHTML;
   const m=ih.match(bad);if(m)F('suspicious',p.station,p.id,ih.slice(Math.max(0,m.index-60),m.index+60));
   const ids=q("select html from sections where station=? and point=? and key='scripture'",[p.station,p.id]).map(x=>[...x.html.matchAll(/data-id="(P\d+)"/g)].map(y=>y[1])).flat();
   const txt=r.textContent.replace(/\s/g,'');
   for(const id of ids){const ls=q('select text from passage_lines where passage=? order by sort',[id]);if(!ls.length)F('empty passage',id,p.station,p.id);
     ls.forEach(l=>{if(!txt.includes(l.text.replace(/\s/g,'')))F('line not shown',id,p.station,p.id,l.text.slice(0,20))});}
   const ns=r.querySelectorAll('.scr.full .vs').length;if(ids.length&&!ns)F('no verses shown',p.station,p.id);
 }
 // 每張卡片都完整：備課頁每一點都有自己的「讀過了」勾選；段落 html 的 div 要成對
 await go('#prep');const nPts=q('select count(*) n from points')[0].n;const cb=root().querySelectorAll('input[data-r]').length;if(cb!==nPts)F('prep checkboxes',cb,'of',nPts);
 for(const x of q('select station,point,key,html from sections')){const o=(x.html.match(/<div\b/g)||[]).length,c=(x.html.match(/<\/div>/g)||[]).length;if(o!==c)F('unbalanced div',x.station,x.point,x.key,o,c);}
 // 併入的內容都要出現：法義頁有每個主題、要點、引句、書單、教理地圖、名號經全偈；站頁有名號經那一句與現場三件事；總覽有每站一句
 const norm=x=>String(x).replace(/\s/g,'');
 await go('#prep/dharma');{const t=norm(root().textContent);
  for(const x of q('select title,intro,quote,quote_cite from themes'))for(const v of Object.values(x))if(v&&!t.includes(norm(v)))F('dharma missing',String(v).slice(0,20));
  for(const x of q('select head,text from theme_points'))if(!t.includes(norm(x.head))||!t.includes(norm(x.text)))F('theme point missing',x.head);
  for(const x of q('select title,ref,note from readings'))for(const v of Object.values(x))if(v&&!t.includes(norm(v)))F('reading missing',String(v).slice(0,20));
  for(const x of q('select topic,note from doctrine_map'))if(!t.includes(norm(x.topic)))F('dmap missing',x.topic);
  for(const x of q("select text from passage_lines where passage='P055'"))if(!t.includes(norm(x.text)))F('P055 line missing',x.text);
  if(!root().querySelector('.ft4')||!root().querySelector('svg.ftw'))F('four truths diagram missing');
  for(const x of q('select teach from stations'))if(x.teach&&!t.includes(norm(x.teach)))F('teach missing',x.teach.slice(0,20));}
 // 行程頁：每天、每個景點、每支影片都要出現，連結要對到點表
 if(q("select name from sqlite_master where name='trip_days'").length){await go('#');const cl=x=>{const b=root().querySelector('button[data-a="'+x+'"]');b.click()};cl('mine');await sleep(60);const got=[...root().querySelectorAll('.row.st a')].map(a=>a.getAttribute('href').slice(5)).join();const want=[...new Set(q('select station from trip_days where station is not null order by day').map(r=>r.station))].join();if(got!==want)F('my trip order',got,want);cl('life');await sleep(60);}
 await go('#prep/trip');{const t=norm(root().textContent);for(const x of q('select route,note,wear from trip_days'))for(const v of Object.values(x))if(v&&!t.includes(norm(v)))F('trip day missing',v.slice(0,20));
  for(const x of q('select name,note,station,point from trip_spots')){if(!t.includes(norm(x.name))||(x.note&&!t.includes(norm(x.note))))F('trip spot missing',x.name);if(x.station&&!root().querySelector('a[href="#pt/'+x.station+'/'+x.point+'"]'))F('trip link missing',x.name);}
  for(const x of q('select title,url from videos'))if(!root().querySelector('a[href="'+x.url+'"]'))F('video missing',x.title);}
 for(const s of q('select key,verse_no,line from stations')){await go('#map/'+s.key);const t=norm(root().textContent);
  const vl=q("select text from passage_lines where passage='P055' and sort=?",[s.verse_no])[0];if(!vl||!t.includes(norm(vl.text).replace(/[；。]$/,'')))F('verse line missing',s.key);
  for(const p of q('select text from practice where station=?',[s.key]))if(!t.includes(norm(p.text)))F('practice missing',s.key,p.text.slice(0,15));
  if(!root().querySelector('a[href="#prep/dharma/'+s.key+'"]'))F('dharma link missing',s.key);}
 await go('#');{const t=norm(root().textContent);for(const s of q('select line from stations'))if(!t.includes(norm(s.line)))F('line missing',s.line);
  if(!root().querySelector('#dep'))F('countdown missing');await sleep(50);if(!root().querySelector('.atl-mini'))F('mini map missing');}
 await go('#atlas');await sleep(50);{const sv=w.document.getElementById('asvg');if(!sv)F('atlas svg missing');else{if(sv.querySelectorAll('.stn').length!==8)F('atlas stations',sv.querySelectorAll('.stn').length);if(!/^L0/.test(sv.getAttribute('class')))F('atlas level',sv.getAttribute('class'));}}
 await go('#atlas/bodhgaya');await sleep(50);{const sv=w.document.getElementById('asvg');if(!sv||!/^L2/.test(sv.getAttribute('class')))F('atlas bodhgaya level',sv&&sv.getAttribute('class'));
  const ids=[...w.document.querySelectorAll('#as .pt')].map(g=>+g.dataset.id).sort((a,b)=>a-b);const want=q("select id from points where station='bodhgaya' order by id").map(r=>r.id);if(String(ids)!==String(want))F('atlas points',ids,want);}
 // 每一點的出處清單要各自不同（防止整站被同一份蓋掉）
 for(const st of q("select key from stations").map(r=>r.key)){const n=q("select count(distinct html) d,count(*) c from sections where station=? and key='src'",[st])[0];if(n.c>2&&n.d<n.c-1)F('src overwritten',st,n.d,n.c);
  const s2=q("select count(distinct html) d,count(*) c from sections where station=? and key='story'",[st])[0];if(s2.c>2&&s2.d<s2.c-1)F('story overwritten',st,s2.d,s2.c);}
 await go('#atlas/lumbini');await sleep(30);if(!w.document.querySelector('#as-lumbini .pt.grp'))F('atlas cluster missing');
 // 其他七站：放大到該站時寺區圖要出現，點數＝資料庫的點扣掉地圖上不標的點
 for(const k of Object.keys(w.ATLAS.sites||{})){await go('#atlas/'+k);await sleep(30);const g=w.document.getElementById('as-'+k);if(!g){F('atlas site missing',k);continue;}
  if(g.style.display!=='inline')F('atlas site hidden',k,g.style.display);
  const sk=w.ATLAS.sites[k].src,ids=[...g.querySelectorAll('.pt')].map(x=>+x.dataset.id).sort((a,b)=>a-b),want=q("select id from points where station=? order by id",[k]).map(r=>r.id).filter(i=>sk[i]!==null);
  if(String(ids)!==String(want))F('atlas site points',k,ids,want);
  const nm=q("select name from stations where key=?",[k])[0].name;if(!w.document.getElementById('alv').textContent.includes(nm))F('atlas level name',k,w.document.getElementById('alv').textContent);}
 await go('#');if(w.document.body.classList.contains('atlas-on'))F('atlas-on not cleared');
 for(const t of ['stations','points','sections','sources','passages','passage_lines','passage_sources','passage_links','photos','help','themes','theme_points','practice','readings','doctrine_map','trip_days','trip_spots','videos']){await go('#edit/'+t);if(!/table|tr|li/.test(root().innerHTML))F('edit list',t);}
 // every button/link on each main page gets a click (no exception)
 let clicks=0;
 for(const h of ['#','#map/bodhgaya','#pt/bodhgaya/1','#prep','#prep/book','#prep/dharma','#prep/trip','#atlas','#help']){await go(h);for(const b of [...root().querySelectorAll('button,[data-jump],.seg a,[data-g],[data-f]')]){try{b.click();clicks++;await sleep(5);}catch(e){F('click',h,e.message)}}}
 // 舊資料庫（手機上改過、還沒有新表）也要能開每一頁，不能丟例外
 if(process.env.OLD_DB){const b=fs.readFileSync(process.env.OLD_DB);await new Promise(ok=>{const r=w.indexedDB.open('buddha_pilgrim',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{const tx=r.result.transaction('kv','readwrite');tx.objectStore('kv').put(new Uint8Array(b),'db');tx.oncomplete=ok;}});
  await w.eval('openDb().then(readTables)');await sleep(300);const before=fail;await go('#x');await go('#prep/trip');if(!root().textContent.includes('資料庫是舊版'))F('old db not loaded');
  for(const h of ['#','#map/bodhgaya','#map/sankasya','#pt/bodhgaya/1','#prep','#prep/book','#prep/dharma','#prep/dharma/sarnath','#prep/trip','#prep/trip/6','#atlas','#atlas/rajgir','#edit','#edit/themes','#edit/stations','#help']){await go(h);await sleep(30);if(root().innerHTML.length<100)F('old db short page',h);}
  console.log('old db round',fail-before?'FAILED':'ok');}
 console.log('routes',routes.length,'points',q('select count(*) n from points')[0].n,'clicks',clicks,'FAILS',fail);
 process.exit(fail?1:0);
})();
