const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");

(async () => {
  const server = spawn(process.execPath, ["tools/serve.js"], {
    cwd: root,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let browser;
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", (data) => {
        const m = String(data).match(/http:\/\/127\.0\.0\.1:\d+/);
        if (m) resolve(m[0]);
      });
      server.on("error", reject);
      server.on("exit", (code) => reject(new Error("Server exited: " + code)));
    });
    browser = await chromium.launch({
      channel: process.env.SPLACE_BROWSER_CHANNEL || "chrome",
      headless: true,
    });
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1050 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const roomUrl = (id) =>
      base + "/room.html?building=info&floor=1&room=info-1-" + id;
    const snapshot = () => page.evaluate(() => SPLACE_ROOM_CONTEXT.getPixels());
    async function login(dept) {
      await page.fill("#studentId", "20261234");
      await page.selectOption("#department", dept);
      await page.click("#loginButton");
    }
    async function cell(x, y, zoom = 1, ox = 0, oy = 0) {
      const box = await page.locator("#roomCanvas").boundingBox();
      const size = (Math.min(box.width - 32, box.height - 32) / 40) * zoom;
      return {
        x: box.x + (box.width - size * 40) / 2 + (x + 0.5) * size + ox,
        y: box.y + (box.height - size * 40) / 2 + (y + 0.5) * size + oy,
      };
    }
    async function clickCell(x, y, zoom, ox, oy) {
      const p = await cell(x, y, zoom, ox, oy);
      await page.mouse.click(p.x, p.y);
    }
    await page.goto(roomUrl("101"));
    await page.waitForURL("**/login.html?next=**");
    await login("ai");
    await page.waitForURL(roomUrl("101"));
    assert.equal(await page.locator("#roomPalette button").count(), 16);
    assert.equal(
      await page.evaluate(
        () =>
          SPLACE_ROOM_CONTEXT.config.columns * SPLACE_ROOM_CONTEXT.config.rows,
      ),
      1600,
    );
    await page.click('[data-color="#EF4444"]');
    await clickCell(12, 8);
    assert.deepEqual(await snapshot(), [
      {
        roomId: "info-1-101",
        x: 12,
        y: 8,
        color: "#EF4444",
        departmentId: "ai",
      },
    ]);
    await clickCell(13, 8);
    assert.equal((await snapshot()).length, 1);
    await page.reload();
    assert.equal((await snapshot()).length, 1);
    assert.match(await page.locator("#roomCooldown").textContent(), /초 후/);
    assert.match(await page.locator("#roomStats").textContent(), /0.06%/);
    await page.goto(roomUrl("102"));
    assert.deepEqual(await snapshot(), []);
    await page.goto(roomUrl("101"));
    assert.equal((await snapshot()).length, 1);
    await page.click("#backToFloor");
    await page.waitForFunction(() => !!window.SPLACE_FLOOR_CONTEXT);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "info-1-101",
    );
    await page.click("#clearRoomSelection");
    assert.equal(await page.locator("#enterRoomCanvas").isVisible(), false);
    await page.locator('.floor-room-row[data-room-id="info-1-101"]').click();
    await page.click("#enterRoomCanvas");
    await page.waitForFunction(() => !!window.SPLACE_ROOM_CONTEXT);
    await page.waitForFunction(() =>
      document.getElementById("roomCooldown").textContent.includes("준비 완료"),
    );
    console.log(
      "PASS login return, palette, exact cell, cooldown across reload/rooms, room isolation, floor return selection",
    );

    await page.click("#roomZoomIn");
    await clickCell(20, 20, 1.5);
    assert.ok((await snapshot()).some((p) => p.x === 20 && p.y === 20));
    await page.waitForTimeout(5100);
    const start = await cell(18, 18, 1.5);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 70, start.y + 35, { steps: 8 });
    await page.mouse.up();
    assert.equal((await snapshot()).length, 2);
    await clickCell(21, 20, 1.5, 70, 35);
    assert.ok((await snapshot()).some((p) => p.x === 21 && p.y === 20));
    await page.click("#roomReset");
    assert.equal(await page.locator("#roomZoom").textContent(), "100%");
    const anchor = await cell(15, 15);
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(100);
    assert.equal(await page.locator("#roomZoom").textContent(), "120%");
    await page.waitForTimeout(5100);
    await page.mouse.click(anchor.x, anchor.y);
    assert.ok((await snapshot()).some((p) => p.x === 15 && p.y === 15));
    await page.goto(
      base +
        "/login.html?next=" +
        encodeURIComponent("room.html?building=info&floor=1&room=info-1-101"),
    );
    await login("computer");
    await page.waitForURL(roomUrl("101"));
    await page.waitForTimeout(5100);
    await page.click('[data-color="#EF4444"]');
    await clickCell(12, 8);
    assert.equal(
      (await snapshot()).find((p) => p.x === 12 && p.y === 8).departmentId,
      "computer",
    );
    assert.equal((await snapshot()).length, 4);
    console.log(
      "PASS zoom/pan coordinate mapping, no drag painting, pointer-centered wheel, cooldown expiry, ownership overwrite",
    );

    assert.equal(
      await page.evaluate(() => {
        const c = SPLACE_ROOM_CONTEXT,
          before = JSON.stringify(c.getSnapshot());
        const p = c.getPixels()[0];
        for (const bad of [
          { x: -1 },
          { x: 40 },
          { y: 0.5 },
          { y: 40 },
          { roomId: "info-1-102" },
          { color: "#fff" },
          { color: null },
          { departmentId: "unknown" },
        ]) {
          if (c.applyPixel({ ...p, ...bad })) return false;
          if (
            c.replaceSnapshot({
              ...c.getSnapshot(),
              pixels: [p, { ...p, ...bad }],
            })
          )
            return false;
        }
        if (c.replaceSnapshot({ ...c.getSnapshot(), pixels: [p, p] }))
          return false;
        if (
          c.replaceSnapshot({ ...c.getSnapshot(), version: "flat-campus-v2" })
        )
          return false;
        const copy = c.getPixels();
        copy[0].color = "#000000";
        return before === JSON.stringify(c.getSnapshot());
      }),
      true,
    );
    for (const query of [
      "building=bad&floor=1&room=info-1-101",
      "building=info&floor=99&room=info-1-101",
      "building=info&floor=1&room=info-1-999",
      "building=info&floor=2&room=info-1-101",
      "",
    ]) {
      await page.goto(base + "/room.html?" + query);
      assert.equal(await page.locator("#roomError").isVisible(), true);
      assert.equal(await page.locator("#roomWorkspace").isVisible(), false);
    }
    await page.goto(roomUrl("101"));
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      fs.mkdirSync(path.join(__dirname, "artifacts"), { recursive: true });
      await page.screenshot({
        path: path.join(__dirname, "artifacts/room-" + width + ".png"),
        fullPage: true,
      });
    }
    console.log(
      "PASS atomic validation, cloned data, invalid room/building/floor, 1440/768/390/320px screenshots",
    );
    await page.waitForTimeout(5100);
    const before = await snapshot();
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function () {
        throw new Error("quota");
      };
    });
    assert.equal(
      await page.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(1, 1, "#FFFFFF"),
      ),
      false,
    );
    assert.deepEqual(await snapshot(), before);
    await page.evaluate(() => {
      Storage.prototype.setItem = window.originalSetItem;
      localStorage.setItem("splaceRoom:room-v1:info-1-102", "{bad");
    });
    await page.goto(roomUrl("102"));
    assert.match(await page.locator("#pageNotice").textContent(), /불러오지/);
    assert.deepEqual(await snapshot(), []);
    assert.equal(
      await page.evaluate(async () => {
        const c = SPLACE_ROOM_CONTEXT;
        const empty = { ...c.getSnapshot(), pixels: [] };
        if (
          !c.connectRemote(async (p) => ({ ...p, departmentId: "ai" }), empty)
        )
          return false;
        if (!(await c.submitPixel(3, 4, "#FFFFFF"))) return false;
        return (
          c.getPixels()[0].departmentId === "ai" &&
          localStorage.getItem("splaceRoom:room-v1:info-1-102") === "{bad"
        );
      }),
      true,
    );
    await page.waitForTimeout(5100);
    await page.reload();
    assert.equal(
      await page.evaluate(async () => {
        const c = SPLACE_ROOM_CONTEXT;
        c.connectRemote(async () => {
          throw new Error("offline");
        }, c.getSnapshot());
        return (
          !(await c.submitPixel(2, 2, "#FFFFFF")) && c.getPixels().length === 0
        );
      }),
      true,
    );
    console.log(
      "PASS storage failure rollback, corrupted storage notice, remote acceptance/rejection without local writes",
    );

    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mobile = await touch.newPage();
    mobile.on("pageerror", (e) => errors.push(e.message));
    await mobile.goto(base + "/login.html");
    await mobile.fill("#studentId", "20269999");
    await mobile.selectOption("#department", "ai");
    await mobile.click("#loginButton");
    await mobile.goto(roomUrl("101"));
    const box = await mobile.locator("#roomCanvas").boundingBox();
    await mobile.touchscreen.tap(
      box.x + box.width / 2 + 2,
      box.y + box.height / 2 + 2,
    );
    assert.equal(
      await mobile.evaluate(() => SPLACE_ROOM_CONTEXT.getPixels().length),
      1,
    );
    await mobile.waitForTimeout(5100);
    const session = await touch.newCDPSession(mobile);
    const finger = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [finger],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: finger.x + 55, y: finger.y + 20 }],
    });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    assert.equal(
      await mobile.evaluate(() => SPLACE_ROOM_CONTEXT.getPixels().length),
      1,
    );
    await touch.close();
    assert.deepEqual(errors, []);
    console.log("PASS native touch tap/drag and no JavaScript runtime errors");
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
