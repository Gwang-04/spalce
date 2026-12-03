// 층 도면의 실제 입력, 저장 분리, 집계를 브라우저에서 확인합니다.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");

async function login(page, base) {
  await page.goto(base + "/login.html");
  await page.fill("#studentId", "20261234");
  await page.selectOption("#department", "ai");
  await page.click("#loginButton");
  await page.waitForURL("**/index.html");
}

async function openFloor(page, base, building, floor) {
  await page.goto(
    base + "/floor.html?building=" + building + "&floor=" + floor,
  );
  await page.waitForFunction(() => !!window.SPLACE_FLOOR_CONTEXT);
}

async function pointOnPlan(page, cell) {
  await page.locator("#floorViewport").scrollIntoViewIfNeeded();
  return page.evaluate(({ x, y }) => {
    const ctx = SPLACE_FLOOR_CONTEXT;
    const layout = getSpaceFloor(ctx.buildingId, ctx.floorId).layout;
    const scene = document.getElementById("floorScene");
    const view = document.getElementById("floorViewport");
    const relX = ((x + 0.5) * ctx.cellSize) / layout.width;
    const relY = ((y + 0.5) * ctx.cellSize) / layout.height;
    view.scrollLeft = relX * scene.clientWidth - view.clientWidth / 2;
    view.scrollTop = relY * scene.clientHeight - view.clientHeight / 2;
    const before = scene.getBoundingClientRect();
    const initialY = before.top + relY * before.height;
    if (initialY < 24 || initialY > innerHeight - 24)
      window.scrollBy(0, initialY - innerHeight / 2);
    const rect = scene.getBoundingClientRect();
    return {
      x: rect.left + relX * rect.width,
      y: rect.top + relY * rect.height,
    };
  }, cell);
}

