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
const context=await browser.newContext({viewport:{width:1365,height:900},colorScheme:'light',deviceScaleFactor:1});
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
 await page.goto(ORIGIN+'/');
 await page.waitForURL('**/onboarding',{timeout:20000});
 await clickText(page,'Start my passport');
 await page.waitForURL('**/home');
 await page.getByRole('link',{name:'Create a new passport stamp'}).click();
 await page.waitForURL('**/checkin');
 await visible(page.getByText('New stamp'));
 // Placeholder must clearly be an example rather than entered data.
 const beerName=page.getByRole('textbox',{name:'Beer name'});
 assert.equal(await beerName.getAttribute('placeholder'),'e.g. Cloud Lift IPA');
 assert.equal(await beerName.inputValue(),'');
 assert.equal(await beerName.evaluate(el=>getComputedStyle(el).fontWeight),'400');
 await beerName.fill('A real beer');
 assert.equal(await beerName.evaluate(el=>getComputedStyle(el).fontWeight),'600');
 await beerName.fill('');
 await page.getByText('More details',{exact:true}).click();
 for(const rating of [5,3,3]){
   await page.getByTestId('rating-star-'+rating).click();
   const filled=await page.locator('[data-testid^="rating-star-"] svg').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('fill')).filter(fill=>fill&&fill!=='transparent'&&fill!=='none').length);
   const expected=rating===5?5:(globalThis.__hadThree?0:3);
   if(rating===3)globalThis.__hadThree=true;
   assert.equal(filled,expected,'Cumulative rating fill');
 }
 await page.getByText('Hide',{exact:true}).click();
 await page.getByTestId('category-checkin-more').click();
 const examples=[
   ['wine','Wine name','Red'],['cocktail','Cocktail name','Classic'],['whiskey','Whiskey name','Scotch'],
   ['burger','Burger name','Smash'],['hot_dog','Hot dog name','Chicago'],['coffee','Coffee name','Espresso'],
   ['taco','Taco name','Carnitas'],['ice_cream','Ice cream name','Gelato'],['bakery','Pastry or bread name','Croissant']
 ];
 for(const [category,label,style] of examples){
   await page.getByTestId('category-checkin-'+category).click();
   const name=page.getByRole('textbox',{name:label});
   await name.fill('Test '+category);
   await page.getByText('Choose',{exact:true}).click();
   await page.getByText(style,{exact:true}).click();
   await visible(page.getByText('Test '+category,{exact:true}));
   assert.equal(await page.getByTestId('category-checkin-'+category).evaluate(el=>el.getAttribute('aria-selected')??el.getAttribute('aria-pressed')), 'true');
 }
 // A category switch must not overwrite an independent draft.
 await page.getByTestId('category-checkin-coffee').click();
 assert.equal(await page.getByRole('textbox',{name:'Coffee name'}).inputValue(),'Test coffee');
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({colorScheme:'dark'});
 await screenshot(page,'compact-category-picker-dark');
 await page.getByTestId('category-checkin-more').click();
 await screenshot(page,'compact-coffee-stamp-dark');
 await page.getByRole('textbox',{name:'City',exact:true}).fill('Istanbul');
 await page.getByText('Istanbul, Türkiye',{exact:true}).click({timeout:15000});
 await page.getByText('Save stamp',{exact:true}).click();
 await visible(page.getByText('Stamp saved',{exact:true}));
 await visible(page.getByText('Another great cup!',{exact:true}));
 assert.equal(await page.getByText('Celebrate with a virtual pour',{exact:true}).count(),0);
 await screenshot(page,'coffee-saved-dark');
 await page.getByText('Add to trail',{exact:true}).click();
 await page.waitForURL('**/trail/new?*');
 await visible(page.getByText('Create a trail'));
 await visible(page.getByText('Test coffee',{exact:true}));
 await page.setViewportSize({width:1365,height:900});
 await page.emulateMedia({colorScheme:'light'});
 await page.getByText('Save trail',{exact:true}).click();
 await page.waitForURL('**/trail/*');
 await visible(page.getByText('Test coffee',{exact:true}));
 await screenshot(page,'coffee-trail-light');
 await page.goto(ORIGIN+'/discover');
 await page.waitForURL('**/discover');
 await page.getByTestId('category-discover-more').click();
 const trails=[
 ['wine','An afternoon in Porto'],['cocktail','Aperitivo in Milan'],['whiskey','Edinburgh whisky discoveries'],
 ['burger','New York burger crawl'],['hot_dog','Chicago dog trail'],['coffee','Istanbul coffee breaks'],
 ['taco','Tacos of Mexico City'],['ice_cream','Gelato in Florence'],['bakery','Paris bakery mornings']
 ];
 for(const [category,title] of trails){
   await page.getByTestId('category-discover-'+category).click();
   await visible(page.getByText(title,{exact:true}));
 }
 await screenshot(page,'desktop-bakery-discover-light');
 assert.deepEqual(pageErrors,[]);
 assert.deepEqual([...external],[]);
 console.log('PASS all nine category forms, independent drafts, coffee stamp/save/trail, all category discovery trails, dark compact and light desktop.');
} catch(e) { await screenshot(page,'last-failure'); console.log('AT',page.url()); console.log((await page.locator('body').innerText()).slice(0,2200)); throw e; }
finally { console.log('External requests blocked:', [...external].join(', ')); console.log('Page errors:',pageErrors.length); await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
