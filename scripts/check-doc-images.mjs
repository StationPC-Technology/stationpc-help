// Run with a local preview and Playwright Chromium installed in a separate npm prefix:
// NODE_PATH=/path/to/node_modules node scripts/check-doc-images.mjs http://localhost:3458
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.argv[2] ?? 'http://localhost:3458';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const guide = '/desktop/quick-start/da400-install';
const backup = '/zh/portable/backup/sd-backup';

async function check(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const trigger = page.locator('.prose img[aria-haspopup="dialog"]').first();
  const dialog = page.locator('dialog.doc-viewer[open]');
  const image = dialog.locator('img');

  async function visit(path) {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.waitFor();
    assert.equal(await trigger.evaluate((img) => getComputedStyle(img).cursor), 'zoom-in');
  }

  async function checkOpen() {
    await image.evaluate((img) => img.decode());
    assert.equal(
      await image.evaluate((img) => img.src),
      await trigger.evaluate((img) => new URL(img.dataset.originalSrc || img.src, location.href).href),
    );
    assert.equal(
      await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
      'hidden',
    );
  }

  async function checkClosed() {
    await dialog.waitFor({ state: 'detached' });
    assert(await trigger.evaluate((img) => document.activeElement === img));
    assert.notEqual(
      await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
      'hidden',
    );
  }

  await visit('/zh' + guide);
  if (mobile) {
    await trigger.tap();
    await checkOpen();
    const session = await page.context().newCDPSession(page);
    const touch = (type, xs) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: xs.map((x, id) => ({ id, x, y: 425 })),
      });
    const start = await image.boundingBox();
    await touch('touchStart', [155, 235]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [155 - i * 12, 235 + i * 12]);
    await touch('touchEnd', []);
    const zoomed = await image.boundingBox();
    assert(zoomed.width > start.width * 2);
    await touch('touchStart', [200]);
    await touch('touchMove', [280]);
    // Hold before releasing so Chromium doesn't interpret the drag as a fling.
    await page.waitForTimeout(250);
    await touch('touchEnd', []);
    assert((await image.boundingBox()).x > zoomed.x + 30);
    await dialog.getByRole('button', { name: '关闭' }).tap();
    await checkClosed();
  } else {
    const scroll = await page.evaluate(() => scrollY);
    await trigger.press('Enter');
    await checkOpen();
    await page.keyboard.press('+');
    await page.keyboard.press('+');
    const zoomed = await image.boundingBox();
    await page.mouse.move(700, 450);
    await page.mouse.down();
    await page.mouse.move(830, 530, { steps: 5 });
    await page.mouse.up();
    assert((await image.boundingBox()).x > zoomed.x + 50);
    await page.keyboard.press('Escape');
    await checkClosed();
    assert.equal(await page.evaluate(() => scrollY), scroll);

    for (const path of ['/zh/desktop/app-guide/files', guide, '/ja' + guide, backup]) {
      await visit(path);
      await trigger.click();
      await checkOpen();
      await page.mouse.click(4, 12);
      await checkClosed();
    }

    // Add fixtures only to the browser DOM, leaving all translated pages untouched.
    await trigger.evaluate((img) => {
      const container = document.createElement('div');
      container.id = 'fixture';
      container.innerHTML =
        '<a href="#fixture"><img width="100"></a><button><img></button>' +
        '<img width="24"><img alt="Logo"><img class="icon"><img aria-hidden="true"><img data-no-zoom>';
      img.closest('.prose').prepend(container);
      for (const item of container.querySelectorAll('img')) item.src = img.src;
    });
    await page
      .locator('#fixture img')
      .evaluateAll((items) => Promise.all(items.map((img) => img.decode())));
    assert.equal(await page.locator('#fixture img[role="button"]').count(), 0);
    await page.locator('#fixture a img').click();
    await page.waitForURL('**#fixture');
    assert.equal(await dialog.count(), 0);

    await visit(backup);
    await page.locator('a[href="/zh/portable/backup/syncthing"]').last().click();
    await page.locator('.prose img[src*="/syncthing/"]').first().waitFor();
    await page.goBack();
    await page.locator('.prose img[src*="/sd-backup/"]').first().waitFor();
    await trigger.press('Space');
    await checkOpen();
    await page.goForward();
    await page.locator('.prose img[src*="/syncthing/"]').first().waitFor();
    await dialog.waitFor({ state: 'detached' });
  }
  await page.close();
}

try {
  await check(false);
  await check(true);
} finally {
  await browser.close();
}
