const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const routes = [
  ['resume', '[data-module="resume"]'],
  ['resume/history', '.history-page'],
  ['jobs', '[data-module="jobs"]'],
  ['jobs/new', '[data-module="jobs-create"]'],
  ['matching', '[data-module="matching"]'],
  ['diagnosis', '[data-module="diagnosis"]'],
  ['analytics', '[data-module="analytics"]'],
  ['', '[data-module="home"]'],
];

async function run() {
  const base = process.env.T5_SMOKE_URL;
  assert.ok(base, 'Run via product-shell-smoke.cjs routes');
  const browser = await chromium.launch(require('./browser-options.cjs'));
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    const scripts = new Set();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.request().resourceType() !== 'script') return;
      if (!response.ok()) errors.push(response.url());
      scripts.add(response.url());
    });
    await page.goto(base);
    await page.locator('[data-module="home"]').waitFor();
    const skip = page.locator('.skip-link');
    await skip.focus();
    assert.ok(
      await skip.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return document.elementFromPoint(rect.left + 8, rect.top + 8) === el;
      }),
      'Skip link must be above the sticky header',
    );
    await skip.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content');
    const initial = scripts.size;
    for (const [path, selector] of routes) {
      await page.evaluate((route) => {
        location.hash = '/' + route;
      }, path);
      await page.locator('#module-view ' + selector).waitFor();
      assert.equal(await page.locator('#primary-navigation [aria-current=page]').count(), 1);
    }
    assert.ok(scripts.size > initial, 'Feature scripts should load after the home page');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const nav = page.locator('#primary-navigation');
    assert.equal(await nav.locator('a:visible').count(), 6);
    for (const [path, selector] of routes) {
      if (path.includes('/')) {
        await page.evaluate((route) => {
          location.hash = '/' + route;
        }, path);
      } else {
        await nav.locator('[data-view="' + (path || 'home') + '"]').click();
      }
      await page.locator('#module-view ' + selector).waitFor();
      if (path === 'jobs') {
        await page.locator('.job-option').first().click();
        await page.locator('.job-action-jump').click();
        assert.ok(
          await page.locator('.job-detail-actions').evaluate((el) => {
            const rect = el.getBoundingClientRect();
            const nav = document.querySelector('#primary-navigation').getBoundingClientRect();
            return document.activeElement === el && rect.top >= 58 && rect.bottom <= nav.top;
          }),
        );
      }
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Overflow: ' + path,
      );
    }
    assert.equal(
      await page.locator('.journey').evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    );
    const settings = page.getByRole('button', { name: '设置', exact: true });
    await settings.click();
    await page.locator('dialog[open]').first().waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    assert.ok(await settings.evaluate((el) => document.activeElement === el));
    await page.keyboard.press('Control+k');
    const search = page.getByRole('textbox', { name: '查找页面' });
    await search.fill('历史简历');
    await search.press('Enter');
    await page.locator('.history-page').waitFor();
    await page.waitForFunction(() => document.activeElement?.tagName === 'H1');
    await page.getByRole('button', { name: '保存并退出', exact: true }).click();
    await page.getByRole('button', { name: '继续使用' }).click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.ok(
      await page.evaluate(
        () => document.activeElement?.getAttribute('aria-label') === '保存并退出',
      ),
    );
    assert.deepEqual(errors, []);
    console.log('PASS: visited all lazy routes and returned home without script errors.');
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
