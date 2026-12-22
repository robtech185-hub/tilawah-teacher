/* إضافة لتطبيق الطالب (انسخها إلى مشروع الطالب وحمّلها بعد accounts.js)
   تُظهر أن المعلم "مشغول" إذا اختار الطالب موعدًا يتعارض مع حصة معلم آخر، وتُخفي بطاقته الطبيعية.
   تتطلب تشغيل supabase-teacher-v2.sql. */
(function () {
  const BUSY_CSS = ".tl-busy{position:relative;opacity:.62;filter:grayscale(.85);pointer-events:none}" +
    ".tl-busy-wrap{position:relative}.tl-busy-tag{position:absolute;inset-inline:12px;top:50%;transform:translateY(-50%);z-index:3;text-align:center;" +
    "padding:10px 14px;border-radius:16px;background:rgba(190,18,60,.94);color:#fff;font:800 .95rem Cairo,sans-serif;box-shadow:0 8px 20px rgba(0,0,0,.25)}" +
    ".tl-busy-tag small{display:block;font:700 .78rem Tajawal,sans-serif;opacity:.9}";
  const st = document.createElement("style"); st.textContent = BUSY_CSS; document.head.appendChild(st);

  /* يُرجع Set بمعرّفات المعلمين المشغولين في [start, start+minutes) */
  async function busyTeachers(sb, start, minutes = 30) {
    try {
      const iso = start instanceof Date ? start.toISOString() : new Date(start).toISOString();
      const r = await sb.rpc("tl_busy_teachers", { p_start: iso, p_minutes: minutes });
      return new Set(r.error ? [] : (r.data || []).map(x => (typeof x === "object" ? Object.values(x)[0] : x)));
    } catch (_) { return new Set(); }
  }
  /* يلفّ HTML بطاقة المعلم: إن كان مشغولًا تظهر باهتة مع شارة «المعلم مشغول في هذا الموعد» ولا يمكن الضغط عليها */
  function wrapCard(cardHtml, isBusy) {
    return isBusy ? `<div class="tl-busy-wrap"><div class="tl-busy" aria-disabled="true">${cardHtml}</div><div class="tl-busy-tag">⛔ المعلم مشغول في هذا الموعد<small>اختر وقتًا آخر أو معلمًا آخر</small></div></div>` : cardHtml;
  }
  /* تحقق نهائي قبل حجز حصة: false إن كان المعلم مشغولًا */
  async function canBook(sb, teacherId, start, minutes = 30) {
    try { const r = await sb.rpc("tl_teacher_busy", { p_teacher: teacherId, p_start: new Date(start).toISOString(), p_minutes: minutes }); return !(r.data === true); } catch (_) { return true; }
  }
  window.TilawaBusy = { busyTeachers, wrapCard, canBook };
})();
