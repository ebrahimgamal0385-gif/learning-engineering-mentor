/* ==========================================================================
   Phase 0.3.1 (Batch A) — Shared UI helpers & page chrome
   - Local-only, no external requests, works over file://
   - Topbar: three connected floating islands (brand / encyclopedia nav / project context)
   - Project context is preserved through the `project` query parameter
   ========================================================================== */
(function () {
  "use strict";

  var DATA = window.__LES_DATA__;
  var STRESS = false;

  /* ---------- strings & icons ---------- */
  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var ICONS = {
    menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
    close: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><line x1="16.2" y1="16.2" x2="20.5" y2="20.5"/>',
    chevronDown: '<polyline points="6 9 12 15 18 9"/>',
    check: '<polyline points="5 12.5 10 17.5 19 7.5"/>',
    arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="11 6 5 12 11 18"/>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/>',
    arrowUpLeft: '<line x1="17" y1="17" x2="7" y2="7"/><polyline points="7 14 7 7 14 7"/>',
    projects: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    library: '<path d="M5 5h4v14H5z"/><path d="M10 5h4v14h-4z"/><path d="M15.4 5.7l3.4 1-3 12.8-3.4-1z"/>',
    learning: '<path d="M4 6.5c2.5-1.2 5.2-1.2 8 .5v12c-2.8-1.7-5.5-1.7-8-.5z"/><path d="M20 6.5c-2.5-1.2-5.2-1.2-8 .5v12c2.8-1.7 5.5-1.7 8-.5z"/>',
    map: '<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="9" r="2.2"/><circle cx="11" cy="18" r="2.2"/><line x1="8" y1="7.6" x2="15.8" y2="8.6"/><line x1="16.4" y1="10.8" x2="12.4" y2="16"/><line x1="8.6" y1="9" x2="10.2" y2="15.9"/>',
    list: '<line x1="8" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r=".9" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r=".9" fill="currentColor" stroke="none"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><polyline points="12 7.5 12 12 15.5 14"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><line x1="4" y1="10" x2="20" y2="10"/><line x1="8" y1="3.5" x2="8" y2="7"/><line x1="16" y1="3.5" x2="16" y2="7"/>',
    folder: '<path d="M4 7a2 2 0 0 1 2-2h4l2 2.5h6a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
    pause: '<line x1="9" y1="6" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="18"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.5"/><polyline points="8 12.4 11 15.3 16.2 9.4"/>',
    circle: '<circle cx="12" cy="12" r="7.5"/>',
    circleDot: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
    eye: '<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.8"/>',
    shield: '<path d="M12 3.5l7 2.6v5.4c0 4.2-2.8 7.4-7 8.9-4.2-1.5-7-4.7-7-8.9V6.1z"/><polyline points="8.8 12.2 11.2 14.6 15.4 9.8"/>',
    alert: '<path d="M12 4.2l8.6 15H3.4z"/><line x1="12" y1="9.6" x2="12" y2="13.6"/><circle cx="12" cy="16.4" r=".9" fill="currentColor" stroke="none"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/>',
    sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
    plus: '<line x1="5" y1="12" x2="19" y2="12"/><line x1="12" y1="5" x2="12" y2="19"/>',
    fit: '<path d="M4 9V5h4"/><path d="M20 9V5h-4"/><path d="M4 15v4h4"/><path d="M20 15v4h-4"/><rect x="9" y="9" width="6" height="6" rx="1.2"/>',
    reset: '<path d="M5.5 9.5A7.5 7.5 0 1 1 5 14"/><polyline points="5.5 5 5.5 9.5 10 9.5"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1.1-1.3 2"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/>',
    layers: '<path d="M12 4l8 4.2-8 4.2-8-4.2z"/><path d="M4 12.3l8 4.2 8-4.2"/><path d="M4 16.2l8 4.2 8-4.2"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.8a2.3 2.3 0 0 0-2.3-2.3H6.8a2.3 2.3 0 0 0-2.3 2.3v6.4a2.3 2.3 0 0 0 2.3 2.3h1.7"/>',
    flag: '<line x1="6" y1="21" x2="6" y2="4"/><path d="M6 4.5h11l-2.5 4.2L17 13H6"/>',
    flask: '<path d="M9 4h6"/><path d="M10 4v5.2L5.2 17a2.4 2.4 0 0 0 2.1 3.5h9.4a2.4 2.4 0 0 0 2.1-3.5L14 9.2V4"/><line x1="7.6" y1="14.5" x2="16.4" y2="14.5"/>',
    branch: '<circle cx="6.5" cy="6" r="2.2"/><circle cx="6.5" cy="18" r="2.2"/><circle cx="17.5" cy="8" r="2.2"/><path d="M6.5 8.2v7.6"/><path d="M17.5 10.2c0 3-3.2 3.2-6 3.2s-5 .6-5 2.4"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.2-3.2 3.8-4.8 7-4.8s5.8 1.6 7 4.8"/>',
    bot: '<rect x="5" y="8" width="14" height="10" rx="3"/><line x1="12" y1="4.5" x2="12" y2="8"/><circle cx="12" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="9.5" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="13" r="1" fill="currentColor" stroke="none"/>',
    swap: '<path d="M5 8h13l-3.2-3.2"/><path d="M19 16H6l3.2 3.2"/>',
    pin: '<path d="M12 21s6-5.4 6-10.5a6 6 0 1 0-12 0C6 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><polygon points="15.2 8.8 13.4 13.4 8.8 15.2 10.6 10.6"/>',
    bookmark: '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1z"/>'
  };
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICONS[name] || "") + "</svg>";
  }

  /* ---------- params & hrefs ---------- */
  function param(n) { return new URLSearchParams(location.search).get(n); }
  function isStress() { return STRESS; }

  /** Build an internal href. `project` carries context (never added to index.html unless explicit). */
  function href(page, params) {
    params = params || {};
    var qs = new URLSearchParams();
    var hash = "";
    Object.keys(params).forEach(function (k) {
      var v = params[k];
      if (v == null || v === "" || v === false) return;
      if (k === "hash") { hash = String(v); return; }
      if (k === "stress") return;
      if (k === "project" && (page === "index.html" || !v)) return;
      qs.set(k, String(v));
    });
    if (page !== "index.html" && params.project) qs.set("project", String(params.project));
    if (STRESS) qs.set("stress", "20");
    var s = qs.toString();
    return page + (s ? "?" + s : "") + (hash ? "#" + hash : "");
  }

  /** Sanitize URLs against dangerous schemes (javascript:, data:, vbscript:). */
  function isSafeHref(url) {
    if (!url) return true;
    var s = String(url).trim();
    if (/^(javascript|data|vbscript):/i.test(s)) return false;
    return true;
  }

  /** Add project context (+ stress mode) to a pre-built local URL when missing. */
  function urlWithProject(url, slug) {
    if (!url || !isSafeHref(url)) return "#";
    var out = url;
    if (slug && !/[?&]project=/.test(out)) {
      out += (out.indexOf("?") === -1 ? "?" : "&") + "project=" + encodeURIComponent(slug);
    }
    if (STRESS && !/[?&]stress=20/.test(out)) {
      out += (out.indexOf("?") === -1 ? "?" : "&") + "stress=20";
    }
    return out;
  }

  /* ---------- projects & derived presentation ---------- */
  function findProject(slug) {
    if (!slug) return null;
    var list = (DATA && DATA.projects) || [];
    for (var i = 0; i < list.length; i++) if (list[i].slug === slug) return list[i];
    return null;
  }
  function currentProjectFromQuery() {
    var page = document.body ? document.body.getAttribute("data-page") : "";
    var slug = param("project") || param("projectSlug") || (page === "project" ? param("id") : "");
    return findProject(slug);
  }
  function projectUrl(slug, extra) {
    var o = { project: slug };
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    return href("project.html", o);
  }
  /** Ordered by joinedAt ascending (oldest first); missing dates go last; slug is the deterministic tiebreaker. */
  function orderedProjects() {
    return ((DATA && DATA.projects) || []).slice().sort(function (a, b) {
      var da = a.joinedAt || "9999-99-99", db = b.joinedAt || "9999-99-99";
      if (da !== db) return da < db ? -1 : 1;
      return String(a.slug).localeCompare(String(b.slug));
    });
  }
  function isValidColor(c) { return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c); }
  function hashString(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; } return Math.abs(h); }
  var FALLBACK_COLORS = ["#5c6b73", "#7a5c3e", "#3e6b5c", "#6b4e7a", "#44607a", "#6a6a3a"];
  function projectColor(p) {
    if (p && isValidColor(p.color)) return p.color;
    var key = (p && (p.slug || p.id || p.name)) || "project";
    return FALLBACK_COLORS[hashString(String(key)) % FALLBACK_COLORS.length];
  }
  function monogram(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "م";
    var out = parts.slice(0, 2).map(function (w) { return w.replace(/^["'(\[]+/, "").charAt(0); }).join("");
    return (out || "م").toUpperCase();
  }
  function projectStats(slug) {
    var lessons = 0, concepts = 0, decisions = 0, notes = 0, needsReview = 0, inProgress = 0, planned = 0;
    ((DATA && DATA.lessons) || []).forEach(function (l) { if (l.projectSlug === slug) lessons++; });
    ((DATA && DATA.concepts) || []).forEach(function (c) { if (c.projectSlug === slug) concepts++; });
    ((DATA && DATA.decisions) || []).forEach(function (d) { if (d.projectSlug === slug) decisions++; });
    ((DATA && DATA.projectNotes) || []).forEach(function (n) { if (n.projectSlug === slug) notes++; });
    ((DATA && DATA.learningProgress) || []).forEach(function (lp) {
      if (lp.projectSlug !== slug) return;
      if (lp.status === "needs-review") needsReview++;
      else if (lp.status === "introduced" || lp.status === "observed" || lp.status === "practiced") inProgress++;
      else if (lp.status === "not-started") planned++;
    });
    return { lessons: lessons, concepts: concepts, decisions: decisions, notes: notes, needsReview: needsReview, inProgress: inProgress, planned: planned, total: lessons + concepts + decisions + notes };
  }
  function domainLabel(id) {
    var d = (DATA.domains || []).find(function (x) { return x.id === id; });
    return d ? d.label : id;
  }
  function domainLabels(ids) { return (ids || []).map(domainLabel); }
  function domainTagsHtml(ids) {
    return (ids || []).map(function (id) { return '<span class="tag tag-domain">' + esc(domainLabel(id)) + "</span>"; }).join("");
  }
  function joinedLabel(p) {
    return p.joinedAt ? "انضم في " + esc(p.joinedAt) : "تاريخ الانضمام غير مسجل";
  }
  function formatDate(d) {
    if (!d) return "";
    return esc(d);
  }

  /* ---------- badges ---------- */
  function badgeHtml(tone, iconName, label, title) {
    return '<span class="badge badge-' + tone + '"' + (title ? ' title="' + esc(title) + '"' : "") + ">" +
      (iconName ? icon(iconName) : "") + "<span>" + esc(label) + "</span></span>";
  }
  var CONFIDENCE = {
    verified: ["verified", "shield", "موثق بأدلة", "verified — مدعوم بدليل مسجل"],
    observed: ["info", "eye", "مرصود", "observed — مرصود أثناء العمل ولم يُتحقق منه بالكامل"],
    inferred: ["neutral", "sparkle", "استنتاج", "inferred — استنتاج يحتاج تحققًا"],
    proposed: ["neutral", "circle", "مقترح", "proposed — مقترح لم يُعتمد"],
    "needs-review": ["warning", "alert", "يحتاج مراجعة", "needs-review — يحتاج مراجعة"],
    missing: ["warning", "help", "غير موثق بعد", "missing — لا توجد ثقة موثقة مسجلة لهذا السجل"]
  };
  function confidenceBadge(v) {
    var x = CONFIDENCE[v] || ["neutral", "help", v || "غير محدد", ""];
    return badgeHtml(x[0], x[1], x[2], x[3] || null);
  }
  function decisionConfidence(d) {
    return typeof window.__LES_DECISION_CONFIDENCE__ === "function" ? window.__LES_DECISION_CONFIDENCE__(d) : ((d && d.confidence) || "missing");
  }
  var DSTATE = {
    accepted: ["verified", "shield", "معتمد (Accepted)"],
    proposed: ["neutral", "circle", "مقترح (Proposed)"],
    deprecated: ["warning", "alert", "متقادم (Deprecated)"],
    superseded: ["info", "swap", "مُستبدل (Superseded)"]
  };
  function decisionStatusBadge(d) {
    var st = (d && d.status) || "proposed";
    var x = DSTATE[st] || ["neutral", "flag", (d && d.statusLabel) || st];
    return badgeHtml(x[0], x[1], (d && d.statusLabel) || x[2], "حالة القرار مستقلة عن ثقة الأدلة");
  }
  function learningResolution(entityId, projectSlug) {
    if (typeof window.__LES_RESOLVE_LEARNING__ === "function") return window.__LES_RESOLVE_LEARNING__(entityId, projectSlug);
    return { status: "na", record: null, multiProject: [] };
  }
  function learningStatusFor(entityId, projectSlug) {
    return learningResolution(entityId, projectSlug).status;
  }
  function learningRecordFor(entityId, projectSlug) {
    return learningResolution(entityId, projectSlug).record;
  }
  var LEARNING = {
    "not-started": ["neutral", "circle", "لم يبدأ", "not-started — لم يبدأ بعد"],
    introduced: ["info", "circleDot", "تم التقديم", "introduced — تم تقديم الفكرة فقط"],
    observed: ["warning", "eye", "تمت المشاهدة", "observed — شاهدت الشرح دون تطبيق موثق"],
    practiced: ["info", "target", "تم التطبيق", "practiced — تمت الممارسة دون إثبات فهم بعد"],
    demonstrated: ["verified", "checkCircle", "مُثبت الفهم", "demonstrated — بدليل مستقل من المستخدم"],
    "needs-review": ["danger", "alert", "يحتاج مراجعة", "needs-review — عاد للمراجعة بسبب قيد أو سؤال جديد؛ ليست نهاية خطية"],
    "na": ["na", "minus", "لا تنطبق", "حالة التعلم لا تنطبق على هذا النوع من المحتوى"]
  };
  function learningBadge(v) {
    var key = v || "na";
    var x = LEARNING[key] || LEARNING.na;
    return badgeHtml(x[0], x[1], x[2], x[3]);
  }
  var PSTATE = {
    active: ["verified", "circleDot", "نشط"],
    paused: ["warning", "pause", "متوقف مؤقتًا"],
    completed: ["info", "checkCircle", "مكتمل"]
  };
  function projectStatusBadge(v) {
    var x = PSTATE[v] || ["neutral", "circle", v || "غير محدد"];
    return badgeHtml(x[0], x[1], x[2]);
  }
  function learningLabel(v) { return (LEARNING[v || "na"] || LEARNING.na)[2]; }
  function confidenceLabel(v) { return (CONFIDENCE[v] || ["", "", v || "غير محدد"])[2]; }

  /* ---------- honest copy ---------- */
  function copyTextHonest(text, status, wrap) {
    if (!status) return;
    function done() { status.textContent = "تم النسخ إلى الحافظة."; }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(function () { manual(text, status, wrap); });
    } else {
      manual(text, status, wrap);
    }
  }
  function manual(text, status, wrap) {
    var host = wrap || status.parentElement;
    var t = host.querySelector(".manual-copy-box");
    if (!t) {
      t = document.createElement("textarea");
      t.className = "manual-copy-box input";
      t.readOnly = true;
      t.setAttribute("aria-label", "نص جاهز للنسخ اليدوي");
      t.style.minHeight = "76px";
      t.style.marginTop = "8px";
      host.appendChild(t);
    }
    t.value = text;
    t.focus();
    t.select();
    status.textContent = "تعذر النسخ التلقائي في وضع file:// — تم تحديد النص، اضغط Ctrl+C لنسخه يدويًا.";
  }

  /* ---------- breadcrumbs ---------- */
  function breadcrumbs(items) {
    return items.map(function (it, i) {
      var last = i === items.length - 1;
      var node = last || !it.href
        ? '<span aria-current="page">' + esc(it.label) + "</span>"
        : '<a href="' + esc(it.href) + '">' + esc(it.label) + "</a>";
      return (i ? '<span class="sep" aria-hidden="true">/</span>' : "") + node;
    }).join("");
  }
  function setBreadcrumbs(items) {
    var el = document.getElementById("breadcrumbs");
    if (el) el.innerHTML = breadcrumbs(items);
  }

  /* ---------- topbar & drawer ---------- */
  var NAV_ITEMS = [
    { id: "home", label: "المشاريع", icon: "projects", page: "index.html" },
    { id: "library", label: "المكتبة", icon: "library", page: "library.html" },
    { id: "learning", label: "تعلّمي", icon: "learning", page: "learning-log.html" },
    { id: "search", label: "البحث", icon: "search", page: "search.html" }
  ];
  var CONNECTOR_SVG = '<svg class="island-link" viewBox="0 0 28 24" aria-hidden="true" focusable="false"><path d="M1 12 C6 3, 10 3, 14 12 S22 21, 27 12"/></svg>';

  function navHref(item, ctxSlug) {
    if (item.page === "index.html") return href("index.html");
    return href(item.page, ctxSlug ? { project: ctxSlug } : {});
  }

  function renderChrome(active, contextProjectSlug) {
    var ctx = contextProjectSlug ? findProject(contextProjectSlug) : currentProjectFromQuery();
    var ctxSlug = ctx ? ctx.slug : null;
    window.__LES_CTX__ = ctxSlug;
    document.documentElement.setAttribute("data-project", ctxSlug || "");

    /* Banner: hidden in production unless syntheticNotice is explicitly provided */
    var banner = document.getElementById("synthetic-banner");
    if (banner) {
      var syn = DATA && DATA.meta && DATA.meta.syntheticNotice;
      if (!syn && !STRESS) {
        banner.hidden = true;
        banner.innerHTML = "";
      } else {
        banner.hidden = false;
        var stressHtml = STRESS ? '<span><strong>وضع اختبار التخطيط:</strong> 20 مشروعًا اصطناعيًا.</span>' : "";
        banner.classList.toggle("is-stress", STRESS);
        banner.innerHTML = '<div class="container">' +
          (syn ? '<span>' + esc(syn) + "</span>" : "") +
          stressHtml +
          '<span>يعمل محليًا عبر <bdi class="ltr-inline">file://</bdi> · لا يكتب إلى السجلات</span>' +
          "</div>";
      }
    }

    var header = document.getElementById("site-header");
    if (!header) return;
    var brandHref = href("index.html");
    var navHtml = NAV_ITEMS.map(function (item) {
      var isCurrent = item.id === active;
      return '<li><a href="' + esc(navHref(item, ctxSlug)) + '"' + (isCurrent ? ' aria-current="page"' : "") + ">" +
        icon(item.icon) + "<span>" + item.label + "</span></a></li>";
    }).join("");

    var projectIsland;
    if (ctx) {
      var color = projectColor(ctx);
      projectIsland =
        '<div class="island island-project' + (active === "project" ? " is-current" : "") + '" style="--project-color:' + esc(color) + '">' +
          '<span class="project-dot" style="--project-color:' + esc(color) + '" aria-hidden="true"></span>' +
          '<a class="project-chip" href="' + esc(projectUrl(ctx.slug)) + '" title="' + esc(ctx.name) + ' — فتح صفحة المشروع">' +
            '<span class="project-context"><strong>' + esc(ctx.name) + "</strong><small>سياق المشروع</small></span>" +
          "</a>" +
          '<a class="island-change" href="' + esc(href("index.html", { hash: "projects-heading" })) + '" aria-label="تغيير المشروع" title="تغيير المشروع">' +
            icon("swap") + '<span class="change-label">تغيير</span>' +
          "</a>" +
        "</div>";
    } else {
      projectIsland =
        '<div class="island island-project">' +
          '<span class="project-dot" style="--project-color: var(--accent-secondary)" aria-hidden="true"></span>' +
          '<a class="project-chip" href="' + esc(href("index.html", { hash: "projects-heading" })) + '">' +
            '<span class="project-context"><strong>كل المشاريع</strong><small>سياق الموسوعة</small></span>' +
          "</a>" +
        "</div>";
    }

    header.innerHTML =
      '<div class="container topbar-inner">' +
        '<a class="island island-brand" href="' + esc(brandHref) + '" aria-label="موسوعة المعرفة الهندسية — المشاريع">' +
          '<span class="brand-mark" aria-hidden="true">م</span>' +
          '<span class="brand-name-long">موسوعة المعرفة الهندسية</span>' +
          '<span class="brand-name-short">الموسوعة</span>' +
        "</a>" +
        CONNECTOR_SVG +
        '<nav class="island island-nav" aria-label="تنقل الموسوعة"><ul class="nav-links">' + navHtml + "</ul></nav>" +
        CONNECTOR_SVG +
        projectIsland +
        '<div class="topbar-actions">' +
          '<button type="button" class="menu-btn" id="open-drawer-btn" aria-expanded="false" aria-controls="mobile-drawer" aria-label="فتح قائمة التنقل">' +
            icon("menu") + '<span class="menu-label">القائمة</span>' +
          "</button>" +
        "</div>" +
      "</div>";

    /* Mobile drawer */
    var oldBack = document.getElementById("drawer-backdrop");
    var oldDrawer = document.getElementById("mobile-drawer");
    if (oldBack) oldBack.remove();
    if (oldDrawer) oldDrawer.remove();
    var ordered = orderedProjects();
    var drawerProjects = ordered.map(function (p) {
      var cur = ctxSlug === p.slug;
      return '<li><a href="' + esc(projectUrl(p.slug)) + '"' + (cur ? ' aria-current="true"' : "") + '>' +
        '<span class="project-dot" style="--project-color:' + esc(projectColor(p)) + '" aria-hidden="true"></span>' +
        "<span>" + esc(p.name) + "</span></a></li>";
    }).join("");

    var drawerHtml =
      '<div class="drawer-backdrop" id="drawer-backdrop" hidden></div>' +
      '<aside class="mobile-drawer" id="mobile-drawer" role="dialog" aria-modal="true" aria-label="قائمة التنقل" hidden>' +
        '<div class="drawer-head"><strong>التنقل</strong>' +
          '<button type="button" class="btn btn-sm" id="close-drawer-btn">' + icon("close") + "إغلاق</button>" +
        "</div>" +
        '<div class="drawer-section"><h2>مستوى الموسوعة</h2><ul class="drawer-nav">' +
          NAV_ITEMS.map(function (item) {
            return '<li><a href="' + esc(navHref(item, ctxSlug)) + '"' + (item.id === active ? ' aria-current="page"' : "") + ">" +
              icon(item.icon) + "<span>" + item.label + "</span></a></li>";
          }).join("") +
        "</ul></div>" +
        '<div class="drawer-section"><h2>' + (ctx ? "المشروع الحالي: " + esc(ctx.name) : "المشاريع — اختر مشروعًا") + "</h2>" +
          '<ul class="drawer-projects">' + drawerProjects + "</ul></div>" +
      "</aside>";
    document.body.insertAdjacentHTML("beforeend", drawerHtml);

    var openBtn = document.getElementById("open-drawer-btn");
    var closeBtn = document.getElementById("close-drawer-btn");
    var drawer = document.getElementById("mobile-drawer");
    var backdrop = document.getElementById("drawer-backdrop");
    function focusables() {
      return Array.prototype.slice.call(drawer.querySelectorAll('a[href], button:not([disabled])'));
    }
    function setDrawer(open) {
      drawer.hidden = !open;
      backdrop.hidden = !open;
      openBtn.setAttribute("aria-expanded", String(open));
      document.documentElement.classList.toggle("drawer-open", open);
      if (open) { closeBtn.focus(); } else { openBtn.focus(); }
    }
    openBtn.addEventListener("click", function () { setDrawer(true); });
    closeBtn.addEventListener("click", function () { setDrawer(false); });
    backdrop.addEventListener("click", function () { setDrawer(false); });
    document.addEventListener("keydown", function (e) {
      if (drawer.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); setDrawer(false); return; }
      if (e.key === "Tab") {
        var f = focusables();
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    var footer = document.getElementById("site-footer");
    if (footer) {
      footer.innerHTML = '<div class="container"><p>موسوعة المعرفة الهندسية — مولّدة محليًا من سجلات <bdi class="ltr-inline">JSON</bdi>. تعمل عبر <bdi class="ltr-inline">file://</bdi> دون إنترنت؛ التصفح وفتح الدروس لا يغيّران سجل التعلّم ولا يعتمدان ترقية.</p></div>';
    }
  }

  window.LES_UI = {
    esc: esc, escHtml: esc, icon: icon, getParam: param, isStress: isStress, href: href, urlWithProject: urlWithProject,
    findProject: findProject, currentProjectFromQuery: currentProjectFromQuery, projectUrl: projectUrl,
    orderedProjects: orderedProjects, projectColor: projectColor, monogram: monogram, projectStats: projectStats,
    domainLabel: domainLabel, domainLabels: domainLabels, domainTagsHtml: domainTagsHtml, joinedLabel: joinedLabel,
    badgeHtml: badgeHtml, confidenceBadge: confidenceBadge, decisionConfidence: decisionConfidence, decisionStatusBadge: decisionStatusBadge,
    learningBadge: learningBadge, learningResolution: learningResolution, learningStatusFor: learningStatusFor, learningRecordFor: learningRecordFor,
    projectStatusBadge: projectStatusBadge,
    confidenceLabel: confidenceLabel, learningLabel: learningLabel, formatDate: formatDate,
    copyTextHonest: copyTextHonest, breadcrumbs: breadcrumbs, setBreadcrumbs: setBreadcrumbs, renderChrome: renderChrome,
    data: DATA
  };
})();
