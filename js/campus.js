document.addEventListener("DOMContentLoaded", async function () {
  if (!(await requireLogin())) return;
  var user = getLoginUser();
  var selectedBuilding = getRequestedBuilding();
  var search = document.getElementById("buildingSearch");
  var filter = document.getElementById("buildingFilter");
  document.getElementById("campusNaverMap").href = makeNaverMapUrl(
    SPLACE_DATA.campusMap.naverSearch,
  );

  function updateSelectedRegion(building) {
    selectedBuilding = building;
    renderFloorGameSummary("campusFloorGame", building ? building.id : null);
    var stats = getCanvasStats(building ? building.id : null);
    var winner = getWinner(stats.occupancy);
    document.getElementById("selectedRegionName").textContent = building
      ? building.name
      : "전체 캠퍼스";
    document.getElementById("selectedRegionLeader").textContent =
      getWinnerName(winner) + " · " + formatPercent(winner.percent);
    document.getElementById("selectedRegionCapacity").textContent =
      formatNumber(stats.capacity) + "칸";
    document.getElementById("selectedRegionMine").textContent = formatPercent(
      stats.occupancy[user.departmentId],
    );
    document
      .getElementById("selectedRegionOccupancy")
      .replaceChildren(createOccupancyBar(stats));
    var details = document.getElementById("selectedRegionDetails");
    details.hidden = !building;
    if (building) details.href = makePlaceUrl("building.html", building.id);
    var entrance = building ? getBuildingEntranceFloor(building.id) : null;
    var floorPlan = document.getElementById("selectedFloorPlan");
    floorPlan.hidden = !entrance;
    if (entrance) floorPlan.href = makeFloorUrl(building.id, entrance.id);
    var paintLink = document.getElementById("openCanvas");
    paintLink.href = makeCanvasUrl(building ? building.id : null);
    paintLink.textContent = "전체 지도에서 색칠하기";
  }
  function renderBuildings() {
    var target = document.getElementById("mapBuildingSummary");
    target.replaceChildren();
    var query = search.value.trim().toLowerCase();
    var count = 0;
    for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
      var building = SPLACE_DATA.buildings[i];
      var stats = getCanvasStats(building.id);
      var winner = getWinner(stats.occupancy);
      var mine = winner.departments.some(function (department) {
        return department.id === user.departmentId;
      });
      if (
        building.name.toLowerCase().indexOf(query) === -1 ||
        (filter.value === "mine" && !mine)
      )
        continue;
      count++;
      var card = createUIElement("article", "map-summary-card");
      card.style.setProperty(
        "--winner-color",
        winner.department ? winner.department.color : "#7c8490",
      );
      var link = createUIElement("a", "building-card-link");
      link.href = makePlaceUrl("building.html", building.id);
      var heading = createUIElement("div", "building-card-heading");
      var number = createUIElement("span", "building-code", building.code);
      var name = document.createElement("strong");
      name.textContent = building.name;
      heading.append(number, name);
      var leader = createUIElement("span", "building-leader");
      leader.textContent =
        getWinnerName(winner, true) + " · " + formatPercent(winner.percent);
      var meta = createUIElement("span", "small muted");
      meta.textContent =
        formatNumber(stats.claimed) +
        " / " +
        formatNumber(stats.capacity) +
        "칸 점유";
      link.append(heading, leader, createOccupancyBar(stats), meta);
      var actions = createUIElement("div", "building-card-actions");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "map-focus-button";
      button.title = "지도에서 찾기";
      button.setAttribute("aria-label", building.name + " 지도에서 찾기");
      button.setAttribute("data-building-id", building.id);
      button.innerHTML = '<img src="assets/icons/zoom-in.svg" alt="">';
      button.addEventListener("click", function () {
        mapController.focusBuilding(
          getBuildingById(this.getAttribute("data-building-id")),
        );
      });
      var naver = createUIElement("a", "naver-map-link");
      naver.href = makeNaverMapUrl(building.naverSearch);
      naver.target = "_blank";
      naver.rel = "noopener noreferrer";
      naver.setAttribute("aria-label", building.name + " 네이버 지도 (새 탭)");
      naver.innerHTML =
        '네이버 지도<img src="assets/icons/external-link.svg" alt="">';
      actions.append(button, naver);
      var entrance = getBuildingEntranceFloor(building.id);
      if (entrance) {
        var floorLink = createUIElement("a", "text-link small");
        floorLink.href = makeFloorUrl(building.id, entrance.id);
        floorLink.textContent = entrance.name + " 구조도";
        actions.insertBefore(floorLink, naver);
      }
      card.append(link, actions);
      target.appendChild(card);
    }
    document.getElementById("buildingCount").textContent = count + "개 영역";
    document.getElementById("buildingEmpty").hidden = count !== 0;
  }
  function renderSummary() {
    var stats = getCanvasStats();
    renderStats(
      "campusStats",
      stats,
      "건물 영역",
      SPLACE_DATA.buildings.length + "개",
    );
    renderRanking("campusRanking", stats);
    renderLegend("campusLegend");
    var winner = getWinner(stats.occupancy);
    document.getElementById("campusLeader").textContent =
      "현재 우세 · " +
      getWinnerName(winner, true) +
      " " +
      formatPercent(winner.percent);
    updateSelectedRegion(selectedBuilding);
    renderBuildings();
  }
  var mapController = mountCampusMap({
    building: selectedBuilding,
    getBuildingEntranceFloor: getBuildingEntranceFloor,
    onBuildingSelect: updateSelectedRegion,
    onPixelSelect: function (pixel) {
      document.getElementById("selectedPixelLink").href = makeCanvasUrl(
        pixel && getBuildingAt(pixel.x, pixel.y)
          ? getBuildingAt(pixel.x, pixel.y).id
          : null,
        pixel,
      );
    },
    onSnapshotChange: renderSummary,
  });
  renderSummary();
  search.addEventListener("input", renderBuildings);
  filter.addEventListener("change", renderBuildings);
  document
    .getElementById("resetBuildingSearch")
    .addEventListener("click", function () {
      search.value = "";
      filter.value = "all";
      renderBuildings();
      search.focus();
    });
});
