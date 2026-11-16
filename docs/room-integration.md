# 호실 픽셀 캔버스 — 프론트엔드 B 기반 통합본

2026-11-15 전달 ZIP의 B 모듈을 A 최신본에 연결한 문서입니다.
통합한 파일과 추가 작업은 `merge-2026-11-15.md`를 참고하세요.

## 실행과 범위

`node tools/serve.js` 실행 후 표시된 주소에서 가상 로그인 → 정보과학관 → 층 구조도 → 호실 선택 → **픽셀 캔버스 입장**.
직접 주소: `room.html?building=info&floor=1&room=info-1-101`.
미로그인 시 로그인 후 같은 주소로 돌아옵니다. 등록되지 않은 주소에는 오류 안내를 표시합니다.
`spaces.js`와 다섯 건물의 `*-floor-plans.js`에 등록된 23개 층, 442개 호실·구역을 지원합니다.
형남 2층 등 등록되지 않은 층·호실은 입장할 수 없습니다.

캠퍼스 `index.html`/`building.html`/`pixel.html`은 별도의 304×238 지도 편집기와 저장소를 사용합니다.
캠퍼스 규약은 `pixel-integration.md`를 참고하세요. 층 도면의 예시 작품은 읽기 전용으로 구분합니다.
통합본의 `room-summary.js`는 로컬 호실 편집 데이터를 층/건물/전체의 **실내 호실 게임** 패널에 합산합니다.
층에서 호실을 선택하면 저장한 40×40 작품의 별도 미리보기를 볼 수 있습니다. 도면 위에 작품을 투영하지는 않습니다.

## 파일과 조작

- `room.html`, `css/room.css`: 공통 헤더를 사용하는 반응형 편집 화면.
- `js/room.js`: Canvas 렌더링, 팔레트, 입력/쿨타임, 점유 통계, 연결 인터페이스.
- `js/room-state.js`: 순수 데이터 검증·교체와 별도의 localStorage 어댑터.
- `tests/room-check.cjs`: 실제 Chrome의 HTTP 접속, 마우스/터치, 저장·오류·원격 어댑터 검증.
- `js/room-summary.js`, `css/room-summary.css`: 통합 시 추가한 호실 미리보기·층/건물/전체 저장 데이터 UI.
- `tests/merge-check.cjs`: 23개 층의 편집기 연결, 건물 간 분리, 집계와 여러 탭 갱신 검증.

16색 팔레트 → 클릭/탭으로 색칠. 휠·버튼으로 100~800% 확대, 드래그/한 손가락으로 이동, 초기 위치로 복귀합니다.
6 CSS px 초과 이동과 취소된 포인터는 색칠하지 않습니다. 방향키로 좌표 선택, Enter/Space로 색칠할 수도 있습니다.
핀치 확대는 지원하지 않습니다. 터치에서는 확대 버튼을 사용합니다.

`SPLACE_ROOM_CONFIG`: 기본 40열 × 40행, 5,000ms 쿨타임, `room-v1` 버전.
규격을 바꿀 때 버전도 변경하세요. 미점령은 픽셀 목록에 없는 좌표이며, 흰색으로 칠해도 점유한 상태입니다.
통계 분모는 미점령을 포함한 1,600칸입니다. 공동 1위와 전체 미점령을 구분합니다.

## 데이터 형식

```js
// 단일 변경: color와 departmentId는 서로 독립적입니다.
{ roomId: "info-1-101", x: 12, y: 8, color: "#2563EB", departmentId: "ai" }

// 전체 스냅샷: pixels: []는 전체 미점령을 뜻합니다.
{
  roomId: "info-1-101", version: "room-v1", columns: 40, rows: 40,
  pixels: [
    { roomId: "info-1-101", x: 12, y: 8, color: "#2563EB", departmentId: "ai" }
  ]
}
```

좌표는 0부터 시작하는 정수, 색상은 6자리 HEX, 학과는 `SPLACE_DATA.departments`의 ID여야 합니다.
다른 roomId, 범위 밖 좌표, 알 수 없는 학과, 잘못된 색상·규격·버전은 거부합니다.
스냅샷 내 중복 좌표도 전체 거부하며 일부만 반영하지 않습니다. 단일 변경은 같은 좌표의 소유권과 색상을 교체합니다.

