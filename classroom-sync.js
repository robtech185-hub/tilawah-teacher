/* مزامنة الحصة المباشرة — عدّاد مركزي من الخادم + الاستراحات + تنبيه أخطاء التلاوة + الأذان
   يُستخدم في تطبيقي المعلم والطالب. لا يكتب في قاعدة البيانات مباشرة؛ كل شيء عبر دوال tl_class_* (sql/03_classroom.sql).
   الجهاز يعرض فقط: الباقي = مدة الحصة − (الوقت المتراكم من الخادم + الوقت المنقضي منذ آخر مزامنة بساعة monotonic). */
(function () {
  const CFG = window.TILAWA_CONFIG || {};
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ar = s => String(s).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
  const p2 = n => String(n).padStart(2, "0");
  const mmss = ms => { const t = Math.max(0, Math.floor(ms / 1000)); return ar(p2(Math.floor(t / 60)) + ":" + p2(t % 60)); };
  const KINDS = { prayer: "الصلاة", water: "شرب الماء", bathroom: "دخول الحمام", tech: "مشكلة تقنية", other: "استراحة أخرى", correction: "تصحيح التلاوة" };
  const ERR = { NOT_RUNNING: "لم تبدأ الحصة بعد، تبدأ عند حضور المعلم والطالب معًا", BREAK_ALREADY_OPEN: "هناك طلب أو استراحة قائمة بالفعل", NOT_ALLOWED: "غير مسموح لك بهذا الإجراء", TEACHER_ONLY: "هذا الإجراء للمعلم فقط", STUDENT_ONLY: "هذا الإجراء للطالب فقط", REASON_REQUIRED: "اكتب سبب الاستراحة", NO_PENDING_REQUEST: "الطلب لم يعد قائمًا", NOT_PARTICIPANT: "لست من أطراف هذه الحصة" };
  const errTxt = e => { const m = String(e && e.message || e || ""); const k = Object.keys(ERR).find(x => m.includes(x)); return k ? ERR[k] : "تعذّر تنفيذ الطلب، تحقق من الاتصال وأعد المحاولة"; };
  const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICON = {
    tools: svg('<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>'),
    prayer: svg('<path d="M12 3l2.5 4.5L20 9l-4 3.8 1 5.7-5-2.8-5 2.8 1-5.7L4 9l5.5-1.5z"/>'),
    water: svg('<path d="M12 2.7s6 6.1 6 10.3a6 6 0 0 1-12 0c0-4.2 6-10.3 6-10.3z"/>'),
    bathroom: svg('<circle cx="12" cy="5" r="2.2"/><path d="M8 22v-7H6l2-7h8l2 7h-2v7"/>'),
    tech: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
    other: svg('<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
    correction: svg('<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>')
  };

  /* ---------- الأذان: ملف قابل للاستبدال ----------
     الأولوية: إعداد الإدارة (tl_class_settings.adhan_url) ← CONFIG.ADHAN_URL ← assets/adhan.mp3 */
  const Adhan = {
    el: null, unlocked: false, url: "", enabledGlobal: true,
    resolveUrl(settings) { this.enabledGlobal = settings.adhan_enabled !== "false"; this.url = settings.adhan_url || CFG.ADHAN_URL || "assets/adhan.mp3"; },
    userOn() { try { return localStorage.getItem("tc_adhan_off") !== "1"; } catch (_) { return true; } },
    setUser(on) { try { localStorage.setItem("tc_adhan_off", on ? "0" : "1"); } catch (_) {} },
    /* يُستدعى داخل ضغطة المستخدم (زر «ادخل الفصل») لفتح قيد التشغيل التلقائي في الهاتف وAndroid WebView */
    unlock() {
      try {
        if (!this.el) { this.el = new Audio(); this.el.preload = "auto"; }
        if (this.unlocked) return;
        this.el.src = this.url || "assets/adhan.mp3"; this.el.muted = true;
        const p = this.el.play();
        if (p && p.then) p.then(() => { this.el.pause(); this.el.currentTime = 0; this.el.muted = false; this.unlocked = true; }).catch(() => { this.el.muted = false; });
      } catch (_) {}
    },
    /* يعيد وعدًا: true فقط إذا بدأ التشغيل فعلًا */
    async play() {
      try {
        if (!this.el) this.el = new Audio();
        if (!this.el.src || !this.el.src.endsWith(this.url.replace(/^\.?\//, ""))) this.el.src = this.url;
        this.el.muted = false; this.el.currentTime = 0; this.el.loop = false;
        await this.el.play(); return true;
      } catch (_) { return false; }
    },
    stop() { try { if (this.el) { this.el.pause(); this.el.currentTime = 0; } } catch (_) {} },
    get playing() { return !!(this.el && !this.el.paused && !this.el.ended); }
  };

  function create(S, api) {
    const sb = S.o.sb, lesson = String(S.o.lesson.id), role = S.role, isT = role === "teacher";
    const C = { st: null, recv: 0, hb: null, poll: null, busy: false, adhanFor: 0, reqSeen: 0, adhanBlocked: false, alertEl: null, reqEl: null };

    /* ----- حالة الوقت (بساعة monotonic، لا تتأثر بتغيير ساعة الهاتف) ----- */
    const now = () => (window.performance && performance.now ? performance.now() : Date.now());
    const runningMs = () => !C.st ? 0 : C.st.elapsed_ms + (C.st.status === "running" ? now() - C.recv : 0);
    const remainingMs = () => C.st ? C.st.duration_ms - runningMs() : null;
    const breakNow = () => C.st && C.st.break || null;
    const activeBreak = () => { const b = breakNow(); return b && b.status === "active" ? b : null; };
    const pendingReq = () => { const b = breakNow(); return b && b.status === "requested" ? b : null; };

    async function rpc(name, args) {
      const r = await sb.rpc(name, args); if (r.error) throw r.error; return r.data;
    }
    function apply(st) {
      if (!st || typeof st !== "object") return;
      if (C.st && st.version < C.st.version) return; // تجاهل حالة أقدم وصلت متأخرة
      C.st = st; C.recv = now(); render();
    }
    async function refresh() { try { apply(await rpc("tl_class_state", { p_lesson: lesson })); api.online(true); } catch (_) { api.online(false); } }
    async function call(name, args, okMsg) {
      if (C.busy) return; C.busy = true;
      try { apply(await rpc(name, { p_lesson: lesson, ...args })); api.send("sync", { v: C.st && C.st.version }); if (okMsg) api.toast(okMsg); return true; }
      catch (e) { api.toast("لم يتم الإجراء", errTxt(e)); refresh(); return false; }
      finally { C.busy = false; }
    }
    async function beat() { try { apply(await rpc("tl_class_heartbeat", { p_lesson: lesson })); api.online(true); } catch (_) { api.online(false); } }

    /* ----- إعدادات الأذان المركزية ----- */
    async function loadSettings() {
      const set = {};
      try { const r = await sb.from("tl_class_settings").select("key,value"); (r.data || []).forEach(x => set[x.key] = x.value); } catch (_) {}
      Adhan.resolveUrl(set);
    }

    /* ----- الرسم ----- */
    function ensureDom() {
      if (C.dom) return C.dom;
      const call = S.root.querySelector("[data-call]");
      const d = document.createElement("div"); d.className = "tc-brk-wrap"; d.innerHTML = '<div class="tc-brk" data-brk hidden></div>';
      call.appendChild(d);
      const tools = document.createElement("div"); tools.className = "tc-sheet tc-tools"; tools.hidden = true; tools.setAttribute("data-tools", ""); S.root.appendChild(tools);
      tools.addEventListener("click", e => { if (e.target === tools) tools.hidden = true; });
      C.dom = { brk: d.querySelector("[data-brk]"), tools };
      return C.dom;
    }
    function render() {
      if (!S || S.closing) return;
      const dom = ensureDom(), b = breakNow(), act = activeBreak(), req = pendingReq(), st = C.st;
      /* لافتة حالة الحصة / الاستراحة */
      let h = "";
      if (act && act.kind === "correction") {
        h = isT ? `<div class="tc-brk-in alert"><b>${ICON.correction} تنبيه التلاوة مفعّل</b><small>الطالب أُوقف عن القراءة حتى تنهي التصحيح</small><button type="button" class="tc-b" data-k="resume">انتهى التصحيح — السماح بالاستئناف</button></div>` : "";
      } else if (act) {
        const mins = mmss(act.running_ms + (now() - C.recv));
        h = `<div class="tc-brk-in ${act.kind}"><b>${ICON[act.kind] || ""} ${esc(act.kind === "other" && act.reason ? act.reason : "استراحة: " + KINDS[act.kind])}</b><small>الحصة متوقفة مؤقتًا • مدة الاستراحة <em data-bt>${mins}</em></small>`
          + (isT ? `${act.student_ready ? '<small class="rdy">✓ الطالب جاهز للعودة</small>' : ""}<button type="button" class="tc-b" data-k="end">إنهاء الاستراحة واستئناف الحصة</button>`
                 : `<button type="button" class="tc-b ghost" data-k="ready"${act.student_ready ? " disabled" : ""}>${act.student_ready ? "تم إبلاغ المعلم" : "أنا جاهز للعودة"}</button>`)
          + (act.kind === "prayer" && Adhan.playing ? '<button type="button" class="tc-b ghost" data-k="adhanstop">إيقاف الأذان</button>' : "")
          + (act.kind === "prayer" && C.adhanBlocked ? '<button type="button" class="tc-b" data-k="adhanplay">اضغط لتشغيل صوت الأذان</button>' : "") + "</div>";
      } else if (req && !isT) {
        h = `<div class="tc-brk-in wait"><b>${ICON[req.kind]} طلبك قيد انتظار موافقة المعلم</b><small>${esc(KINDS[req.kind])} — العدّاد يستمر حتى يوافق</small><button type="button" class="tc-b ghost" data-k="cancel">إلغاء الطلب</button></div>`;
      } else if (st && st.status === "waiting") {
        h = '<div class="tc-brk-in wait"><b>بانتظار حضور الطرفين</b><small>يبدأ عدّاد الحصة تلقائيًا عندما يدخل المعلم والطالب معًا</small></div>';
      } else if (st && st.status === "ended") {
        h = '<div class="tc-brk-in"><b>انتهت الحصة</b></div>';
      }
      const sig = h.replace(/<em data-bt>[^<]*<\/em>/, ""); if (sig !== C.sig) { C.sig = sig; dom.brk.innerHTML = h; dom.brk.hidden = !h; }
      /* إشعار المعلم الفوري بطلب الاستراحة */
      if (isT) renderReq(req);
      /* التنبيه الأحمر للطالب */
      if (!isT) renderAlert(act && act.kind === "correction" ? act : null);
      /* الأذان */
      if (act && act.kind === "prayer" && act.id !== C.adhanFor) { C.adhanFor = act.id; startAdhan(); }
      if (!act || act.kind !== "prayer") { if (Adhan.playing) Adhan.stop(); C.adhanBlocked = false; }
      tick();
    }
    function renderReq(req) {
      if (!req) { if (C.reqEl) { C.reqEl.remove(); C.reqEl = null; } return; }
      if (C.reqEl && C.reqEl.dataset.id === String(req.id)) return;
      if (C.reqEl) C.reqEl.remove();
      const el = document.createElement("div"); el.className = "tc-req"; el.dataset.id = req.id; el.setAttribute("role", "alertdialog");
      el.innerHTML = `<div class="tc-req-box"><i>${ICON[req.kind] || ICON.other}</i><b>طلب استراحة من ${esc(S.peer)}</b><p class="k">${esc(KINDS[req.kind])}</p>${req.reason ? `<p>${esc(req.reason)}</p>` : ""}<small>العدّاد يعمل حتى توافق</small><div class="row"><button type="button" class="tc-b" data-k="ok">موافقة وإيقاف العدّاد</button><button type="button" class="tc-b ghost" data-k="no">رفض</button></div></div>`;
      el.onclick = e => { const k = e.target.closest("[data-k]"); if (!k) return; call("tl_class_break_decide", { p_break: req.id, p_approve: k.dataset.k === "ok" }, k.dataset.k === "ok" ? "تمت الموافقة وتوقف العدّاد" : "تم رفض الطلب"); };
      S.root.appendChild(el); C.reqEl = el;
      if (C.reqSeen !== req.id) { C.reqSeen = req.id; beep(); try { navigator.vibrate && navigator.vibrate([180, 90, 180]); } catch (_) {} }
    }
    function renderAlert(act) {
      if (!act) { if (C.alertEl) { C.alertEl.remove(); C.alertEl = null; } return; }
      if (C.alertEl && S.root.contains(C.alertEl)) return;
      const el = document.createElement("div"); el.className = "tc-alert"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-live", "assertive");
      el.innerHTML = `<div class="tc-alert-box"><i>${ICON.correction}</i><b>توقف عن القراءة</b><p>توجد ملاحظة في التلاوة</p><small>انتظر شرح المعلم، ولا تكمل حتى يسمح لك</small></div>`;
      S.root.appendChild(el); C.alertEl = el; try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch (_) {}
      /* لا يستطيع الطالب إخفاءه: إن حُذف من الصفحة يُعاد رسمه فورًا ما دامت الحالة قائمة */
      if (C.mo) C.mo.disconnect();
      C.mo = new MutationObserver(() => { if (activeBreak() && activeBreak().kind === "correction" && !S.root.contains(C.alertEl)) { C.alertEl = null; renderAlert(activeBreak()); } });
      C.mo.observe(S.root, { childList: true });
    }
    function beep() { try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = C.ac || (C.ac = new A()), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = .08; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + .25); } catch (_) {} }
    async function startAdhan() {
      if (!Adhan.enabledGlobal || !Adhan.userOn()) return;
      const ok = await Adhan.play();
      /* لا نقول «تم التشغيل» إلا إذا بدأ الصوت فعلًا */
      if (ok) { C.adhanBlocked = false; api.toast("يُشغَّل الأذان الآن"); } else { C.adhanBlocked = true; api.toast("لم يُشغَّل الأذان تلقائيًا", "اضغط زر تشغيل الأذان في أعلى الشاشة"); }
      render();
    }
    function tick() {
      if (!S || !C.st) return false;
      const st = C.st, rem = remainingMs(), el = S.els.time, b = activeBreak();
      el.className = "tc-time" + (b ? " paused" : rem <= 0 ? " over" : rem < 3e5 ? " soon" : "");
      if (st.status === "waiting") el.textContent = "⏱ " + mmss(st.duration_ms) + " • بانتظار الطرفين";
      else if (st.status === "ended") el.textContent = "انتهت الحصة • تدريس فعلي " + mmss(runningMs());
      else if (b) el.textContent = "⏸ متوقفة • متبقٍ " + mmss(rem);
      else el.textContent = rem > 0 ? "⏱ متبقٍ " + mmss(rem) : "⏱ تجاوزت الوقت " + mmss(-rem);
      const bt = C.dom && C.dom.brk.querySelector("[data-bt]"); if (bt && b) bt.textContent = mmss(b.running_ms + (now() - C.recv));
      return true;
    }

    /* ----- أدوات الحصة: نافذة الاستراحات ----- */
    function openTools() {
      const dom = ensureDom(), act = activeBreak(), req = pendingReq(), busy = !!(act || req) || !C.st || C.st.status !== "running";
      const kinds = isT ? ["prayer", "water", "bathroom", "tech", "other"] : ["prayer", "water", "bathroom", "tech"];
      const adhanLine = `<label class="tc-sw"><input type="checkbox" data-adhan ${Adhan.userOn() ? "checked" : ""}${Adhan.enabledGlobal ? "" : " disabled"}><span>تشغيل الأذان عند استراحة الصلاة${Adhan.enabledGlobal ? "" : " (معطّل من الإدارة)"}</span></label>`;
      dom.tools.innerHTML = `<div class="tc-box tc-tbox"><b>أدوات الحصة</b>
        <p>${isT ? "استراحات تبدأ فورًا ويتوقف معها العدّاد" : "تُرسَل للمعلم وتحتاج موافقته؛ العدّاد لا يتوقف قبل الموافقة"}</p>
        <div class="tc-kinds">${kinds.map(k => `<button type="button" class="tc-k" data-kind="${k}"${busy ? " disabled" : ""}>${ICON[k]}<span>${KINDS[k]}</span></button>`).join("")}</div>
        ${isT ? `<button type="button" class="tc-b red tc-corr" data-corr${!C.st || C.st.status === "waiting" || C.st.status === "ended" ? " disabled" : ""}>${ICON.correction} تنبيه خطأ في التلاوة</button>` : ""}
        ${C.st && C.st.status === "waiting" ? '<small class="tc-hintline">تتاح الأدوات بعد بدء العدّاد (حضور الطرفين)</small>' : busy && (act || req) ? '<small class="tc-hintline">هناك استراحة أو طلب قائم الآن</small>' : ""}
        ${adhanLine}
        <button type="button" class="tc-b ghost" data-close>إغلاق</button></div>`;
      dom.tools.hidden = false;
      dom.tools.onclick = async e => {
        if (e.target === dom.tools || e.target.closest("[data-close]")) { dom.tools.hidden = true; return; }
        const a = e.target.closest("[data-adhan]"); if (a) { Adhan.setUser(a.checked); return; }
        const k = e.target.closest("[data-kind]"), c = e.target.closest("[data-corr]");
        if (c && !c.disabled) { dom.tools.hidden = true; await call("tl_class_correction_start", {}, "فُعّل تنبيه التلاوة لدى الطالب"); return; }
        if (!k || k.disabled) return;
        const kind = k.dataset.kind; let reason = null;
        if (kind === "other") { reason = await askReason(); if (!reason) return; }
        dom.tools.hidden = true;
        await call("tl_class_break_request", { p_kind: kind, p_reason: reason }, isT ? "بدأت الاستراحة وتوقف العدّاد" : "أُرسل طلبك للمعلم، بانتظار موافقته");
      };
    }
    function askReason() {
      return new Promise(res => {
        const dom = ensureDom(); dom.tools.innerHTML = `<div class="tc-box"><b>سبب الاستراحة</b><input class="tc-reason" maxlength="120" placeholder="اكتب سببًا مختصرًا" autocomplete="off"><button type="button" class="tc-b" data-go>بدء الاستراحة</button><button type="button" class="tc-b ghost" data-no>رجوع</button></div>`;
        const inp = dom.tools.querySelector("input"); setTimeout(() => inp.focus(), 100);
        dom.tools.onclick = e => { if (e.target.closest("[data-go]")) { const v = inp.value.trim(); if (v.length < 2) { inp.classList.add("bad"); return; } dom.tools.onclick = null; res(v); } else if (e.target.closest("[data-no]") || e.target === dom.tools) { dom.tools.onclick = null; dom.tools.hidden = true; res(null); } };
      });
    }

    /* ----- أزرار اللافتة ----- */
    document.addEventListener("click", function h(e) {
      if (!S || S.closing || !S.root.isConnected) return document.removeEventListener("click", h);
      const k = e.target.closest && e.target.closest("[data-brk] [data-k]"); if (!k || !S.root.contains(k)) return;
      const a = k.dataset.k;
      if (a === "end" || a === "resume") call("tl_class_break_end", {}, "استؤنفت الحصة");
      else if (a === "ready") call("tl_class_break_ready", {}, "تم إبلاغ المعلم");
      else if (a === "cancel") call("tl_class_break_cancel", {}, "أُلغي الطلب");
      else if (a === "adhanstop") { Adhan.stop(); render(); }
      else if (a === "adhanplay") startAdhan();
    });

    /* ----- التشغيل والإيقاف ----- */
    function startBeats() {
      if (C.hb) return; Adhan.unlock(); beat();
      C.hb = setInterval(beat, 5000);
    }
    const vis = () => { if (document.visibilityState === "visible") { if (C.hb) beat(); else refresh(); } };
    document.addEventListener("visibilitychange", vis); window.addEventListener("online", vis);
    C.poll = setInterval(refresh, 4000);
    loadSettings().then(() => refresh());

    return {
      refresh, tick, openTools, startBeats, remainingMs, state: () => C.st,
      end: async () => { try { apply(await rpc("tl_class_end", { p_lesson: lesson })); } catch (_) {} },
      stop() { clearInterval(C.hb); clearInterval(C.poll); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", vis); if (C.mo) C.mo.disconnect(); Adhan.stop(); if (C.reqEl) C.reqEl.remove(); if (C.alertEl) C.alertEl.remove(); }
    };
  }

  window.TilawaClassSync = { create, ICON, Adhan, mmss };
})();
