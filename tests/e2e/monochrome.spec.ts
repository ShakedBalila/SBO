import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {registerInvited} from './invitation-fixture';

test('main screens retain real calendar, water and fuel records in the monochrome layout',async({page})=>{
 const base=new URL(process.env.DATABASE_URL!);
 expect(['localhost','127.0.0.1']).toContain(base.hostname);
 const db=new Client({connectionString:base.toString()});
 await db.connect();
 const email=`mono-qa-${Date.now()}@example.test`,headers={Origin:'http://localhost:3000'};
 try{
  const account=await registerInvited(page.request,{headers,data:{email,name:'בדיקת SBO',password:'Local testing only 2026!'}});
  expect(account.ok(),await account.text()).toBe(true);
  const userId=(await db.query('SELECT id FROM "User" WHERE email=$1',[email])).rows[0].id;
  const car=await page.request.post('/api/modules/vehicles',{headers,data:{name:'MAZDA 3',year:2018,roadMonth:3,licensePlate:'305-93-001',odometerKm:86000,fuelTankLiters:51}});
  expect(car.ok(),await car.text()).toBe(true);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page).toHaveURL(/\/tasks$/);
  const grid=page.locator('.month-matrix');
  await expect(grid).toBeVisible();
  const alternate=grid.locator('button[aria-pressed=false]').first();
  const day=(await alternate.getAttribute('aria-label'))!;
  await alternate.click();
  await expect(page.locator('.date-agenda h3')).toHaveText(day);
  await page.getByRole('button',{name:'יצירת משימה',exact:true}).click();
  const task=page.locator('.task-editor-modal[open]');
  const date=await task.getByLabel('תאריך המשימה',{exact:true}).inputValue();
  expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await task.getByLabel('שם משימה',{exact:true}).fill('משימה לבדיקה');
  await task.getByRole('button',{name:'שמירה',exact:true}).click();
  await expect(page.locator('.date-agenda')).toContainText('משימה לבדיקה');
  await page.getByRole('button',{name:'יצירת אירוע',exact:true}).click();
  const event=page.locator('.event-editor-modal[open]');
  await expect(event.getByLabel('תחילת אירוע',{exact:true})).toHaveValue(date);
  await event.getByLabel('שם אירוע',{exact:true}).fill('אירוע לבדיקה');
  await event.getByRole('button',{name:/שמיר/}).click();
  await expect(page.locator('.date-agenda')).toContainText('אירוע לבדיקה');
  await page.getByRole('button',{name:'פתיחת הלוח המפורט'}).click();
  await expect(page.locator('.calendar-grid')).toContainText('אירוע לבדיקה');
  await page.getByRole('button',{name:'חזרה ללוח הקומפקטי'}).click();
  for(const width of [320,390,507,1440]){
   await page.setViewportSize({width,height:width===1440?900:844});
   await expect(grid).toBeVisible();
   expect(await grid.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   if([390,1440].includes(width))await page.screenshot({path:`test-results/monochrome-tasks-${width}.png`});
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.bottom-nav a[href="/car"]').click();
  await page.getByRole('button',{name:'הוספת תדלוק',exact:true}).click();
  const fuel=page.locator('.fuel-entry-modal[open]');
  await fuel.getByLabel('ליטרים שתודלקו',{exact:true}).fill('30');
  await fuel.getByLabel(/^סכום ששולם/).fill('210');
  await fuel.getByRole('button',{name:'שמירת רשומה',exact:true}).click();
  await expect(fuel).toHaveCount(0);
  expect(Number((await db.query('SELECT liters FROM "FuelEntry" WHERE "userId"=$1',[userId])).rows[0].liters)).toBe(30);
  await page.screenshot({path:'test-results/monochrome-car-390.png'});
  await page.locator('.bottom-nav a[href="/water"]').click();
  await page.locator('.water-quick-button').filter({hasText:'250'}).click();
  await expect(page.locator('.hydration-reading strong')).toHaveText('250');
  await page.reload();
  await expect(page.locator('.hydration-reading strong')).toHaveText('250');
  await page.screenshot({path:'test-results/monochrome-water-390.png'});
 }finally{
  await db.query('DELETE FROM "User" WHERE email=$1',[email]);
  await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
  await db.end();
 }
});
