// 개발용 도안을 고해상도 PNG로 내보냅니다. 앱 실행에는 Playwright가 필요 없습니다.
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
(async function () {
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.SPLACE_BROWSER_CHANNEL || "chromium",
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1520, height: 1190 },
      deviceScaleFactor: 2,
    });
    await page.goto(
      pathToFileURL(
        path.resolve(__dirname, "../assets/soongsil-flat-source.svg"),
      ).href,
    );
    await page.screenshot({
      path: path.resolve(__dirname, "../assets/soongsil-campus-flat.png"),
    });
    console.log("Rendered assets/soongsil-campus-flat.png (3040 x 2380)");
  } finally {
    await browser.close();
  }
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
