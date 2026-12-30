const { chromium } = require(process.env.HOPPIN_QA_PLAYWRIGHT || 'playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');
const ROOT = path.resolve(process.argv[2] || 'dist');
const OUT = path.resolve(process.argv[3] || 'docs/qa/comprehensive/web');
fs.mkdirSync(OUT,{recursive:true});
const ORIGIN = 'http://hoppin-qa.invalid';
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.css':'text/css'};
const file = p => fs.existsSync(p) && fs.statSync(p).isFile();
function resolve(url) {
 let route = decodeURIComponent(new URL(url).pathname);
 let p = path.join(ROOT, route);
 if(route.startsWith('/trail/') && route.split('/').length===3 && route!='/trail/new' && !file(p)) p=path.join(ROOT,'trail/[id].html');
 else if(route.startsWith('/user/') && route.split('/').length===3 && !file(p)) p=path.join(ROOT,'user/[slug].html');
 if(file(p)) return p;
 if(file(p+'.html')) return p+'.html';
 if(file(path.join(p,'index.html'))) return path.join(p,'index.html');
 return null;
}
async function screenshot(page,name) { await page.screenshot({path:path.join(OUT,name+'.png'),animations:'disabled'}); }
async function visible(locator) {await locator.last().waitFor({state:'visible',timeout:20000});}
async function clickText(page,text) {await page.getByText(text,{exact:true}).first().click();}
(async()=>{
const browser = await chromium.launch({headless:true,...(process.env.HOPPIN_QA_CHROME ? {executablePath:process.env.HOPPIN_QA_CHROME} : {}),args:['--disable-background-networking','--no-proxy-server']});
const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:process.env.HOPPIN_QA_COLOR_SCHEME||'dark',deviceScaleFactor:1});
const external=new Set(), pageErrors=[];
await context.route('**/*', async r=>{
 const u=r.request().url();
 if(!u.startsWith(ORIGIN+'/')) {external.add(new URL(u).hostname); await r.abort('blockedbyclient'); return;}
 const p=resolve(u);
 if(p) await r.fulfill({path:p,contentType:mime[path.extname(p)]||'application/octet-stream'});
 else await r.fulfill({status:404,body:'Not found'});
});
const page=await context.newPage();
page.on('pageerror',e=>{pageErrors.push(e.message);console.log('PAGE ERROR',e.stack);});
try {
 await page.goto(ORIGIN+'/');await page.waitForURL('**/onboarding',{timeout:20000});
 await clickText(page,'Start my passport');await page.waitForURL('**/home');
 await page.getByTestId('create-stamp-action').count().catch(()=>0);
 await page.getByLabel('Create a new passport stamp').click();
 await page.waitForURL('**/checkin');
 await page.getByRole('textbox',{name:'Beer name'}).fill('Guinness Draught');
 await page.getByText('Change',{exact:true}).click();
 await page.getByText('Stout',{exact:true}).click();
 await page.getByRole('textbox',{name:'City',exact:true}).fill('Berlin');
 await page.getByTestId('checkin-scroll').getByText('Berlin, Germany',{exact:true}).click();
 await page.getByText('Save stamp',{exact:true}).click();
 await visible(page.getByText('Stamp saved',{exact:true}));
 const framesDir=path.join(OUT,'frames');fs.mkdirSync(framesDir,{recursive:true});
 const streamDir=path.join(OUT,'screencast');fs.mkdirSync(streamDir,{recursive:true});
 const cdp=await context.newCDPSession(page);
 let streamIndex=0;const timestamps=[];
 cdp.on('Page.screencastFrame',event=>{
   const url=page.url();
   if(url.includes('/pour-preview')){
     const name=String(streamIndex++).padStart(4,'0')+'.jpg';
     fs.writeFileSync(path.join(streamDir,name),Buffer.from(event.data,'base64'));
     timestamps.push({name,ms:Date.now()});
   }
   void cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:93,maxWidth:390,maxHeight:844,everyNthFrame:2});
 await page.getByText('Celebrate with a virtual pour',{exact:true}).click();
 await page.waitForURL('**/pour-preview');
 await visible(page.getByText('Guinness Draught · Guinness-style pint',{exact:true}));
 // Record the cinematic intro only. At ready the glass is empty and
 // the closed handle stays unchanged until the explicit user action.
 let frame=0,seenIntro=false;
 const clock=Date.now();
 const handle=page.locator('#selected-pour-handle');
 await handle.waitFor({state:'attached'});
 const closedTransform=await handle.getAttribute('transform');
 const manual=page.getByText('Pour manually',{exact:true});
 while(Date.now()-clock<18000){
   if(await page.getByText('Skip intro',{exact:true}).count())seenIntro=true;
   await page.screenshot({path:path.join(framesDir,String(frame).padStart(3,'0')+'.png')});
   frame++;
   if(await manual.count())break;
   await page.waitForTimeout(65);
 }
 assert(seenIntro,'Camera intro not observed');
 await visible(manual);
 assert.equal(await handle.getAttribute('transform'),closedTransform,'Intro unexpectedly opened the tap');
 assert.equal(await page.locator('#pour-stream').count(),0,'Intro unexpectedly started pouring');
 await visible(page.getByText('0%',{exact:true}));
 await page.waitForTimeout(850);
 assert.equal(await handle.getAttribute('transform'),closedTransform,'Tap changed without user input');
 const stageAtReady=await handle.evaluate(el=>{const r=el.ownerSVGElement.getBoundingClientRect();return {height:r.height,y:r.y};});
 await screenshot(page,'guinness-ready');
 await cdp.send('Page.stopScreencast');
 fs.writeFileSync(path.join(streamDir,'timestamps.json'),JSON.stringify(timestamps));
 // The actual virtual pour is a separate interaction, not the intro.
 await manual.click();
 await page.waitForFunction(closed=>document.querySelector('#selected-pour-handle')?.getAttribute('transform')!==closed,closedTransform);
 await visible(page.getByText('Pause pour',{exact:true}));
 await page.locator('#pour-stream').waitFor({state:'attached'});
 await visible(page.getByText('100%',{exact:true}));
 await visible(page.getByText('Cheers!',{exact:true}));
 assert.equal(await handle.getAttribute('transform'),closedTransform,'Tap must be fully closed before Cheers');
 assert.equal(await page.locator('#pour-stream').count(),0,'Stream must be stopped before Cheers');
 await page.waitForTimeout(600);
 assert.equal(await handle.getAttribute('transform'),closedTransform,'Tap reopened after completion');
 const stageAtFinish=await handle.evaluate(el=>{const r=el.ownerSVGElement.getBoundingClientRect();return {height:r.height,y:r.y};});
 assert(stageAtReady&&stageAtFinish&&Math.abs(stageAtReady.height-stageAtFinish.height)<1&&Math.abs(stageAtReady.y-stageAtFinish.y)<1,'Stage moved when completion text changed');
 await screenshot(page,'guinness-filled');
 const labels=await page.locator('svg text').allTextContents();
 for(const label of ['Pilsner','Wheat','IPA','Amber','Guinness','Draught'])assert.equal(labels.filter(v=>v===label).length,1,'Expected just one handle label for '+label+': '+labels.join(', '));
 console.log('PASS intro ends closed and empty; manually opened, filled, stopped and closed before Cheers; captured intro frames',frame);
 await page.getByText('Back to check-in',{exact:true}).last().click();
 await visible(page.getByText('Stamp saved',{exact:true}));
 // Reduced motion should go straight to the pour, even for a verified brand.
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.getByText('Celebrate with a virtual pour',{exact:true}).click();
 await page.waitForURL('**/pour-preview');
 await visible(page.getByText('Pour manually',{exact:true}));
 assert.equal(await page.getByText('Skip intro',{exact:true}).count(),0);
 await screenshot(page,'guinness-reduced-motion');
 assert.deepEqual(pageErrors,[]);assert.deepEqual([...external],[]);
 console.log('PASS reduced motion and return without a duplicate stamp');
}catch(e){await screenshot(page,'last-failure');console.log('AT',page.url());console.log((await page.locator('body').innerText()).slice(0,1800));throw e;}
finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
