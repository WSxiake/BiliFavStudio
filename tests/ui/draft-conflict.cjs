const fs = require('node:fs'), http = require('node:http'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
const server = http.createServer((req,res) => {
  try {
    const name = decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/static\//,'/bilifav/web/');
    const file = path.resolve(root, '.' + name);
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    let body = fs.readFileSync(file);
    if (file.endsWith(path.join('web','app.js'))) body = Buffer.from(body.toString().replace('  boot();','  window.TestApp={S,loadSortFolder};\n  boot();'));
    res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[path.extname(file)] || 'application/octet-stream');
    res.end(body);
  } catch (_) { res.writeHead(404).end(); }
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 try {
  const context=await browser.newContext();
  await context.addInitScript({path:path.join(__dirname,'fixture.cjs')});
  const page=await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/bilifav/web/index.html`);
  await page.waitForFunction(()=>TestApp.S.account && TestApp.S.folders.length);
  await page.evaluate(()=>{
   window.calls=[];window.archiveFails=false;
   const old=window.fetch, json=x=>new Response(JSON.stringify(x),{headers:{'Content-Type':'application/json'}});
   window.fetch=(url,opts)=>{
    const u=String(url);
    if(u.includes('/api/draft/load')) return Promise.resolve(json({ok:true,draft:{draft:{original:['99:2'],order:['99:2'],extra:[]}}}));
    if(u.includes('/api/draft/archive')) {calls.push('archive');return Promise.resolve(json(archiveFails?{ok:false,error:'disk failure'}:{ok:true,path:'backup.json'}));}
    if(u.includes('/api/draft/clear')) {calls.push('clear');return Promise.resolve(json({ok:true}));}
    return old(url,opts);
   };
  });
  await page.evaluate(()=>TestApp.loadSortFolder(9527,true));
  assert.deepEqual(await page.evaluate(()=>calls),['archive']);
  assert.equal(await page.evaluate(()=>TestApp.S.sort.loading),false);
  await page.evaluate(()=>{calls=[];archiveFails=true;return TestApp.loadSortFolder(9527,true)});
  assert.deepEqual(await page.evaluate(()=>calls),['archive']);
  assert.equal(await page.evaluate(()=>TestApp.S.sort.loading),true);
  assert.match(await page.locator('#sort-list').innerText(),/备份失败/);
  console.log('PASS conflicting draft is archived, never cleared; archive failure blocks editing');
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
