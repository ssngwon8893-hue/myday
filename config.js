// MYDAY 설정. 아래 값은 비밀번호가 아니라 앱이 어느 저장소를 쓰는지 알려주는 공개 값입니다.
// 설정 방법은 SETUP.md 를 보세요.
window.MYDAY_CONFIG = {
  // Firebase 콘솔의 "웹 앱 구성"을 그대로 넣습니다. 예: { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." }
  firebase: {
    apiKey: "AIzaSyCQUuI0NMvTcgbp77xYm7KyPDrdTU-7b6M",
    authDomain: "myday-f390f.firebaseapp.com",
    projectId: "myday-f390f",
    storageBucket: "myday-f390f.firebasestorage.app",
    messagingSenderId: "352273645056",
    appId: "1:352273645056:web:35a374b6f95e611602e2e5"
  },

  // 구글 클라우드의 OAuth "웹 클라이언트 ID" (....apps.googleusercontent.com)
  googleClientId: "352273645056-c285di068ttv6st50vbcv8d02diugjft.apps.googleusercontent.com",

  // 내 아이디를 만든 뒤 false 로 바꾸면 "아이디 만들기" 버튼이 사라집니다.
  allowSignup: false
};
