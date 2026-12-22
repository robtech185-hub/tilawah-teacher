/* فصل تلاوة الذكي — فصل مرئي مباشر بين المعلم والطالب داخل تطبيق تلاوة
   WebRTC (صوت وصورة مباشرة بين الجهازين) + Supabase Realtime للإشارة فقط. لا Meet ولا Zoom.
   نفس الملف يُستخدم في تطبيق المعلم وتطبيق الطالب. */
(function () {
  const CFG = window.TILAWA_CONFIG || {};
  const EARLY = 15 * 6e4, LATE = 45 * 6e4;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ar = s => String(s).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
  const p2 = n => String(n).padStart(2, "0");
  const supported = () => !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    mic: svg('<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>'),
    cam: svg('<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>'),
    flip: svg('<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'),
    chat: svg('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'),
    leave: svg('<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/>'),
    screen: svg('<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>'),
    send: svg('<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>'),
    x: svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>')
  };
  const iceCfg = () => ({
    iceServers: CFG.ICE_SERVERS && CFG.ICE_SERVERS.length ? CFG.ICE_SERVERS : [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }, { urls: "stun:stun.cloudflare.com:3478" }],
    iceCandidatePoolSize: 4
  });

  /* ---------- نافذة وقت الدخول: من 15 دقيقة قبل الموعد حتى 45 دقيقة بعد انتهائه ---------- */
  function windowState(startsAt, mins) {
    const s = new Date(startsAt).getTime(), e = s + (mins || 30) * 6e4, n = Date.now();
    if (n < s - EARLY) return { s: "early", wait: s - EARLY - n, start: s, end: e };
    if (n > e + LATE) return { s: "over", start: s, end: e };
    return { s: "open", start: s, end: e };
  }
  const waitTxt = ms => { const m = Math.ceil(ms / 6e4); if (m < 60) return "بعد " + ar(m) + " د"; const h = Math.floor(m / 60); return h < 24 ? "بعد " + ar(h) + " س" : "بعد " + ar(Math.round(h / 24)) + " يوم"; };

  function toast(t, b) {
    let x = document.getElementById("tcToast");
    if (!x) { x = document.createElement("div"); x.id = "tcToast"; x.className = "tc-toast"; document.body.appendChild(x); }
    x.innerHTML = `<strong>${esc(t)}</strong>${b ? `<span>${esc(b)}</span>` : ""}`; x.classList.add("show");
    clearTimeout(x._t); x._t = setTimeout(() => x.classList.remove("show"), 3200);
  }

  /* ---------- زر الدخول في قوائم الحصص ---------- */
  function joinBtn(l) {
    const w = windowState(l.starts_at, l.duration_min);
    if (w.s === "over") return `<span class="tc-over">انتهت الحصة</span>`;
    const open = w.s === "open";
    return `<button type="button" class="tc-join${open ? " live" : ""}" data-tcj="${esc(l.id)}" data-s="${esc(l.starts_at)}" data-m="${+l.duration_min || 30}"><i>${I.cam}</i><span>${open ? "ادخل فصل تلاوة الذكي" : "الفصل يفتح " + waitTxt(w.wait)}</span></button>`;
  }
  /* info(id) => { lesson, peerName }  */
  function wire(root, ctx) {
    if (!root) return;
    const paint = () => root.querySelectorAll("[data-tcj]").forEach(b => {
      const w = windowState(b.dataset.s, +b.dataset.m), open = w.s === "open";
      b.classList.toggle("live", open); b.querySelector("span").textContent = open ? "ادخل فصل تلاوة الذكي" : w.s === "over" ? "انتهت الحصة" : "الفصل يفتح " + waitTxt(w.wait);
    });
    root.querySelectorAll("[data-tcj]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      const inf = ctx.info(b.dataset.tcj); if (!inf) return;
      open({ sb: ctx.sb, uid: ctx.uid, role: ctx.role, myName: ctx.myName, lesson: inf.lesson, peerName: inf.peerName });
    });
    const iv = setInterval(() => { if (!document.body.contains(root)) return clearInterval(iv); paint(); }, 30000);
  }

  /* ======================================================================= */
  let S = null;

  async function open(o) {
    if (S) return;
    if (!supported()) return toast("جهازك لا يدعم الفصل المرئي", "حدّث التطبيق أو المتصفح");
    const w = windowState(o.lesson.starts_at, o.lesson.duration_min);
    if (w.s === "early") return toast("الفصل لم يفتح بعد", "يفتح قبل موعد الحصة بـ 15 دقيقة");
    if (w.s === "over") return toast("انتهى وقت هذه الحصة");
    try { const r = await o.sb.from("tl_lessons").select("id").eq("id", o.lesson.id).maybeSingle(); if (r.error || !r.data) throw 0; }
    catch (_) { return toast("تعذّر فتح الفصل", "تحقق من الاتصال بالإنترنت"); }

    S = {
      o, role: o.role, sid: Math.random().toString(36).slice(2, 10), end: w.end, start: w.start, peer: o.peerName || (o.role === "teacher" ? "الطالب" : "المعلم"),
      local: new MediaStream(), raw: [], actx: null, mushaf: null, remote: null, pc: null, senders: {}, pend: [], gen: 0, lastTry: 0,
      live: false, peerHere: false, peerLive: false, peerSt: { mic: true, cam: true, share: false },
      mic: false, cam: false, share: false, facing: "user", hand: false, unread: 0, chatOpen: false, msgs: [], q: 0, bad: 0, good: 0, hintAt: 0,
      timers: [], ch: null, els: {}, closing: false, wl: null
    };
    build(); push();
    /* العدّاد المركزي والاستراحات وتنبيه التلاوة والأذان (classroom-sync.js) */
    if (window.TilawaClassSync) S.sync = window.TilawaClassSync.create(S, { toast, send, online: ok => { if (S && S.live && !ok) setChip("mid", "الاتصال بالخادم ضعيف…"); } });
    await acquire();
    paintLobby();
    await connect();
    S.timers.push(setInterval(tick, 1000));
    S.timers.push(setInterval(watchdog, 5000));
    S.timers.push(setInterval(stats, 3000));
    tick();
  }

  /* ---------- الواجهة ---------- */
  function build() {
    const r = document.createElement("div"); r.className = "tc"; r.dir = "rtl"; r.setAttribute("role", "dialog"); r.setAttribute("aria-label", "فصل تلاوة الذكي");
    const quick = S.role === "teacher" ? ["أحسنت 👏", "أعد الآية من فضلك", "ركّز على التجويد", "بارك الله فيك"] : ["لم أسمع جيدًا", "أعد من فضلك", "الصوت متقطع", "جزاك الله خيرًا"];
    r.innerHTML = `
      <div class="tc-bg"></div>
      <header class="tc-top">
        <div class="tc-brand"><img src="assets/logo.png" alt=""><div><b>فصل تلاوة الذكي</b><small>${esc(S.o.lesson.subject || "حصة تلاوة")} • ${esc(S.peer)}</small></div></div>
        <div class="tc-meta"><span class="tc-chip" data-chip>جارٍ التجهيز…</span><span class="tc-time" data-time></span></div>
      </header>

      <section class="tc-lobby" data-lobby>
        <div class="tc-prev"><video data-pv autoplay playsinline muted></video><div class="tc-av" data-pav>${esc(initial(S.o.myName))}</div><span class="tc-prev-t" data-ptxt></span></div>
        <div class="tc-tog">
          <button type="button" class="tc-rb" data-act="mic" aria-label="الميكروفون">${I.mic}<em>الميكروفون</em></button>
          <button type="button" class="tc-rb" data-act="cam" aria-label="الكاميرا">${I.cam}<em>الكاميرا</em></button>
          <button type="button" class="tc-rb" data-act="flip" aria-label="قلب الكاميرا">${I.flip}<em>قلب</em></button>
        </div>
        <div class="tc-peer" data-peer></div>
        <p class="tc-note" data-note></p>
        <button type="button" class="tc-go" data-act="join">ادخل الفصل الآن</button>
        <button type="button" class="tc-back" data-act="exit">رجوع</button>
      </section>

      <section class="tc-call" data-call hidden>
        <video class="tc-remote" data-rv autoplay playsinline></video>
        <div class="tc-ravatar" data-rav hidden><span>${esc(initial(S.peer))}</span><small>${esc(S.peer)}</small></div>
        <div class="tc-wait" data-wait><div class="tc-halo"><img src="assets/logo.png" alt=""></div><b data-wt>بانتظار ${esc(S.peer)}…</b><small>سيبدأ الفصل تلقائيًا عند دخوله</small></div>
        <div class="tc-badges"><span class="tc-bd" data-pm hidden>🔇 ${esc(S.peer)} كتم الميكروفون</span><span class="tc-bd gold" data-hand hidden>✋ ${esc(S.peer)} يطلب الكلمة</span></div>
        <div class="tc-pip" data-pip><video data-lv autoplay playsinline muted></video><div class="tc-av sm" data-lav hidden>${esc(initial(S.o.myName))}</div></div>
        <button type="button" class="tc-hint" data-hint hidden></button>
        <div class="tc-bar" data-bar>
          <button type="button" class="tc-rb" data-act="mic" aria-label="الميكروفون">${I.mic}</button>
          <button type="button" class="tc-rb" data-act="cam" aria-label="الكاميرا">${I.cam}</button>
          <button type="button" class="tc-rb" data-act="flip" aria-label="قلب الكاميرا">${I.flip}</button>
          ${S.role === "teacher" && navigator.mediaDevices.getDisplayMedia ? `<button type="button" class="tc-rb" data-act="share" aria-label="مشاركة الشاشة">${I.screen}</button>` : ""}
          ${S.role === "student" ? `<button type="button" class="tc-rb" data-act="hand" aria-label="طلب الكلمة">✋</button>` : ""}
          ${window.TilawaClassSync ? `<button type="button" class="tc-rb" data-act="tools" aria-label="أدوات الحصة">${window.TilawaClassSync.ICON.tools}</button>` : ""}
          <button type="button" class="tc-rb" data-act="mushaf" aria-label="المصحف">📖</button>
          <button type="button" class="tc-rb" data-act="chat" aria-label="الدردشة">${I.chat}<b data-unread hidden>0</b></button>
          <button type="button" class="tc-rb end" data-act="leave" aria-label="مغادرة">${I.leave}</button>
        </div>
        <div class="tc-chat" data-chat hidden>
          <div class="tc-chat-h"><b>💬 دردشة الفصل</b><button type="button" data-act="chat" aria-label="إغلاق">${I.x}</button></div>
          <div class="tc-msgs" data-msgs><p class="tc-empty">الرسائل هنا تُحذف بانتهاء الفصل</p></div>
          <div class="tc-quick">${quick.map(t => `<button type="button" data-q="${esc(t)}">${esc(t)}</button>`).join("")}</div>
          <div class="tc-in"><input data-ci placeholder="اكتب رسالة…" maxlength="400" autocomplete="off"><button type="button" data-act="send" aria-label="إرسال">${I.send}</button></div>
        </div>
      </section>
      <div class="tc-sheet" data-sheet hidden></div>`;
    document.body.appendChild(r); document.body.classList.add("tc-lock");
    S.root = r;
    if (window.TilawaMushaf) S.mushaf = window.TilawaMushaf.create(S, { send, toast });
    const q = s => r.querySelector(s);
    S.els = { chip: q("[data-chip]"), time: q("[data-time]"), lobby: q("[data-lobby]"), call: q("[data-call]"), pv: q("[data-pv]"), pav: q("[data-pav]"), ptxt: q("[data-ptxt]"), peer: q("[data-peer]"), note: q("[data-note]"),
      rv: q("[data-rv]"), rav: q("[data-rav]"), wait: q("[data-wait]"), wt: q("[data-wt]"), pm: q("[data-pm]"), hand: q("[data-hand]"), lv: q("[data-lv]"), lav: q("[data-lav]"), hint: q("[data-hint]"), chat: q("[data-chat]"), msgs: q("[data-msgs]"), ci: q("[data-ci]"), unread: q("[data-unread]"), sheet: q("[data-sheet]") };
    r.addEventListener("click", e => {
      const b = e.target.closest("[data-act]"); if (b) return act(b.dataset.act);
      const qk = e.target.closest("[data-q]"); if (qk) return chatSend(qk.dataset.q);
      if (e.target.closest(".tc-remote,.tc-wait,.tc-ravatar")) r.classList.toggle("tc-immersive");
    });
    S.els.ci.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); chatSend(S.els.ci.value); } });
    S.els.hint.onclick = () => {
      if (S.els.hint.dataset.snd) { delete S.els.hint.dataset.snd; S.els.hint.hidden = true; S.els.rv.muted = false; const p = S.els.rv.play(); if (p && p.catch) p.catch(() => {}); return; }
      if (S.cam) toggleCam(); S.els.hint.hidden = true;
    };
  }
  const initial = n => (String(n || "").trim()[0] || "ت");

  function act(a) {
    if (!S) return;
    if (a === "mic") toggleMic(); else if (a === "cam") toggleCam(); else if (a === "flip") flip();
    else if (a === "join") goLive(); else if (a === "exit") close();
    else if (a === "leave") leaveAsk(); else if (a === "chat") chatToggle(); else if (a === "send") chatSend(S.els.ci.value);
    else if (a === "hand") { S.hand = !S.hand; send("hand", { on: S.hand }); paintBar(); toast(S.hand ? "تم إرسال طلب الكلمة للمعلم ✋" : "تم إلغاء طلب الكلمة"); }
    else if (a === "share") toggleShare();
    else if (a === "mushaf") S.mushaf && S.mushaf.toggle();
    else if (a === "tools") S.sync && S.sync.openTools();
  }

  function paintBar() {
    S.root.querySelectorAll('[data-act="mic"]').forEach(b => b.classList.toggle("off", !S.mic));
    S.root.querySelectorAll('[data-act="cam"]').forEach(b => b.classList.toggle("off", !S.cam && !S.share));
    S.root.querySelectorAll('[data-act="hand"]').forEach(b => b.classList.toggle("on", S.hand));
    S.root.querySelectorAll('[data-act="share"]').forEach(b => b.classList.toggle("on", S.share));
    const mirror = S.facing === "user" && !S.share;
    [S.els.pv, S.els.lv].forEach(v => v.classList.toggle("mirror", mirror));
    S.els.pav.hidden = S.cam || S.share; S.els.lav.hidden = S.cam || S.share;
    S.els.pv.style.visibility = S.cam || S.share ? "visible" : "hidden";
    S.els.lv.style.visibility = S.cam || S.share ? "visible" : "hidden";
  }
  function paintLobby() {
    const e = S.els, hasA = S.local.getAudioTracks().length, hasV = S.local.getVideoTracks().length;
    e.pv.srcObject = S.local; e.lv.srcObject = S.local;
    e.ptxt.textContent = hasV ? "هكذا يراك " + S.peer : "الكاميرا مغلقة";
    e.note.className = "tc-note";
    if (!hasA && !hasV) { e.note.classList.add("bad"); e.note.textContent = "لم نتمكن من الوصول للكاميرا أو الميكروفون. اسمح بالوصول من إعدادات الجهاز ثم اضغط زر الميكروفون أو الكاميرا لإعادة المحاولة. يمكنك الدخول للمشاهدة والاستماع."; }
    else if (!hasV) { e.note.classList.add("warn"); e.note.textContent = "ستدخل بالصوت فقط. اضغط زر الكاميرا لتشغيلها وقتما تشاء."; }
    else e.note.textContent = "تأكد أن صوتك وصورتك واضحان، وأن المكان هادئ ومضاء جيدًا.";
    paintBar(); paintPeer();
  }
  function paintPeer() {
    if (!S) return;
    const e = S.els, who = S.role === "teacher" ? "الطالب" : "المعلم";
    e.peer.className = "tc-peer" + (S.peerHere ? " ok" : "");
    e.peer.innerHTML = S.peerHere ? `<i></i> ${who} <b>${esc(S.peer)}</b> ${S.peerLive ? "داخل الفصل الآن" : "في غرفة الانتظار"}` : `<i></i> ${who} <b>${esc(S.peer)}</b> لم يصل بعد`;
  }
  function setChip(kind, text) { const c = S.els.chip; c.className = "tc-chip " + kind; c.textContent = text; }

  /* ---------- الميديا ---------- */
  async function gum(c) { try { return await navigator.mediaDevices.getUserMedia(c); } catch (e) { S.err = e; return null; } }
  const AUD = { echoCancellation: true, noiseSuppression: false, autoGainControl: true, channelCount: 1 };
  /* رفع الصوت وتوضيحه قبل إرساله: إزالة الهمهمة، موازنة، تكبير، ثم منع التشويش */
  async function boost(raw) {
    try {
      const A = window.AudioContext || window.webkitAudioContext, c = S.actx || (S.actx = new A());
      await Promise.race([c.resume(), new Promise(r => setTimeout(r, 800))]);
      if (c.state !== "running") return raw;
      const node = (n, v) => { for (const k in v) n[k].value = v[k]; return n; };
      const out = c.createMediaStreamDestination();
      c.createMediaStreamSource(new MediaStream([raw]))
        .connect(node(Object.assign(c.createBiquadFilter(), { type: "highpass" }), { frequency: 90 })).connect(node(c.createDynamicsCompressor(), { threshold: -30, ratio: 4, attack: .005, release: .25 }))
        .connect(node(c.createGain(), { gain: 2 })).connect(node(c.createDynamicsCompressor(), { threshold: -4, knee: 0, ratio: 20, attack: .002, release: .1 })).connect(out);
      S.raw.push(raw);
      c.onstatechange = () => { if (c.state !== "running" && c.state !== "closed") c.resume().catch(() => {}); };
      return out.stream.getAudioTracks()[0];
    } catch (_) { return raw; }
  }
  const opus = d => ({ type: d.type, sdp: d.sdp.replace(/useinbandfec=1/g, "useinbandfec=1;maxaveragebitrate=64000;usedtx=0") });
  const vid = () => ({ facingMode: { ideal: S.facing }, width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24, max: 30 } });
  async function acquire() {
    let st = await gum({ audio: AUD, video: vid() }) || await gum({ audio: AUD, video: false });
    if (st) for (const t of st.getTracks()) S.local.addTrack(t.kind === "audio" ? await boost(t) : t);
    S.mic = S.local.getAudioTracks().length > 0; S.cam = S.local.getVideoTracks().length > 0;
  }
  const setSender = (k, t) => { const s = S.senders[k]; if (s) s.replaceTrack(t || null).catch(() => {}); };
  async function toggleMic() {
    let t = S.local.getAudioTracks()[0];
    if (!t) { const st = await gum({ audio: AUD, video: false }); if (!st) return toast("تعذّر الوصول للميكروفون", "اسمح به من إعدادات الجهاز"); t = await boost(st.getAudioTracks()[0]); S.local.addTrack(t); setSender("audio", t); S.mic = true; }
    else { t.enabled = !t.enabled; S.mic = t.enabled; }
    paintBar(); sendState();
  }
  async function toggleCam() {
    if (S.share) return toast("أوقف مشاركة الشاشة أولًا");
    const t = S.local.getVideoTracks()[0];
    if (t) { t.stop(); S.local.removeTrack(t); setSender("video", null); S.cam = false; }
    else { const st = await gum({ audio: false, video: vid() }); if (!st) return toast("تعذّر تشغيل الكاميرا", "اسمح بها من إعدادات الجهاز"); const nt = st.getVideoTracks()[0]; S.local.addTrack(nt); setSender("video", nt); S.cam = true; }
    S.els.pv.srcObject = S.local; S.els.lv.srcObject = S.local; if (S.live) { S.q = 0; applyQ(); }
    if (S.els.hint) S.els.hint.hidden = true;
    if (S.els.note) paintLobbyNote(); paintBar(); sendState();
  }
  function paintLobbyNote() { if (S.live) return; const hasV = S.local.getVideoTracks().length; S.els.ptxt.textContent = hasV ? "هكذا يراك " + S.peer : "الكاميرا مغلقة"; }
  async function flip() {
    if (!S.cam || S.share) return toast("شغّل الكاميرا أولًا");
    S.facing = S.facing === "user" ? "environment" : "user";
    const old = S.local.getVideoTracks()[0]; if (old) { old.stop(); S.local.removeTrack(old); }
    const st = await gum({ audio: false, video: vid() });
    if (!st) { S.facing = S.facing === "user" ? "environment" : "user"; S.cam = false; setSender("video", null); paintBar(); return toast("تعذّر قلب الكاميرا"); }
    const nt = st.getVideoTracks()[0]; S.local.addTrack(nt); setSender("video", nt); S.els.pv.srcObject = S.local; S.els.lv.srcObject = S.local; paintBar();
  }
  async function toggleShare() {
    if (S.share) return stopShare();
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: true }), t = ds.getVideoTracks()[0];
      S.shareStream = ds; t.onended = stopShare; setSender("video", t); S.share = true; S.els.lv.srcObject = ds; paintBar(); sendState(); toast("تتم مشاركة شاشتك الآن");
    } catch (_) { /* أُلغيت المشاركة */ }
  }
  function stopShare() {
    if (!S || !S.share) return;
    S.shareStream && S.shareStream.getTracks().forEach(t => t.stop()); S.shareStream = null; S.share = false;
    setSender("video", S.local.getVideoTracks()[0] || null); S.els.lv.srcObject = S.local; paintBar(); sendState();
  }

  /* ---------- القناة (الإشارة + الدردشة) ---------- */
  function send(event, p) { if (S && S.ch) S.ch.send({ type: "broadcast", event, payload: { ...p, sid: S.sid, role: S.role } }); }
  function sendState() { send("state", { mic: S.mic, cam: S.cam || S.share, share: S.share }); track(); }
  function track() { if (S && S.ch) S.ch.track({ role: S.role, name: S.o.myName || "", live: S.live }).catch(() => {}); }

  function joinCh(priv) {
    return new Promise(res => {
      const ch = S.o.sb.channel("class:" + S.o.lesson.id, { config: { private: priv, broadcast: { self: false, ack: false }, presence: { key: S.sid } } });
      ch.on("broadcast", { event: "sig" }, m => onSig(m.payload))
        .on("broadcast", { event: "chat" }, m => onChat(m.payload))
        .on("broadcast", { event: "hand" }, m => onHand(m.payload))
        .on("broadcast", { event: "state" }, m => onState(m.payload))
        .on("broadcast", { event: "mushaf" }, m => S && S.mushaf && S.mushaf.on(m.payload))
        .on("broadcast", { event: "end" }, m => onEnd(m.payload))
        .on("broadcast", { event: "sync" }, () => S && S.sync && S.sync.refresh())
        .on("presence", { event: "sync" }, () => onPresence(ch));
      let done = false;
      const fin = ok => { if (!done) { done = true; res({ ch, ok }); } };
      ch.subscribe(st => {
        if (st === "SUBSCRIBED") { if (!done) fin(true); else if (S) { S.ch = ch; track(); setChip(S.live && S.pc && S.pc.connectionState === "connected" ? "good" : "mid", S.live ? "تم استعادة الاتصال" : "متصل"); } }
        else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") { if (!done) fin(false); else if (S && !S.closing) setChip("bad", "الاتصال بالخادم ضعيف… نعيد المحاولة"); }
      });
      setTimeout(() => fin(false), 9000);
    });
  }
  async function connect() {
    let r = await joinCh(true);
    if (!r.ok) { try { await S.o.sb.removeChannel(r.ch); } catch (_) {} r = await joinCh(false); }
    if (!S) return;
    if (!r.ok) { setChip("bad", "لا يوجد اتصال"); S.els.note.className = "tc-note bad"; S.els.note.textContent = "تعذّر الاتصال بخادم الفصل. تأكد من الإنترنت ثم ارجع وادخل مجددًا."; return; }
    S.ch = r.ch; setChip("mid", "جاهز للدخول"); track();
  }
  function onPresence(ch) {
    if (!S) return;
    const was = S.peerLive; let here = false, live = false;
    Object.values(ch.presenceState()).forEach(a => a.forEach(m => { if (m.role && m.role !== S.role) { here = true; if (m.live) live = true; } }));
    S.peerHere = here; S.peerLive = live; paintPeer();
    if (S.live) {
      if (live && !was) { if (S.role === "student") send("sig", { t: "hello" }); else send("sig", { t: "ready" }); }
      if (!live && was) peerGone("غادر " + S.peer + " الفصل — بانتظار عودته");
    }
  }

  /* ---------- الاتصال المباشر ---------- */
  async function goLive() {
    if (!S || S.live) return;
    if (!S.ch) return toast("لا يوجد اتصال بالخادم", "ارجع وادخل مجددًا");
    S.live = true; S.els.lobby.hidden = true; S.els.call.hidden = false; if (S.sync) S.sync.startBeats();
    S.els.lv.srcObject = S.local; paintBar(); setChip("mid", "جارٍ الاتصال…");
    S.els.wt.textContent = "بانتظار " + S.peer + "…"; S.els.wait.hidden = false;
    S.q = 0; sendState();
    send("sig", { t: S.role === "student" ? "hello" : "ready" });
    try { if (navigator.wakeLock) S.wl = await navigator.wakeLock.request("screen"); } catch (_) {}
    S.root.classList.add("live");
  }
  function closePC() {
    if (S.pc) { const p = S.pc; S.pc = null; p.ontrack = p.onicecandidate = p.onconnectionstatechange = p.oniceconnectionstatechange = null; try { p.close(); } catch (_) {} }
    S.pend = []; S.senders = {};
  }
  function newPC(offerer) {
    closePC();
    const pc = S.pc = new RTCPeerConnection(iceCfg());
    S.remote = new MediaStream(); S.els.rv.srcObject = S.remote;
    pc.ontrack = e => { if (!S.remote.getTracks().includes(e.track)) S.remote.addTrack(e.track); const p = S.els.rv.play(); if (p && p.catch) p.catch(() => soundHint()); };
    pc.onicecandidate = e => { if (e.candidate) send("sig", { t: "cand", gen: S.gen, cand: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => connState(pc);
    pc.oniceconnectionstatechange = () => { if (pc === S.pc && pc.iceConnectionState === "failed" && S.role === "teacher") restartIce(); };
    /* المعلم (صاحب العرض) فقط ينشئ قنوات الصوت والصورة. المجيب (الطالب) لا يُنشئ قنوات قبل استلام العرض،
       لأن قنوات addTransceiver لا تُربط بالعرض القادم فتصبح الإجابة recvonly ولا يصل صوت ولا صورة الطالب للمعلم. */
    if (offerer) ["audio", "video"].forEach(k => {
      const tr = pc.addTransceiver(k, { direction: "sendrecv" }); S.senders[k] = tr.sender;
      const t = k === "video" && S.share ? S.shareStream.getVideoTracks()[0] : S.local.getTracks().find(x => x.kind === k);
      if (t) tr.sender.replaceTrack(t).catch(() => {});
    });
    return pc;
  }
  /* المجيب: بعد setRemoteDescription نربط قنوات العرض نفسها بميكروفون وكاميرا الطالب ونجعلها sendrecv */
  async function bindAnswerer() {
    const pc = S.pc; if (!pc) return;
    for (const tr of pc.getTransceivers()) {
      const k = tr.receiver && tr.receiver.track && tr.receiver.track.kind; if (!k) continue;
      try { tr.direction = "sendrecv"; } catch (_) {}
      S.senders[k] = tr.sender;
      const t = k === "video" && S.share && S.shareStream ? S.shareStream.getVideoTracks()[0] : S.local.getTracks().find(x => x.kind === k);
      if (t) { try { await tr.sender.replaceTrack(t); } catch (_) {} }
    }
  }
  function soundHint() {
    if (!S || !S.els.hint) return;
    S.els.hint.dataset.snd = "1"; S.els.hint.textContent = "🔊 اضغط هنا لتفعيل الصوت"; S.els.hint.hidden = false;
  }
  function connState(pc) {
    if (!S || pc !== S.pc) return;
    const st = pc.connectionState;
    if (st === "connected") { S.els.wait.hidden = true; setChip("good", "اتصال ممتاز"); sendState(); tune(); S.bad = S.good = 0; }
    else if (st === "connecting") setChip("mid", "جارٍ الاتصال…");
    else if (st === "disconnected") { setChip("mid", "الاتصال ضعيف…"); if (S.role === "teacher") setTimeout(() => { if (S && S.pc === pc && pc.connectionState !== "connected") restartIce(); }, 3500); }
    else if (st === "failed") { setChip("bad", "انقطع الاتصال — نعيد المحاولة"); if (S.role === "teacher") restartIce(); else send("sig", { t: "hello" }); }
  }
  async function makeOffer(fresh) {
    S.lastTry = Date.now();
    if (fresh || !S.pc) { S.gen++; newPC(true); }
    const o = await S.pc.createOffer(fresh ? {} : { iceRestart: true });
    await S.pc.setLocalDescription(o);
    send("sig", { t: "offer", gen: S.gen, fresh: !!fresh, sdp: opus(S.pc.localDescription) });
  }
  const restartIce = () => S && S.live && S.peerLive && makeOffer(false).catch(() => makeOffer(true).catch(() => {}));
  async function onSig(p) {
    if (!S || !p || p.sid === S.sid || p.role === S.role) return;
    try {
      if (p.t === "hello") { if (S.role === "teacher" && S.live && Date.now() - S.lastTry > 1500) await makeOffer(true); }
      else if (p.t === "ready") { if (S.role === "student" && S.live) { S.lastTry = Date.now(); send("sig", { t: "hello" }); } }
      else if (p.t === "offer") { if (S.role === "student" && S.live) await onOffer(p); }
      else if (p.t === "answer") { if (S.role === "teacher" && S.pc && p.gen === S.gen) { await S.pc.setRemoteDescription(p.sdp); flush(); tune(); } }
      else if (p.t === "cand") { if (p.gen >= S.gen) { S.pend.push({ gen: p.gen, cand: p.cand }); flush(); } }
    } catch (e) { console.warn("class sig", e); }
  }
  async function onOffer(p) {
    if (p.fresh || !S.pc) { S.gen = p.gen; newPC(false); }
    await S.pc.setRemoteDescription(p.sdp); flush();
    await bindAnswerer();
    const a = await S.pc.createAnswer(); await S.pc.setLocalDescription(a);
    send("sig", { t: "answer", gen: S.gen, sdp: opus(S.pc.localDescription) }); tune();
  }
  function flush() {
    if (!S.pc || !S.pc.remoteDescription) return;
    const keep = []; S.pend.forEach(x => { if (x.gen === S.gen) S.pc.addIceCandidate(x.cand).catch(() => {}); else if (x.gen > S.gen) keep.push(x); }); S.pend = keep;
  }
  function peerGone(msg) {
    if (!S) return; S.mushaf && S.mushaf.peerGone(); closePC(); S.remote = null; S.els.rv.srcObject = null; S.els.rav.hidden = true; S.els.pm.hidden = true; S.els.hand.hidden = true;
    S.els.wt.textContent = msg; S.els.wait.hidden = false; setChip("mid", "بانتظار " + S.peer);
  }
  function watchdog() {
    if (!S || !S.live || !S.peerLive) return;
    const ok = S.pc && S.pc.connectionState === "connected";
    if (ok || Date.now() - S.lastTry < 8000) return;
    if (S.role === "teacher") makeOffer(true).catch(() => {}); else { S.lastTry = Date.now(); send("sig", { t: "hello" }); }
  }

  /* ---------- الجودة الذكية: تضبط دقة الفيديو تلقائيًا حسب الشبكة وتحمي الصوت ---------- */
  const LV = [{ br: 850e3, sc: 1 }, { br: 400e3, sc: 1.6 }, { br: 170e3, sc: 2.6 }];
  function applyQ() {
    const s = S.senders.video; if (!s || !s.track) return;
    try { const p = s.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; p.encodings[0].maxBitrate = LV[S.q].br; p.encodings[0].scaleResolutionDownBy = LV[S.q].sc; p.degradationPreference = "maintain-framerate"; s.setParameters(p).catch(() => {}); } catch (_) {}
  }
  function tune() {
    const a = S.senders.audio; if (a) try { const p = a.getParameters(); if (!p.encodings || !p.encodings.length) p.encodings = [{}]; p.encodings[0].maxBitrate = 64000; p.encodings[0].priority = "high"; a.setParameters(p).catch(() => {}); } catch (_) {}
    applyQ();
  }
  async function stats() {
    if (!S || !S.pc || S.pc.connectionState !== "connected") return;
    let fl = 0, rtt = null;
    try { (await S.pc.getStats()).forEach(r => { if (r.type === "remote-inbound-rtp") { fl = Math.max(fl, r.fractionLost || 0); if (r.roundTripTime != null) rtt = rtt == null ? r.roundTripTime : Math.min(rtt, r.roundTripTime); } }); } catch (_) { return; }
    const bad = fl > 0.08 || (rtt != null && rtt > 0.7), good = fl < 0.02 && (rtt == null || rtt < 0.35);
    if (bad) { S.bad++; S.good = 0; setChip("bad", "الشبكة ضعيفة"); }
    else if (good) { S.good++; S.bad = 0; setChip("good", "اتصال ممتاز"); }
    else { S.bad = 0; S.good = 0; setChip("mid", "اتصال جيد"); }
    if (S.bad >= 2 && S.q < 2) { S.q++; S.bad = 0; applyQ(); }
    else if (S.good >= 5 && S.q > 0) { S.q--; S.good = 0; applyQ(); }
    if (bad && S.q === 2 && S.cam && !S.share && Date.now() - S.hintAt > 60000 && S.bad >= 1) { S.hintAt = Date.now(); S.els.hint.textContent = "📶 الشبكة ضعيفة — اضغط لإيقاف الكاميرا والحفاظ على وضوح الصوت"; S.els.hint.hidden = false; setTimeout(() => S && (S.els.hint.hidden = true), 9000); }
  }

  /* ---------- حالة الطرف الآخر والدردشة ---------- */
  function onState(p) {
    if (!S || !p || p.role === S.role) return;
    S.peerSt = { mic: p.mic !== false, cam: p.cam !== false, share: !!p.share };
    S.els.pm.hidden = S.peerSt.mic; S.els.rav.hidden = S.peerSt.cam; S.els.rv.classList.toggle("contain", S.peerSt.share);
    S.mushaf && S.mushaf.peerState();
  }
  function onHand(p) { if (!S || !p || p.role === S.role) return; S.els.hand.hidden = !p.on; if (p.on) { try { navigator.vibrate && navigator.vibrate(120); } catch (_) {} } }
  function onEnd(p) { if (!S || !p || p.role === S.role) return; peerGone("أنهى " + S.peer + " الحصة. جزاكم الله خيرًا 🌿"); setTimeout(() => S && close(), 3500); }
  const hhmm = d => { const x = new Date(d); return ar(p2(x.getHours() % 12 || 12) + ":" + p2(x.getMinutes())) + (x.getHours() < 12 ? " ص" : " م"); };
  function addMsg(m) {
    S.msgs.push(m); const box = S.els.msgs; if (S.msgs.length === 1) box.innerHTML = "";
    const d = document.createElement("div"); d.className = "tc-m" + (m.me ? " me" : ""); d.innerHTML = `<p>${esc(m.text)}</p><small>${m.me ? "أنت" : esc(m.name || S.peer)} • ${hhmm(m.ts)}</small>`;
    box.appendChild(d); box.scrollTop = box.scrollHeight;
  }
  function onChat(p) {
    if (!S || !p || p.role === S.role) return;
    addMsg({ me: false, name: p.name, text: String(p.text || "").slice(0, 400), ts: p.ts || Date.now() });
    if (!S.chatOpen) { S.unread++; S.els.unread.textContent = ar(S.unread); S.els.unread.hidden = false; toast("💬 " + (p.name || S.peer), String(p.text || "").slice(0, 60)); }
  }
  function chatSend(t) {
    t = String(t || "").trim(); if (!t) return; if (!S.live) return;
    send("chat", { text: t, name: S.o.myName || "", ts: Date.now() }); addMsg({ me: true, text: t, ts: Date.now() }); S.els.ci.value = "";
  }
  function chatToggle() {
    S.chatOpen = !S.chatOpen; S.els.chat.hidden = !S.chatOpen; S.root.classList.toggle("chat-open", S.chatOpen);
    if (S.chatOpen) { S.unread = 0; S.els.unread.hidden = true; S.els.msgs.scrollTop = S.els.msgs.scrollHeight; setTimeout(() => S && S.els.ci.focus(), 250); }
  }

  /* ---------- المؤقّت ---------- */
  function tick() {
    if (!S) return;
    if (S.sync && S.sync.tick()) return;
    const rem = S.end - Date.now(), a = Math.abs(rem), m = Math.floor(a / 6e4), s = Math.floor(a / 1e3) % 60;
    S.els.time.className = "tc-time" + (rem <= 0 ? " over" : rem < 3e5 ? " soon" : "");
    S.els.time.textContent = rem > 0 ? "⏱ متبقٍ " + ar(p2(m) + ":" + p2(s)) : "⏱ تجاوزت الوقت " + ar(p2(m) + ":" + p2(s));
  }

  /* ---------- المغادرة والإغلاق ---------- */
  function leaveAsk() {
    const sh = S.els.sheet, t = S.role === "teacher";
    sh.innerHTML = `<div class="tc-box"><b>مغادرة الفصل؟</b><p>${t ? "يمكنك المغادرة مؤقتًا والعودة، أو إنهاء الحصة للجميع." : "يمكنك العودة للفصل ما دام وقت الحصة قائمًا."}</p>${t ? '<button type="button" class="tc-b red" data-e="end">إنهاء الحصة للجميع</button>' : ""}<button type="button" class="tc-b" data-e="leave">${t ? "مغادرة فقط" : "نعم، غادر"}</button><button type="button" class="tc-b ghost" data-e="stay">البقاء في الفصل</button></div>`;
    sh.hidden = false;
    sh.onclick = e => { const b = e.target.closest("[data-e]"); if (!b && e.target !== sh) return; const k = b ? b.dataset.e : "stay"; sh.hidden = true; if (k === "end") { const sy = S.sync; (sy ? sy.end() : Promise.resolve()).then(() => { send("end", {}); close(); }); } else if (k === "leave") close(); };
  }
  function push() { try { history.pushState({ tc: 1 }, ""); } catch (_) {} S.pop = () => { if (!S || S.closing) return; try { history.pushState({ tc: 1 }, ""); } catch (_) {} if (S.live) leaveAsk(); else close(); }; window.addEventListener("popstate", S.pop); S.hide = () => { if (S && S.live && document.visibilityState === "visible" && !S.wl && navigator.wakeLock) navigator.wakeLock.request("screen").then(w => S && (S.wl = w)).catch(() => {}); }; document.addEventListener("visibilitychange", S.hide); }
  function close() {
    if (!S || S.closing) return; const s = S; s.closing = true;
    try { if (s.live) send("sig", { t: "bye" }); } catch (_) {}
    s.timers.forEach(clearInterval); closePC(); try { s.sync && s.sync.stop(); } catch (_) {}
    s.local.getTracks().forEach(t => t.stop()); s.raw.forEach(t => t.stop()); s.actx && s.actx.close().catch(() => {}); s.shareStream && s.shareStream.getTracks().forEach(t => t.stop());
    try { s.wl && s.wl.release(); } catch (_) {}
    try { s.ch && s.o.sb.removeChannel(s.ch); } catch (_) {}
    window.removeEventListener("popstate", s.pop); document.removeEventListener("visibilitychange", s.hide);
    s.root.remove(); document.body.classList.remove("tc-lock");
    if (history.state && history.state.tc) { try { history.back(); } catch (_) {} }
    S = null; if (s.o.onClose) s.o.onClose();
  }
  window.addEventListener("pagehide", () => { if (S) close(); });

  window.TilawaClass = { open, joinBtn, wire, windowState, supported };
})();
