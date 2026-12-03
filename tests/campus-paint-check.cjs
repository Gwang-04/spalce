const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawn } = require("node:child_process");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");

(async function () {
  const server = spawn(process.execPath, ["tools/serve.js", "--demo"], {
    cwd: root,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let browser;
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", (data) => {
        const match = String(data).match(/http:\/\/127\.0\.0\.1:\d+/);
        if (match) resolve(match[0]);
      });
      server.on("error", reject);
      server.on("exit", (code) => reject(new Error("Server exited " + code)));
    });
    browser = await chromium.launch({
      channel: process.env.SPLACE_BROWSER_CHANNEL || "chrome",
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1100 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    async function login(target, department = "ai", student = "20261234") {
      await target.fill("#studentId", student);
      await target.selectOption("#department", department);
      await target.click("#loginButton");
      await target.waitForFunction(() => !!window.SPLACE_CAMPUS_CONTEXT);
    }
    async function ready(target = page) {
      await target.waitForFunction(
        () => SPLACE_CAMPUS_CONTEXT.getRemainingMs() === 0,
      );
    }
    async function cell(target, x, y) {
      await target.locator("#mapViewport").scrollIntoViewIfNeeded();
      return target.evaluate(
        ({ x, y }) => {
          const viewport = document.getElementById("mapViewport"),
            scene = document.getElementById("mapScene");
          const { columns, rows } = SPLACE_MAP_CONTEXT;
          const relativeX = (x + 0.5) / columns;
          const relativeY = (y + 0.5) / rows;
          viewport.scrollLeft =
            relativeX * scene.offsetWidth - viewport.clientWidth / 2;
          viewport.scrollTop =
            relativeY * scene.offsetHeight - viewport.clientHeight / 2;
          const rect = scene.getBoundingClientRect();
          return {
            x: rect.left + relativeX * rect.width,
            y: rect.top + relativeY * rect.height,
          };
        },
        { x, y },
      );
    }
    async function clickCell(x, y) {
      const p = await cell(page, x, y);
      await page.mouse.click(p.x, p.y);
    }
    const pixelUrl = (x, y) =>
      base + "/pixel.html?x=" + x + "&y=" + y + "&map=flat-campus-v3";
    await page.goto(base + "/index.html");
    await page.waitForURL("**/login.html?next=**");
    await login(page);
    const seed = await page.evaluate(() => ({
      count: getPixelSnapshot().length,
      common: getCanvasStats("common").claimed,
      info: getCanvasStats("info").claimed,
    }));
    assert.equal(await page.locator("#campusPalette button").count(), 16);
    assert.equal(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.isPainting()),
      false,
    );
    await page.click('#campusPalette [data-color="#EF4444"]');
    assert.equal(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.isPainting()),
      true,
    );
    assert.equal(
      await page.locator(".building-marker").first().isVisible(),
      false,
    );
    await clickCell(50, 200);
    assert.equal(await page.evaluate(() => getPixelAt(50, 200)), null);
    assert.equal(await page.locator("#mapGrid").isVisible(), true);
    await clickCell(50, 200);
    assert.deepEqual(await page.evaluate(() => getPixelAt(50, 200)), {
      x: 50,
      y: 200,
      color: "#EF4444",
      departmentId: "ai",
    });
    assert.equal(
      await page.evaluate(() => getCanvasStats("common").claimed),
      seed.common + 1,
    );
    await clickCell(51, 200);
    assert.equal(await page.evaluate(() => getPixelAt(51, 200)), null);
    await page.reload();
    assert.equal(
      await page.evaluate(() => getPixelAt(50, 200).color),
      "#EF4444",
    );
    assert.ok(
      await page.evaluate(() => SPLACE_CAMPUS_CONTEXT.getRemainingMs() > 0),
    );
    await page.goto(base + "/building.html?building=info");
    assert.equal(
      await page.evaluate(() => getPixelAt(50, 200).color),
      "#EF4444",
    );
    const inside = await page.evaluate(() =>
      Object.keys(getBuildingById("info").territory.cells)
        .map((key) => {
          const [x, y] = key.split(":").map(Number);
          return { x, y };
        })
        .find((p) => !getPixelAt(p.x, p.y)),
    );
    await ready();
    await page.click('#campusPalette [data-color="#14B8A6"]');
    await clickCell(inside.x, inside.y);
    await clickCell(inside.x, inside.y);
    assert.equal(
      await page.evaluate(() => getCanvasStats("info").claimed),
      seed.info + 1,
    );
    assert.equal(
      await page.evaluate(() => getRoomGameSummary().stats.claimed),
      0,
    );
    await page.goto(base + "/ranking.html?building=info");
    assert.equal(
      await page.evaluate(() => getCanvasStats("info").claimed),
      seed.info + 1,
    );
    assert.equal(
      await page.evaluate(() => getPixelSnapshot().length),
      seed.count + 2,
    );
    console.log(
      "PASS real painting on main/building maps, common/building counts, cooldown reload, shared ranking storage and separate room data",
    );

    await page.goto(pixelUrl(50, 200));
    await ready();
    await page.click('#campusPalette [data-color="#FFFFFF"]');
    const anchor = await cell(page, 50, 200);
    const zoomBefore = parseInt(
      await page.locator("#mapZoomLevel").textContent(),
    );
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(
      (before) =>
        parseInt(document.getElementById("mapZoomLevel").textContent) > before,
      zoomBefore,
    );
    await page.mouse.click(anchor.x, anchor.y);
    assert.equal(
      await page.evaluate(() => getPixelAt(50, 200).color),
      "#FFFFFF",
    );
    await ready();
    const beforeDrag = await page.evaluate(() =>
      JSON.stringify(getPixelSnapshot()),
    );
    const drag = await cell(page, 55, 200);
    await page.mouse.move(drag.x, drag.y);
    await page.mouse.down();
    await page.mouse.move(drag.x + 75, drag.y + 20, { steps: 8 });
    await page.mouse.up();
    assert.equal(
      await page.evaluate(() => JSON.stringify(getPixelSnapshot())),
      beforeDrag,
    );
    assert.equal(
      await page.evaluate(() => SPLACE_CAMPUS_CONTEXT.getRemainingMs()),
      0,
    );
    await page.click("#campusBrowseMode");
    assert.equal(
      await page.locator("#campusPaintMode").getAttribute("aria-pressed"),
      "false",
    );
    assert.equal(
      await page.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(1, 1, "#FFFFFF"),
      ),
      false,
    );
    await page.goto(
      base +
        "/login.html?next=" +
        encodeURIComponent("pixel.html?x=50&y=200&map=flat-campus-v3"),
    );
    await login(page, "computer");
    await ready();
    await page.click('#campusPalette [data-color="#FFFFFF"]');
    await clickCell(50, 200);
    assert.equal(
      await page.evaluate(() => getPixelAt(50, 200).departmentId),
      "computer",
    );
    assert.equal(
      await page.evaluate(() => getPixelSnapshot().length),
      seed.count + 2,
    );
    console.log(
      "PASS precise wheel-zoom coordinates, no drag painting, explicit mode switch, white ownership and department overwrite",
    );

    await page.goto(pixelUrl(1215, 951));
    await ready();
    await page.locator("#mapViewport").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => getPixelAt(1215, 951).departmentId),
      "computer",
    );
    assert.deepEqual(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.selectedPixel),
      { x: 1215, y: 951 },
    );
    const storageBefore = await page.evaluate(() =>
      localStorage.getItem(SPLACE_CAMPUS_CONFIG.storageKey),
    );
    assert.equal(
      await page.evaluate(() => {
        const snapshot = readCampusSnapshot();
        return (
          !validateCampusSnapshot({
            ...snapshot,
            coordinateVersion: "wrong",
          }) &&
          !validateCampusSnapshot({
            ...snapshot,
            pixels: [snapshot.pixels[0], snapshot.pixels[0]],
          }) &&
          !validateCampusSnapshot({
            ...snapshot,
            pixels: [{ x: 1216, y: 0, color: "#FFFFFF", departmentId: "ai" }],
          }) &&
          !SPLACE_CAMPUS_CONTEXT.submitPixel(-1, 0, "#FFFFFF")
        );
      }),
      true,
    );
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem(SPLACE_CAMPUS_CONFIG.storageKey),
      ),
      storageBefore,
    );
    await ready();
    const unchanged = await page.evaluate(() =>
      JSON.stringify(getPixelSnapshot()),
    );
    await page.evaluate(() => {
      window.realSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function () {
        throw new Error("quota");
      };
    });
    assert.equal(
      await page.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(0, 0, "#FFFFFF"),
      ),
      false,
    );
    assert.equal(
      await page.evaluate(() => JSON.stringify(getPixelSnapshot())),
      unchanged,
    );
    assert.equal(
      await page.evaluate(() => SPLACE_CAMPUS_CONTEXT.getRemainingMs()),
      0,
    );
    await page.evaluate(() => {
      Storage.prototype.setItem = window.realSetItem;
    });
    console.log(
      "PASS keyboard edge cells, invalid versions/coordinates/duplicates, atomic quota failure with no cooldown",
    );

    const other = await context.newPage();
    await other.goto(base + "/index.html");
    const otherBefore = await other.evaluate(() => getPixelSnapshot().length);
    assert.equal(
      await page.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(0, 0, "#FFFFFF"),
      ),
      true,
    );
    await other.waitForFunction(
      (count) => getPixelSnapshot().length === count + 1,
      otherBefore,
    );
    await other.click('#campusPalette [data-color="#EF4444"]');
    assert.equal(
      await other.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(1, 0, "#EF4444"),
      ),
      false,
    );
    await ready(other);
    assert.equal(
      await other.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(1, 0, "#EF4444"),
      ),
      true,
    );
    await page.waitForFunction(() => !!getPixelAt(1, 0));
    assert.ok(await page.evaluate(() => !!getPixelAt(0, 0)));
    await other.close();
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const url of ["index.html", "pixel.html"]) {
        await page.goto(base + "/" + url);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          ),
          false,
        );
      }
      await page.screenshot({
        path: path.join(root, "tests/artifacts/campus-paint-" + width + ".png"),
        fullPage: true,
      });
    }
    await page.evaluate(() =>
      localStorage.setItem(SPLACE_CAMPUS_CONFIG.storageKey, "{bad"),
    );
    await page.reload();
    assert.match(await page.locator("#pageNotice").textContent(), /저장 자료/);
    assert.equal(
      await page.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(0, 0, "#FFFFFF"),
      ),
      false,
    );
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem(SPLACE_CAMPUS_CONFIG.storageKey),
      ),
      "{bad",
    );
    console.log(
      "PASS sequential tabs and cooldown, all page sizes, corrupted storage preserved with actionable notice",
    );

    const legacyPage = await browser.newPage();
    await legacyPage.goto(base + "/login.html");
    const legacySave = JSON.stringify({
      canvasId: "soongsil-campus",
      coordinateVersion: "flat-campus-v2",
      columns: 304,
      rows: 238,
      updatedAt: "2026-11-01T00:00:00.000Z",
      pixels: [{ x: 123, y: 100, color: "#123456", departmentId: "computer" }],
      cooldowns: {},
    });
    await legacyPage.evaluate((save) => {
      localStorage.setItem("splaceCampus:flat-campus-v2", save);
    }, legacySave);
    await login(legacyPage);
    const splitPixels = await legacyPage.evaluate(() => getPixelSnapshot());
    assert.equal(splitPixels.length, 16);
    for (let y = 400; y < 404; y++) {
      for (let x = 492; x < 496; x++) {
        assert.deepEqual(splitPixels[(y - 400) * 4 + x - 492], {
          x,
          y,
          color: "#123456",
          departmentId: "computer",
        });
      }
    }
    await legacyPage.click('#campusPalette [data-color="#EF4444"]');
    assert.equal(
      await legacyPage.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(493, 401, "#EF4444"),
      ),
      true,
    );
    await legacyPage.reload();
    const saved = await legacyPage.evaluate(() => ({
      original: localStorage.getItem(SPLACE_CAMPUS_CONFIG.legacyStorageKey),
      edits: JSON.parse(localStorage.getItem(SPLACE_CAMPUS_CONFIG.storageKey))
        .pixels,
      painted: getPixelAt(493, 401),
      adjacent: getPixelAt(494, 401),
      claimed: getCanvasStats().claimed,
    }));
    assert.equal(saved.original, legacySave);
    assert.deepEqual(saved.edits, [saved.painted]);
    assert.equal(saved.painted.color, "#EF4444");
    assert.equal(saved.painted.departmentId, "ai");
    assert.equal(saved.adjacent.color, "#123456");
    assert.equal(saved.adjacent.departmentId, "computer");
    assert.equal(saved.claimed, 16);
    await legacyPage.close();
    console.log(
      "PASS old saves expand into 4×4 cells with independent storage and ownership",
    );

    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobile = await touch.newPage();
    mobile.on("pageerror", (e) => errors.push(e.message));
    await mobile.goto(base + "/login.html");
    await login(mobile, "ai", "20269999");
    await mobile.click('#campusPalette [data-color="#EF4444"]');
    await mobile.click("#mapZoomIn");
    await mobile.click("#mapZoomIn");
    let tap = await cell(mobile, 50, 200);
    await mobile.touchscreen.tap(tap.x, tap.y);
    assert.equal(await mobile.evaluate(() => getPixelAt(50, 200)), null);
    assert.equal(await mobile.locator("#mapGrid").isVisible(), true);
    tap = await cell(mobile, 50, 200);
    await mobile.touchscreen.tap(tap.x, tap.y);
    assert.equal(
      await mobile.evaluate(() => getPixelAt(50, 200).color),
      "#EF4444",
    );
    await ready(mobile);
    const mobileBefore = await mobile.evaluate(() =>
      JSON.stringify(getPixelSnapshot()),
    );
    const finger = await cell(mobile, 90, 180);
    const session = await touch.newCDPSession(mobile);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [finger],
    });
    for (let step = 1; step <= 5; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: finger.x - step * 12, y: finger.y }],
      });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    assert.equal(
      await mobile.evaluate(() => JSON.stringify(getPixelSnapshot())),
      mobileBefore,
    );
    assert.equal(
      await mobile.evaluate(() => SPLACE_CAMPUS_CONTEXT.getRemainingMs()),
      0,
    );
    await touch.close();
    const filePage = await browser.newPage();
    await filePage.goto(pathToFileURL(path.join(root, "index.html")).href);
    await filePage.waitForURL("**/login.html?next=**");
    await login(filePage);
    await filePage.click('#campusPalette [data-color="#EF4444"]');
    assert.equal(
      await filePage.evaluate(() =>
        SPLACE_CAMPUS_CONTEXT.submitPixel(10, 10, "#EF4444"),
      ),
      true,
    );
    await filePage.reload();
    assert.equal(
      await filePage.evaluate(() => getPixelAt(10, 10).color),
      "#EF4444",
    );
    await filePage.close();
    assert.deepEqual(errors, []);
    console.log(
      "PASS native touch tap/pan without mispainting, direct file persistence, no runtime/asset errors",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
