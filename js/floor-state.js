// 층 하나가 편집판 하나입니다. 좌표와 저장을 도면 표시 코드와 분리합니다.
var SPLACE_FLOOR_KEY = "splaceFloor:floor-v1";
var SPLACE_FLOOR_CELL_SIZE = 5;
var SPLACE_FLOOR_COOLDOWN = 5000;
var floorGridCache = new WeakMap();

function getFloorGrid(floor) {
  if (floorGridCache.has(floor)) return floorGridCache.get(floor);
  var layout = floor.layout;
  var size = SPLACE_FLOOR_CELL_SIZE;
  var columns = Math.ceil(layout.width / size);
  var rows = Math.ceil(layout.height / size);
  var pathData = [layout.outline]
    .concat(layout.voids || [])
    .map(function (loop) {
      return (
        "M" +
        loop
          .map(function (point) {
            return point.join(",");
          })
          .join(" ") +
        "Z"
      );
    })
    .join(" ");
  var path = new Path2D(pathData);
  var context = document.createElement("canvas").getContext("2d");
  var mask = new Uint8Array(columns * rows);
  var capacity = 0;
  var firstCell = null;
  var closest = Infinity;
  var bounds = getSpaceBounds(layout.outline);

  // 도면에 그린 윤곽 그대로 판정합니다. 가운데가 안에 있는 칸만 칠합니다.
  for (
    var y = Math.max(0, Math.floor(bounds.y / size));
    y < Math.min(rows, Math.ceil((bounds.y + bounds.height) / size));
    y++
  ) {
    for (
      var x = Math.max(0, Math.floor(bounds.x / size));
      x < Math.min(columns, Math.ceil((bounds.x + bounds.width) / size));
      x++
    ) {
      if (
        !context.isPointInPath(
          path,
          (x + 0.5) * size,
          (y + 0.5) * size,
          "evenodd",
        )
      )
        continue;
      mask[y * columns + x] = 1;
      capacity++;
      var distance = (x + 0.5 - columns / 2) ** 2 + (y + 0.5 - rows / 2) ** 2;
      if (distance < closest) {
        closest = distance;
        firstCell = { x: x, y: y };
      }
    }
  }
  var grid = {
    columns: columns,
    rows: rows,
    mask: mask,
    capacity: capacity,
    pathData: pathData,
    path: path,
    firstCell: firstCell,
  };
  floorGridCache.set(floor, grid);
  return grid;
}

function isFloorCell(grid, x, y) {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    x < grid.columns &&
    y >= 0 &&
    y < grid.rows &&
    grid.mask[y * grid.columns + x] === 1
  );
}

function getFloorRoomIndex(floor) {
  var grid = getFloorGrid(floor);
  if (grid.roomIndex) return grid.roomIndex;
  var size = SPLACE_FLOOR_CELL_SIZE;
  var context = document.createElement("canvas").getContext("2d");
  var byCell = new Uint16Array(grid.mask.length);
  var capacities = floor.rooms.map(function (room, index) {
    var box = room.bounds;
    var path = createSpacePath(room);
    var count = 0;
    for (
      var y = Math.floor(box.y / size);
      y < Math.ceil((box.y + box.height) / size);
      y++
    ) {
      for (
        var x = Math.floor(box.x / size);
        x < Math.ceil((box.x + box.width) / size);
        x++
      ) {
        if (
          !isFloorCell(grid, x, y) ||
          !context.isPointInPath(path, (x + 0.5) * size, (y + 0.5) * size)
        )
          continue;
        var key = y * grid.columns + x;
        if (byCell[key]) continue;
        byCell[key] = index + 1;
        count++;
      }
    }
    return count;
  });
  grid.roomIndex = { byCell: byCell, capacities: capacities };
  return grid.roomIndex;
}

function readFloorGame() {
  var raw = localStorage.getItem(SPLACE_FLOOR_KEY);
  if (raw === null) return { boards: {}, cooldowns: {} };
  var game = JSON.parse(raw);
  if (
    !game ||
    !game.boards ||
    !game.cooldowns ||
    typeof game.boards !== "object" ||
    typeof game.cooldowns !== "object" ||
    Array.isArray(game.boards) ||
    Array.isArray(game.cooldowns)
  )
    throw new Error("층 저장 자료 형식 오류");
  for (var studentId in game.cooldowns) {
    if (
      !/^\d{8}$/.test(studentId) ||
      !Number.isFinite(game.cooldowns[studentId]) ||
      game.cooldowns[studentId] < 0
    )
      throw new Error("층 대기 시간 형식 오류");
  }
  return game;
}

function floorBoardKey(buildingId, floor) {
  return buildingId + "/" + floor.id;
}

function validFloorPixel(grid, pixel) {
  return (
    pixel &&
    isFloorCell(grid, pixel.x, pixel.y) &&
    typeof pixel.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(pixel.color) &&
    !!getDepartmentById(pixel.departmentId)
  );
}

function getSavedFloorPixels(game, buildingId, floor) {
  var key = floorBoardKey(buildingId, floor);
  if (!Object.hasOwn(game.boards, key)) return [];
  var board = game.boards[key];
  var grid = getFloorGrid(floor);
  if (
    !board ||
    board.layoutVersion !== floor.layout.version ||
    board.columns !== grid.columns ||
    board.rows !== grid.rows ||
    !Array.isArray(board.pixels) ||
    board.pixels.length > grid.capacity
  )
    throw new Error("층 좌표 버전 또는 격자 오류");
  var locations = new Set();
  for (var pixel of board.pixels) {
    if (!validFloorPixel(grid, pixel)) throw new Error("층 픽셀 자료 오류");
    var index = pixel.y * grid.columns + pixel.x;
    if (locations.has(index)) throw new Error("중복된 층 픽셀");
    locations.add(index);
  }
  return board.pixels;
}

