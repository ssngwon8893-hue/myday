# MYDAY 설정 (한 번만)

화면 이름은 구글이 바꾸는 경우가 있습니다. 다르게 보이면 비슷한 메뉴를 찾으세요.

## 1. 저장소 (Firebase) · 아이디 만들기와 휴대폰-PC 연동

1. https://console.firebase.google.com → **프로젝트 만들기** → 이름 `myday` (애널리틱스는 꺼도 됩니다)
2. **Authentication** → 시작하기 → **이메일/비밀번호** 사용 설정
3. **Firestore Database** → 데이터베이스 만들기 → 위치 `asia-northeast3 (서울)` → **프로덕션 모드**
4. Firestore의 **규칙** 탭에 이 폴더의 `firestore.rules` 내용을 붙여넣고 **게시**
5. **프로젝트 설정** → 내 앱 → **웹 앱(`</>`)** 추가 → 화면에 나오는 `firebaseConfig` 를 복사
6. **Authentication** → 설정 → **승인된 도메인** → 배포 주소의 도메인 추가 (예: `계정이름.github.io`)

## 2. 구글 캘린더

1. https://console.cloud.google.com → 위에서 만든 `myday` 프로젝트 선택
2. **API 및 서비스** → 라이브러리 → **Google Calendar API** → 사용
3. **OAuth 동의 화면** → 외부 → 앱 이름 `MYDAY` → **테스트 사용자**에 캘린더를 쓰는 본인 구글 계정 추가
4. **클라이언트(사용자 인증 정보)** → OAuth 클라이언트 ID 만들기 → **웹 애플리케이션**
   → **승인된 JavaScript 원본**에 `https://계정이름.github.io` (뒤에 `/myday` 를 붙이지 않습니다)
5. 만들어진 **클라이언트 ID**를 복사 (클라이언트 보안 비밀번호는 필요 없습니다. 어디에도 붙여넣지 마세요)

## 3. 값 넣기

`config.js` 의 `firebase` 와 `googleClientId` 에 위에서 복사한 값을 넣고 다시 배포합니다.

## 4. 나만 쓰도록 잠그기 (꼭 하세요)

1. 앱에서 내 아이디를 만듭니다.
2. Firebase **Authentication** → Users 에서 내 **UID** 복사
3. Firestore **규칙**의 조건 끝에 `&& request.auth.uid == "내_UID"` 추가 → 게시
4. **Authentication** → 설정 → 사용자 작업 → **생성(가입) 사용 설정** 끄기 (메뉴가 없으면 3번만으로도 남은 내 데이터에 접근할 수 없습니다)
5. `config.js` 의 `allowSignup` 을 `false` 로 바꾸고 다시 배포

## 알아둘 점

- 아이디에 연결된 이메일이 없어 **비밀번호 찾기가 안 됩니다.** 꼭 적어 두세요.
- 구글 캘린더 연결은 약 1시간 뒤 만료됩니다. `캘린더 연결` 버튼을 다시 누르면 됩니다.
