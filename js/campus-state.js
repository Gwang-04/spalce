// 예전 작품을 바탕으로 표시하고 새 격자에서 칠한 칸만 저장합니다.
var SPLACE_CAMPUS_CONFIG = {
  storageKey: "splaceCampus:" + SPLACE_DATA.canvas.coordinateVersion,
  legacyStorageKey: "splaceCampus:" + SPLACE_CAMPUS_V2.coordinateVersion,
  cooldownMs: 1000,
};
var SPLACE_CAMPUS_SEED = getPixelSnapshot();
var SPLACE_CAMPUS_SNAPSHOT = null;

function createCampusSnapshot(pixels) {
  return {
    canvasId: SPLACE_DATA.canvas.id,
    coordinateVersion: SPLACE_DATA.canvas.coordinateVersion,
    columns: SPLACE_DATA.canvas.columns,
    rows: SPLACE_DATA.canvas.rows,
    updatedAt: SPLACE_DATA.updatedAt,
    pixels: pixels,
    cooldowns: {},
  };
}

function validateCampusSnapshot(snapshot, canvas) {
  canvas = canvas || SPLACE_DATA.canvas;
  if (
    !snapshot ||
    snapshot.canvasId !== SPLACE_DATA.canvas.id ||
    snapshot.coordinateVersion !== canvas.coordinateVersion ||
    snapshot.columns !== canvas.columns ||
    snapshot.rows !== canvas.rows ||
    !validatePixelSnapshot(snapshot.pixels, canvas) ||
    typeof snapshot.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(snapshot.updatedAt)) ||
    !snapshot.cooldowns ||
    typeof snapshot.cooldowns !== "object" ||
    Array.isArray(snapshot.cooldowns)
  )
    return false;
  for (var studentId in snapshot.cooldowns) {
    if (
      !/^\d{8}$/.test(studentId) ||
      !Number.isFinite(snapshot.cooldowns[studentId]) ||
      snapshot.cooldowns[studentId] < 0
    )
      return false;
  }
  return true;
}

function readSavedCampusSnapshot(key, canvas) {
  var text = localStorage.getItem(key);
  if (text === null) return null;
  var snapshot = JSON.parse(text);
  if (!validateCampusSnapshot(snapshot, canvas))
    throw new Error("캠퍼스 저장 형식이 올바르지 않습니다.");
  return snapshot;
}

function readCampusLayers() {
  var legacy = readSavedCampusSnapshot(
    SPLACE_CAMPUS_CONFIG.legacyStorageKey,
    SPLACE_CAMPUS_V2,
  );
  var edited = readSavedCampusSnapshot(SPLACE_CAMPUS_CONFIG.storageKey);
  if (!edited) {
    edited = createCampusSnapshot([]);
    if (legacy) {
      edited.updatedAt = legacy.updatedAt;
      edited.cooldowns = legacy.cooldowns;
    }
  }
  return { legacy: legacy, edited: edited };
}

function combineCampusLayers(layers) {
  var base = layers.legacy
    ? expandCampusPixels(layers.legacy.pixels)
    : SPLACE_CAMPUS_SEED;
  var edits = new Map();
  var columns = SPLACE_DATA.canvas.columns;
  layers.edited.pixels.forEach(function (pixel) {
    edits.set(pixel.y * columns + pixel.x, pixel);
  });
  // 같은 칸에 새 색이 있으면 그 칸만 기존 그림 위에 덮어씁니다.
  var pixels = base.map(function (pixel) {
    var key = pixel.y * columns + pixel.x;
    var edit = edits.get(key);
    if (edit) {
      edits.delete(key);
      return edit;
    }
    return pixel;
  });
  edits.forEach(function (pixel) {
    pixels.push(pixel);
  });
  return Object.assign({}, layers.edited, { pixels: pixels });
}

function readCampusSnapshot() {
  return combineCampusLayers(readCampusLayers());
}

function applyCampusSnapshot(snapshot) {
  if (!validateCampusSnapshot(snapshot)) return false;
  SPLACE_CAMPUS_SNAPSHOT = snapshot;
  replacePixelSnapshot(snapshot.pixels, snapshot.coordinateVersion);
  SPLACE_DATA.updatedAt = snapshot.updatedAt;
  updateDataTimestamp();
  return true;
}

function loadCampusSnapshot() {
  try {
    return applyCampusSnapshot(readCampusSnapshot());
  } catch (error) {
    showNotice(
      "캠퍼스 저장 자료를 불러오지 못했습니다. 저장된 자료는 그대로 두고 현재 지도를 표시합니다.",
    );
    return false;
  }
}

function getCampusCooldown(studentId) {
  var deadline = SPLACE_CAMPUS_SNAPSHOT
    ? SPLACE_CAMPUS_SNAPSHOT.cooldowns[studentId] || 0
    : 0;
  return Math.max(
    0,
    Math.min(SPLACE_CAMPUS_CONFIG.cooldownMs, deadline - Date.now()),
  );
}

// 저장과 대기 시간을 한 스냅샷에 기록합니다. 저장 실패 시 화면도 바꾸지 않습니다.
function paintCampusPixel(x, y, color) {
  var user = getLoginUser();
  if (!user) return { ok: false, message: "로그인이 필요합니다." };
  var pixel = { x: x, y: y, color: color, departmentId: user.departmentId };
  if (!validatePixelSnapshot([pixel]))
    return {
      ok: false,
      message: "지도 안의 올바른 칸과 색상을 선택해 주세요.",
    };
  try {
    // 같은 사이트의 다른 탭이 먼저 저장했을 수 있으므로 매 입력마다 최신 자료를 읽습니다.
    var layers = readCampusLayers();
    var next = layers.edited;
    var now = Date.now();
    if ((next.cooldowns[user.studentId] || 0) > now) {
      applyCampusSnapshot(combineCampusLayers(layers));
      return {
        ok: false,
        message: "대기 시간이 끝나면 다시 색칠할 수 있어요.",
      };
    }
    var index = -1;
    for (var i = 0; i < next.pixels.length; i++) {
      if (next.pixels[i].x === x && next.pixels[i].y === y) {
        index = i;
        break;
      }
    }
    pixel.color = color.toUpperCase();
    if (index === -1) next.pixels.push(pixel);
    else next.pixels[index] = pixel;
    for (var id in next.cooldowns) {
      if (next.cooldowns[id] <= now) delete next.cooldowns[id];
    }
    next.cooldowns[user.studentId] = now + SPLACE_CAMPUS_CONFIG.cooldownMs;
    next.updatedAt = new Date(now).toISOString();
    localStorage.setItem(SPLACE_CAMPUS_CONFIG.storageKey, JSON.stringify(next));
    applyCampusSnapshot(combineCampusLayers(layers));
    return {
      ok: true,
      message: "X " + x + " · Y " + y + "에 색칠하고 저장했어요.",
    };
  } catch (error) {
    return {
      ok: false,
      message:
        "저장하지 못했습니다. 브라우저 저장 공간과 저장 자료를 확인해 주세요.",
    };
  }
}

// 메인, 건물, 편집, 랭킹이 모두 이 파일을 읽어 같은 작품과 통계를 사용합니다.
loadCampusSnapshot();
window.addEventListener("pageshow", function (event) {
  if (event.persisted) loadCampusSnapshot();
});
window.addEventListener("storage", function (event) {
  if (
    event.key === null ||
    event.key === SPLACE_CAMPUS_CONFIG.storageKey ||
    event.key === SPLACE_CAMPUS_CONFIG.legacyStorageKey
  )
    loadCampusSnapshot();
});
