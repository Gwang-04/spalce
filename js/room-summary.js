// 호실 저장 데이터의 읽기 전용 UI. 데이터 검증과 합산은 room-state.js에서 합니다.
function renderRoomGameSummary(targetId, buildingId, floorId, roomId) {
  var target = document.getElementById(targetId);
  if (!target) return;
  target.dataset.building = buildingId || "";
  target.dataset.floor = floorId || "";
  target.dataset.room = roomId || "";
  var openDetails = [];
  target.querySelectorAll("details").forEach(function (details) {
    openDetails.push(details.open);
  });
  target.replaceChildren();
  var summary = getRoomGameSummary(buildingId, floorId, roomId);
  if (!summary) {
    target.appendChild(
      createUIElement("p", "muted", "등록된 공간을 선택해 주세요."),
    );
    return;
  }
  target.dataset.claimed = summary.stats.claimed;
  target.dataset.capacity = summary.stats.capacity;
  var room = roomId ? getSpaceRoom(buildingId, floorId, roomId) : null;
  var name = "전체 건물";
  if (buildingId) name = getSpaceBuildingById(buildingId).name;
  if (floorId) name += " " + getSpaceFloor(buildingId, floorId).name;
  if (room) name = room.name;
  var heading = createUIElement("div", "section-heading");
  heading.appendChild(
    createUIElement("h2", "", room ? name + " 픽셀 작품" : "실내 호실 게임"),
  );
  target.append(
    heading,
    createUIElement("p", "small muted", name + " · 이 브라우저의 저장 결과"),
  );
  if (summary.snapshot) {
    var preview = document.createElement("canvas");
    preview.className = "room-saved-preview";
    preview.width = 200;
    preview.height = 200;
    preview.setAttribute("role", "img");
    preview.setAttribute("aria-label", name + "에 저장된 픽셀 작품 미리보기");
    var paint = preview.getContext("2d");
    paint.fillStyle = "#ffffff";
    paint.fillRect(0, 0, preview.width, preview.height);
    summary.snapshot.pixels.forEach(function (pixel) {
      paint.fillStyle = pixel.color;
      paint.fillRect(pixel.x * 5, pixel.y * 5, 5, 5);
    });
    target.appendChild(preview);
  }
  var amount = createUIElement("p", "room-game-amount");
  amount.appendChild(
    createUIElement("strong", "", formatNumber(summary.stats.claimed) + " px"),
  );
  amount.appendChild(
    document.createTextNode(
      " / " +
        formatNumber(summary.stats.capacity) +
        "칸 · " +
        summary.roomCount +
        "개 호실",
    ),
  );
  var winner = getWinner(summary.stats.occupancy);
  target.append(amount, createOccupancyBar(summary.stats));
  target.appendChild(
    createUIElement(
      "p",
      "small muted",
      "우세 학과 · " +
        getWinnerName(winner) +
        " · " +
        winner.percent.toFixed(2) +
        "%",
    ),
  );
  if (!summary.stats.claimed) {
    target.appendChild(
      createUIElement(
        "p",
        "small muted",
        "아직 저장된 픽셀이 없어요. 호실에 들어가 첫 픽셀을 찍어보세요.",
      ),
    );
  }
  if (summary.unreadable) {
    var warning = createUIElement(
      "p",
      "notice",
      "호실 저장 자료 " +
        summary.unreadable +
        "개를 읽을 수 없어 해당 픽셀을 집계하지 못했습니다.",
    );
    warning.setAttribute("role", "status");
    target.appendChild(warning);
  }
  var ranks = createUIElement("details", "room-game-details");
  ranks.open = !!openDetails[0];
  ranks.appendChild(createUIElement("summary", "", "학과별 점유율 보기"));
  var rankList = createUIElement("div", "rank-list");
  rankList.id = targetId + "Ranking";
  ranks.appendChild(rankList);
  target.appendChild(ranks);
  renderRanking(rankList.id, summary.stats);
  if (!roomId) {
    var groups = createUIElement("details", "room-game-details");
    groups.open = openDetails.length > 1 ? openDetails[1] : !floorId;
    groups.appendChild(
      createUIElement(
        "summary",
        "",
        !buildingId ? "건물별 현황" : !floorId ? "층별 현황" : "호실별 현황",
      ),
    );
    var list = createUIElement("div", "room-game-groups");
    summary.groups.forEach(function (group) {
      var link = createUIElement("a", "room-game-group");
      link.href = group.roomId
        ? makeRoomUrl(group.buildingId, group.floorId, group.roomId)
        : group.floorId
          ? makeFloorUrl(group.buildingId, group.floorId)
          : makePlaceUrl("building.html", group.buildingId);
      link.appendChild(createUIElement("strong", "", group.name));
      var leader = getWinner(group.stats.occupancy);
      link.appendChild(
        createUIElement(
          "span",
          "small muted",
          getWinnerName(leader, true) +
            " · " +
            formatNumber(group.stats.claimed) +
            " px",
        ),
      );
      list.appendChild(link);
    });
    groups.appendChild(list);
    target.appendChild(groups);
  }
  target.appendChild(
    createUIElement(
      "p",
      "room-game-note",
      "호실당 40×40칸 기준 · 지도·도면의 예시 작품과 별도 집계",
    ),
  );
}

function refreshRoomGameSummaries() {
  if (!getLoginUser()) return;
  document.querySelectorAll("[data-room-summary]").forEach(function (target) {
    renderRoomGameSummary(
      target.id,
      target.dataset.building,
      target.dataset.floor,
      target.dataset.room,
    );
  });
}
// 뒤로 가기 캐시와 같은 사이트의 다른 탭에서 바뀐 저장 내용도 다시 읽습니다.
window.addEventListener("pageshow", refreshRoomGameSummaries);
window.addEventListener("storage", function (event) {
  if (event.key === null || event.key.indexOf("splaceRoom:") === 0)
    refreshRoomGameSummaries();
});
