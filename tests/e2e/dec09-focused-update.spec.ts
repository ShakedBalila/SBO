import {test,expect,type BrowserContext} from '@playwright/test';
import {Client} from 'pg';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {registerInvited,verifiedInvitation} from './invitation-fixture';
const origin={Origin:'http://localhost:3000'},password='Focused update 2026!';
const widths=[320,375,390,430,1440];
const output='.tools/dec09/screenshots';
const moduleOrder=['tasks','car','water','nutrition','workouts','work'];
async function localDb(){const url=new URL(process.env.DATABASE_URL!);if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Local QA database only');const db=new Client({connectionString:url.toString()});await db.connect();return db;}
async function account(context:BrowserContext,db:Client){const email=`dec09-ui-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;expect((await registerInvited(context.request,{headers:origin,data:{email,name:'בדיקת SBO',password}})).ok()).toBeTruthy();return {email,id:(await db.query('SELECT id FROM "User" WHERE email=$1',[email])).rows[0].id};}
async function cleanup(db:Client,email:string){await db.query('DELETE FROM "User" WHERE email=$1',[email]);await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);}

test('Tasks default, legacy redirects, permanent selection and preference preservation',async({browser})=>{
 const db=await localDb(),context=await browser.newContext(),user=await account(context,db),page=await context.newPage();
 try{
  await db.query(`UPDATE "UserSettings" SET "enabledModules"=ARRAY['car','water'],"navigationOrder"=$2,"dashboardOrder"=ARRAY['car','work','tasks','nutrition','water','workouts'],"pausedModules"=ARRAY['work'],"textScale"=110 WHERE "userId"=$1`,[user.id,moduleOrder]);
  const saved=()=>db.query('SELECT "enabledModules","navigationOrder","dashboardOrder","pausedModules","textScale","notificationsEnabled","onboardingStatus" FROM "UserSettings" WHERE "userId"=$1',[user.id]).then(r=>r.rows[0]);const before=await saved();
  const prefs=await (await context.request.get('/api/module-preferences')).json();expect(prefs.enabled).toEqual(['tasks','car','water']);expect(prefs.navigationOrder).toEqual(moduleOrder);
  expect((await context.request.post('/api/module-preferences',{headers:origin,data:{action:'visibility',module:'tasks',enabled:false,reminders:'pause'}})).status()).toBe(400);expect(await saved()).toEqual(before);
  for(const path of ['/','/overview','/dashboard','/login']){await page.goto(path);await expect(page).toHaveURL(/\/tasks$/);await expect(page.locator('.tasks-workspace:visible')).toBeVisible();}
  await page.goto('/settings/preferences');const manager=page.locator('.module-manager:visible');await expect(manager.getByText('מודול קבוע',{exact:true})).toBeVisible();const taskRow=manager.locator('.module-choice-grid>div').filter({has:page.getByText('זמן ומשימות',{exact:true})});await expect(taskRow.getByRole('button')).toHaveCount(0);await expect(manager.getByText(/סקירה/)).toHaveCount(0);
  expect(await saved()).toEqual(before);
  await page.goto('/water');await page.reload();await expect(page).toHaveURL(/\/water$/);await expect(page.locator('.water-workspace:visible')).toBeVisible();
  await context.request.post('/api/auth/logout',{headers:origin,data:{}});await page.goto('/car');await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('כתובת אימייל',{exact:true}).fill(user.email);await page.getByLabel('סיסמה',{exact:true}).fill(password);await page.getByRole('button',{name:'התחברות',exact:true}).click();await expect(page).toHaveURL(/\/tasks$/);await expect(page.locator('.tasks-workspace:visible')).toBeVisible();
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});

test('New user onboarding keeps Tasks even with no optional modules selected',async({browser})=>{
 const db=await localDb(),context=await browser.newContext(),page=await context.newPage(),email=`dec09-new-${Date.now()}@example.test`;
 try{
  const proof=await verifiedInvitation(email);expect((await context.request.post('/api/auth/register',{headers:origin,data:{email,name:'משתמש חדש',password,verificationToken:proof.token}})).ok()).toBeTruthy();
  expect((await (await context.request.get('/api/module-preferences')).json()).enabled).toEqual(['tasks']);
  await page.goto('/setup');await page.getByRole('button',{name:'המשך',exact:true}).click();const tasks=page.locator('.module-choice-grid label').filter({hasText:'זמן ומשימות'}).getByRole('checkbox');await expect(tasks).toBeChecked();await expect(tasks).toBeDisabled();
  expect((await context.request.post('/api/module-preferences',{headers:origin,data:{action:'onboarding',modules:[]}})).ok()).toBeTruthy();expect((await (await context.request.get('/api/module-preferences')).json()).enabled).toEqual(['tasks']);await page.goto('/');await expect(page).toHaveURL(/\/tasks$/);
 }finally{await context.close();await cleanup(db,email);await db.end();}
});

test('Responsive Tasks, More and authentic vehicle emblem at all required widths',async({browser})=>{
 test.setTimeout(180000);mkdirSync(output,{recursive:true});const db=await localDb(),context=await browser.newContext(),user=await account(context,db),page=await context.newPage();const findings:any[]=[];
 try{
  expect((await context.request.post('/api/module-preferences',{headers:origin,data:{action:'order',target:'navigationOrder',order:moduleOrder}})).ok()).toBeTruthy();
  expect((await context.request.post('/api/modules/vehicles',{headers:origin,data:{name:'MAZDA 3',year:2018,roadMonth:3,licensePlate:'305-93-001',odometerKm:86000,fuelTankLiters:51}})).ok()).toBeTruthy();const car=(await db.query('SELECT id FROM "Vehicle" WHERE "userId"=$1',[user.id])).rows[0];
  expect((await context.request.post('/api/tasks',{headers:origin,data:{title:'משימה שמורה לבדיקה',status:'IN_PROGRESS',priority:'MEDIUM',showOnCalendar:false}})).ok()).toBeTruthy();
  for(const width of widths){
   await page.setViewportSize({width,height:width===1440?900:844});await page.goto('/tasks');await expect(page.locator('.tasks-workspace:visible')).toBeVisible();await expect(page.getByRole('button',{name:'יצירת משימה',exact:true})).toBeEnabled();await expect(page.locator('.overview-card,.dashboard-home')).toHaveCount(0);await expect(page.locator('.mobile-header a[href="/notifications"],.sidebar a[href="/settings"],.sidebar a[href="/notifications"]')).toHaveCount(0);await expect(page.locator('a').filter({hasText:'סקירה'})).toHaveCount(0);
   if(width<1000){const nav=page.locator('.bottom-nav');await expect(nav.locator('a').first()).toHaveAttribute('href','/tasks');await expect(nav.locator('a')).toHaveCount(4);const geometry=await nav.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,bottom:el.getBoundingClientRect().bottom}));expect(geometry.scrollWidth).toBeLessThanOrEqual(geometry.width+1);expect(Math.abs(geometry.bottom-844)).toBeLessThan(2);}
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`${output}/tasks-${width}.png`});
   await page.locator(width===1440?'.sidebar':'.bottom-nav').getByRole('button',{name:'עוד מודולים והגדרות'}).click();const more=page.getByRole('dialog',{name:'עוד',exact:true});await expect(more).toBeVisible();await expect(more.getByRole('link',{name:'הגדרות',exact:true})).toHaveCount(1);await expect(more.getByRole('link',{name:'ניהול התראות',exact:true})).toHaveCount(1);await more.getByRole('link',{name:'ניהול התראות',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:`${output}/more-${width}.png`});await more.getByRole('link',{name:'ניהול התראות',exact:true}).click();await expect(page).toHaveURL(/\/notifications$/);await expect(page.locator('.reminder-controls:visible')).toBeVisible();
   await page.goto(`/car?vehicle=${car.id}`);await page.reload();await expect(page).toHaveURL(`http://localhost:3000/car?vehicle=${car.id}`);await expect(page.locator('.car-workspace:visible')).toBeVisible();const emblem=page.locator('.vehicle-visual .vehicle-logo img:visible');await expect(emblem).toHaveAttribute('src','/brands/mazda-emblem.png');await expect(emblem).toHaveClass('loaded');await expect(page.locator('.vehicle-visual-media>img:visible')).toHaveAttribute('src','/mazda-3-black.png');
   const geometry=await page.locator('.vehicle-visual:visible').evaluate(el=>{const square=el.querySelector('.vehicle-logo')!,img=square.querySelector('img')!,media=el.querySelector('.vehicle-visual-media')!,s=square.getBoundingClientRect(),i=img.getBoundingClientRect(),m=media.getBoundingClientRect();return {square:{x:s.x,y:s.y,width:s.width,height:s.height},border:getComputedStyle(square).border,background:getComputedStyle(square).backgroundColor,fit:getComputedStyle(img).objectFit,contained:i.x>=s.x&&i.right<=s.right&&i.y>=s.y&&i.bottom<=s.bottom,rightOfPhoto:s.x>=m.right,naturalWidth:(img as HTMLImageElement).naturalWidth};});
   expect(geometry.square.width).toBe(36);expect(geometry.square.height).toBe(36);expect(geometry.background).toBe('rgb(0, 0, 0)');expect(geometry.border).toContain('rgb(65, 65, 65)');expect(geometry.fit).toBe('contain');expect(geometry.contained).toBe(true);expect(geometry.rightOfPhoto).toBe(true);expect(geometry.naturalWidth).toBeGreaterThan(1000);findings.push({width,...geometry});await page.screenshot({path:`${output}/vehicle-${width}.png`});
   // Both entries work through More, on desktop as well as mobile.
   await page.locator(width===1440?'.sidebar':'.bottom-nav').getByRole('button',{name:'עוד מודולים והגדרות'}).click();await more.getByRole('link',{name:'הגדרות',exact:true}).click();await expect(page).toHaveURL(/\/settings$/);await expect(page.getByRole('heading',{name:'הגדרות',exact:true})).toBeVisible();
  }
  expect(createHash('sha256').update(readFileSync('public/mazda-3-black.png')).digest('hex')).toBe('269fca118992e3d65e5c422cbf198b5f36a0010a27d0c17e61e38e42a5edc16e');writeFileSync('.tools/dec09/visual-checks.json',JSON.stringify(findings,null,2));
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});

