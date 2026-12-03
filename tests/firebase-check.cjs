// demo-splace Auth·Firestore 에뮬레이터에서 계정과 층 색칠을 확인합니다.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomInt } = require("node:crypto");
const { chromium } = require(
  process.env.SPLACE_PLAYWRIGHT_PATH || "playwright",
);
const root = path.resolve(__dirname, "..");
const sdkPath = process.env.SPLACE_FIREBASE_TEST_SDK;
const testPassword = "demo-splace-password";

async function register(page, base, department) {
  const floor = base + "/floor.html?building=info&floor=1";
  await page.goto(floor);
  await page.waitForURL("**/login.html?next=**");
  assert.equal(
    await page.evaluate(() => SPLACE_FIREBASE_CONFIG.projectId),
    "demo-splace",
  );
  await page.click("#accountModeButton");
  const studentId = String(randomInt(90000000, 99999999));
  await page.fill("#studentId", studentId);
  await page.fill("#password", testPassword);
  await page.selectOption("#department", department);
  await page.click("#loginButton");
  await page.waitForURL(floor);
  await page.waitForFunction(
    () =>
      document.getElementById("floorConnection").textContent ===
      "실시간 공유 중",
  );
  assert.equal(
    await page.evaluate(() => getLoginUser().departmentId),
    department,
  );
  return studentId;
}

async function clickCell(page, x, y) {
  await page.locator("#floorViewport").scrollIntoViewIfNeeded();
  const point = await page.locator("#floorScene").evaluate(
    (scene, cell) => {
      const box = scene.getBoundingClientRect();
      return {
        x:
          box.left +
          ((cell.x + 0.5) / SPLACE_FLOOR_CONTEXT.columns) * box.width,
        y: box.top + ((cell.y + 0.5) / SPLACE_FLOOR_CONTEXT.rows) * box.height,
      };
    },
    { x, y },
  );
  await page.mouse.click(point.x, point.y);
}

async function checkWriteRules(page, cell) {
  const outcomes = await page.evaluate(async (target) => {
    const client = SPLACE_FIREBASE;
    const user = client.getUser();
    const floorPixels = client.db
      .collection("buildings")
      .doc("info")
      .collection("floors")
      .doc("1")
      .collection("floorPixels");
    const cooldown = client.db.collection("userCooldowns").doc(user.uid);
    const timestamp = firebase.firestore.FieldValue.serverTimestamp();

    async function tryWrite(amount, departmentId) {
      const batch = client.db.batch();
      let painted;
      for (let offset = 0; offset < amount; offset++) {
        const x = target.x + offset;
        const y = target.y;
        painted = floorPixels.doc(x + "_" + y);
        batch.set(painted, {
          buildingId: "info",
          floorId: "1",
          version: "info-1-layout-v2",
          x,
          y,
          color: "#FFFFFF",
          departmentId,
          updatedBy: user.uid,
          updatedAt: timestamp,
        });
      }
      batch.set(cooldown, { lastPaintAt: timestamp, lastPixel: painted });
      try {
        await batch.commit();
        return "accepted";
      } catch (error) {
        return error.code;
      }
    }

    return [await tryWrite(1, "ai"), await tryWrite(2, user.departmentId)];
  }, cell);
  assert.deepEqual(outcomes, ["permission-denied", "permission-denied"]);
}

