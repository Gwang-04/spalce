document.addEventListener("DOMContentLoaded", async function () {
  if (!(await requireLogin())) return;
  var building = getRequestedBuilding();
  var pixel = getRequestedPixel();
  var requestedFloor = getQueryParam("floor");
  var requestedRoom = getQueryParam("room");
  if (
    (requestedFloor &&
      !getSpaceFloor(building ? building.id : null, requestedFloor)) ||
    (requestedRoom &&
      !getSpaceRoom(
        building ? building.id : null,
        requestedFloor,
        requestedRoom,
      ))
  ) {
    showNotice(
      "이 주소의 층 또는 호실을 확인할 수 없습니다. 건물의 층 도면을 확인해 주세요.",
    );
  }
  function updateFloorEntry(nextBuilding) {
    var link = document.getElementById("openFloorEditor");
    var floor =
      nextBuilding && building && nextBuilding.id === building.id
        ? getSpaceFloor(building.id, requestedFloor)
        : null;
    var room = floor
      ? getSpaceRoom(nextBuilding.id, floor.id, requestedRoom)
      : null;
    link.href =
      floor && floor.layout
        ? makeFloorUrl(nextBuilding.id, floor.id, room ? room.id : null)
        : makeFloorEntryUrl(nextBuilding ? nextBuilding.id : null);
    link.textContent = nextBuilding
      ? nextBuilding.name + " 층 도면에 색칠"
      : "건물 층 도면 선택";
  }
  updateFloorEntry(building);
  renderBreadcrumbs([
    { name: "캠퍼스 지도", url: "index.html" },
    { name: "캠퍼스 픽셀 색칠" },
  ]);
  document.getElementById("canvasDepartment").textContent =
    getLoginUser().departmentName;
  function renderSummary() {
    var stats = getCanvasStats();
    document.getElementById("canvasClaimed").textContent =
      formatNumber(stats.claimed) + " / " + formatNumber(stats.capacity) + "칸";
    renderRanking("canvasRanking", stats);
  }
  mountCampusMap({
    building: building,
    pixel: pixel,
    allowEditor: true,
    onBuildingSelect: function (nextBuilding) {
      updateFloorEntry(nextBuilding);
      document.getElementById("canvasFocusName").textContent = nextBuilding
        ? nextBuilding.name + " 영역"
        : "숭실대학교 전체";
    },
    onSnapshotChange: renderSummary,
  });
  renderSummary();
});
