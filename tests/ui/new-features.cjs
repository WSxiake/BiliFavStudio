const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),root=path.resolve(__dirname,'../..');
const srv=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://x').pathname).replace(/^\/static\//,'/bilifav/web/'),f=path.resolve(root,'.'+name);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();let data=fs.readFileSync(f);if(f.endsWith(path.join('web','app.js')))data=Buffer.from(data.toString().replace('  boot();','  window.T={S,go,tutClose,tutOpen,tutGo};\n  boot();'));res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(f)]||'application/octet-stream');res.end(data)}catch{res.writeHead(404).end()}});
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});try{
 const c=await browser.newContext();await c.addInitScript({path:path.join(__dirname,'fixture.cjs')});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(`http://127.0.0.1:${srv.address().port}/bilifav/web/index.html`);await p.waitForFunction(()=>T.S.account&&T.S.folders.length);
 await p.evaluate(()=>{T.tutClose(false);document.querySelector('#welcome').style.display='none';const old=fetch,json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});window.writeCalls=[];window.fetch=(url,opts={})=>{const u=String(url);if(u.includes('/api/update/check'))return Promise.resolve(json({ok:true,current:'1.13.0',version:'v1.14',available:true,can_install:true}));if(u.includes('/api/update/releases'))return Promise.resolve(json({ok:true,releases:[{version:'v1.14',available:true,can_install:true,current:false,downgrade:false,notes:'新的功能'},{version:'v1.1',available:false,can_install:true,current:false,downgrade:true,notes:'旧的功能'}]}));if(u.includes('/api/import/sources?kind=later'))return Promise.resolve(json({ok:true,total:2,items:[{avid:10,title:'猫猫',upper:'小明',duration:30},{avid:11,title:'狗狗',upper:'小红',duration:60}]}));if(u.includes('/api/up/search'))return Promise.resolve(json({ok:true,users:[{mid:123,name:'测试UP'}]}));if(u.includes('/api/up/folders'))return Promise.resolve(json({ok:true,folders:[]}));if(u.includes('/api/watchlater/remove')||u.includes('/api/copy/start')){writeCalls.push({url:u,body:JSON.parse(opts.body)});return Promise.resolve(json({ok:true}));}return old(url,opts);};});
 await p.evaluate(()=>document.querySelector('#update-check').click());await p.locator('#update-badge:not(.hidden)').waitFor();await p.locator('#version-updates').click();await p.locator('.release-row').first().waitFor();assert.equal(await p.locator('.release-row').count(),2);assert.ok((await p.locator('.release-list').textContent()).includes('新的功能'));await p.locator('input[value="v1.1"]').check();assert.equal(await p.locator('input[value="v1.1"]').isChecked(),true);await p.locator('#modal-cancel').click(); await p.evaluate(()=>{document.querySelectorAll('#history-panel,#keys-panel,#data-panel,#about-panel').forEach(x=>x.classList.remove('open'));T.tutOpen('menu',true);for(let i=0;i<6;i++)T.tutGo(1);});assert.equal(await p.locator('#history-panel').evaluate(el=>el.classList.contains('open')),true);assert.equal(await p.locator('#tut-h').textContent(),'查看任务记录');for(const [id,title] of [['keys-panel','查看和修改快捷键'],['data-panel','查看本机数据'],['about-panel','关于与软件更新']]){await p.evaluate(()=>T.tutGo(1));assert.equal(await p.locator('#'+id).evaluate(el=>el.classList.contains('open')),true);assert.equal(await p.locator('#tut-h').textContent(),title);}await p.evaluate(()=>T.tutClose(false));for(const id of ['history-panel','keys-panel','data-panel','about-panel'])assert.equal(await p.locator('#'+id).evaluate(el=>el.classList.contains('open')),false); assert.equal(await p.locator('#top-version').textContent(),'v1.13');assert.equal(await p.locator('#about-panel .panel-expanded').isVisible(),false);await p.locator('#about-panel .panel-h').click();assert.equal(await p.locator('#about-panel .panel-expanded').isVisible(),true);await p.locator('#fav-drawer-open').click();await p.locator('#watchlater-open').click();await p.locator('[data-later-aid="10"]').waitFor();assert.equal(await p.locator('#watchlater-list .watchlater-card').count(),2);await p.locator('#fav-list [data-fav="9527"]').click();await p.waitForFunction(()=>!document.querySelector('[data-page=sort]').classList.contains('later-active'));await p.locator('#watchlater-open').click();await p.locator('[data-later-aid="10"]').waitFor();await p.locator('#watchlater-filter').fill('小明');assert.equal(await p.locator('[data-later-aid]').count(),1);await p.locator('#watchlater-select').click();await p.locator('#watchlater-remove').click();await p.locator('#modal-ok').click();await p.waitForFunction(()=>writeCalls.length===1);assert.deepEqual(await p.evaluate(()=>writeCalls[0].body.aids),[10]);
 await p.locator('#taskpop.show').waitFor();await p.evaluate(()=>{document.querySelector('#taskpop').classList.remove('show');T.go('copy');});await p.locator('#up-input').fill('123');await p.locator('#up-btn').click();await p.locator('[data-up-submissions="123"]').click();assert.equal(await p.evaluate(()=>T.S.copy.source.kind),'up');assert.equal(await p.locator('#copy-opt-type').isDisabled(),true);await p.evaluate(() => {
   const original = fetch;
   window.folderReads = [];
   window.fetch = async (url, options) => {
     const path = new URL(url, location.href);
     if (path.pathname !== '/api/folder/items' || !path.searchParams.has('segment')) return original(url, options);
     folderReads.push(Object.fromEntries(path.searchParams));
     const item = id => ({key: id + ':2', avid: id, title: '视频 ' + id, duration: 60});
     const partial = folderReads.length === 1;
     return new Response(JSON.stringify({ok: true, partial, folder: {media_id: 9527, count: 2}, items: partial ? [item(1)] : [item(1), item(2)]}));
   };
   T.go('menu');
 });
 await p.locator('#data-panel > .panel-h').click();
 await p.locator('#folder-read-settings').click();
 await p.locator('#folder-read-interval').fill('2');
 await p.locator('#folder-read-pages').fill('3');
 await p.locator('#modal-ok').click();
 if (!await p.locator('#fav-drawer.show').count()) await p.locator('#fav-drawer-open').click();
 await p.locator('#fav-list [data-fav="9527"]').click();
 await p.locator('[data-read-next]').waitFor();
 assert.equal(await p.locator('#sort-list .card').count(), 1);
 await p.locator('#sort-mode').click();
 assert.equal(await p.evaluate(() => T.S.sort.editing), false);
 assert.deepEqual(await p.evaluate(() => folderReads.map(x => [x.pages, x.interval])), [['3','2']]);
 await p.locator('[data-read-next]').click();
 await p.waitForFunction(() => !T.S.sort.loading);
 assert.equal(await p.locator('#sort-list .card').count(), 2);
 assert.deepEqual(errors,[]);console.log('PASS watch-later filter and selected removal; UP submissions source');
}finally{await browser.close();srv.close();}})().catch(e=>{console.error(e);srv.close();process.exitCode=1});
