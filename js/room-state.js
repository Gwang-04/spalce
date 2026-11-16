// 호실 데모 규격. 크기 변경 시 version도 변경하여 이전 저장 자료와 구분합니다.
var SPLACE_ROOM_CONFIG = Object.freeze({
  columns: 40,
  rows: 40,
  cooldownMs: 5000,
  version: "room-v1",
});

function createRoomState(roomId, config) {
  var cells = new Map();
  function validate(pixel) {
    return (
      !!pixel &&
      pixel.roomId === roomId &&
      Number.isInteger(pixel.x) &&
      pixel.x >= 0 &&
      pixel.x < config.columns &&
      Number.isInteger(pixel.y) &&
      pixel.y >= 0 &&
      pixel.y < config.rows &&
      typeof pixel.color === "string" &&
      /^#[0-9a-f]{6}$/i.test(pixel.color) &&
      !!getDepartmentById(pixel.departmentId)
    );
  }
  function copy(p) {
    return {
      roomId: roomId,
      x: p.x,
      y: p.y,
      color: p.color.toUpperCase(),
      departmentId: p.departmentId,
    };
  }
  function key(p) {
    return p.y * config.columns + p.x;
  }
  return {
    validate: validate,
    applyPixel: function (pixel) {
      if (!validate(pixel)) return false;
      cells.set(key(pixel), copy(pixel));
      return true;
    },
    replaceSnapshot: function (snapshot) {
      if (
        !snapshot ||
        snapshot.roomId !== roomId ||
        snapshot.version !== config.version ||
        snapshot.columns !== config.columns ||
        snapshot.rows !== config.rows ||
        !Array.isArray(snapshot.pixels) ||
        snapshot.pixels.length > config.columns * config.rows
      )
        return false;
      var next = new Map();
      for (var p of snapshot.pixels) {
        if (!validate(p) || next.has(key(p))) return false;
        next.set(key(p), copy(p));
      }
      cells = next;
      return true;
    },
    getPixels: function () {
      return Array.from(cells.values(), copy);
    },
    getSnapshot: function () {
      return {
        roomId: roomId,
        version: config.version,
        columns: config.columns,
        rows: config.rows,
        pixels: this.getPixels(),
      };
    },
  };
}

// 원격 어댑터는 이 저장소와 독립적으로 연결합니다. 저장 실패는 성공으로 처리하지 않습니다.
function createRoomLocalAdapter(roomId, config) {
  var key = "splaceRoom:" + config.version + ":" + roomId;
  return {
    storageKey: key,
    load: function () {
      var raw = localStorage.getItem(key);
      return raw === null ? null : JSON.parse(raw);
    },
    save: function (snapshot) {
      localStorage.setItem(key, JSON.stringify(snapshot));
    },
  };
}

// 통합 보완: 편집기와 같은 저장 형식을 읽어 호실 → 층 → 건물로 합산합니다.
// 캠퍼스 지도나 도면 예시의 좌표·픽셀은 이 집계에 넣지 않습니다.
function createRoomStats() {
  var stats = {
    capacity: 0,
    claimed: 0,
    unclaimed: 0,
    pixels: {},
    occupancy: {},
  };
  SPLACE_DATA.departments.forEach(function (department) {
    stats.pixels[department.id] = 0;
    stats.occupancy[department.id] = 0;
  });
  return stats;
}

function addRoomStats(total, stats) {
  total.capacity += stats.capacity;
  total.claimed += stats.claimed;
  total.unclaimed = total.capacity - total.claimed;
  SPLACE_DATA.departments.forEach(function (department) {
    var id = department.id;
    total.pixels[id] += stats.pixels[id];
    total.occupancy[id] = total.capacity
      ? (total.pixels[id] / total.capacity) * 100
      : 0;
  });
}

function getRoomGameSummary(buildingId, floorId, roomId) {
  // 잘못된 범위를 전체 범위로 바꿔서 집계하지 않습니다.
  if (buildingId && !getSpaceBuildingById(buildingId)) return null;
  if (floorId && (!buildingId || !getSpaceFloor(buildingId, floorId)))
    return null;
  if (roomId && (!floorId || !getSpaceRoom(buildingId, floorId, roomId)))
    return null;
  var result = {
    stats: createRoomStats(),
    roomCount: 0,
    groups: [],
    snapshot: null,
    unreadable: 0,
  };
  var groups = {};
  SPLACE_SPACES.buildings.forEach(function (building) {
    if (buildingId && building.id !== buildingId) return;
    building.floors.forEach(function (floor) {
      if (!floor.layout || (floorId && floor.id !== floorId)) return;
      floor.rooms.forEach(function (room) {
        if (roomId && room.id !== roomId) return;
        var state = createRoomState(room.id, SPLACE_ROOM_CONFIG);
        try {
          var saved = createRoomLocalAdapter(
            room.id,
            SPLACE_ROOM_CONFIG,
          ).load();
          if (saved !== null && !state.replaceSnapshot(saved))
            result.unreadable++;
        } catch (error) {
          result.unreadable++;
        }
        var snapshot = state.getSnapshot();
        var stats = createRoomStats();
        stats.capacity = SPLACE_ROOM_CONFIG.columns * SPLACE_ROOM_CONFIG.rows;
        stats.claimed = snapshot.pixels.length;
        snapshot.pixels.forEach(function (pixel) {
          stats.pixels[pixel.departmentId]++;
        });
        addRoomStats(result.stats, stats);
        result.roomCount++;
        if (roomId) result.snapshot = snapshot;

        // 캠퍼스에서는 건물별, 건물에서는 층별, 층에서는 호실별로 묶습니다.
        var id = !buildingId ? building.id : !floorId ? floor.id : room.id;
        if (!groups[id]) {
          groups[id] = {
            name: !buildingId
              ? building.name
              : !floorId
                ? floor.name
                : room.name,
            buildingId: building.id,
            floorId: !buildingId ? null : floor.id,
            roomId: floorId ? room.id : null,
            stats: createRoomStats(),
          };
          result.groups.push(groups[id]);
        }
        addRoomStats(groups[id].stats, stats);
      });
    });
  });
  return result;
}
