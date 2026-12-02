(function(){
  "use strict";
  var CONFIG = window.MYDAY_CONFIG || {};
  var $ = function(id){ return document.getElementById(id); };
  var WEEK = ["일","월","화","수","목","금","토"];
  var BASE = 5, MAX = 20, LOCAL = "myday:";
  var backend = null, user = null;
  var view = "today", days = {}, loaded = {}, saves = {}, unsubs = [], rows = [];
  var note = "", wasAllDone = null;
  var dates = currentDates();

  /* ---------- small helpers ---------- */
  function pad(n){ return String(n).padStart(2,"0"); }
  function iso(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
  function hm(d){ return pad(d.getHours())+":"+pad(d.getMinutes()); }
  function parts(key){ return key.split("-").map(Number); }
  function dayStart(key){ var p = parts(key); return new Date(p[0], p[1]-1, p[2]); }
  function shift(key, n){ var p = parts(key); return iso(new Date(p[0], p[1]-1, p[2]+n)); }
  function currentDates(){ var t = iso(new Date()); return { today:t, next:shift(t,1) }; }
  function label(key){
    var d = dayStart(key);
    return (d.getMonth()+1)+"월 "+d.getDate()+"일 ("+WEEK[d.getDay()]+")";
  }
  function el(tag, cls, text){
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    if (tag === "button") node.type = "button";
    return node;
  }
  function blur(){ if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
  function screen(name){
    ["boot","auth","app"].forEach(function(id){ $(id).hidden = id !== name; });
  }

  /* ---------- storage: Firebase (phone and PC share it) or this device only ---------- */
  async function cloudBackend(config){
    var base = "https://www.gstatic.com/firebasejs/12.19.0/";
    var mods = await Promise.all([import(base+"firebase-app.js"), import(base+"firebase-auth.js"), import(base+"firebase-firestore.js")]);
    var A = mods[0], Au = mods[1], F = mods[2];
    var app = A.initializeApp(config), auth = Au.getAuth(app), db;
    try {
      db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    } catch(e){ db = F.getFirestore(app); }
    /* Firebase signs in by e-mail, so the ID is wrapped in a reserved domain that never receives mail */
    function mail(id){ return id+"@myday.example.com"; }
    function ref(uid, date){ return F.doc(db, "users", uid, "days", date); }
    return {
      kind: "cloud",
      onUser: function(cb){ Au.onAuthStateChanged(auth, function(u){ cb(u ? { uid:u.uid, id:String(u.email||"").split("@")[0] } : null); }); },
      signUp: function(id, pw){ return Au.createUserWithEmailAndPassword(auth, mail(id), pw); },
      signIn: function(id, pw){ return Au.signInWithEmailAndPassword(auth, mail(id), pw); },
      signOut: function(){ return Au.signOut(auth); },
      watchDay: function(uid, date, next, fail){
        return F.onSnapshot(ref(uid,date), { includeMetadataChanges:true }, function(s){
          next(s.exists() ? s.data() : null, s.metadata.fromCache);
        }, fail);
      },
      saveDay: function(uid, date, data){ return F.setDoc(ref(uid,date), data); },
      allDays: async function(uid){
        var snap = await F.getDocs(F.collection(db, "users", uid, "days"));
        return snap.docs.map(function(d){ return { date:d.id, data:d.data() }; });
      }
    };
  }
  function deviceBackend(){
    var notify = function(){};
    return {
      kind: "device",
      onUser: function(cb){ notify = cb; cb(null); },
      enter: function(){ notify({ uid:"device", id:"" }); },
      signOut: function(){ notify(null); return Promise.resolve(); },
      watchDay: function(uid, date, next){
        var data = null;
        try { data = JSON.parse(localStorage.getItem(LOCAL+date)); } catch(e){}
        next(data, false);
        return function(){};
      },
      saveDay: function(uid, date, data){
        try { localStorage.setItem(LOCAL+date, JSON.stringify(data)); return Promise.resolve(); }
        catch(e){ return Promise.reject(e); }
      },
      allDays: function(){
        var out = [];
        try {
          Object.keys(localStorage).forEach(function(k){
            var date = k.slice(LOCAL.length);
            if (k.indexOf(LOCAL) === 0 && /^\d{4}-\d{2}-\d{2}$/.test(date))
              out.push({ date:date, data:JSON.parse(localStorage.getItem(k)) });
          });
        } catch(e){ return Promise.reject(e); }
        return Promise.resolve(out);
      }
    };
  }

  /* ---------- sign in ---------- */
  var signingUp = false;
  function authMode(up){
    signingUp = up;
    $("modeIn").setAttribute("aria-pressed", String(!up));
    $("modeUp").setAttribute("aria-pressed", String(up));
    $("pw2Wrap").hidden = !up;
    $("userPw").autocomplete = up ? "new-password" : "current-password";
    $("authSubmit").textContent = up ? "아이디 만들기" : "로그인";
    authError("");
  }
  function authError(text){ $("authError").textContent = text; $("authError").hidden = !text; }
  function authMessage(code){
    if (code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password")
      return "아이디 또는 비밀번호가 맞지 않아요";
    if (code === "auth/email-already-in-use") return "이미 있는 아이디예요";
    if (code === "auth/weak-password") return "비밀번호는 6자 이상이어야 해요";
    if (code === "auth/too-many-requests") return "여러 번 틀렸어요. 잠시 후 다시 해 주세요";
    if (code === "auth/network-request-failed") return "인터넷 연결을 확인해 주세요";
    if (code === "auth/admin-restricted-operation") return "새 아이디 만들기가 꺼져 있어요";
    if (code === "auth/operation-not-allowed") return "Firebase에서 이메일/비밀번호 로그인을 켜 주세요";
    return "처리하지 못했어요. 잠시 후 다시 해 주세요";
  }
  $("modeIn").addEventListener("click", function(){ authMode(false); });
  $("modeUp").addEventListener("click", function(){ authMode(true); });
  $("authForm").addEventListener("submit", function(e){
    e.preventDefault();
    var id = $("userId").value.trim().toLowerCase(), pw = $("userPw").value;
    if (!/^[a-z0-9][a-z0-9_.-]{1,18}[a-z0-9]$/.test(id) || id.indexOf("..") >= 0)
      return authError("아이디는 영문·숫자 3~20자로 적어 주세요");
    if (pw.length < 6) return authError("비밀번호는 6자 이상이어야 해요");
    if (signingUp && pw !== $("userPw2").value) return authError("비밀번호 확인이 서로 달라요");
    authError("");
    $("authSubmit").disabled = true;
    (signingUp ? backend.signUp(id, pw) : backend.signIn(id, pw)).then(function(){
      $("authSubmit").disabled = false;
    }, function(err){
      $("authSubmit").disabled = false;
      authError(authMessage(err && err.code));
    });
  });
  $("peek").addEventListener("click", function(){ backend.enter(); });
  $("logout").addEventListener("click", function(){
    flushAll(); blur();
    calendar.forget(); archive.close();
    backend.signOut();
  });

  /* ---------- tasks data ---------- */
  function normalize(data){
    var src = (data && Array.isArray(data.tasks)) ? data.tasks : [];
    var tasks = [], count = Math.min(MAX, Math.max(BASE, src.length));
    for (var i=0;i<count;i++){
      var t = src[i] || {};
      tasks.push({ text:String(t.text || ""), done:!!t.done });
    }
    return { tasks:tasks };
  }
  function key(){ return view === "today" ? dates.today : dates.next; }
  function day(k){ return days[k] || (days[k] = normalize()); }
  function ready(k){ return !!loaded[k]; }
  function slot(k){ return saves[k] || (saves[k] = { dirty:false, pending:0, failed:false, timer:null }); }
  function touch(k){
    var s = slot(k);
    s.dirty = true; s.failed = false;
    clearTimeout(s.timer);
    s.timer = setTimeout(function(){ flush(k); }, 600);
    paintSummary();
  }
  function flush(k){
    var s = slot(k);
    clearTimeout(s.timer); s.timer = null;
    if (!s.dirty || !user) return;
    s.dirty = false; s.pending++;
    /* not waiting for the server here: offline edits keep queueing and sync later */
    backend.saveDay(user.uid, k, JSON.parse(JSON.stringify(day(k)))).then(function(){
      s.pending--; s.failed = false; paintSummary();
    }, function(){
      s.pending--; s.failed = true; s.dirty = true; paintSummary();
    });
  }
  function flushAll(){ Object.keys(saves).forEach(flush); }
  function statusText(){
    var list = Object.keys(saves).map(function(k){ return saves[k]; });
    if (list.some(function(s){ return s.failed; })) return { text:"저장 안 됨 · 다시 입력하면 재시도", bad:true };
    if (note) return { text:note, bad:true };
    if (!ready(key())) return { text:"불러오는 중" };
    if (list.some(function(s){ return s.dirty || s.pending > 0; })) return { text:"저장 중" };
    return { text: backend && backend.kind === "cloud" ? "☁️ 동기화됨" : "이 기기에만 저장" };
  }
  function watch(){
    unsubs.forEach(function(u){ u(); });
    unsubs = [];
    if (!user) return;
    [dates.today, dates.next].forEach(function(k){
      var timer = setTimeout(function(){
        if (!loaded[k]){ note = "연결이 늦어지고 있어요"; paintSummary(); }
      }, 10000);
      unsubs.push(backend.watchDay(user.uid, k, function(data, fromCache){
        /* an empty answer from the cache is not proof the day is empty, so wait for the server */
        if (!fromCache || data){ loaded[k] = true; clearTimeout(timer); note = ""; }
        if (!slot(k).dirty && (data || !fromCache)) days[k] = normalize(data);
        paint();
      }, function(){
        clearTimeout(timer);
        note = "불러오지 못함 · 저장소 설정을 확인해 주세요";
        paintSummary();
      }));
    });
  }

  /* ---------- Google Calendar ---------- */
  var calendar = (function(){
    var SCOPE = "https://www.googleapis.com/auth/calendar.events";
    var API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
    var client = null, token = null, state = "off", events = [], edit = null, problem = "";
    var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    function storeKey(){ return LOCAL+"gtoken:"+(user ? user.uid : ""); }
    function save(){ try { localStorage.setItem(storeKey(), JSON.stringify(token)); } catch(e){} }
    function drop(){ token = null; try { localStorage.removeItem(storeKey()); } catch(e){} }
    function valid(){ return token && token.exp > Date.now(); }

    function loadGoogle(){
      if (!CONFIG.googleClientId) return;
      var s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = function(){
        client = window.google.accounts.oauth2.initTokenClient({
          client_id: CONFIG.googleClientId, scope: SCOPE,
          callback: function(res){
            if (!res || !res.access_token){ problem = "캘린더 연결이 취소됐어요"; state = "disconnected"; return paint(); }
            token = { value:res.access_token, exp: Date.now() + (Number(res.expires_in || 3600) - 60)*1000 };
            save(); problem = ""; refresh(); archive.reload();
          },
          error_callback: function(){ problem = "연결 창이 닫혔거나 막혔어요. 다시 눌러 주세요"; paint(); }
        });
        paint();
      };
      s.onerror = function(){ problem = "구글에 연결하지 못했어요"; paint(); };
      document.head.appendChild(s);
    }
    function start(){
      edit = null; events = []; problem = "";
      if (!CONFIG.googleClientId){ state = "noconfig"; return paint(); }
      try { token = JSON.parse(localStorage.getItem(storeKey())); } catch(e){ token = null; }
      if (valid()) refresh(); else { state = "disconnected"; paint(); }
    }
    function forget(){ drop(); events = []; edit = null; state = "off"; }

    async function request(method, url, body){
      if (!valid()) throw { status:401 };
      var res = await fetch(url, {
        method: method,
        headers: Object.assign({ Authorization:"Bearer "+token.value }, body ? { "Content-Type":"application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined
      });
      if (!res.ok) throw { status:res.status };
      return res.status === 204 ? null : res.json();
    }
    function refresh(){
      if (!user || state === "noconfig" || state === "off" && !valid()) return Promise.resolve();
      if (!valid()){ state = "disconnected"; paint(); return Promise.resolve(); }
      if (state !== "ok"){ state = "loading"; paint(); }
      var query = "?singleEvents=true&orderBy=startTime&maxResults=50"
        + "&timeMin=" + encodeURIComponent(dayStart(dates.today).toISOString())
        + "&timeMax=" + encodeURIComponent(dayStart(shift(dates.next,1)).toISOString());
      return request("GET", API+query).then(function(data){
        events = (data && data.items) || []; state = "ok"; problem = ""; paint();
      }, function(err){
        if (err && err.status === 401){ drop(); state = "disconnected"; }
        else if (err && err.status === 403){ state = "error"; problem = "캘린더 권한이 없어요. 구글 설정에서 Calendar API를 켰는지 확인해 주세요"; }
        else { state = "error"; problem = "캘린더를 불러오지 못했어요"; }
        paint();
      });
    }

    function clock(t){
      var h = Number(t.slice(0,2));
      return (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + ":" + t.slice(3,5);
    }
    function eventsFor(k){
      var from = dayStart(k), to = dayStart(shift(k,1)), out = [];
      events.forEach(function(e){
        if (!e || !e.id || e.status === "cancelled" || !e.start) return;
        var item = { id:e.id, title:String(e.summary || "(제목 없음)").trim(), repeat:!!e.recurringEventId,
          guests: Array.isArray(e.attendees) && e.attendees.some(function(a){ return a && !a.self; }) };
        if (e.start.date){
          var last = e.end && e.end.date;
          if (!(e.start.date <= k && (last ? k < last : k === e.start.date))) return;
          item.allDay = true; item.time = ""; item.sort = "";
        } else {
          var s = new Date(e.start.dateTime), en = new Date((e.end && e.end.dateTime) || e.start.dateTime);
          if (isNaN(s) || s >= to || (s < from && en <= from)) return;
          item.allDay = false; item.start = s; item.length = Math.max(0, en - s);
          item.time = hm(s); item.sort = s < from ? "00:00" : hm(s);
        }
        out.push(item);
      });
      return out.sort(function(a,b){ return a.sort.localeCompare(b.sort); });
    }
    function when(date){ return { dateTime: iso(date)+"T"+hm(date)+":00", timeZone: zone }; }
    function at(base, time){
      var t = time.split(":").map(Number);
      return new Date(base.getFullYear(), base.getMonth(), base.getDate(), t[0], t[1]);
    }

    function open(item){
      edit = item
        ? { id:item.id, day:key(), title:item.title, time:item.time, from:item, confirm:false, busy:false, error:"" }
        : { id:null, day:key(), title:"", time:"", from:null, confirm:false, busy:false, error:"" };
      paint(true);
      if (!item && $("evTitle")) $("evTitle").focus();
    }
    function close(){ edit = null; paint(true); }
    function write(method, url, body){
      var current = edit;
      current.busy = true; current.error = ""; blur(); paint(true);
      request(method, url, body).then(function(){ return refresh(); }).then(function(){
        if (edit === current) close();
      }, function(err){
        current.busy = false; current.confirm = false;
        if (err && err.status === 401){ drop(); state = "disconnected"; current.error = "캘린더를 다시 연결한 뒤 저장해 주세요"; }
        else if (err && (err.status === 403 || err.status === 404)) current.error = "고칠 수 없는 일정이에요";
        else current.error = "저장했는지 확인되지 않았어요. 캘린더를 확인한 뒤 다시 해 주세요";
        paint(true);
      });
    }
    function submit(){
      if (!edit || edit.busy) return;
      var name = edit.title.trim(), item = edit.from;
      if (!name){ edit.error = "일정 이름을 적어 주세요"; return paint(true); }
      if (!item){
        var body = { summary:name };
        if (edit.time){
          var s = at(dayStart(edit.day), edit.time);
          body.start = when(s); body.end = when(new Date(s.getTime()+3600000));
        } else {
          body.start = { date:edit.day }; body.end = { date:shift(edit.day,1) };
        }
        return write("POST", API+"?sendUpdates=none", body);
      }
      var patch = {}, changed = false;
      if (name !== item.title){ patch.summary = name; changed = true; }
      if (!item.allDay && edit.time && edit.time !== item.time){
        var next = at(item.start, edit.time);
        patch.start = when(next); patch.end = when(new Date(next.getTime()+item.length)); changed = true;
      }
      if (!changed) return close();
      write("PATCH", API+"/"+encodeURIComponent(item.id)+"?sendUpdates="+(item.guests ? "all" : "none"), patch);
    }
    function remove(){
      if (!edit || edit.busy || !edit.from) return;
      write("DELETE", API+"/"+encodeURIComponent(edit.from.id)+"?sendUpdates="+(edit.from.guests ? "all" : "none"));
    }

    function editorNode(){
      var box = el("div","editor"), item = edit.from;
      var title = el("input"); title.id = "evTitle"; title.maxLength = 100; title.value = edit.title;
      title.placeholder = "일정 이름"; title.setAttribute("aria-label","일정 이름");
      title.addEventListener("input", function(){ edit.title = title.value; });
      title.addEventListener("keydown", function(e){ if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) submit(); });
      box.appendChild(title);
      if (!item || !item.allDay){
        var time = el("input"); time.type = "time"; time.id = "evTime"; time.value = edit.time;
        time.setAttribute("aria-label","시작 시간");
        time.addEventListener("input", function(){ edit.time = time.value; });
        box.appendChild(time);
      }
      var hints = [];
      if (!item) hints.push("시간을 비우면 종일 일정, 넣으면 1시간 일정이에요");
      if (item && item.repeat) hints.push("반복 일정 중 이 날짜 것만 바꿔요");
      if (item && item.guests) hints.push("참석자가 있어요. 저장·삭제하면 알림 메일이 가요");
      if (hints.length) box.appendChild(el("div","hint", hints.join(" · ")));
      if (edit.error) box.appendChild(el("div","hint bad", edit.error));
      var actions = el("div","actions");
      if (item){
        var del = el("button","remove", edit.confirm ? "정말 삭제" : "삭제"); del.id = "evDelete"; del.disabled = edit.busy;
        del.addEventListener("click", function(){
          if (!edit.confirm){ edit.confirm = true; return paint(true); }
          remove();
        });
        actions.appendChild(del);
      }
      var cancel = el("button","","취소"); cancel.disabled = edit.busy; cancel.addEventListener("click", close);
      var ok = el("button","save", edit.busy ? "저장 중" : "저장"); ok.id = "evSave"; ok.disabled = edit.busy;
      ok.addEventListener("click", submit);
      actions.append(cancel, ok);
      box.appendChild(actions);
      return box;
    }
    function message(){
      if (problem) return problem;
      if (state === "noconfig") return "구글 캘린더 설정 전이에요";
      if (state === "disconnected") return "버튼을 누르면 구글 캘린더 일정이 보여요";
      if (state === "loading") return "캘린더 불러오는 중";
      return "";
    }
    function paint(force){
      var box = $("events"), text = message(), active = document.activeElement;
      $("calNote").hidden = !text;
      $("calText").textContent = text;
      $("calButton").hidden = !(state === "disconnected" || state === "error");
      $("calButton").textContent = state === "error" ? "다시 불러오기" : "캘린더 연결";
      $("calButton").disabled = state === "disconnected" && !client;
      $("addEvent").disabled = state !== "ok" || !!edit;
      if (!force && active && active.tagName === "INPUT" && box.contains(active)) return;
      box.textContent = "";
      var list = eventsFor(key()), shown = false;
      list.forEach(function(item){
        if (edit && edit.id === item.id){ box.appendChild(editorNode()); shown = true; return; }
        var row = el("button","event");
        row.append(el("span","time", item.allDay ? "종일" : clock(item.sort)), el("span","what", item.title), el("span","go","수정"));
        row.disabled = state !== "ok" || !!(edit && edit.busy);
        row.addEventListener("click", function(){ open(item); });
        box.appendChild(row);
      });
      if (edit && !shown) box.appendChild(editorNode());
      else if (!list.length && !edit && state === "ok") box.appendChild(el("div","empty", view === "today" ? "오늘 일정 없음" : "내일 일정 없음"));
    }
    $("addEvent").addEventListener("click", function(){ open(null); });
    function connect(){ if (client) client.requestAccessToken({ prompt:"" }); }
    $("calButton").addEventListener("click", function(){
      if (state === "disconnected" && client) connect();
      else refresh();
    });

    /* past events between two moments, optionally matching a word; follows Google's pages */
    async function between(from, to, word){
      var out = [], page = "";
      for (var i=0; i<8; i++){
        var data = await request("GET", API + "?singleEvents=true&orderBy=startTime&maxResults=2500"
          + "&timeMin=" + encodeURIComponent(from.toISOString())
          + "&timeMax=" + encodeURIComponent(to.toISOString())
          + (word ? "&q=" + encodeURIComponent(word) : "")
          + (page ? "&pageToken=" + encodeURIComponent(page) : ""));
        out = out.concat((data && data.items) || []);
        page = data && data.nextPageToken;
        if (!page) break;
      }
      return out.filter(function(e){ return e && e.start && e.status !== "cancelled"; }).map(function(e){
        var allDay = !!e.start.date, s = allDay ? null : new Date(e.start.dateTime);
        return { date: allDay ? e.start.date : iso(s), time: allDay ? "종일" : clock(hm(s)),
          sort: allDay ? "" : hm(s), title: String(e.summary || "(제목 없음)").trim() };
      });
    }

    return { load:loadGoogle, start:start, forget:forget, refresh:refresh, paint:paint,
      closeEditor:function(){ edit = null; }, between:between, connect:connect,
      connected:function(){ return !!valid(); }, available:function(){ return !!CONFIG.googleClientId; } };
  })();

  /* ---------- past days: what was kept, by month or by a search word ---------- */
  var archive = (function(){
    var open = false, month = null, turn = 0, timer = null, cache = null;

    function monthOf(key){ var p = parts(key); return new Date(p[0], p[1]-1, 1); }
    function latest(){ return monthOf(shift(dates.today, -1)); }   /* on the 1st this is last month */
    function word(){ return $("pastQuery").value.trim(); }
    function note(text){ $("pastNote").textContent = text; $("pastNote").hidden = !text; }

    function show(){
      open = true; cache = null;
      $("pastQuery").value = ""; month = latest();
      screens(); load();
    }
    function close(){ open = false; turn++; clearTimeout(timer); screens(); }
    function screens(){
      $("past").hidden = !open;
      $("app").classList.toggle("browsing", open);
      $("tabPast").setAttribute("aria-pressed", String(open));
    }

    async function load(){
      if (!open || !user) return;
      var mine = ++turn, find = word().toLowerCase(), today = dates.today;
      var from = new Date(month), to = new Date(month.getFullYear(), month.getMonth()+1, 1);
      $("monthNav").hidden = !!find;
      $("monthLabel").textContent = month.getFullYear()+"년 "+(month.getMonth()+1)+"월";
      $("nextMonth").disabled = month >= latest();
      $("pastCal").hidden = !calendar.available() || calendar.connected();
      $("pastList").textContent = "";
      note("불러오는 중");

      var days = {}, problem = "";
      function dayFor(date){ return days[date] || (days[date] = { events:[], tasks:[], find:find }); }
      function wanted(date){
        if (date >= today) return false;
        return !!find || (date >= iso(from) && date < iso(to));
      }
      try {
        if (!cache) cache = await backend.allDays(user.uid);
        cache.forEach(function(entry){
          if (!wanted(entry.date)) return;
          var found = matching(normalize(entry.data).tasks, find);
          if (found.length) dayFor(entry.date).tasks = found;
        });
      } catch(e){ problem = "지난 할 일을 불러오지 못했어요"; }

      if (calendar.connected()){
        var start = find ? new Date(new Date().getFullYear()-3, 0, 1) : from;
        var end = dayStart(today);
        if (!find && to < end) end = to;
        try {
          if (start < end){
            (await calendar.between(start, end, find)).forEach(function(e){
              /* a trip that began before this month is listed on the month's first day */
              var date = !find && e.date < iso(from) ? iso(from) : e.date;
              if (wanted(date)) dayFor(date).events.push(e);
            });
          }
        } catch(e){ problem = "지난 일정을 불러오지 못했어요. 캘린더를 다시 연결해 주세요"; $("pastCal").hidden = false; }
      }

      if (mine !== turn) return;          /* a newer search or month replaced this one */
      var keys = Object.keys(days).sort().reverse(), shown = keys.slice(0, 100);
      shown.forEach(function(date){ $("pastList").appendChild(block(date, days[date])); });
      note(problem || (!keys.length ? nothing(find)
        : keys.length > shown.length ? "최근 100일만 보여요. 검색어를 더 자세히 적어 주세요" : ""));
    }

    function nothing(find){ return find ? "찾는 기록이 없어요" : "이 달에는 기록이 없어요"; }
    /* the written tasks to show, each remembering its place in the saved day */
    function matching(tasks, find){
      return tasks.map(function(t,i){ return { text:t.text, done:t.done, at:i }; })
        .filter(function(t){ return t.text.trim() && (!find || t.text.toLowerCase().indexOf(find) >= 0); });
    }

    async function remove(date, item, record){
      var mine = turn, owner = user;
      try {
        flush(date);                       /* an edit still waiting to be saved goes first */
        var all = await backend.allDays(owner.uid);
        if (user !== owner) return;
        var entry = all.find(function(x){ return x.date === date; });
        var tasks = normalize(entry && entry.data).tasks;
        var at = tasks[item.at] && tasks[item.at].text === item.text ? item.at
          : tasks.findIndex(function(t){ return t.text === item.text; });
        cache = all;
        if (at < 0) return load();         /* already changed on another device */
        tasks.splice(at,1);
        var data = normalize({ tasks:tasks });
        entry.data = data;
        if (days[date]) days[date] = normalize(data);
        backend.saveDay(owner.uid, date, data).catch(function(){
          if (user !== owner) return;
          cache = null;
          Promise.resolve(load()).then(function(){ note("삭제하지 못했어요. 다시 해 주세요"); });
        });
        if (mine !== turn) return load();  /* the list was redrawn meanwhile */
        record.tasks = matching(data.tasks, record.find);
        var box = $("pastList").querySelector('[data-date="'+date+'"]');
        if (!box) return;
        if (record.tasks.length || record.events.length) box.replaceWith(block(date, record));
        else box.remove();
        if (!$("pastList").children.length) note(nothing(record.find));
      } catch(e){
        await load();
        note("삭제하지 못했어요. 인터넷을 확인해 주세요");
      }
    }

    function block(date, day){
      var box = el("div","pastday"), head = el("div","pasthead");
      box.dataset.date = date;
      var done = day.tasks.filter(function(t){ return t.done; }).length;
      head.append(el("strong","", date.slice(0,4) === dates.today.slice(0,4) ? label(date) : date.slice(0,4)+"년 "+label(date)),
        el("span","", day.tasks.length ? done+"/"+day.tasks.length+" 완료" : ""));
      box.appendChild(head);
      day.events.sort(function(a,b){ return a.sort.localeCompare(b.sort); }).forEach(function(e){
        var line = el("div","pastline ev");
        line.append(el("span","time", e.time), el("span","what", e.title));
        box.appendChild(line);
      });
      day.tasks.forEach(function(t){
        var line = el("div","pastline" + (t.done ? " done" : ""));
        var del = el("button","del","×"), holder = { del:del, ta:null, armed:null, timer:null };
        del.setAttribute("aria-label", t.text+" 삭제");
        del.addEventListener("click", function(){
          if (holder.armed === null) return arm(holder, true);
          disarm(holder); del.disabled = true;
          remove(date, t, day);
        });
        line.append(el("span","mark", t.done ? "✓" : "○"), el("span","what", t.text), del);
        box.appendChild(line);
      });
      return box;
    }

    function move(step){ month = new Date(month.getFullYear(), month.getMonth()+step, 1); load(); }
    $("prevMonth").addEventListener("click", function(){ move(-1); });
    $("nextMonth").addEventListener("click", function(){ move(1); });
    $("pastQuery").addEventListener("input", function(){ clearTimeout(timer); timer = setTimeout(load, 400); });
    $("pastConnect").addEventListener("click", function(){ calendar.connect(); });
    $("tabPast").addEventListener("click", function(){
      if (open) return;
      flushAll(); blur(); calendar.closeEditor();
      $("tabToday").setAttribute("aria-pressed", "false");
      $("tabNext").setAttribute("aria-pressed", "false");
      show();
    });

    return { close:close, reload:function(){ if (open) load(); }, isOpen:function(){ return open; } };
  })();

  /* ---------- my tasks on screen ---------- */
  function fit(ta){
    ta.style.height = "32px";
    if (ta.scrollHeight > 32) ta.style.height = ta.scrollHeight + "px";
  }
  function filled(k){ return day(k).tasks.filter(function(t){ return t.text.trim(); }); }
  function leftovers(){
    var have = day(dates.next).tasks.map(function(t){ return t.text.trim(); });
    return day(dates.today).tasks.map(function(t){ return { text:t.text.trim(), done:t.done }; })
      .filter(function(t){ return t.text && !t.done && have.indexOf(t.text) < 0; });
  }
  function celebrate(){
    var box = $("sparks"), shapes = ["✨","⭐","💖","🎉","💜"];
    for (var i=0;i<28;i++){
      var b = el("b","", shapes[i % shapes.length]), angle = Math.random()*Math.PI*2, far = 90 + Math.random()*220;
      b.style.setProperty("--x", Math.cos(angle)*far+"px");
      b.style.setProperty("--y", Math.sin(angle)*far+"px");
      box.appendChild(b);
    }
    setTimeout(function(){ box.textContent = ""; }, 1300);
  }
  function paintRow(i){
    var t = day(key()).tasks[i], r = rows[i], ok = ready(key());
    var done = view === "today" && t.done;
    r.el.classList.toggle("done", done);
    r.btn.textContent = done ? "✓" : String(i+1);
    r.btn.disabled = !ok || view !== "today" || !t.text.trim();
    r.btn.setAttribute("aria-pressed", String(done));
    r.btn.setAttribute("aria-label", (i+1)+"번 " + (done ? "완료 취소" : "완료"));
    r.ta.readOnly = !ok;
    /* anything written can be deleted, and so can an added empty row; the five basic empty rows stay */
    r.del.hidden = !ok || !(t.text.trim() || i >= BASE);
    if (r.armed !== null && (r.del.hidden || r.armed !== r.key+"|"+t.text)) disarm(r);
  }
  /* deleting a written task takes two taps, so a stray touch loses nothing */
  function arm(r, mark){
    r.armed = mark;
    r.del.textContent = "삭제"; r.del.classList.add("armed");
    r.timer = setTimeout(function(){ disarm(r); if (r.ta) fit(r.ta); }, 4000);
  }
  function disarm(r){
    clearTimeout(r.timer); r.armed = null;
    r.del.textContent = "×"; r.del.classList.remove("armed");
  }
  function paintSummary(){
    var k = key(), list = filled(k), n = list.length, total = day(k).tasks.length;
    var done = list.filter(function(t){ return t.done; }).length;
    var percent = view === "today" ? (n ? Math.round(done/n*100) : 0) : Math.round(n/total*100);
    $("count").textContent = view === "today" ? (n ? done+"/"+n+" 완료" : "할 일 없음") : n+"개 적음";
    $("ring").style.setProperty("--p", percent);
    $("ringText").textContent = view === "today" ? percent+"%" : n+"개";
    $("addTask").disabled = !ready(k) || total >= MAX;
    var allDone = view === "today" && n > 0 && done === n;
    $("taskTile").classList.toggle("alldone", allDone);
    var s = statusText();
    $("status").textContent = s.text;
    $("status").className = s.bad ? "bad" : "";

    var foot = $("foot");
    if (view === "today"){
      var planned = filled(dates.next).length;
      foot.disabled = false;
      foot.textContent = planned ? "내일 할 일 "+planned+"개 적음 · 보기" : "🌙 내일 할 일 미리 적기";
    } else {
      var left = ready(dates.today) && ready(dates.next) ? leftovers().length : 0;
      var next = day(dates.next).tasks;
      var room = next.length < MAX || next.some(function(t){ return !t.text.trim(); });
      foot.disabled = !left || !room;
      foot.textContent = left ? (room ? "오늘 못 끝낸 일 "+left+"개 가져오기" : MAX+"칸이 모두 찼어요") : "내일 아침에 '오늘'로 바뀝니다";
    }
  }
  function makeRow(i){
    var node = el("div","row"), btn = el("button","num"), ta = el("textarea");
    ta.id = "task-"+i; ta.rows = 1; ta.maxLength = 80; ta.readOnly = true;
    ta.setAttribute("aria-label", (i+1)+"번 할 일");
    var del = el("button","del","×");
    del.setAttribute("aria-label", (i+1)+"번 할 일 삭제");
    del.hidden = true;
    node.append(btn, ta, del);
    var row = { el:node, btn:btn, ta:ta, del:del, key:"", armed:null, timer:null };
    del.addEventListener("click", function(){
      var k = key(), list = day(k).tasks, mark = k+"|"+list[i].text;
      if (list[i].text.trim() && row.armed !== mark){ arm(row, mark); fit(ta); return; }
      disarm(row); blur();
      list = day(k).tasks;              /* leaving the text box may have refreshed the list */
      list.splice(i,1);
      while (list.length < BASE) list.push({ text:"", done:false });
      touch(k); flush(k); paint();
    });
    btn.addEventListener("click", function(){
      var k = key(), t = day(k).tasks[i];
      var before = $("taskTile").classList.contains("alldone");
      t.done = !t.done;
      touch(k); flush(k); paintRow(i); paintSummary();
      if (!before && $("taskTile").classList.contains("alldone")) celebrate();
    });
    ta.addEventListener("input", function(){
      var k = row.key, t = day(k).tasks[i];
      var clean = ta.value.replace(/[\r\n]+/g," ");
      if (clean !== ta.value) ta.value = clean;
      t.text = clean;
      if (!clean.trim()) t.done = false;
      touch(k); paintRow(i); fit(ta);
    });
    ta.addEventListener("keydown", function(e){
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (i < rows.length-1) rows[i+1].ta.focus(); else ta.blur();
    });
    ta.addEventListener("blur", function(){ if (row.key) flush(row.key); });
    $("tasks").appendChild(node);
    return row;
  }
  function paint(){
    if (!user) return;
    var k = key(), d = day(k);
    $("date").textContent = label(k);
    $("tabToday").setAttribute("aria-pressed", String(!archive.isOpen() && view === "today"));
    $("tabNext").setAttribute("aria-pressed", String(!archive.isOpen() && view === "next"));
    while (rows.length > d.tasks.length) rows.pop().el.remove();
    while (rows.length < d.tasks.length) rows.push(makeRow(rows.length));
    rows.forEach(function(r,i){
      if (document.activeElement !== r.ta || r.key !== k) r.ta.value = d.tasks[i].text;
      r.key = k;
      r.ta.placeholder = i === 0 && !filled(k).length ? (view === "next" ? "가장 중요한 일부터" : "할 일 적기") : "";
      paintRow(i);
      fit(r.ta);
    });
    paintSummary();
  }

  function show(v){
    flushAll(); blur();
    archive.close();
    view = v; calendar.closeEditor();
    paint(); calendar.paint(true);
  }
  $("tabToday").addEventListener("click", function(){ show("today"); });
  $("tabNext").addEventListener("click", function(){ show("next"); });
  $("addTask").addEventListener("click", function(){
    var k = key(), list = day(k).tasks;
    if (list.length >= MAX) return;
    list.push({ text:"", done:false });
    touch(k); paint();
    rows[list.length-1].ta.focus();
  });
  $("foot").addEventListener("click", function(){
    if (view === "today") return show("next");
    var target = day(dates.next).tasks;
    leftovers().forEach(function(item){
      var free = target.findIndex(function(t){ return !t.text.trim(); });
      if (free >= 0) target[free] = { text:item.text, done:false };
      else if (target.length < MAX) target.push({ text:item.text, done:false });
    });
    touch(dates.next); flush(dates.next); paint();
  });

  /* ---------- day change and app lifecycle ---------- */
  function rollover(){
    var now = currentDates();
    if (now.today === dates.today) return false;
    flushAll(); blur();
    dates = now; view = "today"; calendar.closeEditor();
    watch(); paint(); calendar.paint(true);
    return true;
  }
  setInterval(rollover, 30000);
  setInterval(function(){ if (!document.hidden) calendar.refresh(); }, 300000);
  document.addEventListener("visibilitychange", function(){
    if (document.hidden) return flushAll();
    rollover(); calendar.refresh();
  });
  window.addEventListener("pagehide", flushAll);
  window.addEventListener("resize", function(){ rows.forEach(function(r){ fit(r.ta); }); });

  function onUser(next){
    unsubs.forEach(function(u){ u(); });
    unsubs = [];
    user = next;
    archive.close();
    Object.keys(saves).forEach(function(k){ clearTimeout(saves[k].timer); });
    days = {}; loaded = {}; saves = {}; note = ""; view = "today";
    rows.forEach(function(r){ r.el.remove(); }); rows = [];
    $("userPw").value = ""; $("userPw2").value = "";
    if (!user){
      screen("auth");
      return;
    }
    dates = currentDates();
    screen("app");
    paint(); watch(); calendar.start();
  }

  (async function start(){
    var cloud = !!(CONFIG.firebase && CONFIG.firebase.apiKey);
    try {
      backend = window.MYDAY_BACKEND || (cloud ? await cloudBackend(CONFIG.firebase) : deviceBackend());
    } catch(e){
      $("bootText").textContent = "연결하지 못했어요. 인터넷을 확인하고 새로 고침해 주세요";
      return;
    }
    var device = backend.kind === "device";
    $("authForm").hidden = device;
    $("setupNote").hidden = !device;
    $("modeUp").hidden = CONFIG.allowSignup === false;
    $("authSeg").hidden = CONFIG.allowSignup === false;
    $("logout").textContent = device ? "나가기" : "로그아웃";
    calendar.load();
    backend.onUser(onUser);
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function(){});
  })();
})();
