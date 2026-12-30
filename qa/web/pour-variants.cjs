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
const variants=[
 {name:'Midnight Stout',style:'Stout',glass:'Contoured pint',key:'stout'},
 {name:'Orchard IPA',style:'IPA',glass:'Tulip glass',key:'ipa'},
 {name:'Golden Pilsner',style:'Pilsner',glass:'Pilsner glass',key:'pilsner'},
 {name:'City Lager',style:'Lager',glass:'Pilsner glass',key:'lager'},
 {name:'Canal Porter',style:'Porter',glass:'Pint glass',key:'porter'},
 {name:'Field Wheat',style:'Wheat',glass:'Wheat beer glass',key:'wheat'},
 {name:'Amber Dusk',style:'Amber',glass:'Pint glass',key:'amber'},
 {name:'Berry Sour',style:'Sour',glass:'Goblet',key:'sour'},
 {name:'Lab Batch',style:'Experimental',glass:'Tulip glass',key:'experimental'},
 {name:'House Beer',style:'Other',glass:'Pint glass',key:'other'},
 {name:'Hoegaarden White',style:'Wheat',glass:'Hoegaarden-style glass',key:'hoegaarden'},
 {name:'Duvel',style:'Other',glass:'Duvel-style tulip',key:'duvel'},
];
try {
 await page.goto(ORIGIN+'/');await page.waitForURL('**/onboarding',{timeout:20000});
 await clickText(page,'Start my passport');await page.waitForURL('**/home');
 for(const [i,v] of variants.entries()){
   if(i>0)await page.emulateMedia({reducedMotion:'reduce'});
   await page.getByLabel('Create a new passport stamp').click();
   await page.waitForURL('**/checkin');
   await page.getByRole('textbox',{name:'Beer name'}).fill(v.name);
   await clickText(page,'Change');
   await clickText(page,v.style);
   await page.getByRole('textbox',{name:'City',exact:true}).fill('Berlin');
   await page.getByTestId('checkin-scroll').getByText('Berlin, Germany',{exact:true}).click();
   await page.getByText('Save stamp',{exact:true}).click();
   await visible(page.getByText('Stamp saved',{exact:true}));
   await clickText(page,'Celebrate with a virtual pour');
   await page.waitForURL('**/pour-preview');
   await visible(page.getByText(v.name+' · '+v.glass,{exact:true}));
   await visible(page.getByText('Pour manually',{exact:true}));
   const handle=page.locator('#selected-pour-handle');
   const label=(await handle.locator('text').allTextContents()).join(' ');
   assert.equal(label,v.name,'Wrong selected tap for '+v.name);
   const closed=await handle.getAttribute('transform');
   assert.equal(await page.locator('#pour-stream').count(),0);
   assert(!((await page.locator('svg text').allTextContents()).join(' ')).includes('Guinness'), 'Unexpected Guinness tap for '+v.name);
   await screenshot(page,v.key+'-ready');
   await clickText(page,'Pour manually');
   await visible(page.getByText('Cheers!',{exact:true}));
   await visible(page.getByText('100%',{exact:true}));
   assert.equal(await handle.getAttribute('transform'),closed);
   assert.equal(await page.locator('#pour-stream').count(),0);
   await screenshot(page,v.key+'-full');
   console.log('PASS',v.name,'→',v.glass,'→ correct tap closed at completion');
   await page.getByText('Back to check-in',{exact:true}).last().click();
   await visible(page.getByText('Stamp saved',{exact:true}));
   await clickText(page,'Back to Passport');
   await page.waitForURL('**/home');
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual([...external],[]);
 console.log('PASS all ten beer styles plus two verified signature glass overrides, no network.');
}catch(e){await screenshot(page,'last-failure');console.log('AT',page.url());console.log((await page.locator('body').innerText()).slice(0,1800));throw e;}
finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
