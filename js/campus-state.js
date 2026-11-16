// 캠퍼스 전체는 하나의 304×238 캔버스입니다. 실내 호실 저장소와 구분합니다.
var SPLACE_CAMPUS_CONFIG = {
  storageKey: "splaceCampus:" + SPLACE_DATA.canvas.coordinateVersion,
  cooldownMs: 5000,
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

function validateCampusSnapshot(snapshot) {
  if (
    !snapshot ||
    snapshot.canvasId !== SPLACE_DATA.canvas.id ||
    snapshot.coordinateVersion !== SPLACE_DATA.canvas.coordinateVersion ||
    snapshot.columns !== SPLACE_DATA.canvas.columns ||
    snapshot.rows !== SPLACE_DATA.canvas.rows ||
    !validatePixelSnapshot(snapshot.pixels) ||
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

function readCampusSnapshot() {
  var text = localStorage.getItem(SPLACE_CAMPUS_CONFIG.storageKey);
  if (text === null) {
    return createCampusSnapshot(
      SPLACE_CAMPUS_SEED.map(function (pixel) {
        return Object.assign({}, pixel);
      }),
    );
  }
  var snapshot = JSON.parse(text);
  if (!validateCampusSnapshot(snapshot))
    throw new Error("캠퍼스 저장 형식이 올바르지 않습니다.");
  return snapshot;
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
    var next = readCampusSnapshot();
    var now = Date.now();
    if ((next.cooldowns[user.studentId] || 0) > now) {
      applyCampusSnapshot(next);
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
    applyCampusSnapshot(next);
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
  if (event.key === null || event.key === SPLACE_CAMPUS_CONFIG.storageKey)
    loadCampusSnapshot();
});
