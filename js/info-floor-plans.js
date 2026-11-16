// 안내판을 보고 옮긴 약도입니다. 2~6층 좌표는 사진 방향에서 작성한 뒤 한 번만 회전합니다.
(function () {
  function rectangle(x, y, width, height) {
    return { x: x, y: y, width: width, height: height };
  }

  function plan(id, width, height, rotate) {
    var floor = getSpaceFloor("info", id);
    var prefix = "info-" + id + "-";
    floor.status = "draft";
    floor.rooms = [];
    floor.facilities = [];
    floor.unconfirmedRooms = [];
    floor.layout = {
      version: prefix + "layout-v1",
      width: width,
      height: height,
      orientation: "info-1-aligned",
      sourceRotation: rotate ? 180 : 0,
      outline: [],
      doors: [],
      exits: [],
      labels: [],
      walkways: [],
    };
    floor.notes = [
      rotate
        ? "승강기와 계단을 기준으로 사진을 180도 돌려 1층과 같은 방향으로 표시합니다."
        : "승강기와 아래쪽 계단을 기준으로 원본 사진 방향을 유지했습니다.",
      "출구 표식과 문 위치는 촬영한 안내판을 참고한 약도입니다. 실제 방위·치수나 공식 피난 경로를 뜻하지 않습니다.",
    ];

    function point(x, y) {
      return rotate ? [width - x, height - y] : [x, y];
    }
    function box(x, y, w, h) {
      var corner = point(rotate ? x + w : x, rotate ? y + h : y);
      return rectangle(corner[0], corner[1], w, h);
    }
    function points(items) {
      return items.map(function (p) {
        return point(p[0], p[1]);
      });
    }
    function door(x, y, angle, size) {
      var p = point(x, y);
      floor.layout.doors.push(
        createSpaceDoor(
          p[0],
          p[1],
          (angle + (rotate ? 180 : 0)) % 360,
          size || 19,
        ),
      );
    }
    function room(number, x, y, w, h, openings) {
      floor.rooms.push(
        createSpaceRoom(prefix + number, number, box(x, y, w, h)),
      );
      (openings || []).forEach(function (opening) {
        var side = opening[0];
        var offset = opening[1];
        if (side === "top" || side === "bottom")
          door(x + offset, side === "top" ? y : y + h, 0);
        else door(side === "left" ? x : x + w, y + offset, 90);
      });
    }
    function polygonRoom(number, corners, label) {
      var bounds = getSpaceBounds(corners);
      var anchor = point(label[0], label[1]);
      var item = createSpaceRoom(
        prefix + number,
        number,
        box(bounds.x, bounds.y, bounds.width, bounds.height),
        { x: anchor[0], y: anchor[1] },
      );
      item.points = points(corners);
      floor.rooms.push(item);
    }
    function facility(id, type, name, x, y, w, h, number) {
      var item = createSpaceFacility(prefix + id, type, name, box(x, y, w, h));
      item.number = number;
      floor.facilities.push(item);
    }
    function exit(x, y, direction) {
      var p = point(x, y);
      var opposite = { up: "down", down: "up", left: "right", right: "left" };
      floor.layout.exits.push({
        x: p[0],
        y: p[1],
        direction: rotate ? opposite[direction] : direction,
      });
    }
    function label(name, x, y) {
      var p = point(x, y);
      floor.layout.labels.push({ name: name, x: p[0], y: p[1] });
    }
    return {
      floor: floor,
      room: room,
      polygonRoom: polygonRoom,
      door: door,
      facility: facility,
      exit: exit,
      label: label,
      outline: function (corners) {
        floor.layout.outline = points(corners);
      },
    };
  }

  // 2~6층은 공통 코어를 사용하지만 방 구획과 계단에 연결되는 끝 공간은 층별로 다릅니다.
  var upper = [
    {
      id: "2",
      west: [
        [204, 184, 375, [14, 163]],
        [203, 375, 575, [15, 171]],
        [202, 575, 790, [16, 186]],
      ],
      wing: [625, 710, 793, 900, 963, 1047, 1148],
      wingDoors: ["top", "end", "start", "end", "end", "start", "end"],
      service: [211, 212, 210, 209, 208],
      connector: 213,
    },
    {
      id: "3",
      west: [
        [304, 184, 380, [14, 170]],
        [303, 380, 584, [14, 176]],
        [302, 584, 790, [15, 175]],
      ],
      wing: [622, 704, 791, 893, 995, 1084, 1152, 1204],
      wingDoors: ["top", "end", "start", "end", "start", "end", "start", "end"],
      service: [311, 312, 310, 309, 308],
      connector: 313,
    },
    {
      id: "4",
      west: [
        [406, 184, 318, [15]],
        [405, 318, 385, [40]],
        [404, 385, 450, [14]],
        [403, 450, 580, [101]],
        [402, 580, 790, [16, 180]],
      ],
      wing: [622, 707, 790, 895, 997, 1083, 1145, 1204],
      wingDoors: ["top", "end", "start", "end", "start", "end", "start", "end"],
      service: [414, 415, 413, 412, 411],
      connector: 416,
    },
    {
      id: "5",
      west: [
        [506, 184, 248, [13]],
        [505, 248, 312, [39]],
        [504, 312, 375, [38]],
        [503, 375, 570, [14, 107, 167]],
        [502, 570, 790, [14, 101, 190]],
      ],
      wing: [583, 644, 705, 787, 871, 955, 1037, 1118, 1204],
      wingDoors: [
        "end",
        "end",
        "end",
        "end",
        "end",
        "end",
        "end",
        "end",
        "end",
      ],
      service: [514, 515, 513, 512, 511],
      connector: 516,
    },
    {
      id: "6",
      west: [
        [604, 184, 320, [14, 109]],
        [603, 320, 456, [13, 110]],
        [602, 456, 590, [12, 105]],
        [601, 590, 790, [15, 174]],
      ],
      wing: [628, 708, 770, 833, 896, 960, 1022, 1085, 1145, 1204],
      wingDoors: [
        "top",
        "end",
        "start",
        "start",
        "start",
        "start",
        "start",
        "start",
        "start",
        "start",
      ],
      service: [612, 613, 611, 610, 609],
      connector: 614,
    },
  ];

  upper.forEach(function (data) {
    var p = plan(data.id, 1000, 1300, true);
    var n = Number(data.id) * 100;
    var lowerEdge =
      data.id === "2"
        ? [
            [800, 596],
            [733, 596],
            [733, 652],
            [483, 652],
            [483, 596],
            [418, 596],
          ]
        : [
            [800, 590],
            [418, 590],
          ];
    p.outline(
      [
        [40, 40],
        [235, 40],
        [235, 112],
        [285, 112],
        [285, 184],
        [800, 184],
        [800, 125],
        [960, 125],
        [960, 1260],
        [800, 1260],
      ].concat(lowerEdge, [
        [418, 640],
        [285, 640],
        [285, 965],
        [92, 965],
        [92, 790],
        [40, 790],
      ]),
    );
    data.west.forEach(function (item) {
      p.room(
        item[0],
        40,
        item[1],
        195,
        item[2] - item[1],
        item[3].map(function (offset) {
          return ["right", offset];
        }),
      );
    });
    if (data.id === "6") {
      p.facility("terrace", "outdoor", "옥외 탈출 공간", 92, 790, 193, 175);
      p.exit(258, 810, "down");
    } else {
      p.room(n + 1, 92, 790, 193, 175, [
        ["top", 150],
        ["top", 170],
      ]);
    }
    if (data.id === "2" || data.id === "3") {
      p.room(n + 5, 285, 184, 259, 270, [
        ["bottom", 17],
        ["bottom", 225],
      ]);
      p.room(n + 6, 544, 184, 131, 270, [["bottom", 12]]);
      p.room(n + 7, 675, 184, 125, 270, [["bottom", 97]]);
    } else if (data.id === "4") {
      p.room(407, 285, 184, 129, 270, [["bottom", 15]]);
      p.room(408, 414, 184, 130, 270, [["bottom", 101]]);
      p.room(409, 544, 184, 130, 270, [["bottom", 12]]);
      p.room(410, 674, 184, 126, 270, [["bottom", 98]]);
    } else if (data.id === "5") {
      p.room(507, 285, 184, 166, 270, [
        ["bottom", 16],
        ["bottom", 139],
      ]);
      p.room(508, 451, 184, 199, 270, [
        ["bottom", 43],
        ["bottom", 168],
      ]);
      p.room(509, 650, 319, 150, 135, [["bottom", 117]]);
      p.room(510, 650, 184, 150, 135);
      p.floor.notes.push(
        "510호 출입문 위치는 사진에서 확인되지 않아 표시하지 않았습니다.",
      );
    } else {
      p.polygonRoom(
        615,
        [
          [285, 184],
          [800, 184],
          [800, 317],
          [674, 317],
          [674, 250],
          [414, 250],
          [414, 317],
          [285, 317],
        ],
        [542, 217],
      );
      p.room(605, 285, 317, 129, 137, [["bottom", 10]]);
      p.room(606, 414, 250, 130, 204, [
        ["bottom", 8],
        ["bottom", 100],
        ["left", 41],
      ]);
      p.room(607, 544, 250, 130, 204, [
        ["bottom", 9],
        ["bottom", 100],
        ["right", 41],
      ]);
      p.room(608, 674, 317, 126, 137, [["bottom", 91]]);
    }
    if (data.id === "2") {
      p.polygonRoom(
        213,
        [
          [418, 516],
          [800, 516],
          [800, 596],
          [733, 596],
          [733, 652],
          [483, 652],
          [483, 596],
          [418, 596],
        ],
        [607, 590],
      );
      [12, 99, 145, 223, 263, 353].forEach(function (offset) {
        p.door(418 + offset, 516, 0);
      });
    } else {
      p.room(
        data.connector,
        418,
        516,
        382,
        74,
        [12, 99, 143, 222, 263, 353].map(function (offset) {
          return ["top", offset];
        }),
      );
    }
    var y = 516;
    data.wing.forEach(function (end, i) {
      var where = data.wingDoors[i];
      var opening =
        where === "top"
          ? ["top", 85]
          : ["right", where === "end" ? end - y - 23 : 7];
      p.room(n + 21 + i, 800, y, 111, end - y, [opening]);
      y = end;
    });
    p.facility(
      "wc-west-a",
      "restroom",
      "여자 화장실",
      40,
      40,
      195,
      72,
      data.service[0],
    );
    p.facility(
      "wc-west-b",
      "restroom",
      "남자 화장실",
      40,
      112,
      195,
      72,
      data.service[1],
    );
    p.facility("eps", "utility", "EPS", 800, 184, 111, 43, data.service[2]);
    if (n >= 400) p.facility("ps", "utility", "PS", 800, 227, 111, 36);
    p.facility(
      "wc-east-a",
      "restroom",
      "남자 화장실",
      800,
      263,
      111,
      59,
      data.service[3],
    );
    p.facility(
      "wc-east-b",
      "restroom",
      "여자 화장실",
      800,
      322,
      111,
      50,
      data.service[4],
    );
    p.facility("lift-a", "elevator", "승강기", 800, 372, 55, 54);
    p.facility("lift-b", "elevator", "승강기", 855, 372, 56, 54);
    p.facility("stairs-core", "stairs", "중앙 계단", 285, 542, 133, 98);
    p.facility("stairs-a", "stairs", "승강기 옆 계단", 800, 125, 160, 59);
    p.facility("stairs-b", "stairs", "복도 끝 계단", 800, 1204, 160, 56);
    if (data.id === "2") {
      p.facility("end-hall", "landing", "계단 앞 공간", 800, 1148, 111, 56);
      p.door(911, 1160, 90);
    }
    p.exit(395, 552, "down");
    p.exit(937, 153, "up");
    p.exit(937, 1207, "down");
    p.label("복도", 600, 485);
    p.floor.rooms.sort(function (a, b) {
      return Number(a.number) - Number(b.number);
    });
  });

  var b = plan("B1", 600, 1300, false);
  b.outline([
    [95, 55],
    [162, 55],
    [486, 180],
    [486, 409],
    [355, 409],
    [355, 465],
    [378, 465],
    [378, 1210],
    [230, 1210],
    [230, 1252],
    [95, 1252],
  ]);
  b.polygonRoom(
    "B101",
    [
      [230, 164],
      [420, 164],
      [486, 180],
      [486, 407],
      [355, 407],
      [355, 416],
      [230, 416],
    ],
    [347, 278],
  );
  b.door(325, 416, 0);
  b.room("B102", 95, 480, 135, 246, [
    ["right", 82],
    ["right", 103],
  ]);
  b.room("B103", 95, 726, 135, 184, [
    ["right", 79],
    ["right", 100],
  ]);
  b.room("B104", 289, 468, 89, 234, [["left", 28]]);
  b.room("B105", 289, 702, 89, 78, [["left", 7]]);
  b.room("B106", 289, 780, 89, 78, [["left", 7]]);
  b.room("B107", 289, 858, 89, 67, [["left", 7]]);
  b.room("B108", 303, 973, 75, 107, [["left", 8]]);
  b.room("B109", 303, 1080, 75, 130, [["left", 8]]);
  b.facility("stairs-head", "stairs", "위쪽 계단", 160, 88, 70, 141);
  b.facility("stairs-wall", "stairs", "벽면 계단", 95, 270, 44, 112);
  b.facility("stairs-tail", "stairs", "아래쪽 계단", 95, 1210, 135, 42);
  b.facility("lift-a", "elevator", "승강기", 135, 985, 47, 52);
  b.facility("lift-b", "elevator", "승강기", 182, 985, 48, 52);
  b.facility("wc-a", "restroom", "남자 화장실", 135, 1037, 95, 47, "B110");
  b.facility("wc-b", "restroom", "여자 화장실", 135, 1084, 95, 48, "B111");
  b.facility("ps", "utility", "PS", 135, 1132, 95, 35);
  b.facility("eps", "utility", "EPS", 135, 1167, 95, 43, "B112");
  b.exit(204, 447, "left");
  b.exit(352, 446, "right");
  b.exit(363, 950, "right");
  b.exit(265, 1176, "down");
  b.label("복도", 259, 739);
})();