async function clickCell(page, cell, touch = false) {
  const point = await pointOnPlan(page, cell);
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

const snapshot = (page) =>
  page.evaluate(() => SPLACE_FLOOR_CONTEXT.getSnapshot());
const noCooldown = (page) =>
  page.waitForFunction(() => SPLACE_FLOOR_CONTEXT.getRemainingMs() === 0);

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
      viewport: { width: 1440, height: 1080 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await login(page, base);

    const initial = await page.evaluate(() => getFloorGameSummary(null));
    assert.equal(initial.floorCount, 23);
    assert.equal(initial.groups.length, 5);
    assert.ok(initial.stats.capacity > 0);
    assert.equal(initial.stats.claimed, 0);
    await page.goto(base + "/building.html?building=info");
    await page.click("#buildingCanvasLink");
    await page.waitForURL("**/floor.html?building=info&floor=1");
    assert.equal(await page.locator("#enterRoomCanvas").count(), 0);
    const otherTab = await context.newPage();
    await openFloor(otherTab, base, "info", "1");

    const roomCell = { x: 147, y: 42 };
    const readRoomCell = () =>
      page.locator("#floorPixels").evaluate((canvas, cell) => {
        const size = SPLACE_FLOOR_CONTEXT.cellSize;
        return Array.from(
          canvas
            .getContext("2d")
            .getImageData(cell.x * size + 2, cell.y * size + 2, 1, 1).data,
        );
      }, roomCell);
    assert.deepEqual(await readRoomCell(), [37, 99, 235, 255]);
    assert.deepEqual(await snapshot(page), []);
    await page.click('[data-floor-mode="ownership"]');
    assert.deepEqual(await readRoomCell(), [0, 0, 0, 0]);
    const corridor = await page.evaluate(() => {
      const floor = getSpaceFloor("info", "1");
      const grid = getFloorGrid(floor);
      const rooms = getFloorRoomIndex(floor);
      const middle = grid.firstCell.y * grid.columns + grid.firstCell.x;
      for (let d = 1; d < grid.mask.length; d++) {
        const at = middle + d;
        if (grid.mask[at] && !rooms.byCell[at])
          return { x: at % grid.columns, y: Math.floor(at / grid.columns) };
      }
      throw new Error("Missing interior cell outside rooms");
    });
    await page.locator('#floorPalette [data-color="#EF4444"]').click();
    assert.equal(await page.locator("#floorGrid").isVisible(), true);
    await page.selectOption("#floorGridMode", "off");
    assert.equal(await page.locator("#floorGrid").isVisible(), false);
    await page.selectOption("#floorGridMode", "auto");
    await clickCell(page, roomCell);
    assert.deepEqual(await readRoomCell(), [239, 68, 68, 255]);
    assert.deepEqual(await snapshot(page), [
      {
        ...roomCell,
        color: "#EF4444",
        departmentId: "ai",
        roomId: "info-1-101",
      },
    ]);
    await otherTab.waitForFunction(
      () => SPLACE_FLOOR_CONTEXT.getSnapshot().length === 1,
    );
    await clickCell(page, corridor);
    assert.equal((await snapshot(page)).length, 1);
    assert.match(await page.locator("#floorPaintStatus").textContent(), /대기/);
    await noCooldown(page);

    await page.click("#floorZoomIn");
    const dragStart = await pointOnPlan(page, corridor);
    await page.mouse.move(dragStart.x, dragStart.y);
    await page.mouse.down();
    await page.mouse.move(dragStart.x + 36, dragStart.y + 22, { steps: 5 });
    await page.mouse.up();
    assert.equal((await snapshot(page)).length, 1);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.getRemainingMs()),
      0,
    );
    await clickCell(page, corridor);
    assert.equal((await snapshot(page)).length, 2);
    assert.equal((await snapshot(page))[1].roomId, null);
    await page.reload();
    assert.equal((await snapshot(page)).length, 2);
    await page.click('[data-floor-mode="art"]');
    assert.deepEqual(await readRoomCell(), [239, 68, 68, 255]);
    await page.locator('.floor-room-row[data-room-id="info-1-101"]').click();
    assert.equal(await page.locator("#floorClaimed").textContent(), "1 px");
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.getStats().claimed),
      2,
    );
    await page.selectOption("#floorLevels", "2");
    await page.waitForURL("**/floor.html?building=info&floor=2");
    assert.deepEqual(await snapshot(page), []);
    await noCooldown(page);
    await page.click("#floorPaintMode");
    const secondFloorCell = await page.evaluate(
      () => getFloorGrid(getSpaceFloor("info", "2")).firstCell,
    );
    await clickCell(page, secondFloorCell);
    assert.equal((await snapshot(page)).length, 1);
    await openFloor(page, base, "info", "1");
    assert.equal((await snapshot(page)).length, 2);
    console.log(
      "PASS physical floor clicks, corridor painting, drag, cooldown, tabs, reload and independent floors",
    );

    await page.goto(base + "/ranking.html");
    assert.equal(
      await page.locator("#rankingFloorGame").getAttribute("data-claimed"),
      "3",
    );
    await page.selectOption("#rankingScope", "info");
    assert.equal(
      await page.locator("#rankingFloorGame").getAttribute("data-claimed"),
      "3",
    );
    assert.equal(
      await page.evaluate(() => getRoomGameSummary().stats.claimed),
      0,
    );
    await page.goto(base + "/index.html");
    assert.equal(
      await page.locator("#campusFloorGame").getAttribute("data-claimed"),
      "3",
    );
    assert.equal(
      await page.evaluate(() => getFloorGameSummary("student").stats.claimed),
      0,
    );
    console.log("PASS campus, building and rankings count real floor pixels");

    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobile = await touch.newPage();
    await login(mobile, base);
    await openFloor(mobile, base, "student", "2");
    const sample = await mobile.evaluate(() => {
      const floor = getSpaceFloor("student", "2");
      const hole = getSpaceBounds(floor.layout.voids[0]);
      const empty = {
        x: Math.floor((hole.x + hole.width / 2) / 5),
        y: Math.floor((hole.y + hole.height / 2) / 5),
      };
      return { empty, indoor: getFloorGrid(floor).firstCell };
    });
    await mobile.click("#floorPaintMode");
    assert.equal(await mobile.locator("#floorGrid").isVisible(), true);
    await clickCell(mobile, { x: 0, y: 0 }, true);
    assert.match(
      await mobile.locator("#floorPaintStatus").textContent(),
      /실내 칸/,
    );
    await clickCell(mobile, sample.empty, true);
    assert.match(
      await mobile.locator("#floorPaintStatus").textContent(),
      /실내 칸/,
    );
    assert.deepEqual(await snapshot(mobile), []);
    await mobile.click("#floorZoomIn");
    await mobile.click("#floorZoomIn");
    await clickCell(mobile, sample.indoor, true);
    assert.equal((await snapshot(mobile)).length, 1);
    assert.ok(
      await mobile.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await mobile.screenshot({
      path: path.join(__dirname, "artifacts/floor-paint-mobile.png"),
      fullPage: true,
    });
    console.log(
      "PASS touch painting, blocked courtyard and outside cells, and mobile layout",
    );
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
