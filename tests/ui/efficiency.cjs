const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');fs.mkdirSync(path.join(root,'.perf/shots'),{recursive:true});
const server=http.createServer((req,res)=>{try{const f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/static\//,'/bilifav/web/'));if(!f.startsWith(root+path.sep))return res.writeHead(403).end();let body=fs.readFileSync(f);if(f.endsWith(path.join('web','app.js')))body=Buffer.from(body.toString().replace('  boot();','  window.T={get virtual(){return sortVirtual},get drag(){return dragState},PREFS,S,openDetail,closeDetail,queueUiSave,flushUiSave,renderSortList,renderBoxPanel,toggleBoxPanel,toggleFavDrawer,setPage,setPageSize,localSnapshot,decodeLocalHistory,pickRange,pickedLinks,visibleSequence,setMulti,undoSort,redoSort,serializeDraftJob,go,loadSortFolder,tutClose,setSortMode,createTag,saveDraftNow,openFolderSettings,saveFolderEdit,pushHistory,updateSortStats,pollTask};\n  boot();'));res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[path.extname(f)]||'application/octet-stream');res.end(body)}catch{res.writeHead(404).end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const b=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});try{
 const context=await b.newContext({viewport:{width:1440,height:900}});
 await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.fulfill({contentType:'text/html;charset=utf-8',body:'mock external video page'}));
 await context.addInitScript({path:path.join(__dirname,'fixture.cjs')});
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${server.address().port}/bilifav/web/index.html`);await p.waitForFunction(()=>T.S.account&&T.S.folders.length);
 await p.evaluate(()=>{
  T.tutClose(false);document.querySelector('#welcome').style.display='none';T.go('sort');
  window.items=Array.from({length:6},(_,i)=>({key:(i+1)+':2',avid:i+1,title:'视频'+i,upper:'UP',type:2,duration:60}));
  T.S.folders=[{media_id:9527,title:'夹一',count:6},{media_id:9528,title:'夹二',count:6}];
  window.cache={};window.drafts={};window.reads=[];window.cacheReads=[];window.draftWrites=0;window.mineReads=0;window.renameCalls=0;
  const base=fetch,json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
  window.fetch=async(url,opts)=>{const u=String(url),q=new URL(u,location.href).searchParams,mid=Number(q.get('media_id'));
   if(u.includes('/api/folder/cache')){cacheReads.push(mid);return json(cache[mid]?{ok:true,hit:true,...cache[mid]}:{ok:true,hit:false})}
   if(u.includes('/api/folder/items')){reads.push(mid);if(window.holdRead===mid)await new Promise(r=>window.releaseRead=r);else await new Promise(r=>setTimeout(r,300));const folder=T.S.folders.find(f=>f.media_id===mid)||{media_id:mid,title:'夹'+mid,count:6};cache[mid]={folder,items,fetched_at:Math.floor(Date.now()/1000),age:0};return json({ok:true,folder,items});}
   if(u.includes('/api/draft/save')){draftWrites++;const x=JSON.parse(opts.body);drafts[x.media_id]={draft:x.draft,saved_at:'test'};return json({ok:true})}
   if(u.includes('/api/draft/load'))return json({ok:true,draft:drafts[mid]||null});
   if(u.includes('/api/draft/clear')){delete drafts[JSON.parse(opts.body).media_id];return json({ok:true})}
   if(u.includes('/api/folders/mine')){mineReads++;throw Error('must not refresh whole list for rename')}
   if(u.includes('/api/sort/apply'))return json({ok:true});
   if(u.includes('/api/task/status')&&window.staleTask)return json({ok:true,state:'failed',busy:false,kind:'sort',seq:50,events:[],extra:{},result:{ok:false,reason:'stale',message:'模拟线上基线变化，没有写入'}});
   if(u.includes('/api/folder/edit')){renameCalls++;window.renameBody=JSON.parse(opts.body);if(window.holdRename)await new Promise(r=>window.releaseRename=r);if(window.failRename)return json({ok:false,error:'模拟保存失败'});const folder={...T.S.folders.find(f=>f.media_id===renameBody.media_id),...renameBody};if(cache[renameBody.media_id])cache[renameBody.media_id].folder=folder;return json({ok:true,folder})}
   if(u.includes('/api/open-browser')||u.includes('/api/open-external'))return json({ok:false,error:'模拟系统无法启动浏览器'});
   return base(url,opts);
  };
 });

 await p.evaluate(async()=>{await T.loadSortFolder(9527);T.setSortMode(true);T.toggleFavDrawer(false);T.toggleBoxPanel(false);window.fixtureLarge=Array.from({length:5000},(_,i)=>({key:'v:'+i,avid:i+1,type:2,title:(i%300===0?'special ':'测试视频 ')+i,upper:'UP'+i%10,duration:60,bvid:'BVfake'+i}));const s=T.S.sort;s.items=fixtureLarge;s.extra=[];s.deleted=new Set();s.locked=new Set();s.order=s.items.map(x=>x.key);s.original=s.order.slice();s.pageSize=0;s.page=1;s.filter='';s.filterScope='folder';s.stack=[];s.redo=[];T.S.tags=[];T.S.itemTags=new Map();T.renderSortList();T.updateSortStats();document.querySelector('#sort-loading-hint')?.remove();});await p.waitForTimeout(300);
 const geometry=await p.locator('#sort-list').evaluate(el=>({height:el.clientHeight,scroll:el.scrollHeight,width:el.clientWidth,cards:el.querySelectorAll('.card').length}));console.log('GEOMETRY',geometry);assert.ok(geometry.height>150);assert.ok(geometry.cards<150);assert.ok(geometry.scroll>geometry.height*10);
 for (const width of [1000,1440]) {
  await p.setViewportSize({width,height:900});await p.waitForTimeout(120);await p.locator('#sort-list').evaluate(el=>el.scrollTop=el.scrollHeight);await p.waitForTimeout(100);
  const last=await p.locator('#sort-list .card[data-key="v:4999"]').boundingBox(),grid=await p.locator('#sort-list').boundingBox();assert.ok(last.y+last.height/2>=grid.y&&last.y+last.height/2<=grid.y+grid.height);assert.ok((await p.locator('#sort-list .card').count())<150);
  await p.locator('#sort-list').evaluate(el=>el.scrollTop=0);await p.waitForTimeout(100);
 }
 await p.screenshot({path:path.join(root,'.perf/shots/virtual-grid-5000.png')});
 await p.evaluate(()=>T.setMulti(true));await p.locator('#sort-select-all').click();assert.equal(await p.evaluate(()=>T.S.sort.picked.size),5000);assert.equal(await p.evaluate(()=>T.pickedLinks().length),5000);
 await p.locator('#sort-list').evaluate(el=>el.scrollTop=el.scrollHeight);await p.waitForTimeout(120);assert.equal(await p.locator('#sort-list .card[data-key="v:4999"] .cnum').innerText(),'5000');assert.equal(await p.locator('#sort-list .card[data-key="v:4999"]').evaluate(el=>el.classList.contains('picked')),true);
 await p.evaluate(()=>{T.S.sort.picked.clear();T.pickRange('v:0','v:4999',false)});assert.equal(await p.evaluate(()=>T.S.sort.picked.size),5000);await p.evaluate(()=>T.pickRange('v:100','v:4900',true));assert.equal(await p.evaluate(()=>T.S.sort.picked.size),199);
 await p.evaluate(()=>{T.S.sort.filter='special';T.renderSortList();T.updateSortStats()});assert.equal(await p.locator('#sort-list .card').count(),17);assert.match(await p.locator('[data-duration="scope"]').innerText(),/17 条/);
 await p.evaluate(()=>{T.S.sort.filter='';T.setMulti(false);T.renderSortList();document.querySelector('#sort-list').scrollTop=0});await p.waitForTimeout(100);
 // Actual HTML5 dragging while a large list recycles rows.
 const source=await p.locator('#sort-list .card[data-key="v:0"]').boundingBox();await p.mouse.move(source.x+source.width/2,source.y+20);await p.mouse.down();await p.mouse.move(source.x+source.width/2+18,source.y+24,{steps:5});await p.waitForTimeout(320);
 let area=await p.locator('#sort-list').boundingBox();await p.mouse.move(area.x+area.width/2,area.y+area.height-12,{steps:12});await p.mouse.move(area.x+area.width/2+2,area.y+area.height-13);await p.waitForTimeout(80);await p.mouse.move(area.x+area.width/2+3,area.y+area.height-14);await p.waitForTimeout(450);assert.ok(await p.locator('#sort-list').evaluate(el=>el.scrollTop)>100);assert.equal(await p.locator('#sort-list .card[data-key="v:0"]').count(),1);
 await p.mouse.move(area.x+area.width/2,area.y+area.height/2,{steps:1});await p.mouse.move(area.x+area.width/2+2,area.y+area.height/2+1);await p.waitForFunction(()=>T.drag?.scrollDir===0);await p.waitForTimeout(50);
 const landing=await p.evaluate(()=>{const grid=document.querySelector('#sort-list'),r=grid.getBoundingClientRect(),el=[...grid.querySelectorAll('.card')].find(el=>{const c=el.getBoundingClientRect();return el.dataset.key!=='v:0'&&c.top+c.height/2>r.top+56&&c.top+c.height/2<r.bottom-56}),c=el.getBoundingClientRect();return {x:c.left+c.width/2,y:c.top+c.height/2,key:el.dataset.key,index:T.S.sort.order.indexOf(el.dataset.key)}});
 await p.mouse.move(landing.x,landing.y,{steps:8});await p.mouse.move(landing.x+2,landing.y+1);await p.waitForFunction(key=>document.querySelector('#sort-list .card.swap-target')?.dataset.key===key,landing.key);await p.waitForTimeout(60);await p.mouse.up();await p.waitForTimeout(150);assert.equal(await p.evaluate(i=>T.S.sort.order[i],landing.index),'v:0');assert.equal(await p.evaluate(()=>T.S.sort.order[0]),landing.key);assert.equal(await p.evaluate(()=>T.drag?.key??null),null);await p.evaluate(()=>T.undoSort());assert.equal(await p.evaluate(()=>T.S.sort.order[0]),'v:0');
 console.log('PASS virtual list bounds, last item, full-result select/export, offscreen Shift range, filter and native scroll-drag/undo');
 await p.evaluate(() => {
   const s = T.S.sort, grid = document.querySelector('#sort-list');
   window.fullGridFixture = {items: s.items, order: s.order, original: s.original, stack: s.stack, redo: s.redo};
   s.items = s.items.slice(0, 120);
   s.order = s.items.map(it => it.key);
   s.original = s.order.slice();
   s.stack = []; s.redo = [];
   T.setMulti(true); s.picked.add('v:0'); s.picked.add('v:1');
   T.renderSortList();
   grid.scrollTop = 0;
   const source = grid.querySelector('[data-key="v:0"]');
   const box = grid.getBoundingClientRect();
   const transfer = new DataTransfer();
   source.dispatchEvent(new DragEvent('dragstart', {bubbles: true, cancelable: true, dataTransfer: transfer}));
   window.dropAtEdge = () => {
     const point = {clientX: box.left + box.width / 2, clientY: box.bottom - 15,
       bubbles: true, cancelable: true, dataTransfer: transfer};
     grid.dispatchEvent(new DragEvent('drop', point));
     // The old card was removed during the drop, so its event can't reach the grid.
     source.dispatchEvent(new DragEvent('dragend', {bubbles: true, dataTransfer: transfer}));
     return {oldCardRemoved: !source.isConnected, scrollTop: grid.scrollTop};
   };
   grid.dispatchEvent(new DragEvent('dragover', {clientX: box.left + box.width / 2, clientY: box.bottom - 15,
     bubbles: true, cancelable: true, dataTransfer: transfer}));
 });
 await p.waitForFunction(() => document.querySelector('#sort-list').scrollTop > 60);
 const released = await p.evaluate(() => dropAtEdge());
 assert.equal(released.oldCardRemoved, true);
 await p.waitForTimeout(160);
 assert.equal(await p.locator('#sort-list').evaluate(el => el.scrollTop), released.scrollTop);
 assert.equal(await p.evaluate(() => T.drag?.key ?? null), null);
 await p.evaluate(() => { Object.assign(T.S.sort, fullGridFixture); T.setMulti(false); T.renderSortList(); });
 // Directory node identity and lock updates.
 await p.evaluate(()=>{T.S.sort.pageSize=1;T.S.sort.page=1;T.renderSortList();T.toggleBoxPanel(true);window.firstPageNode=document.querySelector('#boxpanel-grid [data-boxpage="1"]');T.setPage(120);});assert.equal(await p.evaluate(()=>firstPageNode===document.querySelector('#boxpanel-grid [data-boxpage="1"]')),true);await p.evaluate(()=>{T.S.sort.locked.add(100);T.renderBoxPanel()});assert.equal(await p.locator('#boxpanel-grid [data-boxpage="100"]').evaluate(el=>el.classList.contains('locked')),true);assert.equal(await p.evaluate(()=>firstPageNode===document.querySelector('#boxpanel-grid [data-boxpage="1"]')),true);
 console.log('PASS directory page change preserves nodes; changed lock updates only its cell');
 // All requests here are fake; verify debounce, cancellation and supplied metadata.
 await p.evaluate(()=>{const base=fetch;window.detailCalls=[];window.fetch=async(url,opts)=>{if(String(url).includes('/api/video/info')||String(url).includes('/api/video/tags')){detailCalls.push(String(url));return new Response(JSON.stringify({ok:true,tags:['模拟标签'],owner:{mid:1,name:'模拟 UP'}}),{headers:{'Content-Type':'application/json'}})}return base(url,opts)};for(let i=0;i<20;i++)T.openDetail('v:'+i)});await p.waitForTimeout(320);assert.equal(await p.evaluate(()=>detailCalls.length),2);assert.ok((await p.evaluate(()=>detailCalls)).every(x=>x.includes('BVfake19')));
 await p.evaluate(()=>{detailCalls=[];T.openDetail('v:21');T.closeDetail()});await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>detailCalls.length),0);
 await p.evaluate(()=>{fixtureLarge[22].upper_info={name:'本地UP',face:'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>',mid:2};T.openDetail('v:22')});await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>detailCalls.filter(x=>x.includes('/info')).length),0);assert.equal(await p.evaluate(()=>detailCalls.length),1);await p.evaluate(()=>T.closeDetail());console.log('PASS rapid detail selection emits two calls for final item, close cancels pending, supplied owner avoids request');
 // Only changed preferences are sent; writes are serialized and failures retain pending values.
 await p.evaluate(async()=>{await T.flushUiSave();window.prefCalls=[];window.prefStore={old:'kept'};window.prefActive=0;window.prefMax=0;const base=fetch;window.fetch=async(url,opts)=>{if(String(url).includes('/api/prefs/ui-patch')){const body=JSON.parse(opts.body);prefCalls.push(body.ui);prefActive++;prefMax=Math.max(prefMax,prefActive);if(window.prefHold){window.prefHold=false;await new Promise(r=>window.releasePref=r)}prefActive--;if(window.prefFail)return new Response(JSON.stringify({ok:false,error:'模拟失败'}));Object.assign(prefStore,body.ui);return new Response(JSON.stringify({ok:true}))}return base(url,opts)};T.PREFS.ui.hugeUnrelated='X'.repeat(1000000);T.queueUiSave('bilifav.boxW','470');await T.flushUiSave()});assert.deepEqual(await p.evaluate(()=>Object.keys(prefCalls[0])),['bilifav.boxW']);
 await p.evaluate(()=>{prefHold=true;T.queueUiSave('a','1');window.saveA=T.flushUiSave()});await p.waitForFunction(()=>window.releasePref);await p.evaluate(()=>{T.queueUiSave('a','2');T.queueUiSave('b','3');window.saveB=T.flushUiSave();releasePref()});await p.evaluate(async()=>{await Promise.all([saveA,saveB])});assert.equal(await p.evaluate(()=>prefMax),1);assert.equal(await p.evaluate(()=>prefStore.a),'2');
 await p.evaluate(async()=>{prefFail=true;T.queueUiSave('retry','old');await T.flushUiSave();T.queueUiSave('retry','new');prefFail=false;await T.flushUiSave()});assert.equal(await p.evaluate(()=>prefStore.retry),'new');assert.equal(await p.evaluate(()=>prefStore.old),'kept');console.log('PASS incremental settings exclude unrelated data, serialize in order, retain failures and newest retry values');
 // Worker and synchronous codec produce equivalent durable snapshots.
 await p.evaluate(()=>{T.S.sort.stack=[];T.S.sort.redo=[];T.S.sort.order=T.S.sort.original.slice();for(let i=0;i<60;i++){T.pushHistory();const o=T.S.sort.order;[o[i],o[i+1]]=[o[i+1],o[i]]}T.updateSortStats()});
 await p.evaluate(async()=>{await T.saveDraftNow();window.savedBefore=drafts[9527].draft;});assert.equal(await p.evaluate(()=>savedBefore.history.undo.length),60);await p.evaluate(()=>{T.S.sort.stack=[];T.decodeLocalHistory(savedBefore.history)});assert.equal(await p.evaluate(()=>T.S.sort.stack.length),60);
 const workerTimes=await p.evaluate(async()=>{const job={media_id:9527,title:'mock',snapshot:T.localSnapshot(),original:T.S.sort.original.slice(),undo:T.S.sort.stack.slice(),redo:[]};const expected=BiliFavDraftCodec.serialize(job);let ticks=0;const timer=setInterval(()=>ticks++,1);const start=performance.now();const actual=await T.serializeDraftJob(job);const firstMs=performance.now()-start;const t=performance.now();const again=await T.serializeDraftJob(job);clearInterval(timer);return{equal:actual===expected&&again===expected,firstMs,warmMs:performance.now()-t,ticks}});assert.equal(workerTimes.equal,true);assert.ok(workerTimes.ticks>0);console.log('PASS worker codec/save/history roundtrip and warm snapshots',JSON.stringify(workerTimes));fs.writeFileSync(path.join(root,'.perf/five-worker-result.json'),JSON.stringify(workerTimes,null,2));
 await context.route('**/draft-worker.js',route=>route.abort());await p.reload();await p.waitForFunction(()=>T.S.account);await p.evaluate(async()=>{const base=fetch;window.fetch=async(url,opts)=>{if(String(url).includes('/api/draft/save')){window.fallbackDraft=JSON.parse(opts.body).draft;return new Response(JSON.stringify({ok:true}))}return base(url,opts)};T.tutClose(false);T.go('sort');await T.loadSortFolder(9527);T.setSortMode(true);T.pushHistory();T.S.sort.order.reverse();await T.saveDraftNow()});assert.deepEqual(await p.evaluate(()=>fallbackDraft.order),await p.evaluate(()=>T.S.sort.order));console.log('PASS unavailable worker falls back and preserves saved order');
 assert.deepEqual(errors,[]);await p.screenshot({path:path.join(root,'.perf/shots/five-efficiency.png')});
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
