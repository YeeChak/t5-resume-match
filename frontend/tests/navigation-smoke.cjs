// Reflow, keyboard navigation and focus restoration at both navigation breakpoints.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.T5_SMOKE_URL;
(async () => {
  assert.ok(base, 'Run via product-shell-smoke.cjs navigation');
  const browser = await chromium.launch(require('./browser-options.cjs'));
  try {
    const page = await browser.newPage();
    for (const width of [320, 390, 768, 850, 851, 1001, 1280, 1920]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto(base);
      const nav = page.locator('#primary-navigation');
      const options = nav.locator('a');
      await options.first().waitFor();
      assert.equal(await options.count(), 6);
      const before = await nav.boundingBox();
      assert.equal(before.y > 600, width <= 850);
      await page.getByRole('button', { name: '快速跳转' }).click();
      const input = page.getByRole('textbox', { name: '查找页面' });
      await input.fill('不存在的功能');
      await page.getByText(/没有找到页面/).waitFor();
      await input.fill('薪资');
      await input.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.locator('#analytics-salary').waitFor();
      assert.deepEqual(await nav.boundingBox(), before);
      assert.equal(
        await page.locator('[data-view=analytics]').getAttribute('aria-current'),
        'page',
      );
      for (const [index, selector] of [
        '.desk',
        '.resume-grid',
        '.job-browser',
        '.matching-page',
        '.diagnosis-page',
        '.market-dashboard',
      ].entries()) {
        await options.nth(index).click();
        await page.locator(selector).waitFor();
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          width + ' ' + selector,
        );
      }
      await page.keyboard.press('Control+k');
      await input.waitFor();
      await page.keyboard.press('Escape');
      await input.waitFor({ state: 'hidden' });
    }
    console.log('PASS responsive navigation and keyboard shortcuts');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
