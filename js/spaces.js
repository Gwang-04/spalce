// 사진에서 읽은 공간 정보입니다. 약도 좌표는 실제 치수나 캠퍼스 지도 좌표가 아닙니다.
var SPLACE_SPACES = {
  schemaVersion: "spaces-v1",
  buildings: [
    {
      id: "info",
      name: "정보과학관",
      englishName: "INFORMATION SCIENCE",
      entryFloorId: "1",
      floors: [
        {
          id: "B1",
          name: "지하 1층",
          status: "photo",
          source: {
            image: "assets/floors/info-b1-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_06.jpg",
          },
        },
        {
          id: "1",
          name: "1층",
          status: "draft",
          reviewedAt: "2026-11-02",
          source: {
            type: "user-photo",
            archive: "건물구조도.zip",
            entry: "건물구조도/KakaoTalk_20261023_163759489.jpg",
            title: "정보과학관 1층 피난대피안내도",
            image: "assets/floors/info-1-reference.jpg",
            note: "층 표기의 숫자는 사진 가장자리에서 잘려 있어 100번대 호수를 기준으로 1층으로 분류했습니다.",
          },
          layout: {
            version: "info-1-layout-v2",
            width: 1000,
            height: 900,
            orientation: "upright-photo",
            note: "사진의 글자가 바로 보이는 방향을 기준으로 단순화한 약도입니다. 북쪽 방향이나 실제 치수를 뜻하지 않습니다.",
            outline: [
              [40, 180],
              [184, 180],
              [184, 306],
              [580, 306],
              [580, 257],
              [717, 257],
              [717, 82],
              [904, 82],
              [904, 40],
              [962, 40],
              [962, 771],
              [895, 850],
              [770, 850],
              [710, 771],
              [710, 691],
              [184, 691],
              [184, 747],
              [40, 747],
            ],
            doors: [
              { x: 146, y: 264, angle: 0, width: 25 },
              { x: 136, y: 379, angle: 0, width: 27 },
              { x: 188, y: 379, angle: 0, width: 22 },
              { x: 550, y: 383, angle: 0, width: 24 },
              { x: 318, y: 519, angle: -90, width: 27 },
              { x: 318, y: 624, angle: -90, width: 27 },
              { x: 580, y: 662, angle: 90, width: 25 },
              { x: 764, y: 443, angle: 180, width: 28 },
              { x: 845, y: 443, angle: 180, width: 28 },
              { x: 805, y: 313, angle: 0, width: 27 },
              { x: 858, y: 313, angle: 0, width: 27 },
            ],
            walkways: [
              {
                id: "info-1-corridor",
                name: "복도",
                bounds: { x: 40, y: 383, width: 919, height: 60 },
              },
              {
                id: "info-1-left-corridor",
                name: "왼쪽 복도",
                bounds: { x: 40, y: 443, width: 48, height: 248 },
              },
              {
                id: "info-1-lobby",
                name: "중앙 홀",
                bounds: { x: 318, y: 443, width: 262, height: 248 },
              },
              {
                id: "info-1-entrance-hall",
                name: "출입구 연결 공간",
                bounds: { x: 276, y: 309, width: 215, height: 46 },
              },
            ],
          },
          // 용도나 강의실 이름은 사진으로 확인할 수 없어 호수만 사용합니다.
          rooms: [
            {
              id: "info-1-101",
              number: "101",
              name: "101호",
              bounds: { x: 717, y: 82, width: 242, height: 231 },
              points: [
                [717, 82],
                [904, 82],
                [904, 187],
                [959, 187],
                [959, 218],
                [904, 218],
                [904, 313],
                [717, 313],
              ],
              label: { x: 810, y: 132 },
            },
            {
              id: "info-1-102",
              number: "102",
              name: "102호",
              bounds: { x: 710, y: 443, width: 249, height: 400 },
              points: [
                [710, 443],
                [959, 443],
                [959, 771],
                [895, 843],
                [774, 843],
                [710, 771],
              ],
              label: { x: 834, y: 510 },
            },
            {
              id: "info-1-103",
              number: "103",
              name: "103호",
              bounds: { x: 580, y: 572, width: 130, height: 119 },
            },
            {
              id: "info-1-104",
              number: "104",
              name: "104호",
              bounds: { x: 184, y: 443, width: 134, height: 122 },
              label: { x: 251, y: 470 },
            },
            {
              id: "info-1-105",
              number: "105",
              name: "105호",
              bounds: { x: 184, y: 565, width: 134, height: 126 },
              label: { x: 251, y: 589 },
            },
            {
              id: "info-1-106",
              number: "106",
              name: "106호",
              bounds: { x: 40, y: 264, width: 144, height: 115 },
            },
            {
              id: "info-1-107",
              number: "107",
              name: "107호",
              bounds: { x: 40, y: 180, width: 144, height: 84 },
            },
            {
              id: "info-1-108",
              number: "108",
              name: "108호",
              bounds: { x: 184, y: 309, width: 92, height: 70 },
            },
            {
              id: "info-1-108-1",
              number: "108-1",
              name: "108-1호",
              bounds: { x: 491, y: 309, width: 89, height: 74 },
            },
          ],
          // 편의시설은 호실 선택 대상과 구분합니다. 게임 참여 범위는 추후 팀에서 확정합니다.
          facilities: [
            {
              id: "info-1-restroom-113",
              type: "restroom",
              number: "113",
              name: "여자 화장실",
              bounds: { x: 580, y: 443, width: 130, height: 62 },
            },
            {
              id: "info-1-restroom-114",
              type: "restroom",
              number: "114",
              name: "남자 화장실",
              bounds: { x: 580, y: 505, width: 130, height: 67 },
            },
            {
              id: "info-1-restroom-115",
              type: "restroom",
              number: "115",
              name: "여자 화장실",
              bounds: { x: 88, y: 513, width: 96, height: 52 },
            },
            {
              id: "info-1-restroom-116",
              type: "restroom",
              number: "116",
              name: "남자 화장실",
              bounds: { x: 88, y: 565, width: 96, height: 49 },
            },
            {
              id: "info-1-elevator-a",
              type: "elevator",
              name: "승강기",
              bounds: { x: 88, y: 460, width: 46, height: 53 },
            },
            {
              id: "info-1-elevator-b",
              type: "elevator",
              name: "승강기",
              bounds: { x: 134, y: 460, width: 50, height: 53 },
            },
            {
              id: "info-1-stairs-left",
              type: "stairs",
              name: "계단",
              bounds: { x: 40, y: 691, width: 144, height: 49 },
            },
            {
              id: "info-1-stairs-right",
              type: "stairs",
              name: "계단·설비 구역",
              bounds: { x: 630, y: 288, width: 87, height: 78 },
            },
            {
              id: "info-1-ps",
              type: "utility",
              name: "PS",
              bounds: { x: 88, y: 614, width: 96, height: 35 },
            },
            {
              id: "info-1-eps-117",
              type: "utility",
              number: "117",
              name: "EPS",
              bounds: { x: 88, y: 649, width: 96, height: 42 },
            },
          ],
          // 동일한 101-1 표기가 두 곳에 있어 서로 다른 호실로 확정하지 않습니다.
          unconfirmedRooms: [
            {
              id: "info-1-unconfirmed-a",
              observedNumber: "101-1",
              reason:
                "101호 옆 두 공간에 같은 번호가 표시되어 실제 구분을 확인해야 합니다.",
              bounds: { x: 904, y: 40, width: 55, height: 147 },
            },
            {
              id: "info-1-unconfirmed-b",
              observedNumber: "101-1",
              reason:
                "101호 옆 두 공간에 같은 번호가 표시되어 실제 구분을 확인해야 합니다.",
              bounds: { x: 904, y: 218, width: 55, height: 95 },
            },
          ],
          notes: [
            "현재 선택 후보는 사진에서 확인한 101~108호와 108-1호의 9개입니다.",
            "109~112호는 사진에서 확인하지 못했으므로 번호를 추측해 추가하지 않았습니다.",
            "외곽, 꺾인 방과 문 위치는 사진을 참고한 약도이며 정밀 치수나 실제 면적을 뜻하지 않습니다.",
            "호실별 캔버스 크기, 점유율, 칠하기 허용 범위는 아직 지정하지 않았습니다.",
          ],
        },
        {
          id: "2",
          name: "2층",
          status: "photo",
          source: {
            image: "assets/floors/info-2-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_01.jpg",
          },
        },
        {
          id: "3",
          name: "3층",
          status: "photo",
          source: {
            image: "assets/floors/info-3-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_02.jpg",
          },
        },
        {
          id: "4",
          name: "4층",
          status: "photo",
          source: {
            image: "assets/floors/info-4-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_03.jpg",
          },
        },
        {
          id: "5",
          name: "5층",
          status: "photo",
          source: {
            image: "assets/floors/info-5-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_04.jpg",
          },
        },
        {
          id: "6",
          name: "6층",
          status: "photo",
          source: {
            image: "assets/floors/info-6-reference.jpg",
            entry: "건물구조도/KakaoTalk_20261023_163759489_05.jpg",
          },
        },
      ],
    },
    {
      id: "hyungnam",
      name: "형남공학관",
      englishName: "HYUNGNAM ENGINEERING",
      entryFloorId: "3",
      floors: [],
    },
    {
      id: "student",
      name: "학생회관",
      englishName: "STUDENT UNION",
      entryFloorId: "1",
      floors: [],
    },
    {
      id: "culture",
      name: "문화관",
      englishName: "CULTURAL CENTER",
      entryFloorId: "1",
      floors: [],
    },
    {
      id: "library",
      name: "중앙도서관",
      englishName: "CENTRAL LIBRARY",
      entryFloorId: "2",
      floors: [],
    },
  ],
};

