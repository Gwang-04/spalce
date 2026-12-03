document.addEventListener("DOMContentLoaded", async function () {
  "use strict";
  if (!(await requireLogin())) return;
  var buildingId = getQueryParam("building"),
    floorId = getQueryParam("floor"),
    roomId = getQueryParam("room");
  var building = getSpaceBuildingById(buildingId),
    floor = getSpaceFloor(buildingId, floorId);
  var room = getSpaceRoom(buildingId, floorId, roomId);
  var $ = function (id) {
    return document.getElementById(id);
  };
  if (building && floor) {
    $("backToFloor").href = makeFloorUrl(
      buildingId,
      floorId,
      room ? roomId : null,
    );
    $("backToFloor").textContent = "층 구조도로 돌아가기";
  }
  if (!room || !floor.layout) {
    $("roomError").hidden = false;
    return;
  }
  $("roomWorkspace").hidden = false;
  $("roomTitle").textContent =
    building.name + " · " + floor.name + " · " + room.name;
  $("roomBreadcrumb").textContent =
    building.name + " / " + floor.name + " / " + room.name;
  document.title =
    building.name + " " + floor.name + " " + room.name + " | Splace";
  selectBuilding(buildingId);
  writeSavedObject("splaceSelectedSpace", {
    buildingId: buildingId,
    floorId: floorId,
    roomId: roomId,
    layoutVersion: floor.layout.version,
  });
  var config = SPLACE_ROOM_CONFIG,
    state = createRoomState(roomId, config);
  var local = createRoomLocalAdapter(roomId, config),
    remoteSubmit = null;
  var remoteMode = window.SPLACE_FIREBASE_ENABLED;
  var cooldownMs = remoteMode
    ? window.SPLACE_FIREBASE.cooldownMs
    : config.cooldownMs;
  var remoteConnected = false;
  var user = getLoginUser(),
    deadline = 0,
    pending = false;
  var cooldownKey = "splaceRoomCooldown:" + user.studentId;
  if (remoteMode) {
    $("roomConnection").textContent = "Firebase 데이터 연결 중…";
  } else {
    var savedDeadline = Number(readSavedText(cooldownKey));
    if (Number.isFinite(savedDeadline))
      deadline = Math.min(savedDeadline, Date.now() + cooldownMs);
    try {
      var saved = local.load();
      if (saved !== null && !state.replaceSnapshot(saved))
        throw new Error("invalid snapshot");
    } catch (error) {
      showNotice(
        "저장된 호실 자료를 불러오지 못했습니다. 빈 캔버스로 시작하며 다음 입력부터 새로 저장합니다.",
      );
    }
  }
  $("roomDepartment").textContent = user.departmentName;
  $("roomSize").textContent =
    config.columns +
    " × " +
    config.rows +
    " · " +
    (config.columns * config.rows).toLocaleString() +
    " 픽셀";
  var colors = [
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
  var color = colors[11],
    selected = null;
  colors.forEach(function (value) {
    var button = document.createElement("button");
    button.type = "button";
    button.style.backgroundColor = value;
    button.setAttribute("aria-label", "색상 " + value);
    button.title = value;
    button.dataset.color = value;
    button.addEventListener("click", function () {
      color = value;
      updatePalette();
    });
    $("roomPalette").appendChild(button);
  });
  function updatePalette() {
    $("roomPalette")
      .querySelectorAll("button")
      .forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.color === color));
      });
    $("roomColor").textContent = color;
    $("roomColorSwatch").style.background = color;
  }
  function feedback(text) {
    $("roomFeedback").textContent = text;
  }
  function tick() {
    var remaining = Math.max(0, deadline - Date.now());
    $("roomCooldown").textContent = pending
      ? "입력 확인 중…"
      : remaining
        ? (remaining / 1000).toFixed(1) + "초 후 다시 색칠"
        : "색칠할 준비 완료";
    $("roomProgress").value = 1 - remaining / cooldownMs;
  }
  function changed() {
    draw();
    renderStats();
    document.dispatchEvent(
      new CustomEvent("splace:room-changed", { detail: state.getSnapshot() }),
    );
  }
  function applyPixel(pixel) {
    if (!state.applyPixel(pixel)) return false;
    changed();
    return true;
  }
  function replaceSnapshot(snapshot) {
    if (!state.replaceSnapshot(snapshot)) return false;
    changed();
    return true;
  }
  async function submitPixel(x, y, value) {
    var currentUser = getLoginUser();
    if (
      !currentUser ||
      currentUser.studentId !== user.studentId ||
      currentUser.departmentId !== user.departmentId
    ) {
      feedback("로그인 정보가 변경되었습니다. 페이지를 새로고침해 주세요.");
      return false;
    }
    if (remoteMode && (!remoteSubmit || !remoteConnected)) {
      feedback("Firebase 연결이 완료될 때까지 기다려 주세요.");
      return false;
    }
    // 다른 탭에서 먼저 찍었을 때도 같은 학번의 대기 시간을 확인합니다.
    var latestDeadline = remoteMode ? NaN : Number(readSavedText(cooldownKey));
    if (!remoteMode && Number.isFinite(latestDeadline)) {
      deadline = Math.max(
        deadline,
        Math.min(latestDeadline, Date.now() + cooldownMs),
      );
    }
    if (pending || Date.now() < deadline) {
      feedback("대기 시간이 끝나면 다시 색칠할 수 있어요.");
      return false;
    }
    var pixel = {
      roomId: roomId,
      x: x,
      y: y,
      color: value,
      departmentId: currentUser.departmentId,
    };
    if (!state.validate(pixel)) return false;
    pending = true;
    tick();
    try {
      if (remoteSubmit) {
        // 서버가 승인한 정규화 픽셀을 반환해야 하며, 승인 전에는 칠하지 않습니다.
        var accepted = await remoteSubmit(Object.assign({}, pixel));
        if (
          !accepted ||
          accepted.x !== x ||
          accepted.y !== y ||
          !state.validate(accepted)
        )
          throw new Error("rejected");
        if (!remoteMode) applyPixel(accepted);
      } else {
        var next = createRoomState(roomId, config);
        next.replaceSnapshot(state.getSnapshot());
        // 오래 열어 둔 탭이 다른 탭의 저장 결과를 덮어쓰지 않도록 다시 읽습니다.
        try {
          var latest = local.load();
          if (latest !== null) next.replaceSnapshot(latest);
        } catch (error) {
          /* 손상된 저장 자료는 현재 유효한 상태로 복구합니다. */
        }
        next.applyPixel(pixel);
        local.save(next.getSnapshot()); // 저장 성공 후에만 화면과 쿨타임 반영
        replaceSnapshot(next.getSnapshot());
      }
      deadline = Date.now() + cooldownMs;
      if (!remoteMode) {
        try {
          localStorage.setItem(cooldownKey, String(deadline));
        } catch (error) {
          // 로컬 데모에서는 픽셀 저장과 쿨타임 저장을 별도로 유지합니다.
        }
      }
      feedback("(" + x + ", " + y + ") 픽셀을 칠했습니다.");
      return true;
    } catch (error) {
      if (error.code === "splace/cooldown") {
        deadline = Date.now() + error.remainingMs;
        feedback(error.message);
        return false;
      }
      feedback(
        "입력을 저장하지 못했습니다. 저장 설정이나 서버 연결을 확인한 뒤 다시 시도해 주세요.",
      );
      return false;
    } finally {
      pending = false;
      tick();
    }
  }
  function renderStats() {
    var pixels = state.getPixels(),
      capacity = config.columns * config.rows,
      counts = {};
    SPLACE_DATA.departments.forEach(function (d) {
      counts[d.id] = 0;
    });
    pixels.forEach(function (p) {
      counts[p.departmentId]++;
    });
    $("roomStats").replaceChildren();
    SPLACE_DATA.departments.forEach(function (d) {
      var row = document.createElement("div");
      row.className = "room-stat";
      var label = document.createElement("div");
      label.className = "room-stat-label";
      var name = document.createElement("span");
      name.textContent =
        d.shortName + (d.id === user.departmentId ? " (내 학과)" : "");
      var amount = document.createElement("span");
      amount.textContent =
        counts[d.id] +
        " px · " +
        ((counts[d.id] / capacity) * 100).toFixed(2) +
        "%";
      label.append(name, amount);
      var track = document.createElement("div");
      track.className = "room-stat-track";
      var bar = document.createElement("span");
      bar.className = "room-stat-fill";
      bar.style.width = (counts[d.id] / capacity) * 100 + "%";
      bar.style.background = d.color;
      track.append(bar);
      row.append(label, track);
      $("roomStats").append(row);
    });
    var max = Math.max.apply(null, Object.values(counts));
    var leaders = SPLACE_DATA.departments.filter(function (d) {
      return counts[d.id] === max;
    });
    $("roomSummary").textContent =
      "미점령 " +
      (capacity - pixels.length) +
      " / " +
      capacity +
      "칸 · " +
      (max
        ? (leaders.length > 1 ? "공동 1위: " : "1위: ") +
          leaders
            .map(function (d) {
              return d.shortName;
            })
            .join(", ")
        : "아직 점유한 학과가 없습니다.");
  }
  var viewport = $("roomViewport"),
    canvas = $("roomCanvas"),
    ctx = canvas.getContext("2d");
  var width = 0,
    height = 0,
    zoom = 1,
    offsetX = 0,
    offsetY = 0,
    drag = null;
  function geometry() {
    var cell =
      (Math.min(width - 32, height - 32) /
        Math.max(config.columns, config.rows)) *
      zoom;
    return {
      cell: cell,
      left: (width - cell * config.columns) / 2 + offsetX,
      top: (height - cell * config.rows) / 2 + offsetY,
    };
  }
  function draw() {
    var g = geometry();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(g.left, g.top, g.cell * config.columns, g.cell * config.rows);
    state.getPixels().forEach(function (p) {
      ctx.fillStyle = p.color;
      ctx.fillRect(g.left + p.x * g.cell, g.top + p.y * g.cell, g.cell, g.cell);
    });
    ctx.beginPath();
    ctx.strokeStyle = "#94a3b866";
    ctx.lineWidth = 0.6;
    for (var x = 0; x <= config.columns; x++) {
      ctx.moveTo(g.left + x * g.cell, g.top);
      ctx.lineTo(g.left + x * g.cell, g.top + config.rows * g.cell);
    }
    for (var y = 0; y <= config.rows; y++) {
      ctx.moveTo(g.left, g.top + y * g.cell);
      ctx.lineTo(g.left + config.columns * g.cell, g.top + y * g.cell);
    }
    ctx.stroke();
    if (selected) {
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 3;
      ctx.strokeRect(
        g.left + selected.x * g.cell,
        g.top + selected.y * g.cell,
        g.cell,
        g.cell,
      );
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        g.left + selected.x * g.cell,
        g.top + selected.y * g.cell,
        g.cell,
        g.cell,
      );
    }
    $("roomZoom").textContent = Math.round(zoom * 100) + "%";
    $("roomZoomOut").disabled = zoom <= 1;
    $("roomZoomIn").disabled = zoom >= 8;
  }
  function resize() {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  function point(event) {
    var rect = canvas.getBoundingClientRect(),
      g = geometry();
    var x = Math.floor((event.clientX - rect.left - g.left) / g.cell),
      y = Math.floor((event.clientY - rect.top - g.top) / g.cell);
    return x >= 0 && y >= 0 && x < config.columns && y < config.rows
      ? { x: x, y: y }
      : null;
  }
  function select(p) {
    selected = p;
    $("roomCoordinates").textContent = p ? "X " + p.x + " · Y " + p.y : "—";
    draw();
  }
  function setZoom(next, px, py) {
    var old = geometry();
    next = Math.max(1, Math.min(8, next));
    px = px === undefined ? width / 2 : px;
    py = py === undefined ? height / 2 : py;
    var cx = (px - old.left) / old.cell,
      cy = (py - old.top) / old.cell;
    zoom = next;
    var current = geometry();
    offsetX += px - current.left - cx * current.cell;
    offsetY += py - current.top - cy * current.cell;
    draw();
  }
  $("roomZoomIn").onclick = function () {
    setZoom(zoom * 1.5);
  };
  $("roomZoomOut").onclick = function () {
    setZoom(zoom / 1.5);
  };
  $("roomReset").onclick = function () {
    zoom = 1;
    offsetX = offsetY = 0;
    draw();
  };
  viewport.addEventListener(
    "wheel",
    function (e) {
      e.preventDefault();
      if (drag) drag.moved = true;
      var r = canvas.getBoundingClientRect();
      setZoom(
        zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2),
        e.clientX - r.left,
        e.clientY - r.top,
      );
    },
    { passive: false },
  );
  viewport.addEventListener("pointerdown", function (e) {
    if (drag) {
      drag.moved = true;
      return;
    }
    if (!e.isPrimary || e.button !== 0) return;
    viewport.focus();
    viewport.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ox: offsetX,
      oy: offsetY,
      moved: false,
    };
  });
  viewport.addEventListener("pointermove", function (e) {
    if (!drag) {
      if (e.pointerType === "mouse") select(point(e));
      return;
    }
    if (e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.moved) {
      offsetX = drag.ox + dx;
      offsetY = drag.oy + dy;
      viewport.classList.add("is-dragging");
      draw();
    }
  });
  viewport.addEventListener("pointerup", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    var click =
      !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 6;
    drag = null;
    viewport.classList.remove("is-dragging");
    viewport.releasePointerCapture(e.pointerId);
    var p = point(e);
    if (click && p) {
      select(p);
      submitPixel(p.x, p.y, color);
    }
  });
  function cancel() {
    drag = null;
    viewport.classList.remove("is-dragging");
  }
  viewport.addEventListener("pointercancel", cancel);
  viewport.addEventListener("lostpointercapture", cancel);
  viewport.addEventListener("keydown", function (e) {
    var directions = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (directions[e.key]) {
      e.preventDefault();
      var p = selected || { x: 0, y: 0 },
        d = directions[e.key];
      select({
        x: Math.max(0, Math.min(config.columns - 1, p.x + d[0])),
        y: Math.max(0, Math.min(config.rows - 1, p.y + d[1])),
      });
    } else if ((e.key === "Enter" || e.key === " ") && selected) {
      e.preventDefault();
      submitPixel(selected.x, selected.y, color);
    }
  });
  window.SPLACE_ROOM_CONTEXT = {
    roomId: roomId,
    buildingId: buildingId,
    floorId: floorId,
    config: config,
    submitPixel: submitPixel,
    applyPixel: applyPixel,
    replaceSnapshot: replaceSnapshot,
    getPixels: function () {
      return state.getPixels();
    },
    getSnapshot: function () {
      return state.getSnapshot();
    },
    // 1회 연결. 유효한 원격 스냅샷으로 시작하고 로컬 저장을 중지합니다.
    connectRemote: function (submit, snapshot) {
      if (
        pending ||
        remoteSubmit ||
        typeof submit !== "function" ||
        !state.replaceSnapshot(snapshot)
      )
        return false;
      remoteSubmit = submit;
      $("roomConnection").textContent = remoteMode
        ? "Firebase 연결 확인 중…"
        : "외부 어댑터 연결 · 연결 상태와 동기화는 어댑터에서 관리합니다.";
      $("roomStatsSource").textContent = remoteMode
        ? "Firestore에 저장된 호실 픽셀 기준"
        : "현재 호실에 적용된 외부 데이터 기준";
      changed();
      return true;
    },
  };
  function refreshLocalState() {
    if (remoteMode || remoteSubmit || pending) return;
    try {
      var saved = local.load();
      var empty = createRoomState(roomId, config).getSnapshot();
      if (!replaceSnapshot(saved === null ? empty : saved)) {
        feedback(
          "다른 탭의 저장 형식을 읽지 못했습니다. 현재 화면을 유지합니다.",
        );
      }
    } catch (error) {
      feedback("호실 저장 내용을 다시 불러오지 못했습니다.");
    }
    var nextDeadline = Number(readSavedText(cooldownKey));
    if (Number.isFinite(nextDeadline))
      deadline = Math.max(
        deadline,
        Math.min(nextDeadline, Date.now() + cooldownMs),
      );
    tick();
  }
  window.addEventListener("storage", function (event) {
    if (
      event.key === null ||
      event.key === local.storageKey ||
      event.key === cooldownKey
    )
      refreshLocalState();
  });
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) refreshLocalState();
  });
  if (remoteMode) {
    getFirebaseClient()
      .then(async function (client) {
        var location = {
          buildingId: buildingId,
          floorId: floorId,
          roomId: roomId,
        };
        var loaded = await Promise.all([
          client.loadRoomSnapshot(location, config),
          client.getCooldownRemaining(),
        ]);
        if (!replaceSnapshot(loaded[0]))
          throw new Error("Firestore 스냅샷을 적용하지 못했습니다.");
        deadline = Date.now() + loaded[1];
        tick();
        if (
          !window.SPLACE_ROOM_CONTEXT.connectRemote(function (attempt) {
            return client.submitRoomPixel(location, config, attempt);
          }, loaded[0])
        )
          throw new Error("Firebase 원격 저장소를 연결하지 못했습니다.");
        client.watchWhilePageOpen(function () {
          remoteConnected = false;
          $("roomConnection").textContent = "Firebase 연결 확인 중…";
          return client.subscribeRoomPixels(
            location,
            config,
            function (snapshot, online) {
              remoteConnected = online;
              $("roomConnection").textContent = online
                ? "Firebase 연결됨 · 픽셀 변경이 실시간으로 공유됩니다."
                : "Firebase 연결 확인 중…";
              if (online && !replaceSnapshot(snapshot))
                feedback("Firebase에서 받은 픽셀 자료를 적용하지 못했습니다.");
            },
            function () {
              remoteConnected = false;
              $("roomConnection").textContent = "Firebase 실시간 연결 오류";
              feedback("Firebase 연결을 확인한 뒤 다시 열어 주세요.");
            },
          );
        });
      })
      .catch(function (error) {
        $("roomConnection").textContent = "Firebase 연결 실패";
        feedback("Firebase 자료를 불러오지 못했습니다: " + error.message);
      });
  }
  updatePalette();
  resize();
  renderStats();
  tick();
  new ResizeObserver(resize).observe(viewport);
  setInterval(tick, 100);
  document.dispatchEvent(
    new CustomEvent("splace:room-ready", {
      detail: window.SPLACE_ROOM_CONTEXT,
    }),
  );
});
