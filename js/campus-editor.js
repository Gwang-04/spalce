// 메인·건물·캠퍼스 편집 화면에서 같은 팔레트와 저장 코드를 사용합니다.
document.addEventListener("splace:map-ready", function (event) {
  var map = event.detail;
  var root = document.getElementById("campusEditor");
  if (!root) return;
  var user = getLoginUser();
  if (!user) return;
  root.innerHTML = `
    <div class="campus-editor-heading">
      <div><h2>캠퍼스에 색칠하기</h2><p>색상을 고르고 지도 한 칸을 클릭하세요.</p></div>
      <div class="segmented" aria-label="지도 조작 모드">
        <button id="campusBrowseMode" type="button" aria-pressed="true">건물 둘러보기</button>
        <button id="campusPaintMode" type="button" aria-pressed="false">지도에 색칠</button>
      </div>
    </div>
    <div id="campusPalette" class="campus-palette" role="group" aria-label="캠퍼스 16색 팔레트"></div>
    <div class="campus-editor-meta">
      <span>선택 색상 <strong id="campusPaintColor"></strong></span>
      <span id="campusPaintCoordinates">지도에서 칸을 선택하세요</span>
      <strong id="campusPaintCooldown">색칠할 준비 완료</strong>
    </div>
    <progress id="campusPaintProgress" max="1" value="1" aria-label="다음 픽셀 입력까지 대기"></progress>
    <p id="campusPaintFeedback" role="status">색상을 선택하면 색칠 모드가 켜집니다. 건물에 들어가려면 둘러보기를 선택하세요.</p>
    <p class="campus-editor-help">클릭·탭으로 한 칸 색칠 · 드래그로 이동 · 휠/버튼으로 확대 · 방향키로 선택, Enter로 색칠<br>초기 예시 작품 포함 · 이 브라우저에 저장 · 다른 기기와 실시간 공유 미연결</p>
  `;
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
  var color = colors[11];
  var externalEditor = false;
  var palette = document.getElementById("campusPalette");
  var feedback = document.getElementById("campusPaintFeedback");
  function updatePalette() {
    palette.querySelectorAll("button").forEach(function (button) {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.color === color),
      );
    });
    document.getElementById("campusPaintColor").textContent = color;
  }
  function setMode(active) {
    if (externalEditor || !map.setPaintMode(active)) return false;
    document
      .getElementById("campusBrowseMode")
      .setAttribute("aria-pressed", String(!active));
    document
      .getElementById("campusPaintMode")
      .setAttribute("aria-pressed", String(active));
    root.classList.toggle("is-active", active);
    feedback.textContent = active
      ? "지도 위 원하는 칸을 클릭하세요. 작게 보이면 확대해서 찍을 수 있어요."
      : "건물 이름을 눌러 둘러볼 수 있어요. 색상을 고르면 다시 색칠 모드가 켜집니다.";
    var status = document.getElementById("editorStatus");
    if (status)
      status.textContent = active ? "지도 색칠 모드" : "건물 둘러보기 모드";
    return true;
  }
  colors.forEach(function (value) {
    var button = document.createElement("button");
    button.type = "button";
    button.dataset.color = value;
    button.style.backgroundColor = value;
    button.setAttribute("aria-label", "색상 " + value);
    button.title = value;
    button.addEventListener("click", function () {
      color = value;
      updatePalette();
      setMode(true);
    });
    palette.appendChild(button);
  });
  function tick() {
    var remaining = getCampusCooldown(user.studentId);
    document.getElementById("campusPaintCooldown").textContent = remaining
      ? (remaining / 1000).toFixed(1) + "초 후 다시 색칠"
      : "색칠할 준비 완료";
    document.getElementById("campusPaintProgress").value =
      1 - remaining / SPLACE_CAMPUS_CONFIG.cooldownMs;
  }
  function submitPixel(x, y, value) {
    if (externalEditor || !map.isPainting()) return false;
    var currentUser = getLoginUser();
    if (
      !currentUser ||
      currentUser.studentId !== user.studentId ||
      currentUser.departmentId !== user.departmentId
    ) {
      feedback.textContent =
        "로그인 정보가 변경되었습니다. 새로고침 후 다시 시도해 주세요.";
      return false;
    }
    var result = paintCampusPixel(x, y, value);
    feedback.textContent = result.message;
    tick();
    return result.ok;
  }
  map.setPaintHandler(function (point) {
    submitPixel(point.x, point.y, color);
  });
  document
    .getElementById("campusBrowseMode")
    .addEventListener("click", function () {
      setMode(false);
    });
  document
    .getElementById("campusPaintMode")
    .addEventListener("click", function () {
      setMode(true);
    });
  function showCoordinates(point) {
    document.getElementById("campusPaintCoordinates").textContent = point
      ? "X " + point.x + " · Y " + point.y
      : "지도에서 칸을 선택하세요";
  }
  document.addEventListener("splace:pixel-selected", function (event) {
    showCoordinates(event.detail);
  });
  document.addEventListener("splace:external-map-editor", function () {
    externalEditor = true;
    root.querySelectorAll("button").forEach(function (button) {
      button.disabled = true;
    });
    feedback.textContent = "외부 편집 모듈이 지도 입력을 관리합니다.";
  });
  window.SPLACE_CAMPUS_CONTEXT = {
    canvasId: map.canvasId,
    coordinateVersion: map.coordinateVersion,
    getPixels: getPixelSnapshot,
    submitPixel: submitPixel,
    setPaintMode: setMode,
    getRemainingMs: function () {
      return getCampusCooldown(user.studentId);
    },
  };
  updatePalette();
  showCoordinates(map.selectedPixel);
  setMode(root.dataset.startPainting === "true");
  tick();
  setInterval(tick, 100);
});
