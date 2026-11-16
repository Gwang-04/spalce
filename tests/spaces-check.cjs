// Node 표준 기능만 사용하는 공간 데이터 검증입니다. 브라우저나 패키지 설치가 필요 없습니다.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/spaces.js"), "utf8");
const legacyData = { canvas: { id: "soongsil-campus" } };
const sandbox = { SPLACE_DATA: legacyData };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "../js/info-floor-plans.js"), "utf8"),
  sandbox,
);
vm.runInContext(
  fs.readFileSync(
    path.join(__dirname, "../js/hyungnam-floor-plans.js"),
    "utf8",
  ),
  sandbox,
);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "../js/student-floor-plans.js"), "utf8"),
  sandbox,
);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "../js/culture-floor-plans.js"), "utf8"),
  sandbox,
);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "../js/library-floor-plans.js"), "utf8"),
  sandbox,
);

const data = JSON.parse(JSON.stringify(sandbox.SPLACE_SPACES));
assert.equal(data.schemaVersion, "spaces-v1");
assert.equal(data.buildings.length, 5);
assert.equal(sandbox.getBuildingEntranceFloor("library").id, "2");
assert.equal(sandbox.getSpaceFloor("library", "1"), null);
assert.equal(sandbox.getSpaceRoom("library", "2", "library-2-202"), null);
assert.equal(sandbox.getBuildingEntranceFloor("info").id, "1");
assert.equal(sandbox.getBuildingEntranceFloor("hyungnam").id, "3");
const culture = sandbox.getBuildingEntranceFloor("culture");
assert.equal(culture.id, "1");
assert.deepEqual(
  Array.from(culture.rooms, (room) => Number(room.number)),
  [101, 102, 103, 104, 105, 106, 107, 111, 112, 113, 114, 115],
);
assert.equal(culture.layout.exits.length, 3);
assert.deepEqual(
  Array.from(
    sandbox.getSpaceBuildingById("culture").floors,
    (floor) => floor.id,
  ),
  ["1", "2", "3", "4"],
);
for (const [id, numbers] of [
  ["2", [201, 202, 203, 204, 205, 206, 207, 208, 211, 212, 213, 214, 215]],
  ["3", [301, 302, 303, 304, 305, 306, 307, 308, 309, 312, 313, 314]],
  ["4", [401, 402, 403, 404, 405, 406, 407, 408, 411, 412, 413]],
]) {
  const floor = sandbox.getSpaceFloor("culture", id);
  assert.deepEqual(
    Array.from(floor.rooms, (room) => Number(room.number)),
    numbers,
  );
}
assert.equal(sandbox.getSpaceFloor("culture", "5"), null);
const student = sandbox.getBuildingEntranceFloor("student");
assert.equal(student.id, "1");
assert.equal(student.rooms.length, 56);
assert.equal(student.layout.exits.length, 4);
assert.equal(
  sandbox.getSpaceRoom("student", "1", "student-1-101-3").number,
  "101-3",
);
assert.equal(
  sandbox.getSpaceRoom("student", "1", "student-1-154").number,
  "154",
);
assert.deepEqual(
  data.buildings
    .find((building) => building.id === "student")
    .floors.map((floor) => floor.id),
  ["1", "2", "3", "4"],
);
for (const [id, rooms, voids, exits] of [
  ["2", 57, 1, 5],
  ["3", 25, 2, 4],
  ["4", 16, 0, 1],
]) {
  const floor = sandbox.getSpaceFloor("student", id);
  assert.equal(floor.rooms.length, rooms);
  assert.equal((floor.layout.voids || []).length, voids);
  assert.equal(floor.layout.exits.length, exits);
}
assert.equal(sandbox.getSpaceFloor("student", "5"), null);
const hyungnam = sandbox.getSpaceFloor("hyungnam", "3");
assert.deepEqual(
  Array.from(hyungnam.rooms, (room) => Number(room.number)),
  [
    301, 302, 303, 304, 305, 306, 307, 308, 309, 311, 312, 313, 314, 315, 317,
    319, 320, 321, 322,
  ],
);
assert.ok(fs.existsSync(path.join(__dirname, "..", hyungnam.source.image)));
assert.deepEqual(
  data.buildings[1].floors.map((item) => item.id),
  ["B1", "1", "3", "4", "5"],
);
assert.equal(sandbox.getSpaceFloor("hyungnam", "B1").rooms.length, 27);
assert.equal(sandbox.getSpaceFloor("hyungnam", "1").rooms.length, 18);
assert.equal(sandbox.getSpaceFloor("hyungnam", "2"), null);
assert.equal(sandbox.getSpaceFloor("hyungnam", "4").rooms.length, 30);
assert.equal(sandbox.getSpaceFloor("hyungnam", "5").rooms.length, 30);
assert.equal(
  sandbox.getSpaceRoom("hyungnam", "4", "hyungnam-4-426-1").number,
  "426-1",
);
assert.equal(sandbox.getSpaceRoom("hyungnam", "5", "hyungnam-5-521"), null);
assert.equal(sandbox.getSpaceRoom("hyungnam", "1", "hyungnam-1-108"), null);
assert.equal(sandbox.getSpaceRoom("hyungnam", "B1", "hyungnam-B1-B115"), null);
const floor = sandbox.getSpaceFloor("info", "1");
assert.ok(floor);
assert.equal(floor.status, "draft");
assert.equal(floor.source.entry, "건물구조도/KakaoTalk_20261023_163759489.jpg");
assert.equal(floor.layout.orientation, "upright-photo");
assert.equal(floor.layout.width, 1000);
assert.equal(floor.layout.height, 900);
assert.deepEqual(
  Array.from(floor.rooms, (room) => room.number),
  ["101", "102", "103", "104", "105", "106", "107", "108", "108-1"],
);
console.log(
  "PASS photo-reviewed room list and independent schematic coordinates",
);

