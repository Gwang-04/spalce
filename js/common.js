var SPLACE_PAINT_COLORS = [
  "#FFFFFF",
  "#CBD5E1",
  "#64748B",
  "#111827",
  "#EF4444",
  "#F97316",
  "#FACC15",
  "#84CC16",
  "#22C55E",
  "#14B8A6",
  "#06B6D4",
  "#2563EB",
  "#6366F1",
  "#A855F7",
  "#EC4899",
  "#92400E",
];
var firebaseSigningOut = false;

function readSavedObject(key) {
  try {
    var text = localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch (error) {
    return null;
  }
}
function readSavedText(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}
function writeSavedObject(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    showNotice(
      "브라우저 저장 공간을 사용할 수 없습니다. 저장 설정을 확인해 주세요.",
    );
    return false;
  }
}
function getLoginUser() {
  if (window.SPLACE_FIREBASE_ENABLED) {
    return window.SPLACE_FIREBASE ? window.SPLACE_FIREBASE.getUser() : null;
  }
  var user = readSavedObject("splaceUser");
  if (
    !user ||
    typeof user.studentId !== "string" ||
    !/^\d{8}$/.test(user.studentId)
  )
    return null;
  var department = getDepartmentById(user.departmentId);
  if (!department) return null;
  // 학과 이름은 저장된 문자열 대신 데이터에서 가져옵니다.
  user.departmentName = department.name;
  return user;
}
async function getFirebaseClient() {
  var client = await window.SPLACE_FIREBASE_READY;
  if (!client) throw new Error("Firebase 연결을 확인해 주세요.");
  return client;
}
function redirectToLogin() {
  var target = location.pathname.split("/").pop() + location.search;
  location.replace("login.html?next=" + encodeURIComponent(target));
}
async function requireLogin() {
  if (window.SPLACE_FIREBASE_ENABLED) {
    try {
      var client = await getFirebaseClient();
      var user = await client.restoreSession();
      if (user) {
        updateHeaderUser();
        client.auth.onAuthStateChanged(function (account) {
          if (!firebaseSigningOut && (!account || account.uid !== user.uid))
            redirectToLogin();
        });
        return true;
      }
    } catch (error) {
      showNotice(
        "로그인 정보를 불러오지 못했습니다. 연결을 확인한 뒤 다시 열어 주세요.",
      );
      return false;
    }
  } else if (getLoginUser()) return true;
  redirectToLogin();
  return false;
}
function getQueryParam(name) {
  return new URLSearchParams(location.search).get(name);
}
function getLoginDestination() {
  var next = getQueryParam("next");
  // 로그인 이후에는 프로젝트 내부의 알려진 페이지만 열 수 있습니다.
  if (
    next &&
    /^(index|building|ranking|floor|pixel|room)\.html(\?[^#]*)?$/.test(next)
  )
    return next;
  return "index.html";
}
function makePlaceUrl(page, buildingId) {
  var params = new URLSearchParams();
  if (buildingId) params.set("building", buildingId);
  return page + (params.toString() ? "?" + params.toString() : "");
}
function makeFloorUrl(buildingId, floorId, roomId) {
  var params = new URLSearchParams();
  params.set("building", buildingId);
  params.set("floor", floorId);
  if (roomId) params.set("room", roomId);
  return "floor.html?" + params.toString();
}
function makeRoomUrl(buildingId, floorId, roomId) {
  var params = new URLSearchParams();
  params.set("building", buildingId);
  params.set("floor", floorId);
  params.set("room", roomId);
  return "room.html?" + params.toString();
}
// 건물에서 바로 색칠할 수 있는 첫 층을 엽니다.
function makeFloorEntryUrl(buildingId) {
  var floor = buildingId ? getBuildingEntranceFloor(buildingId) : null;
  return floor
    ? makeFloorUrl(buildingId, floor.id)
    : "index.html#buildingSearch";
}
function makeNaverMapUrl(searchText) {
  return "https://map.naver.com/p/search/" + encodeURIComponent(searchText);
}
function makeCanvasUrl(buildingId, pixel) {
  var params = new URLSearchParams();
  if (buildingId) params.set("building", buildingId);
  if (pixel) {
    params.set("x", pixel.x);
    params.set("y", pixel.y);
    params.set("map", SPLACE_DATA.canvas.coordinateVersion);
  }
  return "pixel.html" + (params.toString() ? "?" + params.toString() : "");
}
function getRequestedPixel() {
  var x = getQueryParam("x");
  var y = getQueryParam("y");
  if (x === null && y === null) return null;
  var version = getQueryParam("map");
  var canvas =
    version === SPLACE_CAMPUS_V2.coordinateVersion
      ? SPLACE_CAMPUS_V2
      : SPLACE_DATA.canvas;
  if (version !== canvas.coordinateVersion) {
    showNotice(
      "이전 지도 좌표입니다. 평면 지도에서 위치를 다시 선택해 주세요.",
    );
    return null;
  }
  if (
    !/^\d+$/.test(x || "") ||
    !/^\d+$/.test(y || "") ||
    Number(x) >= canvas.columns ||
    Number(y) >= canvas.rows
  ) {
    showNotice("픽셀 좌표가 올바르지 않습니다. 전체 캔버스를 표시합니다.");
    return null;
  }
  if (canvas === SPLACE_CAMPUS_V2) {
    var size = SPLACE_CAMPUS_SUBDIVISION;
    var middle = Math.floor(size / 2);
    return { x: Number(x) * size + middle, y: Number(y) * size + middle };
  }
  return { x: Number(x), y: Number(y) };
}
function renderPixelInspector(pixel) {
  var target = document.getElementById("pixelInspector");
  if (!target) return;
  target.hidden = !pixel;
  if (!pixel) return;
  var entry = getPixelAt(pixel.x, pixel.y);
  var building = getBuildingAt(pixel.x, pixel.y);
  document.getElementById("pixelCoordinates").textContent =
    "X " + pixel.x + " · Y " + pixel.y;
  document.getElementById("pixelRegionName").textContent = building
    ? building.name
    : "캠퍼스 공용 영역";
  var swatch = document.getElementById("pixelColorSwatch");
  swatch.style.backgroundColor = entry ? entry.color : "#dbe0e5";
  document.getElementById("pixelColorValue").textContent = entry
    ? entry.color.toUpperCase()
    : "미점령";
  document.getElementById("pixelOwnerName").textContent = entry
    ? getDepartmentById(entry.departmentId).name
    : "없음";
}
function createUIElement(tag, className, text) {
  var element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderHeader() {
  var header = document.querySelector(".site-header");
  if (!header) return;
  header.innerHTML = `
    <div class="header-inner">
      <a class="brand" href="index.html" aria-label="Splace 캠퍼스">
        <span class="brand-mark" aria-hidden="true">
          <span></span>
          <span></span>
          <span></span>
          <span></span>
        </span>
        <span>
          <strong>Splace</strong>
          <small>숭실대학교 픽셀 점령전</small>
        </span>
      </a>
      <nav class="header-nav" aria-label="주 메뉴">
        <a class="campus-nav" href="index.html">캠퍼스 지도</a>
        <a class="campus-nav" href="ranking.html">랭킹</a>
        <div id="userArea" class="user-area"></div>
      </nav>
    </div>
  `;
  if (header.dataset.campusLabel) {
    header.querySelector(".campus-nav").textContent =
      header.dataset.campusLabel;
  }
  header.querySelectorAll(".campus-nav").forEach(function (link) {
    if (link.getAttribute("href") === header.dataset.currentPage) {
      link.setAttribute("aria-current", "page");
    }
  });
}

function updateHeaderUser() {
  var area = document.getElementById("userArea");
  if (!area) return;
  area.replaceChildren();
  var user = getLoginUser();
  if (!user) return;
  var department = getDepartmentById(user.departmentId);
  var badge = createUIElement("span", "user-badge");
  badge.style.setProperty("--department-color", department.color);
  badge.textContent = department.shortName;
  badge.title = user.studentId + " · " + department.name;
  area.appendChild(badge);
  var button = document.createElement("button");
  button.type = "button";
  button.className = "text-button";
  button.textContent = "로그아웃";
  button.addEventListener("click", async function () {
    button.disabled = true;
    try {
      if (window.SPLACE_FIREBASE_ENABLED) {
        firebaseSigningOut = true;
        var client = await getFirebaseClient();
        await client.signOut();
      } else localStorage.removeItem("splaceUser");
      location.href = "login.html";
    } catch (error) {
      firebaseSigningOut = false;
      showNotice("로그아웃하지 못했습니다. 다시 시도해 주세요.");
      button.disabled = false;
    }
  });
  area.appendChild(button);
}
function showNotice(message) {
  var notice = document.getElementById("pageNotice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "pageNotice";
    notice.className = "notice";
    notice.setAttribute("role", "status");
    document.querySelector("main").prepend(notice);
  }
  notice.textContent = message;
  notice.hidden = false;
}
function formatPercent(value) {
  return value.toFixed(1) + "%";
}
function formatNumber(value) {
  return value.toLocaleString("ko-KR");
}
function getWinnerName(winner, shortName) {
  if (!winner.departments.length) return "미점령";
  if (winner.departments.length > 1) return "공동 우세";
  return shortName ? winner.department.shortName : winner.department.name;
}
function createOccupancyBar(stats) {
  var bar = createUIElement("div", "occupancy-bar");
  bar.setAttribute("role", "img");
  var descriptions = [];
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    var segment = document.createElement("span");
    segment.style.width = stats.occupancy[department.id] + "%";
    segment.style.backgroundColor = department.color;
    segment.title =
      department.name + " " + formatPercent(stats.occupancy[department.id]);
    descriptions.push(segment.title);
    bar.appendChild(segment);
  }
  descriptions.push(
    "미점령 " +
      formatPercent(
        stats.capacity ? (stats.unclaimed / stats.capacity) * 100 : 0,
      ),
  );
  bar.setAttribute("aria-label", descriptions.join(", "));
  return bar;
}
function createOccupancyPixels(stats) {
  var grid = createUIElement("div", "occupancy-pixels");
  grid.setAttribute("role", "img");
  var groups = [];
  var descriptions = [];
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    groups.push({
      id: department.id,
      color: department.color,
      pixels: stats.pixels[department.id],
    });
    descriptions.push(
      department.name + " " + formatPercent(stats.occupancy[department.id]),
    );
  }
  groups.push({ id: "unclaimed", color: "#dbe0e5", pixels: stats.unclaimed });
  descriptions.push(
    "미점령 " +
      formatPercent(
        stats.capacity ? (stats.unclaimed / stats.capacity) * 100 : 100,
      ),
  );
  grid.setAttribute(
    "aria-label",
    "점유 비율 100칸 요약. " + descriptions.join(", "),
  );

  // 소수 부분이 큰 학과부터 남는 칸을 배분해서 합계가 항상 100칸이 됩니다.
  var allocated = 0;
  for (var j = 0; j < groups.length; j++) {
    var percent = stats.capacity
      ? (groups[j].pixels / stats.capacity) * 100
      : groups[j].id === "unclaimed"
        ? 100
        : 0;
    groups[j].tiles = Math.floor(percent);
    groups[j].remainder = percent - groups[j].tiles;
    allocated += groups[j].tiles;
  }
  while (allocated < 100) {
    var largest = 0;
    for (var k = 1; k < groups.length; k++) {
      if (groups[k].remainder > groups[largest].remainder) largest = k;
    }
    groups[largest].tiles++;
    groups[largest].remainder = -1;
    allocated++;
  }
  for (var groupIndex = 0; groupIndex < groups.length; groupIndex++) {
    for (var tileIndex = 0; tileIndex < groups[groupIndex].tiles; tileIndex++) {
      var tile = document.createElement("span");
      tile.style.backgroundColor = groups[groupIndex].color;
      tile.setAttribute("data-department", groups[groupIndex].id);
      tile.setAttribute("aria-hidden", "true");
      grid.appendChild(tile);
    }
  }
  return grid;
}
function renderRanking(targetId, stats) {
  var target = document.getElementById(targetId);
  if (!target) return;
  target.replaceChildren();
  var ranking = getRanking(stats);
  var user = getLoginUser();
  var rank = 1;
  for (var i = 0; i < ranking.length; i++) {
    var entry = ranking[i];
    if (i > 0 && entry.pixels < ranking[i - 1].pixels) rank = i + 1;
    var row = createUIElement("div", "rank-row");
    if (user && entry.department.id === user.departmentId)
      row.classList.add("is-mine");
    var rankLabel = createUIElement(
      "span",
      "rank-number",
      entry.pixels > 0 ? rank : "-",
    );
    var content = createUIElement("div", "rank-content");
    var name = createUIElement("div", "rank-name");
    var swatch = createUIElement("span", "swatch");
    swatch.style.backgroundColor = entry.department.color;
    name.appendChild(swatch);
    name.appendChild(document.createTextNode(entry.department.name));
    if (user && entry.department.id === user.departmentId) {
      var mine = createUIElement("span", "mine-label", "내 학과");
      name.appendChild(mine);
    }
    var track = createUIElement("div", "rank-track");
    var fill = document.createElement("span");
    fill.style.width = entry.percent + "%";
    fill.style.backgroundColor = entry.department.color;
    track.appendChild(fill);
    content.append(name, track);
    var numbers = createUIElement("div", "rank-values");
    var percent = document.createElement("strong");
    percent.textContent = formatPercent(entry.percent);
    var count = document.createElement("span");
    count.textContent = formatNumber(entry.pixels) + " px";
    numbers.append(percent, count);
    row.append(rankLabel, content, numbers);
    target.appendChild(row);
  }
  var empty = createUIElement("div", "unclaimed-row");
  empty.textContent =
    "미점령 " +
    formatNumber(stats.unclaimed) +
    " px · " +
    formatPercent(
      stats.capacity ? (stats.unclaimed / stats.capacity) * 100 : 0,
    );
  target.appendChild(empty);
}
function renderLegend(targetId) {
  var target = document.getElementById(targetId);
  if (!target) return;
  target.replaceChildren();
  for (var i = 0; i < SPLACE_DATA.departments.length; i++) {
    var department = SPLACE_DATA.departments[i];
    var label = document.createElement("span");
    var swatch = createUIElement("span", "swatch");
    swatch.style.backgroundColor = department.color;
    label.append(swatch, document.createTextNode(department.shortName));
    target.appendChild(label);
  }
  var empty = document.createElement("span");
  empty.innerHTML = '<span class="swatch unclaimed-swatch"></span>미점령';
  target.appendChild(empty);
}
function renderStats(targetId, stats, firstLabel, firstValue) {
  var target = document.getElementById(targetId);
  var user = getLoginUser();
  if (!target || !user) return;
  var values = [
    { label: firstLabel, value: firstValue },
    { label: "전체 픽셀", value: formatNumber(stats.capacity) },
    { label: "점유된 픽셀", value: formatNumber(stats.claimed) },
    {
      label: "내 학과 점유율",
      value: formatPercent(stats.occupancy[user.departmentId]),
    },
  ];
  target.replaceChildren();
  for (var i = 0; i < values.length; i++) {
    var item = document.createElement("div");
    var label = document.createElement("span");
    label.textContent = values[i].label;
    var value = document.createElement("strong");
    value.textContent = values[i].value;
    item.append(label, value);
    target.appendChild(item);
  }
}
function renderBreadcrumbs(items) {
  var target = document.getElementById("breadcrumbs");
  if (!target) return;
  target.replaceChildren();
  for (var i = 0; i < items.length; i++) {
    var element = document.createElement(items[i].url ? "a" : "span");
    element.textContent = items[i].name;
    if (items[i].url) element.href = items[i].url;
    else element.setAttribute("aria-current", "page");
    target.appendChild(element);
  }
}
function selectBuilding(buildingId) {
  try {
    localStorage.setItem("splaceSelectedBuilding", buildingId);
  } catch (error) {
    showNotice("선택 정보는 현재 주소에 유지됩니다.");
  }
}
function getRequestedBuilding() {
  var id = getQueryParam("building");
  if (!id || id === "all") return null;
  var building = getBuildingById(id);
  if (!building)
    showNotice("존재하지 않는 건물입니다. 전체 캠퍼스를 표시합니다.");
  return building;
}
function updateDataTimestamp() {
  var times = document.querySelectorAll("[data-updated-at]");
  for (var i = 0; i < times.length; i++) {
    times[i].textContent = new Date(SPLACE_DATA.updatedAt).toLocaleString(
      "ko-KR",
    );
    times[i].dateTime = SPLACE_DATA.updatedAt;
  }
}
document.addEventListener("DOMContentLoaded", function () {
  renderHeader();
  updateHeaderUser();
  updateDataTimestamp();
});
document.addEventListener("splace:pixels-changed", updateDataTimestamp);
