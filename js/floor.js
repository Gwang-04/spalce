// 층 구조도와 색칠 도구를 연결합니다. 저장과 실내 경계 판정은 floor-state.js에서 맡습니다.
document.addEventListener("DOMContentLoaded", async function () {
  if (!(await requireLogin())) return;
  var buildingId = getQueryParam("building") || "info";
  var entrance = getBuildingEntranceFloor(buildingId);
  var floorId = getQueryParam("floor") || (entrance ? entrance.id : "1");
  var building = getBuildingById(buildingId);
  var floor = getSpaceFloor(buildingId, floorId);
  var back = document.getElementById("backToBuilding");
  back.href = building
    ? makePlaceUrl("building.html", building.id)
    : "index.html";
  if (!floor) {
    document.getElementById("floorTitle").textContent = building
      ? building.name + " · 층별 구조도"
      : "층별 구조도";
    document.getElementById("floorEmpty").hidden = false;
    if (entrance) {
      var emptyLink = document.getElementById("floorEmptyLink");
      emptyLink.href = makeFloorUrl(buildingId, entrance.id);
      emptyLink.textContent = building.name + " " + entrance.name;
      emptyLink.hidden = false;
    }
    renderBreadcrumbs([
      { name: "캠퍼스 지도", url: "index.html" },
      { name: "층별 구조도" },
    ]);
    return;
  }
  document.getElementById("floorTitle").textContent =
    building.name + " · " + floor.name;
  document.title = building.name + " " + floor.name + " 도면 | Splace";
  renderBreadcrumbs([
    { name: "캠퍼스 지도", url: "index.html" },
    { name: building.name, url: back.href },
    { name: floor.name },
  ]);
  var levels = getSpaceBuildingById(buildingId).floors;
  var levelSelect = document.getElementById("floorLevels");
  for (var level = 0; level < levels.length; level++) {
    var option = document.createElement("option");
    option.value = levels[level].id;
    option.textContent =
      levels[level].name + (levels[level].status === "photo" ? " · 사진" : "");
    levelSelect.appendChild(option);
  }
  levelSelect.value = floorId;
  document.getElementById("floorLevelBar").hidden = false;
  levelSelect.addEventListener("change", function () {
    if (this.value !== floorId)
      location.href = makeFloorUrl(buildingId, this.value);
  });
  window.addEventListener("pageshow", function () {
    levelSelect.value = floorId;
  });

  // 사진만 있는 층에는 아직 호실 선택이나 픽셀 통계를 표시하지 않습니다.
  if (floor.status === "photo") {
    var photo = document.getElementById("floorPhotoImage");
    var original = document.getElementById("floorPhotoOriginal");
    document.getElementById("floorViewBadge").textContent =
      "도면 준비 중 · 원본 사진";
    document.getElementById("floorPhoto").hidden = false;
    original.href = floor.source.image;
    photo.alt = building.name + " " + floor.name + " 피난대피안내도 사진";
    photo.addEventListener("error", function () {
      document.getElementById("floorPhotoFrame").hidden = true;
      document.getElementById("floorPhotoError").hidden = false;
      original.hidden = true;
    });
    photo.src = floor.source.image;
    return;
  }
  document.getElementById("floorWorkspace").hidden = false;
  document.getElementById("floorReference").href = floor.source.image;
  document.getElementById("floorRoomCount").textContent =
    floor.rooms.length + "개 호실";

  var base = document.getElementById("floorBase");
  var hits = document.getElementById("floorHitLayer");
  var labels = document.getElementById("floorLabels");
  var viewport = document.getElementById("floorViewport");
  var scene = document.getElementById("floorScene");
  var canvas = document.getElementById("floorPixels");
  var gridMode = document.getElementById("floorGridMode");
  var labelToggle = document.getElementById("floorShowLabels");
  var geometry = getFloorGrid(floor);
  var cellSize = SPLACE_FLOOR_CELL_SIZE;
  var examplePixels = getFloorExamplePixels(floor);
  var exampleNote = document.getElementById("floorExampleNote");
  var studentId = getLoginUser().studentId;
  var remoteClient = window.SPLACE_FIREBASE;
  var remoteLocation = { buildingId: buildingId, floorId: floorId };
  var remoteReady = false;
  var pendingPaint = false;
  var savedPaint = remoteClient
    ? { pixels: [], deadline: 0, unreadable: false }
    : loadFloorPaint(buildingId, floor, studentId);
  var floorStats = getFloorPixelStats(geometry.capacity, savedPaint.pixels);
  var roomStats = getFloorRoomStats(floor, savedPaint.pixels);
  var paintPanel = document.getElementById("floorPaintPanel");
  var palette = document.getElementById("floorPalette");
  var status = document.getElementById("floorPaintStatus");
  var cooldown = document.getElementById("floorPaintCooldown");
  canvas.width = floor.layout.width;
  canvas.height = floor.layout.height;
  var paintContext = canvas.getContext("2d");
  var planFrame = document.getElementById("floorPlan");
  var ratio = floor.layout.width / floor.layout.height;
  planFrame.style.setProperty("--floor-ratio", ratio);
  if (ratio < 1) planFrame.classList.add("floor-plan-tall");
  var viewBox = "0 0 " + floor.layout.width + " " + floor.layout.height;
  base.setAttribute("viewBox", viewBox);
  hits.setAttribute("viewBox", viewBox);
  viewport.setAttribute(
    "aria-label",
    building.name + " " + floor.name + " 구조도",
  );
  document.getElementById("floorStampLevel").textContent =
    floorId === "B1" ? "B1" : floorId + "F";
  document.getElementById("floorStampBuilding").textContent = building.name;
  document.getElementById("floorStampEnglish").textContent =
    getSpaceBuildingById(buildingId).englishName || "";
  var stamp = scene.querySelector(".floor-stamp");
  if (floor.layout.stamp) {
    stamp.style.left = (floor.layout.stamp.x / floor.layout.width) * 100 + "%";
    stamp.style.top = (floor.layout.stamp.y / floor.layout.height) * 100 + "%";
    if (floor.layout.stamp.compact) stamp.classList.add("floor-stamp-compact");
  } else if (floorId !== "1") {
    stamp.style.left = floorId === "B1" ? "70%" : "34%";
    stamp.style.top = floorId === "B1" ? "4%" : "6%";
    if (floorId === "B1") stamp.classList.add("floor-stamp-level-only");
  }
  document.getElementById("floorPendingLegend").hidden =
    !floor.unconfirmedRooms.length;
  document.getElementById("floorOpenSpaceLegend").hidden = !floor.rooms.some(
    function (room) {
      return room.open;
    },
  );
  document.getElementById("floorReviewNotes").textContent =
    buildingId === "info" && floorId === "1"
      ? "101-1은 두 공간에 같은 번호로 표시되어 선택 대상에서 제외했습니다. 층 숫자는 사진 가장자리에서 잘려 있어 100번대 호수를 기준으로 1층으로 분류했습니다."
      : floor.notes.join(" ");
  var selectedRoom = null;
  var selectedCell = null;
  var painting = false;
  var color = SPLACE_PAINT_COLORS[11];
  var mode = "art";
  var zoom = 1;
  var drag = null;
  var suppressClick = false;
  var savedView = readSavedObject("splaceFloorPreferences") || {};
  if (["art", "ownership", "plan"].indexOf(savedView.mode) !== -1)
    mode = savedView.mode;
  if (["auto", "on", "off"].indexOf(savedView.gridMode) !== -1)
    gridMode.value = savedView.gridMode;
  if (typeof savedView.labels === "boolean")
    labelToggle.checked = savedView.labels;

  function svgNode(tag, attributes, parent) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (var key in attributes) node.setAttribute(key, attributes[key]);
    if (parent) parent.appendChild(node);
    return node;
  }
  function pointsText(points) {
    return points
      .map(function (point) {
        return point.join(",");
      })
      .join(" ");
  }
  function labelAt(text, x, y, className) {
    var label = createUIElement("span", "floor-label " + className);
    label.style.left = (x / floor.layout.width) * 100 + "%";
    label.style.top = (y / floor.layout.height) * 100 + "%";
    label.textContent = text;
    labels.appendChild(label);
    return label;
  }
  var baseDefs = svgNode("defs", {}, base);
  var pending = svgNode(
    "pattern",
    {
      id: "floorPendingPattern",
      patternUnits: "userSpaceOnUse",
      width: 8,
      height: 8,
    },
    baseDefs,
  );
  svgNode("rect", { width: 8, height: 8, fill: "#f4f7ef" }, pending);
  svgNode(
    "path",
    { d: "M-2,2L2,-2M0,8L8,0M6,10L10,6", stroke: "#d0d9c5", "stroke-width": 2 },
    pending,
  );
  var shellPath = geometry.pathData;
  svgNode(
    "path",
    { d: shellPath, class: "floor-shell", "fill-rule": "evenodd" },
    base,
  );
  var hitDefs = svgNode("defs", {}, hits);
  var clip = svgNode("clipPath", { id: "floorInteriorClip" }, hitDefs);
  svgNode("path", { d: shellPath, "clip-rule": "evenodd" }, clip);
  var gridPattern = svgNode(
    "pattern",
    {
      id: "floorGridPattern",
      patternUnits: "userSpaceOnUse",
      width: cellSize,
      height: cellSize,
    },
    hitDefs,
  );
  svgNode(
    "path",
    {
      d: "M" + cellSize + ",0H0V" + cellSize,
      fill: "none",
      stroke: "#708494",
      "stroke-opacity": 0.28,
      "stroke-width": 0.55,
    },
    gridPattern,
  );
  var grid = svgNode(
    "rect",
    {
      id: "floorGrid",
      width: floor.layout.width,
      height: floor.layout.height,
      fill: "url(#floorGridPattern)",
      "clip-path": "url(#floorInteriorClip)",
      "pointer-events": "none",
    },
    hits,
  );

  // 표시할 호실과 DOM 요소는 한 번 연결해 확대·크기 변경 때 다시 조회하지 않습니다.
  var roomLabels = [];
  for (var r = 0; r < floor.rooms.length; r++) {
    var room = floor.rooms[r];
    var points = pointsText(getSpacePoints(room));
    svgNode("polygon", { points: points, class: "floor-room-fill" }, base);
    var control = svgNode(
      "g",
      {
        class: "floor-room-control" + (room.open ? " is-open-space" : ""),
        role: "button",
        tabindex: 0,
        "data-room-id": room.id,
        "aria-label": room.name + " 선택",
        "aria-pressed": "false",
      },
      hits,
    );
    svgNode("polygon", { points: points, class: "floor-room-hit" }, control);
    var title = svgNode("title", {}, control);
    title.textContent = room.name;
    control.addEventListener("click", function () {
      if (!painting && !suppressClick)
        selectRoom(this.getAttribute("data-room-id"));
    });
    control.addEventListener("keydown", function (event) {
      if (!painting && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        event.stopPropagation();
        selectRoom(this.getAttribute("data-room-id"));
      }
    });
    var anchor = room.label || {
      x: room.bounds.x + room.bounds.width / 2,
      y: room.bounds.y + room.bounds.height / 2,
    };
    var caption = labelAt("", anchor.x, anchor.y, "floor-room-label");
    caption.setAttribute("data-room-label", room.id);
    var number = document.createElement("strong");
    number.textContent = room.number;
    var meta = createUIElement("span", "floor-room-meta");
    caption.append(number, meta);
    var row = document.createElement("button");
    row.type = "button";
    row.className = "floor-room-row";
    row.setAttribute("data-room-id", room.id);
    row.title = room.name;
    row.setAttribute("aria-pressed", "false");
    var rowNumber = document.createElement("strong");
    rowNumber.textContent = room.number;
    var owner = createUIElement("span", "floor-room-owner");
    var swatch = createUIElement("span", "swatch");
    var ownerName = document.createElement("span");
    owner.append(swatch, ownerName);
    var percent = document.createElement("span");
    row.append(rowNumber, owner, percent);
    row.addEventListener("click", function () {
      if (painting) setFloorPaintMode(false);
      selectRoom(this.getAttribute("data-room-id"));
    });
    document.getElementById("floorRoomList").appendChild(row);
    roomLabels.push({
      room: room,
      caption: caption,
      number: number,
      meta: meta,
      ownerName: ownerName,
      swatch: swatch,
      percent: percent,
      row: row,
    });
  }
  function refreshRoomLabels() {
    roomLabels.forEach(function (item) {
      var stats = roomStats[item.room.id];
      var winner = getWinner(stats.occupancy);
      var percent =
        (stats.capacity ? (stats.claimed / stats.capacity) * 100 : 0).toFixed(
          2,
        ) + "%";
      item.meta.textContent = stats.claimed ? percent : "미점령";
      item.percent.textContent = percent;
      item.ownerName.textContent = getWinnerName(winner, true);
      item.swatch.style.background = winner.department
        ? winner.department.color
        : "#d6dfe3";
      item.row.title =
        item.room.name + " · 저장된 픽셀 " + stats.claimed + "개";
    });
  }
  for (var f = 0; f < floor.facilities.length; f++) {
    var facility = floor.facilities[f];
    var box = facility.bounds;
    svgNode(
      "polygon",
      { points: pointsText(getSpacePoints(facility)), class: "floor-facility" },
      base,
    );
    if (facility.type === "stairs") {
      if (facility.treads)
        facility.treads.forEach(function (line) {
          svgNode(
            "line",
            {
              x1: line[0][0],
              y1: line[0][1],
              x2: line[1][0],
              y2: line[1][1],
              class: "floor-stair-line",
            },
            base,
          );
        });
      else
        for (var step = 1; step < 9; step++) {
          var stepX = box.x + (box.width * step) / 9;
          svgNode(
            "line",
            {
              x1: stepX,
              y1: box.y + 5,
              x2: stepX,
              y2: box.y + box.height - 5,
              class: "floor-stair-line",
            },
            base,
          );
        }
    } else if (facility.name) {
      var text =
        facility.type === "restroom"
          ? "WC"
          : facility.type === "elevator"
            ? "E/L"
            : facility.name;
      var facilityLabel = labelAt(
        text,
        box.x + box.width / 2,
        box.y + box.height / 2,
        "floor-facility-label",
      );
      facilityLabel.title =
        facility.name + (facility.number ? " · " + facility.number : "");
      facilityLabel.dataset.minWidth = Math.ceil(
        ((text.length * 8 + 4) * floor.layout.width) / box.width,
      );
    }
  }
  // 서가와 기둥은 사진의 배치를 보여 주며 호실 선택을 가로채지 않습니다.
  (floor.layout.fixtures || []).forEach(function (fixture) {
    svgNode(
      "rect",
      {
        x: fixture.x,
        y: fixture.y,
        width: fixture.width,
        height: fixture.height,
        class: "floor-fixture floor-fixture-" + fixture.type,
        "pointer-events": "none",
      },
      base,
    );
  });
  for (var u = 0; u < floor.unconfirmedRooms.length; u++) {
    var unconfirmed = floor.unconfirmedRooms[u];
    var rect = unconfirmed.bounds;
    var shape = svgNode(
      "rect",
      {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        class: "floor-pending",
      },
      base,
    );
    var warning = svgNode("title", {}, shape);
    warning.textContent = unconfirmed.observedNumber + " · 번호 확인 필요";
    labelAt(
      "?",
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
      "floor-facility-label",
    );
  }
  // 문 표시는 약도 장식이며 호실 클릭을 가로채지 않습니다.
  var doors = svgNode("g", { "pointer-events": "none" }, hits);
  for (var d = 0; d < floor.layout.doors.length; d++) {
    var door = floor.layout.doors[d];
    var group = svgNode(
      "g",
      {
        transform:
          "translate(" + door.x + " " + door.y + ") rotate(" + door.angle + ")",
      },
      doors,
    );
    svgNode(
      "path",
      { d: "M0,0H" + door.width, class: "floor-door-opening" },
      group,
    );
    if (door.swing !== false)
      svgNode(
        "path",
        {
          d:
            "M0,0V-" +
            door.width +
            "M0,-" +
            door.width +
            "A" +
            door.width +
            "," +
            door.width +
            " 0 0 1 " +
            door.width +
            ",0",
          class: "floor-door-leaf",
        },
        group,
      );
  }
  var landmarks = floor.layout.labels || [
    { name: "중앙 홀", x: 449, y: 565 },
    { name: "복도", x: 770, y: 412 },
  ];
  landmarks.forEach(function (place) {
    var label = labelAt(place.name, place.x, place.y, "floor-common-label");
    if (place.minWidth) label.dataset.minWidth = place.minWidth;
  });
  var arrows = { up: "↑", down: "↓", left: "←", right: "→" };
  var exits = floor.layout.exits || [
    { x: 388, y: 318, direction: "up" },
    { x: 65, y: 720, direction: "down" },
    { x: 944, y: 410, direction: "right" },
  ];
  exits.forEach(function (exit) {
    var marker = labelAt(
      arrows[exit.direction],
      exit.x,
      exit.y,
      "floor-exit-label",
    );
    marker.setAttribute("data-exit-direction", exit.direction);
  });
  (floor.layout.cropEdges || []).forEach(function (edge) {
    var line = {
      x1: edge[0][0],
      y1: edge[0][1],
      x2: edge[1][0],
      y2: edge[1][1],
      "pointer-events": "none",
    };
    line.class = "floor-crop-underlay";
    svgNode("line", line, hits);
    line.class = "floor-crop-edge";
    svgNode("line", line, hits);
  });

  var cursor = svgNode(
    "rect",
    {
      class: "floor-cell-cursor",
      width: cellSize,
      height: cellSize,
      visibility: "hidden",
      "aria-hidden": "true",
    },
    hits,
  );

  function renderSelectionStats() {
    var current = selectedRoom ? roomStats[selectedRoom.id] : floorStats;
    document.getElementById("floorSelectionTitle").textContent = selectedRoom
      ? selectedRoom.name
      : floor.name + " 전체";
    document.getElementById("floorRoomNumber").textContent = selectedRoom
      ? selectedRoom.number
      : "전체";
    document.getElementById("floorSelectionLeader").textContent = getWinnerName(
      getWinner(current.occupancy),
    );
    document.getElementById("floorClaimed").textContent =
      formatNumber(current.claimed) + " px";
    document.getElementById("floorClaimedPercent").textContent = formatPercent(
      current.capacity ? (current.claimed / current.capacity) * 100 : 0,
    );
    document
      .getElementById("floorSelectionOccupancy")
      .replaceChildren(createOccupancyBar(current));
    document.getElementById("clearRoomSelection").hidden = !selectedRoom;
  }

  function selectRoom(roomId, updateHistory) {
    selectedRoom = roomId ? getSpaceRoom(buildingId, floorId, roomId) : null;
    var controls = document.querySelectorAll("[data-room-id]");
    for (var i = 0; i < controls.length; i++)
      controls[i].setAttribute(
        "aria-pressed",
        selectedRoom &&
          controls[i].getAttribute("data-room-id") === selectedRoom.id
          ? "true"
          : "false",
      );
    for (var j = 0; j < roomLabels.length; j++)
      roomLabels[j].caption.classList.toggle(
        "is-selected",
        !!selectedRoom && roomLabels[j].room.id === selectedRoom.id,
      );
    renderSelectionStats();
    window.SPLACE_FLOOR_CONTEXT.selectedRoomId = selectedRoom
      ? selectedRoom.id
      : null;
    if (updateHistory !== false) {
      history.replaceState(
        null,
        "",
        makeFloorUrl(
          buildingId,
          floorId,
          selectedRoom ? selectedRoom.id : null,
        ),
      );
      writeSavedObject("splaceSelectedSpace", {
        buildingId: buildingId,
        floorId: floorId,
        roomId: selectedRoom ? selectedRoom.id : null,
        layoutVersion: floor.layout.version,
      });
    }
  }
  function drawPixels() {
    paintContext.clearRect(0, 0, canvas.width, canvas.height);
    var showArtwork = painting || mode === "art";
    var showExamples = showArtwork && examplePixels.length > 0;
    exampleNote.hidden = !showExamples;
    if (!painting && mode === "plan") return;
    paintContext.save();
    paintContext.clip(geometry.path, "evenodd");
    var pixels = showExamples
      ? examplePixels.concat(savedPaint.pixels)
      : savedPaint.pixels;
    pixels.forEach(function (pixel) {
      paintContext.fillStyle = showArtwork
        ? pixel.color
        : getDepartmentById(pixel.departmentId).color;
      paintContext.fillRect(
        pixel.x * cellSize,
        pixel.y * cellSize,
        cellSize,
        cellSize,
      );
    });
    paintContext.restore();
  }
  function refreshFloorPaint() {
    if (!remoteClient)
      savedPaint = loadFloorPaint(buildingId, floor, studentId);
    floorStats = getFloorPixelStats(geometry.capacity, savedPaint.pixels);
    roomStats = getFloorRoomStats(floor, savedPaint.pixels);
    if (savedPaint.unreadable)
      status.textContent = "저장한 층 픽셀을 읽을 수 없어요.";
    refreshRoomLabels();
    renderSelectionStats();
    renderRanking("floorRanking", floorStats);
    drawPixels();
    updateCooldown();
  }
  function updateView() {
    drawPixels();
    labels.hidden = !labelToggle.checked;
    var buttons = document.querySelectorAll("[data-floor-mode]");
    for (var i = 0; i < buttons.length; i++)
      buttons[i].setAttribute(
        "aria-pressed",
        buttons[i].getAttribute("data-floor-mode") === (painting ? "art" : mode)
          ? "true"
          : "false",
      );
    var cellPixels = scene.clientWidth / geometry.columns;
    var showGrid =
      gridMode.value === "on" ||
      (gridMode.value === "auto" && (painting || cellPixels >= 6));
    grid.style.display = showGrid ? "" : "none";
    var shownCaptions = [];
    var scale = scene.clientWidth / floor.layout.width;
    for (var j = 0; j < roomLabels.length; j++) {
      var item = roomLabels[j];
      var room = item.room;
      var caption = item.caption;
      caption.hidden = false;
      var numberWidth = item.number.getBoundingClientRect().width;
      caption.hidden =
        room.bounds.width * scale < Math.max(20, numberWidth + 2) ||
        room.bounds.height * scale < 13;
      item.meta.hidden =
        room.bounds.width * scale < 80 || room.bounds.height * scale < 36;
      if (!caption.hidden && labelToggle.checked) {
        var labelBox = caption.getBoundingClientRect();
        caption.hidden = shownCaptions.some(function (other) {
          return (
            labelBox.left < other.right + 2 &&
            labelBox.right + 2 > other.left &&
            labelBox.top < other.bottom + 2 &&
            labelBox.bottom + 2 > other.top
          );
        });
        if (!caption.hidden) shownCaptions.push(labelBox);
      }
    }
    var facilityLabels = labels.querySelectorAll(".floor-facility-label");
    for (var k = 0; k < facilityLabels.length; k++)
      facilityLabels[k].hidden =
        scene.clientWidth < (floorId === "B1" ? 235 : 540);
    labels.querySelectorAll("[data-min-width]").forEach(function (label) {
      label.hidden = scene.clientWidth < Number(label.dataset.minWidth);
    });
    document.getElementById("floorZoomValue").textContent =
      Math.round(zoom * 100) + "%";
    document.getElementById("floorZoomOut").disabled = zoom <= 1;
    document.getElementById("floorZoomIn").disabled = zoom >= 6;
    viewport.classList.toggle("is-zoomed", zoom > 1);
  }
  function saveView() {
    writeSavedObject("splaceFloorPreferences", {
      mode: mode,
      labels: labelToggle.checked,
      gridMode: gridMode.value,
    });
    updateView();
  }
  function remainingTime() {
    return Math.max(
      0,
      Math.min(SPLACE_FLOOR_COOLDOWN, savedPaint.deadline - Date.now()),
    );
  }
  function updateCooldown() {
    var remaining = remainingTime();
    cooldown.textContent = remaining
      ? (remaining / 1000).toFixed(1) + "초 후 색칠"
      : "색칠 준비 완료";
  }
  function setFloorPaintMode(active) {
    painting = active;
    if (painting && selectedRoom) selectRoom(null);
    paintPanel.classList.toggle("is-active", painting);
    viewport.classList.toggle("is-floor-painting", painting);
    document
      .getElementById("floorBrowseMode")
      .setAttribute("aria-pressed", String(!painting));
    document
      .getElementById("floorPaintMode")
      .setAttribute("aria-pressed", String(painting));
    hits.querySelectorAll(".floor-room-control").forEach(function (control) {
      control.setAttribute("tabindex", painting ? "-1" : "0");
    });
    cursor.setAttribute(
      "visibility",
      painting && selectedCell ? "visible" : "hidden",
    );
    status.textContent = painting
      ? "도면에서 색칠할 칸을 선택하세요."
      : "호실을 선택하면 해당 구역의 점유율을 볼 수 있어요.";
    updateView();
  }
  function updatePalette() {
    palette.querySelectorAll("button").forEach(function (button) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.color === color),
      );
    });
  }
  SPLACE_PAINT_COLORS.forEach(function (value) {
    var button = createUIElement("button");
    button.type = "button";
    button.dataset.color = value;
    button.style.backgroundColor = value;
    button.title = value;
    button.setAttribute("aria-label", value + " 색상");
    button.addEventListener("click", function () {
      color = value;
      updatePalette();
      setFloorPaintMode(true);
    });
    palette.appendChild(button);
  });
  document
    .getElementById("floorBrowseMode")
    .addEventListener("click", function () {
      setFloorPaintMode(false);
    });
  document
    .getElementById("floorPaintMode")
    .addEventListener("click", function () {
      setFloorPaintMode(true);
    });
  function selectCell(x, y) {
    selectedCell = { x: x, y: y };
    cursor.setAttribute("x", x * cellSize);
    cursor.setAttribute("y", y * cellSize);
    cursor.setAttribute("visibility", "visible");
    status.textContent = "선택한 칸 · X " + x + " · Y " + y;
  }
  async function paintCell(x, y) {
    var success = "X " + x + " · Y " + y + "에 색칠했어요.";
    if (!remoteClient) {
      var error = paintFloorPixel(buildingId, floor, x, y, color);
      refreshFloorPaint();
      status.textContent = error || success;
      return;
    }
    if (!remoteReady) {
      status.textContent = "Firebase 연결 상태를 확인해 주세요.";
      return;
    }
    if (pendingPaint) {
      status.textContent = "픽셀을 저장하고 있어요.";
      return;
    }
    if (remainingTime()) {
      status.textContent = "대기 시간이 끝나면 다시 색칠할 수 있어요.";
      return;
    }
    pendingPaint = true;
    status.textContent = "픽셀을 저장하고 있어요.";
    try {
      await remoteClient.submitFloorPixel(remoteLocation, floor, {
        x: x,
        y: y,
        color: color,
      });
      savedPaint.deadline = Date.now() + SPLACE_FLOOR_COOLDOWN;
      status.textContent = success;
    } catch (error) {
      if (error.code === "splace/cooldown") {
        savedPaint.deadline = Date.now() + error.remainingMs;
        status.textContent = error.message;
      } else {
        status.textContent =
          "서버에 저장하지 못했어요. 연결과 입력 권한을 확인해 주세요.";
      }
    } finally {
      pendingPaint = false;
      updateCooldown();
    }
  }
  viewport.addEventListener("click", function (event) {
    if (!painting || suppressClick || !scene.contains(event.target)) return;
    var rect = scene.getBoundingClientRect();
    var x = Math.floor(
      (((event.clientX - rect.left) / rect.width) * floor.layout.width) /
        cellSize,
    );
    var y = Math.floor(
      (((event.clientY - rect.top) / rect.height) * floor.layout.height) /
        cellSize,
    );
    if (!isFloorCell(geometry, x, y)) {
      status.textContent = "도면의 실내 칸을 선택해 주세요.";
      return;
    }
    viewport.focus({ preventScroll: true });
    selectCell(x, y);
    paintCell(x, y);
  });
  var arrows = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  function moveFloorCursor(direction) {
    if (!selectedCell && geometry.firstCell) {
      selectCell(geometry.firstCell.x, geometry.firstCell.y);
    } else if (selectedCell) {
      var x = selectedCell.x + direction[0];
      var y = selectedCell.y + direction[1];
      while (x >= 0 && y >= 0 && x < geometry.columns && y < geometry.rows) {
        if (isFloorCell(geometry, x, y)) {
          selectCell(x, y);
          break;
        }
        x += direction[0];
        y += direction[1];
      }
    }
    if (selectedCell)
      cursor.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function setZoom(next, clientX, clientY) {
    var view = viewport.getBoundingClientRect();
    var rect = scene.getBoundingClientRect();
    var anchorX = clientX === undefined ? view.width / 2 : clientX - view.left;
    var anchorY = clientY === undefined ? view.height / 2 : clientY - view.top;
    var x = (viewport.scrollLeft + anchorX) / rect.width;
    var y = (viewport.scrollTop + anchorY) / rect.height;
    zoom = Math.max(1, Math.min(6, next));
    scene.style.width = zoom * 100 + "%";
    viewport.scrollLeft = x * scene.clientWidth - anchorX;
    viewport.scrollTop = y * scene.clientHeight - anchorY;
    updateView();
  }
  document.getElementById("floorZoomIn").addEventListener("click", function () {
    setZoom(zoom + 0.5);
  });
  document
    .getElementById("floorZoomOut")
    .addEventListener("click", function () {
      setZoom(zoom - 0.5);
    });
  document.getElementById("floorReset").addEventListener("click", function () {
    setZoom(1);
    selectRoom(null);
  });
  document
    .getElementById("clearRoomSelection")
    .addEventListener("click", function () {
      selectRoom(null);
    });
  gridMode.addEventListener("change", saveView);
  labelToggle.addEventListener("change", saveView);
  document.querySelectorAll("[data-floor-mode]").forEach(function (button) {
    button.addEventListener("click", function () {
      mode = this.getAttribute("data-floor-mode");
      if (painting && mode !== "art") setFloorPaintMode(false);
      saveView();
    });
  });
  viewport.addEventListener(
    "wheel",
    function (event) {
      if (!event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      setZoom(
        zoom + (event.deltaY < 0 ? 0.5 : -0.5),
        event.clientX,
        event.clientY,
      );
    },
    { passive: false },
  );
  viewport.addEventListener("keydown", function (event) {
    if (painting && arrows[event.key]) {
      event.preventDefault();
      moveFloorCursor(arrows[event.key]);
      return;
    }
    if (painting && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (event.repeat) return;
      if (!selectedCell && geometry.firstCell)
        selectCell(geometry.firstCell.x, geometry.firstCell.y);
      if (selectedCell) paintCell(selectedCell.x, selectedCell.y);
      return;
    }
    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      setZoom(zoom + 0.5);
    }
    if (event.key === "-") {
      event.preventDefault();
      setZoom(zoom - 0.5);
    }
    if (event.key === "Home") {
      event.preventDefault();
      setZoom(1);
    }
  });
  viewport.addEventListener("mousedown", function (event) {
    if ((!painting && zoom === 1) || event.button !== 0) return;
    drag = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    event.preventDefault();
  });
  window.addEventListener("mousemove", function (event) {
    if (!drag) return;
    var dx = event.clientX - drag.x;
    var dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) {
      suppressClick = true;
      viewport.classList.add("is-dragging");
    }
    viewport.scrollLeft = drag.left - dx;
    viewport.scrollTop = drag.top - dy;
  });
  window.addEventListener("mouseup", function () {
    drag = null;
    viewport.classList.remove("is-dragging");
    setTimeout(function () {
      suppressClick = false;
    }, 0);
  });
  window.addEventListener("resize", updateView);
  window.addEventListener("storage", function (event) {
    if (!remoteClient && (event.key === null || event.key === SPLACE_FLOOR_KEY))
      refreshFloorPaint();
  });
  window.addEventListener("pageshow", function (event) {
    if (event.persisted && !remoteClient) refreshFloorPaint();
  });
  window.SPLACE_FLOOR_CONTEXT = {
    buildingId: buildingId,
    floorId: floorId,
    layoutVersion: floor.layout.version,
    selectedRoomId: null,
    readOnly: false,
    columns: geometry.columns,
    rows: geometry.rows,
    cellSize: cellSize,
    canPaint: function (x, y) {
      return isFloorCell(geometry, x, y);
    },
    getRemainingMs: remainingTime,
    getSnapshot: function () {
      var roomIndex = getFloorRoomIndex(floor);
      return savedPaint.pixels.map(function (pixel) {
        var room =
          floor.rooms[
            roomIndex.byCell[pixel.y * geometry.columns + pixel.x] - 1
          ];
        return {
          x: pixel.x,
          y: pixel.y,
          color: pixel.color,
          departmentId: pixel.departmentId,
          roomId: room ? room.id : null,
        };
      });
    },
    getStats: function (roomId) {
      if (roomId && !getSpaceRoom(buildingId, floorId, roomId)) return null;
      var result = roomId ? roomStats[roomId] : floorStats;
      return result ? JSON.parse(JSON.stringify(result)) : null;
    },
  };
  var requestedRoom = getQueryParam("room");
  var savedSelection = readSavedObject("splaceSelectedSpace");
  if (
    !requestedRoom &&
    savedSelection &&
    savedSelection.buildingId === buildingId &&
    savedSelection.floorId === floorId &&
    savedSelection.layoutVersion === floor.layout.version
  )
    requestedRoom = savedSelection.roomId;
  if (requestedRoom && !getSpaceRoom(buildingId, floorId, requestedRoom)) {
    showNotice("확인되지 않은 호실입니다. 층 전체를 표시합니다.");
    requestedRoom = null;
  }
  selectRoom(requestedRoom, false);
  if (savedPaint.unreadable)
    status.textContent = "저장한 층 픽셀을 읽을 수 없어요.";
  refreshRoomLabels();
  renderRanking("floorRanking", floorStats);
  renderLegend("floorLegend");
  updatePalette();
  updateCooldown();
  setInterval(updateCooldown, 150);
  updateView();
  if (remoteClient) {
    var connection = document.getElementById("floorConnection");
    connection.hidden = false;
    document.getElementById("floorStatsSource").textContent =
      "Firestore에 저장된 층 픽셀 기준";
    remoteClient.watchWhilePageOpen(function () {
      remoteReady = false;
      connection.textContent = "Firebase 연결 확인 중…";
      remoteClient
        .getCooldownRemaining()
        .then(function (remaining) {
          savedPaint.deadline = Math.max(
            savedPaint.deadline,
            Date.now() + remaining,
          );
          updateCooldown();
        })
        .catch(function () {
          // 저장할 때 서버가 대기 시간을 다시 확인합니다.
        });
      return remoteClient.subscribeFloorPixels(
        remoteLocation,
        function (records, online) {
          remoteReady = online;
          connection.textContent = online
            ? "실시간 공유 중"
            : "Firebase 연결 확인 중…";
          if (!online) return;
          savedPaint.pixels = getRemoteFloorPixels(floor, records);
          refreshFloorPaint();
        },
        function () {
          remoteReady = false;
          connection.textContent =
            "Firebase 연결 실패 · 새로고침 후 다시 시도해 주세요.";
        },
      );
    });
  }
});
