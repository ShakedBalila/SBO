import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {registerInvited} from './invitation-fixture';

test('calendar packs days independently with up to five events and hides reminder times', async ({page}) => {
  const database=new URL(process.env.DATABASE_URL!);
  expect(['localhost','127.0.0.1']).toContain(database.hostname);
  const db=new Client({connectionString:database.href});
  const email='calendar-layout-'+Date.now()+'@example.test';
  const headers={Origin:'http://localhost:3000'};
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
  const midmonth=new Date(month+'-15T00:00:00Z');
  const firstDay=15-midmonth.getUTCDay();
  const dayAt=(offset:number)=>month+'-'+String(firstDay+offset).padStart(2,'0');
  const date=dayAt(0);
  const title='ריפוי בעיסוק ובדיקת המשך במרפאה';
  const notes='להגיע לקבלה עשר דקות לפני תחילת הבדיקה.';
  await db.connect();
  try {
    expect((await registerInvited(page.request,{headers,data:{email,name:'בדיקת לוח',password:'Calendar Layout 248!'}})).ok()).toBeTruthy();
    for (const data of [
      {title,time:'09:45',notes,checklist:[{id:crypto.randomUUID(),text:'להביא את ההפניה',done:true}]},
      {title:'משקפיים לאבא',time:'13:00'},
      {title:'שיחה עם המשפחה בערב',time:'18:15'},
      {title:'חופשה ארוכה עם המשפחה',endDate:dayAt(2)},
      {title:'בדיקה נוספת',time:'15:30'},
      {title:'תור למספרה',date:dayAt(1),time:'08:00'},
      {title:'בדיקה במרפאה',date:dayAt(1)},
      {title:'פגישה במשרד',date:dayAt(1)},
      {title:'יום הולדת',date:dayAt(2)},
    ]) {
      const response=await page.request.post('/api/modules/events',{headers,data:{date,...data}});
      expect(response.ok(),await response.text()).toBeTruthy();
    }
    expect((await page.request.post('/api/tasks',{headers,data:{title:'להכין את המסמכים שנדרשים לפגישה',startDate:date,showOnCalendar:true}})).ok()).toBeTruthy();
    await page.route('**/api/calendar/holidays?*',route=>route.fulfill({json:{holidays:
      new URL(route.request().url()).searchParams.get('year')===date.slice(0,4) ? [
        {id:'holiday-one',date,title:'חנוכה',system:true},
        ...['חנוכה','ראש חודש','חג הבנות'].map((title,index)=>({id:'holiday-'+index,date:dayAt(1),title,system:true})),
      ] : [],
    }}));
    await page.setViewportSize({width:390,height:844});
    await page.goto('/tasks');
    const day=page.locator('.calendar-day[data-date="'+date+'"]');
    const week=day.locator('..');
    await expect(day.locator('.holiday-item')).toHaveCount(1);
    await expect(day.locator('.calendar-day-items button')).toHaveCount(6);
    await expect(day.locator('.calendar-day-items .event-item')).toHaveCount(5);
    await expect(week.locator('.event-item').filter({hasText:'חופשה ארוכה עם המשפחה'})).toHaveCount(3);
    await expect(day.getByRole('button',{name:/ריפוי בעיסוק/})).toHaveText(title);
    await expect(week.locator('time')).toHaveCount(0);

    for (const width of [320,390,507,1440]) {
      await page.setViewportSize({width,height:844});
      const geometry=await week.evaluate(row=>{
        const calendar=row.closest('.calendar-grid')!;
        const cells=[...row.querySelectorAll('.calendar-day')];
        const gaps:number[]=[];
        const clipped:string[]=[];
        for(const cell of cells){
          const bottom=cell.getBoundingClientRect().bottom;
          const ordered=[...cell.querySelectorAll('.day-number,.calendar-item')];
          ordered.forEach((el,index)=>{
            const rect=el.getBoundingClientRect();
            if(index>0)gaps.push(rect.top-ordered[index-1].getBoundingClientRect().bottom);
            if(rect.bottom>bottom+.5||el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)clipped.push(el.textContent??'');
          });
        }
        return {compact:gaps.every(gap=>gap>=1&&gap<=5),clipped,responsive:calendar.scrollWidth<=calendar.clientWidth+1};
      });
      expect(geometry,'Calendar width '+width).toEqual({compact:true,clipped:[],responsive:true});
    }
    await page.setViewportSize({width:390,height:844});
    await week.screenshot({path:'test-results/calendar-full-titles.png'});
    await day.locator('.day-number').click();
    const agenda=page.locator('.date-agenda');
    await expect(agenda).toContainText(notes);
    await expect(agenda).toContainText('להביא את ההפניה');
    await expect(agenda).not.toContainText('09:45');
    await agenda.getByRole('button',{name:/ריפוי בעיסוק/}).click();
    await expect(page.locator('.event-editor-modal[open]').getByLabel('שם אירוע',{exact:true})).toHaveValue(title);
    await expect(page.locator('.event-editor-modal[open]').getByLabel('שעת התראה',{exact:true})).toHaveValue('09:45');
  } finally {
    await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
    await db.query('DELETE FROM "User" WHERE email=$1',[email]);
    await db.end();
  }
});
