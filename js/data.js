// 건물 번호는 학교 공식 자료, 윤곽은 공개 OSM 자료입니다.
var SPLACE_CAMPUS_V2 = {
  columns: 304,
  rows: 238,
  coordinateVersion: "flat-campus-v2",
};
var SPLACE_CAMPUS_SUBDIVISION = 4;

var SPLACE_DATA = {
  updatedAt: "2026-10-10T09:00:00+09:00",
  canvas: {
    id: "soongsil-campus",
    columns: SPLACE_CAMPUS_V2.columns * SPLACE_CAMPUS_SUBDIVISION,
    rows: SPLACE_CAMPUS_V2.rows * SPLACE_CAMPUS_SUBDIVISION,
    coordinateVersion: "flat-campus-v3",
  },
  campusMap: {
    image: "assets/soongsil-campus-flat.png",
    width: 1520,
    height: 1190,
    naverSearch: "숭실대학교",
    sourceUrl: "https://ssu.ac.kr/학교소개/캠퍼스안내/캠퍼스맵/",
    referenceUrl: "https://iphak.ssu.ac.kr/upload/SSU%281%29_251010131525.pdf",
    bounds: SPLACE_GEOGRAPHY.metadata.bounds,
    attributionUrl: "https://www.openstreetmap.org/copyright",
  },
  departments: [
    {
      id: "ai",
      name: "AI소프트웨어학부",
      shortName: "AI소프트웨어",
      color: "#2563eb",
    },
    {
      id: "computer",
      name: "컴퓨터학부",
      shortName: "컴퓨터",
      color: "#16856b",
    },
    {
      id: "media",
      name: "글로벌미디어학부",
      shortName: "글로벌미디어",
      color: "#dc5a68",
    },
    {
      id: "industrial",
      name: "산업정보시스템공학과",
      shortName: "산업정보시스템",
      color: "#9866b8",
    },
  ],
  buildings: [
    {
      id: "info",
      name: "정보과학관",
      code: "21",
      markerClass: "marker-it",
      naverSearch: "숭실대학교 정보과학관",
      coordinates: { latitude: 37.4946147982377, longitude: 126.959675137675 },
      footprintId: "way/1382013457",
      description: "캠퍼스 남동쪽 정보과학관의 픽셀 점유 현황",
    },
    {
      id: "hyungnam",
      name: "형남공학관",
      code: "05",
      markerClass: "marker-engineering",
      naverSearch: "숭실대학교 형남공학관",
      coordinates: { latitude: 37.4957668749927, longitude: 126.956268451346 },
      footprintId: "way/1381653405",
      description: "공학 학과의 점유 경쟁이 펼쳐지는 영토",
    },
    {
      id: "student",
      name: "학생회관",
      code: "23",
      markerClass: "marker-student",
      naverSearch: "숭실대학교 학생회관",
      coordinates: { latitude: 37.4970898329187, longitude: 126.957032136011 },
      footprintId: "way/1381930900",
      description: "다양한 학과가 함께 그리는 학생들의 영토",
    },
    {
      id: "culture",
      name: "문화관",
      code: "03",
      markerClass: "marker-culture",
      naverSearch: "숭실대학교 문화관",
      // 초점은 지도에 포함된 문화관 윤곽의 중심에 둡니다.
      coordinates: { latitude: 37.4965627, longitude: 126.9543082 },
      footprintId: "way/224899179",
      description: "숭실대 정문 옆 문화관의 층별 구조도와 픽셀 점유 현황",
    },
    {
      id: "library",
      name: "중앙도서관",
      code: "14",
      markerClass: "marker-library",
      naverSearch: "숭실대학교 중앙도서관",
      coordinates: { latitude: 37.496255, longitude: 126.9586065 },
      footprintId: "way/1381653438",
      description: "자료실과 쉼터를 둘러보는 중앙도서관의 픽셀 점유 현황",
    },
  ],
};

// 모든 페이지가 같은 캠퍼스 캔버스의 픽셀 목록을 조회합니다.
var SPLACE_PIXELS = [];
var SPLACE_CELL_REGIONS = [];

