const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const inject='  window.T={S,loadSortFolder,openDetail,closeDetail,flushUiSave,renderSortList,updateDurationSummary,updateSortStats,openPartsDialog,getTut:()=>tutState};\n  boot();';
const server=http.createServer((req,res)=>{try{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/static\//,'/bilifav/web/');const f=path.resolve(root,'.'+name);if(!f.startsWith(root+path.sep))return res.writeHead(403).end();let data=fs.readFileSync(f);if(f.endsWith(path.join('web','app.js')))data=Buffer.from(data.toString().replace('  boot();',inject));res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[path.extname(f)]||'application/octet-stream');res.end(data)}catch{res.writeHead(404).end()}});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});try{
 const context=await browser.newContext();await context.addInitScript({path:path.join(__dirname,'fixture.cjs')});const p=await context.newPage();
 const durOf=key=>p.locator(`#sort-list .card[data-key="${key}"] .dur`).innerText();
 const scope=()=>p.locator('[data-duration="scope"]').innerText();
 const waitRows=()=>p.locator('#part-dialog-body [data-part-cid]').first().waitFor();
 const waitClosed=()=>p.waitForFunction(()=>!document.querySelector('#modal-mask').classList.contains('show'));
 const openDialog=async key=>{await p.locator(`#sort-list .card[data-key="${key}"]`).click({button:'right'});await p.locator('#ctx-menu [data-part-config]').click();};
 await p.goto(`http://127.0.0.1:${server.address().port}/bilifav/web/index.html`);await p.waitForFunction(()=>T.S.account&&T.S.folders.length);
 if (await p.locator('#welcome.show').count()) {await p.locator('#wc-go').click();await p.waitForFunction(()=>!document.querySelector('#welcome').classList.contains('show'));}
 await p.locator('.navitem[data-page="sort"]').click();
 await p.evaluate(()=>{const old=fetch,json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});window.partReads=0;window.savedPrefs={};window.partsDefault=[{cid:11,page:1,title:'第一集',duration:30},{cid:12,page:2,title:'第二集',duration:90}];window.partsFor={};window.partsDelay={};window.fetch=(url,opts)=>{const u=String(url);if(u.includes('/api/video/parts')){partReads++;const bv=new URL(u,location.href).searchParams.get('bvid');const payload=window.partsFor[bv]||{ok:true,parts:window.partsDefault};const delay=window.partsDelay[bv]||0;if(delay)return new Promise(r=>setTimeout(()=>r(json(payload)),delay));return Promise.resolve(json(payload))}if(u.includes('/api/prefs/ui-patch')){Object.assign(savedPrefs,JSON.parse(opts.body).ui||{})}return old(url,opts)}});
 await p.evaluate(async()=>{await T.loadSortFolder(9527,true);T.S.sort.items[0].bvid='BV1234567890'});
 assert.equal(await p.evaluate(()=>partReads),0);
 // 右键本身不读分 P；点菜单项才读，而且只读这一个视频。
 await p.locator('#sort-list .card[data-key="1:2"]').click({button:'right'});assert.equal(await p.evaluate(()=>partReads),0);
 await p.locator('#ctx-menu [data-part-config]').click();await waitRows();assert.equal(await p.evaluate(()=>partReads),1);
 assert.equal(await p.locator('[data-part-cid="11"]').isChecked(),true);assert.equal(await p.locator('[data-part-cid="12"]').isChecked(),false);
 assert.match(await p.locator('#part-sum').innerText(),/已选 1 \/ 2 P · 0:30/);
 await p.locator('#part-save').click();await waitClosed();
 assert.match(await durOf('1:2'),/0:30/);assert.match(await durOf('1:2'),/1P/);
 assert.match(await scope(),/全部 6 条 · 5:30/);
 await p.evaluate(()=>T.openDetail('1:2'));assert.equal(await p.locator('#dt-stat-duration').innerText(),'0:30');assert.match(await p.locator('#dt-part-count').innerText(),/已统计 1 \/ 2 P/);await p.evaluate(()=>T.closeDetail());
 // 再开一次走缓存，不再发请求。
 await openDialog('1:2');await waitRows();assert.equal(await p.evaluate(()=>partReads),1);assert.equal(await p.locator('[data-part-cid="11"]').isChecked(),true);assert.equal(await p.locator('[data-part-cid="12"]').isChecked(),false);await p.locator('#part-close').click();await waitClosed();
 // 筛选只算命中的视频；撤销不倒退分 P 选择；账号 / 收藏夹切换不串数据。
 await p.locator('#sort-filter').fill('Fixture 2');await p.waitForFunction(()=>document.querySelector('[data-duration="scope"]')?.textContent.includes('1 条'));assert.match(await scope(),/1 条 · 1:00/);
 await p.locator('#sort-filter').fill('');await p.waitForFunction(()=>document.querySelector('[data-duration="scope"]')?.textContent.includes('6 条'));assert.match(await scope(),/6 条 · 5:30/);
 await p.locator('#sort-mode').click();await p.locator('#sort-list .card[data-key="1:2"]').hover();await p.locator('#sort-list .card[data-key="1:2"] [data-cact="delete"]').click();await p.locator('#sort-undo').click();assert.match(await durOf('1:2'),/0:30/);
 await p.evaluate(()=>{T.S.account.mid=2;T.renderSortList()});assert.match(await durOf('1:2'),/1:00/);assert.doesNotMatch(await durOf('1:2'),/1P/);
 await p.evaluate(()=>{T.S.account.mid=1;T.S.sort.folder.media_id=8888;T.renderSortList()});assert.match(await durOf('1:2'),/1:00/);
 await p.evaluate(()=>{T.S.sort.folder.media_id=9527;T.renderSortList()});assert.match(await durOf('1:2'),/0:30/);
 await p.locator('#sort-mode').click();await p.waitForFunction(()=>!T.S.sort.editing);
 // 分 P 时长变化 → 待确认；恢复后自动解除；保存后按新时长算。
 await p.evaluate(()=>{window.partsDefault=[{cid:11,page:1,title:'第一集',duration:40},{cid:12,page:2,title:'第二集',duration:90}]});
 await openDialog('1:2');await waitRows();await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body')?.textContent.includes('已选分 P 的列表或时长已变化'));
 assert.match(await durOf('1:2'),/待确认/);assert.match(await scope(),/5:00/);assert.match(await scope(),/1 条时长未知/);
 await p.locator('#part-save').click();await waitClosed();assert.match(await durOf('1:2'),/0:40/);assert.match(await scope(),/5:40/);
 await p.evaluate(()=>{window.partsDefault=[{cid:11,page:1,title:'第一集',duration:30},{cid:12,page:2,title:'第二集',duration:90}]});
 await openDialog('1:2');await waitRows();await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body')?.textContent.includes('已选分 P 的列表或时长已变化'));
 await p.evaluate(()=>{window.partsDefault=[{cid:11,page:1,title:'第一集',duration:40},{cid:12,page:2,title:'第二集',duration:90}]});
 await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body [data-part-cid="12"]'));assert.doesNotMatch(await p.locator('#part-dialog-body').innerText(),/已选分 P 的列表或时长已变化/);assert.match(await durOf('1:2'),/0:40/);
 // 选中的 P 暂时消失 → 待确认；恢复读取后自动解除。
 await p.evaluate(()=>{window.partsDefault=[{cid:99,page:1,title:'换了一集',duration:50}]});await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body')?.textContent.includes('已选分 P 的列表或时长已变化'));assert.match(await durOf('1:2'),/待确认/);
 await p.evaluate(()=>{window.partsDefault=[{cid:11,page:1,title:'第一集',duration:40},{cid:12,page:2,title:'第二集',duration:90}]});await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body [data-part-cid="12"]'));assert.doesNotMatch(await p.locator('#part-dialog-body').innerText(),/已选分 P 的列表或时长已变化/);assert.match(await durOf('1:2'),/0:40/);
 // 恢复默认 = 只统计第 1 P。
 await p.evaluate(()=>{window.partsDefault=[{cid:11,page:1,title:'第一集',duration:30},{cid:12,page:2,title:'第二集',duration:90}]});await p.locator('#part-refresh').click();await p.waitForFunction(()=>document.querySelector('#part-dialog-body')?.textContent.includes('已选分 P 的列表或时长已变化'));await p.locator('#part-default').click();await waitClosed();assert.match(await durOf('1:2'),/0:30/);assert.match(await durOf('1:2'),/1P/);assert.match(await scope(),/5:30/);
 // 空选择与全选。
 await openDialog('1:2');await waitRows();await p.locator('[data-part-cid="11"]').uncheck();await p.locator('#part-save').click();await waitClosed();assert.match(await durOf('1:2'),/0:00/);assert.match(await durOf('1:2'),/0P/);assert.match(await scope(),/5:00/);
 await openDialog('1:2');await waitRows();await p.locator('[data-part-cid="11"]').check();await p.locator('[data-part-cid="12"]').check();await p.locator('#part-save').click();await waitClosed();assert.match(await durOf('1:2'),/2:00/);assert.match(await durOf('1:2'),/2P/);assert.match(await scope(),/7:00/);
 // 取不到分 P：明确报错，不猜，也不改已有时长。
 await p.evaluate(()=>{T.S.sort.items[1].bvid='BV2234567890';window.partsFor['BV2234567890']={ok:false,error:'B 站没有返回分 P 信息'}});
 await openDialog('2:2');await p.locator('#part-dialog-body').getByText('无法取得分 P 信息').waitFor();assert.match(await p.locator('#part-dialog-body').innerText(),/多 P 视频时长显示未知/);assert.equal(await p.locator('#part-save').isDisabled(),true);assert.match(await durOf('2:2'),/1:00/);assert.doesNotMatch(await durOf('2:2'),/1P/);assert.match(await scope(),/7:00/);await p.locator('#part-close').click();await waitClosed();
 // 并发：慢视频后返回，不能盖掉后打开的快视频。
 await p.evaluate(()=>{T.S.sort.items[1].bvid='BV3333333333';T.S.sort.items[2].bvid='BV4444444444';window.partsFor['BV3333333333']={ok:true,parts:[{cid:301,page:1,title:'慢-第一P',duration:10}]};window.partsFor['BV4444444444']={ok:true,parts:[{cid:401,page:1,title:'快-第一P',duration:20}]};window.partsDelay['BV3333333333']=300;T.openPartsDialog('2:2');T.openPartsDialog('3:2')});
 await p.waitForTimeout(500);const body=await p.locator('#part-dialog-body').innerText();assert.match(body,/快-第一P/);assert.doesNotMatch(body,/慢-第一P/);await p.locator('#part-close').click();await waitClosed();
 // 同一视频连开两次，只发一个请求。
 await p.evaluate(()=>{T.S.sort.items[3].bvid='BV5555555555';window.partsFor['BV5555555555']={ok:true,parts:[{cid:501,page:1,title:'去重',duration:25}]};window.partsDelay['BV5555555555']=250;window.dedupeBefore=partReads;T.openPartsDialog('4:2');T.openPartsDialog('4:2')});
 await p.waitForTimeout(450);assert.equal(await p.evaluate(()=>partReads-dedupeBefore),1);assert.match(await p.locator('#part-dialog-body').innerText(),/去重/);await p.locator('#part-close').click();await waitClosed();
 // 保存的设置跨重载保留，且不触发分 P 请求。
 await p.evaluate(()=>T.flushUiSave());const saved=await p.evaluate(()=>savedPrefs);assert.match(saved['bilifav.partSelections'],/"total":2/);await p.evaluate(s=>localStorage.setItem('testSavedPrefs',JSON.stringify(s)),saved);
 await context.addInitScript(()=>{const old=fetch;window.fetch=(url,opts)=>String(url).endsWith('/api/prefs')?Promise.resolve(new Response(JSON.stringify({ok:true,prefs:{ui:JSON.parse(localStorage.getItem('testSavedPrefs')||'{}')}}),{headers:{'Content-Type':'application/json'}})):old(url,opts)});
 await p.reload();await p.waitForFunction(()=>T.S.account&&T.S.folders.length);if(await p.locator('#welcome.show').count()){await p.locator('#wc-go').click()}await p.locator('.navitem[data-page="sort"]').click();await p.evaluate(()=>{const old=fetch;window.partReads=0;window.fetch=(url,opts)=>{if(String(url).includes('/api/video/parts'))partReads++;return old(url,opts)}});await p.evaluate(async()=>{await T.loadSortFolder(9527,true);T.S.sort.items[0].bvid='BV1234567890'});
 assert.equal(await p.evaluate(()=>partReads),0);assert.match(await durOf('1:2'),/2:00/);assert.match(await durOf('1:2'),/2P/);assert.match(await scope(),/7:00/);
 // 教程：先高亮右键菜单项，点开后把高亮接到分 P 弹窗，而不是提示「先关闭窗口」。
 await p.locator('[data-tut-open="duration"]').click();await p.waitForFunction(()=>document.querySelector('#tut-card').classList.contains('show'));
 for(let i=0;i<3;i++)await p.locator('#tut-next').click();
 assert.equal(await p.evaluate(()=>T.getTut().steps[T.getTut().idx][2].id),'partDuration');
 await p.locator('#sort-list .card[data-key="1:2"]').click({button:'right'});await p.waitForFunction(()=>T.getTut()?.target?.dataset?.partConfig==='1');assert.match(await p.locator('#tut-p').innerText(),/默认只统计第 1 P/);
 await p.locator('#ctx-menu [data-part-config]').click();await p.waitForFunction(()=>T.getTut()?.target?.id==='part-dialog-body');assert.match(await p.locator('#tut-h').innerText(),/选择参与统计的分 P/);
 await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#tut-card').classList.contains('show'));await p.locator('#part-close').click();await p.waitForFunction(()=>!document.querySelector('#modal-mask').classList.contains('show'));
 // 压力：500 张卡片 + 统计，不应触发任何分 P 请求。
 await p.evaluate(()=>{partReads=0});
 const elapsed=await p.evaluate(()=>{const items=Array.from({length:500},(_,i)=>({key:`${1000+i}:2`,avid:1000+i,type:2,title:`Stress ${i}`,upper:'U',duration:60,parts:1,play:0,cover:'',invalid:false,fav_time:0}));const order=items.map(it=>it.key);T.S.sort.items=items;T.S.sort.extra=[];T.S.sort.order=order;T.S.sort.original=order.slice();const t0=performance.now();T.renderSortList();T.updateSortStats();T.updateDurationSummary();return performance.now()-t0});
 assert.ok(elapsed<5000,`500 张卡片渲染耗时 ${Math.round(elapsed)}ms`);assert.match(await scope(),/500 条 · 8:20:00/);assert.equal(await p.evaluate(()=>partReads),0);
 // 旧版保存格式（没有 total 字段）仍按原来的 cids / seconds 继续统计。
 const legacyContext=await browser.newContext();
 await legacyContext.addInitScript({path:path.join(__dirname,'fixture.cjs')});
 await legacyContext.addInitScript(()=>{const old=fetch,json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});const prefs={ui:{'bilifav.partSelections':JSON.stringify({'1:9527:1:2':{cids:[11,12],lengths:[[11,30],[12,90]],seconds:120}})}};window.fetch=(url,opts)=>{const u=String(url);if(u.includes('/api/video/parts'))return Promise.resolve(json({ok:true,parts:[{cid:11,page:1,title:'第一集',duration:30},{cid:12,page:2,title:'第二集',duration:90}]}));if(u.endsWith('/api/prefs'))return Promise.resolve(json({ok:true,prefs}));return old(url,opts)}});
 const lp=await legacyContext.newPage();await lp.goto(`http://127.0.0.1:${server.address().port}/bilifav/web/index.html`);await lp.waitForFunction(()=>window.T&&T.S.account&&T.S.folders.length);
 if(await lp.locator('#welcome.show').count())await lp.locator('#wc-go').click();await lp.locator('.navitem[data-page="sort"]').click();await lp.evaluate(async()=>{await T.loadSortFolder(9527,true);T.S.sort.items[0].bvid='BV1234567890'});
 assert.match(await lp.locator('#sort-list .card[data-key="1:2"] .dur').innerText(),/2:00/);assert.match(await lp.locator('#sort-list .card[data-key="1:2"] .dur').innerText(),/2P/);assert.match(await lp.locator('[data-duration="scope"]').innerText(),/7:00/);
 await lp.locator('#sort-list .card[data-key="1:2"]').click({button:'right'});assert.match(await lp.locator('#ctx-menu [data-part-config]').innerText(),/2P/);await lp.locator('#ctx-menu [data-part-config]').click();await lp.locator('#part-dialog-body [data-part-cid]').first().waitFor();assert.equal(await lp.locator('[data-part-cid="11"]').isChecked(),true);assert.equal(await lp.locator('[data-part-cid="12"]').isChecked(),true);assert.doesNotMatch(await lp.locator('#part-dialog-body').innerText(),/默认只统计第 1 P/);
 await legacyContext.close();
 console.log('PASS on-demand parts dialog, default P1, card badge, filter/undo/isolation, stale/error states, concurrency and 500-card stress');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
