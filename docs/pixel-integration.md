# 캠퍼스 지도 색칠과 연결 규약

전체 캠퍼스는 **1,216×952** 격자 하나이며, 메인·건물·캠퍼스 편집 화면에서 같은 픽셀을 칠하고 저장합니다.
캔버스 ID는 `soongsil-campus`, 좌표 버전은 `flat-campus-v3`입니다.
학교 전체와 숭실대입구역 출입구까지 포함합니다. 이전 입체 지도와 `flat-campus-v1` 좌표는 혼용하지 않습니다.

실내에서는 층 도면 위에 직접 찍으며, 층별 픽셀을 별도 좌표로 저장하고 집계합니다. [층 도면 규약](floor-plan.md)을 참고하세요.

## 화면과 파일 역할

- `index.html`, `building.html`: 둘러보기로 시작합니다. 팔레트 색상을 고르면 색칠 모드가 됩니다.
- `pixel.html`: 같은 지도에서 색칠 모드로 시작합니다. 건물 인자는 처음 확대할 위치입니다.
- `css/campus-editor.css`: 공통 팔레트, 대기 시간, 모드 버튼과 모바일 배치.
- `js/campus-state.js`: 저장 데이터 검증, 읽기/쓰기, 학번별 1초 대기, 다른 탭의 저장 반영.
- `js/campus-editor.js`: 16색 팔레트와 입력/상태 UI. 지도 클릭을 저장 함수에 연결합니다.
- `js/map.js`: 확대·이동, 화면 좌표를 격자 좌표로 변환, 픽셀·건물 레이어 표시.
- `js/data.js`: 픽셀 조회와 건물/공용 영역의 학과별 집계.
- `js/mock-pixels.js`: 저장한 자료가 없을 때 보여 줄 초기 예시 작품.

HTML → 데이터/초기 예시 → 공통 함수 → 캠퍼스 저장 → 지도 → 팔레트 → 페이지 초기화 순으로 로드합니다.
`ranking.html`도 `campus-state.js`를 읽어 같은 저장 자료로 집계합니다. 프레임워크나 빌드 과정은 없습니다.

## 사용 흐름

색상을 선택하고 지도 칸을 클릭·탭하면 저장되며 1초 뒤 다시 칠할 수 있습니다.
칸이 작을 때는 먼저 누른 위치로 확대됩니다. 확대된 격자에서 다시 누르면 한 칸을 칠합니다.
드래그는 지도 이동이고 칠하지 않습니다. 휠/버튼으로 확대합니다.
지도에 키보드 초점을 두고 방향키로 선택한 뒤 Enter/Space로 칠할 수도 있습니다.

색칠 모드에서는 작품을 100% 농도로 표시하고, 건물 버튼과 이름을 숨겨 입력을 가로채지 않게 합니다.
둘러보기로 돌아오면 원래 표시 설정을 복원하고 건물 선택·구조도 진입을 다시 사용할 수 있습니다.
현재 칠할 수 있는 범위는 지도 전체 1,216×952입니다.

## 픽셀과 저장 형식

```js
// 색상과 소유 학과는 별개입니다.
{ x: 962, y: 694, color: "#2563EB", departmentId: "ai" }

// localStorage 키: splaceCampus:flat-campus-v3
{
  canvasId: "soongsil-campus",
  coordinateVersion: "flat-campus-v3",
  columns: 1216,
  rows: 952,
  updatedAt: "2026-11-15T14:00:00.000Z",
  pixels: [
    { x: 962, y: 694, color: "#2563EB", departmentId: "ai" }
  ],
  cooldowns: {
    "20261234": 1794751205000 // 다음 입력 가능 시각, 밀리초
  }
}
```

