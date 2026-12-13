const { chromium } = require('playwright');

const domains = [
  'https://subeditor.arowinglobal.com',
  'https://teamlead.arowinglobal.com',
  'https://telecaller.arowinglobal.com'
];

const widths = [360, 390, 430];

(async () => {
  const browser = await chromium.launch({ headless: true });

  for (const domain of domains) {
    for (const width of widths) {
      const page = await browser.newPage({
        viewport: { width, height: 800 }
      });

      const errors = [];
      page.on('pageerror', e => errors.push(e.message));

      try {
        const response = await page.goto(domain, {
          waitUntil: 'networkidle',
          timeout: 30000
        });

        const result = await page.evaluate(() => ({
          pageWidth: document.documentElement.clientWidth,
          contentWidth: document.documentElement.scrollWidth,
          horizontalOverflow:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth
        }));

        console.log(`\n${domain} | ${width}px`);
        console.log('HTTP:', response.status());
        console.log('Overflow:', result.horizontalOverflow);
        console.log('Page width:', result.pageWidth);
        console.log('Content width:', result.contentWidth);
        console.log('JS errors:', errors.length ? errors : 'None');

      } catch (e) {
        console.log('FAILED:', domain, width, e.message);
      }

      await page.close();
    }
  }

  await browser.close();
})();
