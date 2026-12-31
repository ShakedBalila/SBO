import {test,expect} from "@playwright/test";
import {Client} from "pg";
import {registerInvited} from "./invitation-fixture";

test("mobile launch and round trip through the bottom navigation",async ({page})=>{
  const url=new URL(process.env.DATABASE_URL!);
  expect(["localhost","127.0.0.1"]).toContain(url.hostname);
  const db=new Client({connectionString:url.toString()});
  const email="launch-"+Date.now()+"@example.test";
  await db.connect();
  try {
    const registration=await registerInvited(page.request,{
      headers:{Origin:"http://localhost:3000"},data:{name:"בדיקה",email,password:"Local Testing 458!"}
    });
    expect(registration.ok()).toBe(true);
    await page.setViewportSize({width:390,height:844});
    const bar=page.locator(".bottom-nav:visible");
    const calendar=page.locator(".calendar-grid:visible");
    for(const path of ["/","/tasks","/tasks"]){
      const started=Date.now();
      await page.goto(path,{waitUntil:"commit"});
      await expect(calendar).toHaveCount(1);
      await expect(page.locator(".time-primary-actions:visible button").first()).toBeEnabled();
      const ready=Date.now()-started;
      const start=Date.now();
      await bar.locator('a[href="/water"]').click();
      await expect(page.locator(".water-workspace:visible")).toBeVisible();
      await bar.locator('a[href="/tasks"]').click();
      await expect(calendar).toHaveCount(1);
      console.log({path,ready,roundTrip:Date.now()-start});
    }
    for(const width of [320,375,390,430]){
      await page.setViewportSize({width,height:844});
      await expect(bar.locator("a,button")).toHaveText(["משימות","מים","רכב","סרטים","ספרדית","עוד"]);
      expect(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    }
    await page.setViewportSize({width:320,height:740});
    const categoryName="פגישת מעקב קבועה עם צוות הפרויקט בתל אביב";
    const eventName="גאסטרולוגיה 11:00";
    const eventBankButton=page.getByRole("button",{name:"בנק אירועים",exact:true});
    const eventBank=page.getByRole("dialog",{name:"בנק אירועים",exact:true});
    const actions=page.locator(".time-primary-actions");
    expect(await actions.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await eventBankButton.click();
    await expect(eventBank).toBeVisible();
    await eventBank.getByLabel("שם האירוע",{exact:true}).fill(categoryName);
    await eventBank.getByRole("button",{name:"יצירה",exact:true}).click();
    await expect(eventBank.getByText(categoryName,{exact:true})).toBeVisible();
    await eventBank.getByRole("button",{name:"סגירה",exact:true}).click();
    await page.getByRole("button",{name:"יצירת אירוע",exact:true}).click();
    const eventEditor=page.locator(".event-editor-modal[open]");
    const typeSelect=eventEditor.getByRole("combobox",{name:"סוג האירוע",exact:true});
    const eventTitle=eventEditor.getByLabel("שם אירוע",{exact:true});
    await eventTitle.fill(eventName);
    const selected=await typeSelect.selectOption({label:categoryName});
    await expect(eventTitle).toHaveValue(eventName);
    await expect(eventEditor.getByLabel("קטגוריה / סוג",{exact:true})).toHaveValue(categoryName);
    await eventEditor.getByRole("button",{name:"שמירת אירוע",exact:true}).click();
    await expect(eventEditor).toBeHidden();
    const saved=await db.query('SELECT title, type FROM "CalendarEvent" WHERE "eventTypeId"=$1',selected);
    expect(saved.rows).toEqual([{title:eventName,type:categoryName}]);
    const calendarEvent=calendar.getByRole("button",{name:eventName,exact:true});
    for(const width of [320,390]){
      await page.setViewportSize({width,height:740});
      const words=calendarEvent.locator(".calendar-title-word");
      await expect(words).toHaveText(["גאסטרולוגיה","11:00"]);
      const metrics=await words.evaluateAll(([word,time])=>{
        const rect=word.getBoundingClientRect();
        const style=getComputedStyle(word);
        return {
          clipped:word.scrollWidth>word.clientWidth,
          oneLine:rect.height<=parseFloat(style.lineHeight)+1,
          ellipsis:style.textOverflow==="ellipsis",
          timeFits:time.scrollWidth<=time.clientWidth,
          timeOnNextLine:time.getBoundingClientRect().top>rect.top
        };
      });
      expect(metrics).toEqual({clipped:true,oneLine:true,ellipsis:true,timeFits:true,timeOnNextLine:true});
    }
    await page.setViewportSize({width:320,height:740});
    await calendarEvent.click();
    await typeSelect.selectOption("");
    await typeSelect.selectOption({label:categoryName});
    await expect(eventTitle).toHaveValue(eventName);
    await eventEditor.getByRole("button",{name:"ביטול",exact:true}).click();
    const sampleDays=await calendar.locator(".calendar-week").nth(1).locator(".calendar-day").evaluateAll(days=>days.map(day=>day.getAttribute("data-date")!));
    const [firstDate,cancelDate,nextDate]=sampleDays;
    const seriesName="בדיקת אירוע יומי";
    const creation=await page.request.post("/api/modules/events",{
      headers:{Origin:"http://localhost:3000"},
      data:{title:seriesName,date:firstDate,time:"11:00",reminderMinutes:0,recurrence:"DAILY"},
    });
    expect(creation.ok()).toBe(true);
    await page.reload();
    const dateChip=(date:string)=>calendar.locator(`[data-date="${date}"] .event-item`).filter({hasText:seriesName});
    await dateChip(cancelDate).click();
    const occurrence=eventEditor.getByRole("region",{name:"מצב המופע"});
    await expect(occurrence).not.toContainText("11:00");
    expect(await occurrence.evaluate(section=>{
      const checklist=section.parentElement?.querySelector(".checklist-editor");
      const actions=section.parentElement?.querySelector(".modal-actions");
      return Boolean(checklist&&actions
        && (checklist.compareDocumentPosition(section)&Node.DOCUMENT_POSITION_FOLLOWING)
        && (section.compareDocumentPosition(actions)&Node.DOCUMENT_POSITION_FOLLOWING));
    })).toBe(true);
    await occurrence.getByRole("button",{name:"ביטול המופע",exact:true}).click();
    await expect(occurrence.getByRole("status")).toContainText("המופע בוטל");
    await expect(eventTitle).toHaveValue(seriesName);
    await eventEditor.getByRole("button",{name:"ביטול",exact:true}).click();
    await expect(dateChip(cancelDate)).toHaveAttribute("data-cancelled","true");
    await expect(dateChip(cancelDate)).not.toContainText("11:00");
    await expect(dateChip(nextDate)).not.toHaveAttribute("data-cancelled","true");
    await calendar.locator(`[data-date="${cancelDate}"] .day-number`).click();
    const cancelledAgenda=page.locator(".date-agenda button").filter({hasText:seriesName});
    await expect(cancelledAgenda).toContainText("בוטל");
    await expect(cancelledAgenda).not.toContainText("11:00");
    await page.reload();
    await expect(dateChip(cancelDate)).toHaveAttribute("data-cancelled","true");
    await dateChip(cancelDate).click();
    await occurrence.getByRole("button",{name:"החזרת המופע לפעיל",exact:true}).click();
    await expect(occurrence.getByRole("status")).toContainText("המופע חזר להיות פעיל");
    await eventEditor.getByRole("button",{name:"ביטול",exact:true}).click();
    await expect(dateChip(cancelDate)).not.toHaveAttribute("data-cancelled","true");
    const occurrenceRows=await db.query(
      'SELECT c.date::text, c.cancelled, c."restoredAt" IS NOT NULL AS restored FROM "CalendarEventOccurrence" c JOIN "CalendarEvent" e ON e.id=c."eventId" JOIN "User" u ON u.id=e."userId" WHERE u.email=$1 AND e.title=$2',
      [email,seriesName],
    );
    expect(occurrenceRows.rows).toEqual([{date:cancelDate,cancelled:false,restored:true}]);
    await page.getByRole("group",{name:"תצוגה"}).getByRole("button",{name:/משימות/}).click();
    await eventBankButton.click();
    await expect(eventBank.getByText(categoryName,{exact:true})).toBeVisible();
    const editCategory=eventBank.locator(".event-type-list article")
      .filter({hasText:categoryName}).getByRole("button",{name:"עריכה",exact:true});
    await page.setViewportSize({width:320,height:550});
    await editCategory.scrollIntoViewIfNeeded();
    expect(await eventBank.evaluate(dialog=>dialog.scrollTop)).toBeGreaterThan(0);
    await editCategory.click();
    const editHeading=eventBank.getByRole("heading",{name:"עריכת אירוע קבוע",exact:true});
    await expect(editHeading).toBeFocused();
    await expect(editHeading).toBeInViewport();
    const categoryField=eventBank.getByLabel("שם האירוע",{exact:true});
    await expect(categoryField).toHaveValue(categoryName);
    const updatedCategory="פגישת מעקב במשרד";
    await categoryField.fill(updatedCategory);
    const blue=eventBank.getByRole("button",{name:"כחול",exact:true});
    await blue.click();
    for(const [width,height] of [[844,390],[390,844],[667,375],[375,667]]){
      await page.setViewportSize({width,height});
      await expect(eventBank).toBeVisible();
      await expect(categoryField).toHaveValue(updatedCategory);
      await expect(blue).toHaveAttribute("aria-pressed","true");
      const layout=await eventBank.evaluate(dialog=>{
        const bounds=dialog.getBoundingClientRect();
        const list=dialog.querySelector(".event-type-list")!;
        return {fits:bounds.top>=0&&bounds.left>=0&&bounds.bottom<=innerHeight+1&&bounds.right<=innerWidth+1,
          horizontalOverflow:dialog.scrollWidth>dialog.clientWidth+1, listOverflow:getComputedStyle(list).overflowY};
      });
      expect(layout).toEqual({fits:true,horizontalOverflow:false,listOverflow:"visible"});
    }
    await eventBank.getByRole("button",{name:"שמירת שינויים",exact:true}).click();
    await expect(eventBank.locator(".event-type-list").getByText(updatedCategory,{exact:true})).toBeVisible();
    const updated=await db.query('SELECT name, color FROM "EventType" WHERE id=$1',selected);
    expect(updated.rows).toEqual([{name:updatedCategory,color:"#4f7cff"}]);
    await eventBank.getByRole("button",{name:"סגירה",exact:true}).click();
    await page.getByRole("group",{name:"תצוגה"}).getByRole("button",{name:"לוח שנה",exact:true}).click();
    await page.getByRole("button",{name:"יצירת אירוע",exact:true}).click();
    await expect(eventTitle).toHaveValue("");
    await eventTitle.fill(eventName);
    await expect(eventTitle).toHaveValue(eventName);
    for(const [width,height] of [[844,390],[390,844]]){
      await page.setViewportSize({width,height});
      await expect(eventTitle).toHaveValue(eventName);
      const layout=await eventEditor.evaluate(dialog=>{
        const form=dialog.querySelector("form")!;
        const bounds=dialog.getBoundingClientRect();
        return {columns:getComputedStyle(form).gridTemplateColumns.split(" ").length,
          display:getComputedStyle(form).display,fits:bounds.bottom<=innerHeight+1&&bounds.right<=innerWidth+1,
          horizontalOverflow:dialog.scrollWidth>dialog.clientWidth+1};
      });
      expect(layout).toEqual({columns:2,display:"grid",fits:true,horizontalOverflow:false});
    }
    await eventEditor.getByRole("button",{name:"ביטול",exact:true}).click();
    for(const [width,height] of [[844,390],[390,844]]){
      await page.setViewportSize({width,height});
      expect(await calendar.evaluate(grid=>{
        const header=grid.querySelector(".day-title")!.getBoundingClientRect();
        const cell=grid.querySelector(".calendar-day")!.getBoundingClientRect();
        return Math.abs(header.left-cell.left)<1&&Math.abs(header.width-cell.width)<1&&grid.scrollWidth<=grid.clientWidth+1;
      })).toBe(true);
    }
    await page.setViewportSize({width:320,height:740});

    const moreButton=bar.getByRole("button",{name:"עוד מודולים והגדרות"});
    const more=page.getByRole("dialog",{name:"עוד",exact:true});
    await moreButton.click();
    await expect(more).toBeVisible();
    expect(Math.round((await more.boundingBox())!.width)).toBe(320);
    await expect(more.getByRole("heading",{level:3})).toHaveText(["פעילויות","חשבון וכלים"]);
    await expect(more.getByRole("link")).toHaveCount(9);
    await expect(more.locator('a:is([href="/tasks"],[href="/water"],[href="/car"])')).toHaveCount(0);
    await expect(more.getByRole("link",{name:"ניהול התראות"})).toHaveAttribute("href","/notifications");
    await page.locator("html").evaluate(element=>element.setAttribute("data-text-scale","200"));
    expect(await more.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.locator("html").evaluate(element=>element.removeAttribute("data-text-scale"));
    await page.screenshot({path:"test-results/more-menu-320.png"});
    await page.mouse.click(5,5);
    await expect(more).toBeHidden();
    await moreButton.click();
    await more.getByRole("link",{name:"הגדרות",exact:true}).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(more).toBeHidden();
    await bar.locator('a[href="/movies"]').click();
    await expect(page.locator(".cinema-rotor:visible")).toBeVisible();
    await expect(bar.locator('[aria-current="page"]')).toHaveText("סרטים");
    await page.screenshot({path:"test-results/movie-bar.png"});
  }finally{
    await db.query('DELETE FROM "User" WHERE email=$1',[email]);
    await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
    await db.end();
  }
});
