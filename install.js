/* "앱 설치" 안내. 브라우저는 몰래 설치를 허용하지 않아서, 버튼 한 번(또는 안내대로 두세 번) 누르게 합니다. */
(function(){
  "use strict";
  var $ = function(id){ return document.getElementById(id); };
  var HIDE = "myday:install-hidden";
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var kakao = /KAKAOTALK/i.test(ua);
  var inApp = kakao || /NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps/i.test(ua);
  var installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var offer = null, open = false;

  function hidden(){ try { return sessionStorage.getItem(HIDE) === "1"; } catch(e){ return false; } }

  function steps(){
    if (inApp) return ["화면의 메뉴(⋯)를 누르세요", "'다른 브라우저로 열기'를 누르세요", "열린 화면에서 다시 설치 안내를 따라 하세요"];
    if (ios) return ["Safari의 공유 버튼(네모에 위 화살표)을 누르세요", "'홈 화면에 추가'를 누르세요", "'추가'를 누른 뒤, 생긴 아이콘을 열어 한 번 로그인하세요"];
    return ["브라우저 메뉴(⋮ 또는 ≡)를 누르세요", "'앱 설치' 또는 '홈 화면에 추가'를 누르세요", "'설치'를 누르세요. 이미 설치했다면 홈 화면의 MYDAY 아이콘으로 여세요"];
  }

  function paint(){
    var show = !installed && !hidden() && (ios || android || inApp || !!offer);
    $("install").hidden = !show;
    if (!show) return;
    $("installText").textContent = inApp
      ? "지금 앱 안의 브라우저라서 설치할 수 없어요"
      : "홈 화면에 설치하면 앱처럼 바로 열려요";
    $("installButton").textContent = offer ? "설치하기" : kakao ? "브라우저로 열기" : open ? "안내 닫기" : "설치 방법";
    var list = $("installSteps");
    list.hidden = !open || !!offer;
    list.textContent = "";
    steps().forEach(function(text){
      var li = document.createElement("li");
      li.textContent = text;
      list.appendChild(li);
    });
  }

  window.addEventListener("beforeinstallprompt", function(e){
    e.preventDefault();
    offer = e;
    paint();
  });
  window.addEventListener("appinstalled", function(){ installed = true; offer = null; paint(); });

  $("installButton").addEventListener("click", function(){
    if (offer){
      var current = offer;
      offer = null;                      /* the browser allows each offer to be used once */
      current.prompt();
      current.userChoice.then(function(choice){
        if (choice && choice.outcome === "accepted") installed = true;
        paint();
      });
      return;
    }
    if (kakao){
      location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(location.href);
      return;
    }
    open = !open;
    paint();
  });
  $("installClose").addEventListener("click", function(){
    try { sessionStorage.setItem(HIDE, "1"); } catch(e){}
    $("install").hidden = true;
  });

  paint();
})();
