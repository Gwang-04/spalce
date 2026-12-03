var sharedFloorRecords = null;
var floorSummaryWatchStarted = false;
var floorSummaryStatus = "실내 점유율을 불러오고 있어요.";

function watchSharedFloorSummary() {
  if (floorSummaryWatchStarted) return;
  floorSummaryWatchStarted = true;
  var client = window.SPLACE_FIREBASE;
  client.watchWhilePageOpen(function () {
    return client.subscribeAllFloorPixels(
      function (records, online) {
        if (online) sharedFloorRecords = records;
        floorSummaryStatus = online
          ? "Firestore에 저장된 층 도면 픽셀 기준"
          : "Firebase 연결을 확인하고 있어요.";
        refreshFloorGameSummaries();
      },
      function () {
        floorSummaryStatus =
          "실내 점유율을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.";
        refreshFloorGameSummaries();
      },
    );
  });
}

function renderFloorGameSummary(targetId, buildingId) {
  var target = document.getElementById(targetId);
  if (!target) return;
  target.dataset.building = buildingId || "";
  var existing = target.querySelectorAll("details");
  var showRanks = existing[0] && existing[0].open;
  var showGroups = existing[1] ? existing[1].open : true;
  var remote = !!window.SPLACE_FIREBASE;
  target.replaceChildren(createUIElement("h2", "", "실내 층 점유 현황"));
  if (remote && sharedFloorRecords === null) {
    delete target.dataset.claimed;
    delete target.dataset.capacity;
    target.appendChild(createUIElement("p", "muted", floorSummaryStatus));
    watchSharedFloorSummary();
    return;
  }
  var summary = getFloorGameSummary(
    buildingId,
    remote ? sharedFloorRecords : undefined,
  );
  var stats = summary.stats;
  target.dataset.claimed = stats.claimed;
  target.dataset.capacity = stats.capacity;
  if (!summary.floorCount) {
    target.appendChild(
      createUIElement(
        "p",
        "muted",
        "색칠할 수 있는 층 도면을 준비하고 있어요.",
      ),
    );
    return;
  }
  var amount = createUIElement("p", "room-game-amount");
  amount.append(
    createUIElement("strong", "", formatNumber(stats.claimed) + " px"),
    createUIElement(
      "span",
      "small muted",
      " / " +
        formatNumber(stats.capacity) +
        "칸 · " +
        summary.floorCount +
        "개 층",
    ),
  );
  target.appendChild(amount);
  target.appendChild(createOccupancyBar(stats));
  if (summary.unreadable)
    target.appendChild(
      createUIElement("p", "notice", "일부 층 저장 자료를 읽을 수 없어요."),
    );

  var ranks = createUIElement("details", "room-game-details");
  ranks.open = !!showRanks;
  ranks.appendChild(createUIElement("summary", "", "학과별 점유율 보기"));
  var list = createUIElement("div", "rank-list");
  list.id = targetId + "Ranking";
  ranks.appendChild(list);
  target.appendChild(ranks);
  renderRanking(list.id, stats);

  var groups = createUIElement("details", "room-game-details");
  groups.open = showGroups;
  groups.appendChild(
    createUIElement("summary", "", buildingId ? "층별 현황" : "건물별 현황"),
  );
  var links = createUIElement("div", "room-game-groups");
  summary.groups.forEach(function (group) {
    var link = createUIElement("a", "room-game-group");
    link.href = group.href;
    link.append(
      createUIElement("strong", "", group.name),
      createUIElement(
        "span",
        "small muted",
        getWinnerName(getWinner(group.stats.occupancy), true) +
          " · " +
          formatNumber(group.stats.claimed) +
          " px",
      ),
    );
    links.appendChild(link);
  });
  groups.appendChild(links);
  target.appendChild(groups);
  target.appendChild(
    createUIElement(
      "p",
      "room-game-note",
      remote ? floorSummaryStatus : "이 브라우저에 저장된 층 도면 픽셀 기준",
    ),
  );
}

function refreshFloorGameSummaries() {
  if (!getLoginUser()) return;
  document
    .querySelectorAll("[data-floor-summary]:not([hidden])")
    .forEach(function (target) {
      renderFloorGameSummary(target.id, target.dataset.building);
    });
}
window.addEventListener("pageshow", function (event) {
  if (event.persisted) refreshFloorGameSummaries();
});
window.addEventListener("storage", function (event) {
  if (
    !window.SPLACE_FIREBASE &&
    (event.key === null || event.key === SPLACE_FLOOR_KEY)
  )
    refreshFloorGameSummaries();
});
