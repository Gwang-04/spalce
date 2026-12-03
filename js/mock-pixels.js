// 캠퍼스 첫 실행의 예시 작품입니다. 이후 편집/저장은 campus-state.js가 맡습니다.
(function () {
  var pixels = [];
  function addPattern(x, y, pattern, colors, departmentId, scale) {
    for (var row = 0; row < pattern.length; row++) {
      for (var column = 0; column < pattern[row].length; column++) {
        var color = colors[pattern[row][column]];
        if (!color) continue;
        for (var dy = 0; dy < scale; dy++) {
          for (var dx = 0; dx < scale; dx++) {
            pixels.push({
              x: x + column * scale + dx,
              y: y + row * scale + dy,
              color: color,
              departmentId: departmentId,
            });
          }
        }
      }
    }
  }
  addPattern(
    238,
    173,
    [
      ".AAA..IIIII",
      "A...A...I..",
      "A...A...I..",
      "AAAAA...I..",
      "A...A...I..",
      "A...A...I..",
      "A...A.IIIII",
    ],
    { A: "#17a6a0", I: "#252b32" },
    "ai",
    2,
  );
  addPattern(
    124,
    62,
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
    { R: "#dc5a68", Y: "#f4c85c" },
    "media",
    2,
  );
  addPattern(
    103,
    116,
    [
      "...BBBBBB...",
      "..BWWWWWWB..",
      ".BWWWBBWWWB.",
      "BWWWBBBBWWWB",
      "BWWBBBBBBWWB",
      "BWWWBBBBWWWB",
      ".BWWWBBWWWB.",
      "..BWWWWWWB..",
      "...BBBBBB...",
    ],
    { B: "#9866b8", W: "#ffffff" },
    "industrial",
    2,
  );
  addPattern(
    148,
    87,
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
    "computer",
    2,
  );
  // 같은 색상을 다른 학과가 소유하는 사례도 포함합니다.
  addPattern(
    242,
    169,
    ["CCCCCC", "C....C", "CCCCCC"],
    { C: "#17a6a0" },
    "computer",
    1,
  );
  addPattern(
    111,
    111,
    ["AAAAAA", "A....A", "AAAAAA"],
    { A: "#9866b8" },
    "ai",
    1,
  );
  if (!validatePixelSnapshot(pixels, SPLACE_CAMPUS_V2))
    throw new Error("모의 픽셀 데이터가 올바르지 않습니다.");
  SPLACE_PIXELS = expandCampusPixels(pixels);
})();
