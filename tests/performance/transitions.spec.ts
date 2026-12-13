import {test,expect} from '@playwright/test';import {Client} from 'pg';import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';import {registerInvited} from '../e2e/invitation-fixture';
const dir='.tools/dec09',headers={Origin:'http://localhost:3000'};
test('Tasks and Vehicle production transition benchmark',async({browser})=>{
 test.setTimeout(360000);if(!['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))throw Error('Local only');mkdirSync(dir,{recursive:true});
 const phase=process.env.SBO_DEC09_PHASE??'before',db=new Client({connectionString:process.env.DATABASE_URL});await db.connect();let fixture:any;
 if(phase==='before'&&!existsSync(dir+'/fixture.json')){
  const context=await browser.newContext({baseURL:'http://localhost:3000'}),email=`dec09-perf-${Date.now()}@example.test`;expect((await registerInvited(context.request,{headers,data:{email,name:'בדיקת ביצועים',password:'Performance comparison 2026!'}})).ok()).toBeTruthy();const userId=(await db.query('SELECT id FROM "User" WHERE email=$1',[email])).rows[0].id;
  await context.request.post('/api/module-preferences',{headers,data:{action:'order',target:'navigationOrder',order:['tasks','car','water','nutrition','workouts','work']}});
  const vehicle=await context.request.post('/api/modules/vehicles',{headers,data:{name:'MAZDA 3',year:2018,roadMonth:3,licensePlate:'305-93-001',odometerKm:86000,fuelTankLiters:51}});expect(vehicle.ok()).toBeTruthy();
  for(let n=0;n<12;n++)await context.request.post('/api/tasks',{headers,data:{title:`משימה שמורה ${n+1}`,status:'IN_PROGRESS',priority:'MEDIUM',showOnCalendar:false}});
  fixture={email,userId};writeFileSync(dir+'/fixture.json',JSON.stringify(fixture));await context.storageState({path:dir+'/session.json'});await context.close();
 }else fixture=JSON.parse(readFileSync(dir+'/fixture.json','utf8'));
 const result:any={phase,conditions:{browser:'Microsoft Edge',cpuSlowdown:2,latencyMs:80,downloadBytesPerSec:1500000,uploadBytesPerSec:750000,server:'optimized local Next production',cache:'primed server data cache; standard Next dynamic-route client behavior'},runs:[]};
 try{
  for(const width of [390,1440]){
   const context=await browser.newContext({baseURL:'http://localhost:3000',viewport:{width,height:width===390?844:900},storageState:dir+'/session.json',reducedMotion:'reduce'}),page=await context.newPage();page.setDefaultTimeout(45000);
   const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1500000,uploadThroughput:750000});await cdp.send('Emulation.setCPUThrottlingRate',{rate:2});
   await page.addInitScript(()=>{(window as any).__bench={maxLoaders:0};new MutationObserver(()=>{const b=(window as any).__bench;b.maxLoaders=Math.max(b.maxLoaders,document.querySelectorAll('.sbo-loading, .workspace-skeleton').length);}).observe(document,{subtree:true,childList:true});});
   await page.goto('/car');await expect(page.locator('.car-workspace:visible')).toBeVisible();await page.waitForLoadState('networkidle');await page.goto('/tasks');await expect(page.locator('.tasks-workspace:visible')).toBeVisible();await page.waitForLoadState('networkidle');
   const current:any={width,samples:[]};let reqs:any[]=[];page.on('request',r=>{const u=new URL(r.url());if(u.origin==='http://localhost:3000'&&(u.searchParams.has('_rsc')||u.pathname.startsWith('/api/')))reqs.push({path:u.pathname,rsc:u.searchParams.has('_rsc'),prefetch:r.headers()['next-router-prefetch']==='1',method:r.method()});});
   for(let round=0;round<6;round++)for(const target of ['/car','/tasks']){
    reqs=[];await page.evaluate(()=>{(window as any).__bench={start:performance.now(),maxLoaders:0};});const nav=page.locator(width===1440?'.sidebar nav[aria-label="ניווט ראשי"]':'.bottom-nav');await nav.locator(`a[href="${target}"]`).click();await expect(page).toHaveURL('http://localhost:3000'+target);await expect(page.locator(target==='/car'?'.car-workspace:visible':'.tasks-workspace:visible')).toBeVisible();await expect(page.getByRole('button',{name:target==='/car'?'הוספת תדלוק':'יצירת משימה',exact:true})).toBeEnabled();await expect(page.locator('.sbo-loading, .workspace-skeleton')).toHaveCount(0);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const timing=await page.evaluate(()=>({ms:performance.now()-(window as any).__bench.start,maxLoaders:(window as any).__bench.maxLoaders}));current.samples.push({round,direction:target==='/car'?'Tasks → Vehicle':'Vehicle → Tasks',...timing,requests:[...reqs]});
   }
   for(const direction of ['Tasks → Vehicle','Vehicle → Tasks']){const values=current.samples.filter((s:any)=>s.direction===direction).map((s:any)=>s.ms).sort((a:number,b:number)=>a-b);current[direction]={medianMs:Math.round((values[2]+values[3])/2),minMs:Math.round(values[0]),maxMs:Math.round(values[5]),samples:values.map(Math.round)};}
   await page.goto('/car');await page.waitForLoadState('networkidle');await page.screenshot({path:`${dir}/${phase}-vehicle-${width}.png`});const photo=page.locator('.vehicle-visual-media>img:visible');current.photo=await photo.getAttribute('src');current.logo=await page.locator('.vehicle-visual .vehicle-logo:visible').evaluate(el=>{const r=el.getBoundingClientRect(),image=el.querySelector('img')?.getBoundingClientRect();return {width:r.width,height:r.height,border:getComputedStyle(el).border,bg:getComputedStyle(el).backgroundColor,contained:image?image.left>=r.left&&image.right<=r.right&&image.top>=r.top&&image.bottom<=r.bottom:null};});
   result.runs.push(current);await context.close();
  }
  writeFileSync(`${dir}/${phase}-performance.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result.runs.map((r:any)=>({width:r.width,toVehicle:r['Tasks → Vehicle'],toTasks:r['Vehicle → Tasks'],maxLoaders:Math.max(...r.samples.map((s:any)=>s.maxLoaders)),logo:r.logo})),null,2));
 }finally{await db.end();}
});
