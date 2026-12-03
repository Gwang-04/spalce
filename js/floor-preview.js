// 정보과학관 1층에 표시하는 시연용 그림입니다.
// 사용자가 찍은 픽셀을 이 그림 위에 그리며, 집계는 저장한 픽셀만 사용합니다.
function getFloorExamplePixels(floor) {
  if (floor.layout.version !== "info-1-layout-v2") return [];

  var grid = getFloorGrid(floor);
  var roomByCell = getFloorRoomIndex(floor).byCell;
  var pixels = [];

  function addPattern(roomId, left, top, pattern, colors, scale) {
    var roomIndex =
      floor.rooms.findIndex(function (room) {
        return room.id === roomId;
      }) + 1;
    if (!roomIndex) return;

    for (var row = 0; row < pattern.length; row++) {
      for (var column = 0; column < pattern[row].length; column++) {
        var color = colors[pattern[row][column]];
        if (!color) continue;
        for (var dy = 0; dy < scale; dy++) {
          for (var dx = 0; dx < scale; dx++) {
            var x = left + column * scale + dx;
            var y = top + row * scale + dy;
            if (roomByCell[y * grid.columns + x] !== roomIndex) continue;
            pixels.push({ x: x, y: y, color: color });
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
    1,
  );
  return pixels;
}
