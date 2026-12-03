document.addEventListener("DOMContentLoaded", async function () {
  if (!(await requireLogin())) return;
  var user = getLoginUser();
  var scope = document.getElementById("rankingScope");
  var sort = document.getElementById("rankingSort");
  for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
    var option = document.createElement("option");
    option.value = SPLACE_DATA.buildings[i].id;
    option.textContent = SPLACE_DATA.buildings[i].name;
    scope.appendChild(option);
  }
  var requested = getQueryParam("building");
  if (requested === "common" || getBuildingById(requested))
    scope.value = requested;
  else if (requested && requested !== "all")
    showNotice("존재하지 않는 영역입니다. 전체 캠퍼스 순위를 표시합니다.");

  function renderTable() {
    var rows = [];
    for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
      var building = SPLACE_DATA.buildings[i];
      rows.push({
        id: building.id,
        name: building.name,
        stats: getCanvasStats(building.id),
      });
    }
    rows.push({
      id: "common",
      name: "캠퍼스 공용 영역",
      stats: getCanvasStats("common"),
    });
    rows.sort(function (a, b) {
      if (sort.value === "mine")
        return (
          b.stats.occupancy[user.departmentId] -
          a.stats.occupancy[user.departmentId]
        );
      if (sort.value === "name") return a.name.localeCompare(b.name, "ko");
      return b.stats.claimed - a.stats.claimed;
    });
    var target = document.getElementById("territoryTableBody");
    target.replaceChildren();
    for (var j = 0; j < rows.length; j++) {
      var entry = rows[j];
      var row = document.createElement("tr");
      row.setAttribute("data-region", entry.id);
      var nameCell = document.createElement("th");
      nameCell.scope = "row";
      var link = createUIElement("a", "text-link");
      link.href =
        entry.id === "common"
          ? "index.html"
          : makePlaceUrl("building.html", entry.id);
      link.textContent = entry.name;
      nameCell.appendChild(link);
      var leader = document.createElement("td");
      var winner = getWinner(entry.stats.occupancy);
      leader.textContent =
        getWinnerName(winner, true) + " " + formatPercent(winner.percent);
      var claimed = document.createElement("td");
      claimed.textContent =
        formatNumber(entry.stats.claimed) +
        " / " +
        formatNumber(entry.stats.capacity);
      var mine = document.createElement("td");
      mine.textContent = formatPercent(
        entry.stats.occupancy[user.departmentId],
      );
      var bar = document.createElement("td");
      bar.appendChild(createOccupancyBar(entry.stats));
      row.append(nameCell, leader, claimed, mine, bar);
      target.appendChild(row);
    }
  }
  function renderScope() {
    var floorPanel = document.getElementById("rankingFloorGame");
    floorPanel.hidden = scope.value === "common";
    if (!floorPanel.hidden)
      renderFloorGameSummary("rankingFloorGame", scope.value || null);
    var stats = getCanvasStats(scope.value || null);
    var name = scope.options[scope.selectedIndex].textContent;
    document.getElementById("rankingTitle").textContent = name + " 순위";
    renderStats("rankingStats", stats, "집계 영역", name);
    renderRanking("departmentRanking", stats);
    var summary = document.getElementById("rankingPixelSummary");
    summary.replaceChildren();
    var label = document.createElement("span");
    label.textContent = "점유 비율 · 100칸 요약";
    summary.append(label, createOccupancyPixels(stats));
    history.replaceState(
      null,
      "",
      scope.value ? makePlaceUrl("ranking.html", scope.value) : "ranking.html",
    );
  }
  renderLegend("rankingLegend");
  renderScope();
  renderTable();
  scope.addEventListener("change", renderScope);
  sort.addEventListener("change", renderTable);
  document.addEventListener("splace:pixels-changed", function () {
    renderScope();
    renderTable();
  });
});
