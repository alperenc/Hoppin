const { chromium }=require(process.env.HOPPIN_QA_PLAYWRIGHT || 'playwright');
const path=require('path'), fs=require('fs'), assert=require('assert');
const root=path.resolve(process.argv[2]||'dist');
const output=path.resolve(process.argv[3]||'docs/qa/comprehensive/web-journey');
const route=require('../../assets/brand/journey-route.json');
const count=route.marks.length+1; // includes the single travelling dot
const origin='http://hoppin-journey-qa.invalid';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.css':'text/css'};
fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.HOPPIN_QA_CHROME?{executablePath:process.env.HOPPIN_QA_CHROME}:{}),args:['--disable-background-networking']});
 try{
  for(const {name,viewport,scheme,reduced} of [
   {name:'desktop-light-motion',viewport:{width:1365,height:900},scheme:'light',reduced:'no-preference'},
   {name:'compact-dark-reduced',viewport:{width:390,height:844},scheme:'dark',reduced:'reduce'}]){
   const context=await browser.newContext({viewport,colorScheme:scheme,reducedMotion:reduced,deviceScaleFactor:1});
   const errors=[],external=[];
   await context.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin){external.push(url.hostname);return r.abort();}
    const base=path.join(root,decodeURIComponent(url.pathname));
    const found=[base,base+'.html',path.join(base,'index.html')].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
    if(!found)return r.fulfill({status:404,body:'Missing'});
    return r.fulfill({path:found,contentType:mime[path.extname(found)]||'application/octet-stream'});
   });
   await context.addInitScript(()=>{
     window.journeyCounts=[];window.journeyLeader=[];
     const collect=()=>{
       const container=document.querySelector('[data-testid="journey-wordmark"]');
       if(!container)return;
       const marks=container.querySelectorAll('svg circle,svg path').length;
       if(window.journeyCounts.at(-1)!==marks)window.journeyCounts.push(marks);
       const dot=container.querySelector('svg circle:last-child');
       if(dot){
         const xy=[Number(dot.getAttribute('cx')),Number(dot.getAttribute('cy'))];
         if(JSON.stringify(window.journeyLeader.at(-1))!==JSON.stringify(xy)) window.journeyLeader.push(xy);
       }
     };
     new MutationObserver(collect).observe(document,{subtree:true,childList:true,attributes:true});
   });
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origin+'/');await page.waitForURL('**/onboarding');
   await page.getByText('Collect moments. Discover places.',{exact:true}).waitFor({state:'visible'});
   await page.waitForFunction(n=>document.querySelector('[data-testid=journey-wordmark]')?.querySelectorAll('svg circle,svg path').length===n,count);
   await page.waitForFunction(({x,y})=>{
     const dot=document.querySelector('[data-testid=journey-wordmark] svg circle:last-child');
     return dot && Math.abs(Number(dot.getAttribute('cx'))-x)<0.001 && Math.abs(Number(dot.getAttribute('cy'))-y)<0.001;
   },route.motion.at(-1));
   const observed=await page.evaluate(()=>window.journeyCounts);
   assert.equal(observed.at(-1),count);
   if(reduced==='reduce')assert.deepEqual(observed.filter(n=>n>1),[count]);
   else assert(observed.some(n=>n>0&&n<count),'No progressive reveal observed');
   const leader=await page.evaluate(()=>window.journeyLeader);
   assert.deepEqual(leader.at(-1),[route.motion.at(-1).x,route.motion.at(-1).y]);
   if(reduced==='reduce')assert(leader.length<=2,'Reduced motion animated the dot');
   else {
     assert(leader.length>15,'No continuously moving leader');
     assert(leader.some(([x,y])=>x>170&&x<500&&y>100),'Leader did not reach middle of journey');
     assert(leader.some(([x,y])=>x>780&&x<960&&y<75),'Leader did not travel through i waypoint');
   }
   const logo=page.getByTestId('journey-wordmark');
   await logo.screenshot({path:path.join(output,name+'-logo.png')});
   await page.screenshot({path:path.join(output,name+'.png')});
   await page.waitForTimeout(1500);
   assert.equal(await logo.locator('svg circle,svg path').count(),count);
   assert.deepEqual(await page.evaluate(()=>window.journeyLeader),leader,'Leader moved after settling');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(name,'observed marks',observed.join(','),'leader positions',leader.length,'complete, no JS errors or external requests');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
