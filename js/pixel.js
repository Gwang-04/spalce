document.addEventListener("DOMContentLoaded", function () {
  if (!requireLogin()) return;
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
      "이 주소의 호실을 확인할 수 없습니다. 위 버튼으로 구조도에서 호실을 다시 선택해 주세요.",
    );
  }
  function updateRoomEntry(nextBuilding) {
    var link = document.getElementById("openRoomEditor");
    var floor =
      nextBuilding && building && nextBuilding.id === building.id
        ? getSpaceFloor(building.id, requestedFloor)
        : null;
    var room = floor
      ? getSpaceRoom(nextBuilding.id, floor.id, requestedRoom)
      : null;
    if (room) {
      link.href = makeRoomUrl(nextBuilding.id, floor.id, room.id);
      link.textContent = room.name + " 색칠하러 가기";
    } else {
      link.href =
        floor && floor.layout
          ? makeFloorUrl(nextBuilding.id, floor.id)
          : makeRoomEntryUrl(nextBuilding ? nextBuilding.id : null);
      link.textContent = nextBuilding
        ? nextBuilding.name + " 호실 보기"
        : "건물 안 호실 선택";
    }
  }
  updateRoomEntry(building);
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
      updateRoomEntry(nextBuilding);
      document.getElementById("canvasFocusName").textContent = nextBuilding
        ? nextBuilding.name + " 영역"
        : "숭실대학교 전체";
    },
    onSnapshotChange: renderSummary,
  });
  renderSummary();
});
