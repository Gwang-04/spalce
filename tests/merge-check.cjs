// A의 최신 공간 데이터와 B의 편집기가 같은 호실/저장소를 사용하는지 검증합니다.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawn } = require("node:child_process");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");

(async function () {
  const server = spawn(process.execPath, ["tools/serve.js"], {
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
      viewport: { width: 1440, height: 1050 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.goto(base + "/login.html");
    await page.fill("#studentId", "20261234");
    await page.selectOption("#department", "ai");
    await page.click("#loginButton");
    await page.waitForURL("**/index.html");
    const floors = await page.evaluate(() =>
      SPLACE_SPACES.buildings.flatMap((building) =>
        building.floors.map((floor) => ({
          building: building.id,
          floor: floor.id,
          room: floor.rooms[0].id,
          count: floor.rooms.length,
        })),
      ),
    );
    assert.equal(floors.length, 23);
    assert.equal(
      floors.reduce((sum, floor) => sum + floor.count, 0),
      442,
    );
    const painted = new Set();
    const samples = [];
    for (const floor of floors) {
      const query = new URLSearchParams({
        building: floor.building,
        floor: floor.floor,
        room: floor.room,
      }).toString();
      await page.goto(base + "/floor.html?" + query);
      assert.equal(
        await page.locator("#enterRoomCanvas").getAttribute("href"),
        "room.html?" + query,
      );
      await page.click("#enterRoomCanvas");
      await page.waitForFunction(() => !!window.SPLACE_ROOM_CONTEXT);
      const current = await page.evaluate(() => ({
        roomId: SPLACE_ROOM_CONTEXT.roomId,
        config: SPLACE_ROOM_CONTEXT.config,
        pixels: SPLACE_ROOM_CONTEXT.getPixels(),
      }));
      assert.equal(current.roomId, floor.room);
      assert.equal(current.config.columns * current.config.rows, 1600);
      assert.deepEqual(current.pixels, []);
      if (!painted.has(floor.building)) {
        await page.waitForFunction(() =>
          document
            .getElementById("roomCooldown")
            .textContent.includes("준비 완료"),
        );
        await page.click('[data-color="#EF4444"]');
        const box = await page.locator("#roomCanvas").boundingBox();
        const cell = Math.min(box.width - 32, box.height - 32) / 40;
        await page.mouse.click(
          box.x + (box.width - cell * 40) / 2 + cell * 2.5,
          box.y + (box.height - cell * 40) / 2 + cell * 3.5,
        );
        assert.equal(
          await page.evaluate(() => SPLACE_ROOM_CONTEXT.getPixels().length),
          1,
        );
        painted.add(floor.building);
        samples.push(floor);
        await page.click("#backToFloor");
        await page.waitForFunction(() => !!window.SPLACE_FLOOR_CONTEXT);
        assert.equal(
          await page.locator("#floorRoomGame").getAttribute("data-claimed"),
          "1",
        );
        assert.deepEqual(
          await page
            .locator(".room-saved-preview")
            .evaluate((canvas) =>
              Array.from(
                canvas.getContext("2d").getImageData(12, 17, 1, 1).data,
              ),
            ),
          [239, 68, 68, 255],
        );
        assert.equal(
          await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
          floor.room,
        );
        await page.click("#clearRoomSelection");
        assert.equal(await page.locator("#enterRoomCanvas").isVisible(), false);
        assert.equal(
          await page.locator("#floorRoomGame").getAttribute("data-capacity"),
          String(floor.count * 1600),
        );
      }
    }
    console.log(
      "PASS 23 floors / 442 registered rooms, all building editors, real pointer input, saved thumbnails and room return",
    );

    await page.goto(base + "/index.html");
    const summary = await page.evaluate(() => getRoomGameSummary());
    assert.equal(summary.stats.claimed, 5);
    assert.equal(summary.stats.capacity, 442 * 1600);
    assert.equal(summary.stats.pixels.ai, 5);
    assert.equal(
      summary.groups.reduce((sum, group) => sum + group.stats.claimed, 0),
      5,
    );
    assert.equal(
      await page.locator("#campusRoomGame").getAttribute("data-claimed"),
      "5",
    );
    for (const sample of samples) {
      await page.goto(base + "/building.html?building=" + sample.building);
      assert.equal(
        await page.locator("#buildingRoomGame").getAttribute("data-claimed"),
        "1",
      );
      await page.goto(base + "/ranking.html?building=" + sample.building);
      assert.equal(
        await page.locator("#rankingRoomGame").getAttribute("data-claimed"),
        "1",
      );
      assert.equal(
        await page.evaluate(
          ({ building, floor, room }) =>
            getRoomGameSummary(building, floor, room).stats.claimed,
          sample,
        ),
        1,
      );
    }
    await page.goto(base + "/ranking.html");
    assert.equal(
      await page.locator("#rankingRoomGame").getAttribute("data-claimed"),
      "5",
    );
    await page.selectOption("#rankingScope", "common");
    assert.equal(await page.locator("#rankingRoomGame").isVisible(), false);
    assert.equal(await page.evaluate(() => getRoomGameSummary("bad")), null);
    assert.equal(
      await page.evaluate(() =>
        getRoomGameSummary("culture", "1", "info-1-101"),
      ),
      null,
    );
    console.log(
      "PASS room/floor/building/campus count conservation and separate outdoor sample statistics",
    );

    const sample = samples[0];
    const query = new URLSearchParams({
      building: sample.building,
      floor: sample.floor,
      room: sample.room,
    }).toString();
    await page.goto(base + "/room.html?" + query);
    const tab = await context.newPage();
    await tab.goto(base + "/room.html?" + query);
    await tab.waitForFunction(() =>
      document.getElementById("roomCooldown").textContent.includes("준비 완료"),
    );
    assert.equal(
      await tab.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(4, 4, "#FFFFFF"),
      ),
      true,
    );
    await page.waitForFunction(
      () => SPLACE_ROOM_CONTEXT.getPixels().length === 2,
    );
    assert.equal(
      await page.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(5, 5, "#FFFFFF"),
      ),
      false,
    );
    await page.waitForFunction(() =>
      document.getElementById("roomCooldown").textContent.includes("준비 완료"),
    );
    assert.equal(
      await page.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(5, 5, "#FFFFFF"),
      ),
      true,
    );
    await tab.waitForFunction(
      () => SPLACE_ROOM_CONTEXT.getPixels().length === 3,
    );
    await tab.goto(base + "/floor.html?" + query);
    assert.equal(
      await tab.locator("#floorRoomGame").getAttribute("data-claimed"),
      "3",
    );
    await page.waitForFunction(() =>
      document.getElementById("roomCooldown").textContent.includes("준비 완료"),
    );
    assert.equal(
      await page.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(6, 6, "#FFFFFF"),
      ),
      true,
    );
    await tab.waitForFunction(
      () => document.getElementById("floorRoomGame").dataset.claimed === "4",
    );
    assert.match(
      await tab
        .locator('.floor-room-row[data-room-id="' + sample.room + '"]')
        .textContent(),
      /0.25%/,
    );
    assert.match(
      await tab
        .locator('[data-room-label="' + sample.room + '"]')
        .textContent(),
      /0.25%/,
    );
    await tab.close();
    console.log(
      "PASS same-origin sequential tab updates, shared cooldown, no stale snapshot overwrite, open floor summary refresh",
    );

    await page.goto(base + "/floor.html?" + query);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.screenshot({
        path: path.join(root, "tests/artifacts/merge-floor-" + width + ".png"),
        fullPage: true,
      });
      await page.goto(base + "/ranking.html");
      await page
        .locator("#rankingRoomGame details")
        .first()
        .locator("summary")
        .click();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.screenshot({
        path: path.join(
          root,
          "tests/artifacts/merge-ranking-" + width + ".png",
        ),
        fullPage: true,
      });
      await page.goto(base + "/floor.html?" + query);
    }
    await page.evaluate(() =>
      localStorage.setItem("splaceRoom:room-v1:info-1-101", "{bad"),
    );
    await page.goto(base + "/ranking.html");
    assert.match(
      await page.locator("#rankingRoomGame").textContent(),
      /자료 1개를 읽을 수 없어/,
    );
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem("splaceRoom:room-v1:info-1-101"),
      ),
      "{bad",
    );

    // file://로 여는 기존 배포 방식도 새 편집 화면에서 확인합니다.
    const filePage = await browser.newPage();
    filePage.on("pageerror", (error) => errors.push(error.message));
    const fileRoom =
      pathToFileURL(path.join(root, "room.html")).href + "?" + query;
    await filePage.goto(fileRoom);
    await filePage.waitForURL("**/login.html?next=**");
    await filePage.fill("#studentId", "20268888");
    await filePage.selectOption("#department", "computer");
    await filePage.click("#loginButton");
    await filePage.waitForURL(fileRoom);
    assert.equal(
      await filePage.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(0, 0, "#FFFFFF"),
      ),
      true,
    );
    await filePage.click("#backToFloor");
    await filePage.waitForFunction(() => !!window.SPLACE_FLOOR_CONTEXT);
    assert.equal(
      await filePage.locator("#floorRoomGame").getAttribute("data-claimed"),
      "1",
    );
    await filePage.close();
    assert.deepEqual(errors, []);
    console.log(
      "PASS merged panels at 1440/768/390/320px, corrupted data notice without deletion, direct file login/save/return, no runtime or asset errors",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
