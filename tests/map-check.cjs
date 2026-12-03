const assert = require("node:assert/strict");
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
      viewport: { width: 1440, height: 1100 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(
      pathToFileURL(path.resolve(__dirname, "../login.html")).href,
    );
    await page.fill("#studentId", "20261234");
    await page.selectOption("#department", "ai");
    await page.click("#loginButton");
    await page.waitForURL("**/index.html");
    await page.locator("#campusMapImage").evaluate((image) => image.decode());
    const stats = await page.evaluate(function () {
      return SPLACE_DATA.buildings.map(function (building) {
        return {
          id: building.id,
          capacity: building.territory.capacity,
          bbox: [
            building.territory.x,
            building.territory.y,
            building.territory.width,
            building.territory.height,
          ],
          stats: getCanvasStats(building.id),
        };
      });
    });
    assert.deepEqual(
      stats.map((item) => item.capacity),
      [4195, 6871, 9547, 2978, 3481],
    );
    assert.ok(
      stats.every((item) => item.capacity < item.bbox[2] * item.bbox[3]),
    );
    assert.equal(
      await page.evaluate(() => getCanvasStats("common").capacity),
      1130560,
    );
    assert.equal(await page.locator(".territory-shapes polygon").count(), 5);
    assert.equal(
      await page.locator(".map-attribution").getAttribute("href"),
      "https://www.openstreetmap.org/copyright",
    );
    const geography = await page.evaluate(function () {
      const bounds = SPLACE_DATA.campusMap.bounds;
      const campus = SPLACE_GEOGRAPHY.features.filter(
        (feature) => feature.properties.kind === "campus",
      );
      const exits = SPLACE_GEOGRAPHY.features.filter(
        (feature) => feature.properties.kind === "subway-entrance",
      );
      const points = campus.flatMap(
        (feature) => feature.geometry.coordinates[0],
      );
      points.push(...exits.map((feature) => feature.geometry.coordinates));
      return {
        campusCount: campus.length,
        exits: exits.map((feature) => feature.properties.ref).sort(),
        allInside: points.every(function (point) {
          const position = geoToMapPoint(point[0], point[1]);
          return (
            position.x > 2 &&
            position.x < 98 &&
            position.y > 2 &&
            position.y < 98
          );
        }),
        aspectRatio:
          ((bounds.east - bounds.west) *
            Math.cos((((bounds.north + bounds.south) / 2) * Math.PI) / 180)) /
          (bounds.north - bounds.south),
        versionMatches:
          SPLACE_CAMPUS_V2.coordinateVersion ===
          SPLACE_GEOGRAPHY.metadata.coordinateVersion,
      };
    });
    assert.equal(geography.campusCount, 3);
    assert.deepEqual(geography.exits, ["1", "2", "3", "4"]);
    assert.equal(geography.allInside, true);
    assert.equal(geography.versionMatches, true);
    assert.ok(Math.abs(geography.aspectRatio / (1520 / 1190) - 1) < 0.01);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll(".map-subway-exit")).every(
        (label) => !label.hidden,
      ),
    );
    assert.equal(await page.locator(".map-subway-exit:visible").count(), 4);
    assert.equal(await page.locator(".map-subway-station").isVisible(), true);
    console.log(
      "PASS full campus boundary and all four subway entrances inside expanded map",
    );
    const conserved = await page.evaluate(function () {
      const colors = {};
      const regions = {};
      for (const pixel of getPixelSnapshot()) {
        const building = getBuildingAt(pixel.x, pixel.y);
        const id = building ? building.id : "common";
        colors[pixel.color] = (colors[pixel.color] || 0) + 1;
        regions[id] = (regions[id] || 0) + 1;
      }
      return {
        total: Object.values(regions).reduce((a, b) => a + b, 0),
        owned: getCanvasStats().claimed,
      };
    });
    assert.equal(conserved.total, conserved.owned);
    console.log("PASS real building polygon capacities and source attribution");
    await page.screenshot({
      path: path.resolve(__dirname, "artifacts/flat-campus-desktop.png"),
      fullPage: true,
    });
    await page.locator("#campusMap").screenshot({
      path: path.resolve(__dirname, "artifacts/flat-map-preview.png"),
    });
    await page.click('[data-map-mode="map"]');
    await page.locator("#campusMap").screenshot({
      path: path.resolve(__dirname, "artifacts/flat-map-background.png"),
    });
    await page.click('[data-map-mode="art"]');
    await page
      .locator('.map-focus-button[data-building-id="hyungnam"]')
      .click();
    await page.locator("#campusMap").screenshot({
      path: path.resolve(__dirname, "artifacts/flat-map-detail.png"),
    });
    await page.click("#mapReset");
    await page.click("#mapZoomIn");
    await page.click("#mapZoomIn");
    const viewport = await page.locator("#mapViewport").boundingBox();
    const mouse = {
      x: viewport.x + viewport.width * 0.6,
      y: viewport.y + viewport.height * 0.6,
    };
    await page.mouse.move(mouse.x, mouse.y);
    const anchorBefore = await page
      .locator("#mapScene")
      .evaluate((element, mouse) => {
        const rect = element.getBoundingClientRect();
        return [
          (mouse.x - rect.left) / rect.width,
          (mouse.y - rect.top) / rect.height,
        ];
      }, mouse);
    await page.mouse.wheel(0, -150);
    await page.waitForFunction(
      () => document.getElementById("mapZoomLevel").textContent === "250%",
    );
    const anchorAfter = await page
      .locator("#mapScene")
      .evaluate((element, mouse) => {
        const rect = element.getBoundingClientRect();
        return [
          (mouse.x - rect.left) / rect.width,
          (mouse.y - rect.top) / rect.height,
        ];
      }, mouse);
    assert.ok(Math.abs(anchorBefore[0] - anchorAfter[0]) < 0.003);
    assert.ok(Math.abs(anchorBefore[1] - anchorAfter[1]) < 0.003);
    await page.locator("#mapViewport").focus();
    for (let i = 0; i < 14; i++) await page.keyboard.press("+");
    assert.equal(await page.locator("#mapZoomLevel").textContent(), "3200%");
    assert.equal(await page.locator("#mapZoomIn").isDisabled(), true);
    assert.equal(await page.locator("#mapGrid").isVisible(), true);
    for (let i = 0; i < 18; i++) await page.keyboard.press("-");
    assert.equal(await page.locator("#mapZoomLevel").textContent(), "100%");
    assert.equal(await page.locator("#mapZoomOut").isDisabled(), true);
    assert.equal(await page.locator("#mapGrid").isVisible(), false);
    await page.keyboard.press("Home");
    await page.click("#mapFullscreen");
    await page.waitForFunction(
      () =>
        document.fullscreenElement &&
        document.fullscreenElement.id === "campusMap",
    );
    await page.waitForFunction(
      () =>
        document
          .getElementById("mapFullscreen")
          .getAttribute("aria-pressed") === "true",
    );
    assert.equal(
      await page.locator("#mapFullscreen").getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await page.locator(".map-attribution").isVisible(), true);
    await page.click("#mapFullscreen");
    await page.waitForFunction(() => !document.fullscreenElement);
    console.log(
      "PASS pointer-centered wheel zoom, keyboard bounds/automatic grid, and full-screen controls",
    );

    await page.locator('.map-focus-button[data-building-id="info"]').click();
    const selection = await page.evaluate(function () {
      const pixel = getPixelSnapshot()[0];
      const rect = document.getElementById("mapScene").getBoundingClientRect();
      return {
        x: pixel.x,
        y: pixel.y,
        clientX:
          rect.left +
          ((pixel.x + 0.5) / SPLACE_DATA.canvas.columns) * rect.width,
        clientY:
          rect.top + ((pixel.y + 0.5) / SPLACE_DATA.canvas.rows) * rect.height,
      };
    });
    await page.mouse.click(selection.clientX, selection.clientY);
    assert.equal(
      await page.locator("#pixelCoordinates").textContent(),
      "X " + selection.x + " · Y " + selection.y,
    );
    assert.equal(
      await page.locator("#pixelRegionName").textContent(),
      "정보과학관",
    );
    assert.match(
      await page.locator("#selectedPixelLink").getAttribute("href"),
      /map=flat-campus-v3/,
    );
    const original = await page.evaluate(() => getPixelSnapshot());
    await page.click("#mapReset");
    await page.click('[data-map-mode="map"]');
    await page.selectOption("#gridMode", "off");
    await page.uncheck("#showLabels");
    await page.uncheck("#showRegions");
    await page.locator("#mapOpacity").fill("25");
    assert.deepEqual(await page.evaluate(() => getPixelSnapshot()), original);
    assert.equal(await page.locator(".building-marker:visible").count(), 0);
    assert.equal(await page.locator(".map-place-label:visible").count(), 0);
    await page.check("#showLabels");
    await page.check("#showRegions");
    await page.locator("#mapOpacity").fill("100");
    await page.selectOption("#gridMode", "auto");
    await page.click('[data-map-mode="art"]');
    console.log(
      "PASS exact grid-cell hit testing and non-destructive independent map layers",
    );

    await page.evaluate(() =>
      localStorage.setItem(
        "splaceMapPreferences",
        JSON.stringify({ grid: false }),
      ),
    );
    await page.reload();
    assert.equal(await page.locator("#gridMode").inputValue(), "off");
    await page.selectOption("#gridMode", "auto");
    console.log(
      "PASS legacy grid preference migration without deleting user settings",
    );

    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll(".building-marker")).every(
          function (button) {
            const rect = button
              .querySelector(".marker-name")
              .getBoundingClientRect();
            const view = document
              .getElementById("mapViewport")
              .getBoundingClientRect();
            return (
              rect.top >= view.top &&
              rect.bottom <= view.bottom &&
              rect.left >= view.left &&
              rect.right <= view.right
            );
          },
        ),
      );
      await page.waitForFunction(() => {
        const label = document.querySelector(".map-subway-station");
        const rect = label.getBoundingClientRect();
        const view = document
          .getElementById("mapViewport")
          .getBoundingClientRect();
        return (
          !label.hidden &&
          rect.left >= view.left &&
          rect.right <= view.right &&
          rect.top >= view.top &&
          rect.bottom <= view.bottom
        );
      });
      assert.ok((await page.locator(".map-subway-exit:visible").count()) >= 1);
    }
    await page.setViewportSize({ width: 390, height: 1000 });
    await page.evaluate(() => {
      document.activeElement.blur();
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path: path.resolve(__dirname, "artifacts/flat-campus-mobile.png"),
      fullPage: true,
    });
    const pixelUrl = pathToFileURL(
      path.resolve(__dirname, "../pixel.html"),
    ).href;
    await page.goto(pixelUrl + "?x=244&y=200&map=old-isometric-map");
    assert.match(await page.locator("#pageNotice").textContent(), /이전 지도/);
    assert.equal(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.selectedPixel),
      null,
    );
    await page.goto(pixelUrl + "?building=info&x=246&y=200&map=flat-campus-v1");
    assert.match(await page.locator("#pageNotice").textContent(), /이전 지도/);
    assert.equal(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.selectedPixel),
      null,
    );
    assert.equal(
      await page.evaluate(() =>
        replacePixelSnapshot(getPixelSnapshot(), "flat-campus-v1"),
      ),
      false,
    );
    await page.goto(pixelUrl + "?building=info&x=240&y=173&map=flat-campus-v2");
    assert.deepEqual(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.selectedPixel),
      { x: 962, y: 694 },
    );
    assert.equal(
      await page.evaluate(() => SPLACE_MAP_CONTEXT.activateEditor()),
      true,
    );
    await page.check("#showLabels");
    assert.equal(
      await page
        .locator(".building-marker")
        .first()
        .evaluate((element) => getComputedStyle(element).pointerEvents),
      "none",
    );
    const zoomBeforeEditing = await page.locator("#mapZoomLevel").textContent();
    await page.locator("#mapViewport").focus();
    await page.keyboard.press("+");
    assert.equal(
      await page.locator("#mapZoomLevel").textContent(),
      zoomBeforeEditing,
    );
    console.log(
      "PASS mobile building-name placement, coordinate-version migration, and editor event boundary",
    );

    const touchContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const touchPage = await touchContext.newPage();
    await touchPage.goto(
      pathToFileURL(path.resolve(__dirname, "../login.html")).href,
    );
    await touchPage.fill("#studentId", "20261234");
    await touchPage.selectOption("#department", "ai");
    await touchPage.click("#loginButton");
    await touchPage.waitForURL("**/index.html");
    await touchPage.click("#mapZoomIn");
    await touchPage.click("#mapZoomIn");
    await touchPage.locator("#mapViewport").scrollIntoViewIfNeeded();
    const touchBox = await touchPage.locator("#mapViewport").boundingBox();
    const scrollBefore = await touchPage
      .locator("#mapViewport")
      .evaluate((element) => element.scrollLeft);
    const session = await touchContext.newCDPSession(touchPage);
    const finger = {
      x: touchBox.x + touchBox.width * 0.6,
      y: touchBox.y + touchBox.height * 0.6,
    };
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [finger],
    });
    for (let step = 1; step <= 5; step++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: finger.x - step * 15, y: finger.y }],
      });
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await touchPage.waitForFunction(
      (left) => document.getElementById("mapViewport").scrollLeft > left + 20,
      scrollBefore,
    );
    assert.equal(
      await touchPage.evaluate(() => SPLACE_MAP_CONTEXT.selectedPixel),
      null,
    );
    await touchContext.close();
    console.log(
      "PASS native mobile touch pan without accidental pixel selection",
    );
    assert.deepEqual(errors, []);
    console.log("PASS flat map interaction checks and screenshots");
  } finally {
    await browser.close();
  }
})().catch(function (error) {
  console.error(error);
  process.exitCode = 1;
});
