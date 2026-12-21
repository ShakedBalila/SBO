import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {registerInvited} from './invitation-fixture';

test('events and tasks persist checklist items, completion, and the chosen event alarm',async({page})=>{
 const url=new URL(process.env.DATABASE_URL!);
 expect(['localhost','127.0.0.1']).toContain(url.hostname);
 const db=new Client({connectionString:url.href});
 const email='checklist-'+Date.now()+'@example.test';
 await db.connect();
 try{
  const headers={Origin:'http://localhost:3000'};
  expect((await registerInvited(page.request,{headers,data:{email,name:'בדיקת רשימה',password:'Only local checklist 2026!'}})).ok()).toBeTruthy();
  await page.setViewportSize({width:390,height:844});
  await page.goto('/tasks');
  for(const [kind,title,field,save,selector] of [
   ['אירוע','בדיקת דם','שם אירוע','שמירת אירוע','.event-editor-modal'],
   ['משימה','הכנות לסידורים','שם משימה','שמירה','.task-editor-modal'],
  ]){
   await page.getByRole('button',{name:'יצירת '+kind,exact:true}).click();
   const modal=page.locator(selector+'[open]');
   await modal.getByLabel(field,{exact:true}).fill(title);
   if(kind==='אירוע')await modal.getByLabel('שעת התראה',{exact:true}).fill('07:45');
   const entry=modal.getByLabel('פריט להכנה',{exact:true});
   await entry.fill('לצום');
   await entry.press('Enter');
   await entry.fill('להביא הפניה ואת תוצאות הבדיקות הקודמות');
   await modal.getByRole('button',{name:'הוספה',exact:true}).click();
   for (const width of [320,390]) {
    await page.setViewportSize({width,height:844});
    const row=modal.locator('.checklist-editor li').nth(1);
    await row.scrollIntoViewIfNeeded();
    expect(await row.evaluate(element=>{
      const box=element.querySelector('.checklist-item-box')!.getBoundingClientRect();
      const text=element.querySelector('.checklist-item-text')!.getBoundingClientRect();
      const remove=element.querySelector('.icon-button')!.getBoundingClientRect();
      return box.width===24 && box.height===24 && box.right===element.getBoundingClientRect().right &&
        box.left>=text.right && text.left>=remove.right && text.width>=120;
    })).toBe(true);
   }
   await modal.getByRole('checkbox',{name:'לצום',exact:true}).focus();
   await page.keyboard.press('Space');
   await expect(modal.getByRole('checkbox',{name:'לצום',exact:true})).toBeChecked();
   await expect(modal.getByRole('status')).toHaveText('1 מתוך 2 הושלמו');
   await modal.getByRole('button',{name:save,exact:true}).click();
   await expect(modal).toHaveCount(0);
   await page.reload();
   await page.locator('.date-agenda').getByText(title,{exact:true}).click();
   await expect(modal.getByRole('checkbox',{name:'לצום',exact:true})).toBeChecked();
   await expect(modal.getByRole('checkbox',{name:'להביא הפניה ואת תוצאות הבדיקות הקודמות',exact:true})).not.toBeChecked();
   if(kind==='אירוע')await expect(modal.getByLabel('שעת התראה',{exact:true})).toHaveValue('07:45');
   await modal.locator('.checklist-editor').screenshot({path:'test-results/checklist-'+(kind==='אירוע'?'event':'task')+'.png'});
   await modal.getByRole('button',{name:'הסרת להביא הפניה ואת תוצאות הבדיקות הקודמות',exact:true}).click();
   await modal.getByRole('button',{name:save,exact:true}).click();
   await expect(modal).toHaveCount(0);
   await page.reload();
   await page.locator('.date-agenda').getByText(title,{exact:true}).click();
   await expect(modal.getByRole('status')).toHaveText('1 מתוך 1 הושלמו');
   await expect(modal.getByRole('checkbox',{name:'להביא הפניה ואת תוצאות הבדיקות הקודמות',exact:true})).toHaveCount(0);
   await modal.getByRole('button',{name:'ביטול',exact:true}).click();
  }
  const event=(await db.query('SELECT time,"reminderMinutes" FROM "CalendarEvent" WHERE "userId"=(SELECT id FROM "User" WHERE email=$1)',[email])).rows[0];
  expect(event).toEqual({time:'07:45',reminderMinutes:0});
 }finally{
  await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
  await db.query('DELETE FROM "User" WHERE email=$1',[email]);
  await db.end();
 }
});
