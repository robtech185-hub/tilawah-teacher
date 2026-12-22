/* ملف الطالب (للمعلم): بيانات الطالب + إحصائيات + تسميعات + ألعاب + اختبارات + حصص + شهادات
   يعمل فوق جداول Supabase الموجودة، وأي جدول/عمود غير موجود يُتخطّى بهدوء بدل أن يتعطل التطبيق. */
(function () {
  const T = window.TLA, esc = T.esc;
  const LEVELS = ["مبتدئ", "متوسط", "متقدم", "ممتاز"];
  const LV_P = { "مبتدئ": 25, "متوسط": 50, "متقدم": 75, "ممتاز": 100 };
  const LV_C = { "مبتدئ": "#ef4444", "متوسط": "#f59e0b", "متقدم": "#2563eb", "ممتاز": "#16a34a" };
  const NX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const soft = async p => { try { const r = await p; return r.error ? [] : (r.data || []); } catch (_) { return []; } };
  const one = async p => { try { const r = await p; return r.error ? null : r.data; } catch (_) { return null; } };
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const fmt = n => Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });
  const dShort = d => { if (!d) return "—"; const x = /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? new Date(d + "T00:00:00") : new Date(d); return isNaN(x) ? "—" : x.toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" }); };
  const dTime = d => new Date(d).toLocaleString("ar-EG", { timeZone: window.__MTZ || undefined, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const ago = d => { if (!d) return "—"; const x = /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? new Date(d + "T00:00:00") : new Date(d); const k = Math.floor((Date.now() - x.getTime()) / 864e5); return k <= 0 ? "اليوم" : k === 1 ? "أمس" : k < 30 ? `قبل ${k} يوم` : dShort(d); };
  const cfg = () => (window.TILAWA_CONFIG || {});

  /* ---------- أسماء حقول بيانات الطالب ---------- */
  const PROFILE = [
    ["email", "البريد الإلكتروني"], ["whatsapp", "واتساب"], ["phone", "الهاتف"], ["country", "الدولة"], ["city", "المدينة"],
    ["age", "العمر"], ["birth_date", "تاريخ الميلاد"], ["gender", "النوع"], ["level", "المستوى"], ["goal", "الهدف"],
    ["parent_name", "ولي الأمر"], ["parent_phone", "هاتف ولي الأمر"], ["notes", "ملاحظات"], ["created_at", "تاريخ الانضمام"]
  ];
  const GAME_STATS = [
    ["xp", "⚡", "نقاط الخبرة"], ["coins", "🪙", "العملات الذهبية"], ["gold_coins", "🪙", "العملات الذهبية"], ["stars", "⭐", "النجوم"],
    ["points", "🎯", "النقاط"], ["streak", "🔥", "أيام متتالية"], ["best_streak", "🏅", "أفضل تتابع"], ["games_played", "🎮", "ألعاب لُعبت"],
    ["wins", "🏆", "انتصارات"], ["rank", "🥇", "الترتيب"]
  ];
  const HIDE = /(token|pass|secret|key|uid|_id$|^id$|photo|avatar|fcm|push|^user_id$)/i;
  const SHOWN = new Set(["full_name", "user_id", "id", "photo", ...PROFILE.map(x => x[0]), ...GAME_STATS.map(x => x[0])]);

  async function load(c, sid) {
    const gameTables = Array.isArray(cfg().GAME_TABLES) && cfg().GAME_TABLES.length ? cfg().GAME_TABLES : ["tl_game_results"];
    const [student, reports, results, lessons, certs, ...games] = await Promise.all([
      one(c.sb.from("tl_students").select("*").eq("user_id", sid).maybeSingle()),
      soft(c.sb.from("tl_reports").select("*").eq("student_id", sid).eq("teacher_id", c.uid).order("report_date", { ascending: false }).limit(300)),
      soft(c.sb.from("tl_exam_results").select("*").eq("student_id", sid).limit(200)),
      soft(c.sb.from("tl_lessons").select("*").eq("student_id", sid).eq("teacher_id", c.uid).order("starts_at", { ascending: false }).limit(120)),
      soft(c.sb.from("tl_certificates").select("*").eq("student_id", sid).eq("teacher_id", c.uid).order("created_at", { ascending: false }).limit(60)),
      ...gameTables.map(t => soft(c.sb.from(t).select("*").eq("student_id", sid).order("played_at", { ascending: false }).limit(400)))
    ]);
    const ids = [...new Set(results.map(r => r.exam_id).filter(Boolean))];
    const exams = ids.length ? await soft(c.sb.from("tl_exams").select("id,title,questions,teacher_id").in("id", ids)) : [];
    const mine = Object.fromEntries(exams.filter(e => e.teacher_id === c.uid).map(e => [String(e.id), e]));
    const exRes = results.filter(r => mine[String(r.exam_id)]).map(r => ({ ...r, title: mine[String(r.exam_id)].title }));
    return { student: student || {}, reports, exRes, lessons, certs, games: games.flat() };
  }

  /* ---------- حسابات الإحصاء ---------- */
  function stats(d) {
    const rp = d.reports, lvAvg = rp.length ? rp.reduce((a, x) => a + (LV_P[x.level] || 0), 0) / rp.length : 0;
    const exPct = d.exRes.filter(x => num(x.total) > 0).map(x => num(x.score) / num(x.total) * 100);
    const exAvg = exPct.length ? exPct.reduce((a, b) => a + b, 0) / exPct.length : null;
    const now = Date.now(), done = d.lessons.filter(l => new Date(l.starts_at).getTime() + (l.duration_min || 30) * 6e4 < now);
    const up = d.lessons.filter(l => new Date(l.starts_at).getTime() + (l.duration_min || 30) * 6e4 >= now).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const weeks = Array.from({ length: 8 }, () => 0);
    rp.forEach(x => { const t = /^\d{4}-\d{2}-\d{2}$/.test(String(x.report_date)) ? new Date(x.report_date + "T00:00:00").getTime() : new Date(x.created_at || x.report_date).getTime(); const k = Math.floor((now - t) / (7 * 864e5)); if (k >= 0 && k < 8) weeks[7 - k]++; });
    const dist = LEVELS.map(l => rp.filter(x => x.level === l).length);
    return { lvAvg, exAvg, done, up, weeks, dist, total: rp.length, thisWeek: weeks[7] };
  }
  function gameGroups(d) {
    const name = r => r.game || r.game_name || r.game_title || r.title || r.kind || "لعبة";
    const sc = r => num(r.score ?? r.points ?? r.result), tot = r => num(r.total ?? r.max_score);
    const when = r => r.played_at || r.created_at || r.finished_at;
    const g = {};
    d.games.forEach(r => { (g[name(r)] = g[name(r)] || []).push(r); });
    return Object.entries(g).map(([n, a]) => {
      const pct = a.map(r => tot(r) > 0 ? sc(r) / tot(r) * 100 : null).filter(x => x !== null);
      return { name: n, plays: a.length, best: Math.max(...a.map(sc)), bestPct: pct.length ? Math.max(...pct) : null, avgPct: pct.length ? pct.reduce((x, y) => x + y, 0) / pct.length : null, xp: a.reduce((s, r) => s + num(r.xp), 0), last: when(a[0]), rows: a.map(r => ({ s: sc(r), t: tot(r), at: when(r), xp: num(r.xp) })) };
    }).sort((a, b) => b.plays - a.plays);
  }

  /* ---------- أجزاء العرض ---------- */
  const kpi = (ic, v, l, cls = "") => `<div class="sf-k ${cls}"><em>${ic}</em><b>${v}</b><small>${l}</small></div>`;
  const empty = (ic, t, s) => `<div class="hs-empty"><em>${ic}</em><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div>`;
  const bar = (p, c = "") => `<div class="sf-bar"><i style="width:${Math.max(0, Math.min(100, p))}%;${c ? `background:${c}` : ""}"></i></div>`;

  function overview(d, s) {
    const st = d.student, gs = GAME_STATS.filter(([k]) => st[k] !== undefined && st[k] !== null && st[k] !== "");
    const seen = new Set(), gstats = gs.filter(([, , l]) => !seen.has(l) && seen.add(l));
    const prof = PROFILE.filter(([k]) => st[k] !== undefined && st[k] !== null && String(st[k]).trim() !== "").map(([k, l]) => {
      const v = /_at$|date/.test(k) ? dShort(st[k]) : String(st[k]);
      return `<div><span>${l}</span><b${/email|phone|whatsapp/.test(k) ? ' dir="ltr"' : ""}>${esc(v)}</b></div>`;
    });
    const extra = Object.keys(st).filter(k => !SHOWN.has(k) && !HIDE.test(k) && st[k] !== null && st[k] !== "" && typeof st[k] !== "object" && typeof st[k] !== "boolean" && String(st[k]).length < 80)
      .map(k => `<div><span>${esc(k.replace(/_/g, " "))}</span><b>${esc(String(st[k]))}</b></div>`);
    const mx = Math.max(1, ...s.weeks), dmx = Math.max(1, ...s.dist);
    return `<div class="sf-kpis">
        ${kpi("📓", s.total, "تسميعة", "a")}${kpi("📈", s.total ? fmt(s.lvAvg) + "%" : "—", "متوسط المستوى", "b")}
        ${kpi("🧪", s.exAvg === null ? "—" : fmt(s.exAvg) + "%", "متوسط الاختبارات", "c")}${kpi("🎥", s.done.length, "حصص منتهية", "d")}
        ${kpi("🏅", d.certs.length, "شهادات", "e")}${kpi("🎮", d.games.length, "جولات ألعاب", "f")}
      </div>
      ${gstats.length ? `<h4 class="sf-h">🎮 إحصائيات الألعاب</h4><div class="sf-gs">${gstats.map(([k, ic, l]) => `<div><em>${ic}</em><b>${esc(fmt(num(st[k])))}</b><small>${l}</small></div>`).join("")}</div>` : ""}
      <h4 class="sf-h">📊 نشاط التسميع (آخر 8 أسابيع)</h4>
      <div class="sf-chart">${s.weeks.map((n, i) => `<div><i style="height:${n ? Math.max(10, n / mx * 100) : 4}%"></i><b>${n || ""}</b><small>${i === 7 ? "الحالي" : "-" + (7 - i)}</small></div>`).join("")}</div>
      <h4 class="sf-h">⭐ توزيع التقييمات</h4>
      <div class="sf-dist">${LEVELS.map((l, i) => `<div><span>${l}</span>${bar(s.dist[i] / dmx * 100, LV_C[l])}<b>${s.dist[i]}</b></div>`).join("")}</div>
      ${s.up.length ? `<h4 class="sf-h">${window.TilawaNext.ic.cal} الحصة القادمة</h4>${window.TilawaNext.card(s.up[0], { when: dTime(s.up[0].starts_at), join: false })}` : ""}
      <h4 class="sf-h">🧾 بيانات الطالب</h4>
      <div class="sf-info">${prof.concat(extra).join("") || '<small class="mut">لا توجد بيانات إضافية مسجلة.</small>'}</div>`;
  }

  function reportsTab(d, s, who) {
    if (!d.reports.length) return empty("📓", "لا تسميعات بعد", "اضغط «تسميعة جديدة» لتظهر هنا فور الحفظ");
    const sum = `<div class="sf-sum"><span>الإجمالي <b>${s.total}</b></span><span>هذا الأسبوع <b>${s.thisWeek}</b></span><span>آخر تسميعة <b>${ago(d.reports[0].report_date)}</b></span></div>`;
    return sum + d.reports.map(x => typeof window.TasmeeCard === "function" ? window.TasmeeCard(x, who) : `<div class="sf-row"><em>📓</em><div><b>${esc(x.task)}</b><small>${esc(x.level || "")} • ${dShort(x.report_date)}</small></div></div>`).join("");
  }

  function gamesTab(d) {
    const gg = gameGroups(d);
    if (!gg.length) return empty("🎮", "لا نتائج ألعاب بعد", "ستظهر هنا نتائج ألعاب الطالب عند تسجيلها في جدول نتائج الألعاب");
    const tp = gg.reduce((a, g) => a + g.plays, 0), txp = gg.reduce((a, g) => a + g.xp, 0);
    return `<div class="sf-sum"><span>جولات <b>${tp}</b></span><span>ألعاب مختلفة <b>${gg.length}</b></span>${txp ? `<span>XP <b>${fmt(txp)}</b></span>` : ""}</div>` +
      gg.map(g => `<article class="sf-game"><div class="sf-gh"><em>🎮</em><div><b>${esc(g.name)}</b><small>آخر لعب: ${ago(g.last)}</small></div><span>${g.plays} جولة</span></div>
        <div class="sf-gm"><div><small>أفضل نتيجة</small><b>${g.bestPct !== null ? fmt(g.bestPct) + "%" : fmt(g.best)}</b></div><div><small>المتوسط</small><b>${g.avgPct !== null ? fmt(g.avgPct) + "%" : "—"}</b></div>${g.xp ? `<div><small>XP</small><b>${fmt(g.xp)}</b></div>` : ""}</div>
        ${g.avgPct !== null ? bar(g.avgPct) : ""}
        <details><summary>آخر الجولات</summary>${g.rows.slice(0, 8).map(r => `<div class="sf-pl"><span>${dTime(r.at)}</span><b>${r.t > 0 ? `${fmt(r.s)}/${fmt(r.t)}` : fmt(r.s)}</b></div>`).join("")}</details></article>`).join("");
  }

  function examsTab(d) {
    if (!d.exRes.length) return empty("🧪", "لا نتائج اختبارات", "تظهر هنا نتائج اختباراتك التي أجابها الطالب");
    return d.exRes.map(x => { const p = num(x.total) > 0 ? num(x.score) / num(x.total) * 100 : 0; return `<div class="ex"><div class="ex-ic">🧪</div><div class="ex-b"><b>${esc(x.title || "اختبار")}</b>${bar(p, p >= 50 ? "" : "#ef4444")}<small>${dShort(x.created_at || x.submitted_at)}</small>${x.terminated ? '<small style="color:#b91c1c;display:block">🚫 أُغلق بعد 3 خروجات من التطبيق</small>' : x.violations ? `<small style="color:#b45309;display:block">⚠️ خرج من التطبيق ${num(x.violations)} مرة${x.auto_submitted ? " • سُلّم تلقائيًا" : ""}</small>` : x.auto_submitted ? '<small style="color:#b45309;display:block">⏱ سُلّم تلقائيًا بانتهاء الوقت</small>' : ""}</div><span class="ex-sc">${num(x.score)}<i>/${num(x.total)}</i></span></div>`; }).join("");
  }

  function lessonsTab(d, s) {
    const row = l => window.TilawaNext.card(l, { when: dTime(l.starts_at), join: false, cls: new Date(l.starts_at).getTime() + (l.duration_min || 30) * 6e4 < Date.now() ? "past" : "" });
    return (s.up.length ? `<h4 class="sf-h">القادمة</h4>${s.up.map(row).join("")}` : "") + (s.done.length ? `<h4 class="sf-h">المنتهية (${s.done.length})</h4>${s.done.slice(0, 20).map(row).join("")}` : "") || empty("📅", "لا حصص مع هذا الطالب");
  }

  function certsTab(d) {
    return d.certs.length ? d.certs.map(x => `<div class="ex"><div class="ex-ic">🏅</div><div class="ex-b"><b>${esc(x.title || "شهادة")}</b><small>${esc(x.reason || "")}</small><small>${dShort(x.created_at)}${x.cert_code ? " • " + esc(x.cert_code) : ""}</small></div></div>`).join("") : empty("🏅", "لا شهادات بعد", "أصدر شهادة تقدير من الزر بالأعلى");
  }

  /* ---------- فتح الملف ---------- */
  function open(o) {
    const { c, sid, name } = o; let tab = o.tab || "ov", data = null;
    const dlg = document.createElement("dialog"); dlg.className = "sfile";
    document.body.appendChild(dlg);
    const TABS = [["ov", "📊", "نظرة عامة"], ["rp", "📓", "التسميعات"], ["gm", "🎮", "الألعاب"], ["ex", "🧪", "الاختبارات"], ["ls", "📅", "الحصص"], ["ct", "🏅", "الشهادات"]];
    const close = () => { dlg.close(); };
    dlg.addEventListener("close", () => { dlg.remove(); if (o.onClose) o.onClose(); });
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    const draw = () => {
      const st = data ? data.student : {}, s = data ? stats(data) : null;
      const av = st.photo ? `<img src="${esc(st.photo)}" alt="">` : esc(T.initials(name));
      dlg.innerHTML = `<div class="sf-top"><div class="sf-hd"><div class="sf-av">${av}</div><div class="sf-nm"><b>${esc(name)}</b><small>${esc([st.country, st.level].filter(Boolean).join(" • ") || "طالب")}</small></div><button type="button" class="nx" data-x aria-label="إغلاق">${NX}</button></div>
        <div class="sf-acts"><button type="button" data-a="rp">📓 تسميعة جديدة</button><button type="button" data-a="ct">🏅 شهادة</button><button type="button" data-a="ch">💬 دردشة</button></div>
        <nav class="sf-tabs">${TABS.map(([k, ic, l]) => `<button type="button" data-t="${k}" class="${k === tab ? "on" : ""}"><i>${ic}</i>${l}${data && k === "rp" && s.total ? `<b>${s.total}</b>` : ""}</button>`).join("")}</nav></div>
        <div class="sf-body" id="sfBody">${!data ? '<div class="tl-splash" style="min-height:40vh"><div class="tl-halo"><img src="assets/logo.png" alt=""></div><small>جارٍ تحميل ملف الطالب…</small></div>'
          : tab === "ov" ? overview(data, s) : tab === "rp" ? reportsTab(data, s, name) : tab === "gm" ? gamesTab(data) : tab === "ex" ? examsTab(data) : tab === "ls" ? lessonsTab(data, s) : certsTab(data)}</div>`;
      dlg.querySelector("[data-x]").onclick = close;
      dlg.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); dlg.querySelector("#sfBody").scrollTop = 0; const on = dlg.querySelector(".sf-tabs .on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" }); });
      dlg.querySelector('[data-a="rp"]').onclick = () => o.onReport && o.onReport(async () => { tab = "rp"; await refresh(); });
      dlg.querySelector('[data-a="ct"]').onclick = () => o.onCert && o.onCert(refresh);
      dlg.querySelector('[data-a="ch"]').onclick = () => { close(); if (o.onChat) o.onChat(); };
    };
    const refresh = async () => { data = await load(c, sid); draw(); };
    draw(); dlg.showModal(); refresh();
    return dlg;
  }

  window.StudentFile = { open };
})();
