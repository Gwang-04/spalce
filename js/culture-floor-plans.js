// 문화관 피난안내도 사진을 바탕으로 정리한 게임용 약도입니다.
(function () {
  var floorId = "1";
  var building = getSpaceBuildingById("culture");

  function room(number, x, y, width, height) {
    return createSpaceRoom("culture-" + floorId + "-" + number, number, {
      x: x,
      y: y,
      width: width,
      height: height,
    });
  }

  function facility(id, type, name, x, y, width, height) {
    return createSpaceFacility("culture-" + floorId + "-" + id, type, name, {
      x: x,
      y: y,
      width: width,
      height: height,
    });
  }

  var opening = createSpaceDoor;

  function stairAtLeft(x, width) {
    var stair = facility(
      "west-stair",
      "stairs",
      "가로동 계단",
      x,
      600,
      width,
      139,
    );
    var middle = x + width / 2;
    stair.treads = [];
    for (var y = 648; y < 735; y += 10) {
      stair.treads.push(
        [
          [x + 5, y],
          [middle - 2, y],
        ],
        [
          [middle + 2, y],
          [x + width - 5, y],
        ],
      );
    }
    return stair;
  }

  // 102호는 작은 복도가 꺾이는 부분을 피해 ㄱ자 경계를 사용합니다.
  var room102 = room(102, 25, 755, 120, 140);
  room102.points = [
    [25, 755],
    [90, 755],
    [90, 793],
    [145, 793],
    [145, 895],
    [25, 895],
  ];
  room102.label = { x: 84, y: 835 };

  building.floors.push({
    id: "1",
    name: "1층",
    status: "draft",
    source: { image: "assets/floors/culture-1-reference.jpg" },
    layout: {
      version: "culture-1-layout-v1",
      width: 1270,
      height: 925,
      orientation: "upright-photo",
      sourceRotation: 0,
      outline: [
        [935, 25],
        [1245, 25],
        [1245, 895],
        [25, 895],
        [25, 600],
        [935, 600],
      ],
      doors: [
        opening(202, 793, 0, 21),
        opening(108, 793, 0, 21),
        opening(106, 755, 0, 20),
        opening(202, 753, 0, 20),
        opening(505, 809, 0, 30),
        opening(639, 809, 0, 30),
        opening(771, 809, 0, 30),
        opening(848, 809, 0, 30),
        opening(1026, 850, 90, 28),
        opening(1026, 710, 90, 26),
        opening(1050, 600, 0, 26),
        opening(1026, 340, 90, 28),
        opening(1026, 439, 90, 28),
        opening(1026, 273, 90, 28),
        opening(952, 145, 0, 25),
        opening(1045, 145, 0, 25),
        opening(1130, 160, 90, 26),
        opening(275, 895, 0, 62),
        opening(378, 600, 0, 30),
        opening(935, 500, 90, 58),
      ],
      walkways: [],
      exits: [
        { x: 306, y: 878, direction: "down" },
        { x: 394, y: 616, direction: "up" },
        { x: 953, y: 529, direction: "left" },
      ],
      labels: [
        { name: "가로 복도", x: 650, y: 851, minWidth: 410 },
        { name: "세로 복도", x: 980, y: 404, minWidth: 690 },
      ],
      stamp: { x: 455, y: 326 },
    },
    rooms: [
      room(101, 145, 793, 105, 102),
      room102,
      room(103, 25, 600, 120, 155),
      room(104, 145, 600, 106, 153),
      room(105, 487, 600, 217, 209),
      room(106, 704, 600, 231, 209),
      room(107, 1026, 749, 219, 146),
      room(111, 1026, 320, 219, 174),
      room(112, 1026, 190, 219, 130),
      room(113, 935, 25, 100, 120),
      room(114, 1035, 25, 95, 120),
      room(115, 1130, 25, 115, 165),
    ],
    facilities: [
      stairAtLeft(252, 102),
      facility("east-stair", "stairs", "세로동 계단", 1088, 494, 157, 106),
      facility("upper-wc", "restroom", "여자 화장실", 1026, 600, 219, 74),
      facility("lower-wc", "restroom", "남자 화장실", 1026, 674, 219, 75),
    ],
    unconfirmedRooms: [],
    notes: [
      "사진에 보이는 ㄴ자 외곽과 출구 표식 세 곳을 옮겼습니다.",
      "안내판 왼쪽의 제목이 일부 잘려 있어 100번대 호실 번호를 기준으로 1층으로 분류했습니다.",
    ],
  });
  // 상층도 1층과 같은 좌표에서 가로동과 오른쪽 세로동을 맞춥니다.
  var rightCrop;

  function rightEdgeAt(y) {
    if (!rightCrop || y >= rightCrop.bottomY) return 1245;
    var progress = (y - 25) / (rightCrop.bottomY - 25);
    return rightCrop.topX + (1245 - rightCrop.topX) * progress;
  }

  // 사진 끝에 닿는 공간은 잘린 사선을 따라 보이는 범위만 남깁니다.
  function fitRightEdge(space) {
    var box = space.bounds;
    var bottom = box.y + box.height;
    if (!rightCrop || box.y >= rightCrop.bottomY) return space;
    space.points = [
      [box.x, box.y],
      [rightEdgeAt(box.y), box.y],
    ];
    if (bottom > rightCrop.bottomY)
      space.points.push([1245, rightCrop.bottomY]);
    space.points.push([rightEdgeAt(bottom), bottom], [box.x, bottom]);
    box.width = rightEdgeAt(bottom) - box.x;
    return space;
  }

  function roomAtRight(number, x, top, bottom) {
    return fitRightEdge(room(number, x, top, 1245 - x, bottom - top));
  }

  function lowerLeftRoom(number, top, notchX, notchY) {
    var item = room(number, 25, top, 120, 895 - top);
    item.points = [
      [25, top],
      [notchX, top],
      [notchX, notchY],
      [145, notchY],
      [145, 895],
      [25, 895],
    ];
    item.label = { x: 82, y: 841 };
    return item;
  }

  function registerUpperFloor(rooms, doors, options) {
    var outline = [
      [935, 25],
      [rightEdgeAt(25), 25],
    ];
    var cropEdges = [];
    if (rightCrop) {
      outline.push([1245, rightCrop.bottomY]);
      cropEdges.push([outline[1], outline[2]]);
    }
    outline.push([1245, 895], [25, 895], [25, 600], [935, 600]);
    if (options.leftCrop)
      cropEdges.push([
        [25, options.leftCrop],
        [25, 895],
      ]);

    var exits = [
      { x: 302, y: 756, direction: "up" },
      { x: 1070, y: 546, direction: "right" },
    ];
    doors.push(opening(275, 739, 0, 49), opening(1088, 528, 90, 37));
    if (options.bottomExit) {
      exits.push({ x: 971, y: 878, direction: "down" });
      doors.push(opening(939, 895, 0, 66));
    }

    var notes = ["1층과 같은 방향에서 호실과 계단 표식을 옮겼습니다."];
    if (options.bottomExit)
      notes.push("하단에는 사진에서 확인한 3층 출구가 있습니다.");
    if (cropEdges.length)
      notes.push(
        "점선은 사진이 잘린 구간이며 호실은 확인 가능한 부분만 표시했습니다.",
      );
    building.floors.push({
      id: floorId,
      name: floorId + "층",
      status: "draft",
      source: { image: "assets/floors/culture-" + floorId + "-reference.jpg" },
      layout: {
        version: "culture-" + floorId + "-layout-v1",
        width: 1270,
        height: 925,
        orientation: "upright-photo",
        sourceRotation: 0,
        outline: outline,
        cropEdges: cropEdges,
        doors: doors,
        exits: exits,
        walkways: [],
        labels: [
          { name: "가로 복도", x: 650, y: 851, minWidth: 410 },
          { name: "세로 복도", x: 980, y: 404, minWidth: 690 },
        ],
        stamp: { x: 455, y: 326 },
      },
      rooms: rooms,
      facilities: [
        stairAtLeft(252, 102),
        fitRightEdge(
          facility("east-stair", "stairs", "세로동 계단", 1088, 494, 157, 106),
        ),
        facility("east-wc", "restroom", "화장실", 1026, 600, 219, 76),
      ],
      unconfirmedRooms: [],
      notes: notes,
    });
  }

  // 2층은 205~207호가 가로 복도, 211~215호가 세로 복도 쪽입니다.
  floorId = "2";
  rightCrop = { topX: 1195, bottomY: 515 };
  registerUpperFloor(
    [
      room(201, 145, 793, 105, 102),
      lowerLeftRoom(202, 755, 90, 793),
      room(203, 25, 600, 120, 155),
      room(204, 145, 600, 106, 153),
      room(205, 354, 600, 214, 209),
      room(206, 568, 600, 243, 209),
      room(207, 811, 600, 124, 209),
      roomAtRight(208, 1026, 676, 895),
      roomAtRight(211, 1026, 384, 494),
      roomAtRight(212, 1026, 190, 384),
      room(213, 935, 25, 100, 120),
      room(214, 1035, 25, 95, 120),
      roomAtRight(215, 1130, 25, 190),
    ],
    [
      opening(202, 793, 0, 21),
      opening(108, 793, 0, 21),
      opening(106, 755, 0, 20),
      opening(202, 753, 0, 20),
      opening(368, 809, 0, 28),
      opening(459, 809, 0, 28),
      opening(589, 809, 0, 28),
      opening(718, 809, 0, 28),
      opening(825, 809, 0, 28),
      opening(1026, 716, 90, 28),
      opening(1026, 850, 90, 28),
      opening(1050, 600, 0, 26),
      opening(1026, 440, 90, 28),
      opening(1026, 242, 90, 28),
      opening(1026, 315, 90, 28),
      opening(952, 145, 0, 25),
      opening(1045, 145, 0, 25),
      opening(1130, 160, 90, 26),
    ],
    {},
  );

  // 3층 왼쪽은 303호와 304호가 위아래로 갈라지고, 아래쪽에 별도 출구가 있습니다.
  floorId = "3";
  rightCrop = { topX: 1225, bottomY: 255 };
  registerUpperFloor(
    [
      room(301, 145, 793, 105, 102),
      lowerLeftRoom(302, 755, 96, 793),
      room(303, 25, 668, 71, 87),
      room(304, 25, 600, 120, 68),
      room(305, 145, 600, 106, 155),
      room(306, 354, 600, 220, 209),
      room(307, 574, 600, 237, 209),
      room(308, 811, 600, 124, 209),
      roomAtRight(309, 1026, 676, 895),
      roomAtRight(312, 1026, 327, 494),
      roomAtRight(313, 1026, 190, 327),
      roomAtRight(314, 935, 25, 190),
    ],
    [
      opening(202, 793, 0, 21),
      opening(107, 793, 0, 21),
      opening(96, 727, 90, 22),
      opening(109, 668, 0, 21),
      opening(205, 755, 0, 22),
      opening(374, 809, 0, 29),
      opening(586, 809, 0, 29),
      opening(715, 809, 0, 29),
      opening(825, 809, 0, 29),
      opening(1026, 716, 90, 28),
      opening(1026, 851, 90, 28),
      opening(1050, 600, 0, 26),
      opening(1026, 344, 90, 28),
      opening(1026, 438, 90, 28),
      opening(1026, 240, 90, 28),
      opening(962, 190, 0, 27),
    ],
    { bottomExit: true, leftCrop: 619 },
  );

  // 4층은 403호 옆 복도가 한 번 더 꺾이고, 407호가 가로동 오른쪽을 차지합니다.
  floorId = "4";
  rightCrop = null;
  var room404 = room(404, 100, 600, 151, 155);
  room404.points = [
    [100, 600],
    [251, 600],
    [251, 755],
    [151, 755],
    [151, 683],
    [100, 683],
  ];
  room404.label = { x: 202, y: 666 };
  registerUpperFloor(
    [
      room(401, 145, 793, 105, 102),
      lowerLeftRoom(402, 755, 98, 793),
      room(403, 25, 600, 73, 155),
      room404,
      room(405, 354, 600, 138, 209),
      room(406, 492, 600, 141, 209),
      room(407, 633, 600, 302, 209),
      roomAtRight(408, 1026, 676, 895),
      roomAtRight(411, 1026, 327, 494),
      roomAtRight(412, 1026, 190, 327),
      roomAtRight(413, 935, 25, 190),
    ],
    [
      opening(202, 793, 0, 21),
      opening(109, 793, 0, 21),
      opening(98, 725, 90, 23),
      opening(108, 683, 0, 20),
      opening(205, 755, 0, 20),
      opening(369, 809, 0, 28),
      opening(590, 809, 0, 28),
      opening(711, 809, 0, 28),
      opening(816, 809, 0, 28),
      opening(1026, 716, 90, 28),
      opening(1026, 850, 90, 28),
      opening(1050, 600, 0, 26),
      opening(1026, 344, 90, 28),
      opening(1026, 439, 90, 28),
      opening(1026, 240, 90, 28),
      opening(960, 190, 0, 27),
    ],
    { leftCrop: 600 },
  );
})();
