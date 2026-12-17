import {test, expect} from "@playwright/test";
import {Client} from "pg";
import {registerInvited} from "./invitation-fixture";

test("a film can be marked watched and a draw can be scheduled", async ({page}) => {
  const url = new URL(process.env.DATABASE_URL!);
  expect(["localhost", "127.0.0.1"]).toContain(url.hostname);
  const db = new Client({connectionString:url.toString()});
  await db.connect();
  const email = "film-" + Date.now() + "@example.test";
  try {
    const registration = await registerInvited(page.request, {
      headers:{Origin:"http://localhost:3000"},
      data:{email,name:"בדיקה",password:"Only local test 483!"},
    });
    expect(registration.ok()).toBe(true);
    await page.setViewportSize({width:390,height:844});
    await page.goto("/tasks");
    await page.locator(".bottom-nav button").click();
    await page.getByRole("link",{name:"גלגל הסרטים"}).click();
    const rows = page.locator(".cinema-row");
    await expect(rows).toHaveCount(100);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole("searchbox").fill("Inception");
    await expect(rows).toHaveCount(1);
    await rows.click();
    await page.reload();
    await expect(rows.first()).toHaveAttribute("aria-pressed","true");
    await page.locator(".cinema select").selectOption({label:"מתח"});
    await page.getByRole("button",{name:"סיבוב גלגל"}).click();
    const winner=page.locator(".cinema-ticket h2");
    await expect(winner).toBeVisible();
    const title = await winner.innerText();
    expect(title).not.toBe("התחלה");
    await page.screenshot({path:"test-results/cinema-390.png"});
    await page.getByRole("link",{name:"קביעת ערב סרט"}).click();
    const event = page.locator(".event-editor-modal[open]");
    await expect(event.getByLabel("שם אירוע",{exact:true})).toHaveValue("ערב סרט · "+title);
    await event.getByRole("button",{name:/שמיר/}).click();
    await expect(page.locator(".date-agenda")).toContainText(title);
  } finally {
    await db.query('DELETE FROM "User" WHERE email=$1',[email]);
    await db.query('DELETE FROM "Invitation" WHERE email=$1',[email]);
    await db.end();
  }
});
