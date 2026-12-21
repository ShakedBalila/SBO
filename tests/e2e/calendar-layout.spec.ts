import {test,expect} from '@playwright/test';
import {Client} from 'pg';
import {registerInvited} from './invitation-fixture';

test('calendar grows around long titles and overlapping ranges', async ({page}) => {
  const database=new URL(process.env.DATABASE_URL!);
  expect(['localhost','127.0.0.1']).toContain(database.hostname);
  const db=new Client({connectionString:database.href});
  const email='calendar-layout-'+Date.now()+'@example.test';
  const headers={Origin:'http://localhost:3000'};
  const month=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
  const date=month+'-15';
  const title='ריפוי בעיסוק ובדיקת המשך במרפאה';
  const notes='להגיע לקבלה עשר דקות לפני תחילת הבדיקה.';
  await db.connect();
  try {
    expect((await registerInvited(page.request,{headers,data:{email,name:'בדיקת לוח',password:'Calendar Layout 248!'}})).ok()).toBeTruthy();
    for (const data of [
      {title,time:'09:45',notes,checklist:[{id:crypto.randomUUID(),text:'להביא את ההפניה',done:true}]},
      {title:'משקפיים לאבא',time:'13:00'},
      {title:'שיחה עם המשפחה בערב',time:'18:15'},
      {title:'חופשה ארוכה מאוד עם המשפחה',endDate:month+'-17'},
      {title:'אירוע מקביל לאורך השבוע',endDate:month+'-18'},
      {title:'אירוע רב יומי שלישי',endDate:month+'-19'},
    ]) {
      const response=await page.request.post('/api/modules/events',{headers,data:{date,...data}});
      expect(response.ok(),await response.text()).toBeTruthy();
    }
    expect((await page.request.post('/api/tasks',{headers,data:{title:'להכין את המסמכים שנדרשים לפגישה',startDate:date,showOnCalendar:true}})).ok()).toBeTruthy();
    await page.route('**/api/calendar/holidays?*',route=>route.fulfill({json:{holidays:
      new URL(route.request().url()).searchParams.get('year')===date.slice(0,4)
        ? [{id:'cal-layout-holiday',date,title:'חג בדיקה עם כותרת ארוכה',system:true}]
        : [],
    }}));
    await page.setViewportSize({width:390,height:844});
    await page.goto('/tasks');
    const day=page.locator('.calendar-day[data-date="'+date+'"]');
    const week=day.locator('..');
    await expect(day.locator('.holiday-item')).toHaveCount(1);
    await expect(day.locator('.calendar-day-items button')).toHaveCount(4);
    await expect(week.locator('.calendar-range-bar')).toHaveCount(3);
    await expect(day.getByRole('button',{name:/ריפוי בעיסוק/})).toContainText('09:45');

    for (const width of [320,390,507,1440]) {
      await page.setViewportSize({width,height:844});
      const geometry=await day.evaluate(cell=>{
        const calendar=cell.closest('.calendar-grid')!;
        const day=cell.getBoundingClientRect();
        const ranges=[...cell.parentElement!.querySelectorAll('.calendar-range-bar')].filter(bar=>{
          const range=bar.getBoundingClientRect();
          return range.left<day.right && range.right>day.left;
        });
        const ordered=[...cell.querySelectorAll('.holiday-item'),...ranges,...cell.querySelectorAll('.calendar-day-items button')];
        const positions=ordered.map(el=>el.getBoundingClientRect());
        return {
          noOverlap:positions.every((rect,index)=>!index||rect.top>=positions[index-1].bottom-0.5),
          clipped:ordered.filter(el=>el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)
            .map(el=>({text:el.textContent, client:[el.clientWidth,el.clientHeight], scroll:[el.scrollWidth,el.scrollHeight]})),
          inside:positions.every(rect=>rect.bottom<=day.bottom+.5),
          responsive:calendar.scrollWidth<=calendar.clientWidth+1,
        };
      });
      expect(geometry,'Calendar width '+width).toEqual({noOverlap:true,clipped:[],inside:true,responsive:true});
    }
    await page.setViewportSize({width:390,height:844});
    await week.screenshot({path:'test-results/calendar-full-titles.png'});
    await day.locator('.day-number').click();
    const agenda=page.locator('.date-agenda');
    await expect(agenda).toContainText(notes);
    await expect(agenda).toContainText('להביא את ההפניה');
    await agenda.getByRole('button',{name:/ריפוי בעיסוק/}).click();
    await expect(page.locator('.event-editor-modal[open]').getByLabel('שם אירוע',{exact:true})).toHaveValue(title);
  } finally {
    await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
    await db.query('DELETE FROM "User" WHERE email=$1',[email]);
    await db.end();
  }
});
