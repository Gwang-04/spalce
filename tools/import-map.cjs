// 개발용: 내려받은 OSM 자료를 앱에서 사용할 작은 지도 데이터와 도안으로 변환합니다.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const input = process.argv[2];
if (!input) throw new Error("Usage: node tools/import-map.cjs <OSM JSON path>");
const source = JSON.parse(fs.readFileSync(input, "utf8"));
const bounds = {
  west: 126.9531,
  east: 126.96145,
  south: 37.49325,
  north: 37.49845,
};
if (
  source.bounds.minlon > bounds.west ||
  source.bounds.maxlon < bounds.east ||
  source.bounds.minlat > bounds.south ||
  source.bounds.maxlat < bounds.north
)
  throw new Error("OSM 원본이 표시할 지도 범위를 모두 포함해야 합니다.");
const width = 1520;
const height = 1190;
const nodes = new Map();
for (const element of source.elements) {
  if (element.type === "node") nodes.set(element.id, element);
}
const campusIds = new Set();
for (const element of source.elements) {
  if (
    element.type === "relation" &&
    element.tags &&
    element.tags.name === "숭실대학교"
  ) {
    for (const member of element.members) {
      if (member.type === "way" && member.role === "outer")
        campusIds.add(member.ref);
    }
  }
}
function project(coordinates) {
  return [
    ((coordinates[0] - bounds.west) / (bounds.east - bounds.west)) * width,
    ((bounds.north - coordinates[1]) / (bounds.north - bounds.south)) * height,
  ];
}
function classify(element) {
  const tags = element.tags || {};
  if (campusIds.has(element.id)) return "campus";
  if (tags.building) return "building";
  if (tags.natural === "wood" || tags.landuse === "forest") return "forest";
  if (tags.landuse === "grass" || ["park", "garden"].includes(tags.leisure))
    return "green";
  if (tags.leisure === "pitch")
    return tags.sport === "soccer" ? "pitch" : "sports";
  if (tags.highway && tags.area === "yes") return "plaza";
  if (tags.highway && !["construction", "proposed"].includes(tags.highway))
    return "road";
  if (tags.amenity === "parking") return "parking";
  if (tags.amenity === "fountain") return "water";
  return null;
}
const features = [];
// 역과 출입구는 면이 아닌 점 좌표이므로 배경과 별도 이름 레이어에서 사용합니다.
for (const node of nodes.values()) {
  const tags = node.tags || {};
  const kind =
    tags.railway === "subway_entrance"
      ? "subway-entrance"
      : tags.railway === "station" && tags.station === "subway"
        ? "subway-station"
        : null;
  if (
    !kind ||
    node.lon < bounds.west ||
    node.lon > bounds.east ||
    node.lat < bounds.south ||
    node.lat > bounds.north
  )
    continue;
  features.push({
    type: "Feature",
    id: "node/" + node.id,
    properties: {
      kind,
      name: tags.name || tags.description || "",
      ref: tags.ref || "",
    },
    geometry: { type: "Point", coordinates: [node.lon, node.lat] },
  });
}
for (const element of source.elements) {
  if (element.type !== "way") continue;
  const kind = classify(element);
  if (!kind) continue;
  const points = element.nodes.map(function (id) {
    return nodes.get(id);
  });
  if (
    points.some(function (point) {
      return !point;
    })
  )
    continue;
  const coordinates = points.map(function (point) {
    return [point.lon, point.lat];
  });
  const projected = coordinates.map(project);
  if (
    Math.max(...projected.map((p) => p[0])) < 0 ||
    Math.min(...projected.map((p) => p[0])) > width ||
    Math.max(...projected.map((p) => p[1])) < 0 ||
    Math.min(...projected.map((p) => p[1])) > height
  )
    continue;
  const tags = element.tags || {};
  const closed = element.nodes[0] === element.nodes[element.nodes.length - 1];
  if (kind !== "road" && !closed) continue;
  features.push({
    type: "Feature",
    id: "way/" + element.id,
    properties: {
      kind,
      name: tags.name || "",
      unit: tags["addr:unit"] || "",
      highway: tags.highway || "",
      campusBuilding:
        tags.building === "university" || tags.building === "dormitory",
    },
    geometry: {
      type: closed && kind !== "road" ? "Polygon" : "LineString",
      coordinates: closed && kind !== "road" ? [coordinates] : coordinates,
    },
  });
}
const collection = {
  type: "FeatureCollection",
  metadata: {
    attribution: "© OpenStreetMap contributors",
    license: "ODbL-1.0",
    licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
    sourceUrl:
      "https://api.openstreetmap.org/api/0.6/map.json?bbox=" +
      [
        source.bounds.minlon,
        source.bounds.minlat,
        source.bounds.maxlon,
        source.bounds.maxlat,
      ].join(","),
    retrievedAt: "2026-10-12",
    coordinateVersion: "flat-campus-v2",
    bounds,
    width,
    height,
  },
  features,
};
fs.writeFileSync(
  path.join(root, "assets/soongsil-flat.geojson"),
  JSON.stringify(collection) + "\n",
);
fs.writeFileSync(
  path.join(root, "js/campus-geography.js"),
  "// 생성된 공개 지도 데이터입니다. ODbL-1.0, 출처: assets/soongsil-flat.geojson\nvar SPLACE_GEOGRAPHY = " +
    JSON.stringify(collection) +
    ";\n",
);
function escape(value) {
  return value.replace(/[&<>\"]/g, function (character) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[character];
  });
}
function polygon(feature) {
  return feature.geometry.coordinates[0]
    .map(function (point) {
      return project(point)
        .map((n) => n.toFixed(2))
        .join(",");
    })
    .join(" ");
}
function line(feature) {
  return feature.geometry.coordinates
    .map(function (point) {
      return project(point)
        .map((n) => n.toFixed(2))
        .join(",");
    })
    .join(" ");
}
const fills = {
  campus: "#f7f9f7",
  forest: "#d1e2c9",
  green: "#dbe9d3",
  sports: "#d7ddd5",
  pitch: "#bfd5b3",
  plaza: "#eaf0ed",
  parking: "#edf1f2",
  water: "#c6e0e8",
};
const svg = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="1520" height="1190" viewBox="0 0 1520 1190">',
  "<title>숭실대학교 평면 캠퍼스 지도</title><desc>Map data © OpenStreetMap contributors, ODbL-1.0. North up.</desc>",
  '<rect width="1520" height="1190" fill="#eff2f3"/>',
];
for (const kind of [
  "forest",
  "campus",
  "green",
  "sports",
  "pitch",
  "plaza",
  "parking",
  "water",
]) {
  for (const feature of features.filter((f) => f.properties.kind === kind)) {
    svg.push(
      '<polygon points="' +
        polygon(feature) +
        '" fill="' +
        fills[kind] +
        '" stroke="' +
        (kind === "campus" ? "#d8e0da" : "#cbd8ce") +
        '" stroke-width="1.4"/>',
    );
  }
}
for (const feature of features.filter((f) => f.properties.kind === "road")) {
  const type = feature.properties.highway;
  const size =
    type === "primary"
      ? 27
      : type === "residential"
        ? 16
        : type === "service"
          ? 11
          : type === "pedestrian"
            ? 10
            : 5;
  const points = line(feature);
  svg.push(
    '<polyline points="' +
      points +
      '" fill="none" stroke="#d8dedf" stroke-width="' +
      (size + 2) +
      '" stroke-linecap="round" stroke-linejoin="round"/>',
  );
  svg.push(
    '<polyline points="' +
      points +
      '" fill="none" stroke="#ffffff" stroke-width="' +
      size +
      '" stroke-linecap="round" stroke-linejoin="round"/>',
  );
}
for (const feature of features.filter(
  (f) => f.properties.kind === "building",
)) {
  svg.push(
    '<polygon points="' +
      polygon(feature) +
      '" fill="' +
      (feature.properties.campusBuilding ? "#dde5e8" : "#e4e9ec") +
      '" stroke="#bdcbd1" stroke-width="1.6"><title>' +
      escape(feature.properties.name) +
      "</title></polygon>",
  );
}
for (const feature of features.filter((f) => f.properties.kind === "pitch")) {
  const points = feature.geometry.coordinates[0].map(project);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs) + 15;
  const y = Math.min(...ys) + 15;
  const w = Math.max(...xs) - x - 15;
  const h = Math.max(...ys) - y - 15;
  svg.push(
    '<g fill="none" stroke="#f5faf1" stroke-width="2"><rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '"/><path d="M' +
      (x + w / 2) +
      "," +
      y +
      "v" +
      h +
      '"/><circle cx="' +
      (x + w / 2) +
      '" cy="' +
      (y + h / 2) +
      '" r="24"/></g>',
  );
}
svg.push("</svg>");
fs.writeFileSync(
  path.join(root, "assets/soongsil-flat-source.svg"),
  svg.join("\n") + "\n",
);
console.log(
  "Generated flat campus map: " +
    features.length +
    " features, " +
    features.filter((f) => f.properties.kind === "building").length +
    " building outlines.",
);
