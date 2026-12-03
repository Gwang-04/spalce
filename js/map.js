// 지도 표시·좌표 변환·탐색을 담당합니다. 색칠과 저장은 campus-editor/state.js가 담당합니다.
function mountCampusMap(options) {
  var mapSize = SPLACE_DATA.canvas.columns + " × " + SPLACE_DATA.canvas.rows;
  document.querySelectorAll("[data-campus-size]").forEach(function (label) {
    label.textContent = mapSize;
  });
  document.querySelector(".map-display-controls").innerHTML = `
            <div class="segmented" aria-label="지도 레이어">
              <button type="button" data-map-mode="art" aria-pressed="true">
                작품
              </button>
              <button
                type="button"
                data-map-mode="ownership"
                aria-pressed="false"
              >
                학과 점유
              </button>
              <button type="button" data-map-mode="map" aria-pressed="false">
                배경 지도
              </button>
            </div>
            <label class="check-label">
              <input id="showRegions" type="checkbox" checked />
              영역 경계
            </label>
            <label class="check-label">
              <input id="showLabels" type="checkbox" checked />
              건물명
            </label>
            <label class="grid-control">
              격자
              <select id="gridMode" aria-label="픽셀 격자 표시">
                <option value="auto">자동</option>
                <option value="on">항상</option>
                <option value="off">끔</option>
              </select>
            </label>
            <label class="opacity-control">
              작품
              <input
                id="artOpacity"
                type="range"
                min="0"
                max="100"
                value="90"
              />
              <output id="artOpacityValue" for="artOpacity">90%</output>
            </label>
            <label class="opacity-control">
              지도
              <input
                id="mapOpacity"
                type="range"
                min="20"
                max="100"
                value="100"
              />
              <output id="mapOpacityValue" for="mapOpacity">100%</output>
            </label>
          
  `;
  var host = document.getElementById("campusMap");
  host.innerHTML =
    '<div id="mapViewport" class="map-viewport" tabindex="0" aria-label="캠퍼스 공유 픽셀 지도">' +
    '<div id="mapScene" class="map-scene">' +
    '<img id="campusMapImage" class="campus-map-image" src="' +
    SPLACE_DATA.campusMap.image +
    '" width="1520" height="1190" alt="숭실대학교 전체 캠퍼스와 숭실대입구역 주변의 건물 윤곽, 길, 녹지가 표시된 평면 지도" draggable="false">' +
    '<div id="pixelCanvasMount" class="pixel-layer-mount"><canvas id="campusPixelPreview" role="img" aria-label="캠퍼스 지도 픽셀 작품"></canvas></div>' +
    '<div id="mapLabelLayer" class="map-label-layer"></div>' +
    '<div id="territoryLayer" class="territory-layer"></div><div id="mapGrid" class="map-grid" hidden></div>' +
    '<div id="pixelCursor" class="pixel-cursor" hidden></div></div></div>' +
    '<div class="map-heading-label">SOONGSIL<span>서울캠퍼스</span></div>' +
    '<div class="map-tools" aria-label="지도 크기">' +
    '<button id="mapZoomIn" class="map-tool" type="button" aria-label="지도 확대" title="확대"><img src="assets/icons/zoom-in.svg" alt=""></button>' +
    '<span id="mapZoomLevel" class="map-zoom-level" aria-live="polite">100%</span>' +
    '<button id="mapZoomOut" class="map-tool" type="button" aria-label="지도 축소" title="축소" disabled><img src="assets/icons/zoom-out.svg" alt=""></button>' +
    '<button id="mapReset" class="map-tool" type="button" aria-label="지도 전체 보기" title="전체 보기"><img src="assets/icons/scan.svg" alt=""></button>' +
    '<button id="mapFullscreen" class="map-tool" type="button" aria-label="지도 전체 화면" title="전체 화면" aria-pressed="false"><img src="assets/icons/maximize.svg" alt=""></button></div>' +
    '<span class="map-north" aria-label="위쪽이 북쪽">N ↑</span>' +
    '<div class="map-scale"><span id="mapScaleBar"></span><span id="mapScaleText"></span></div>' +
    '<span id="mapPosition" class="map-corner-label">' +
    mapSize +
    " PIXELS</span>" +
    '<a class="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';

  var viewport = document.getElementById("mapViewport");
  var scene = document.getElementById("mapScene");
  var canvas = document.getElementById("campusPixelPreview");
  var layer = document.getElementById("pixelCanvasMount");
  var territoryLayer = document.getElementById("territoryLayer");
  var cursor = document.getElementById("pixelCursor");
  var grid = document.getElementById("mapGrid");
  var labelLayer = document.getElementById("mapLabelLayer");
  var modeButtons = document.querySelectorAll("[data-map-mode]");
  var regionsToggle = document.getElementById("showRegions");
  var gridMode = document.getElementById("gridMode");
  var labelsToggle = document.getElementById("showLabels");
  var opacitySlider = document.getElementById("artOpacity");
  var mapOpacitySlider = document.getElementById("mapOpacity");
  var mapImage = document.getElementById("campusMapImage");
  var saved = readSavedObject("splaceMapPreferences") || {};
  var mode =
    saved.mode === "ownership" || saved.mode === "map" ? saved.mode : "art";
  var zoom = 1;
  var zoomLevels = [
    1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 12, 16, 20, 24, 28, 32,
  ];
  var maxZoom = zoomLevels[zoomLevels.length - 1];
  var gridMinCellSize = 6;
  var selectedBuilding = null;
  var selectedPixel = null;
  var editorReady = false;
  var painting = false;
  var paintHandler = null;
  var beforePainting = null;
  var drag = null;
  var suppressClick = false;
  canvas.width = SPLACE_DATA.canvas.columns;
  canvas.height = SPLACE_DATA.canvas.rows;
  regionsToggle.checked =
    typeof saved.regions === "boolean" ? saved.regions : true;
  gridMode.value = "auto";
  if (["auto", "on", "off"].indexOf(saved.gridMode) !== -1) {
    gridMode.value = saved.gridMode;
  } else if (typeof saved.grid === "boolean") {
    gridMode.value = saved.grid ? "on" : "off";
  }
  labelsToggle.checked =
    typeof saved.labels === "boolean" ? saved.labels : true;
  mapOpacitySlider.value =
    Number.isInteger(saved.mapOpacity) &&
    saved.mapOpacity >= 20 &&
    saved.mapOpacity <= 100
      ? saved.mapOpacity
      : 100;
  opacitySlider.value =
    Number.isInteger(saved.opacity) &&
    saved.opacity >= 0 &&
    saved.opacity <= 100
      ? saved.opacity
      : 90;
  grid.style.backgroundSize =
    100 / canvas.width + "% " + 100 / canvas.height + "%";

  function renderPixels() {
    if (editorReady) return;
    var context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    var pixels = getPixelSnapshot();
    for (var i = 0; i < pixels.length; i++) {
      var pixel = pixels[i];
      context.fillStyle =
        mode === "ownership"
          ? getDepartmentById(pixel.departmentId).color
          : pixel.color;
      context.fillRect(pixel.x, pixel.y, 1, 1);
    }
    canvas.setAttribute(
      "aria-label",
      (mode === "ownership" ? "소유 학과별" : "그림 색상별") +
        " 캠퍼스 픽셀 지도, " +
        pixels.length +
        "개 픽셀 (초기 예시 포함)",
    );
  }

  function savePreferences() {
    writeSavedObject("splaceMapPreferences", {
      mode: mode,
      regions: regionsToggle.checked,
      gridMode: gridMode.value,
      labels: labelsToggle.checked,
      opacity: Number(opacitySlider.value),
      mapOpacity: Number(mapOpacitySlider.value),
    });
  }
  function updateLayers() {
    layer.hidden = mode === "map";
    layer.style.opacity = Number(opacitySlider.value) / 100;
    opacitySlider.disabled = mode === "map" || painting;
    document.getElementById("artOpacityValue").textContent =
      opacitySlider.value + "%";
    territoryLayer.classList.toggle("hide-outlines", !regionsToggle.checked);
    mapImage.style.opacity = Number(mapOpacitySlider.value) / 100;
    document.getElementById("mapOpacityValue").textContent =
      mapOpacitySlider.value + "%";
    territoryLayer.classList.toggle("hide-labels", !labelsToggle.checked);
    labelLayer.hidden = !labelsToggle.checked;
    updateMapDetails();
    for (var i = 0; i < modeButtons.length; i++) {
      modeButtons[i].setAttribute(
        "aria-pressed",
        modeButtons[i].getAttribute("data-map-mode") === mode
          ? "true"
          : "false",
      );
    }
    renderPixels();
  }

  function renderTerritories() {
    territoryLayer.replaceChildren();
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 " + canvas.width + " " + canvas.height);
    svg.setAttribute("class", "territory-shapes");
    svg.setAttribute("aria-hidden", "true");
    territoryLayer.appendChild(svg);
    for (var i = 0; i < SPLACE_DATA.buildings.length; i++) {
      var building = SPLACE_DATA.buildings[i];
      var territory = building.territory;
      var winner = getWinner(getCanvasStats(building.id).occupancy);
      var color = winner.department ? winner.department.color : "#7c8490";
      var outline = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "polygon",
      );
      outline.setAttribute("class", "territory-outline");
      outline.setAttribute(
        "points",
        territory.points
          .map(function (point) {
            return point.join(",");
          })
          .join(" "),
      );
      outline.style.setProperty("--winner-color", color);
      outline.classList.toggle(
        "is-selected",
        !!selectedBuilding && selectedBuilding.id === building.id,
      );
      outline.setAttribute("data-building-id", building.id);
      svg.appendChild(outline);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "building-marker " + building.markerClass;
      button.style.left =
        ((territory.x + territory.width / 2) / canvas.width) * 100 + "%";
      button.style.top =
        (Math.max(0, territory.y - 4 * SPLACE_CAMPUS_SUBDIVISION) /
          canvas.height) *
          100 +
        "%";
      button.style.setProperty("--winner-color", color);
      button.setAttribute("data-building-id", building.id);
      var isSelected =
        !!selectedBuilding && selectedBuilding.id === building.id;
      var entrance =
        isSelected && options.getBuildingEntranceFloor
          ? options.getBuildingEntranceFloor(building.id)
          : null;
      button.classList.toggle("opens-floor", !!entrance);
      if (entrance) button.setAttribute("data-entrance-floor", entrance.id);
      button.setAttribute(
        "aria-label",
        building.name +
          (entrance ? " " + entrance.name + " 구조도 열기" : " 영역 선택"),
      );
      button.setAttribute("aria-pressed", isSelected ? "true" : "false");
      button.title = entrance
        ? building.name + " " + entrance.name + " 구조도 열기"
        : building.name + " · " + getWinnerName(winner, true);
      var pin = createUIElement("span", "marker-pin", building.code);
      button.appendChild(pin);
      var name = createUIElement("span", "marker-name", building.name);
      button.appendChild(name);
      button.addEventListener("click", function () {
        if (editorReady || painting) return;
        var buildingId = this.getAttribute("data-building-id");
        var floorId = this.getAttribute("data-entrance-floor");
        if (floorId) {
          location.href = makeFloorUrl(buildingId, floorId);
          return;
        }
        focusBuilding(getBuildingById(buildingId));
        // 마커를 다시 그린 후에도 Enter/Space로 같은 마커를 열 수 있습니다.
        var activeMarker = territoryLayer.querySelector(
          '.building-marker[aria-pressed="true"]',
        );
        if (activeMarker) activeMarker.focus({ preventScroll: true });
      });
      territoryLayer.appendChild(button);
    }
    updateMapDetails();
  }

  function renderMapLabels() {
    var mainNames = ["베어드홀", "조만식기념관", "한경직기념관", "중앙도서관"];
    var features = SPLACE_GEOGRAPHY.features;
    // 교통 표시는 실제 점 좌표에 놓고, 건물명 표시 설정과 함께 숨깁니다.
    var transit = features.filter(function (feature) {
      return feature.geometry.type === "Point";
    });
    transit.sort(function (a, b) {
      if (a.properties.kind === b.properties.kind) return 0;
      return a.properties.kind === "subway-station" ? -1 : 1;
    });
    for (var transitIndex = 0; transitIndex < transit.length; transitIndex++) {
      var place = transit[transitIndex];
      var location = geoToMapPoint(
        place.geometry.coordinates[0],
        place.geometry.coordinates[1],
      );
      var transitLabel = createUIElement("span", "map-place-label");
      transitLabel.setAttribute("data-detail", "transit");
      transitLabel.setAttribute("data-feature-id", place.id);
      transitLabel.style.left = location.x + "%";
      transitLabel.style.top = location.y + "%";
      if (place.properties.kind === "subway-station") {
        transitLabel.classList.add("map-subway-station");
        var lineNumber = createUIElement("span", "map-transit-symbol", "7");
        transitLabel.appendChild(lineNumber);
        transitLabel.appendChild(
          document.createTextNode(place.properties.name + "역"),
        );
        transitLabel.setAttribute(
          "aria-label",
          "7호선 " + place.properties.name + "역",
        );
      } else {
        transitLabel.classList.add("map-subway-exit");
        transitLabel.textContent = place.properties.ref;
        transitLabel.title = place.properties.name;
        transitLabel.setAttribute("aria-label", place.properties.name);
      }
      labelLayer.appendChild(transitLabel);
    }
    for (var i = 0; i < features.length; i++) {
      var feature = features[i];
      if (
        feature.properties.kind !== "building" ||
        !feature.properties.name ||
        (!feature.properties.campusBuilding &&
          feature.properties.name !== "중앙도서관")
      )
        continue;
      if (
        SPLACE_DATA.buildings.some(function (building) {
          return building.footprintId === feature.id;
        })
      )
        continue;
      var coordinates = feature.geometry.coordinates[0];
      var xs = coordinates.map(function (point) {
        return point[0];
      });
      var ys = coordinates.map(function (point) {
        return point[1];
      });
      var point = geoToMapPoint(
        (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2,
        (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2,
      );
      var label = createUIElement("span", "map-place-label");
      label.setAttribute(
        "data-detail",
        mainNames.indexOf(feature.properties.name) === -1 ? "minor" : "major",
      );
      label.style.left = point.x + "%";
      label.style.top = point.y + "%";
      label.textContent = feature.properties.name;
      labelLayer.appendChild(label);
    }
    var landmarks = [
      { name: "대운동장", longitude: 126.95609, latitude: 37.49733 },
      { name: "상도로", longitude: 126.95491, latitude: 37.49466 },
      { name: "사당로", longitude: 126.95742, latitude: 37.49515 },
    ];
    for (var j = 0; j < landmarks.length; j++) {
      var landmark = landmarks[j];
      var position = geoToMapPoint(landmark.longitude, landmark.latitude);
      var text = createUIElement("span", "map-place-label map-landmark-label");
      text.setAttribute("data-detail", "major");
      text.style.left = position.x + "%";
      text.style.top = position.y + "%";
      text.textContent = landmark.name;
      labelLayer.appendChild(text);
    }
  }
  function overlaps(a, b) {
    return (
      a.left < b.right + 6 &&
      a.right + 6 > b.left &&
      a.top < b.bottom + 5 &&
      a.bottom + 5 > b.top
    );
  }
  function updateLabelVisibility() {
    var view = viewport.getBoundingClientRect();
    var tools = host.querySelector(".map-tools").getBoundingClientRect();
    var heading = host
      .querySelector(".map-heading-label")
      .getBoundingClientRect();
    var station = labelLayer.querySelector(".map-subway-station");
    var stationRect = null;
    if (station && labelsToggle.checked) {
      station.hidden = false;
      stationRect = station.getBoundingClientRect();
    }
    var markers = territoryLayer.querySelectorAll(".building-marker");
    for (var markerIndex = 0; markerIndex < markers.length; markerIndex++) {
      var marker = markers[markerIndex];
      marker.classList.remove("name-below", "name-beside");
      var nameLabel = marker.querySelector(".marker-name");
      var name = nameLabel.getBoundingClientRect();
      if (
        name.top < view.top + 6 ||
        overlaps(name, tools) ||
        overlaps(name, heading)
      )
        marker.classList.add("name-below");
      if (
        stationRect &&
        overlaps(nameLabel.getBoundingClientRect(), stationRect)
      ) {
        marker.classList.add("name-beside");
        var beside = nameLabel.getBoundingClientRect();
        if (
          beside.right > view.right ||
          overlaps(beside, tools) ||
          overlaps(beside, heading) ||
          overlaps(beside, stationRect)
        ) {
          marker.classList.remove("name-beside");
        }
      }
    }
    var accepted = [];
    var protectedLabels = host.querySelectorAll(
      ".marker-name, .map-tools, .map-heading-label",
    );
    for (var i = 0; i < protectedLabels.length; i++) {
      if (protectedLabels[i].getBoundingClientRect().width)
        accepted.push(protectedLabels[i].getBoundingClientRect());
    }
    var labels = labelLayer.querySelectorAll(".map-place-label");
    // 교통과 주요 이름을 먼저 배치하고, 겹치지 않는 세부 이름을 추가합니다.
    var ordered = Array.from(labels).sort(function (a, b) {
      var priority = { transit: 0, major: 1, minor: 2 };
      return (
        priority[a.getAttribute("data-detail")] -
        priority[b.getAttribute("data-detail")]
      );
    });
    for (var j = 0; j < ordered.length; j++) {
      var label = ordered[j];
      label.hidden =
        !labelsToggle.checked ||
        (zoom < 2 && label.getAttribute("data-detail") === "minor");
      if (label.hidden) continue;
      var rect = label.getBoundingClientRect();
      if (
        rect.right < view.left ||
        rect.left > view.right ||
        rect.bottom < view.top ||
        rect.top > view.bottom ||
        accepted.some(function (other) {
          return overlaps(rect, other);
        })
      )
        label.hidden = true;
      else accepted.push(rect);
    }
  }
  function updateMapDetails() {
    var sceneWidth = scene.getBoundingClientRect().width;
    grid.hidden =
      gridMode.value === "off" ||
      (gridMode.value === "auto" &&
        sceneWidth / canvas.width < gridMinCellSize);
    var bounds = SPLACE_DATA.campusMap.bounds;
    var meters =
      (bounds.east - bounds.west) *
      111320 *
      Math.cos((((bounds.north + bounds.south) / 2) * Math.PI) / 180);
    var pixelsPerMeter = sceneWidth / meters;
    var distance =
      [100, 50, 20, 10, 5, 2, 1].find(function (length) {
        return length * pixelsPerMeter <= 110;
      }) || 1;
    document.getElementById("mapScaleBar").style.width =
      distance * pixelsPerMeter + "px";
    document.getElementById("mapScaleText").textContent =
      "약 " + distance + " m";
    requestAnimationFrame(updateLabelVisibility);
  }

  function setZoom(nextZoom, anchor) {
    anchor = anchor || {
      x: viewport.clientWidth / 2,
      y: viewport.clientHeight / 2,
    };
    var centerX = (viewport.scrollLeft + anchor.x) / scene.offsetWidth;
    var centerY = (viewport.scrollTop + anchor.y) / scene.offsetHeight;
    zoom = Math.max(1, Math.min(maxZoom, nextZoom));
    scene.style.width = zoom * 100 + "%";
    viewport.scrollLeft = centerX * scene.offsetWidth - anchor.x;
    viewport.scrollTop = centerY * scene.offsetHeight - anchor.y;
    viewport.classList.toggle("is-zoomed", zoom > 1);
    document.getElementById("mapZoomLevel").textContent =
      Math.round(zoom * 100) + "%";
    document.getElementById("mapZoomIn").disabled = zoom === maxZoom;
    document.getElementById("mapZoomOut").disabled = zoom === 1;
    updateMapDetails();
  }
  function changeZoom(direction, anchor) {
    var index = zoomLevels.findIndex(function (level) {
      return direction > 0 ? level > zoom : level >= zoom;
    });
    if (direction < 0) index = Math.max(0, index - 1);
    if (index >= 0) setZoom(zoomLevels[index], anchor);
  }
  function getPaintZoom() {
    // 확대 직후 한 칸이 약 8 CSS 픽셀로 보이게 합니다.
    return Math.max(zoom, Math.ceil((8 * canvas.width) / viewport.clientWidth));
  }
  function focusBuilding(building, scrollToMap) {
    if (!building) return;
    selectedPixel = null;
    cursor.hidden = true;
    window.SPLACE_MAP_CONTEXT.selectedPixel = null;
    renderPixelInspector(null);
    if (options.onPixelSelect) options.onPixelSelect(null);
    document.dispatchEvent(
      new CustomEvent("splace:pixel-selected", { detail: null }),
    );
    selectedBuilding = building;
    selectBuilding(building.id);
    setZoom(3);
    viewport.scrollLeft =
      (building.mapPoint.x / 100) * scene.offsetWidth -
      viewport.clientWidth / 2;
    viewport.scrollTop =
      (building.mapPoint.y / 100) * scene.offsetHeight -
      viewport.clientHeight / 2;
    writeSavedObject("splaceMapFocus", {
      canvasId: SPLACE_DATA.canvas.id,
      buildingId: building.id,
    });
    renderTerritories();
    document.getElementById("mapPosition").textContent =
      building.name + " · CAMPUS CANVAS";
    if (scrollToMap !== false) {
      host.scrollIntoView({ block: "center" });
      viewport.focus({ preventScroll: true });
    }
    if (options.onBuildingSelect) options.onBuildingSelect(building);
  }
  function selectPixel(pixel, center) {
    selectedPixel = pixel;
    cursor.hidden = false;
    cursor.style.left = (pixel.x / canvas.width) * 100 + "%";
    cursor.style.top = (pixel.y / canvas.height) * 100 + "%";
    cursor.style.width = 100 / canvas.width + "%";
    cursor.style.height = 100 / canvas.height + "%";
    window.SPLACE_MAP_CONTEXT.selectedPixel = { x: pixel.x, y: pixel.y };
    renderPixelInspector(pixel);
    document.getElementById("mapPosition").textContent =
      "X " + pixel.x + " · Y " + pixel.y;
    if (center) {
      setZoom(getPaintZoom());
      viewport.scrollLeft =
        ((pixel.x + 0.5) / canvas.width) * scene.offsetWidth -
        viewport.clientWidth / 2;
      viewport.scrollTop =
        ((pixel.y + 0.5) / canvas.height) * scene.offsetHeight -
        viewport.clientHeight / 2;
    }
    if (options.onPixelSelect) options.onPixelSelect(pixel);
    document.dispatchEvent(
      new CustomEvent("splace:pixel-selected", {
        detail: { x: pixel.x, y: pixel.y },
      }),
    );
  }
  function resetView() {
    selectedBuilding = null;
    selectedPixel = null;
    cursor.hidden = true;
    renderPixelInspector(null);
    setZoom(1);
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
    writeSavedObject("splaceMapFocus", {
      canvasId: SPLACE_DATA.canvas.id,
      buildingId: null,
    });
    renderTerritories();
    document.getElementById("mapPosition").textContent = mapSize + " PIXELS";
    window.SPLACE_MAP_CONTEXT.selectedPixel = null;
    if (options.onBuildingSelect) options.onBuildingSelect(null);
    if (options.onPixelSelect) options.onPixelSelect(null);
    document.dispatchEvent(
      new CustomEvent("splace:pixel-selected", { detail: null }),
    );
  }

  document.getElementById("mapZoomIn").addEventListener("click", function () {
    changeZoom(1);
  });
  document.getElementById("mapZoomOut").addEventListener("click", function () {
    changeZoom(-1);
  });
  document.getElementById("mapReset").addEventListener("click", resetView);
  function applyDisplayPreferences() {
    updateLayers();
    savePreferences();
  }
  for (var i = 0; i < modeButtons.length; i++) {
    modeButtons[i].addEventListener("click", function () {
      mode = this.getAttribute("data-map-mode");
      applyDisplayPreferences();
    });
  }
  regionsToggle.addEventListener("change", applyDisplayPreferences);
  gridMode.addEventListener("change", applyDisplayPreferences);
  labelsToggle.addEventListener("change", applyDisplayPreferences);
  mapOpacitySlider.addEventListener("input", applyDisplayPreferences);
  opacitySlider.addEventListener("input", applyDisplayPreferences);
  viewport.addEventListener(
    "wheel",
    function (event) {
      if (event.ctrlKey || editorReady) return;
      event.preventDefault();
      var rect = viewport.getBoundingClientRect();
      changeZoom(event.deltaY < 0 ? 1 : -1, {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    },
    { passive: false },
  );
  viewport.addEventListener("mousedown", function (event) {
    if (event.button !== 0 || event.target.closest("button") || editorReady)
      return;
    suppressClick = false;
    viewport.focus({ preventScroll: true });
    drag = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    if (zoom > 1) {
      viewport.classList.add("is-dragging");
      event.preventDefault();
    }
  });
  document.addEventListener("mousemove", function (event) {
    if (!drag) return;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 5)
      suppressClick = true;
    viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    viewport.scrollTop = drag.top - (event.clientY - drag.y);
  });
  function stopDrag() {
    drag = null;
    viewport.classList.remove("is-dragging");
  }
  document.addEventListener("mouseup", stopDrag);
  window.addEventListener("blur", stopDrag);
  viewport.addEventListener("scroll", updateLabelVisibility);
  new ResizeObserver(updateMapDetails).observe(viewport);
  viewport.addEventListener("keydown", function (event) {
    if (editorReady || event.target !== viewport) return;
    if (painting) {
      var directions = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      var step = directions[event.key];
      if (step) {
        var current = selectedPixel || {
          x: Math.floor(
            ((viewport.scrollLeft + viewport.clientWidth / 2) /
              scene.offsetWidth) *
              canvas.width,
          ),
          y: Math.floor(
            ((viewport.scrollTop + viewport.clientHeight / 2) /
              scene.offsetHeight) *
              canvas.height,
          ),
        };
        selectPixel(
          {
            x: Math.max(0, Math.min(canvas.width - 1, current.x + step[0])),
            y: Math.max(0, Math.min(canvas.height - 1, current.y + step[1])),
          },
          true,
        );
        event.preventDefault();
        return;
      }
      if ((event.key === "Enter" || event.key === " ") && selectedPixel) {
        event.preventDefault();
        paintHandler(selectedPixel);
        return;
      }
    }
    if (event.key === "+" || event.key === "=") changeZoom(1);
    else if (event.key === "-") changeZoom(-1);
    else if (event.key === "Home") resetView();
    else if (event.key === "ArrowLeft") viewport.scrollLeft -= 60;
    else if (event.key === "ArrowRight") viewport.scrollLeft += 60;
    else if (event.key === "ArrowUp") viewport.scrollTop -= 60;
    else if (event.key === "ArrowDown") viewport.scrollTop += 60;
    else return;
    event.preventDefault();
  });
  viewport.addEventListener("dblclick", function (event) {
    if (editorReady || painting || event.target.closest("button")) return;
    var rect = viewport.getBoundingClientRect();
    setZoom(zoom + 1, {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  });
  document
    .getElementById("mapFullscreen")
    .addEventListener("click", async function () {
      try {
        if (document.fullscreenElement === host)
          await document.exitFullscreen();
        else await host.requestFullscreen();
      } catch (error) {
        showNotice("이 브라우저에서는 지도 전체 화면을 사용할 수 없습니다.");
      }
    });
  document.addEventListener("fullscreenchange", function () {
    var active = document.fullscreenElement === host;
    var button = document.getElementById("mapFullscreen");
    button.setAttribute("aria-pressed", active ? "true" : "false");
    button.setAttribute(
      "aria-label",
      active ? "지도 전체 화면 종료" : "지도 전체 화면",
    );
    button.title = active ? "전체 화면 종료" : "전체 화면";
    updateMapDetails();
  });
  mapImage.addEventListener("error", function () {
    showNotice(
      "평면 지도 파일을 불러오지 못했습니다. assets 폴더를 확인해 주세요.",
    );
  });
  viewport.addEventListener("click", function (event) {
    if (event.target.closest("button") || editorReady) return;
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    var rect = scene.getBoundingClientRect();
    var x = Math.floor(
      ((event.clientX - rect.left) / rect.width) * canvas.width,
    );
    var y = Math.floor(
      ((event.clientY - rect.top) / rect.height) * canvas.height,
    );
    if (x >= 0 && x < canvas.width && y >= 0 && y < canvas.height) {
      var pixel = { x: x, y: y };
      if (
        painting &&
        zoom < maxZoom &&
        rect.width / canvas.width < gridMinCellSize
      ) {
        var view = viewport.getBoundingClientRect();
        setZoom(getPaintZoom(), {
          x: event.clientX - view.left,
          y: event.clientY - view.top,
        });
        selectPixel(pixel);
        return;
      }
      selectPixel(pixel);
      if (painting && paintHandler) paintHandler(pixel);
    }
  });

  function setPaintMode(active) {
    if (editorReady || (active && !paintHandler)) return false;
    if (painting === active) return true;
    if (active) {
      beforePainting = { mode: mode, opacity: opacitySlider.value };
      mode = "art";
      opacitySlider.value = 100;
    } else if (beforePainting) {
      mode = beforePainting.mode;
      opacitySlider.value = beforePainting.opacity;
    }
    painting = active;
    host.classList.toggle("is-painting", active);
    for (var i = 0; i < modeButtons.length; i++)
      modeButtons[i].disabled = active;
    labelsToggle.disabled = active;
    regionsToggle.disabled = active;
    updateLayers();
    return true;
  }

  // 이 객체는 화면 연결 규약입니다. 서버 인증이나 픽셀 편집 엔진이 아닙니다.
  window.SPLACE_MAP_CONTEXT = {
    canvasId: SPLACE_DATA.canvas.id,
    columns: canvas.width,
    rows: canvas.height,
    coordinateVersion: SPLACE_DATA.canvas.coordinateVersion,
    mapBounds: SPLACE_DATA.campusMap.bounds,
    mountElementId: "pixelCanvasMount",
    user: getLoginUser(),
    selectedPixel: null,
    getPixels: getPixelSnapshot,
    refreshSnapshot: replacePixelSnapshot,
    setPaintHandler: function (handler) {
      paintHandler = handler;
    },
    setPaintMode: setPaintMode,
    isPainting: function () {
      return painting;
    },
    getSelectedBuildingId: function () {
      return selectedBuilding ? selectedBuilding.id : null;
    },
    activateEditor: function () {
      if (!options.allowEditor) return false;
      setPaintMode(false);
      mode = "art";
      labelsToggle.checked = false;
      regionsToggle.checked = false;
      updateLayers();
      editorReady = true;
      canvas.hidden = true;
      cursor.hidden = true;
      layer.setAttribute("data-editor-ready", "true");
      host.classList.add("has-editor");
      for (var i = 0; i < modeButtons.length; i++)
        modeButtons[i].disabled = true;
      var status = document.getElementById("editorStatus");
      if (status) status.textContent = "픽셀 편집 모듈 연결됨";
      document.dispatchEvent(new CustomEvent("splace:external-map-editor"));
      return true;
    },
  };
  document.addEventListener("splace:pixels-changed", function () {
    renderPixels();
    renderTerritories();
    renderPixelInspector(selectedPixel);
    if (options.onSnapshotChange) options.onSnapshotChange();
  });
  renderMapLabels();
  updateLayers();
  renderTerritories();
  if (options.building) focusBuilding(options.building, false);
  if (options.pixel) selectPixel(options.pixel, true);
  document.dispatchEvent(
    new CustomEvent("splace:map-ready", { detail: window.SPLACE_MAP_CONTEXT }),
  );
  return { focusBuilding: focusBuilding, reset: resetView };
}
