// 앱 실행에는 필요하지 않습니다. 브라우저 검증에서만 Playwright를 사용합니다.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { pathToFileURL } = require("node:url");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");
const artifacts = path.join(__dirname, "artifacts");
fs.mkdirSync(artifacts, { recursive: true });

async function startServer() {
  const child = spawn(
    process.execPath,
    [path.join(root, "tools/serve.js"), "--demo"],
    {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const base = await new Promise(function (resolve, reject) {
    child.stdout.on("data", function (data) {
      const match = data.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) resolve(match[0]);
    });
    child.on("error", reject);
    child.on("exit", function (code) {
      reject(new Error("Preview server stopped: " + code));
    });
  });
  return { child, base };
}
async function checkLayout(page, label) {
  const issues = await page.evaluate(function () {
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth + 1)
      problems.push("horizontal page overflow");
    for (const element of document.querySelectorAll(
      ".map-summary-card, .rank-row, .btn, .map-display-controls, .stats-strip > div, .header-nav",
    )) {
      if (!element.getBoundingClientRect().width) continue;
      if (element.scrollWidth > element.clientWidth + 2)
        problems.push(element.className + " content overflow");
    }
    const scene = document.getElementById("mapScene");
    if (scene) {
      const image = document
        .getElementById("campusMapImage")
        .getBoundingClientRect();
      const pixels = document
        .getElementById("pixelCanvasMount")
        .getBoundingClientRect();
      if (
        Math.abs(image.width - pixels.width) > 1 ||
        Math.abs(image.height - pixels.height) > 1
      )
        problems.push("pixel/map alignment");
      const tools = document
        .querySelector(".map-tools")
        .getBoundingClientRect();
      const badge = document
        .querySelector(".map-heading-label")
        .getBoundingClientRect();
      if (
        tools.left < badge.right &&
        tools.right > badge.left &&
        tools.top < badge.bottom &&
        tools.bottom > badge.top
      )
        problems.push("overlapping map controls");
    }
    return problems;
  });
  assert.deepEqual(issues, [], label);
}
async function screenshot(page, name) {
  await page.evaluate(function () {
    window.scrollTo(0, 0);
  });
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: path.join(artifacts, name + ".png"),
    fullPage: true,
  });
}

