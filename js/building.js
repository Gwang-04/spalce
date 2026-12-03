document.addEventListener("DOMContentLoaded", async function () {
  if (!(await requireLogin())) return;
  var building = getRequestedBuilding();
  if (!getQueryParam("building"))
    building =
      getBuildingById(readSavedText("splaceSelectedBuilding")) ||
      SPLACE_DATA.buildings[0];
  var select = document.getElementById("buildingSelect");
  var all = document.createElement("option");
  all.value = "";
  all.textContent = "전체 캠퍼스";
  select.appendChild(all);
  for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
    var option = document.createElement("option");
    option.value = SPLACE_DATA.buildings[i].id;
    option.textContent = SPLACE_DATA.buildings[i].name;
    select.appendChild(option);
  }
  function renderBuilding(nextBuilding) {
    building = nextBuilding;
    renderFloorGameSummary("buildingFloorGame", building ? building.id : null);
    var name = building ? building.name : "전체 캠퍼스";
    var stats = getCanvasStats(building ? building.id : null);
    document.title = name + " 영역 | Splace";
    document.getElementById("buildingName").textContent = name;
    document.getElementById("buildingDescription").textContent = building
      ? building.description
      : "숭실대학교 공유 캔버스";
    select.value = building ? building.id : "";
    var spaceBuilding = building ? getSpaceBuildingById(building.id) : null;
    document.getElementById("buildingFloors").hidden = !building;
    var floorList = document.getElementById("buildingFloorList");
    floorList.replaceChildren();
    if (spaceBuilding) {
      for (
        var floorIndex = 0;
        floorIndex < spaceBuilding.floors.length;
        floorIndex++
      ) {
        var floor = spaceBuilding.floors[floorIndex];
        if (!floor.layout) continue;
        var floorLink = createUIElement("a", "building-floor-link");
        floorLink.href = makeFloorUrl(building.id, floor.id);
        var floorName = document.createElement("strong");
        floorName.textContent = floor.name;
        var roomCount = document.createElement("span");
        roomCount.textContent = floor.rooms.length + "개 호실";
        var icon = document.createElement("img");
        icon.src = "assets/icons/external-link.svg";
        icon.alt = "";
        floorLink.append(floorName, roomCount, icon);
        floorList.appendChild(floorLink);
      }
    }
    if (building && !floorList.childElementCount) {
      var pending = createUIElement(
        "p",
        "building-floor-note",
        "이 건물의 층별 구조도를 준비 중입니다.",
      );
      floorList.appendChild(pending);
    }
    renderBreadcrumbs([
      { name: "캠퍼스 지도", url: "index.html" },
      { name: name + " 영역" },
    ]);
    var territory = building
      ? building.territory
      : {
          x: 0,
          y: 0,
          width: SPLACE_DATA.canvas.columns,
          height: SPLACE_DATA.canvas.rows,
        };
    document.getElementById("territoryOrigin").textContent =
      "X " + territory.x + " · Y " + territory.y;
    document.getElementById("territorySize").textContent =
      territory.width + " × " + territory.height;
    document.getElementById("territoryBoundary").textContent = building
      ? "공개 지도 건물 윤곽 · 칸 중심"
      : "지도 전체 격자 · 건물 외 칸도 포함";
    var winner = getWinner(stats.occupancy);
    document.getElementById("buildingWinner").textContent =
      getWinnerName(winner) + " · " + formatPercent(winner.percent);
    document
      .getElementById("buildingOccupancy")
      .replaceChildren(createOccupancyBar(stats));
    renderStats(
      "buildingStats",
      stats,
      "집계 대상",
      building ? "건물 영역" : "전체 캠퍼스",
    );
    renderRanking("buildingRanking", stats);
    renderLegend("buildingLegend");
    var paintLink = document.getElementById("buildingCanvasLink");
    paintLink.href = makeFloorEntryUrl(building ? building.id : null);
    paintLink.textContent = building
      ? "층 도면에서 색칠하기"
      : "건물 선택하고 색칠하기";
    var naver = document.getElementById("buildingNaverMap");
    naver.href = makeNaverMapUrl(
      building ? building.naverSearch : SPLACE_DATA.campusMap.naverSearch,
    );
    naver.setAttribute("aria-label", name + " 네이버 지도 (새 탭)");
  }
  var mapController = mountCampusMap({
    building: building,
    getBuildingEntranceFloor: getBuildingEntranceFloor,
    onBuildingSelect: function (nextBuilding) {
      renderBuilding(nextBuilding);
      history.replaceState(
        null,
        "",
        nextBuilding
          ? makePlaceUrl("building.html", nextBuilding.id)
          : "building.html?building=all",
      );
    },
    onSnapshotChange: function () {
      renderBuilding(building);
    },
  });
  renderBuilding(building);
  select.addEventListener("change", function () {
    if (this.value) mapController.focusBuilding(getBuildingById(this.value));
    else mapController.reset();
  });
});
