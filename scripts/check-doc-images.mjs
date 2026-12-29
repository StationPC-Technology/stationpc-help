// Read ego-browser skill and select an existing task space and a blank page.
// Append the following call to this script and pipe it to ego-browser nodejs.
// await checkDocImages((await useTaskSpace('name')).page('p2'), 'http://localhost:3458');
import assert from 'node:assert/strict';

async function checkDocImages(page, origin) {
  const guide = '/desktop/quick-start/da400-install';
  const backup = '/zh/portable/backup/sd-backup';
  const trigger = '.prose img[aria-haspopup="dialog"]:is([src$="package-contents.png"],[data-original-src$="my-files.png"],[src$="immersive-translate/desktop.png"],[src$="sd-backup/1-1.jpg"])';
  const modal = 'dialog.doc-viewer[open]';
  const viewerImage = modal + ' img';

  async function visit(path) {
    await page.goto(origin + path);
    await page.waitForSelector(trigger);
    assert.equal(
      await page.evaluate(
        (selector) => getComputedStyle(document.querySelector(selector)).cursor,
        trigger,
      ),
      'zoom-in',
    );
  }

  async function checkOpen() {
    await page.waitForSelector(viewerImage);
    await page.evaluate(async (selector) => document.querySelector(selector).decode(), viewerImage);
    const info = await page.evaluate(
      ([selector, original]) => {
        const img = document.querySelector(selector);
        const source = document.querySelector(original);
        return {
          src: img.src,
          expected: new URL(source.dataset.originalSrc || source.src, location.href).href,
          overflow: getComputedStyle(document.documentElement).overflow,
          width: img.getBoundingClientRect().width,
        };
      },
      [viewerImage, trigger],
    );
    assert.equal(info.src, info.expected);
    assert.equal(info.overflow, 'hidden');
    return info.width;
  }

  async function checkClosed() {
    await page.waitForSelector(modal, { state: 'detached' });
    assert(
      await page.evaluate(
        (selector) => document.activeElement === document.querySelector(selector),
        trigger,
      ),
    );
    assert.notEqual(
      await page.evaluate(() => getComputedStyle(document.documentElement).overflow),
      'hidden',
    );
  }

  await visit('/it' + guide);
  await page.click(trigger);
  const italianWidth = await checkOpen();
  await page.click(modal + ' button[aria-label="Ingrandisci"]');
  await page.waitForFunction((width) => document.querySelector('dialog.doc-viewer img').getBoundingClientRect().width > width, italianWidth);
  await page.click(modal + ' button[aria-label="Riduci"]');
  await page.click(modal + ' button[aria-label="Chiudi"]');
  await checkClosed();

  await visit('/zh' + guide);
  await page.focus(trigger);
  const scroll = await page.evaluate(() => scrollY);
  await page.keyboard.press('Enter');
  const initial = await checkOpen();
  await page.click(modal + ' button[aria-label="放大"]');
  await page.keyboard.press('=');
  const rect = () =>
    page.evaluate(
      (selector) => document.querySelector(selector).getBoundingClientRect().toJSON(),
      viewerImage,
    );
  const big = await rect();
  assert(big.width > initial * 2);
  const [x, y] = await page.evaluate(() => [innerWidth / 2, innerHeight / 2]);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 80);
  await page.mouse.up();
  assert((await rect()).x > big.x || (await rect()).y > big.y);
  await page.keyboard.press('Escape');
  await checkClosed();
  assert.equal(await page.evaluate(() => scrollY), scroll);
  for (const path of [
    '/zh/desktop/app-guide/files',
    '/zh/desktop/explore/immersive-translate',
    guide,
    '/ja' + guide,
    backup,
  ]) {
    await visit(path);
    await page.click(trigger);
    await checkOpen();
    await page.mouse.click(4, 12, { label: 'close viewer' });
    await checkClosed();
    console.log(path);
  }

  await page.evaluate((selector) => {
    const img = document.querySelector(selector);
    const container = document.createElement('div');
    container.id = 'fixture';
    container.innerHTML =
      '<a href="#fixture"><img width="100"></a><button><img></button>' +
      '<img width="24"><img alt="Logo"><img class="icon"><img aria-hidden="true"><img data-no-zoom>';
    img.closest('.prose').prepend(container);
    for (const item of container.querySelectorAll('img')) item.src = img.src;
    return Promise.all([...container.querySelectorAll('img')].map((item) => item.decode()));
  }, trigger);
  assert.equal(
    await page.evaluate(() => document.querySelectorAll('#fixture img[role="button"]').length),
    0,
  );
  await page.click('#fixture a img');
  await page.waitForFunction(() => location.hash === '#fixture');
  assert.equal(await page.evaluate(() => document.querySelectorAll('dialog[open]').length), 0);

  await visit(backup);
  await page.evaluate(() =>
    [...document.querySelectorAll('a[href="/zh/portable/backup/syncthing"]')].at(-1).click(),
  );
  await page.waitForSelector('.prose img[src$="/syncthing/1.png"]');
  await page.evaluate(() => history.back());
  await page.waitForSelector('.prose img[src$="/sd-backup/1-1.jpg"]');
  await page.press(trigger, 'Space');
  await checkOpen();
  await page.evaluate(() => history.forward());
  await page.waitForSelector('.prose img[src$="/syncthing/1.png"]');
  await page.waitForSelector(modal, { state: 'detached' });

  await page.cdp('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  try {
    await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    await visit('/zh' + guide);
    await page.click(trigger);
    const start = await checkOpen();
    const touch = (type, xs) =>
      page.cdp('Input.dispatchTouchEvent', {
        type,
        touchPoints: xs.map((x, id) => ({ id, x, y: 425 })),
      });
    await touch('touchStart', [155, 235]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [155 - i * 12, 235 + i * 12]);
    await touch('touchEnd', []);
    const zoomed = await rect();
    assert(zoomed.width > start * 2);
    await touch('touchStart', [200]);
    await touch('touchMove', [280]);
    await touch('touchEnd', []);
    assert((await rect()).x > zoomed.x + 30);
    await page.click(modal + ' button[aria-label="关闭"]');
    await checkClosed();
  } finally {
    await page.cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.cdp('Emulation.clearDeviceMetricsOverride');
  }
}