(async function () {
  let browser;
  let preview;
  try {
    preview = await startServer();
    browser = await chromium.launch({
      headless: true,
      channel: process.env.SPLACE_BROWSER_CHANNEL || "chromium",
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const page = await context.newPage();
    const errors = [];
    const badResponses = [];
    page.on("pageerror", function (error) {
      errors.push(error.message);
    });
    page.on("response", function (response) {
      if (response.status() >= 400) badResponses.push(response.url());
    });
    const base = preview.base;
    await page.goto(base + "/ranking.html?building=info");
    await page.waitForURL("**/login.html?next=**");
    await page.fill("#studentId", "abc123");
    await page.click("#loginButton");
    assert.match(await page.locator("#studentIdError").textContent(), /8자리/);
    await page.fill("#studentId", "20261234");
    await page.click("#loginButton");
    assert.match(await page.locator("#departmentError").textContent(), /선택/);
    await page.selectOption("#department", "ai");
    await page.click("#loginButton");
    await page.waitForURL("**/ranking.html?building=info");
    assert.equal(await page.locator("#rankingScope").inputValue(), "info");
    console.log(
      "PASS virtual login, field validation, storage, and ranking return URL",
    );

    await page.goto(base + "/index.html");
    assert.equal(await page.locator(".building-marker").count(), 5);
    assert.equal(await page.locator(".map-summary-card").count(), 5);
    assert.equal(
      await page.locator(".room-card, .floor-card, .room-link").count(),
      0,
    );
    const original = await page.evaluate(function () {
      return getPixelSnapshot();
    });
    assert.ok(original.length > 500);
    const rendered = await page.evaluate(async function () {
      await document.getElementById("campusMapImage").decode();
      const preview = document.getElementById("campusPixelPreview");
      const context = preview.getContext("2d");
      const pixels = getPixelSnapshot();
      const rgba = context.getImageData(
        0,
        0,
        preview.width,
        preview.height,
      ).data;
      let colored = 0;
      for (const pixel of pixels)
        if (rgba[(pixel.y * preview.width + pixel.x) * 4 + 3] === 255)
          colored++;
      return {
        colored,
        width: preview.width,
        height: preview.height,
        valid: validatePixelSnapshot(pixels),
        imageWidth: document.getElementById("campusMapImage").naturalWidth,
      };
    });
    assert.equal(rendered.width, 1216);
    assert.equal(rendered.height, 952);
    assert.equal(rendered.imageWidth, 3040);
    assert.equal(rendered.colored, original.length);
    assert.equal(rendered.valid, true);
    await checkLayout(page, "campus desktop");
    await screenshot(page, "campus-desktop");
    await page
      .locator("#campusMap")
      .screenshot({ path: path.join(artifacts, "campus-map-preview.png") });
    console.log(
      "PASS separate campus preview, high-resolution flat map, and nonblank pixel layer",
    );

    const aggregation = await page.evaluate(function () {
      const campus = getCanvasStats();
      const parts = SPLACE_DATA.buildings.map(function (building) {
        return getCanvasStats(building.id);
      });
      parts.push(getCanvasStats("common"));
      const totals = { capacity: 0, claimed: 0, pixels: {} };
      for (const department of SPLACE_DATA.departments)
        totals.pixels[department.id] = 0;
      for (const part of parts) {
        totals.capacity += part.capacity;
        totals.claimed += part.claimed;
        for (const id in part.pixels) totals.pixels[id] += part.pixels[id];
      }
      const edge = getBuildingById("info").territory;
      const firstCell = Object.keys(edge.cells)[0].split(":").map(Number);
      let cutout = null;
      for (let y = edge.y; y < edge.y + edge.height && !cutout; y++) {
        for (let x = edge.x; x < edge.x + edge.width; x++) {
          if (!isInTerritory(x, y, edge)) {
            cutout = getBuildingAt(x, y);
            break;
          }
        }
      }
      return {
        campus,
        totals,
        empty: getCanvasStats("missing"),
        firstInside: getBuildingAt(firstCell[0], firstCell[1]).id,
        polygonCapacity: edge.capacity,
        boxCapacity: edge.width * edge.height,
        cutout,
        outside: getBuildingAt(edge.x + edge.width, edge.y),
        difference: getCanvasStats("common").claimed,
      };
    });
    assert.equal(aggregation.campus.capacity, 1216 * 952);
    assert.equal(aggregation.campus.claimed, original.length);
    assert.equal(
      aggregation.campus.claimed + aggregation.campus.unclaimed,
      aggregation.campus.capacity,
    );
    assert.equal(aggregation.totals.capacity, aggregation.campus.capacity);
    assert.equal(aggregation.totals.claimed, aggregation.campus.claimed);
    assert.deepEqual(aggregation.totals.pixels, aggregation.campus.pixels);
    assert.equal(aggregation.empty.capacity, 0);
    assert.equal(aggregation.firstInside, "info");
    assert.equal(aggregation.outside, null);
    assert.ok(aggregation.polygonCapacity < aggregation.boxCapacity);
    assert.equal(aggregation.cutout, null);
    assert.ok(aggregation.difference > 0);
    console.log(
      "PASS building/common partitions, exact pixel counts, and exclusive region boundaries",
    );

    await page.click('[data-map-mode="ownership"]');
    const ownerView = await page.evaluate(function () {
      const pixel = getPixelSnapshot().find(function (pixel) {
        return pixel.departmentId === "ai";
      });
      return Array.from(
        document
          .getElementById("campusPixelPreview")
          .getContext("2d")
          .getImageData(pixel.x, pixel.y, 1, 1).data,
      );
    });
    assert.deepEqual(ownerView, [37, 99, 235, 255]);
    await page.click('[data-map-mode="map"]');
    assert.equal(await page.locator("#pixelCanvasMount").isVisible(), false);
    await page.click('[data-map-mode="art"]');
    assert.equal(await page.locator("#gridMode").inputValue(), "auto");
    assert.equal(await page.locator("#mapGrid").isVisible(), false);
    await page.selectOption("#gridMode", "on");
    assert.equal(await page.locator("#mapGrid").isVisible(), true);
    await page.selectOption("#gridMode", "off");
    await page.uncheck("#showLabels");
    assert.equal(
      await page.locator(".building-marker").first().isVisible(),
      false,
    );
    assert.equal(await page.locator(".map-place-label:visible").count(), 0);
    await page.locator("#mapOpacity").fill("45");
    assert.equal(
      await page.locator("#campusMapImage").evaluate(function (image) {
        return image.style.opacity;
      }),
      "0.45",
    );
    await page.uncheck("#showRegions");
    assert.equal(
      await page.locator("#territoryLayer").evaluate(function (element) {
        return element.classList.contains("hide-outlines");
      }),
      true,
    );
    await page.check("#showRegions");
    await page.locator("#artOpacity").fill("65");
    assert.equal(await page.locator("#artOpacityValue").textContent(), "65%");
    await page.reload();
    assert.equal(await page.locator("#artOpacity").inputValue(), "65");
    assert.equal(await page.locator("#showLabels").isChecked(), false);
    assert.equal(await page.locator("#mapOpacity").inputValue(), "45");
    assert.equal(await page.locator("#gridMode").inputValue(), "off");
    await page.check("#showLabels");
    await page.locator("#mapOpacity").fill("100");
    await page.selectOption("#gridMode", "auto");
    await page.locator("#artOpacity").fill("90");
    const before = await page.evaluate(function () {
      return getPixelSnapshot();
    });
    const mapBounds = await page.locator("#mapViewport").boundingBox();
    await page.mouse.click(
      mapBounds.x + mapBounds.width * 0.55,
      mapBounds.y + mapBounds.height * 0.8,
    );
    assert.equal(await page.locator("#pixelInspector").isVisible(), true);
    assert.deepEqual(
      await page.evaluate(function () {
        return getPixelSnapshot();
      }),
      before,
    );
    await page.locator("#selectedPixelLink").click();
    await page.waitForURL("**/pixel.html?x=**");
    assert.equal(
      (await page.locator("#editorStatus").textContent()).trim(),
      "지도 색칠 모드",
    );
    const mapContext = await page.evaluate(function () {
      return {
        id: SPLACE_MAP_CONTEXT.canvasId,
        columns: SPLACE_MAP_CONTEXT.columns,
        rows: SPLACE_MAP_CONTEXT.rows,
        version: SPLACE_MAP_CONTEXT.coordinateVersion,
        department: SPLACE_MAP_CONTEXT.user.departmentId,
        selection: SPLACE_MAP_CONTEXT.selectedPixel,
        noRoom: !("roomId" in SPLACE_MAP_CONTEXT),
        noFloor: !("floorId" in SPLACE_MAP_CONTEXT),
      };
    });
    assert.equal(mapContext.id, "soongsil-campus");
    assert.equal(mapContext.columns, 1216);
    assert.equal(mapContext.rows, 952);
    assert.equal(mapContext.version, "flat-campus-v3");
    assert.equal(mapContext.department, "ai");
    assert.ok(mapContext.selection);
    assert.equal(mapContext.noRoom && mapContext.noFloor, true);
    console.log(
      "PASS art/owner/map layers, grid, opacity persistence, read-only inspection, shared canvas handoff",
    );

    await page.goto(base + "/index.html");
    for (const id of ["info", "hyungnam", "student", "culture", "library"]) {
      await page
        .locator('.map-focus-button[data-building-id="' + id + '"]')
        .click();
      assert.equal(await page.locator("#mapZoomLevel").textContent(), "300%");
      assert.equal(await page.locator("#mapGrid").isVisible(), false);
      assert.equal(
        await page
          .locator('.building-marker[aria-pressed="true"]')
          .getAttribute("data-building-id"),
        id,
      );
      assert.equal(
        await page.locator("#openCanvas").getAttribute("href"),
        "pixel.html?building=" + id,
      );
      assert.equal(
        await page.evaluate(function () {
          return SPLACE_MAP_CONTEXT.selectedPixel;
        }),
        null,
      );
      assert.doesNotMatch(
        await page.locator("#openCanvas").getAttribute("href"),
        /[?&]x=/,
      );
    }
    await page.click("#mapReset");
    assert.equal(
      await page.locator("#openCanvas").getAttribute("href"),
      "pixel.html",
    );
    assert.equal(await page.locator("#mapZoomLevel").textContent(), "100%");
    assert.equal(
      await page.locator('.building-marker[aria-pressed="true"]').count(),
      0,
    );
    assert.equal(
      await page.locator("#selectedRegionName").textContent(),
      "전체 캠퍼스",
    );
    await page.click("#mapZoomIn");
    await page.click("#mapZoomIn");
    const box = await page.locator("#mapViewport").boundingBox();
    const scroll = await page
      .locator("#mapViewport")
      .evaluate(function (element) {
        return element.scrollLeft;
      });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 50, box.y + box.height / 2);
    await page.mouse.up();
    assert.ok(
      (await page.locator("#mapViewport").evaluate(function (element) {
        return element.scrollLeft;
      })) < scroll,
    );
    await page.click("#mapReset");
    await page.fill("#buildingSearch", "없는 건물");
    assert.equal(await page.locator("#buildingEmpty").isVisible(), true);
    assert.equal(await page.locator("#campusMap").isVisible(), true);
    await page.click("#resetBuildingSearch");
    await page.selectOption("#buildingFilter", "mine");
    assert.equal(await page.locator(".map-summary-card").count(), 1);
    await page.selectOption("#buildingFilter", "all");
    await page.locator('.building-card-link[href*="info"]').click();
    await page.waitForURL("**/building.html?building=info");
    assert.equal(
      await page.locator("#buildingName").textContent(),
      "정보과학관",
    );
    assert.equal(await page.locator(".building-floor-link").count(), 7);
    assert.equal(
      await page
        .locator('.building-floor-link[href$="&floor=1"]')
        .getAttribute("href"),
      "floor.html?building=info&floor=1",
    );
    assert.equal(
      decodeURIComponent(
        await page.locator("#buildingNaverMap").getAttribute("href"),
      ),
      "https://map.naver.com/p/search/숭실대학교 정보과학관",
    );
    await page.selectOption("#buildingSelect", "student");
    assert.equal(await page.locator("#buildingName").textContent(), "학생회관");
    await page.selectOption("#buildingSelect", "");
    await page.reload();
    assert.equal(
      await page.locator("#buildingName").textContent(),
      "전체 캠퍼스",
    );
    assert.equal(await page.locator("#pageNotice").count(), 0);
    console.log(
      "PASS map navigation, reset/pan, region search/filter, building details, Naver links, full-campus reload",
    );

    await page.goto(base + "/ranking.html");
    assert.equal(await page.locator("#territoryTableBody tr").count(), 6);
    assert.equal(
      await page
        .locator('#territoryTableBody tr[data-region="culture"]')
        .count(),
      1,
    );
    await page.selectOption("#rankingScope", "common");
    assert.match(await page.locator("#rankingTitle").textContent(), /공용/);
    await page.selectOption("#rankingSort", "mine");
    assert.equal(
      await page
        .locator("#territoryTableBody tr")
        .first()
        .getAttribute("data-region"),
      "info",
    );
    await screenshot(page, "ranking-desktop");
    // 캠퍼스 편집에서 층 도면으로 들어가 그 자리에서 색칠합니다.
    await page.goto(base + "/building.html?building=info");
    assert.equal(
      await page.locator("#buildingCanvasLink").getAttribute("href"),
      "floor.html?building=info&floor=1",
    );
    await page.goto(base + "/pixel.html?building=info");
    await page.click("#openFloorEditor");
    await page.waitForURL("**/floor.html?building=info&floor=1");
    await page.waitForFunction(() => !!window.SPLACE_FLOOR_CONTEXT);
    assert.equal(await page.locator("#floorPalette button").count(), 16);
    await page.click("#floorPaintMode");
    await page.locator("#floorViewport").focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => SPLACE_FLOOR_CONTEXT.getSnapshot().length),
      1,
    );
    await page.goto(base + "/pixel.html?building=info&floor=1&room=info-1-101");
    assert.equal(
      await page.locator("#openFloorEditor").getAttribute("href"),
      "floor.html?building=info&floor=1&room=info-1-101",
    );
    console.log(
      "PASS campus and building links open direct floor painting, including previous room address parameters",
    );
    await page.goto(base + "/pixel.html?building=info&floor=2&room=201");
    assert.equal(
      await page.locator("#openFloorEditor").getAttribute("href"),
      "floor.html?building=info&floor=2",
    );
    assert.equal(await page.locator("#pageNotice").isVisible(), true);
    await page.goto(base + "/floor.html?building=student&floor=5");
    assert.equal(await page.locator("#floorEmpty").isVisible(), true);
    assert.equal(await page.locator("#floorWorkspace").isVisible(), false);
    const referenceResponse = await page.request.get(
      base + "/assets/floors/info-1-reference.jpg",
    );
    assert.equal(referenceResponse.status(), 200);
    assert.equal(referenceResponse.headers()["content-type"], "image/jpeg");
    await page.goto(base + "/pixel.html?building=missing&x=-1&y=999");
    assert.equal(await page.locator("#pageNotice").isVisible(), true);
    assert.equal(
      await page.evaluate(function () {
        return SPLACE_MAP_CONTEXT.selectedPixel;
      }),
      null,
    );
    console.log(
      "PASS ranking scopes/sort, legacy URLs, invalid building/coordinates",
    );

    await page.goto(base + "/index.html");
    const bridgeTests = await page.evaluate(function () {
      const original = getPixelSnapshot();
      const stats = getCanvasStats();
      const recolored = getPixelSnapshot();
      recolored[0].color = "#ffffff";
      const changedColor = SPLACE_MAP_CONTEXT.refreshSnapshot(recolored);
      const afterColor = getCanvasStats();
      const switched = getPixelSnapshot();
      switched[0].departmentId = "computer";
      const changedOwner = SPLACE_MAP_CONTEXT.refreshSnapshot(switched);
      const afterOwner = getCanvasStats();
      const invalidCases = [
        null,
        [{ x: -1, y: 0, color: "#ffffff", departmentId: "ai" }],
        [{ x: 1216, y: 0, color: "#ffffff", departmentId: "ai" }],
        [{ x: 0.5, y: 0, color: "#ffffff", departmentId: "ai" }],
        [{ x: 0, y: 0, color: "red", departmentId: "ai" }],
        [{ x: 0, y: 0, color: "#ffffff", departmentId: "unknown" }],
        [switched[0], switched[0]],
      ];
      const rejected = invalidCases.every(function (value) {
        return !SPLACE_MAP_CONTEXT.refreshSnapshot(value);
      });
      const unchangedAfterReject =
        JSON.stringify(getCanvasStats()) === JSON.stringify(afterOwner);
      const clone = getPixelSnapshot();
      clone[0].departmentId = "media";
      const isolated =
        getPixelAt(switched[0].x, switched[0].y).departmentId === "computer";
      const cannotEditMain = !SPLACE_MAP_CONTEXT.activateEditor();
      const rejectsOldMap = !SPLACE_MAP_CONTEXT.refreshSnapshot(
        original,
        "old-isometric-map",
      );
      SPLACE_MAP_CONTEXT.refreshSnapshot([]);
      const empty = getCanvasStats();
      const emptyLabel = document.getElementById("campusLeader").textContent;
      SPLACE_MAP_CONTEXT.refreshSnapshot([
        { x: 0, y: 0, color: "#ffffff", departmentId: "ai" },
        { x: 1, y: 0, color: "#ffffff", departmentId: "computer" },
      ]);
      const tieLabel = document.getElementById("campusLeader").textContent;
      const tieRanks = Array.from(
        document.querySelectorAll("#campusRanking .rank-number"),
      ).map(function (element) {
        return element.textContent;
      });
      SPLACE_MAP_CONTEXT.refreshSnapshot(original);
      return {
        changedColor,
        colorUnchanged:
          JSON.stringify(stats.pixels) === JSON.stringify(afterColor.pixels),
        changedOwner,
        ownerAIDelta: stats.pixels.ai - afterOwner.pixels.ai,
        ownerComputerDelta: afterOwner.pixels.computer - stats.pixels.computer,
        rejected,
        unchangedAfterReject,
        isolated,
        cannotEditMain,
        rejectsOldMap,
        empty,
        emptyLabel,
        tieLabel,
        tieRanks,
      };
    });
    assert.equal(bridgeTests.changedColor && bridgeTests.colorUnchanged, true);
    assert.equal(bridgeTests.changedOwner, true);
    assert.equal(bridgeTests.ownerAIDelta, 1);
    assert.equal(bridgeTests.ownerComputerDelta, 1);
    assert.equal(
      bridgeTests.rejected &&
        bridgeTests.unchangedAfterReject &&
        bridgeTests.isolated &&
        bridgeTests.cannotEditMain,
      true,
    );
    assert.equal(bridgeTests.rejectsOldMap, true);
    assert.equal(bridgeTests.empty.claimed, 0);
    assert.match(bridgeTests.emptyLabel, /미점령/);
    assert.match(bridgeTests.tieLabel, /공동 우세/);
    assert.deepEqual(bridgeTests.tieRanks, ["1", "1", "-", "-"]);
    await page.goto(base + "/pixel.html");
    assert.equal(
      await page.evaluate(function () {
        return SPLACE_MAP_CONTEXT.activateEditor();
      }),
      true,
    );
    assert.equal(await page.locator("#campusPixelPreview").isVisible(), false);
    assert.equal(
      await page.locator(".building-marker").first().isVisible(),
      false,
    );
    assert.match(await page.locator("#editorStatus").textContent(), /연결됨/);
    console.log(
      "PASS owner/color separation, atomic snapshot validation, cloned data, empty/ties, editor integration boundary",
    );

    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const address of [
        "login.html",
        "index.html",
        "building.html?building=info",
        "pixel.html",
        "ranking.html",
      ]) {
        await page.goto(base + "/" + address);
        await checkLayout(page, width + "px " + address);
        if (width === 390 || width === 1440)
          await screenshot(
            page,
            address.split(".")[0] + (width === 390 ? "-mobile" : "-desktop"),
          );
      }
    }
    console.log("PASS 5 page layouts at 1440/768/390/320px");
    await page.goto(base + "/login.html?next=https%3A%2F%2Fexample.com");
    assert.equal(
      await page.evaluate(function () {
        return getLoginDestination();
      }),
      "index.html",
    );
    await page.evaluate(function () {
      localStorage.setItem("splaceUser", "bad-json");
    });
    await page.goto(base + "/index.html");
    await page.waitForURL("**/login.html?next=**");
    await page.fill("#studentId", "20261234");
    await page.selectOption("#department", "industrial");
    await page.click("#loginButton");
    await page.waitForURL("**/index.html");
    await checkLayout(page, "long department name at 320px");
    await page.getByRole("button", { name: "로그아웃" }).click();
    await page.waitForURL("**/login.html");
    assert.equal(
      await page.evaluate(function () {
        return localStorage.getItem("splaceUser");
      }),
      null,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(badResponses, []);

    const filePage = await browser.newPage();
    await filePage.goto(pathToFileURL(path.join(root, "login.html")).href);
    await filePage.fill("#studentId", "20261234");
    await filePage.selectOption("#department", "ai");
    await filePage.click("#loginButton");
    await filePage.waitForURL("**/index.html");
    assert.equal(await filePage.locator(".building-marker").count(), 5);
    console.log(
      "PASS internal return URL, corrupted login, logout, no browser/asset errors, direct HTML opening",
    );
    console.log("Screenshots: tests/artifacts/");
  } finally {
    if (browser) await browser.close();
    if (preview) {
      const stopped = new Promise(function (resolve) {
        preview.child.once("exit", resolve);
      });
      preview.child.kill();
      await stopped;
    }
  }
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