const buildingIds = new Set();
const spaceIds = new Set();
for (const building of data.buildings) {
  assert.ok(!buildingIds.has(building.id), "duplicate building id");
  buildingIds.add(building.id);
  const floorIds = new Set();
  for (const current of building.floors) {
    assert.ok(!floorIds.has(current.id), "duplicate floor id");
    floorIds.add(current.id);
    assert.ok(fs.existsSync(path.join(__dirname, "..", current.source.image)));
    if (current.status === "photo") {
      assert.equal(current.layout, undefined);
      assert.equal(current.rooms, undefined);
      continue;
    }
    const roomNumbers = new Set();
    for (const room of current.rooms) {
      assert.equal(room.id, building.id + "-" + current.id + "-" + room.number);
      assert.ok(!roomNumbers.has(room.number), "duplicate room number");
      roomNumbers.add(room.number);
      assert.equal("occupancy" in room, false);
      assert.equal("capacity" in room, false);
    }
    const allSpaces = [
      ...current.rooms,
      ...current.facilities,
      ...current.unconfirmedRooms,
      ...current.layout.walkways,
    ];
    for (const space of allSpaces) {
      assert.ok(!spaceIds.has(space.id), "duplicate space id: " + space.id);
      spaceIds.add(space.id);
      const rect = space.bounds;
      for (const key of ["x", "y", "width", "height"]) {
        assert.equal(Number.isFinite(rect[key]), true, space.id + ": " + key);
      }
      assert.ok(rect.x >= 0 && rect.y >= 0, space.id + ": negative position");
      assert.ok(rect.width > 0 && rect.height > 0, space.id + ": empty area");
      assert.ok(
        rect.x + rect.width <= current.layout.width,
        space.id + ": horizontal overflow",
      );
      assert.ok(
        rect.y + rect.height <= current.layout.height,
        space.id + ": vertical overflow",
      );
      if (space.points) {
        assert.ok(space.points.length >= 3);
        for (const point of space.points) {
          assert.ok(point.every(Number.isFinite));
          assert.ok(point[0] >= rect.x && point[0] <= rect.x + rect.width);
          assert.ok(point[1] >= rect.y && point[1] <= rect.y + rect.height);
        }
      }
    }
    for (let i = 0; i < allSpaces.length; i++) {
      for (let j = i + 1; j < allSpaces.length; j++) {
        // 꺾인 방은 사각 범위가 겹쳐도 실제 면은 겹치지 않을 수 있습니다.
        // 실제 다각형의 겹침은 floor-check.cjs에서 브라우저 Path2D로 검사합니다.
        if (allSpaces[i].points || allSpaces[j].points) continue;
        const a = allSpaces[i].bounds;
        const b = allSpaces[j].bounds;
        const overlaps =
          a.x < b.x + b.width &&
          a.x + a.width > b.x &&
          a.y < b.y + b.height &&
          a.y + a.height > b.y;
        assert.equal(
          overlaps,
          false,
          allSpaces[i].id + " overlaps " + allSpaces[j].id,
        );
      }
    }
  }
}
console.log(
  "PASS unique ids, polygon bounds, and non-overlapping rectangular spaces",
);

assert.equal(sandbox.getSpaceBuildingById("info").name, "정보과학관");
assert.equal(sandbox.getSpaceRoom("info", "1", "info-1-108-1").number, "108-1");
for (const args of [
  ["student", "1", "info-1-101"],
  ["info", "2", "info-1-101"],
  ["info", "1", "info-1-109"],
  ["info", "1", "101"],
  ["info", "1", "info-1-restroom-113"],
  ["info", "1", "info-1-unconfirmed-a"],
  [null, null, null],
]) {
  assert.equal(sandbox.getSpaceRoom(...args), null);
}
assert.equal(sandbox.getSpaceBuildingById("unknown"), null);
assert.equal(sandbox.getSpaceFloor("info", 1), null);
assert.equal(sandbox.getSpaceFloor("info", "B1").status, "draft");
assert.equal(sandbox.getSpaceFloor("info", "7"), null);
assert.deepEqual(
  data.buildings[0].floors.map((item) => item.id),
  ["B1", "1", "2", "3", "4", "5", "6"],
);
assert.equal(floor.unconfirmedRooms.length, 2);
assert.ok(
  floor.unconfirmedRooms.every((room) => room.observedNumber === "101-1"),
);
assert.equal(sandbox.SPLACE_DATA, legacyData);
console.log(
  "PASS scoped lookups, uncertain/facility exclusion, and unchanged legacy canvas data",
);
