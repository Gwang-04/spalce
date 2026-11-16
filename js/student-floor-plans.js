// 학생회관 피난대피안내도 사진에서 옮긴 약도입니다.
(function () {
  var floorId, originX, originY, rooms, facilities, doors;

  function startFloor(id, x, y) {
    floorId = id;
    originX = x;
    originY = y;
    rooms = [];
    facilities = [];
    doors = [];
  }

  // 안내 문구의 여백을 제외합니다. 좌표는 실측 치수가 아닙니다.
  function point(x, y) {
    return [x - originX, y - originY];
  }

  function planPoints(corners) {
    return corners.map(function (corner) {
      return point(corner[0], corner[1]);
    });
  }

  var rect = createSpaceRectanglePoints;

  function room(number, corners, label) {
    var item = createSpaceRoom(
      "student-" + floorId + "-" + number,
      number,
      planPoints(corners),
    );
    if (label) {
      var anchor = point(label[0], label[1]);
      item.label = { x: anchor[0], y: anchor[1] };
    }
    rooms.push(item);
  }

  function facility(id, type, name, corners) {
    var item = createSpaceFacility(
      "student-" + floorId + "-" + id,
      type,
      name,
      planPoints(corners),
    );
    facilities.push(item);
    if (type === "stairs") {
      // 폭이 좁은 방향으로 계단선을 그려 사선 벽 안에 맞춥니다.
      var p = item.points;
      var vertical = item.bounds.height >= item.bounds.width;
      item.treads = [];
      for (var step = 1; step < 8; step++) {
        var t = step / 8;
        item.treads.push(
          vertical
            ? [between(p[0], p[3], t), between(p[1], p[2], t)]
            : [between(p[0], p[1], t), between(p[3], p[2], t)],
        );
      }
    }
  }

  function between(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  function opening(x, y, angle, width) {
    var p = point(x, y);
    doors.push(createSpaceDoor(p[0], p[1], angle, width));
  }

  function registerFloor(layout, notes) {
    rooms.sort(function (a, b) {
      return a.number.localeCompare(b.number, "ko", { numeric: true });
    });
    layout.version = "student-" + floorId + "-layout-v1";
    layout.orientation = "upright-photo";
    layout.sourceRotation = 0;
    layout.outline = planPoints(layout.outline);
    if (layout.voids) layout.voids = layout.voids.map(planPoints);
    layout.doors = doors;
    layout.walkways = [];
    getSpaceBuildingById("student").floors.push({
      id: floorId,
      name: floorId + "층",
      status: "draft",
      source: { image: "assets/floors/student-" + floorId + "-reference.jpg" },
      layout: layout,
      rooms: rooms,
      facilities: facilities,
      unconfirmedRooms: [],
      notes: notes,
    });
  }

  function roomRow(numbers, edges, top, bottom, doorXs, doorsAtTop) {
    numbers.forEach(function (number, index) {
      room(number, rect(edges[index], top, edges[index + 1], bottom));
      opening(doorXs[index], doorsAtTop ? top : bottom, 0, 10);
    });
  }

  function wallX(wall, y) {
    var top = wall[0];
    var bottom = wall[1];
    return (
      top[0] + ((bottom[0] - top[0]) * (y - top[1])) / (bottom[1] - top[1])
    );
  }

  function alongWall(wall, leftTop, leftBottom, rightTop, rightBottom) {
    return [
      leftTop,
      [wallX(wall, rightTop), rightTop],
      [wallX(wall, rightBottom), rightBottom],
      leftBottom,
    ];
  }

  startFloor("1", 0, 410);
  // 오른쪽 외벽과 가로동 하단의 경계를 호실과 공유합니다.
  var eastWall = [
    [1188, 590],
    [1278, 1228],
  ];
  var southWall = [
    [12, 1371],
    [515, 1386],
    [847, 1370],
  ];
  function eastX(y) {
    return wallX(eastWall, y);
  }
  function southY(x) {
    var left = x < southWall[1][0] ? southWall[0] : southWall[1];
    var right = x < southWall[1][0] ? southWall[1] : southWall[2];
    return (
      left[1] + ((right[1] - left[1]) * (x - left[0])) / (right[0] - left[0])
    );
  }

  var outline = [
    [950, 437],
    [1118, 440],
    [1168, 500],
    [1180, 584],
    eastWall[0],
    eastWall[1],
    [1266, 1232],
    [1284, 1362],
    [1281, 1394],
    [985, 1394],
    [984, 1464],
    [847, 1464],
    southWall[2],
    southWall[1],
    southWall[0],
    [12, 1252],
    [928, 1252],
    [931, 1011],
    [1131, 1011],
    [1116, 914],
    [938, 914],
  ];

  // 세로동 위쪽의 꺾인 방, 가운데 홀, 양쪽 계단을 옮깁니다.
  room(110, [
    [1014, 444],
    [1095, 444],
    [1095, 511],
    [1111, 511],
    [1111, 585],
    [1090, 585],
    [1090, 590],
    [1014, 590],
  ]);
  opening(1014, 489, 90, 12);
  opening(1014, 540, 90, 12);
  facility("north-west-upper", "support", "", rect(953, 446, 1013, 485));
  facility("north-west-middle", "support", "", rect(953, 503, 1013, 555));
  facility("north-west-lower", "support", "", rect(953, 558, 1013, 584));
  facility("north-tip", "support", "", [
    [1099, 444],
    [1116, 444],
    [1163, 501],
    [1163, 504],
    [1099, 504],
  ]);
  facility("north-east", "support", "", [
    [1116, 513],
    [1166, 513],
    [1177, 585],
    [1116, 585],
  ]);
  facility("upper-hall", "support", "상부 홀", rect(952, 593, 1091, 667));
  facility("upper-stair", "stairs", "상부 계단", rect(1095, 593, 1108, 668));
  room(112, [
    [950, 676],
    [1087, 676],
    [1087, 723],
    [1065, 723],
    [1065, 794],
    [967, 794],
    [967, 723],
    [950, 723],
  ]);
  room("112-1", rect(989, 804, 1037, 833));
  opening(1022, 833, 0, 11);
  facility("hall-stair-west", "stairs", "서쪽 계단", rect(951, 725, 965, 803));
  facility(
    "hall-stair-east",
    "stairs",
    "동쪽 계단",
    rect(1068, 725, 1085, 805),
  );

  room(
    "109-1",
    eastArea(
      [
        [1113, 594],
        [1113, 631],
      ],
      594,
      617,
    ),
  );
  room(109, [
    [1113, 631],
    [eastX(617), 617],
    [eastX(699), 699],
    [1121, 713],
    [1113, 675],
  ]);
  opening(1115, 631, -11, 11);
  opening(1116, 686, 78, 13);
  facility(
    "east-wc-north",
    "restroom",
    "화장실",
    eastArea(
      [
        [1122, 714],
        [1128, 743],
      ],
      700,
      729,
    ),
  );
  facility(
    "east-core-upper",
    "support",
    "",
    eastArea(
      [
        [1159, 742],
        [1167, 800],
      ],
      730,
      790,
    ),
  );
  facility(
    "east-stair",
    "stairs",
    "동쪽 계단",
    eastArea(
      [
        [1170, 801],
        [1176, 856],
      ],
      793,
      847,
    ),
  );
  facility(
    "east-wc-south",
    "restroom",
    "화장실",
    eastArea(
      [
        [1146, 864],
        [1151, 896],
      ],
      848,
      882,
    ),
  );
  [
    [108, 1151, 897, 1156, 939, 883, 924],
    [107, 1156, 939, 1162, 969, 924, 954],
    [106, 1162, 969, 1172, 1043, 954, 1027],
    [105, 1172, 1043, 1178, 1085, 1027, 1071],
    [104, 1207, 1108, 1218, 1164, 1099, 1152],
    [103, 1218, 1164, 1229, 1212, 1152, 1201],
  ].forEach(function (entry) {
    room(
      entry[0],
      eastArea(
        [
          [entry[1], entry[2]],
          [entry[3], entry[4]],
        ],
        entry[5],
        entry[6],
      ),
    );
    opening(entry[1] + 1.5, entry[2] + 7, 80, 12);
  });
  room(102, [
    [1221, 1213],
    [eastX(1201), 1201],
    eastWall[1],
    [1266, 1232],
    [1268.5, 1252],
    [1224, 1252],
  ]);
  opening(1222, 1218, 85, 12);
  facility("east-stair-south", "stairs", "남동쪽 계단", [
    [1151, 1123],
    [1201, 1113],
    [1208, 1156],
    [1158, 1166],
  ]);
  facility("east-lift-south", "elevator", "승강기", [
    [1158, 1183],
    [1213, 1172],
    [1220, 1199],
    [1164, 1209],
  ]);

  // ㄴ자로 연결되는 중앙 코어와 하단의 101번대 방입니다.
  room(113, rect(1023, 1033, 1080, 1095));
  room(
    114,
    [
      [1082, 1033],
      [1096, 1033],
      [1096, 1058],
      [1132, 1058],
      [1132, 1095],
      [1082, 1095],
    ],
    [1107, 1077],
  );
  facility("central-north", "support", "", rect(1024, 1017, 1131, 1032));
  facility("central-upper-right", "support", "", rect(1096, 1033, 1132, 1058));
  opening(1023, 1081, 90, 11);
  opening(1088, 1095, 0, 11);
  room(122, rect(938, 1018, 997, 1076));
  room(123, rect(937, 1134, 997, 1174));
  room(124, rect(936, 1174, 994, 1211));
  room(125, [
    [934, 1230],
    [992, 1230],
    [992, 1297],
    [934, 1297],
  ]);
  facility("west-stair", "stairs", "계단", rect(938, 1079, 997, 1117));
  facility("west-landing", "support", "", rect(938, 1118, 997, 1134));
  opening(954, 1076, 0, 12);
  opening(997, 1145, 90, 14);
  opening(994, 1179, 90, 14);
  opening(950, 1230, 0, 15);

  facility(
    "central-wc-north",
    "restroom",
    "화장실",
    rect(1021, 1134, 1084, 1171),
  );
  facility(
    "central-wc-south",
    "restroom",
    "화장실",
    rect(1021, 1174, 1084, 1217),
  );
  room(116, rect(1087, 1134, 1113, 1172));
  room(117, rect(1085, 1175, 1111, 1217));
  room(
    118,
    [
      [1046, 1232],
      [1055, 1220],
      [1075, 1220],
      [1075, 1249],
      [1035, 1249],
      [1035, 1232],
    ],
    [1057, 1238],
  );
  room(119, rect(1017, 1250, 1073, 1275));
  facility("central-unreadable", "support", "", rect(1078, 1220, 1111, 1252));
  opening(1113, 1159, 90, 11);
  opening(1111, 1178, 90, 11);
  opening(1043, 1231, 0, 10);
  opening(1020, 1250, 0, 12);
  facility("south-core", "support", "", rect(1043, 1280, 1068, 1391));
  room("101-1", rect(1114, 1274, 1149, 1331));
  room("101-2", rect(1124, 1332, 1147, 1357));
  room("101-3", rect(1070, 1358, 1147, 1393));
  room("101-4", rect(1073, 1310, 1100, 1357));
  room("101-5", rect(1074, 1273, 1103, 1310));
  facility("south-hall", "support", "번호 미확인", [
    [1152, 1255],
    [1269, 1255],
    [1283, 1362],
    [1280, 1393],
    [1149, 1393],
    [1149, 1358],
    [1155, 1358],
    [1155, 1273],
    [1140, 1273],
    [1140, 1255],
  ]);
  opening(1114, 1314, 90, 13);
  opening(1138, 1357, 0, 9);
  opening(1098, 1358, 0, 12);
  opening(1089, 1357, 0, 11);
  opening(1093, 1273, 0, 9);

  // 긴 가로 복도 양쪽의 방 번호는 사진에 보이는 순서를 따릅니다.
  roomRow(
    [137, 136, 135, 134, 133, 132, 131],
    [58, 110, 154, 207, 257, 303, 353, 408],
    1252,
    1303,
    [96, 115, 143, 243, 287, 307, 389],
    false,
  );
  roomRow(
    [130, 129, 128, 127, 126],
    [631, 686, 743, 795, 845, 891],
    1252,
    1303,
    [671, 691, 781, 802, 872],
    false,
  );
  facility(
    "west-end-stair",
    "stairs",
    "서쪽 끝 계단",
    rect(15, 1257, 56, 1303),
  );
  facility("wing-wc-west", "restroom", "화장실", rect(409, 1253, 468, 1302));
  facility("wing-wc-east", "restroom", "화장실", rect(468, 1253, 518, 1302));
  facility("wing-stair", "stairs", "가로동 계단", rect(521, 1253, 567, 1301));
  facility("wing-elevator", "elevator", "승강기", rect(595, 1253, 628, 1301));

  var lowerEdges = [
    56, 118, 178, 235, 291, 350, 409, 444, 481, 520, 555, 593, 632, 687, 744,
    793, 843,
  ];
  var lowerDoors = [
    104, 125, 218, 244, 337, 357, 394, 452, 506, 529, 580, 599, 673, 696, 777,
    797,
  ];
  lowerDoors.forEach(function (doorX, index) {
    var left = lowerEdges[index];
    var right = lowerEdges[index + 1];
    var corners = [
      [left, 1328],
      [right, 1328],
      [right, southY(right)],
    ];
    if (left < 515 && right > 515) corners.push(southWall[1]);
    corners.push([left, southY(left)]);
    room(138 + index, corners);
    opening(doorX, 1328, 0, 10);
  });
  facility(
    "wing-stair-south",
    "stairs",
    "남쪽 계단",
    rect(850, 1365, 872, 1408),
  );
  room(154, rect(889, 1325, 984, 1464));
  opening(902, 1325, 0, 13);

  registerFloor(
    {
      width: 1310,
      height: 1080,
      outline: outline,
      stamp: { x: 575, y: 450 },
      labels: [
        { name: "가로동 복도", x: 615, y: 906, minWidth: 775 },
        { name: "홀", x: 1039, y: 456, minWidth: 550 },
      ],
      exits: [
        { x: 32, y: 937, direction: "left" },
        { x: 909, y: 856, direction: "up" },
        { x: 1010, y: 614, direction: "up" },
        { x: 1041, y: 485, direction: "down" },
      ],
    },
    [
      "학생회관 1층 사진의 방향을 유지해 ㄴ자 복도와 출구 표식 네 곳을 옮겼습니다.",
      "번호가 불분명한 공간은 선택 대상에서 제외했습니다.",
    ],
  );

  // 2층은 긴 가로동과 ㄱ자로 꺾이는 가운데 빈 구역을 함께 옮깁니다.
  startFloor("2", 0, 510);
  var secondWall = [
    [1215, 607],
    [1301, 1304],
  ];
  var secondCourt = [
    [1059, 998],
    [1147, 998],
    [1186, 1285],
    [1111, 1285],
    [1120, 1087],
    [1056, 1087],
  ];
  var secondOutline = [
    [955, 535],
    [1155, 539],
    secondWall[0],
    secondWall[1],
    [1330, 1304],
    [1307, 1540],
    [874, 1529],
    [874, 1423],
    [33, 1423],
    [33, 1384],
    [16, 1384],
    [16, 1300],
    [955, 1300],
    [980, 826],
    [960, 830],
    [955, 786],
    [978, 780],
    [986, 559],
    [955, 559],
  ];
  function secondEast(number, leftTop, leftBottom, rightTop, rightBottom) {
    room(
      number,
      alongWall(secondWall, leftTop, leftBottom, rightTop, rightBottom),
    );
  }
  room("208-2", rect(1047, 541, 1094, 601));
  facility("north-stair", "stairs", "계단", rect(982, 541, 1029, 555));
  facility("north-unmarked", "support", "", rect(1095, 541, 1130, 602));
  room(209, [
    [1132, 541],
    [1153, 541],
    secondWall[0],
    [wallX(secondWall, 687), 687],
    [1126, 687],
  ]);
  room(208, [
    [991, 683],
    [1202, 688],
    [1207, 751],
    [988, 789],
  ]);
  opening(1078, 601, 0, 11);
  opening(1130, 591, 90, 12);
  opening(1196, 687, 0, 12);
  opening(1040, 780, -10, 22);
  opening(1205, 728, 85, 15);
  facility(
    "east-wc-upper",
    "restroom",
    "화장실",
    alongWall(secondWall, [1157, 784], [1161, 833], 767, 816),
  );
  facility(
    "east-service",
    "support",
    "",
    alongWall(secondWall, [1195, 832], [1204, 895], 820, 882),
  );
  facility(
    "east-stair",
    "stairs",
    "동쪽 계단",
    alongWall(secondWall, [1204, 904], [1213, 934], 893, 923),
  );
  facility(
    "east-wc-lower",
    "restroom",
    "화장실",
    alongWall(secondWall, [1178, 952], [1185, 982], 925, 969),
  );
  secondEast(207, [1185, 983], [1195, 1085], 969, 1073);
  secondEast(206, [1195, 1085], [1205, 1167], 1073, 1154);
  secondEast(205, [1247, 1162], [1258, 1236], 1154, 1227);
  secondEast(204, [1258, 1236], [1267, 1290], 1227, 1286);
  opening(1186, 989, 85, 12);
  opening(1203, 1153, 83, 13);
  opening(1248, 1171, 82, 11);
  opening(1259, 1244, 81, 11);
  facility("court-stair-east", "stairs", "계단", [
    [1177, 1195],
    [1230, 1185],
    [1237, 1236],
    [1185, 1245],
  ]);
  facility("court-lift", "elevator", "승강기", [
    [1188, 1251],
    [1240, 1242],
    [1247, 1278],
    [1194, 1285],
  ]);

  facility("west-upper-stair", "stairs", "계단", [
    [981, 830],
    [1041, 821],
    [1038, 866],
    [981, 866],
  ]);
  [
    [212, 980, 867, 1038, 913],
    [213, 978, 913, 1034, 959],
    [214, 976, 959, 1032, 989],
    [217, 970, 1086, 1028, 1165],
    [218, 965, 1205, 1024, 1238],
    [219, 964, 1238, 1022, 1269],
    [220, 962, 1269, 1020, 1300],
    [221, 961, 1300, 1020, 1331],
    [222, 959, 1331, 1020, 1366],
    [223, 957, 1391, 1019, 1427],
  ].forEach(function (entry) {
    room(entry[0], rect(entry[1], entry[2], entry[3], entry[4]));
    opening(entry[3], entry[4] - 16, 90, 10);
  });
  facility("west-unmarked", "support", "", rect(974, 990, 1030, 1086));
  facility("court-stair-west", "stairs", "계단", rect(969, 1166, 1024, 1204));
  room(210, [
    [1063, 863],
    [1131, 865],
    [1141, 959],
    [1058, 957],
  ]);
  room(211, [
    [1058, 958],
    [1141, 960],
    [1147, 998],
    [1059, 998],
  ]);
  room(215, [
    [1055, 1091],
    [1118, 1091],
    [1115, 1165],
    [1052, 1164],
  ]);
  opening(1059, 930, 93, 15);
  opening(1137, 937, 84, 11);
  opening(1144, 986, 81, 10);
  opening(1054, 1098, 93, 11);
  facility(
    "court-wc-north",
    "restroom",
    "화장실",
    rect(1046, 1208, 1109, 1247),
  );
  facility(
    "court-wc-south",
    "restroom",
    "화장실",
    rect(1044, 1247, 1109, 1287),
  );

  room(251, [
    [18, 1300],
    [66, 1300],
    [66, 1368],
    [85, 1368],
    [85, 1423],
    [33, 1423],
    [33, 1384],
    [18, 1384],
  ]);
  facility("wing-west-stair", "stairs", "계단", rect(88, 1300, 132, 1348));
  opening(85, 1403, 90, 12);
  roomRow(
    [235, 234, 233, 232, 231, 230, 229],
    [132, 182, 221, 268, 313, 359, 408, 457],
    1300,
    1350,
    [168, 185, 255, 272, 343, 363, 441],
    false,
  );
  roomRow(
    [228, 227, 226, 225],
    [671, 724, 777, 827, 878],
    1300,
    1350,
    [709, 728, 812, 832],
    false,
  );
  roomRow(
    [236, 237, 238, 239],
    [131, 185, 242, 294, 349],
    1376,
    1423,
    [171, 188, 280, 298],
    true,
  );
  roomRow(
    [240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 250],
    [405, 458, 489, 526, 562, 595, 633, 671, 722, 775, 825, 873],
    1376,
    1423,
    [411, 477, 492, 550, 565, 621, 637, 710, 725, 814, 829],
    true,
  );
  facility("wing-wc-west", "restroom", "화장실", rect(459, 1300, 514, 1349));
  facility("wing-wc-east", "restroom", "화장실", rect(514, 1300, 563, 1349));
  facility("wing-stair", "stairs", "가로동 계단", rect(568, 1300, 615, 1349));
  facility("wing-elevator", "elevator", "승강기", rect(632, 1300, 668, 1349));
  facility("wing-south-stair", "stairs", "계단", rect(878, 1457, 898, 1508));
  facility("wing-connector", "support", "", rect(880, 1301, 953, 1364));
  opening(361, 1423, 0, 15);

  room(216, rect(1045, 1319, 1100, 1403));
  room("216-1", rect(1041, 1403, 1098, 1452));
  room("224-1", rect(956, 1427, 1015, 1456));
  room("224-2", rect(968, 1456, 1015, 1481));
  room("224-3", rect(953, 1481, 1014, 1526));
  room(224, [
    [1017, 1454],
    [1098, 1454],
    [1096, 1533],
    [1017, 1531],
  ]);
  room(202, [
    [1141, 1320],
    [1210, 1310],
    [1225, 1408],
    [1155, 1420],
  ]);
  room("201-1", [
    [1193, 1416],
    [1224, 1410],
    [1230, 1451],
    [1201, 1456],
  ]);
  facility("south-unmarked", "support", "", [
    [1156, 1422],
    [1191, 1416],
    [1199, 1456],
    [1163, 1463],
  ]);
  room(203, [
    [1234, 1320],
    [1293, 1309],
    [1326, 1309],
    [1314, 1441],
    [1247, 1450],
  ]);
  room(201, [
    [1158, 1466],
    [1235, 1452],
    [1249, 1453],
    [1314, 1443],
    [1305, 1539],
    [1168, 1536],
  ]);
  opening(1045, 1325, 90, 12);
  opening(1041, 1406, 90, 12);
  opening(1017, 1515, 90, 13);
  opening(956, 1443, 90, 10);
  opening(968, 1458, 90, 10);
  opening(953, 1486, 90, 11);
  opening(1214, 1332, 81, 13);
  opening(1226, 1423, 81, 12);
  opening(1237, 1355, 84, 12);
  opening(1161, 1472, 82, 14);
  registerFloor(
    {
      width: 1350,
      height: 1055,
      outline: secondOutline,
      voids: [secondCourt],
      stamp: { x: 555, y: 428 },
      labels: [
        { name: "가로동 복도", x: 604, y: 853, minWidth: 800 },
        { name: "홀", x: 1125, y: 942, minWidth: 600 },
      ],
      exits: [
        { x: 1222, y: 230, direction: "right" },
        { x: 1100, y: 681, direction: "right" },
        { x: 1179, y: 667, direction: "left" },
        { x: 368, y: 900, direction: "down" },
        { x: 897, y: 929, direction: "down" },
      ],
    },
    [
      "1층과 같은 방향으로 ㄴ자 복도와 가운데 빈 구역을 옮겼습니다.",
      "사진에서 번호가 불분명한 공간은 선택 대상에서 제외했습니다.",
    ],
  );

  // 오른쪽 띠의 방은 복도 쪽 문과 비스듬한 경계를 따라 배치합니다.
  function eastArea(left, rightTop, rightBottom) {
    return [
      left[0],
      [eastX(rightTop), rightTop],
      [eastX(rightBottom), rightBottom],
      left[1],
    ];
  }
  // 3층의 가로동은 위아래의 짧은 연결 통로로 세로동과 이어집니다.
  startFloor("3", 15, 475);
  var thirdCourt = [
    [1109, 998],
    [1158, 991],
    [1220, 1315],
    [1163, 1327],
    [1158, 1309],
    [1108, 1320],
  ];
  var thirdOutline = [
    [933, 505],
    [1206, 500],
    [1266, 863],
    [1238, 870],
    [1296, 1206],
    [1310, 1205],
    [1324, 1282],
    [1343, 1279],
    [1336, 1454],
    [1149, 1454],
    [1149, 1414],
    [1102, 1414],
    [1102, 1454],
    [1016, 1454],
    [1015, 1389],
    [953, 1382],
    [33, 1382],
    [29, 1286],
    [159, 1286],
    [159, 1321],
    [331, 1321],
    [331, 1231],
    [954, 1231],
    [954, 958],
    [934, 964],
  ];
  var thirdUpperWall = [
    [1206, 500],
    [1266, 863],
  ];
  room(304, alongWall(thirdUpperWall, [1176, 641], [1181, 672], 630, 662));
  facility("north-hall", "support", "", [
    [938, 508],
    [1204, 503],
    [wallX(thirdUpperWall, 627), 627],
    [1174, 640],
    [1179, 684],
    [938, 691],
  ]);
  facility(
    "north-service",
    "support",
    "",
    alongWall(thirdUpperWall, [1181, 674], [1189, 706], 663, 695),
  );
  facility(
    "north-lift",
    "elevator",
    "승강기",
    alongWall(thirdUpperWall, [1190, 710], [1195, 731], 697, 720),
  );
  facility(
    "east-upper-stair",
    "stairs",
    "계단",
    alongWall(thirdUpperWall, [1197, 741], [1206, 788], 728, 776),
  );
  room(
    323,
    [
      [1204, 803],
      [wallX(thirdUpperWall, 793), 793],
      [1263, 860],
      [1216, 872],
    ],
    [1233, 833],
  );
  room(
    305,
    [
      [939, 693],
      [1180, 688],
      [1193, 874],
      [1018, 906],
      [1024, 944],
      [939, 957],
    ],
    [1050, 786],
  );
  room(
    306,
    [
      [1018, 906],
      [1188, 876],
      [1201, 953],
      [1077, 976],
      [1068, 934],
      [1024, 944],
    ],
    [1098, 917],
  );
  facility("hall-stair", "stairs", "계단", [
    [1026, 945],
    [1049, 940],
    [1056, 981],
    [1033, 986],
  ]);
  opening(953, 692, 0, 12);
  opening(1007, 691, 0, 12);
  opening(1177, 646, 81, 11);
  opening(1031, 904, -10, 11);
  opening(1096, 892, -10, 11);
  opening(1156, 882, -10, 14);
  opening(1220, 870, -14, 13);

  room(
    301,
    [
      [960, 968],
      [1026, 956],
      [1033, 989],
      [1105, 976],
      [1105, 1338],
      [1100, 1353],
      [1001, 1371],
      [1001, 1346],
      [960, 1346],
    ],
    [1045, 1100],
  );
  opening(1105, 1199, 90, 15);
  facility("court-wc-north", "restroom", "화장실", [
    [1174, 991],
    [1223, 978],
    [1232, 1025],
    [1182, 1038],
  ]);
  facility("court-wc-south", "restroom", "화장실", [
    [1183, 1039],
    [1232, 1026],
    [1240, 1068],
    [1190, 1081],
  ]);
  facility("court-stair-east", "stairs", "계단", [
    [1192, 1085],
    [1242, 1074],
    [1252, 1127],
    [1201, 1139],
  ]);
  facility("court-lift", "elevator", "승강기", [
    [1206, 1160],
    [1257, 1149],
    [1263, 1170],
    [1212, 1182],
  ]);
  facility("south-east-service", "support", "", [
    [1261, 1219],
    [1308, 1209],
    [1321, 1281],
    [1273, 1290],
  ]);

  room(311, [
    [334, 1234],
    [394, 1234],
    [394, 1334],
    [337, 1334],
    [337, 1321],
    [334, 1321],
  ]);
  room(
    312,
    [
      [33, 1290],
      [156, 1290],
      [156, 1324],
      [275, 1324],
      [275, 1379],
      [35, 1379],
    ],
    [193, 1348],
  );
  opening(394, 1303, 90, 13);
  opening(275, 1345, 90, 14);
  facility("wing-wc-west", "restroom", "화장실", rect(395, 1233, 454, 1284));
  facility("wing-wc-east", "restroom", "화장실", rect(454, 1233, 506, 1284));
  facility("wing-stair", "stairs", "가로동 계단", rect(510, 1233, 563, 1284));
  facility("wing-lift", "elevator", "승강기", rect(582, 1233, 623, 1284));
  roomRow(
    [310, 309, 308, 307],
    [627, 685, 745, 799, 854],
    1232,
    1284,
    [637, 688, 786, 801],
    false,
  );
  roomRow(
    [313, 314, 315, 316, 317, 318, 319, 320, 321, 322],
    [435, 473, 511, 550, 589, 629, 669, 707, 747, 802, 854],
    1313,
    1382,
    [460, 475, 536, 553, 614, 635, 694, 711, 787, 806],
    true,
  );
  opening(404, 1382, 0, 18);
  opening(854, 1289, 90, 16);
  opening(953, 1354, 90, 17);

  room("302-1", [
    [1018, 1392],
    [1100, 1377],
    [1100, 1452],
    [1019, 1452],
  ]);
  room("302-3", [
    [1310, 1294],
    [1341, 1288],
    [1340, 1317],
    [1315, 1321],
  ]);
  room("302-2", [
    [1315, 1321],
    [1340, 1317],
    [1338, 1390],
    [1327, 1394],
  ]);
  room(
    302,
    [
      [1101, 1377],
      [1309, 1339],
      [1326, 1397],
      [1338, 1393],
      [1335, 1453],
      [1150, 1453],
      [1150, 1413],
      [1101, 1413],
    ],
    [1239, 1415],
  );
  opening(1100, 1398, 90, 12);
  opening(1311, 1305, 80, 10);
  opening(1316, 1330, 80, 10);
  opening(1289, 1343, -10, 16);
  registerFloor(
    {
      width: 1345,
      height: 1000,
      outline: thirdOutline,
      voids: [thirdCourt, rect(856, 1248, 952, 1378)],
      stamp: { x: 543, y: 405 },
      labels: [
        { name: "가로동 복도", x: 602, y: 823, minWidth: 800 },
        { name: "연결 복도", x: 1175, y: 869, minWidth: 820 },
      ],
      exits: [
        { x: 398, y: 894, direction: "down" },
        { x: 827, y: 822, direction: "right" },
        { x: 950, y: 890, direction: "left" },
        { x: 1202, y: 730, direction: "left" },
      ],
    },
    [
      "가로동의 연결 통로와 세로동의 빈 구역을 사진 방향대로 옮겼습니다.",
      "번호가 불분명한 공간은 선택 대상에서 제외했습니다.",
    ],
  );
  // 4층 안내판에는 가로동 없이 세로 복도와 끝쪽 출구가 표시됩니다.
  startFloor("4", 335, 180);
  var fourthWall = [
    [932, 207],
    [1173, 1729],
  ];
  var fourthOutline = [
    [398, 209],
    fourthWall[0],
    fourthWall[1],
    [922, 1767],
    [816, 1190],
    [824, 1187],
    [815, 1144],
    [731, 1159],
    [716, 1065],
    [364, 1123],
    [364, 913],
    [402, 913],
  ];
  room(
    403,
    [
      [802, 211],
      [931, 211],
      [wallX(fourthWall, 280), 280],
      [838, 298],
      [838, 334],
      [802, 334],
    ],
    [864, 252],
  );
  room(402, alongWall(fourthWall, [841, 301], [851, 388], 283, 373));
  room(401, alongWall(fourthWall, [852, 393], [874, 524], 379, 507));
  opening(810, 334, 0, 16);
  opening(849, 369, 84, 16);
  opening(871, 504, 80, 17);
  facility(
    "east-service-upper",
    "support",
    "",
    alongWall(fourthWall, [877, 529], [888, 604], 511, 588),
  );
  facility(
    "east-lift-upper",
    "elevator",
    "승강기",
    alongWall(fourthWall, [889, 610], [898, 656], 594, 641),
  );
  facility(
    "east-stair",
    "stairs",
    "계단",
    alongWall(fourthWall, [900, 664], [921, 806], 648, 791),
  );

  room(404, rect(703, 211, 799, 334));
  room(405, rect(621, 211, 701, 334));
  room(406, rect(401, 213, 572, 338));
  room(407, rect(402, 341, 537, 430));
  room(408, rect(402, 433, 574, 615));
  opening(775, 334, 0, 19);
  opening(629, 334, 0, 19);
  opening(504, 338, 0, 20);
  opening(546, 338, 0, 18);
  opening(516, 430, 0, 18);
  opening(574, 541, 90, 35);

  // 복도와 트여 있는 409~411호는 사진의 칸막이 끝까지만 선택 영역으로 둡니다.
  room(409, rect(402, 618, 534, 708));
  room(410, rect(402, 710, 534, 795));
  room(411, [
    [402, 797],
    [535, 797],
    [535, 851],
    [574, 851],
    [574, 916],
    [402, 916],
  ]);
  opening(534, 649, 90, 32);
  opening(534, 739, 90, 32);
  opening(535, 807, 90, 27);
  room(416, rect(618, 430, 798, 614));
  room(415, rect(619, 617, 698, 747));
  room(414, rect(701, 617, 798, 747));
  room(
    413,
    [
      [623, 812],
      [797, 812],
      [797, 916],
      [577, 916],
      [577, 852],
      [623, 852],
    ],
    [709, 868],
  );
  room(
    412,
    [
      [368, 920],
      [797, 920],
      [815, 1046],
      [368, 1119],
    ],
    [574, 1004],
  );
  opening(618, 433, 90, 19);
  opening(619, 663, 90, 35);
  opening(798, 641, 90, 40);
  opening(797, 846, 90, 38);
  opening(804, 971, 82, 37);

  facility("bend-stair", "stairs", "계단", [
    [720, 1066],
    [758, 1060],
    [775, 1149],
    [735, 1156],
  ]);
  facility("south-wc-north", "restroom", "화장실", [
    [830, 1224],
    [963, 1209],
    [976, 1288],
    [845, 1304],
  ]);
  facility("south-wc-south", "restroom", "화장실", [
    [845, 1304],
    [976, 1288],
    [989, 1372],
    [861, 1388],
  ]);
  facility("south-stair", "stairs", "계단", [
    [862, 1390],
    [987, 1376],
    [1001, 1451],
    [876, 1471],
  ]);
  facility("south-storage", "support", "", [
    [877, 1473],
    [1001, 1453],
    [1007, 1489],
    [884, 1510],
  ]);
  facility("south-lift", "elevator", "승강기", [
    [891, 1542],
    [1017, 1521],
    [1026, 1572],
    [901, 1592],
  ]);
  opening(985, 1757, -9, 83);
  registerFloor(
    {
      width: 865,
      height: 1610,
      outline: fourthOutline,
      stamp: { x: 167, y: 1132 },
      labels: [{ name: "세로 복도", x: 586, y: 717, minWidth: 410 }],
      exits: [{ x: 711, y: 1558, direction: "down" }],
    },
    [
      "사진의 긴 세로 복도와 하단 출구 방향을 유지했습니다.",
      "복도에 트인 호실은 사진에서 확인할 수 있는 칸막이 범위를 따라 정리했습니다.",
    ],
  );
})();
