// Render the offline app itself; no external service or production account.
const { chromium } = require(process.env.HOPPIN_QA_PLAYWRIGHT || 'playwright');
const path = require('path'), fs = require('fs'), assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || 'dist');
const origin = 'http://hoppin-controls-qa.invalid';
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.css':'text/css'};
async function assertCentered(control, label) {
  await control.waitFor({state:'visible', timeout:20000});
  const result = await control.evaluate((el, name) => {
    const label = [...el.querySelectorAll('*')].find(child => child.textContent === name && child.children.length === 0);
    if (!label) throw new Error(`Missing label: ${name}`);
    const bounds = el.getBoundingClientRect(), text = label.getBoundingClientRect();
    return {delta: Math.abs((bounds.top+bounds.bottom-text.top-text.bottom)/2), justify: getComputedStyle(el).justifyContent};
  }, label);
  assert.equal(result.justify, 'center');
  assert.ok(result.delta <= 1.5, `${label}: ${JSON.stringify(result)}`);
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.HOPPIN_QA_CHROME?{executablePath:process.env.HOPPIN_QA_CHROME}:{}),args:['--disable-background-networking','--no-proxy-server']});
 try {
  for (const [width,height,colorScheme] of [[390,844,'dark'],[1365,900,'light']]) {
   const context=await browser.newContext({viewport:{width,height},colorScheme});
   const errors=[];
   await context.route('**/*', async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    const base=path.join(root,decodeURIComponent(url.pathname));
    const found=[base,base+'.html',path.join(base,'index.html')].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
    return found ? route.fulfill({path:found,contentType:mime[path.extname(found)]||'application/octet-stream'}) : route.fulfill({status:404,body:'Missing'});
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/');await page.waitForURL('**/onboarding');
   await page.getByText('Start my passport',{exact:true}).click();await page.waitForURL('**/home');
   await page.getByTestId('category-passport-coffee').click();
   const create=page.getByTestId('passport-empty-create-trail');
   await assertCentered(create,'Create trail');await create.click();await page.waitForURL('**/trail/new');
   await page.goto(origin+'/passport');
   await assertCentered(page.getByTestId('country-filter-all'),'All');
   await page.goto(origin+'/discover');
   await page.getByRole('textbox',{name:'Search stamps and trails'}).fill('no-such-place-hoppin');
   await assertCentered(page.getByTestId('discover-empty-create-trail'),'Create trail');
   assert.deepEqual(errors,[]);
   console.log(`${width}px ${colorScheme}: 3 rendered labels centered; create action navigates`);
   await context.close();
  }
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exit(1)});
