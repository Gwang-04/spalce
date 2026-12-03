const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");
const url = (file) => pathToFileURL(path.join(root, file)).href;
const floorUrl = url("floor.html") + "?building=info&floor=1";

(async function () {
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.SPLACE_BROWSER_CHANNEL || "chromium",
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1100 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(floorUrl);
    await page.waitForURL("**/login.html?next=**");
    await page.fill("#studentId", "20261234");
    await page.selectOption("#department", "ai");
    await page.click("#loginButton");
    await page.waitForURL("**/floor.html?**");
    assert.equal(
      await page.locator("#floorTitle").textContent(),
      "정보과학관 · 1층",
    );
    assert.equal(await page.locator("#floorLevels").inputValue(), "1");
    assert.equal(await page.locator(".floor-room-control").count(), 9);
    assert.equal(await page.locator(".floor-facility").count(), 10);
    assert.equal(await page.locator(".floor-pending").count(), 2);
    await page.locator('#floorPalette [data-color="#EF4444"]').click();
    await clickPlanPoint(802.5, 162.5);
    await page.click('[data-floor-mode="ownership"]');

    const geometry = await page.evaluate(function () {
      const floor = getSpaceFloor("info", "1");
      const context = document.createElement("canvas").getContext("2d");
      const roomPaths = floor.rooms.map((room) => ({
        id: room.id,
        path: createSpacePath(room),
      }));
      const excluded = floor.facilities
        .concat(floor.unconfirmedRooms)
        .map(createSpacePath);
      const shell = new Path2D();
      floor.layout.outline.forEach((point, index) =>
        index ? shell.lineTo(...point) : shell.moveTo(...point),
      );
      shell.closePath();
      const capacities = {};
      let overlaps = 0;
      let outside = 0;
      let interior = 0;
      for (let y = 2.5; y < 900; y += 5) {
        for (let x = 2.5; x < 1000; x += 5) {
          if (context.isPointInPath(shell, x, y)) interior++;
          const owners = roomPaths.filter((room) =>
            context.isPointInPath(room.path, x, y),
          );
          if (!owners.length) continue;
          if (
            owners.length > 1 ||
            excluded.some((space) => context.isPointInPath(space, x, y))
          )
            overlaps++;
          if (!context.isPointInPath(shell, x, y)) outside++;
          capacities[owners[0].id] = (capacities[owners[0].id] || 0) + 1;
        }
      }
      const before = SPLACE_FLOOR_CONTEXT.getSnapshot();
      const stats = SPLACE_FLOOR_CONTEXT.getStats();
      const pixelsValid = before.every((pixel) => {
        const room = roomPaths.find((room) => room.id === pixel.roomId);
        return (
          room &&
          context.isPointInPath(
            room.path,
            (pixel.x + 0.5) * 5,
            (pixel.y + 0.5) * 5,
          )
        );
      });
      const keys = before.map((pixel) => pixel.x + ":" + pixel.y);
      const alpha = document
        .getElementById("floorPixels")
        .getContext("2d")
        .getImageData(0, 0, 1000, 900).data;
      let painted = 0;
      for (let i = 3; i < alpha.length; i += 4) if (alpha[i]) painted++;
      return {
        capacities,
        overlaps,
        outside,
        pixelsValid,
        unique: new Set(keys).size === keys.length,
        total: stats,
        sum: Object.values(capacities).reduce((a, b) => a + b, 0),
        interior,
        painted,
        roomCount: roomPaths.length,
        excludedNotch: context.isPointInPath(roomPaths[0].path, 930, 120),
        excludedBevel: context.isPointInPath(roomPaths[1].path, 720, 820),
      };
    });
    assert.equal(geometry.overlaps, 0);
    assert.equal(geometry.outside, 0);
    assert.equal(geometry.roomCount, 9);
    assert.equal(geometry.excludedNotch, false);
    assert.equal(geometry.excludedBevel, false);
    assert.equal(geometry.pixelsValid, true);
    assert.equal(geometry.unique, true);
    assert.equal(geometry.painted, 25);
    assert.equal(geometry.sum, 9296);
    assert.equal(geometry.total.capacity, geometry.interior);
    assert.ok(geometry.total.capacity > geometry.sum);
    assert.equal(geometry.total.claimed, 1);
    for (const [id, capacity] of Object.entries(geometry.capacities)) {
      assert.equal(
        await page.evaluate(
          (room) => SPLACE_FLOOR_CONTEXT.getStats(room).capacity,
          id,
        ),
        capacity,
      );
    }
    console.log(
      "PASS room polygons, floor interior capacity and a saved floor pixel drawn at the correct position",
    );

    async function clickPlanPoint(x, y) {
      await page.evaluate(
        (point) => {
          const rect = document
            .getElementById("floorScene")
            .getBoundingClientRect();
          const clientY = rect.top + (point.y / 900) * rect.height;
          if (clientY < 30 || clientY > innerHeight - 30)
            window.scrollBy(0, clientY - innerHeight / 2);
        },
        { x, y },
      );
      const scene = await page.locator("#floorScene").boundingBox();
      await page.mouse.click(
        scene.x + (x / 1000) * scene.width,
        scene.y + (y / 900) * scene.height,
      );
    }
    await clickPlanPoint(800, 160);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "info-1-101",
    );
    await page.click("#clearRoomSelection");
    await clickPlanPoint(930, 120);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      null,
    );
    await clickPlanPoint(720, 820);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      null,
    );
    await clickPlanPoint(850, 760);
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "info-1-102",
    );
    await page.click("#clearRoomSelection");
    console.log(
      "PASS native polygon click areas, excluding the annex and diagonal corners",
    );

    const snapshot = await page.evaluate(() =>
      SPLACE_FLOOR_CONTEXT.getSnapshot(),
    );
    for (const mode of ["plan", "ownership", "art"]) {
      await page.click('[data-floor-mode="' + mode + '"]');
      assert.deepEqual(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.getSnapshot()),
        snapshot,
      );
    }
    await page
      .locator('.floor-room-control[data-room-id="info-1-102"]')
      .focus();
    await page.keyboard.press("Enter");
    assert.equal(
      await page.locator("#floorSelectionTitle").textContent(),
      "102호",
    );
    assert.match(page.url(), /room=info-1-102/);
    assert.equal(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("splaceSelectedSpace")).roomId,
      ),
      "info-1-102",
    );
    await page.reload();
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "info-1-102",
    );
    await page.click("#clearRoomSelection");
    assert.equal(
      await page.locator("#floorSelectionTitle").textContent(),
      "1층 전체",
    );
    for (const id of ["info-1-101", "info-1-108-1", "info-1-107"]) {
      await page.locator('.floor-room-row[data-room-id="' + id + '"]').click();
      assert.equal(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
        id,
      );
    }
    await page.click("#clearRoomSelection");
    await page.uncheck("#floorShowLabels");
    await page.selectOption("#floorGridMode", "on");
    assert.equal(await page.locator("#floorLabels").isVisible(), false);
    assert.equal(await page.locator("#floorGrid").isVisible(), true);
    await page.locator("#floorViewport").scrollIntoViewIfNeeded();
    const wheelView = await page.locator("#floorViewport").boundingBox();
    const mouse = {
      x: wheelView.x + wheelView.width * 0.6,
      y: wheelView.y + wheelView.height * 0.6,
    };
    async function wheelAnchor() {
      return page.locator("#floorScene").evaluate((scene, position) => {
        const rect = scene.getBoundingClientRect();
        return [
          (position.x - rect.left) / rect.width,
          (position.y - rect.top) / rect.height,
        ];
      }, mouse);
    }
    await page.mouse.move(mouse.x, mouse.y);
    const anchorBefore = await wheelAnchor();
    await page.mouse.wheel(0, -120);
    await page.waitForFunction(
      () => document.getElementById("floorZoomValue").textContent === "150%",
    );
    const anchorAfter = await wheelAnchor();
    assert.ok(Math.abs(anchorBefore[0] - anchorAfter[0]) < 0.005);
    assert.ok(Math.abs(anchorBefore[1] - anchorAfter[1]) < 0.005);
    await page.reload();
    assert.equal(await page.locator("#floorShowLabels").isChecked(), false);
    assert.equal(await page.locator("#floorGridMode").inputValue(), "on");
    await page.check("#floorShowLabels");
    await page.selectOption("#floorGridMode", "auto");
    await page.click("#floorZoomIn");
    await page.click("#floorZoomIn");
    assert.equal(await page.locator("#floorZoomValue").textContent(), "200%");
    assert.equal(await page.locator("#floorGrid").isVisible(), true);
    const viewport = await page.locator("#floorViewport").boundingBox();
    const scrollBefore = await page
      .locator("#floorViewport")
      .evaluate((el) => el.scrollLeft);
    await page.mouse.move(
      viewport.x + viewport.width * 0.65,
      viewport.y + viewport.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.move(
      viewport.x + viewport.width * 0.5,
      viewport.y + viewport.height * 0.5,
      { steps: 5 },
    );
    await page.mouse.up();
    assert.ok(
      (await page.locator("#floorViewport").evaluate((el) => el.scrollLeft)) >
        scrollBefore,
    );
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      null,
    );
    await page.click("#floorReset");
    assert.equal(await page.locator("#floorZoomValue").textContent(), "100%");
    assert.deepEqual(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.getSnapshot()),
      snapshot,
    );
    const cloneCheck = await page.evaluate(() => {
      const copy = SPLACE_FLOOR_CONTEXT.getSnapshot();
      copy[0].color = "#123456";
      const stats = SPLACE_FLOOR_CONTEXT.getStats();
      stats.claimed = -1;
      return (
        SPLACE_FLOOR_CONTEXT.getSnapshot()[0].color !== "#123456" &&
        SPLACE_FLOOR_CONTEXT.getStats().claimed > 0 &&
        SPLACE_FLOOR_CONTEXT.getStats("__proto__") === null
      );
    });
    assert.equal(cloneCheck, true);
    console.log(
      "PASS keyboard/list room selection, URL/storage restore, non-mutating display controls, zoom/pan, and cloned inspection data",
    );

    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1100 });
      await page.click("#floorReset");
      const issues = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1)
          problems.push("page overflow");
        const view = document
          .getElementById("floorViewport")
          .getBoundingClientRect();
        for (const label of document.querySelectorAll(".floor-room-label")) {
          if (label.hidden) continue;
          const rect = label.getBoundingClientRect();
          if (
            rect.left < view.left ||
            rect.right > view.right ||
            rect.top < view.top ||
            rect.bottom > view.bottom
          )
            problems.push("clipped room label");
        }
        const image = document
          .getElementById("floorBase")
          .getBoundingClientRect();
        const canvas = document
          .getElementById("floorPixels")
          .getBoundingClientRect();
        if (
          Math.abs(image.width - canvas.width) > 1 ||
          Math.abs(image.height - canvas.height) > 1
        )
          problems.push("canvas misalignment");
        for (const selector of [
          ".floor-toolbar",
          ".floor-heading",
          ".floor-room-row",
        ]) {
          for (const element of document.querySelectorAll(selector))
            if (element.scrollWidth > element.clientWidth + 2)
              problems.push(selector + " overflow");
        }
        return problems;
      });
      assert.deepEqual(issues, [], width + "px layout");
      if (width === 1440 || width === 390) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: path.join(__dirname, "artifacts/floor-" + width + ".png"),
          fullPage: true,
        });
        await page.locator("#floorPlan").screenshot({
          path: path.join(__dirname, "artifacts/floor-plan-" + width + ".png"),
        });
      }
    }
    await page.goto(floorUrl + "&room=info-1-101-1");
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      null,
    );
    assert.equal(await page.locator("#pageNotice").isVisible(), true);
    for (const query of [
      "?building=student&floor=5",
      "?building=info&floor=7",
      "?building=missing&floor=1",
    ]) {
      await page.goto(url("floor.html") + query);
      assert.equal(await page.locator("#floorEmpty").isVisible(), true);
      assert.equal(await page.locator("#floorWorkspace").isVisible(), false);
    }
    await page.goto(url("building.html") + "?building=info");
    await page.click('.building-floor-link[href$="&floor=1"]');
    await page.waitForURL("**/floor.html?building=info&floor=1");
    await page.goto(url("index.html"));
    await page
      .locator(
        '.building-card-actions a[href="floor.html?building=info&floor=1"]',
      )
      .click();
    await page.waitForURL("**/floor.html?building=info&floor=1");
    const sourceImage = await page
      .locator("#floorReference")
      .getAttribute("href");
    const infoMarker = page.locator(
      '.building-marker[data-building-id="info"]',
    );
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("index.html"));
    await infoMarker.locator(".marker-name").click();
    assert.ok(page.url().endsWith("index.html"));
    assert.equal(await page.locator("#mapZoomLevel").textContent(), "300%");
    assert.equal(await infoMarker.getAttribute("aria-pressed"), "true");
    assert.match(
      await infoMarker.getAttribute("aria-label"),
      /1층 구조도 열기/,
    );
    await infoMarker.locator(".marker-pin").click();
    await page.waitForURL("**/floor.html?building=info&floor=1");

    await page.goto(url("index.html"));
    const hyungnam = page.locator(
      '.building-marker[data-building-id="hyungnam"]',
    );
    await hyungnam.locator(".marker-name").click();
    assert.equal(await hyungnam.getAttribute("aria-pressed"), "true");
    assert.match(await hyungnam.getAttribute("aria-label"), /3층 구조도 열기/);
    await hyungnam.locator(".marker-pin").click();
    await page.waitForURL("**/floor.html?building=hyungnam&floor=3");
    assert.equal(
      await page.locator("#floorTitle").textContent(),
      "형남공학관 · 3층",
    );
    assert.equal(
      await page.locator("#floorStampBuilding").textContent(),
      "형남공학관",
    );
    assert.equal(await page.locator(".floor-room-control").count(), 19);
    assert.equal(await page.locator(".floor-exit-label").count(), 3);
    const geometryProblems = (buildingId, floorId) =>
      page.evaluate(
        ({ buildingId, floorId }) => {
          const floor = getSpaceFloor(buildingId, floorId);
          const context = document.createElement("canvas").getContext("2d");
          const shell = createSpacePath({ points: floor.layout.outline });
          for (const points of floor.layout.voids || []) {
            shell.addPath(createSpacePath({ points }));
          }
          const spaces = floor.rooms
            .concat(floor.facilities, floor.unconfirmedRooms)
            .map((space) => ({ id: space.id, path: createSpacePath(space) }));
          const problems = new Set();
          for (let y = 2.5; y < floor.layout.height; y += 5) {
            for (let x = 2.5; x < floor.layout.width; x += 5) {
              const owners = spaces.filter((space) =>
                context.isPointInPath(space.path, x, y),
              );
              if (
                owners.length > 1 ||
                (owners.length &&
                  !context.isPointInPath(shell, x, y, "evenodd"))
              )
                problems.add(
                  owners.map((item) => item.id).join(",") +
                    " at " +
                    x +
                    "," +
                    y,
                );
            }
          }
          floor.rooms.forEach((room, i) => {
            if (
              room.label &&
              !context.isPointInPath(spaces[i].path, room.label.x, room.label.y)
            )
              problems.add(room.id + " label outside room");
          });
          for (const exit of floor.layout.exits) {
            if (
              !context.isPointInPath(shell, exit.x, exit.y, "evenodd") ||
              spaces
                .slice(0, floor.rooms.length)
                .some((room) =>
                  context.isPointInPath(room.path, exit.x, exit.y),
                )
            )
              problems.add("exit " + exit.x + "," + exit.y);
          }
          return [...problems];
        },
        { buildingId, floorId },
      );
    assert.deepEqual(await geometryProblems("hyungnam", "3"), []);
    await page
      .locator('.floor-room-control[data-room-id="hyungnam-3-319"]')
      .click();
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "hyungnam-3-319",
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/hyungnam-3-desktop.png"),
    });
    await page.setViewportSize({ width: 320, height: 880 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/hyungnam-3-mobile.png"),
    });
    await page.goto(url("building.html") + "?building=hyungnam");
    await page.click('.building-floor-link[href$="&floor=3"]');
    await page.waitForURL("**/floor.html?building=hyungnam&floor=3");
    const hyungnamPhoto = await page
      .locator("#floorReference")
      .getAttribute("href");
    await page.goto(url(hyungnamPhoto));
    await page.locator("img").evaluate((image) => image.decode());
    console.log(
      "PASS Hyungnam 3F geometry, map and building entry, room selection, responsive view, and source photo",
    );

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("floor.html") + "?building=hyungnam&floor=3");
    assert.deepEqual(
      await page
        .locator("#floorLevels option")
        .evaluateAll((options) => options.map((option) => option.value)),
      ["B1", "1", "3", "4", "5"],
    );
    for (const [id, count, roomId] of [
      ["B1", 27, "B102-1"],
      ["1", 18, "114"],
      ["4", 30, "426-1"],
      ["5", 30, "529"],
    ]) {
      await page.selectOption("#floorLevels", id);
      await page.waitForURL("**/floor.html?building=hyungnam&floor=" + id);
      assert.equal(await page.locator("#floorWorkspace").isVisible(), true);
      assert.equal(await page.locator(".floor-room-control").count(), count);
      assert.equal(
        await page.locator(".floor-crop-edge").count(),
        { 1: 1, 4: 2 }[id] || 0,
      );
      assert.deepEqual(await geometryProblems("hyungnam", id), []);
      await page
        .locator(
          '.floor-room-row[data-room-id="hyungnam-' + id + "-" + roomId + '"]',
        )
        .click();
      assert.equal(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
        "hyungnam-" + id + "-" + roomId,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/hyungnam-" + id + "-desktop.png"),
      });
      await page.setViewportSize({ width: 320, height: 880 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/hyungnam-" + id + "-mobile.png"),
      });
      const photo = await page.locator("#floorReference").getAttribute("href");
      const imagePage = await browser.newPage();
      try {
        await imagePage.goto(url(photo));
        await imagePage.locator("img").evaluate((image) => image.decode());
      } finally {
        await imagePage.close();
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
    }
    await page.goto(url("floor.html") + "?building=hyungnam&floor=2");
    assert.equal(await page.locator("#floorEmpty").isVisible(), true);
    assert.equal(
      await page.locator("#floorEmptyLink").getAttribute("href"),
      "floor.html?building=hyungnam&floor=3",
    );
    console.log(
      "PASS Hyungnam B1/1F/4F/5F outlines, source images, mobile layout, room selection, and 2F skipped",
    );

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("index.html"));
    const studentMarker = page.locator(
      '.building-marker[data-building-id="student"]',
    );
    await studentMarker.locator(".marker-name").click();
    assert.equal(await studentMarker.getAttribute("aria-pressed"), "true");
    await studentMarker.locator(".marker-pin").click();
    await page.waitForURL("**/floor.html?building=student&floor=1");
    assert.equal(await page.locator(".floor-room-control").count(), 56);
    assert.equal(await page.locator(".floor-exit-label").count(), 4);
    assert.deepEqual(await geometryProblems("student", "1"), []);
    await page
      .locator('.floor-room-control[data-room-id="student-1-137"]')
      .click();
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "student-1-137",
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/student-1-desktop.png"),
    });
    await page.setViewportSize({ width: 320, height: 880 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/student-1-mobile.png"),
    });
    await page.goto(url("building.html") + "?building=student");
    await page.click('.building-floor-link[href$="&floor=1"]');
    await page.waitForURL("**/floor.html?building=student&floor=1");
    const studentPhoto = await page
      .locator("#floorReference")
      .getAttribute("href");
    await page.goto(url(studentPhoto));
    await page.locator("img").evaluate((image) => image.decode());
    console.log(
      "PASS Student Union 1F map and building entry, geometry, room selection, mobile view, and photo",
    );

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("floor.html") + "?building=student&floor=1");
    assert.deepEqual(
      await page
        .locator("#floorLevels option")
        .evaluateAll((options) => options.map((option) => option.value)),
      ["1", "2", "3", "4"],
    );
    for (const [id, count, roomNumber, exits, voidPoints] of [
      ["2", 57, "216", 5, [[1140, 665]]],
      [
        "3",
        25,
        "306",
        4,
        [
          [1145, 735],
          [890, 840],
        ],
      ],
      ["4", 16, "412", 1, []],
    ]) {
      await page.selectOption("#floorLevels", id);
      await page.waitForURL("**/floor.html?building=student&floor=" + id);
      assert.equal(await page.locator(".floor-room-control").count(), count);
      assert.equal(await page.locator(".floor-exit-label").count(), exits);
      assert.deepEqual(await geometryProblems("student", id), []);
      assert.equal(
        await page
          .locator(".floor-shell")
          .evaluate(
            (shape, points) =>
              points.every(
                ([x, y]) => !shape.isPointInFill(new DOMPoint(x, y)),
              ),
            voidPoints,
          ),
        true,
      );
      const roomId = "student-" + id + "-" + roomNumber;
      await page
        .locator('.floor-room-control[data-room-id="' + roomId + '"]')
        .click();
      assert.equal(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
        roomId,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/student-" + id + "-desktop.png"),
      });
      await page.setViewportSize({ width: 320, height: 880 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/student-" + id + "-mobile.png"),
      });
      const photo = await page.locator("#floorReference").getAttribute("href");
      const imagePage = await browser.newPage();
      try {
        await imagePage.goto(url(photo));
        await imagePage.locator("img").evaluate((image) => image.decode());
      } finally {
        await imagePage.close();
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
    }
    console.log(
      "PASS Student Union 2F/3F/4F picker, open courtyards, room selection, mobile view, and photos",
    );

    await page.goto(url("index.html"));
    const cultureCard = page.locator(
      '.building-card-actions a[href="floor.html?building=culture&floor=1"]',
    );
    assert.equal(await cultureCard.isVisible(), true);
    const cultureMarker = page.locator(
      '.building-marker[data-building-id="culture"]',
    );
    await cultureMarker.locator(".marker-name").click();
    assert.equal(await cultureMarker.getAttribute("aria-pressed"), "true");
    assert.match(
      await cultureMarker.getAttribute("aria-label"),
      /문화관 1층 구조도 열기/,
    );
    await cultureMarker.locator(".marker-pin").click();
    await page.waitForURL("**/floor.html?building=culture&floor=1");
    assert.equal(await page.locator(".floor-room-control").count(), 12);
    assert.equal(await page.locator(".floor-exit-label").count(), 3);
    assert.deepEqual(await geometryProblems("culture", "1"), []);
    await page
      .locator('.floor-room-control[data-room-id="culture-1-102"]')
      .click();
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      "culture-1-102",
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/culture-1-desktop.png"),
    });
    await page.setViewportSize({ width: 320, height: 880 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await page.locator("#floorPlan").screenshot({
      path: path.join(__dirname, "artifacts/culture-1-mobile.png"),
    });
    await page.goto(url("building.html") + "?building=culture");
    assert.equal(await page.locator(".building-floor-link").count(), 4);
    await page.click('.building-floor-link[href$="&floor=1"]');
    await page.waitForURL("**/floor.html?building=culture&floor=1");
    const culturePhoto = await page
      .locator("#floorReference")
      .getAttribute("href");
    await page.goto(url(culturePhoto));
    await page.locator("img").evaluate((image) => image.decode());
    console.log(
      "PASS Cultural Center 1F map and building entry, geometry, room selection, mobile view, and photo",
    );

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("floor.html") + "?building=culture&floor=1");
    assert.deepEqual(
      await page
        .locator("#floorLevels option")
        .evaluateAll((options) => options.map((option) => option.value)),
      ["1", "2", "3", "4"],
    );
    for (const [id, rooms, roomNumber, exits, cropEdges] of [
      ["2", 13, "215", ["up", "right"], 1],
      ["3", 12, "314", ["up", "right", "down"], 2],
      ["4", 11, "404", ["up", "right"], 1],
    ]) {
      await page.selectOption("#floorLevels", id);
      await page.waitForURL("**/floor.html?building=culture&floor=" + id);
      assert.equal(await page.locator(".floor-room-control").count(), rooms);
      assert.equal(await page.locator(".floor-crop-edge").count(), cropEdges);
      assert.deepEqual(
        await page
          .locator(".floor-exit-label")
          .evaluateAll((labels) =>
            labels.map((label) => label.getAttribute("data-exit-direction")),
          ),
        exits,
      );
      assert.deepEqual(await geometryProblems("culture", id), []);
      const roomId = "culture-" + id + "-" + roomNumber;
      await page
        .locator('.floor-room-control[data-room-id="' + roomId + '"]')
        .click();
      assert.equal(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
        roomId,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/culture-" + id + "-desktop.png"),
      });
      await page.setViewportSize({ width: 320, height: 880 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/culture-" + id + "-mobile.png"),
      });
      const photo = await page.locator("#floorReference").getAttribute("href");
      assert.equal(photo, "assets/floors/culture-" + id + "-reference.jpg");
      const imagePage = await browser.newPage();
      try {
        await imagePage.goto(url(photo));
        await imagePage.locator("img").evaluate((image) => image.decode());
      } finally {
        await imagePage.close();
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
    }
    console.log(
      "PASS Cultural Center 2F/3F/4F picker, crop boundaries, exit directions, room selection, mobile view, and photos",
    );

    await page.goto(url("index.html"));
    assert.equal(
      await page
        .locator(
          '.building-card-actions a[href="floor.html?building=library&floor=2"]',
        )
        .isVisible(),
      true,
    );
    const libraryMarker = page.locator(
      '.building-marker[data-building-id="library"]',
    );
    await libraryMarker.locator(".marker-name").click();
    assert.match(
      await libraryMarker.getAttribute("aria-label"),
      /중앙도서관 2층 구조도 열기/,
    );
    await libraryMarker.locator(".marker-pin").click();
    await page.waitForURL("**/floor.html?building=library&floor=2");
    assert.deepEqual(
      await page
        .locator("#floorLevels option")
        .evaluateAll((options) => options.map((option) => option.value)),
      ["2", "3", "4"],
    );
    for (const [id, count, name] of [
      ["2", 2, "자연과학"],
      ["3", 3, "사회과학"],
      ["4", 3, "인문과학"],
    ]) {
      await page.selectOption("#floorLevels", id);
      await page.waitForURL("**/floor.html?building=library&floor=" + id);
      assert.equal(await page.locator(".floor-room-control").count(), count);
      assert.equal(
        await page.locator(".floor-room-control.is-open-space").count(),
        2,
      );
      assert.equal(
        await page.locator("#floorOpenSpaceLegend").isVisible(),
        true,
      );
      assert.equal(
        await page.locator("#floorPendingLegend").isVisible(),
        id === "2",
      );
      assert.equal(
        await page.locator(".floor-crop-edge").count(),
        id === "4" ? 1 : 0,
      );
      assert.deepEqual(await geometryProblems("library", id), []);
      const hitLayer = page.locator("#floorHitLayer");
      const box = await hitLayer.boundingBox();
      // 서가 도형 위에서도 원래 자료실이 선택되어야 합니다.
      await hitLayer.click({
        position: { x: (100 * box.width) / 1240, y: (425 * box.height) / 900 },
      });
      assert.equal(
        await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
        "library-" + id + "-" + id + "01",
      );
      assert.match(
        await page.locator("#floorSelectionTitle").textContent(),
        new RegExp(name + "자료실 1"),
      );
      if (id === "2") {
        await page.click("#clearRoomSelection");
        await hitLayer.click({
          position: {
            x: (625 * box.width) / 1240,
            y: (740 * box.height) / 900,
          },
        });
        assert.equal(
          await page.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
          null,
        );
      } else {
        await page
          .locator(
            '.floor-room-control[data-room-id="library-' +
              id +
              "-" +
              id +
              '02"]',
          )
          .click();
        assert.match(
          await page.locator("#floorSelectionTitle").textContent(),
          id === "3" ? /쉼터/ : /정보검색실/,
        );
      }
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/library-" + id + "-desktop.png"),
      });
      await page.setViewportSize({ width: 320, height: 880 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth + 1,
        ),
        false,
      );
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/library-" + id + "-mobile.png"),
      });
      const photo = await page.locator("#floorReference").getAttribute("href");
      const imagePage = await browser.newPage();
      try {
        await imagePage.goto(url(photo));
        await imagePage.locator("img").evaluate((image) => image.decode());
      } finally {
        await imagePage.close();
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
    }
    await page.goto(url("building.html") + "?building=library");
    assert.equal(await page.locator(".building-floor-link").count(), 3);
    await page.click('.building-floor-link[href$="&floor=2"]');
    await page.waitForURL("**/floor.html?building=library&floor=2");
    console.log(
      "PASS Central Library entry, open collection selection over shelves, excluded unnumbered space, lounge/internet room, photos, and mobile views",
    );

    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto(url("building.html") + "?building=all");
    await page.click("#mapReset");
    await infoMarker.focus();
    await page.keyboard.press("Enter");
    assert.ok(page.url().endsWith("building.html?building=info"));
    assert.equal(await page.locator("#mapZoomLevel").textContent(), "300%");
    assert.equal(
      await infoMarker.evaluate((marker) => marker === document.activeElement),
      true,
    );
    await page.keyboard.press("Enter");
    await page.waitForURL("**/floor.html?building=info&floor=1");
    console.log("PASS map name/pin select-then-open and keyboard repeat");

    assert.deepEqual(
      await page
        .locator("#floorLevels option")
        .evaluateAll((options) => options.map((option) => option.value)),
      ["B1", "1", "2", "3", "4", "5", "6"],
    );
    for (const id of ["2", "3", "4", "5", "6", "B1"]) {
      await page.selectOption("#floorLevels", id);
      await page.waitForURL("**/floor.html?building=info&floor=" + id);
      assert.equal(await page.locator("#floorLevels").inputValue(), id);
      assert.equal(await page.locator("#floorWorkspace").isVisible(), true);
      assert.equal(await page.locator("#floorPhoto").isVisible(), false);
      assert.equal(
        await page.locator("#floorStampLevel").textContent(),
        id === "B1" ? "B1" : id + "F",
      );
      assert.equal(
        await page.locator("#floorReference").getAttribute("href"),
        "assets/floors/info-" + id.toLowerCase() + "-reference.jpg",
      );
      const shape = await page.evaluate((floorId) => {
        const floor = getSpaceFloor("info", floorId);
        const context = document.createElement("canvas").getContext("2d");
        const outline = createSpacePath({ points: floor.layout.outline });
        const rooms = floor.rooms.map(createSpacePath);
        const facilities = floor.facilities.map(createSpacePath);
        let violations = 0;
        for (let x = 2.5; x < floor.layout.width; x += 5) {
          for (let y = 2.5; y < floor.layout.height; y += 5) {
            const owners = rooms.filter((room) =>
              context.isPointInPath(room, x, y),
            ).length;
            if (
              owners > 1 ||
              (owners &&
                (!context.isPointInPath(outline, x, y) ||
                  facilities.some((item) => context.isPointInPath(item, x, y))))
            )
              violations++;
          }
        }
        return {
          violations,
          count: rooms.length,
          rotation: floor.layout.sourceRotation,
          exits: floor.layout.exits.map((item) => item.direction),
          exitInside: floor.layout.exits.every(
            (item) =>
              context.isPointInPath(outline, item.x, item.y) &&
              !rooms.some((room) =>
                context.isPointInPath(room, item.x, item.y),
              ),
          ),
          stats: SPLACE_FLOOR_CONTEXT.getStats(),
        };
      }, id);
      assert.equal(shape.violations, 0, id + " floor geometry");
      assert.equal(
        shape.count,
        { B1: 9, 2: 15, 3: 16, 4: 19, 5: 20, 6: 20 }[id],
      );
      assert.equal(shape.rotation, id === "B1" ? 0 : 180);
      assert.deepEqual(
        shape.exits,
        id === "B1"
          ? ["left", "right", "right", "down"]
          : id === "6"
            ? ["up", "up", "down", "up"]
            : ["up", "down", "up"],
      );
      assert.equal(shape.exitInside, true, id + " exit locations");
      assert.ok(shape.stats.capacity > 0);
      assert.equal(shape.stats.claimed, 0);
      assert.equal(
        await page.locator(".floor-room-control").count(),
        shape.count,
      );
      assert.equal(
        await page.locator(".floor-exit-label").count(),
        shape.exits.length,
      );
      if (id === "B1")
        assert.equal(
          await page.locator(".floor-stamp span").isVisible(),
          false,
        );
      await page.locator(".floor-room-row").first().click();
      assert.match(page.url(), new RegExp("room=info-" + id + "-"));
      await page.locator("#clearRoomSelection").click();
      await page.locator("#floorPlan").screenshot({
        path: path.join(__dirname, "artifacts/info-plan-" + id + ".png"),
      });
    }
    await page.setViewportSize({ width: 320, height: 880 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(__dirname, "artifacts/info-plan-B1-mobile.png"),
      fullPage: true,
    });
    await page.selectOption("#floorLevels", "1");
    await page.waitForURL("**/floor.html?building=info&floor=1");
    assert.equal(await page.locator("#floorWorkspace").isVisible(), true);
    await page.goBack();
    await page.waitForURL("**/floor.html?building=info&floor=B1");
    assert.equal(await page.locator("#floorLevels").inputValue(), "B1");
    await page.goForward();
    await page.waitForURL("**/floor.html?building=info&floor=1");
    assert.equal(await page.locator("#floorLevels").inputValue(), "1");
    console.log(
      "PASS all six converted plans, photo-aligned exits, room selection, mobile width, and back/forward restoration",
    );

    await page.goto(url("pixel.html") + "?building=info");
    await page.locator("#campusBrowseMode").click();
    await infoMarker.locator(".marker-pin").click();
    assert.ok(page.url().endsWith("pixel.html?building=info"));
    await page.goto(url(sourceImage));
    assert.ok(
      await page
        .locator("img")
        .evaluate((img) => img.complete && img.naturalWidth > 1000),
    );

    const touch = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const touchPage = await touch.newPage();
    await touchPage.goto(floorUrl);
    await touchPage.waitForURL("**/login.html?next=**");
    await touchPage.fill("#studentId", "20261234");
    await touchPage.selectOption("#department", "ai");
    await touchPage.click("#loginButton");
    await touchPage.waitForURL("**/floor.html?**");
    await touchPage.click("#floorZoomIn");
    await touchPage.click("#floorZoomIn");
    await touchPage.locator("#floorViewport").scrollIntoViewIfNeeded();
    const touchBox = await touchPage.locator("#floorViewport").boundingBox();
    const leftBefore = await touchPage
      .locator("#floorViewport")
      .evaluate((element) => element.scrollLeft);
    const session = await touch.newCDPSession(touchPage);
    const finger = {
      x: touchBox.x + touchBox.width * 0.65,
      y: touchBox.y + touchBox.height * 0.6,
    };
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [finger],
    });
    for (let step = 1; step <= 6; step++)
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: finger.x - step * 12, y: finger.y }],
      });
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await touchPage.waitForFunction(
      (left) => document.getElementById("floorViewport").scrollLeft > left + 20,
      leftBefore,
    );
    assert.equal(
      await touchPage.evaluate(() => SPLACE_FLOOR_CONTEXT.selectedRoomId),
      null,
    );
    await touchPage.goto(url("index.html"));
    const touchMarker = touchPage.locator(
      '.building-marker[data-building-id="info"]',
    );
    await touchMarker.locator(".marker-pin").tap();
    assert.equal(await touchMarker.getAttribute("aria-pressed"), "true");
    assert.ok(touchPage.url().endsWith("index.html"));
    await touchMarker.locator(".marker-name").tap();
    await touchPage.waitForURL("**/floor.html?building=info&floor=1");
    await touch.close();
    console.log("PASS native mobile touch pan and two-tap map entry");
    assert.deepEqual(errors, []);
    console.log(
      "PASS responsive layouts, invalid/unprepared spaces, campus/building entry links, original photo, and direct file opening",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