## 연결 함수

초기화 후 `window.SPLACE_ROOM_CONTEXT`를 사용하거나 `splace:room-ready` DOM 이벤트의 `detail`에서 받습니다.
아래 이름은 프론트의 로컬 함수/DOM 이벤트이며 Socket.io 이벤트명이 아닙니다.

| 함수                                              | 동작                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| `submitPixel(x, y, color): Promise<boolean>`      | 현재 로그인 학과로 입력 시도. 쿨타임·처리 중 중복 차단. 저장/승인 실패 시 false  |
| `applyPixel(pixel): boolean`                      | 외부 변경을 검증해 적용. 사용자 입력 쿨타임이나 재송신을 발생시키지 않음         |
| `replaceSnapshot(snapshot): boolean`              | 검증 후 전체 원자적 교체                                                         |
| `getPixels()` / `getSnapshot()`                   | 현재 상태의 독립된 복사본 반환                                                   |
| `connectRemote(submit, initialSnapshot): boolean` | 최초 1회만 연결. 유효한 초기 서버 스냅샷으로 로컬 화면을 교체하고 로컬 저장 중지 |

변경 시 `splace:room-changed` DOM 이벤트가 스냅샷 복사본을 전달합니다.
`applyPixel`/`replaceSnapshot`은 화면 상태만 변경합니다. 자동으로 localStorage에 저장하거나 서버로 재송신하지 않습니다.

```js
// 아래 함수들은 백엔드 팀에서 실제 전송 계층에 맞게 제공해야 합니다.
const context = window.SPLACE_ROOM_CONTEXT;
const initialSnapshot = await loadRoomSnapshot(context.roomId);
context.connectRemote(async function (attempt) {
  // 승인된 픽셀 객체로 resolve; 거부/연결 실패는 reject.
  // 요청 타임아웃은 어댑터에서 반드시 구현하세요.
  return await sendPixelAndWaitForApproval(attempt);
}, initialSnapshot);
// 수신 이벤트 콜백에서 context.applyPixel(validatedServerPixel)를 호출합니다.
// 재접속 시 context.replaceSnapshot(fullSnapshot)을 호출합니다.
```

서버 승인 전에는 화면을 낙관적으로 변경하지 않습니다. 입력 하나가 처리 중이면 다음 입력을 차단합니다.
원격 연결은 자동으로 설정되지 않으며 서버 주소, API 경로, Socket.io 이벤트명은 정하지 않았습니다.
외부 어댑터 연결 시 안내 문구가 바뀌지만 실제 연결 상태/재시도/접속 인원은 아직 구현하지 않았습니다.

백엔드 협의 항목: 인증과 서버의 학과 판정, room join/leave, 승인/거부 응답, 요청 ID와 중복 처리,
서버 쿨타임·시각 기준, 스냅샷/이벤트 순서 및 revision, 재접속, 타임아웃, 지우기 정책, 규격 버전.
현재 이벤트 적용은 도착 순서이며 revision이 없습니다. 실제 동시 사용자 간 충돌과 순서 보장은 서버/어댑터에서 추가해야 합니다.
현재 가상 로그인과 클라이언트 쿨타임은 보안 수단이 아니며 서버가 인증·소유권·입력 간격을 반드시 검증해야 합니다.

## 임시 저장과 제한

`splaceRoom:room-v1:<roomId>`에 스냅샷을 저장합니다. 학번 등 사용자 정보는 픽셀 스냅샷에 넣지 않습니다.
`splaceRoomCooldown:<studentId>`에 다음 입력 시각을 저장하여 새로고침/호실 이동에도 데모 쿨타임을 유지합니다.
로컬 저장 실패는 입력 실패로 표시하고 해당 픽셀과 쿨타임을 변경하지 않습니다.
손상된 저장 자료는 안내 후 빈 상태로 시작하며, 이후 성공한 입력은 그 호실 자료를 대체합니다.

