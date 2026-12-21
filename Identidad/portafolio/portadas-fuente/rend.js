const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:2200,height:2700}});
await p.goto('file://'+__dirname+'/portadas.html');await p.waitForLoadState('networkidle');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
for(const id of ['fm','ft','hz','mc']) await (await p.$('#'+id)).screenshot({path:__dirname+'/out-'+id+'.png'});
await p.screenshot({path:__dirname+'/todas.png',fullPage:true});await b.close();})();