(async function () {
  const server = spawn(process.execPath, ["tools/serve.js", "--emulator"], {
    cwd: root,
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let browser;
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", (data) => {
        const address = String(data).match(/http:\/\/127\.0\.0\.1:\d+/);
        if (address) resolve(address[0]);
      });
      server.on("error", reject);
      server.on("exit", (code) => reject(new Error("Server exited " + code)));
    });
    browser = await chromium.launch({
      headless: true,
      channel: process.env.SPLACE_BROWSER_CHANNEL || "chrome",
    });
    const errors = [];
    async function openBrowserProfile() {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1100 },
      });
      if (sdkPath) {
        await context.route(
          /^https:\/\/www\.gstatic\.com\/firebasejs\/10\.14\.1\/firebase-(app|auth|firestore)-compat\.js$/,
          (route) =>
            route.fulfill({
              path: path.join(
                sdkPath,
                new URL(route.request().url()).pathname.split("/").pop(),
              ),
              contentType: "text/javascript",
            }),
        );
      }
      context.on("page", (page) => {
        page.on("pageerror", (error) => errors.push(error.message));
      });
      return context;
    }
    const [firstProfile, secondProfile] = await Promise.all([
      openBrowserProfile(),
      openBrowserProfile(),
    ]);
    const [first, second] = await Promise.all([
      firstProfile.newPage(),
      secondProfile.newPage(),
    ]);
    const [firstAccount] = await Promise.all([
      register(first, base, "ai"),
      register(second, base, "computer"),
    ]);
    const ranking = await secondProfile.newPage();
    await ranking.goto(base + "/ranking.html");
    await ranking.waitForFunction(() =>
      document.getElementById("rankingFloorGame").hasAttribute("data-claimed"),
    );
    const previousTotal = Number(
      await ranking.locator("#rankingFloorGame").getAttribute("data-claimed"),
    );
    const previousCount = await second.evaluate(
      () => SPLACE_FLOOR_CONTEXT.getStats().claimed,
    );
    const cell = await first.evaluate(() => {
      const owned = new Set(
        SPLACE_FLOOR_CONTEXT.getSnapshot().map(
          (pixel) => pixel.x + "_" + pixel.y,
        ),
      );
      for (let y = 25; y < 47; y++) {
        for (let x = 151; x < 174; x++) {
          if (!owned.has(x + "_" + y)) return { x, y };
        }
      }
      throw new Error("No available test pixel");
    });

    await first.click('#floorPalette [data-color="#EF4444"]');
    await clickCell(first, cell.x, cell.y);
    await first.waitForFunction(() =>
      document
        .getElementById("floorPaintStatus")
        .textContent.includes("색칠했어요"),
    );
    await clickCell(first, cell.x + 1, cell.y);
    assert.match(
      await first.locator("#floorPaintStatus").textContent(),
      /대기/,
    );
    await second.waitForFunction(
      (claimed) => SPLACE_FLOOR_CONTEXT.getStats().claimed === claimed,
      previousCount + 1,
    );
    await ranking.waitForFunction(
      (claimed) =>
        Number(document.getElementById("rankingFloorGame").dataset.claimed) ===
        claimed,
      previousTotal + 1,
    );
    await checkWriteRules(second, cell);

    await second.click('#floorPalette [data-color="#2563EB"]');
    await clickCell(second, cell.x, cell.y);
    await first.waitForFunction(
      (target) =>
        SPLACE_FLOOR_CONTEXT.getSnapshot().some(
          (pixel) =>
            pixel.x === target.x &&
            pixel.y === target.y &&
            pixel.departmentId === "computer",
        ),
      cell,
    );
    await first.reload();
    await first.waitForFunction(
      (count) =>
        window.SPLACE_FLOOR_CONTEXT &&
        SPLACE_FLOOR_CONTEXT.getStats().claimed === count,
      previousCount + 1,
    );
    assert.equal(
      await first.evaluate(() => localStorage.getItem(SPLACE_FLOOR_KEY)),
      null,
    );
    assert.equal(await first.evaluate(() => getLoginUser().departmentId), "ai");
    console.log(
      "PASS Firebase accounts, live floor pixels and ranking, cooldown and reload",
    );

    const room = base + "/room.html?building=info&floor=1&room=info-1-101";
    await first.goto(room);
    await first.waitForFunction(() =>
      document
        .getElementById("roomConnection")
        .textContent.includes("Firebase 연결됨"),
    );
    await first.waitForFunction(
      () =>
        document.getElementById("roomCooldown").textContent ===
        "색칠할 준비 완료",
    );
    assert.equal(
      await first.evaluate(() =>
        SPLACE_ROOM_CONTEXT.submitPixel(3, 4, "#22C55E"),
      ),
      true,
      await first.locator("#roomFeedback").textContent(),
    );
    await first.waitForFunction(() =>
      SPLACE_ROOM_CONTEXT.getSnapshot().pixels.some(
        (pixel) => pixel.color === "#22C55E",
      ),
    );
    await first.getByRole("button", { name: "로그아웃" }).click();
    await first.waitForURL("**/login.html**");
    await first.goto(room);
    await first.waitForURL("**/login.html?next=**");
    await first.fill("#studentId", firstAccount);
    await first.fill("#password", testPassword);
    await first.click("#loginButton");
    await first.waitForURL(room);
    assert.deepEqual(errors, []);
    console.log(
      "PASS server ownership and one-pixel write rules, legacy room storage, and sign-in after logout",
    );
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
