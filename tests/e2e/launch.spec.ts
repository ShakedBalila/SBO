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
      await expect(bar.locator("a,button")).toHaveText(["משימות","מים","רכב","סרטים","עוד"]);
      expect(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    }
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
