# Firebase 연결

팀원이 전달한 Firebase 웹 설정, 학번 계정, 호실 픽셀 트랜잭션을 사용합니다.
통합본의 층 도면에도 저장과 실시간 구독을 연결했습니다. 캠퍼스·건물·랭킹의 **실내 층 점유 현황**은 공유된 층 픽셀을 집계합니다.
캠퍼스 전체 지도의 1,216×952 픽셀은 브라우저에 저장합니다.

```text
users/{uid}
userCooldowns/{uid}
buildings/{buildingId}/floors/{floorId}/floorPixels/{x_y}
buildings/{buildingId}/floors/{floorId}/rooms/{roomId}/pixels/{x_y}
```

Firestore에는 좌표, 색상, 학과, 도면 버전, 작성자 UID와 서버 시각이 저장됩니다.
층 도면의 호실 점유율은 같은 층 안의 픽셀을 호실 범위로 집계합니다. 이전 40×40 호실 편집기의 작품은 해당 호실 주소에서 봅니다.
대기 시간 문서는 마지막으로 칠한 픽셀 참조와 시각을 기록합니다. Firestore가 픽셀 저장과 대기 시간 갱신을 한 번에 확인합니다.
한 계정의 5초 대기 시간은 층과 40×40 호실에서 함께 적용됩니다. 집계 화면은 `floorPixels` 문서를 구독합니다.

## Firebase 프로젝트 설정

1. 팀 Firebase 프로젝트의 **Authentication → Sign-in method**에서 Email/Password가 켜져 있는지 확인합니다.
2. 팀 프로젝트의 Firestore에 이 폴더의 `firestore.rules`를 게시합니다. `js/firebase-config.js`에는 팀 ZIP의 웹 설정을 넣었습니다.
3. `node tools/serve.js`로 사이트를 열고 학번과 팀 데모 비밀번호로 가입하거나 로그인합니다.
4. 두 브라우저에서 같은 층을 연 뒤 한쪽에서 찍고 다른 쪽 화면과 랭킹에서 변화가 보이는지 확인합니다.

새 규칙을 적용한 프로젝트에서는 대기 시간에 픽셀 참조를 함께 보내는 이 통합본으로 접속합니다. 규칙은 Firebase Console의 **Firestore Database → Rules** 탭에서 게시할 수 있습니다. [Firebase 공식 규칙 게시 안내](https://firebase.google.com/docs/firestore/security/get-started)

## 로컬 데모와 검증

`node tools/serve.js --demo` 또는 브라우저에서 직접 HTML 파일을 열면 가상 학번·학과와 브라우저 저장으로 시연합니다.
팀 서버와 분리해 가입·저장·동기화를 검증하려면 Firebase CLI와 Java를 준비하고 아래 명령을 각각 실행합니다. [Firebase Emulator Suite 안내](https://firebase.google.com/docs/emulator-suite/install_and_configure)

```powershell
firebase emulators:start --only auth,firestore --project demo-splace
node tools/serve.js --emulator
```

에뮬레이터가 실행 중이면 `node tests/firebase-check.cjs`로 계정 생성, 재로그인, 층 픽셀 공유, 랭킹, 5초 대기와 쓰기 규칙을 검증할 수 있습니다. 이 테스트에 Playwright와 Chrome이 필요합니다.

## 계정과 보안 한계

계정은 `학번@student.splace.invalid` 형식의 내부 주소로 만듭니다. 학교 계정 연동과 학과 승인 없이 시연자가 학번과 학과를 입력하는 방식입니다.
비밀번호는 Firebase Authentication에서 관리합니다. 내부 주소를 사용하므로 비밀번호 재설정 메일은 받을 수 없습니다.

Firestore 규칙은 인증·학과, 등록된 층과 버전, 격자 범위, 5초 대기 및 한 번에 한 칸을 검사합니다.
도면의 외벽과 중정 경계는 웹에서 검증하며, 그 범위를 벗어난 레코드는 도면과 랭킹에서 제외합니다.

## 데이터 이관

브라우저에서 그린 층과 호실 작품은 로컬 데모에서 계속 열 수 있습니다. Firebase 화면은 Firestore에서 읽은 그림을 보여주며, 정보과학관 1층 예시 그림은 화면 표시용입니다.