function loadFloorPaint(buildingId, floor, studentId) {
  try {
    var game = readFloorGame();
    return {
      pixels: getSavedFloorPixels(game, buildingId, floor),
      deadline: game.cooldowns[studentId] || 0,
      unreadable: false,
    };
  } catch (error) {
    return { pixels: [], deadline: 0, unreadable: true };
  }
}

function paintFloorPixel(buildingId, floor, x, y, color) {
  var user = getLoginUser();
  if (!user) return "로그인 후 색칠할 수 있어요.";
  var grid = getFloorGrid(floor);
  var pixel = { x: x, y: y, color: color, departmentId: user.departmentId };
  if (!validFloorPixel(grid, pixel)) return "도면의 실내 칸을 선택해 주세요.";
  try {
    var game = readFloorGame();
    var now = Date.now();
    if ((game.cooldowns[user.studentId] || 0) > now)
      return "대기 시간이 끝나면 다시 색칠할 수 있어요.";
    var pixels = getSavedFloorPixels(game, buildingId, floor);
    var index = pixels.findIndex(function (item) {
      return item.x === x && item.y === y;
    });
    if (index === -1) pixels.push(pixel);
    else pixels[index] = pixel;
    game.boards[floorBoardKey(buildingId, floor)] = {
      layoutVersion: floor.layout.version,
      columns: grid.columns,
      rows: grid.rows,
      pixels: pixels,
    };
    for (var studentId in game.cooldowns) {
      if (game.cooldowns[studentId] <= now) delete game.cooldowns[studentId];
    }
    game.cooldowns[user.studentId] = now + SPLACE_FLOOR_COOLDOWN;
    // 픽셀과 대기 시간을 같이 저장합니다. 실패하면 화면에 그리지 않습니다.
    localStorage.setItem(SPLACE_FLOOR_KEY, JSON.stringify(game));
    return "";
  } catch (error) {
    return "층 저장 자료를 읽거나 저장하지 못했어요.";
  }
}

function getFloorPixelStats(capacity, pixels) {
  var stats = createRoomStats();
  stats.capacity = capacity;
  stats.claimed = pixels.length;
  pixels.forEach(function (pixel) {
    stats.pixels[pixel.departmentId]++;
  });
  var total = createRoomStats();
  addRoomStats(total, stats);
  return total;
}

function getFloorRoomStats(floor, pixels) {
  var grid = getFloorGrid(floor);
  var rooms = getFloorRoomIndex(floor);
  var groups = floor.rooms.map(function () {
    return [];
  });
  pixels.forEach(function (pixel) {
    var index = rooms.byCell[pixel.y * grid.columns + pixel.x];
    if (index) groups[index - 1].push(pixel);
  });
  var result = Object.create(null);
  floor.rooms.forEach(function (room, index) {
    result[room.id] = getFloorPixelStats(
      rooms.capacities[index],
      groups[index],
    );
  });
  return result;
}

function getRemoteFloorPixels(floor, records) {
  var grid = getFloorGrid(floor);
  return records
    .filter(function (pixel) {
      return (
        pixel.version === floor.layout.version && validFloorPixel(grid, pixel)
      );
    })
    .map(function (pixel) {
      return {
        x: pixel.x,
        y: pixel.y,
        color: pixel.color,
        departmentId: pixel.departmentId,
      };
    });
}

function getFloorGameSummary(buildingId, remoteRecords) {
  var result = {
    stats: createRoomStats(),
    floorCount: 0,
    groups: [],
    unreadable: false,
  };
  var game;
  var recordsByFloor;
  if (Array.isArray(remoteRecords)) {
    recordsByFloor = Object.create(null);
    remoteRecords.forEach(function (record) {
      var key = record.buildingId + "/" + record.floorId;
      if (!recordsByFloor[key]) recordsByFloor[key] = [];
      recordsByFloor[key].push(record);
    });
  } else {
    try {
      game = readFloorGame();
    } catch (error) {
      result.unreadable = true;
    }
  }
  SPLACE_SPACES.buildings.forEach(function (building) {
    if (buildingId && building.id !== buildingId) return;
    var buildingStats = createRoomStats();
    var floorCount = 0;
    building.floors.forEach(function (floor) {
      if (!floor.layout) return;
      var pixels = [];
      try {
        if (recordsByFloor) {
          var records = recordsByFloor[floorBoardKey(building.id, floor)] || [];
          pixels = getRemoteFloorPixels(floor, records);
        } else if (game) pixels = getSavedFloorPixels(game, building.id, floor);
      } catch (error) {
        result.unreadable = true;
      }
      var stats = getFloorPixelStats(getFloorGrid(floor).capacity, pixels);
      addRoomStats(buildingStats, stats);
      result.floorCount++;
      floorCount++;
      if (buildingId)
        result.groups.push({
          name: floor.name,
          href: makeFloorUrl(building.id, floor.id),
          stats: stats,
        });
    });
    addRoomStats(result.stats, buildingStats);
    if (!buildingId && floorCount)
      result.groups.push({
        name: building.name,
        href: makePlaceUrl("building.html", building.id),
        stats: buildingStats,
      });
  });
  return result;
}