localStorage는 같은 origin의 브라우저 저장소입니다. 다른 브라우저/기기와 실시간 공유되지 않습니다.
같은 origin의 여러 탭에서는 `storage` 이벤트로 작품·대기 시간·집계를 갱신합니다.
저장 직전에도 최신 스냅샷을 읽어 순차 편집 시 오래된 화면이 다른 탭의 변경을 덮어쓰지 않도록 보완했습니다.
localStorage에는 서버 트랜잭션이나 revision이 없으므로 완전히 동시인 입력의 병합/순서 보장은 하지 않습니다.
외부 갱신은 별도 로컬 저장을 하지 않으므로 서버 연결 후 새로고침 시 서버 스냅샷을 다시 로드해야 합니다.
원격 모드의 데이터는 로컬 집계 패널에 자동 합산되지 않습니다. 백엔드 통합 시 별도의 집계 API도 연결해야 합니다.

## 통합본의 실내 집계

`getRoomGameSummary(buildingId?, floorId?, roomId?)`는 검증된 저장 스냅샷을 합산합니다.
인자 생략은 전체 공간이며, 잘못된 범위는 `null`입니다. 방 번호 대신 전체 roomId를 사용합니다.
층/건물/전체 통계는 각 호실의 학과별 픽셀 수를 더하고, 전체 등록 호실 수 × 1,600을 분모로 사용합니다.
원본 스냅샷의 버전·크기·중복 좌표 등을 B의 `createRoomState()`로 검증하고, 읽지 못한 저장 자료는 안내합니다.
`renderRoomGameSummary()`는 같은 합산 함수를 사용하므로 페이지마다 집계 공식을 중복 작성하지 않습니다.

## 검증

앱 실행에는 설치/빌드가 필요 없습니다. 테스트에만 Playwright와 Chrome이 필요합니다.
필요하면 `SPLACE_PLAYWRIGHT_PATH`에 설치된 Playwright 경로, `SPLACE_BROWSER_CHANNEL=chrome`을 지정합니다.

```powershell
node tests/spaces-check.cjs
node tests/browser-check.cjs
node tests/map-check.cjs
node tests/floor-check.cjs
node tests/room-check.cjs
node tests/merge-check.cjs
```

스크린샷: `tests/artifacts/room-{1440,768,390,320}.png`.
실제 서버·Socket.io·DB 및 다중 기기 동기화는 이번 구현/검증 대상에 포함되지 않습니다.

## 전달 ZIP에 포함된 B의 구현 기록 (2026-11-15, 통합 전)

아래는 전달받은 문서의 통합 전 기록입니다. 현재 지원 공간과 검증 범위는 위 내용과 통합 기록을 따릅니다.

신규 파일: `room.html`, `css/room.css`, `js/room-state.js`, `js/room.js`, `tests/room-check.cjs`, `docs/room-integration.md`.
수정 파일: `floor.html` (입장 링크), `js/floor.js` (선택에 따른 링크 갱신), `js/common.js` (로그인 복귀 허용 목록), `README.md` (신규 기능 안내).
기존 `pixel.html`, 지도/랭킹 코드, 학과/공간 데이터와 층 구조도 조작은 유지했습니다.

Node 공간 검증 및 기존 Chrome 테스트 3종이 모두 통과했습니다.
신규 Chrome 테스트에서 로그인 호실 복귀, 16색/1,600칸, 클릭 좌표, 확대·휠·이동,
드래그 오입력 방지, 실제 5초 대기와 재입력, 학과 덮어쓰기, 새로고침 복원,
101/102호 분리, 구조도 선택 복원, 잘못된 주소/픽셀/중복 스냅샷 거부,
저장 불가·손상 자료, 원격 어댑터 승인/거부, 네이티브 터치와 런타임 오류 부재를 확인했습니다.
1440/768/390/320px에서 가로 넘침 검사를 통과했고 데스크톱·320px 스크린샷을 육안 확인했습니다.
최초 HTTP 테스트는 실행 샌드박스의 로컬 네트워크 차단으로 실패했으며, 허용된 실행 환경에서 재실행하여 통과했습니다.

현재 검증에서 확인된 미해결 오류는 없습니다. Safari/Firefox와 실제 모바일 기기,
다중 탭 동시 편집 병합, 실제 백엔드 통신은 검증하지 않았습니다.