test('Personal shortcut order is respected; overflow modules stay available in More',async({browser})=>{
 const db=await localDb(),context=await browser.newContext({viewport:{width:320,height:844}}),user=await account(context,db),page=await context.newPage();
 try{
  const order=['workouts','nutrition','water','work','car','tasks'];expect((await context.request.post('/api/module-preferences',{headers:origin,data:{action:'order',target:'navigationOrder',order}})).ok()).toBeTruthy();expect((await context.request.post('/api/module-preferences',{headers:origin,data:{action:'visibility',module:'water',enabled:false,reminders:'keep'}})).ok()).toBeTruthy();await page.goto('/');await expect(page).toHaveURL(/\/tasks$/);await expect(page.locator('.bottom-nav>a').first()).toHaveAttribute('href','/car');await expect(page.locator('.bottom-nav>a')).toHaveCount(3);expect(await page.locator('.bottom-nav>a').evaluateAll(els=>els.map(el=>el.getAttribute('href')))).toEqual(['/car','/tasks','/movies']);await page.locator('.bottom-nav').getByRole('button',{name:'עוד מודולים והגדרות'}).click();await expect(page.getByRole('dialog',{name:'עוד',exact:true}).getByRole('link',{name:'אימונים',exact:true})).toBeVisible();
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});

test('Transitions preserve fresh user-owned data; slow route has one real loading boundary',async({browser})=>{
 test.setTimeout(90000);const db=await localDb(),context=await browser.newContext({viewport:{width:390,height:844}}),user=await account(context,db),page=await context.newPage();
 try{
  await context.request.post('/api/module-preferences',{headers:origin,data:{action:'order',target:'navigationOrder',order:moduleOrder}});const vehicle=await context.request.post('/api/modules/vehicles',{headers:origin,data:{name:'MAZDA 3',year:2018,roadMonth:3,licensePlate:'305-93-001',odometerKm:1000,fuelTankLiters:51}});expect(vehicle.ok(),await vehicle.text()).toBe(true);
  await page.goto('/tasks');await expect(page.getByRole('button',{name:'יצירת משימה',exact:true})).toBeEnabled();let release!:()=>void;const gate=new Promise<void>(r=>release=r);await page.route('**/car?*',async route=>{if(route.request().headers()['rsc']==='1'&&!route.request().headers()['next-router-prefetch'])await gate;await route.continue();});
  let finishPrice!:()=>void;
  const priceGate=new Promise<void>(resolve=>{finishPrice=resolve;});
  await page.route('**/api/fuel-price',async route=>{
    await priceGate;
    await route.fulfill({json:{average:7.25,stations:[],checkedAt:'2026-12-13T08:00:00Z',online:true}});
  });
  await page.locator('.bottom-nav a[href="/car"]').click();
  try{
    await expect(page.locator('.workspace-skeleton:visible')).toHaveCount(1);
    await expect(page.locator('.bottom-nav')).toBeVisible();
    release();
    await expect(page.locator('.car-workspace:visible')).toBeVisible();
    await expect(page.getByRole('button',{name:'הוספת תדלוק',exact:true})).toBeEnabled();
    await expect(page.locator('.fuel-price-card')).toContainText('בודק מחיר');
  }finally{release();finishPrice();}
  await expect(page.locator('.fuel-price-card')).toContainText('7.25');
  await expect(page.locator('.workspace-skeleton')).toHaveCount(0);
  await page.unrouteAll();
  await context.request.post('/api/tasks',{headers:origin,data:{title:'נשמר בזמן מעבר',status:'IN_PROGRESS',priority:'MEDIUM',showOnCalendar:false}});await page.locator('.bottom-nav a[href="/tasks"]').click();await expect(page.getByText('נשמר בזמן מעבר',{exact:true})).toBeVisible();
  const other=await browser.newContext(),second=await account(other,db);try{const tasks=await (await other.request.get('/api/tasks')).json();expect(tasks).toEqual([]);const otherPage=await other.newPage();await otherPage.goto('/tasks');await expect(otherPage.getByText('נשמר בזמן מעבר',{exact:true})).toHaveCount(0);}finally{await other.close();await cleanup(db,second.email);}
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});


test('Manufacturer changes and failed/unknown logo fallbacks never cover the photograph',async({browser})=>{
 const db=await localDb(),context=await browser.newContext(),user=await account(context,db),page=await context.newPage();
 try{
  const ids:string[]=[];for(const name of ['MAZDA 3','Toyota Corolla','Unknown vehicle']){const response=await context.request.post('/api/modules/vehicles',{headers:origin,data:{name,year:2018,roadMonth:3,licensePlate:`305-93-00${ids.length}`,odometerKm:1000,fuelTankLiters:51}});expect(response.ok(),await response.text()).toBeTruthy();ids.push((await db.query('SELECT id FROM "Vehicle" WHERE "userId"=$1 AND name=$2',[user.id,name])).rows[0].id);}
  // Use a deterministic network failure for Toyota; the manufacturer text is the existing fallback.
  await page.route('https://www.google.com/s2/favicons?**',route=>route.abort());await page.goto('/car');await expect(page.locator('.vehicle-logo img:visible')).toHaveClass('loaded');const selector=page.getByLabel('רכב לתצוגה',{exact:true});
  await selector.selectOption(ids[1]);await expect(page.locator('.vehicle-logo-word:visible')).toHaveText('TOYOTA');await expect(page.locator('.vehicle-logo img')).toHaveCount(0);await expect(page.locator('.vehicle-logo')).toHaveAttribute('aria-label','יצרן: Toyota Corolla');
  await selector.selectOption(ids[2]);await expect(page.locator('.vehicle-logo svg:visible')).toBeVisible();await expect(page.locator('.vehicle-logo-word,.vehicle-logo img')).toHaveCount(0);
  await selector.selectOption(ids[0]);await expect(page.locator('.vehicle-logo img:visible')).toHaveClass('loaded');await expect(page.locator('.vehicle-logo img')).toHaveAttribute('src','/brands/mazda-emblem.png');await expect(page.locator('.vehicle-visual-media>img:visible')).toHaveAttribute('src','/mazda-3-black.png');
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});


test('A real server render failure keeps the error and retry flow functional',async({browser})=>{
 const db=await localDb(),context=await browser.newContext(),user=await account(context,db),page=await context.newPage();
 try{
  // Isolated local fixture only: invalid timezone makes todayIn throw during server rendering.
  await db.query('UPDATE "UserSettings" SET timezone=$2 WHERE "userId"=$1',[user.id,'QA/Invalid_Timezone']);await page.goto('/tasks');await expect(page.getByRole('heading',{name:'לא הצלחנו לטעון את סביבת העבודה.'})).toBeVisible();await expect(page.getByRole('button',{name:'נסה שוב',exact:true})).toBeEnabled();
  await db.query('UPDATE "UserSettings" SET timezone=$2 WHERE "userId"=$1',[user.id,'Asia/Jerusalem']);await page.getByRole('button',{name:'נסה שוב',exact:true}).click();await expect(page.locator('.tasks-workspace:visible')).toBeVisible();
 }finally{await context.close();await cleanup(db,user.email);await db.end();}
});
