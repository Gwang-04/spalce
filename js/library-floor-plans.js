// 중앙도서관의 피난안내도 사진에서 옮긴 자료실·공용 공간 약도입니다.
(function () {
  var building = getSpaceBuildingById("library");
  var floorId, fixtures, cropped;

  function area(id, name, corners) {
    return createSpaceArea("library-" + floorId + "-" + id, name, corners);
  }

  var rect = createSpaceRectanglePoints;

  function room(number, name, corners, label, open) {
    var item = createSpaceRoom(
      "library-" + floorId + "-" + number,
      number,
      corners,
      label,
      number + " " + name,
    );
    item.open = open;
    return item;
  }

  function facility(id, type, name, corners) {
    return createSpaceFacility(
      "library-" + floorId + "-" + id,
      type,
      name,
      corners,
    );
  }

  function rightEdgeAt(y) {
    return cropped ? 1190 - ((y - 110) * 40) / 760 : 1220;
  }

  function addShelves(x, y, count, height) {
    for (var i = 0; i < count; i++) {
      fixtures.push({
        type: "shelf",
        x: x + i * 40,
        y: y,
        width: 26,
        height: height,
      });
    }
  }

  function makeFloor(id, subject, options) {
    floorId = id;
    cropped = !!options.cropped;
    fixtures = [];
    var topLeft = id === "3" ? 480 : 610;
    var topRight = id === "3" ? 760 : 650;
    var rooms = [
      room(
        id + "01",
        subject + "자료실 1",
        [
          [45, 135],
          [topLeft, 135],
          [topLeft, 315],
          [385, 315],
          [385, 840],
          [45, 840],
        ],
        { x: 215, y: 425 },
        true,
      ),
      room(
        id + "03",
        subject + "자료실 2",
        [
          [topRight, 135],
          [rightEdgeAt(135) - 20, 135],
          [rightEdgeAt(840) - 20, 840],
          [870, 840],
          [870, 315],
          [topRight, 315],
        ],
        { x: 1025, y: 425 },
        true,
      ),
    ];
    if (options.centerName) {
      rooms.splice(
        1,
        0,
        room(
          id + "02",
          options.centerName,
          rect(505, 635, 735, 865),
          { x: 620, y: 740 },
          false,
        ),
      );
    }

    var facilities = [
      facility("west-stair", "stairs", "서쪽 계단", rect(135, 45, 225, 108)),
      facility("east-stair", "stairs", "동쪽 계단", rect(1045, 45, 1135, 108)),
      facility(
        "central-stair",
        "stairs",
        "가운데 계단",
        rect(545, 407, 625, 545),
      ),
      facility("west-lift", "elevator", "승강기", rect(405, 487, 475, 545)),
      facility("east-lift", "elevator", "승강기", rect(475, 487, 545, 545)),
      facility("west-wc", "restroom", "여자 화장실", [
        [405, 365],
        [505, 365],
        [505, 435],
        [545, 435],
        [545, 487],
        [405, 487],
      ]),
      facility("east-wc", "restroom", "남자 화장실", rect(705, 365, 845, 545)),
      facility("central-service", "support", "", rect(625, 407, 705, 545)),
      facility("central-upper", "support", "", [
        [505, 335],
        [735, 335],
        [735, 365],
        [625, 365],
        [625, 407],
        [545, 407],
        [545, 435],
        [505, 435],
      ]),
    ];
    // 가운데 계단은 가로 계단선을 사용합니다.
    facilities[2].treads = [];
    for (var y = 439; y < 543; y += 10) {
      facilities[2].treads.push(
        [
          [550, y],
          [582, y],
        ],
        [
          [588, y],
          [620, y],
        ],
      );
    }
    if (id === "3") {
      facilities.push(
        facility("upper-unmarked", "support", "", rect(505, 135, 735, 315)),
      );
    }

    var unconfirmed = [];
    if (id === "2") {
      var pending = area(
        "lower-unconfirmed",
        "번호 미확인 공간",
        rect(420, 635, 835, 865),
      );
      pending.observedNumber = "사진에 번호가 표시되지 않은 공간";
      unconfirmed.push(pending);
    }

    addShelves(
      id === "3" ? 365 : id === "4" ? 380 : 420,
      165,
      id === "3" ? 3 : id === "4" ? 5 : 4,
      120,
    );
    addShelves(
      id === "3" ? 775 : 710,
      165,
      id === "3" ? 3 : id === "4" ? 5 : 4,
      120,
    );
    addShelves(85, 370, 6, 175);
    addShelves(85, 660, 6, 165);
    addShelves(920, 370, cropped ? 5 : 6, 175);
    addShelves(920, 660, cropped ? 5 : 6, 165);
    var columnRows = [120, 355, 630, 845];
    columnRows.forEach(function (y) {
      [35, 285, 525, 765, 995, 1195].forEach(function (x) {
        if (x + 22 <= rightEdgeAt(y)) {
          fixtures.push({ type: "column", x: x, y: y, width: 22, height: 22 });
        }
      });
    });

    var outline = [
      [20, 110],
      [95, 110],
      [95, 75],
      [100, 55],
      [115, 40],
      [240, 40],
      [255, 55],
      [265, 75],
      [265, 110],
      [1000, 110],
      [1000, 75],
      [1010, 55],
      [1025, 40],
      [1150, 40],
      [1165, 55],
      [1175, 75],
      [1175, 110],
      [rightEdgeAt(110), 110],
      [rightEdgeAt(870), 870],
      [20, 870],
    ];
    var doors = [];
    function opening(x, y, angle, width) {
      doors.push(createSpaceDoor(x, y, angle, width));
    }
    opening(135, 110, 0, 90);
    opening(1045, 110, 0, 90);
    opening(545, 545, 0, 80);
    opening(405, 480, 90, 24);
    opening(845, 504, 90, 24);
    if (options.centerName) {
      opening(530, 635, 0, 28);
      opening(681, 635, 0, 28);
    }
    if (id === "3") opening(735, 242, 90, 36);
    var labels = [
      { name: subject + "자료실 1", x: 215, y: 463, minWidth: 650 },
      { name: subject + "자료실 2", x: 1025, y: 463, minWidth: 650 },
      { name: "가운데 복도", x: 625, y: 595, minWidth: 520 },
    ];
    if (options.centerName) {
      labels.push({ name: options.centerName, x: 620, y: 783, minWidth: 520 });
    }
    var notes = [
      "세 층의 가운데 계단과 양쪽 돌출 계단을 기준으로 사진의 방향을 맞췄습니다.",
      "점선은 벽 없이 이어진 자료실의 선택 구역을 구분합니다.",
    ];
    if (id === "2")
      notes.push(
        "아래쪽 공간은 사진에 번호가 없어 선택 대상에서 제외했습니다.",
      );
    if (cropped) notes.push("오른쪽 점선 외곽은 사진이 잘린 경계입니다.");
    building.floors.push({
      id: id,
      name: id + "층",
      status: "draft",
      source: { image: "assets/floors/library-" + id + "-reference.jpg" },
      layout: {
        version: "library-" + id + "-layout-v1",
        width: 1240,
        height: 900,
        orientation: "upright-photo",
        sourceRotation: 0,
        outline: outline,
        doors: doors,
        walkways: [],
        fixtures: fixtures,
        cropEdges: cropped
          ? [
              [
                [rightEdgeAt(110), 110],
                [rightEdgeAt(870), 870],
              ],
            ]
          : [],
        exits: [
          { x: 180, y: 115, direction: "up" },
          { x: 1090, y: 115, direction: "up" },
          { x: 585, y: 565, direction: "up" },
        ],
        labels: labels,
        stamp: { x: 470, y: 15, compact: true },
      },
      rooms: rooms,
      facilities: facilities,
      unconfirmedRooms: unconfirmed,
      notes: notes,
    });
  }

  makeFloor("2", "자연과학", {});
  makeFloor("3", "사회과학", { centerName: "쉼터" });
  makeFloor("4", "인문과학", { centerName: "정보검색실", cropped: true });
})();