- X/Y는 정수이고 `0 <= x < 1216`, `0 <= y < 952`입니다.
- 색상은 6자리 HEX, 학과는 등록된 ID여야 합니다.
- 같은 좌표는 한 번만 저장합니다. 마지막으로 칠한 학과의 소유가 됩니다.
- 흰색도 점유 상태입니다. 초기 그림과 새 입력을 합친 픽셀 목록에 없는 좌표는 미점령입니다.
- 버전·크기·시간·대기 시간과 픽셀 목록을 검증하고, 잘못된 스냅샷은 전체 거부합니다.
- `splaceCampus:flat-campus-v2` 저장분을 읽어 각 칸을 새 격자의 4×4칸으로 표시합니다. 이전 저장분이 없으면 초기 예시를 사용합니다.
- 새 저장소의 `pixels`에는 세분화한 뒤 누른 칸만 들어갑니다. 화면과 `getPixels()`는 이전 그림과 새 입력을 합친 상태를 사용합니다.

입력할 때마다 최신 저장 자료를 읽습니다. 픽셀과 대기 시간을 한 번의 `localStorage.setItem()`으로 기록한 후 화면을 바꿉니다.
저장이 실패하면 픽셀과 대기 시간을 성공 상태로 바꾸지 않습니다.
손상된 자료도 자동 삭제하지 않고 안내를 표시합니다.

같은 출처(origin)의 다른 탭에서는 `storage` 이벤트로 갱신하며, 뒤로 가기 캐시 복원 시 다시 읽습니다.
여러 탭의 순차 입력을 반영하지만, 완전히 동시에 쓰는 경우의 충돌 방지는 서버가 필요합니다.
캠퍼스와 호실의 대기 시간은 별도입니다. 주소·포트·브라우저가 바뀌면 같은 저장소가 아닐 수 있습니다.
전체 캠퍼스 픽셀의 공유 범위는 같은 브라우저 주소입니다. 아래 절은 캠퍼스용 외부 저장 어댑터를 붙일 때의 규약입니다.

## 현재 캠퍼스 입력 인터페이스

`splace:map-ready` 이후 `campus-editor.js`가 다음 객체를 제공합니다.

```js
window.SPLACE_CAMPUS_CONTEXT = {
  canvasId: "soongsil-campus",
  coordinateVersion: "flat-campus-v3",
  getPixels: function () {}, // 전체 픽셀 복사본
  submitPixel: function (x, y, color) {}, // 성공 여부 boolean
  setPaintMode: function (active) {},
  getRemainingMs: function () {},
};
```

`submitPixel()`은 색칠 모드에서만 입력하고, 로그인 변경·좌표·쿨다운·저장 실패를 검사합니다.
직접 이 함수를 호출해도 화면 입력과 같은 로컬 저장 경로를 거칩니다.
`getPixels()`의 복사본을 바꿔도 원본은 바뀌지 않습니다.
서버 인증이나 서버 승인을 제공하는 인터페이스는 아닙니다.

## 백엔드 연결 위치

`campus-state.js`의 읽기/쓰기를 서버 어댑터로 바꿉니다.
최초에는 서버 스냅샷을 읽고, 입력에는 X/Y/색상/좌표 버전을 보내고, 승인 후 받은 상태를 표시하도록 바꾸세요.
학과·사용자·대기 시간·revision과 입력 충돌 판정은 서버에서 검증해야 합니다.
가상 로그인 정보를 인증 토큰으로 사용하면 안 됩니다.

현재 `SPLACE_MAP_CONTEXT.refreshSnapshot(pixels, coordinateVersion)`은 **현재 페이지 표시만** 갱신합니다.
저장이나 대기 시간 기록은 수행하지 않습니다. 새로고침 후 유지하려면 저장 어댑터를 함께 연결해야 합니다.
전체 목록을 전달하는 함수이므로 변경된 몇 칸만 보내면 나머지가 없어집니다.
잘못된 버전/픽셀은 전체 거부합니다. 새 API에서는 좌표 버전을 반드시 명시하세요.
성공하면 `splace:pixels-changed` 이벤트로 지도와 해당 페이지의 점유/랭킹이 갱신됩니다.

로컬 편집기와 원격 편집기를 동시에 활성화하지 마세요. 원격 전환 시 로컬 쓰기와 탭 복원도 함께 교체해야 합니다.

