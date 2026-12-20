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
    await page.locator('.bottom-nav a[href="/movies"]').click();
    const rows = page.locator(".cinema-row");
    await expect(rows).toHaveCount(100);
    await expect(rows.nth(0)).toContainText("The Shawshank Redemption");
    await expect(rows.nth(0)).toContainText("IMDb 9.3");
    await expect(rows.nth(2)).toContainText("The Dark Knight");
    await expect(page.getByRole("link",{name:"נתוני 17.12.2026"})).toBeVisible();
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole("searchbox").fill("Inception");
    await expect(rows).toHaveCount(1);
    await rows.locator('.film-open').click();
    const sheet=page.locator('.film-sheet[open]');
    await expect(sheet).toContainText("גנב שחודר לחלומות");
    await expect(sheet.locator('img')).toHaveAttribute('src',/tt1375666/);
    if(process.env.CHECK_POSTER)await expect.poll(()=>sheet.locator("img").evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({path:"test-results/film-details.png"});
    await sheet.getByLabel("סגירה").click();
    await expect(rows.locator('.film-watched')).toHaveAttribute('aria-pressed','false');
    await rows.locator('.film-watched').click();
    await page.reload();
    await page.getByRole("searchbox").fill("Inception");
    await expect(rows.first().locator(".film-watched")).toHaveAttribute("aria-pressed","true");

    await page.evaluate(()=>{
      const key=Object.keys(localStorage).find(value=>value.startsWith("sbo:cinema:"))!;
      localStorage.setItem(key,JSON.stringify(["Inception","The Return of the King","Jojo Rabbit"]));
    });
    await page.reload();
    await expect(page.locator(".cinema progress")).toHaveAttribute("value","2");
    await page.getByRole("searchbox").fill("The Return of the King");
    await expect(rows.locator(".film-watched")).toHaveAttribute("aria-pressed","true");
    await page.getByRole("searchbox").fill("");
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