// 캠퍼스 규모의 평면 좌표: 북쪽이 위, 동쪽이 오른쪽입니다.
function geoToMapPoint(longitude, latitude) {
  var bounds = SPLACE_DATA.campusMap.bounds;
  return {
    x: ((longitude - bounds.west) / (bounds.east - bounds.west)) * 100,
    y: ((bounds.north - latitude) / (bounds.north - bounds.south)) * 100,
  };
}
function getGeographyFeature(id) {
  for (var i = 0; i < SPLACE_GEOGRAPHY.features.length; i++) {
    if (SPLACE_GEOGRAPHY.features[i].id === id)
      return SPLACE_GEOGRAPHY.features[i];
  }
  return null;
}
function prepareBuildingTerritories() {
  var context = document.createElement("canvas").getContext("2d");
  var columns = SPLACE_DATA.canvas.columns;
  var rows = SPLACE_DATA.canvas.rows;
  for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
    var building = SPLACE_DATA.buildings[i];
    var feature = getGeographyFeature(building.footprintId);
    if (!feature || feature.geometry.type !== "Polygon") {
      throw new Error("건물 윤곽 데이터를 찾을 수 없습니다: " + building.name);
    }
    var coordinates = feature.geometry.coordinates[0];
    var points = [];
    var path = new Path2D();
    var left = columns;
    var top = rows;
    var right = 0;
    var bottom = 0;
    for (var j = 0; j < coordinates.length; j++) {
      var point = geoToMapPoint(coordinates[j][0], coordinates[j][1]);
      var x = (point.x / 100) * columns;
      var y = (point.y / 100) * rows;
      points.push([x, y]);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      if (j === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    left = Math.max(0, Math.floor(left));
    top = Math.max(0, Math.floor(top));
    right = Math.min(columns, Math.ceil(right));
    bottom = Math.min(rows, Math.ceil(bottom));
    var territory = {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      points: points,
      cells: {},
      capacity: 0,
    };
    // 각 칸의 중심이 건물 윤곽 안에 있을 때만 그 건물의 점유율에 포함합니다.
    for (var cellY = top; cellY < bottom; cellY++) {
      for (var cellX = left; cellX < right; cellX++) {
        if (!context.isPointInPath(path, cellX + 0.5, cellY + 0.5)) continue;
        var index = cellY * columns + cellX;
        if (SPLACE_CELL_REGIONS[index])
          throw new Error("건물 점유 영역이 겹칩니다.");
        SPLACE_CELL_REGIONS[index] = building.id;
        territory.cells[cellX + ":" + cellY] = true;
        territory.capacity++;
      }
    }
    building.territory = territory;
    building.mapPoint = geoToMapPoint(
      building.coordinates.longitude,
      building.coordinates.latitude,
    );
  }
}
prepareBuildingTerritories();

function getDepartmentById(id) {
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    if (SPLACE_DATA.departments[i].id === id) return SPLACE_DATA.departments[i];
  }
  return null;
}
function getBuildingById(id) {
  for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
    if (SPLACE_DATA.buildings[i].id === id) return SPLACE_DATA.buildings[i];
  }
  return null;
}
function isInTerritory(x, y, territory) {
  return territory.cells[x + ":" + y] === true;
}
function getBuildingAt(x, y) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= SPLACE_DATA.canvas.columns ||
    y >= SPLACE_DATA.canvas.rows
  )
    return null;
  return getBuildingById(
    SPLACE_CELL_REGIONS[y * SPLACE_DATA.canvas.columns + x],
  );
}
function getPixelAt(x, y) {
  for (var i = 0; i < SPLACE_PIXELS.length; i++) {
    if (SPLACE_PIXELS[i].x === x && SPLACE_PIXELS[i].y === y)
      return SPLACE_PIXELS[i];
  }
  return null;
}
function getPixelSnapshot() {
  var copy = [];
  for (var i = 0; i < SPLACE_PIXELS.length; i++) {
    var pixel = SPLACE_PIXELS[i];
    copy.push({
      x: pixel.x,
      y: pixel.y,
      color: pixel.color,
      departmentId: pixel.departmentId,
    });
  }
  return copy;
}
function validatePixelSnapshot(pixels, canvas) {
  canvas = canvas || SPLACE_DATA.canvas;
  if (!Array.isArray(pixels) || pixels.length > canvas.columns * canvas.rows)
    return false;
  var seen = new Set();
  for (var i = 0; i < pixels.length; i++) {
    var pixel = pixels[i];
    if (!pixel || !Number.isInteger(pixel.x) || !Number.isInteger(pixel.y))
      return false;
    if (
      pixel.x < 0 ||
      pixel.x >= canvas.columns ||
      pixel.y < 0 ||
      pixel.y >= canvas.rows
    )
      return false;
    if (typeof pixel.color !== "string" || !/^#[0-9a-f]{6}$/i.test(pixel.color))
      return false;
    if (!getDepartmentById(pixel.departmentId)) return false;
    var key = pixel.y * canvas.columns + pixel.x;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}
function expandCampusPixels(pixels) {
  var size = SPLACE_CAMPUS_SUBDIVISION;
  var expanded = [];
  pixels.forEach(function (pixel) {
    for (var dy = 0; dy < size; dy++) {
      for (var dx = 0; dx < size; dx++) {
        expanded.push({
          x: pixel.x * size + dx,
          y: pixel.y * size + dy,
          color: pixel.color,
          departmentId: pixel.departmentId,
        });
      }
    }
  });
  return expanded;
}
function replacePixelSnapshot(pixels, coordinateVersion) {
  // 좌표 중복은 허용하지 않습니다. 서버는 각 칸의 마지막 소유자를 보내야 합니다.
  if (
    coordinateVersion &&
    coordinateVersion !== SPLACE_DATA.canvas.coordinateVersion
  )
    return false;
  if (!validatePixelSnapshot(pixels)) return false;
  SPLACE_PIXELS = pixels.map(function (pixel) {
    return {
      x: pixel.x,
      y: pixel.y,
      color: pixel.color,
      departmentId: pixel.departmentId,
    };
  });
  SPLACE_DATA.updatedAt = new Date().toISOString();
  document.dispatchEvent(new CustomEvent("splace:pixels-changed"));
  return true;
}
function getCanvasStats(buildingId) {
  var building = buildingId ? getBuildingById(buildingId) : null;
  var capacity = SPLACE_DATA.canvas.columns * SPLACE_DATA.canvas.rows;
  var commonArea = buildingId === "common";
  if (commonArea) {
    for (var b = 0; b < SPLACE_DATA.buildings.length; b++) {
      var territory = SPLACE_DATA.buildings[b].territory;
      capacity -= territory.capacity;
    }
  } else if (buildingId) capacity = building ? building.territory.capacity : 0;
  var stats = {
    capacity: capacity,
    claimed: 0,
    unclaimed: 0,
    pixels: {},
    occupancy: {},
  };
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    stats.pixels[SPLACE_DATA.departments[i].id] = 0;
  }
  for (var j = 0; j < SPLACE_PIXELS.length; j++) {
    var pixel = SPLACE_PIXELS[j];
    if (commonArea && getBuildingAt(pixel.x, pixel.y)) continue;
    if (
      buildingId &&
      !commonArea &&
      (!building || !isInTerritory(pixel.x, pixel.y, building.territory))
    )
      continue;
    // 그림의 색상이 아니라 마지막 소유 학과로 집계합니다.
    stats.pixels[pixel.departmentId]++;
    stats.claimed++;
  }
  stats.unclaimed = stats.capacity - stats.claimed;
  for (var id in stats.pixels) {
    stats.occupancy[id] = stats.capacity
      ? (stats.pixels[id] / stats.capacity) * 100
      : 0;
  }
  return stats;
}
function getWinner(occupancy) {
  var percent = 0;
  var departments = [];
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    var value = occupancy[department.id] || 0;
    if (value > percent) {
      percent = value;
      departments = [department];
    } else if (value === percent && value > 0) departments.push(department);
  }
  return {
    department: departments.length === 1 ? departments[0] : null,
    departments: departments,
    percent: percent,
  };
}
function getRanking(stats) {
  var ranking = [];
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    ranking.push({
      department: department,
      pixels: stats.pixels[department.id],
      percent: stats.occupancy[department.id],
    });
  }
  ranking.sort(function (a, b) {
    return b.pixels - a.pixels;
  });
  return ranking;
}