## 다른 팀의 캠퍼스 편집기를 붙이는 경우

기존 외부 편집기 연결 기능도 유지했습니다. 기본 색칠을 이용할 때는 필요하지 않습니다.

`SPLACE_MAP_CONTEXT`에는 캔버스 ID, 열/행, 버전, 지도 경계, 로그인 사용자,
`mountElementId`, `selectedPixel`, `getPixels()`, `getSelectedBuildingId()`,
`refreshSnapshot()`, `activateEditor()`가 있습니다.
`getSelectedBuildingId()`는 지도 초점이며 캔버스 ID는 항상 같습니다.

편집기는 `pixel.html`에서 `activateEditor()`를 호출해 입력을 넘겨받습니다.
성공하면 기본 픽셀 레이어와 기본 팔레트 입력을 끄고 기존 조회/드래그가 외부 입력을 가로채지 않게 합니다.
팀 편집 요소는 `pixelCanvasMount`에 추가하며 기존 요소 전체를 삭제하지 않습니다.
이 레이어는 배경 지도와 같은 위치·크기로 함께 확대/이동합니다.

아래 코드는 연결 예시이며 `createTeamEditor()`는 팀원이 작성할 함수입니다.

```js
function connectTeamEditor(context) {
  if (!context.activateEditor()) return;
  var mount = document.getElementById(context.mountElementId);
  mount.appendChild(createTeamEditor(context));
}
if (window.SPLACE_MAP_CONTEXT) {
  connectTeamEditor(window.SPLACE_MAP_CONTEXT);
} else {
  document.addEventListener("splace:map-ready", function (event) {
    connectTeamEditor(event.detail);
  });
}
```

완전한 스냅샷 갱신, 승인·거절, 서버 저장과 외부 캔버스 다시 그리기는 외부 모듈이 담당합니다.

## 좌표와 집계

확대된 지도 레이어의 실제 사각형을 기준으로 계산합니다.

```js
var rect = document.getElementById("pixelCanvasMount").getBoundingClientRect();
var context = window.SPLACE_MAP_CONTEXT;
var x = Math.floor(((event.clientX - rect.left) / rect.width) * context.columns);
var y = Math.floor(((event.clientY - rect.top) / rect.height) * context.rows);
```

범위를 검사한 뒤 논리 격자 좌표를 사용합니다.
`pixel.html?building=info&x=962&y=694&map=flat-campus-v3`에서 해당 픽셀로 시작합니다.
`flat-campus-v2` 주소도 새 격자의 같은 지점으로 연결됩니다. 그보다 오래된 좌표에는 재선택 안내를 표시합니다.
학번·색상·소유권은 URL에 넣지 않습니다.

`getBuildingAt(x, y)`는 칸 중심이 건물 윤곽 안에 있는지 확인합니다.
`getCanvasStats(id)`는 그 건물의 학과별 점유를 집계하며 윤곽 밖은 공용 영역입니다.
건물별 점유 합 + 공용 영역 점유 = 전체 지도 점유입니다. 분모에는 미점령도 포함합니다.
초기 예시 작품도 이 집계에 들어가므로 화면에 **초기 예시 + 브라우저 저장**을 표시합니다.
실내 호실 집계와는 합산하지 않습니다. 출처와 투영 정보는 [지도 설명](campus-map.md)에 있습니다.

## 검증

`node tests/campus-paint-check.cjs`로 실제 클릭·탭·확대 좌표·드래그 방지·키보드 입력,
대기 시간·새로고침·학과 변경·흰색 소유·건물/공용 집계·다른 탭 저장을 검사합니다.
이전 저장분의 4×4 변환, 저장 용량 오류, 손상된 자료 보존, 1440/768/390/320px, 직접 파일 실행도 확인합니다.
브라우저 검증은 Playwright와 Chrome이 있는 개발 환경에서 실행합니다. 앱 실행에는 필요하지 않습니다.
