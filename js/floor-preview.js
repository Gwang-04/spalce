// 읽기 전용 시연 자료입니다. 실제 입력, 저장, 쿨다운, 서버 통신은 포함하지 않습니다.
function createFloorPreview(floor) {
  var cellSize = 5;
  var columns = floor.layout.width / cellSize;
  var rows = floor.layout.height / cellSize;
  var context = document.createElement("canvas").getContext("2d");
  var roomByCell = [];
  var paths = {};
  var stats = {};
  var pixels = [];
  function emptyStats() {
    var result = {
      capacity: 0,
      claimed: 0,
      unclaimed: 0,
      pixels: {},
      occupancy: {},
    };
    for (var i = 0; i < SPLACE_DATA.departments.length; i++)
      result.pixels[SPLACE_DATA.departments[i].id] = 0;
    return result;
  }
  function finishStats(result) {
    result.unclaimed = result.capacity - result.claimed;
    for (var id in result.pixels)
      result.occupancy[id] = result.capacity
        ? (result.pixels[id] / result.capacity) * 100
        : 0;
    return result;
  }
  // 칸 중심의 소속 판정과 도면 표시가 같은 다각형을 사용합니다.
  for (var i = 0; i < floor.rooms.length; i++) {
    var room = floor.rooms[i];
    var path = createSpacePath(room);
    paths[room.id] = path;
    stats[room.id] = emptyStats();
    var box = room.bounds;
    for (
      var y = Math.floor(box.y / cellSize);
      y < Math.ceil((box.y + box.height) / cellSize);
      y++
    ) {
      for (
        var x = Math.floor(box.x / cellSize);
        x < Math.ceil((box.x + box.width) / cellSize);
        x++
      ) {
        if (
          !context.isPointInPath(
            path,
            (x + 0.5) * cellSize,
            (y + 0.5) * cellSize,
          )
        )
          continue;
        var index = y * columns + x;
        if (roomByCell[index]) throw new Error("호실 경계가 겹칩니다.");
        roomByCell[index] = room.id;
        stats[room.id].capacity++;
      }
    }
  }
  function addPattern(roomId, x, y, pattern, colors, departmentId, scale) {
    for (var row = 0; row < pattern.length; row++) {
      for (var col = 0; col < pattern[row].length; col++) {
        var color = colors[pattern[row][col]];
        if (!color) continue;
        for (var dy = 0; dy < scale; dy++) {
          for (var dx = 0; dx < scale; dx++) {
            var px = x + col * scale + dx;
            var py = y + row * scale + dy;
            if (roomByCell[py * columns + px] !== roomId) continue;
            pixels.push({
              x: px,
              y: py,
              color: color,
              departmentId: departmentId,
              roomId: roomId,
            });
            stats[roomId].pixels[departmentId]++;
            stats[roomId].claimed++;
          }
        }
      }
    }
  }
  addPattern(
    "info-1-101",
    147,
    42,
    [
      "SSSSS.SSSSS.U...U",
      "S.....S.....U...U",
      "S.....S.....U...U",
      "SSSSS.SSSSS.U...U",
      "....S.....S.U...U",
      "....S.....S.U...U",
      "SSSSS.SSSSS..UUU.",
    ],
    { S: "#2563eb", U: "#16856b" },
    "ai",
    2,
  );
  addPattern(
    "info-1-102",
    155,
    121,
    [
      ".RRR...RRR.",
      "RRYYR.RYYRR",
      "RYYYYRYYYYR",
      "RYYYYYYYYYR",
      ".RYYYYYYYR.",
      "..RYYYYYR..",
      "...RYYYR...",
      "....RYR....",
      ".....R.....",
    ],
    { R: "#dc5a68", Y: "#f1c75b" },
    "media",
    2,
  );
  addPattern(
    "info-1-104",
    44,
    101,
    [
      "...PPPPPP...",
      "..PWWWWWWP..",
      ".PWWWPPWWWP.",
      "PWWWPPPPWWWP",
      "PWWPPPPPPWWP",
      "PWWWPPPPWWWP",
      ".PWWWPPWWWP.",
      "..PWWWWWWP..",
      "...PPPPPP...",
    ],
    { P: "#9866b8", W: "#ffffff" },
    "industrial",
    1,
  );
  addPattern(
    "info-1-105",
    45,
    124,
    [
      ".AAA..IIIII",
      "A...A...I..",
      "A...A...I..",
      "AAAAA...I..",
      "A...A...I..",
      "A...A...I..",
      "A...A.IIIII",
    ],
    { A: "#16856b", I: "#29323d" },
    "computer",
    1,
  );
  var total = emptyStats();
  for (var id in stats) {
    finishStats(stats[id]);
    total.capacity += stats[id].capacity;
    total.claimed += stats[id].claimed;
    for (var departmentId in stats[id].pixels)
      total.pixels[departmentId] += stats[id].pixels[departmentId];
  }
  finishStats(total);
  function draw(canvas, mode) {
    canvas.width = floor.layout.width;
    canvas.height = floor.layout.height;
    var paint = canvas.getContext("2d");
    paint.clearRect(0, 0, canvas.width, canvas.height);
    if (mode === "plan") return;
    for (var roomId in paths) {
      paint.save();
      paint.clip(paths[roomId]);
      for (var p = 0; p < pixels.length; p++) {
        var pixel = pixels[p];
        if (pixel.roomId !== roomId) continue;
        paint.fillStyle =
          mode === "ownership"
            ? getDepartmentById(pixel.departmentId).color
            : pixel.color;
        paint.fillRect(
          pixel.x * cellSize,
          pixel.y * cellSize,
          cellSize,
          cellSize,
        );
      }
      paint.restore();
    }
  }
  return {
    columns: columns,
    rows: rows,
    cellSize: cellSize,
    pixels: pixels,
    stats: stats,
    total: total,
    roomByCell: roomByCell,
    draw: draw,
  };
}