function getSpaceBuildingById(buildingId) {
  for (var i = 0; i < SPLACE_SPACES.buildings.length; i++) {
    var building = SPLACE_SPACES.buildings[i];
    if (building.id === buildingId) return building;
  }
  return null;
}

function getSpaceFloor(buildingId, floorId) {
  var building = getSpaceBuildingById(buildingId);
  if (!building) return null;
  for (var i = 0; i < building.floors.length; i++) {
    var floor = building.floors[i];
    if (floor.id === floorId) return floor;
  }
  return null;
}

function getBuildingEntranceFloor(buildingId) {
  var building = getSpaceBuildingById(buildingId);
  var floor = building
    ? getSpaceFloor(buildingId, building.entryFloorId)
    : null;
  return floor && floor.layout ? floor : null;
}

function getSpaceRoom(buildingId, floorId, roomId) {
  var floor = getSpaceFloor(buildingId, floorId);
  if (!floor || !floor.rooms) return null;
  for (var i = 0; i < floor.rooms.length; i++) {
    var room = floor.rooms[i];
    if (room.id === roomId) return room;
  }
  return null;
}

// 건물별 파일은 좌표를 준비하고, 공통 함수는 같은 형식의 도형을 만듭니다.
function getSpaceBounds(points) {
  var left = Infinity;
  var top = Infinity;
  var right = -Infinity;
  var bottom = -Infinity;
  for (var i = 0; i < points.length; i++) {
    left = Math.min(left, points[i][0]);
    top = Math.min(top, points[i][1]);
    right = Math.max(right, points[i][0]);
    bottom = Math.max(bottom, points[i][1]);
  }
  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

// geometry에는 사각 범위 객체 또는 꼭짓점 목록을 전달합니다.
function createSpaceArea(id, name, geometry) {
  var space = { id: id, name: name };
  if (Array.isArray(geometry)) {
    space.points = geometry;
    space.bounds = getSpaceBounds(geometry);
  } else {
    space.bounds = geometry;
  }
  return space;
}

function createSpaceRoom(id, number, geometry, label, name) {
  var room = createSpaceArea(id, name || number + "호", geometry);
  room.number = String(number);
  if (label) room.label = label;
  return room;
}

function createSpaceFacility(id, type, name, geometry) {
  var facility = createSpaceArea(id, name, geometry);
  facility.type = type;
  return facility;
}

function createSpaceDoor(x, y, angle, width) {
  return { x: x, y: y, angle: angle, width: width, swing: false };
}

// 사각형의 왼쪽·위쪽·오른쪽·아래쪽 경계에서 꼭짓점을 만듭니다.
function createSpaceRectanglePoints(left, top, right, bottom) {
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
}

function getSpacePoints(space) {
  if (space.points) return space.points;
  var box = space.bounds;
  return createSpaceRectanglePoints(
    box.x,
    box.y,
    box.x + box.width,
    box.y + box.height,
  );
}

function createSpacePath(space) {
  var points = getSpacePoints(space);
  var path = new Path2D();
  path.moveTo(points[0][0], points[0][1]);
  for (var i = 1; i < points.length; i++)
    path.lineTo(points[i][0], points[i][1]);
  path.closePath();
  return path;
}
