// Render every route and check page text against the database (layer 1: 網頁和資料庫一致).
const fs=require('fs'),path=require('path');const {JSDOM}=require('jsdom');const initSql=require('sql.js');
const ROOT=require('path').resolve(process.argv[2]||'.');
const html=fs.readFileSync(ROOT+'/index.html','utf8').replace(/<script src=[^>]+><\/script>/g,'');
const dom=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window;
w.initSqlJs=o=>initSql({locateFile:f=>require.resolve('sql.js/dist/'+f)});
w.fetch=async u=>{const p=path.join(ROOT,String(u).replace('http://localhost/','').split('?')[0]);const b=fs.readFileSync(p);return {ok:true,headers:{get:()=>null},json:async()=>JSON.parse(b),arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}};
w.scrollTo=()=>{};w.indexedDB=require('fake-indexeddb').indexedDB;w.alert=m=>console.log('ALERT',m);w.confirm=()=>true;w.Element.prototype.scrollTo=()=>{};w.console=console;w.URL.createObjectURL=()=>'blob:x';w.URL.revokeObjectURL=()=>{};
w.eval(fs.readFileSync(ROOT+'/app.js','utf8'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let fail=0;const F=(...a)=>{fail++;console.log('FAIL',...a)};
(async()=>{
 await sleep(1500);
 const SQL=await initSql({locateFile:f=>require.resolve('sql.js/dist/'+f)});const db=new SQL.Database(fs.readFileSync(ROOT+'/data/pilgrim.db'));
 const q=(s,p=[])=>{const st=db.prepare(s);st.bind(p);const r=[];while(st.step())r.push(st.getAsObject());st.free();return r};
 const root=()=>w.document.getElementById('root');
 const go=async h=>{w.location.hash=h;await sleep(60);};
 const bad=/找不到段落|undefined|NaN|\[object|&lt;br|<br>(?=[^<]*<\/p>)|&lt;\/?(cite|div|a)\b/;
 const routes=['#','#prep','#prep/book','#edit','#edit/sql','#help'];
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
 root().querySelectorAll('.pn,.card,.item').forEach(()=>{});
 for(const x of q('select station,point,key,html from sections')){const o=(x.html.match(/<div\b/g)||[]).length,c=(x.html.match(/<\/div>/g)||[]).length;if(o!==c)F('unbalanced div',x.station,x.point,x.key,o,c);}
 for(const t of ['stations','points','sections','sources','passages','passage_lines','passage_sources','passage_links','photos','help']){await go('#edit/'+t);if(!/table|tr|li/.test(root().innerHTML))F('edit list',t);}
 // every button/link on each main page gets a click (no exception)
 let clicks=0;w.addEventListener('error',e=>F('js error',e.message));
 for(const h of ['#','#map/bodhgaya','#pt/bodhgaya/1','#prep','#prep/book','#help']){await go(h);for(const b of [...root().querySelectorAll('button,[data-jump],.seg a,[data-g],[data-f]')]){try{b.click();clicks++;await sleep(5);}catch(e){F('click',h,e.message)}}}
 console.log('routes',routes.length,'points',q('select count(*) n from points')[0].n,'clicks',clicks,'FAILS',fail);
 process.exit(fail?1:0);
})();
