const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
const p=await ctx.newPage();
const mock=fs.readFileSync(__dirname+'/mock.js','utf8');
await p.route('**/js/supabaseClient.js',r=>r.fulfill({contentType:'text/javascript',body:mock}));
await p.route('**/*supabase.co/**',r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
p.on('pageerror',e=>console.log('ERR',e.message));
p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,150))});
await p.goto('http://localhost:8765/index.html?app');
await p.waitForTimeout(2500);
const close=async()=>{await p.evaluate(()=>{document.getElementById('modal-close-btn')?.click();document.getElementById('seasonal-decor')?.remove();document.querySelectorAll('.camp').forEach(e=>e.remove())})};
await close();await p.waitForTimeout(500);
for(const t of ['home','mood','calendar','shop','profile','notes','shelf']){
 await p.evaluate(t=>document.querySelector('.nav-btn[data-tab='+t+']').click(),t);await p.waitForTimeout(1200);await close();
 await p.screenshot({path:__dirname+'/tab-'+t+'.png'});}

await p.evaluate(()=>document.querySelector('.nav-btn[data-tab=home]').click());await p.waitForTimeout(1200);await close();
for(const [txt,name] of [['Marcar saudade','sheet-saudade'],['Mudar meu humor','sheet-humor']]){
 await p.evaluate(t=>{[...document.querySelectorAll('button')].find(b=>b.textContent.includes(t))?.click()},txt);
 await p.waitForTimeout(900);await p.screenshot({path:__dirname+'/'+name+'.png'});
 await p.evaluate(()=>document.getElementById('modal-close-btn')?.click());await p.waitForTimeout(400);
 await p.evaluate(()=>document.querySelector('.nav-btn[data-tab=home]').click());await p.waitForTimeout(600);await close();}
await b.close()})();