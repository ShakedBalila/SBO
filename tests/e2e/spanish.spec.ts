import { test, expect } from '@playwright/test';
import { Client } from 'pg';
import { registerInvited } from './invitation-fixture';
import { audioEntries } from '../../src/lib/spanish/catalog';

test('audio-first scenes, local recording fallback, and account-scoped vocabulary', async ({ page, browser, baseURL, browserName }, info) => {
  test.setTimeout(120_000);
  const dbUrl = new URL(process.env.DATABASE_URL!);
  expect(['localhost', '127.0.0.1']).toContain(dbUrl.hostname);
  const db = new Client({ connectionString: dbUrl.href });
  const stamp = Date.now();
  const emails = [`spanish-${stamp}@example.test`, `spanish-isolated-${stamp}@example.test`];
  const visitor = await browser.newContext({ baseURL });
  const origin = new URL(baseURL!).origin;
  const register = (request: typeof page.request, email: string) =>
    registerInvited(request, { headers: { Origin: origin }, data: { name: 'תרגול ספרדית', email, password: 'Local Testing 458!' } });

  await db.connect();
  try {
    expect((await visitor.request.get('/api/spanish')).status()).toBe(401);
    expect((await register(page.request, emails[0])).ok()).toBe(true);
    expect((await register(visitor.request, emails[1])).ok()).toBe(true);
    expect((await page.request.post('/api/spanish', {
      headers: { Origin: 'https://unrelated.example' }, data: { action: 'save', id: 'coffee', saved: true },
    })).status()).toBe(403);
    expect((await page.request.post('/api/spanish', {
      headers: { Origin: origin }, data: { action: 'save', id: 'unknown', saved: true },
    })).status()).toBe(400);

    await page.addInitScript(() => {
      const state = { requests: 0, releases: 0 };
      const playbacks: { src: string; rate: number; status: string }[] = [];
      Object.defineProperty(window, 'spanishPlaybackTest', { value: playbacks });
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        const observed = {src: this.src, rate: this.playbackRate, status: 'starting'};
        playbacks.push(observed);
        const result = play.call(this);
        result.then(() => observed.status = 'playing', error => observed.status = error.name);
        return result;
      };
      Object.defineProperty(window, 'spanishMicrophoneTest', { value: state });
      const stream = { getTracks: () => [{ stop: () => state.releases++ }] };
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
        getUserMedia: async () => {
          if (++state.requests === 1) throw new DOMException('Denied', 'NotAllowedError');
          return stream;
        },
      } });
      class TestRecorder extends EventTarget {
        static isTypeSupported() { return true; }
        state = 'inactive';
        mimeType = 'audio/mp4';
        onstop: (() => void) | null = null;
        ondataavailable: ((event: { data: Blob }) => void) | null = null;
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          this.ondataavailable?.({ data: new Blob(['fixture'], { type: this.mimeType }) });
          this.onstop?.();
        }
      }
      Object.defineProperty(window, 'MediaRecorder', { value: TestRecorder, configurable: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const tasks = await page.goto('/tasks');
    expect(tasks?.headers()['permissions-policy']).toContain('microphone=()');
    const navigation = page.waitForResponse(response => new URL(response.url()).pathname === '/spanish' && response.request().isNavigationRequest());
    await page.getByRole('navigation', { name: 'ניווט בנייד' }).getByRole('link', { name: 'ספרדית' }).click();
    expect((await navigation).headers()['permissions-policy']).toContain('microphone=(self)');

    const module = page.locator('.spanish-module');
    await expect(module.getByRole('heading', { name: 'ספרדית מהרחוב' })).toBeVisible();
    await expect(module.locator('.spanish-section-grid button')).toHaveCount(10);
    for (const width of [320, 375, 390, 430, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await module.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      if (width <= 430) {
        const bar = page.getByRole('navigation', { name: 'ניווט בנייד' });
        await expect(bar.getByRole('link')).toHaveText(['משימות', 'מים', 'רכב', 'סרטים', 'ספרדית']);
        expect(await bar.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
    }
    await expect(module.getByLabel('כתוביות בספרדית')).toBeEnabled();
    await page.screenshot({ path: info.outputPath('spanish-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: info.outputPath('spanish-mobile.png'), fullPage: true });
    await expect(module.getByLabel('כתוביות בספרדית')).toBeEnabled();
    await module.getByLabel('כתוביות בספרדית').click();
    await expect(module.getByLabel('כתוביות בספרדית')).toBeChecked();
    await expect(module.locator('.spanish-line[lang="es"][dir="ltr"]').first()).toBeVisible();
    await module.getByLabel('סלנג גס').click();
    await expect(module.getByLabel('סלנג גס')).toBeChecked();
    await expect(module.getByLabel('כתוביות בספרדית')).toBeChecked();
    await module.getByLabel('סלנג גס').click();
    await expect(module.getByLabel('סלנג גס')).not.toBeChecked();
    await expect(module.getByLabel('סלנג גס')).toBeEnabled();
    const scenesButton = module.getByRole('button', { name: 'שיחות מהיום־יום' });
    await scenesButton.focus();
    await expect(scenesButton).toBeFocused();
    await scenesButton.press('Enter');

    for (const scene of ['בית קפה', 'מפגש עם חברים', 'היכרות ופלרטוט קל']) {
      await module.getByRole('button', { name: new RegExp(scene) }).click();
      if (scene === 'בית קפה') await page.screenshot({ path: info.outputPath('spanish-cafe.png'), fullPage: true });
      if (scene === 'בית קפה') {
        await module.getByRole('button', { name: 'השמעת השיחה' }).click();
        const playbackState = () => page.evaluate(() =>
          (window as unknown as {spanishPlaybackTest: {status: string}[]}).spanishPlaybackTest.map(clip => clip.status));
        if (browserName === 'chromium') await expect.poll(playbackState).toEqual(['playing']);
        await module.getByRole('button', { name: 'השמעה איטית' }).click();
        if (browserName === 'chromium') await expect.poll(playbackState).toEqual(['playing', 'playing']);
        await module.getByRole('button', { name: 'האזנה לאפשרות 1' }).click();
        if (browserName === 'chromium') await expect.poll(playbackState).toEqual(['playing', 'playing', 'playing']);
        const playbacks = await page.evaluate(() => (window as unknown as { spanishPlaybackTest: { src: string; rate: number }[] }).spanishPlaybackTest);
        expect(playbacks.map(({src,rate}) => [new URL(src).pathname, rate])).toEqual([
          ['/spanish/audio/cafe-order.mp3', 1],
          ['/spanish/audio/cafe-order.mp3', .75],
          ['/spanish/audio/cafe-order-intent-0.mp3', 1],
        ]);
        await module.getByRole('button', { name: 'הקלטת תשובה' }).click();
        await expect(module.getByRole('status')).toContainText('המיקרופון לא אושר');
        await module.getByRole('button', { name: 'הקלטת תשובה' }).click();
        await expect(module.getByRole('status')).toHaveText('המיקרופון פעיל');
        await module.getByRole('button', { name: 'עצירת הקלטה' }).click();
        await expect(module.locator('audio')).toHaveAttribute('src', /^blob:/);
        await module.getByRole('button', { name: 'הקלטת תשובה' }).click();
        await expect(module.getByRole('status')).toHaveText('המיקרופון פעיל');
      }
      for (let turn = 0; turn < 3; turn++) {
        await module.getByRole('button', { name: 'בחירה ' + [1, 3, 2][turn], exact: true }).click();
        await expect(module.getByText('זיהית את הכוונה.', { exact: false })).toBeVisible();
        await module.getByText('תשובות אפשריות', { exact: true }).click();
        await expect(module.getByRole('button', { name: 'דוגמה בספרדית', exact: true })).toBeVisible();
        await module.getByRole('button', { name: turn === 2 ? 'סיום סצנה' : 'לתור הבא' }).click();
      }
      await expect(module.getByText('סיימת את הסצנה.')).toBeVisible();
      await module.getByRole('button', { name: 'בחירת סצנה' }).click();
    }
    const microphone = await page.evaluate(() => (window as unknown as { spanishMicrophoneTest: { requests: number; releases: number } }).spanishMicrophoneTest);
    expect(microphone).toEqual({ requests: 3, releases: 2 });
    await expect.poll(async () => Object.keys((await (await page.request.get('/api/spanish')).json()).progress).length).toBe(9);
    await module.getByRole('button', { name: 'חזרה לספרדית' }).click();
    await module.getByRole('button', { name: 'מילון' }).click();
    await module.getByRole('searchbox').fill('tinto');
    await expect(module.locator('.spanish-expression')).toHaveCount(1);
    await module.getByRole('button', { name: 'שמירה למילים שלי' }).click();
    await expect(module.getByRole('button', { name: 'הסרה מהמילים שלי' })).toBeEnabled();
    expect((await (await visitor.request.get('/api/spanish')).json()).saved).toEqual([]);
    await page.reload();
    await module.getByRole('button', { name: 'המילים שלי' }).click();
    await expect(module.getByRole('button', { name: 'משחק האזנה' })).toBeVisible();
    await expect(module.getByRole('button', { name: 'היזכרות בקול' })).toBeVisible();
    await expect(module.getByRole('button', { name: 'הסרה מהמילים שלי' })).toBeEnabled();
    await module.getByRole('button', { name: 'הסרה מהמילים שלי' }).click();
    await expect(module.getByText('אפשר לשמור ביטויים מתוך המילון או הסלנג.')).toBeVisible();
    const independent = await (await visitor.request.get('/api/spanish')).json();
    expect(independent.progress).toEqual({});
    expect(independent.saved).toEqual([]);
    const study = await (await page.request.get('/api/spanish')).json();
    expect(Object.values(study.progress).every(entry => (entry as {attempts:number}).attempts === 1)).toBe(true);
    expect(study.saved).toEqual([]);

    await module.getByRole('button', { name: 'חזרה לספרדית' }).click();
    await module.getByRole('button', { name: 'משחקי למידה' }).click();
    expect(await module.locator('.spanish-section-grid button').count()).toBe(6);
    await module.getByRole('button', { name: 'איך אומרים בספרדית?' }).click();
    await expect(module.getByRole('button', { name: 'הקלטת תשובה' })).toBeVisible();
    await module.getByRole('button', { name: 'להמשך' }).click();
    await expect(module.getByRole('status')).toContainText('0 נקודות');

    await module.getByRole('button', { name: 'חזרה לספרדית' }).click();
    await module.getByRole('button', { name: 'שירים' }).click();
    await expect(module.getByText('מסך השירים ייפתח כשתהיה הקלטה מושרת מתאימה עם רישיון.')).toBeVisible();
    const back = page.waitForResponse(response => new URL(response.url()).pathname === '/tasks' && response.request().isNavigationRequest());
    await page.getByRole('navigation', { name: 'ניווט בנייד' }).getByRole('link', { name: 'משימות' }).click();
    expect((await back).headers()['permissions-policy']).toContain('microphone=()');
  } finally {
    await visitor.close();
    try {
      await db.query('DELETE FROM "User" WHERE email=ANY($1)', [emails]);
      await db.query('DELETE FROM "Invitation" WHERE email=ANY($1)', [emails]);
    } finally {
      await db.end();
    }
  }
});

test('every authored lesson clip is available as MP3', async ({ request }) => {
  const ids = audioEntries().map(clip => clip.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (let start = 0; start < ids.length; start += 8) {
    await Promise.all(ids.slice(start, start + 8).map(async id => {
      const clip = await request.get('/spanish/audio/' + id + '.mp3');
      expect(clip.ok(), id).toBe(true);
      expect(clip.headers()['content-type']).toContain('audio/mpeg');
      expect((await clip.body()).length, id).toBeGreaterThan(1000);
    }));
  }
});
