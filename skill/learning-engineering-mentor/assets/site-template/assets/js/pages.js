/* ==========================================================================
   Phase 0.3.1 (Batch A) — Page controllers
   Every internal link carries the project context (`project=<slug>`), and
   every generated link keeps `stress=20` when the stress dataset is active.
   ========================================================================== */
(function () {
  "use strict";

  var UI = window.LES_UI;
  var DATA = window.__LES_DATA__;
  var SEARCH = window.__LES_SEARCH_INDEX__ || [];
  var esc = UI.esc;
  var icon = UI.icon;
  var reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------- small shared helpers ---------- */
  function normAr(s) {
    return String(s == null ? "" : s).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/\s+/g, " ").trim();
  }
  function queryTokens(q) {
    return normAr(q).split(" ").filter(Boolean);
  }
  function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function highlight(text, rawTokens) {
    var safe = esc(text || "");
    var toks = (rawTokens || []).filter(function (t) { return t && t.length; }).slice().sort(function (a, b) { return b.length - a.length; });
    if (!toks.length) return safe;
    try {
      var re = new RegExp("(" + toks.map(escapeRegExp).join("|") + ")", "gi");
      return safe.replace(re, "<mark>$1</mark>");
    } catch (e) { return safe; }
  }
  function joinedDate(p) {
    return p.joinedAt ? "انضم في " + esc(p.joinedAt) : "تاريخ الانضمام غير مسجل";
  }
  function domainTags(ids) { return (ids || []).map(function (id) { return '<span class="tag tag-domain">' + esc(UI.domainLabel(id)) + "</span>"; }).join(""); }
  function statCard(n, label) { return '<div class="mini-stat"><b>' + n + "</b><span>" + esc(label) + "</span></div>"; }
  /* Links in the data may carry entity ids raw (lesson.html?id=lesson:x) or percent-encoded. */
  function linkHasEntity(link, entityId) {
    if (!link || !entityId) return false;
    return String(link).indexOf(entityId) !== -1 || String(link).indexOf(encodeURIComponent(entityId)) !== -1;
  }
  function emptyState(o) {
    var tag = o.heading || "h3";
    return '<div class="empty-state' + (o.compact ? " is-compact" : "") + '">' +
      '<span class="empty-icon">' + icon(o.icon || "info", "ico-lg") + "</span>" +
      "<" + tag + ' class="empty-title">' + esc(o.title) + "</" + tag + ">" +
      (o.text ? '<p class="empty-text">' + o.text + "</p>" : "") +
      (o.actions ? '<div class="btn-row">' + o.actions + "</div>" : "") +
      "</div>";
  }
  function entityRow(o) {
    return '<li class="entity-row">' +
      '<div class="entity-main">' +
        (o.badges ? '<div class="badge-row">' + o.badges + "</div>" : "") +
        '<a class="entity-title" href="' + esc(o.href) + '">' + (o.titleHtml || esc(o.title)) + "</a>" +
        (o.en ? ' <bdi class="ltr-inline small muted">' + esc(o.en) + "</bdi>" : "") +
        (o.summary ? '<p class="entity-summary">' + o.summary + "</p>" : "") +
        (o.meta ? '<div class="entity-meta">' + o.meta + "</div>" : "") +
      "</div>" +
      (o.actions ? '<div class="entity-actions">' + o.actions + "</div>" : "") +
    "</li>";
  }
  function projectChip(p) {
    if (!p) return "";
    return '<span class="tag"><span class="project-dot" style="--project-color:' + esc(UI.projectColor(p)) + '" aria-hidden="true"></span>' + esc(p.name) + "</span>";
  }
  function nextStepLink(lp, slug) {
    var title = lp.title;
    var href = UI.urlWithProject(lp.link || "learning-log.html", slug);
    return href;
  }
  function reviewRequestText(lp) {
    return "أريد مراجعة فهمي لموضوع «" + lp.title + "» (" + lp.conceptId + ") وتقييم ترقية حالتي التعليمية في learning-progress.json بناءً على شرحي ودليلي.";
  }
  function safeReplaceUrl(url) {
    try { history.replaceState(null, "", url); } catch (e) { /* file:// or sandboxed */ }
  }
  function safePushUrl(url) {
    try { history.pushState(null, "", url); } catch (e) { /* ignore */ }
  }

  /* ======================================================================
     HOME — intro + search + project journey (curved route) + compact list
     ====================================================================== */
  function initHome() {
    UI.renderChrome("home");
    var projects = UI.orderedProjects();
    var state = { query: "", sort: "joined-asc", view: "map" };
    var projList = document.getElementById("projects-list");
    var listView = document.getElementById("projects-list-view");
    var routeMap = document.getElementById("route-map");
    var wrap = document.getElementById("route-wrap");
    var svg = document.getElementById("route-path-svg");
    var basePath = svg ? svg.querySelector(".route-path-base") : null;
    var fillPath = svg ? svg.querySelector(".route-path-fill") : null;
    var emptyEl = document.getElementById("project-route-empty");
    var quickjump = document.getElementById("route-quickjump");
    var countEl = document.getElementById("route-result-count");
    var searchInput = document.getElementById("project-route-search");
    var mapBtn = document.getElementById("route-map-btn");
    var listBtn = document.getElementById("route-list-btn");
    var pathData = null;
    var drawTimer = null;

    /* ----- home search ----- */
    var form = document.getElementById("home-search-form");
    var qInput = document.getElementById("home-search-q");
    var ctxSlug = UI.getParam("project");
    var ctxProject = ctxSlug ? UI.findProject(ctxSlug) : null;
    var scopeOptions = [
      { value: "all", label: "كل المشاريع والمكتبة المركزية", description: "بحث شامل" },
      { value: "central", label: "المكتبة المركزية فقط", description: "المعرفة المعممة" },
      { value: "archived", label: "المشاريع المؤرشفة", description: "غير متاحة في النموذج الحالي", disabled: true }
    ].concat(projects.map(function (p) {
      var st = p.status === "paused" ? "متوقف مؤقتًا" : p.status === "completed" ? "مكتمل" : "نشط";
      return {
        value: p.slug, label: p.name, color: UI.projectColor(p),
        description: st + " · " + (p.joinedAt || "تاريخ الانضمام غير مسجل")
      };
    }));
    var scopeSel = window.LESSelect.create(document.getElementById("home-search-scope-mount"), {
      id: "home-scope", label: "نطاق البحث", searchable: true, pill: true,
      searchPlaceholder: "ابحث عن مشروع بالاسم...",
      emptyText: "مفيش مشروع بالاسم ده.",
      value: ctxProject ? ctxProject.slug : "all",
      options: scopeOptions
    });
    function goSearch(q, scope) {
      var params = {};
      if (q) params.q = q;
      if (scope && scope !== "all") params.scope = scope;
      if (scope && scope !== "all" && scope !== "central") params.project = scope;
      location.href = UI.href("search.html", params);
    }
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        goSearch(qInput.value.trim(), scopeSel.getValue());
      });
    }
    document.querySelectorAll(".quick-queries button[data-q]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var q = btn.getAttribute("data-q");
        qInput.value = q;
        goSearch(q, scopeSel.getValue());
      });
    });

    /* ----- route helpers ----- */
    function matchesQuery(p, tokens) {
      if (!tokens.length) return true;
      var hay = normAr([p.name, p.tagline, p.summary, (p.domainIds || []).map(UI.domainLabel).join(" "), (p.stack || []).join(" "), p.joinedAt || ""].join(" "));
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    }
    function sortProjects(list, mode) {
      var arr = list.slice();
      if (mode === "name") {
        arr.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "ar"); });
        return arr;
      }
      arr.sort(function (a, b) {
        var da = a.joinedAt || "", db = b.joinedAt || "";
        if (!da && !db) return String(a.slug).localeCompare(String(b.slug));
        if (!da) return 1;
        if (!db) return -1;
        if (da !== db) return mode === "joined-desc" ? (da < db ? 1 : -1) : (da < db ? -1 : 1);
        return String(a.slug).localeCompare(String(b.slug));
      });
      return arr;
    }
    function yearOf(p) {
      return (p.joinedAt && /^\d{4}/.test(p.joinedAt)) ? p.joinedAt.slice(0, 4) : "missing";
    }
    function visibleProjects() {
      var tokens = queryTokens(state.query);
      return sortProjects(projects.filter(function (p) { return matchesQuery(p, tokens); }), state.sort);
    }

    function stopHtml(p, i) {
      var color = UI.projectColor(p);
      var stats = UI.projectStats(p.slug);
      var no = String(i + 1).padStart(2, "0");
      var href = UI.projectUrl(p.slug);
      var hand = "";
      if (p.handover) {
        hand = '<p class="route-handover">' + icon("pause") + "<span><strong>أين توقفنا:</strong> " + esc(p.handover.whereWeStopped) + "</span></p>";
      }
      var learnTotal = stats.needsReview + stats.inProgress;
      return '<li class="route-stop" id="station-' + esc(p.slug) + '" data-slug="' + esc(p.slug) + '" style="--project-color:' + esc(color) + '">' +
        '<article class="route-card' + (i === 0 ? " is-featured" : "") + '">' +
          '<div class="route-card-head">' +
            '<span class="monogram" aria-hidden="true" style="--project-color:' + esc(color) + '">' + esc(UI.monogram(p.name)) + "</span>" +
            "<div>" +
              '<div class="eyebrow"><span class="route-station-no">محطة ' + no + "</span>" + UI.projectStatusBadge(p.status) + "</div>" +
              '<h3><a href="' + esc(href) + '">' + esc(p.name) + "</a></h3>" +
            "</div>" +
          "</div>" +
          '<p class="route-tagline">' + esc(p.tagline) + "</p>" +
          '<p class="route-summary">' + esc(p.summary) + "</p>" +
          hand +
          '<div class="route-meta">' + domainTags(p.domainIds) + "<span>" + icon("calendar") + " " + joinedDate(p) + "</span>" +
            ((p.stack && p.stack.length) ? '<span><bdi class="ltr-inline">' + esc(p.stack.slice(0, 3).join(" · ")) + "</bdi></span>" : "") +
          "</div>" +
          '<div class="route-card-cta">' +
            '<div class="route-stats">' +
              "<span><b>" + stats.lessons + "</b> دروس</span>" +
              "<span><b>" + stats.concepts + "</b> مفاهيم</span>" +
              "<span><b>" + stats.decisions + "</b> قرارات</span>" +
              (stats.needsReview ? "<span><b>" + stats.needsReview + "</b> للمراجعة</span>" : "") +
            "</div>" +
            '<a class="btn btn-primary btn-sm btn-pill" href="' + esc(href) + '">ادخل المشروع ' + icon("arrowLeft") + "</a>" +
            (learnTotal ? '<a class="btn btn-sm btn-pill" href="' + esc(UI.href("learning-log.html", { project: p.slug })) + '">تعلمي في المشروع</a>' : "") +
          "</div>" +
        "</article>" +
        '<span class="route-marker' + (p.joinedAt ? "" : " is-missing-date") + '" aria-hidden="true">' + no + "</span>" +
      "</li>";
    }

    function listRowHtml(p) {
      var color = UI.projectColor(p);
      var stats = UI.projectStats(p.slug);
      var href = UI.projectUrl(p.slug);
      return '<li class="route-list-row" id="list-' + esc(p.slug) + '">' +
        '<div class="route-list-main">' +
          '<span class="monogram monogram-sm" aria-hidden="true" style="--project-color:' + esc(color) + '">' + esc(UI.monogram(p.name)) + "</span>" +
          "<div>" +
            '<a class="route-list-title" href="' + esc(href) + '">' + esc(p.name) + "</a>" +
            '<p class="route-list-sub">' + UI.projectStatusBadge(p.status) + " · " + joinedDate(p) +
              ((p.domainIds && p.domainIds.length) ? " · " + esc(UI.domainLabels(p.domainIds).join("، ")) : "") + "</p>" +
            '<p class="route-list-summary">' + esc(p.summary) + "</p>" +
          "</div>" +
        "</div>" +
        '<div class="route-list-side">' +
          '<span class="route-stats"><span><b>' + stats.lessons + "</b> دروس</span><span><b>" + stats.decisions + "</b> قرارات</span>" +
            (stats.needsReview ? "<span><b>" + stats.needsReview + "</b> للمراجعة</span>" : "") + "</span>" +
          '<a class="btn btn-sm" href="' + esc(href) + '">المشروع</a>' +
        "</div>" +
      "</li>";
    }

    function listHtml(visible) {
      if (!visible.length) return "";
      var parts = [];
      var groups = [];
      var index = {};
      visible.forEach(function (p) {
        var y = yearOf(p);
        if (!(y in index)) { index[y] = groups.length; groups.push({ key: y, items: [] }); }
        groups[index[y]].items.push(p);
      });
      groups.forEach(function (g) {
        var label = g.key === "missing" ? "تاريخ الانضمام غير مسجل" : "سنة " + g.key;
        parts.push('<li class="route-year" role="presentation"><span>' + esc(label) + " <span class=\"muted\">(" + g.items.length + ")</span></span></li>");
        g.items.forEach(function (p) { parts.push(listRowHtml(p)); });
      });
      return parts.join("");
    }

    function render() {
      var visible = visibleProjects();
      var stress = UI.isStress();
      projList.innerHTML = visible.map(stopHtml).join("");
      listView.innerHTML = listHtml(visible);

      if (countEl) {
        countEl.textContent = "عرض " + visible.length + " من " + projects.length + " مشروع" +
          (state.query.trim() ? " مطابق لـ «" + state.query.trim() + "»" : "") +
          (stress ? " · وضع اختبار 20 مشروعًا" : "") + ".";
      }
      if (emptyEl) {
        emptyEl.hidden = visible.length !== 0;
        emptyEl.innerHTML = '<div class="empty-state is-compact" style="margin-block-end:var(--space-4);">' +
          '<span class="empty-icon">' + icon("search", "ico-lg") + "</span>" +
          '<p class="empty-title">مفيش مشاريع مطابقة لـ «' + esc(state.query.trim()) + '»</p>' +
          '<p class="empty-text">جرّب اسمًا أقصر أو بالإنجليزية، أو امسح البحث لعرض كل المشاريع.</p>' +
          '<div class="btn-row"><button type="button" class="btn btn-sm btn-primary" id="route-clear-search">امسح البحث</button></div></div>';
        var cb = document.getElementById("route-clear-search");
        if (cb) cb.addEventListener("click", function () { if (searchInput) { searchInput.value = ""; } state.query = ""; render(); if (searchInput) searchInput.focus(); });
      }

      /* quick jump only for long routes (more than 8 visible stations) in map view */
      if (quickjump) {
        var showQ = visible.length > 8 && state.view === "map";
        quickjump.hidden = !showQ;
        if (showQ) {
          quickjump.innerHTML = '<span class="qq-label">اذهب سريعًا:</span>' + visible.map(function (p, i) {
            var no = String(i + 1).padStart(2, "0");
            var short = String(p.name).length > 22 ? String(p.name).slice(0, 20) + "…" : p.name;
            return '<a href="#station-' + esc(p.slug) + '" data-jump="' + esc(p.slug) + '">' + no + " · " + esc(short) + "</a>";
          }).join("");
          quickjump.querySelectorAll("[data-jump]").forEach(function (a) {
            a.addEventListener("click", function (e) {
              var el = document.getElementById("station-" + a.getAttribute("data-jump"));
              if (!el) return;
              e.preventDefault();
              el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
            });
          });
        } else {
          quickjump.innerHTML = "";
        }
      }
      scheduleDraw();
    }

    /* ----- curved path drawn behind stations through the markers ----- */
    function drawPath() {
      if (!svg || !wrap || state.view !== "map" || routeMap.hidden) { pathData = null; return; }
      var stops = Array.prototype.slice.call(projList.querySelectorAll(".route-stop")).filter(function (li) { return !li.hidden; });
      var wr = wrap.getBoundingClientRect();
      if (!wr.width) return;
      svg.setAttribute("width", String(Math.round(wr.width)));
      svg.setAttribute("height", String(Math.round(wr.height)));
      if (!stops.length) {
        basePath.setAttribute("d", ""); fillPath.setAttribute("d", ""); pathData = null; return;
      }
      var pts = stops.map(function (li) {
        var m = li.querySelector(".route-marker").getBoundingClientRect();
        return { x: m.left + m.width / 2 - wr.left, y: m.top + m.height / 2 - wr.top };
      });
      var startY = pts[0].y - 16, endY = pts[pts.length - 1].y + 16;
      var d = "M " + pts[0].x.toFixed(1) + " " + startY.toFixed(1);
      var prev = { x: pts[0].x, y: startY };
      pts.forEach(function (pt) {
        var dy = pt.y - prev.y;
        d += " C " + prev.x.toFixed(1) + " " + (prev.y + dy * 0.55).toFixed(1) + ", " +
          pt.x.toFixed(1) + " " + (pt.y - dy * 0.55).toFixed(1) + ", " + pt.x.toFixed(1) + " " + pt.y.toFixed(1);
        prev = pt;
      });
      d += " C " + prev.x.toFixed(1) + " " + (prev.y + 8).toFixed(1) + ", " + prev.x.toFixed(1) + " " + (endY - 8).toFixed(1) + ", " + prev.x.toFixed(1) + " " + endY.toFixed(1);
      basePath.setAttribute("d", d);
      fillPath.setAttribute("d", d);
      var total = 0;
      try { total = fillPath.getTotalLength(); } catch (e) { total = 0; }
      pathData = { total: total, top: pts[0].y, bottom: pts[pts.length - 1].y };
      updateFill();
    }
    function updateFill() {
      if (!fillPath) return;
      if (reducedMotion) {
        fillPath.style.strokeDasharray = "none";
        fillPath.style.strokeDashoffset = "0";
        fillPath.style.opacity = "1";
        return;
      }
      if (!pathData || !pathData.total) { fillPath.style.opacity = "0"; return; }
      fillPath.style.opacity = "1";
      var wr = wrap.getBoundingClientRect();
      var scrollLine = window.innerHeight * 0.62 - wr.top;
      var frac;
      if (pathData.bottom <= pathData.top) frac = scrollLine >= pathData.top ? 1 : 0;
      else frac = (scrollLine - pathData.top) / (pathData.bottom - pathData.top);
      frac = Math.max(0, Math.min(1, frac));
      var len = pathData.total, fillLen;
      if (frac <= 0) fillLen = 0;
      else if (frac >= 1) fillLen = len;
      else {
        var targetY = pathData.top + frac * (pathData.bottom - pathData.top);
        var lo = 0, hi = len;
        for (var i = 0; i < 20; i++) {
          var mid = (lo + hi) / 2;
          var pt = fillPath.getPointAtLength(mid);
          if (pt.y < targetY) lo = mid; else hi = mid;
        }
        fillLen = (lo + hi) / 2;
      }
      fillPath.style.strokeDasharray = len + " " + len;
      fillPath.style.strokeDashoffset = String(len - fillLen);
    }
    function scheduleDraw() {
      clearTimeout(drawTimer);
      drawTimer = setTimeout(function () {
        requestAnimationFrame(function () {
          if (state.view === "map" && routeMap && !routeMap.hidden) drawPath(); else updateFill();
        });
      }, 40);
    }
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (reducedMotion || ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; updateFill(); });
    }, { passive: true });
    window.addEventListener("resize", scheduleDraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleDraw).catch(function () {});
    window.addEventListener("load", scheduleDraw);

    /* ----- controls ----- */
    if (searchInput) {
      searchInput.addEventListener("input", function () { state.query = searchInput.value; render(); });
    }
    window.LESSelect.create(document.getElementById("route-sort-mount"), {
      id: "route-sort", label: "ترتيب المشاريع", value: state.sort,
      options: [
        { value: "joined-asc", label: "الأقدم انضمامًا أولًا", description: "الترتيب الافتراضي حسب تاريخ الانضمام" },
        { value: "joined-desc", label: "الأحدث انضمامًا أولًا", description: "من الأحدث للأقدم" },
        { value: "name", label: "الاسم (أ – ي)", description: "ترتيب أبجدي" }
      ],
      onChange: function (v) { state.sort = v; render(); }
    });
    function setView(v) {
      state.view = v;
      routeMap.hidden = v !== "map";
      listView.hidden = v !== "list";
      mapBtn.setAttribute("aria-pressed", String(v === "map"));
      listBtn.setAttribute("aria-pressed", String(v === "list"));
      render();
    }
    mapBtn.addEventListener("click", function () { setView("map"); });
    listBtn.addEventListener("click", function () { setView("list"); });

    setView("map");
  }

  /* ======================================================================
     PROJECT — hero + project switcher + five tabs (hash addressable)
     ====================================================================== */
  function initProject() {
    var slugParam = UI.getParam("project") || UI.getParam("projectSlug") || UI.getParam("id");
    var ordered = UI.orderedProjects();
    var proj = slugParam ? UI.findProject(slugParam) : null;
    var hero = document.getElementById("project-hero");
    var tabsEl = document.getElementById("project-tabs");
    var tabsWrap = document.querySelector(".project-tabs-wrap");

    /* No project in the URL: never fall back silently to an arbitrary project.
       Show an explicit chooser built from the ordered projects instead. */
    if (!slugParam) {
      UI.renderChrome("project");
      document.title = "اختر مشروعًا — موسوعة المعرفة الهندسية";
      if (tabsWrap) tabsWrap.hidden = true;
      document.querySelectorAll(".tab-panel").forEach(function (p) { p.hidden = true; });
      UI.setBreadcrumbs([
        { label: "الموسوعة", href: UI.href("index.html") },
        { label: "المشاريع", href: UI.href("index.html", { hash: "projects-heading" }) },
        { label: "اختر مشروعًا" }
      ]);
      hero.innerHTML = '<div class="project-chooser">' +
        '<div class="eyebrow">' + icon("projects") + "مستوى المشروع</div>" +
        '<h1 id="project-chooser-title">اختار مشروعًا تبدأ منه</h1>' +
        '<p class="tagline">صفحات المشروع بتفتح بسياق محدد: المعرفة والدروس، الخريطة، القرارات، وسجل التعلم الخاص بالمشروع. العملية دي ما بتختارش مشروعًا نيابة عنك.</p>' +
        '<ul class="entity-list" id="project-chooser-list">' + ordered.map(function (p) {
          var pc = UI.projectColor(p);
          return '<li class="entity-row">' +
            '<div class="entity-main">' +
              '<div class="badge-row">' +
                '<span class="monogram monogram-sm" aria-hidden="true" style="--project-color:' + esc(pc) + '">' + esc(UI.monogram(p.name)) + "</span>" +
                UI.projectStatusBadge(p.status) + domainTags(p.domainIds) +
              "</div>" +
              '<a class="entity-title" href="' + esc(UI.projectUrl(p.slug)) + '">' + esc(p.name) + "</a>" +
              '<p class="entity-summary">' + esc(p.tagline) + "</p>" +
              '<div class="entity-meta"><span>' + (p.joinedAt ? "انضم: " + esc(p.joinedAt) : "تاريخ الانضمام غير مسجل") + "</span></div>" +
            "</div>" +
            '<div class="entity-actions"><a class="btn btn-primary btn-sm" href="' + esc(UI.projectUrl(p.slug)) + '">' + icon("arrowLeft") + "افتح المشروع</a></div>" +
          "</li>";
        }).join("") + "</ul>" +
        '<div class="btn-row" style="margin-top:var(--space-5);"><a class="btn btn-pill" href="' + esc(UI.href("index.html", { hash: "projects-heading" })) + '">' + icon("route") + "ارجع لرحلة المشاريع</a></div>" +
      "</div>";
      return;
    }

    if (!proj) {
      UI.renderChrome("home");
      document.title = "المشروع غير موجود — موسوعة المعرفة الهندسية";
      hero.innerHTML = emptyState({
        icon: "folder",
        title: "المشروع اللي بتدور عليه مش موجود",
        text: "المعرّف «" + esc(slugParam) + "» مش ضمن المشاريع المسجلة في النموذج الحالي. اختر مشروعًا من رحلة المشاريع.",
        actions: '<a class="btn btn-primary" href="' + esc(UI.href("index.html", { hash: "projects-heading" })) + '">' + icon("route") + "ارجع لرحلة المشاريع</a>"
      });
      if (tabsWrap) tabsWrap.hidden = true;
      document.querySelectorAll(".tab-panel").forEach(function (p) { p.hidden = true; });
      UI.setBreadcrumbs([{ label: "الموسوعة", href: UI.href("index.html") }, { label: "المشروع غير موجود" }]);
      return;
    }

    UI.renderChrome("project", proj.slug);
    document.title = proj.name + " — موسوعة المعرفة الهندسية";
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: "المشاريع", href: UI.href("index.html", { hash: "projects-heading" }) },
      { label: proj.name }
    ]);

    var color = UI.projectColor(proj);
    var stats = UI.projectStats(proj.slug);
    var maps = DATA.graphs.projectMaps || {};
    var hasMap = !!maps[proj.slug];
    var lessons = (DATA.lessons || []).filter(function (l) { return l.projectSlug === proj.slug; });
    var concepts = (DATA.concepts || []).filter(function (c) { return c.projectSlug === proj.slug; });
    var decisions = (DATA.decisions || []).filter(function (d) { return d.projectSlug === proj.slug; });
    var progress = (DATA.learningProgress || []).filter(function (lp) { return lp.projectSlug === proj.slug; });
    var centralItems = (DATA.centralLibrary || []).filter(function (c) { return c.sourceProject === proj.slug; });
    var notes = (DATA.projectNotes || []).filter(function (n) { return n.projectSlug === proj.slug; });

    /* ----- hero ----- */
    hero.style.setProperty("--project-color", color);
    hero.innerHTML =
      '<div class="project-hero-main">' +
        '<div class="project-hero-title-row">' +
          '<span class="monogram" aria-hidden="true" style="--project-color:' + esc(color) + '">' + esc(UI.monogram(proj.name)) + "</span>" +
          "<div>" +
            '<div class="project-hero-meta">' + UI.projectStatusBadge(proj.status) +
              '<span class="tag">' + icon("calendar") + " " + joinedDate(proj) + "</span>" +
              '<span class="tag">آخر تحديث: ' + esc(proj.updatedAt || "غير مسجل") + "</span>" +
            "</div>" +
            "<h1>" + esc(proj.name) + "</h1>" +
            '<p class="tagline">' + esc(proj.tagline) + "</p>" +
          "</div>" +
        "</div>" +
        '<p class="summary">' + esc(proj.summary) + "</p>" +
        '<div class="tag-row" style="margin-top:10px;">' + domainTags(proj.domainIds) + "</div>" +
      "</div>" +
      '<aside class="project-hero-side" aria-label="تبديل المشروع ومعلومات سريعة">' +
        '<div class="project-switch"><span class="switch-label" id="project-switch-label">تبديل المشروع مع الحفاظ على السياق</span><div id="project-switch-mount"></div></div>' +
        '<dl class="project-facts">' +
          "<div><dt>المعرفة الموثقة</dt><dd>" + stats.lessons + " دروس · " + stats.concepts + " مفاهيم · " + stats.decisions + " قرارات · " + stats.notes + " ملاحظات</dd></div>" +
          "<div><dt>إجمالي المعرفة</dt><dd>" + stats.total + " عنصرًا</dd></div>" +
          "<div><dt>خريطة المعرفة</dt><dd>" + (hasMap ? "متاحة لهذا المشروع" : "غير موثقة بعد") + "</dd></div>" +
          '<div><dt>التقنيات</dt><dd><bdi class="ltr-inline">' + esc((proj.stack || []).join(" · ") || "غير مسجلة") + "</bdi></dd></div>" +
        "</dl>" +
      "</aside>";

    /* ----- tabs ----- */
    var TABS = [
      { id: "overview", label: "نظرة عامة", short: "نظرة", icon: "compass" },
      { id: "knowledge", label: "المعرفة والدروس", short: "المعرفة", icon: "library" },
      { id: "map", label: "خريطة المشروع", short: "الخريطة", icon: "map" },
      { id: "decisions", label: "القرارات والتجارب", short: "القرارات", icon: "flag" },
      { id: "learning", label: "تعلمي في المشروع", short: "تعلمي", icon: "learning" }
    ];
    var validTab = {};
    TABS.forEach(function (t) { validTab[t.id] = true; });
    var currentTab = "overview";
    var graphInit = false;

    tabsEl.innerHTML = TABS.map(function (t) {
      return '<button type="button" class="project-tab" role="tab" id="tab-' + t.id + '" aria-controls="panel-' + t.id + '" aria-selected="false" tabindex="-1" data-tab="' + t.id + '">' +
        icon(t.icon) + '<span class="tab-text-long">' + t.label + '</span><span class="tab-text-short">' + t.short + "</span></button>";
    }).join("");
    var tabBtns = Array.prototype.slice.call(tabsEl.querySelectorAll("[role=tab]"));

    function ensureGraph() {
      if (graphInit) return;
      graphInit = true;
      window.LES_GRAPH.renderKnowledgeGraph("proj-graph-mount", "projectMap", {
        projectSlug: proj.slug,
        expandHref: UI.href("graph.html", { project: proj.slug, view: "project" })
      });
    }
    function setTab(id, opts) {
      opts = opts || {};
      if (!validTab[id]) id = "overview";
      currentTab = id;
      tabBtns.forEach(function (b) {
        var on = b.getAttribute("data-tab") === id;
        b.setAttribute("aria-selected", String(on));
        b.setAttribute("tabindex", on ? "0" : "-1");
      });
      TABS.forEach(function (t) {
        var panel = document.getElementById("panel-" + t.id);
        if (panel) panel.hidden = t.id !== id;
      });
      if (id === "map") ensureGraph();
      if (!opts.fromHash) safeReplaceUrl(location.pathname.split("/").pop() + location.search + "#" + id);
    }
    tabsEl.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[role=tab]") : null;
      if (!b) return;
      setTab(b.getAttribute("data-tab"));
    });
    tabsEl.addEventListener("keydown", function (e) {
      var b = e.target.closest ? e.target.closest("[role=tab]") : null;
      if (!b) return;
      var idx = tabBtns.indexOf(b), next = -1;
      /* RTL: ArrowLeft moves to the next tab visually, ArrowRight to the previous one */
      if (e.key === "ArrowLeft") next = (idx + 1) % tabBtns.length;
      else if (e.key === "ArrowRight") next = (idx - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabBtns.length - 1;
      if (next !== -1) {
        e.preventDefault();
        tabBtns[next].focus();
        setTab(tabBtns[next].getAttribute("data-tab"));
      }
    });
    window.addEventListener("hashchange", function () {
      var h = (location.hash || "").replace(/^#/, "");
      if (validTab[h] && h !== currentTab) setTab(h, { fromHash: true });
    });

    /* project switcher (searchable shared select) */
    window.LESSelect.create(document.getElementById("project-switch-mount"), {
      id: "project-switch", label: "اختر مشروعًا", searchable: true,
      searchPlaceholder: "ابحث عن مشروع...", emptyText: "مفيش مشروع بالاسم ده.",
      value: proj.slug,
      options: ordered.map(function (p) {
        return {
          value: p.slug, label: p.name, color: UI.projectColor(p),
          description: (p.status === "paused" ? "متوقف مؤقتًا" : p.status === "completed" ? "مكتمل" : "نشط") + " · " + (p.joinedAt || "تاريخ الانضمام غير مسجل")
        };
      }),
      onChange: function (slug) {
        if (slug === proj.slug) return;
        location.href = UI.projectUrl(slug, { hash: currentTab });
      }
    });

    /* ----- panel: overview ----- */
    (function renderOverview() {
      var el = document.getElementById("panel-overview");
      var html = "";
      if (proj.handover) {
        var h = proj.handover;
        html += '<div class="callout callout-warning" style="margin-top:0;">' +
          '<div class="callout-title">' + icon("pause") + "أين توقفنا؟ (تسليم المشروع المتوقف)</div>" +
          "<p>" + esc(h.whereWeStopped) + "</p>" +
          '<div class="split-2">' +
            '<div><strong class="small">ما تم التحقق منه</strong><ul>' + ((h.verifiedOutcomes || []).length ? h.verifiedOutcomes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : '<li class="muted">لا شيء موثق بعد.</li>') + "</ul></div>" +
            '<div><strong class="small">ما تبقى غير مكتمل</strong><ul>' + ((h.incompleteWork || []).length ? h.incompleteWork.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") : '<li class="muted">لا يوجد.</li>') + "</ul></div>" +
          "</div>" +
          '<p style="margin:10px 0 0;"><strong>الخطوة القادمة عند العودة:</strong> ' + esc(h.nextStep) + "</p>" +
        "</div>";
      }
      html += '<h2 class="tab-heading">ملخص المشروع</h2>' +
        '<p class="tab-lead">أرقام مشتقة من السجلات المرتبطة بالمشروع (دروس، مفاهيم، قرارات، ملاحظات، عناصر تعلّم) — مش درجة إتقان ولا نسبة اكتمال.</p>' +
        (proj.status === "paused" ? '<div class="callout callout-warning" role="note">' + icon("pause") + "<span><strong>المشروع متوقف مؤقتًا (paused):</strong> الأرقام أعلاه تلخص معرفة محفوظة، لا تعني أن العمل الجاري مكتمل أو أن المشروع مغلق.</span></div>" : "") +
        '<div class="mini-stats">' +
          statCard(stats.lessons, "دروس موثقة") + statCard(stats.concepts, "مفاهيم وتقنيات") + statCard(stats.decisions, "قرارات هندسية") + statCard(stats.notes, "ملاحظات إضافية") +
          statCard(stats.needsReview, "تحتاج مراجعة") + statCard(stats.inProgress, "قيد التقدم") + statCard(stats.planned, "مخطط لها") +
        "</div>" +
        '<div class="btn-row" style="margin-block:var(--space-5);">' +
          '<button type="button" class="btn btn-primary" data-goto-tab="knowledge">' + icon("library") + "استكشف المعرفة والدروس</button>" +
          '<button type="button" class="btn" data-goto-tab="map">' + icon("map") + "افتح خريطة المشروع</button>" +
          '<button type="button" class="btn" data-goto-tab="learning">' + icon("learning") + "تعلمي في المشروع</button>" +
          '<a class="btn btn-pill" href="' + esc(UI.href("search.html", { scope: proj.slug, project: proj.slug })) + '">' + icon("search") + "ابحث داخل المشروع</a>" +
        "</div>" +
        '<div class="tab-section"><h3>بطاقة المشروع</h3><div class="facts-grid">' +
          factRow("compass", "الفكرة", proj.tagline) +
          factRow("circleDot", "الحالة", (UI.projectStatusBadge(proj.status)) + " " + esc(proj.statusLabel || "")) +
          factRow("layers", "المجالات", domainTags(proj.domainIds) || "غير مصنفة") +
          factRow("flask", "التقنيات", '<bdi class="ltr-inline">' + esc((proj.stack || []).join(" · ") || "غير مسجلة") + "</bdi>") +
          factRow("calendar", "تاريخ الانضمام", proj.joinedAt ? esc(proj.joinedAt) : "غير مسجل — الترتيب يستخدم المعرّف الثابت") +
          factRow("clock", "آخر تحديث", esc(proj.updatedAt || "غير مسجل")) +
          factRow("shield", "مصدر المعرفة", "سجلات المشروع المحلية (بيانات اصطناعية في النموذج)") +
        "</div></div>";
      html += '<div class="tab-section"><div class="library-section-head"><h3>المعرفة العامة المرتبطة بالمشروع</h3>' +
        '<p class="section-kicker">دي معرفة معممة في المكتبة المركزية مصدرها المشروع ده — مختلفة عن المعرفة الخاصة به في تبويب «المعرفة والدروس».</p></div>';
      if (centralItems.length) {
        html += '<ul class="entity-list">' + centralItems.map(function (c) {
          var approved = c.reviewStatus === "approved";
          return entityRow({
            badges: (approved ? '<span class="badge badge-verified">' + icon("shield") + "معتمد في المكتبة</span>" : '<span class="badge badge-warning">' + icon("flask") + "مرشح للترقية</span>") + domainTags(c.domainIds),
            href: UI.href("library.html", { project: proj.slug, hash: "central-" + c.id.replace(/[^a-zA-Z0-9_-]/g, "-") }),
            title: c.title,
            summary: esc(c.summary),
            meta: "<span>المشروع المصدر: " + esc(c.sourceProjectName) + "</span>"
          });
        }).join("") + "</ul>";
      } else {
        html += emptyState({ compact: true, icon: "library", title: "مفيش معرفة معممة من المشروع ده لسه", text: "لما يترقّى درس من المشروع للمكتبة المركزية هيظهر هنا تلقائيًا." });
      }
      html += "</div>";
      el.innerHTML = html;
      el.querySelectorAll("[data-goto-tab]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-goto-tab");
          setTab(id);
          var tb = document.getElementById("tab-" + id);
          if (tb) tb.focus();
        });
      });
    })();

    function factRow(ic, label, valueHtml) {
      return '<div class="fact-row">' + icon(ic) + "<div><span class=\"fact-label\">" + esc(label) + '</span><span class="fact-value">' + valueHtml + "</span></div></div>";
    }

    /* ----- panel: knowledge & lessons ----- */
    (function renderKnowledge() {
      var el = document.getElementById("panel-knowledge");
      var domsUsed = [];
      lessons.concat(concepts).forEach(function (x) { (x.domainIds || []).forEach(function (d) { if (domsUsed.indexOf(d) === -1) domsUsed.push(d); }); });
      var state = { domain: "all", kind: "all" };
      el.innerHTML =
        '<h2 class="tab-heading">المعرفة والدروس</h2>' +
        '<p class="tab-lead">كل ما وثّقه المشروع من دروس ومفاهيم وتقنيات. كل عنصر بيحمل شكله (درس / مفهوم) ومجاله ودرجة ثقته وحالة تعلمك الحالية.</p>' +
        '<div class="library-scope-row">' +
          '<span class="scope-label">تصفية:</span>' +
          '<div id="know-domain-mount"></div>' +
          '<div id="know-kind-mount"></div>' +
          '<span class="tag" id="know-count" role="status" aria-live="polite"></span>' +
        "</div>" +
        '<div id="know-list"></div>';

      var knowDomainSel = window.LESSelect.create(document.getElementById("know-domain-mount"), {
        id: "know-domain", label: "تصفية حسب المجال", value: "all", pill: true,
        options: [{ value: "all", label: "كل المجالات" }].concat(domsUsed.map(function (d) { return { value: d, label: UI.domainLabel(d) }; })),
        onChange: function (v) { state.domain = v; paint(); }
      });
      var knowKindSel = window.LESSelect.create(document.getElementById("know-kind-mount"), {
        id: "know-kind", label: "تصفية حسب شكل المحتوى", value: "all", pill: true,
        options: [{ value: "all", label: "كل الأشكال" }, { value: "lesson", label: "دروس تعليمية" }, { value: "concept", label: "مفاهيم وتقنيات" }],
        onChange: function (v) { state.kind = v; paint(); }
      });

      function byDomain(arr) {
        if (state.domain === "all") return arr;
        return arr.filter(function (x) { return (x.domainIds || []).indexOf(state.domain) !== -1; });
      }
      function paint() {
        var ls = state.kind === "concept" ? [] : byDomain(lessons);
        var cs = state.kind === "lesson" ? [] : byDomain(concepts);
        var countEl = document.getElementById("know-count");
        if (countEl) countEl.textContent = (ls.length + cs.length) + " عنصر معروض";
        var html = "";
        if (ls.length) {
          html += '<div class="tab-section"><h3>دروس تعليمية <span class="muted small">(' + ls.length + ")</span></h3>" +
            '<p class="section-kicker">شرح متدرج (نظرة سريعة / فهم عملي / تعمق هندسي) مع مخطط وأدلة مشتقة من الدرس نفسه.</p>' +
            '<ul class="entity-list">' + ls.map(function (l) {
              var central = DATA.centralLibrary.filter(function (c) { return linkHasEntity(c.link, l.id); })[0];
              return entityRow({
                badges: '<span class="badge badge-neutral">' + icon("learning") + "درس تعليمي</span>" + UI.confidenceBadge(l.confidence) + UI.learningBadge(UI.learningStatusFor(l.id, proj.slug)) + domainTags(l.domainIds),
                href: UI.href("lesson.html", { id: l.id, project: proj.slug }),
                title: l.title, en: l.englishTerm, summary: esc(l.summary),
                meta: "<span>دليل تعليمي مرتبط بمشروع " + esc(proj.name) + "</span>" + (central ? " · <span>معمّم في المكتبة المركزية</span>" : ""),
                actions: '<a class="btn btn-sm btn-primary" href="' + esc(UI.href("lesson.html", { id: l.id, project: proj.slug })) + '">افتح الدرس</a>' +
                  (central ? '<a class="btn btn-sm" href="' + esc(UI.href("library.html", { project: proj.slug, hash: "central-" + central.id.replace(/[^a-zA-Z0-9_-]/g, "-") })) + '">النسخة المعممة</a>' : "")
              });
            }).join("") + "</ul></div>";
        }
        if (cs.length) {
          html += '<div class="tab-section"><h3>مفاهيم وتقنيات <span class="muted small">(' + cs.length + ")</span></h3>" +
            '<p class="section-kicker">تعريفات ومتى تُستخدم ومتى لا تُستخدم ونموذج ذهني مبسط.</p>' +
            '<ul class="entity-list">' + cs.map(function (c) {
              return entityRow({
                badges: '<span class="badge badge-neutral">' + icon("compass") + esc(c.kind || "مفهوم") + "</span>" + UI.confidenceBadge(c.confidence) + UI.learningBadge(UI.learningStatusFor(c.id, proj.slug)) + domainTags(c.domainIds),
                href: UI.href("concept.html", { id: c.id, project: proj.slug }),
                title: c.title, en: c.englishTerm, summary: esc(c.roleInProject || c.definition),
                actions: '<a class="btn btn-sm btn-primary" href="' + esc(UI.href("concept.html", { id: c.id, project: proj.slug })) + '">افتح المفهوم</a>'
              });
            }).join("") + "</ul></div>";
        }
        if (!ls.length && !cs.length) {
          html = emptyState({
            icon: "library",
            title: lessons.length + concepts.length === 0 ? "لسه مفيش معرفة موثقة للمشروع ده" : "مفيش عناصر مطابقة للتصفية",
            text: lessons.length + concepts.length === 0
              ? "المشروع ده متسجل في الموسوعة لكن لسه مالهوش دروس أو مفاهيم موثقة. أول حدث ذي قيمة يتوثق هيظهر هنا."
              : "غيّر المجال أو شكل المحتوى، أو اعرض الكل.",
            actions: (lessons.length + concepts.length) ? '<button type="button" class="btn btn-sm" id="know-clear">اعرض كل العناصر</button>' : ""
          });
        }
        document.getElementById("know-list").innerHTML = html;
        var clr = document.getElementById("know-clear");
        if (clr) clr.addEventListener("click", function () {
          state.domain = "all"; state.kind = "all";
          knowDomainSel.setValue("all");
          knowKindSel.setValue("all");
          paint();
        });
      }
      paint();
    })();

    /* ----- panel: decisions & experiments ----- */
    (function renderDecisions() {
      var el = document.getElementById("panel-decisions");
      var events = [];
      progress.forEach(function (lp) {
        (lp.history || []).forEach(function (ev) {
          events.push({ lp: lp, at: ev.at, type: ev.type, actor: ev.actor, text: ev.text, evidence: ev.evidence });
        });
      });
      events.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      var html = '<h2 class="tab-heading">القرارات والتجارب</h2>' +
        '<p class="tab-lead">قرارات هندسية معتمدة أو قيد المراجعة، ومعاها التجارب والملاحظات الموثقة فعليًا في سجل التعلم خلال المشروع.</p>';
      html += '<div class="tab-section"><h3>القرارات الهندسية <span class="muted small">(' + decisions.length + ")</span></h3>";
      if (decisions.length) {
        html += '<ul class="entity-list">' + decisions.map(function (d) {
          var conf = UI.decisionConfidence(d);
          return entityRow({
            badges: UI.decisionStatusBadge(d) + UI.confidenceBadge(conf) +
              '<span class="tag">' + icon("calendar") + " " + esc(d.date || "غير مؤرخ") + "</span>" +
              '<span class="badge badge-neutral">' + icon("swap") + (d.reversible ? "قابل للتراجع" : "صعب التراجع") + "</span>" + domainTags(d.domainIds),
            href: UI.href("decision.html", { id: d.id, project: proj.slug }),
            title: d.title,
            summary: esc(d.context),
            meta: "<span>القرار المختار: <strong>" + esc(d.chosenOption) + "</strong></span>",
            actions: '<a class="btn btn-sm btn-primary" href="' + esc(UI.href("decision.html", { id: d.id, project: proj.slug })) + '">افتح القرار</a>' +
              (hasMap ? '<a class="btn btn-sm" href="' + esc(UI.href("graph.html", { project: proj.slug, view: "project" })) + '">شوفه على الخريطة</a>' : "")
          });
        }).join("") + "</ul>";
      } else {
        html += emptyState({ compact: true, icon: "flag", title: "مفيش قرارات هندسية موثقة لسه", text: "لما يتسجل قرار معتمد أو مقترح للمشروع ده هيظهر هنا مع سياقه وبدائله." });
      }
      html += "</div>";
      if (notes.length) {
        html += '<div class="tab-section"><h3>مشكلات وحلول وتجارب ومراجعات <span class="muted small">(' + notes.length + ")</span></h3>" +
          '<p class="section-kicker">تمثيل لأنواع المعرفة الإضافية المرتبطة بالمشروع (مشكلة وحل، تجربة فاشلة، مراجعة مشروع، سؤال تعلّم) ضمن نفس القسم دون اختراع صفحات منفصلة.</p>' +
          '<ul class="entity-list">' + notes.map(function (n) {
            return entityRow({
              badges: '<span class="badge badge-neutral">' + esc(n.kindLabel || n.kind) + "</span>" + UI.confidenceBadge(n.confidence) + domainTags(n.domainIds),
              href: UI.urlWithProject(n.link, proj.slug),
              title: n.title,
              summary: esc(n.summary),
              meta: n.verification ? "<span>التحقق: " + esc(n.verification) + "</span>" : (n.lessonLearned ? "<span>الدرس المستفاد: " + esc(n.lessonLearned) + "</span>" : ""),
              actions: n.link ? '<a class="btn btn-sm" href="' + esc(UI.urlWithProject(n.link, proj.slug)) + '">افتح السياق المرتبط</a>' : ""
            });
          }).join("") + "</ul></div>";
      }
      html += '<div class="tab-section"><h3>تجارب وملاحظات موثقة <span class="muted small">(' + events.length + ")</span></h3>" +
        '<p class="section-kicker">أحداث مسجلة فعليًا في تاريخ التعلم (تقديم، مشاهدة، تطبيق، إثبات فهم، مراجعة) — مش استنتاج من الحالة الحالية.</p>';
      if (events.length) {
        html += '<ul class="entity-list">' + events.map(function (ev) {
          var typeLabel = UI.learningLabel(ev.type);
          return '<li class="entity-row"><div class="entity-main">' +
            '<div class="badge-row"><span class="badge badge-neutral">' + esc(typeLabel) + "</span>" +
              (ev.actor === "agent" ? '<span class="badge badge-actor-agent">' + icon("bot") + "الوكيل</span>" : '<span class="badge badge-actor-user">' + icon("user") + "المستخدم</span>") +
              '<span class="tag">' + icon("calendar") + " " + esc(ev.at) + "</span></div>" +
            '<a class="entity-title" href="' + esc(UI.urlWithProject(ev.lp.link, proj.slug)) + '">' + esc(ev.lp.title) + "</a>" +
            '<p class="entity-summary">' + esc(ev.text) + "</p>" +
            '<div class="entity-meta"><span>الدليل: ' + (ev.evidence ? esc(ev.evidence) : "غير موثق") + "</span></div>" +
          "</div></li>";
        }).join("") + "</ul>";
      } else {
        html += emptyState({ compact: true, icon: "clock", title: "لا يوجد تاريخ أحداث مسجل للمشروع ده", text: "العناصر الحالية مسجلة بحالتها الحالية فقط دون سجل أحداث مؤرخ." });
      }
      html += "</div>";
      el.innerHTML = html;
    })();

    /* ----- panel: learning in this project ----- */
    (function renderLearning() {
      var el = document.getElementById("panel-learning");
      var html = '<h2 class="tab-heading">تعلمي في المشروع</h2>' +
        '<p class="tab-lead">حالة فهمك للعناصر المرتبطة بـ «' + esc(proj.name) + '». فتح الدرس أو قراءة الشرح لا يغيّر الحالة؛ التحديث بيتم عبر الوكيل مع دليل منك.</p>' +
        '<p id="proj-learning-status" role="status" aria-live="polite" class="small muted" style="margin:0 0 var(--space-3);"></p>';
      if (progress.length) {
        html += '<ul class="entity-list">' + progress.map(function (lp) {
          return '<li class="entity-row">' +
            '<div class="entity-main">' +
              '<div class="badge-row"><span class="badge badge-neutral"><span class="project-dot" style="--project-color:' + esc(color) + '" aria-hidden="true"></span>' + esc(proj.name) + "</span>" + UI.learningBadge(lp.status) + domainTags(lp.domainIds) + "</div>" +
              '<a class="entity-title" href="' + esc(UI.urlWithProject(lp.link, proj.slug)) + '">' + esc(lp.title) + "</a>" +
              (lp.status === "needs-review" && lp.reviewReason ? '<div class="callout callout-warning" style="margin:8px 0 0;padding:9px 12px;"><strong>سبب المراجعة:</strong> ' + esc(lp.reviewReason) + " — دي مش نهاية خطية؛ ممكن ترجع للمراجعة في أي وقت.</div>" : "") +
              '<p class="entity-summary"><strong>ما نفذه الوكيل:</strong> ' + esc(lp.agentAction || "غير مسجل") + "</p>" +
              '<p class="entity-summary"><strong>دليل المستخدم:</strong> ' + esc(lp.userEvidence || "غير موثق") + "</p>" +
              '<div class="entity-meta">' +
                "<span>آخر ممارسة: " + (lp.lastPracticedAt ? esc(lp.lastPracticedAt) : "غير موثقة") + "</span>" +
                "<span>آخر مراجعة: " + (lp.lastReviewedAt ? esc(lp.lastReviewedAt) : "غير موثقة") + "</span>" +
                "<span>أحداث التاريخ: " + ((lp.history || []).length || "لا يوجد تاريخ موثق") + "</span>" +
              "</div>" +
            "</div>" +
            '<div class="entity-actions">' +
              '<a class="btn btn-sm btn-primary" href="' + esc(UI.urlWithProject(lp.link, proj.slug)) + '">افتح العنصر</a>' +
              '<button type="button" class="btn btn-sm" data-copy-review="' + esc(lp.id) + '">' + icon("copy") + "نسخ طلب مراجعة الفهم</button>" +
            "</div>" +
          "</li>";
        }).join("") + "</ul>";
      } else {
        html += emptyState({
          icon: "learning",
          title: "مفيش عناصر تعلم مسجلة للمشروع ده",
          text: "سجل التعلم بيتبني من الأحداث الموثقة. لما يتوثق أول درس أو مفهوم للمشروع هيظهر هنا.",
          actions: '<a class="btn btn-sm" href="' + esc(UI.href("learning-log.html", { project: proj.slug })) + '">افتح سجل التعلم كامل</a>'
        });
      }
      el.innerHTML = html;
      el.querySelectorAll("[data-copy-review]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var lp = progress.filter(function (x) { return x.id === btn.getAttribute("data-copy-review"); })[0];
          if (!lp) return;
          UI.copyTextHonest(reviewRequestText(lp), document.getElementById("proj-learning-status"), el);
        });
      });
    })();

    /* initial tab from hash (default overview) */
    var initial = (location.hash || "").replace(/^#/, "");
    setTab(validTab[initial] ? initial : "overview", { fromHash: true });
  }

  /* ======================================================================
     GRAPH — full-height map frame with shared tools & project picker
     ====================================================================== */
  function initGraph() {
    var ordered = UI.orderedProjects();
    var slug = UI.getParam("project");
    var proj = slug ? UI.findProject(slug) : null;
    var missingSlug = slug && !proj ? slug : "";
    var wantedView = UI.getParam("view");
    UI.renderChrome("graph", proj ? proj.slug : null);

    var ctxEl = document.getElementById("graph-context");
    if (proj) {
      document.title = "خريطة المعرفة — " + proj.name + " — موسوعة المعرفة الهندسية";
      UI.setBreadcrumbs([
        { label: "الموسوعة", href: UI.href("index.html") },
        { label: proj.name, href: UI.projectUrl(proj.slug) },
        { label: "خريطة المعرفة" }
      ]);
      if (ctxEl) {
        ctxEl.innerHTML = "الخريطة مرتبطة بسياق " + projectChip(proj) + " — تقدر تبدّل المشروع من شريط الأدوات أو من جزيرة سياق المشروع فوق.";
      }
    } else {
      /* No project (or an unknown one) in the URL: never fall back silently to another project's map.
         Open the cross-project concept map with no project context, and let the toolbar picker choose one. */
      document.title = "خريطة المفاهيم — موسوعة المعرفة الهندسية";
      UI.setBreadcrumbs([
        { label: "الموسوعة", href: UI.href("index.html") },
        { label: "خريطة المفاهيم" }
      ]);
      if (ctxEl) {
        ctxEl.innerHTML = missingSlug
          ? "المشروع «" + esc(missingSlug) + "» مش موجود ضمن المشاريع المسجلة — بتشوف خريطة المفاهيم العابرة للمشاريع. اختار مشروعًا صحيحًا من القائمة فوق لعرض خريطته."
          : "مفيش مشروع محدد — بتشوف خريطة المفاهيم العابرة للمشاريع. اختار مشروعًا من القائمة فوق لعرض خريطة مشروعه، أو كمّل في خريطة المفاهيم.";
      }
    }

    var initialMode = (proj && wantedView !== "concept") ? "projectMap" : "conceptMap";
    var pickMount = document.getElementById("graph-project-mount");
    if (pickMount) {
      window.LESSelect.create(pickMount, {
        id: "graph-project-pick", label: "تبديل المشروع على الخريطة", searchable: true, pill: true,
        searchPlaceholder: "ابحث عن مشروع...", emptyText: "مفيش مشروع بالاسم ده.",
        value: proj ? proj.slug : "",
        options: (proj ? [] : [{ value: "", label: "اختار مشروعًا لعرض خريطته", description: "أو كمّل في خريطة المفاهيم العابرة للمشاريع", disabled: true }]).concat(ordered.map(function (p) {
          return {
            value: p.slug, label: p.name, color: UI.projectColor(p),
            description: (p.status === "paused" ? "متوقف مؤقتًا" : p.status === "completed" ? "مكتمل" : "نشط") + " · " + (p.joinedAt || "تاريخ الانضمام غير مسجل")
          };
        })),
        onChange: function (nextSlug) {
          if (nextSlug === (proj ? proj.slug : "")) return;
          var keepView = wantedView === "concept" ? "concept" : "";
          location.href = UI.href("graph.html", { project: nextSlug, view: keepView });
        }
      });
    }
    window.LES_GRAPH.renderKnowledgeGraph("full-graph-mount", initialMode, {
      fullHeight: true,
      projectSlug: proj ? proj.slug : null
    });
  }

  /* ======================================================================
     LESSON — context-derived breadcrumbs, why-it-matters, SVG flow from
     lesson.flow, depth switch, derived next steps, honest review copy
     ====================================================================== */
  function svgTextLines(text, maxChars) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [], cur = "";
    words.forEach(function (w) {
      if (!cur) cur = w;
      else if ((cur + " " + w).length <= maxChars) cur += " " + w;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines.slice(0, 2);
  }
  /* Flow diagram derived from lesson.flow. Two orientations of the SAME data:
     - horizontal (RTL, right → left) on wide screens;
     - vertical (top → bottom) on narrow screens so labels stay readable and nothing overflows at 320px. */
  function lessonFlowFigure(lesson, vertical) {
    var flow = lesson.flow || [];
    if (!flow.length) return "";
    var n = flow.length;
    var tones = {
      accent: { stroke: "#9a4e2a", fill: "#fffdf9" },
      teal: { stroke: "#2b615e", fill: "#e2eeed" },
      neutral: { stroke: "#8a8172", fill: "#ece6da" }
    };
    var title = (lesson.diagramSvg && lesson.diagramSvg.title) || "مخطط تدفق الدرس";
    var caption = (lesson.diagramSvg && lesson.diagramSvg.caption) || "المخطط ده مشتق من خطوات الدرس المحفوظة في بياناته.";
    var defs = '<defs><marker id="les-flow-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M0,0 L10,5 L0,10 z" fill="#8c8273"/></marker></defs>';
    var parts = [], W, H;
    if (vertical) {
      W = 300;
      var vPad = 10, vBoxW = 276, vBoxH = 64, vGap = 26, vX = (W - vBoxW) / 2, vCx = W / 2;
      H = vPad * 2 + n * vBoxH + (n - 1) * vGap;
      flow.forEach(function (step, i) {
        var y = vPad + i * (vBoxH + vGap);
        var t = tones[step.tone] || tones.neutral;
        var lines = svgTextLines(step.label, 24);
        parts.push('<rect x="' + vX + '" y="' + y + '" width="' + vBoxW + '" height="' + vBoxH + '" rx="12" fill="' + t.fill + '" stroke="' + t.stroke + '" stroke-width="2"/>');
        var startY = step.sub ? (lines.length === 1 ? y + 27 : y + 21) : (lines.length === 1 ? y + 38 : y + 30);
        lines.forEach(function (ln, li) {
          parts.push('<text x="' + vCx + '" y="' + (startY + li * 16) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#24211d" direction="rtl" unicode-bidi="plaintext">' + esc(ln) + "</text>");
        });
        if (step.sub) {
          parts.push('<text x="' + vCx + '" y="' + (y + vBoxH - 10) + '" text-anchor="middle" font-size="10.5" fill="#675f54"><tspan direction="rtl" unicode-bidi="plaintext">' + esc(step.sub) + "</tspan></text>");
        }
        if (i < n - 1) {
          parts.push('<line x1="' + vCx + '" y1="' + (y + vBoxH + 2) + '" x2="' + vCx + '" y2="' + (y + vBoxH + vGap - 3) + '" stroke="#8c8273" stroke-width="2" marker-end="url(#les-flow-arrow)"/>');
        }
      });
    } else {
      var boxW = 138, gap = 34, padX = 14, boxH = 76, y = 28;
      W = padX * 2 + n * boxW + (n - 1) * gap;
      H = 150;
      flow.forEach(function (step, i) {
        var x = W - padX - boxW - i * (boxW + gap);
        var cx = x + boxW / 2;
        var t = tones[step.tone] || tones.neutral;
        var lines = svgTextLines(step.label, 17);
        parts.push('<rect x="' + x + '" y="' + y + '" width="' + boxW + '" height="' + boxH + '" rx="12" fill="' + t.fill + '" stroke="' + t.stroke + '" stroke-width="2"/>');
        var startY = lines.length === 1 ? 62 : 54;
        lines.forEach(function (ln, li) {
          parts.push('<text x="' + cx + '" y="' + (startY + li * 17) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#24211d" direction="rtl" unicode-bidi="plaintext">' + esc(ln) + "</text>");
        });
        if (step.sub) {
          parts.push('<text x="' + cx + '" y="' + (y + boxH - 12) + '" text-anchor="middle" font-size="10.5" fill="#675f54"><tspan direction="rtl" unicode-bidi="plaintext">' + esc(step.sub) + "</tspan></text>");
        }
        if (i < n - 1) {
          var nextX = W - padX - boxW - (i + 1) * (boxW + gap);
          parts.push('<line x1="' + (x - 4) + '" y1="' + (y + boxH / 2) + '" x2="' + (nextX + boxW + 10) + '" y2="' + (y + boxH / 2) + '" stroke="#8c8273" stroke-width="2" marker-end="url(#les-flow-arrow)"/>');
        }
      });
    }
    return '<figure class="lesson-flow" id="lesson-flow" data-orient="' + (vertical ? "v" : "h") + '">' +
      "<h2>" + esc(title) + "</h2>" +
      '<p class="flow-note">مشتق من بيانات الدرس (flow) — لكل درس مخططه الخاص، مفيش مخطط ثابت لكل الدروس.</p>' +
      '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMin meet" role="img" aria-label="' + esc(title + ": " + flow.map(function (s) { return s.label; }).join(" ← ")) + '">' +
        defs + parts.join("") +
      "</svg>" +
      "<figcaption>" + esc(caption) + "</figcaption>" +
    "</figure>";
  }
  function flowIsVertical() { return window.innerWidth <= 620; }
  function resolveNextStep(step, ctxSlug) {
    var id = step.id, type = step.type;
    if (type === "decision") {
      var d = DATA.decisions.filter(function (x) { return x.id === id; })[0];
      if (d) return { href: UI.href("decision.html", { id: id, project: d.projectSlug || ctxSlug }), label: step.title || d.title, meta: "قرار هندسي", icon: "flag" };
    } else if (type === "library") {
      var c = DATA.centralLibrary.filter(function (x) { return x.id === id; })[0];
      if (c) return { href: UI.href("library.html", { project: ctxSlug, hash: "central-" + c.id.replace(/[^a-zA-Z0-9_-]/g, "-") }), label: step.title || c.title, meta: "معرفة مركزية", icon: "library" };
    } else if (type === "lesson") {
      var l = DATA.lessons.filter(function (x) { return x.id === id; })[0];
      if (l) return { href: UI.href("lesson.html", { id: id, project: l.projectSlug || ctxSlug }), label: step.title || l.title, meta: "درس تعليمي", icon: "learning" };
    } else if (type === "concept") {
      var cp = DATA.concepts.filter(function (x) { return x.id === id; })[0];
      if (cp) return { href: UI.href("concept.html", { id: id, project: cp.projectSlug || ctxSlug }), label: step.title || cp.title, meta: "مفهوم / تقنية", icon: "compass" };
    }
    return null;
  }

  function validContextSlug() {
    var p = UI.getParam("project");
    return p && UI.findProject(p) ? p : null;
  }

  function initLesson() {
    var id = UI.getParam("id");
    var lessons = DATA.lessons || [];
    var lesson = id ? lessons.filter(function (l) { return l.id === id; })[0] : null;
    var article = document.getElementById("lesson-article");
    if (!lesson) {
      var ctxSlug = validContextSlug();
      UI.renderChrome("lesson", ctxSlug);
      UI.setBreadcrumbs(ctxSlug
        ? [{ label: "الموسوعة", href: UI.href("index.html") }, { label: UI.findProject(ctxSlug).name, href: UI.projectUrl(ctxSlug) }, { label: "الدرس غير موجود" }]
        : [{ label: "الموسوعة", href: UI.href("index.html") }, { label: "الدرس غير موجود" }]);
      article.innerHTML = emptyState({
        icon: "learning",
        title: "الدرس المطلوب مش موجود",
        text: "المعرّف «" + esc(id || "") + "» مش ضمن دروس النموذج الحالي. تقدر ترجع للمشاريع أو تبحث.",
        actions: (ctxSlug ? '<a class="btn btn-primary" href="' + esc(UI.projectUrl(ctxSlug, { hash: "knowledge" })) + '">الرجوع للمشروع</a>' : '<a class="btn btn-primary" href="' + esc(UI.href("index.html", { hash: "projects-heading" })) + '">رحلة المشاريع</a>') +
          '<a class="btn" href="' + esc(UI.href("search.html", ctxSlug ? { project: ctxSlug } : {})) + '">البحث الشامل</a>'
      });
      var side0 = document.getElementById("lesson-sidebar");
      if (side0) side0.hidden = true;
      return;
    }
    var slug = lesson.projectSlug;
    var proj = UI.findProject(slug);
    var ctxUrl = { project: slug };
    UI.renderChrome("lesson", slug);
    document.title = lesson.title + " — " + (proj ? proj.name : "") + " — موسوعة المعرفة الهندسية";
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: proj ? proj.name : slug, href: UI.projectUrl(slug) },
      { label: "المعرفة والدروس", href: UI.projectUrl(slug, { hash: "knowledge" }) },
      { label: "درس تعليمي" }
    ]);

    var qv = lesson.quickView || {}, pv = lesson.practicalView || {}, dv = lesson.deepView || {};
    var lr = UI.learningResolution(lesson.id, slug);
    var lpList = DATA.learningProgress || [];
    var lpPrimary = lr.record || lpList.filter(function (x) { return x.projectSlug === slug && (x.history || []).length && linkHasEntity(x.link, lesson.id); })[0] || null;
    var lpAll = lpList.filter(function (x) { return x.conceptId === lesson.id || linkHasEntity(x.link, lesson.id); });

    /* related entities derived from data */
    var relConcepts = (DATA.concepts || []).filter(function (c) { return (c.relatedLessons || []).indexOf(lesson.id) !== -1; });
    var relDecisionIds = [];
    relConcepts.forEach(function (c) { if (c.decisionId && relDecisionIds.indexOf(c.decisionId) === -1) relDecisionIds.push(c.decisionId); });
    var relCentral = (DATA.centralLibrary || []).filter(function (c) { return linkHasEntity(c.link, lesson.id); });
    var nextSteps = (dv.nextSteps || []).map(function (s) { return resolveNextStep(s, slug); }).filter(Boolean);

    /* ----- article ----- */
    var html = '<div class="eyebrow">' + UI.confidenceBadge(lesson.confidence) + UI.learningBadge(lr.status) + domainTags(lesson.domainIds) + "</div>" +
      '<h1 id="lesson-title">' + esc(lesson.title) + "</h1>" +
      '<p class="lesson-meta-line"><bdi class="ltr-inline">' + esc(lesson.englishTerm || "") + "</bdi></p>" +
      '<p id="lesson-summary" style="font-size:1.08rem;">' + esc(lesson.summary) + "</p>";

    if (lesson.whyItMatters) {
      html += '<div class="lesson-why">' + icon("compass", "ico-lg") + '<div><h2>ليه احتجنا نفهم ده؟</h2><p>' + esc(lesson.whyItMatters) + "</p></div></div>";
    }
    if (lesson.prerequisites && lesson.prerequisites.length) {
      html += '<div class="prereq-box"><span class="prereq-label">متطلبات سابقة مقترحة</span>' +
        lesson.prerequisites.map(function (p) {
          var target = p.id.indexOf("lesson:") === 0 ? "lesson.html" : "concept.html";
          var exists = DATA.concepts.some(function (c) { return c.id === p.id; }) || DATA.lessons.some(function (l) { return l.id === p.id; });
          var href = exists ? UI.href(target, { id: p.id, project: slug }) : UI.href("search.html", { q: p.title, project: slug });
          return '<a class="badge badge-neutral" style="text-decoration:none;" href="' + esc(href) + '">' + icon("link") + esc(p.title) + "</a>";
        }).join(" ") + "</div>";
    }
    html += '<div class="depth-bar"><strong>مستوى الشرح:</strong>' +
      '<div class="segmented" role="group" aria-label="مستوى عمق الشرح">' +
        '<button type="button" data-depth="quick" aria-pressed="false">نظرة سريعة</button>' +
        '<button type="button" data-depth="practical" aria-pressed="true">فهم عملي</button>' +
        '<button type="button" data-depth="deep" aria-pressed="false">تعمق هندسي</button>' +
      "</div></div>";

    /* quick view */
    var quickHtml = "";
    if (qv.simpleDefinition) quickHtml += "<h2>التعريف البسيط</h2><p>" + esc(qv.simpleDefinition) + "</p>";
    if (qv.problemSolved) quickHtml += "<h2>المشكلة اللي بيحلها</h2><p>" + esc(qv.problemSolved) + "</p>";
    if (qv.prerequisitesNote) quickHtml += '<div class="callout callout-teal"><div class="callout-title">' + icon("info") + 'قبل ما تبدأ</div><p style="margin:0;">' + esc(qv.prerequisitesNote) + "</p></div>";
    html += '<section id="sec-quick">' + (quickHtml || '<p class="muted">لسه مفيش شرح سريع موثق للدرس ده.</p>') + "</section>";

    /* flow diagram from data (horizontal on wide screens, vertical on narrow ones) */
    var flowVertical = flowIsVertical();
    html += lessonFlowFigure(lesson, flowVertical);

    /* practical view */
    var pracHtml = "";
    if (pv.whenToUse && pv.whenToUse.length) pracHtml += "<h2>متى نستخدمه؟</h2><ul>" + pv.whenToUse.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (pv.whenNotToUse && pv.whenNotToUse.length) pracHtml += "<h2>متى لا نستخدمه؟</h2><ul>" + pv.whenNotToUse.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (pv.simpleExample) pracHtml += '<section class="section-card"><h2>مثال مبسط</h2><p>' + esc(pv.simpleExample.caption) + "</p><pre><code>" + esc(pv.simpleExample.code) + "</code></pre></section>";
    if (pv.projectExample) pracHtml += '<section class="section-card"><h2>مثال مرتبط بالمشروع</h2><p>' + esc(pv.projectExample.caption) + "</p><pre><code>" + esc(pv.projectExample.code) + "</code></pre></section>";
    if (lesson.comparison) {
      pracHtml += '<h2>مقارنة تعليمية</h2><div class="table-wrap"><table><thead><tr><th>' + esc(lesson.comparison.leftTitle) + "</th><th>" + esc(lesson.comparison.rightTitle) + "</th></tr></thead><tbody><tr><td><ul>" +
        lesson.comparison.leftPoints.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></td><td><ul>" +
        lesson.comparison.rightPoints.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></td></tr></tbody></table></div>";
    }
    if (pv.agentChecklist && pv.agentChecklist.length) {
      pracHtml += '<div class="callout"><div class="callout-title" style="justify-content:space-between;flex-wrap:wrap;">' +
        '<span style="display:inline-flex;align-items:center;gap:7px;">' + icon("bot") + 'قائمة توجيه الـ Agent</span>' +
        '<button type="button" class="btn btn-sm" id="copy-checklist-btn">' + icon("copy") + "نسخ القائمة للـ Agent</button></div>" +
        "<ol>" + pv.agentChecklist.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" +
        '<p id="copy-checklist-status" role="status" aria-live="polite" class="small muted" style="margin:6px 0 0;"></p></div>';
    }
    html += '<section id="sec-practical">' + pracHtml + "</section>";

    /* deep view */
    var deepHtml = "";
    if (dv.howItWorks) deepHtml += "<h2>كيف يعمل من الداخل؟</h2><p>" + esc(dv.howItWorks) + "</p>";
    if (dv.components && dv.components.length) deepHtml += "<h2>مكوناته الأساسية</h2><ul>" + dv.components.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (dv.commonMistakes && dv.commonMistakes.length) deepHtml += '<div class="callout callout-warning"><div class="callout-title">' + icon("alert") + 'أخطاء شائعة</div><ul style="margin:0;">' + dv.commonMistakes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
    if (dv.securityNotes && dv.securityNotes.length) deepHtml += '<h2>الجوانب الأمنية</h2><ul>' + dv.securityNotes.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    if (dv.alternatives) deepHtml += "<h2>البدائل والمفاضلات</h2><p>" + esc(dv.alternatives) + "</p>";
    if (dv.verification) deepHtml += "<h2>كيف تتحقق من التنفيذ؟</h2><p>" + esc(dv.verification) + "</p>";
    html += '<section id="sec-deep">' + deepHtml + "</section>";

    /* next step, derived */
    if (nextSteps.length) {
      html += '<section class="tab-section" aria-labelledby="next-step-heading"><h2 id="next-step-heading">الخطوة التالية</h2><div class="step-next">' +
        nextSteps.map(function (s) {
          return '<a href="' + esc(s.href) + '">' + icon(s.icon) + "<span>" + esc(s.label) + '<small class="muted" style="display:block;font-weight:600;">' + esc(s.meta) + "</small></span></a>";
        }).join("") + "</div></section>";
    }

    /* reflection */
    if (lesson.reflection) {
      html += '<section class="callout callout-teal" id="reflection-box">' +
        '<div class="callout-title">' + icon("sparkle") + "سؤال تأمل ذاتي (اختياري)</div>" +
        '<p id="reflection-q">' + esc(lesson.reflection.question) + "</p>" +
        '<button type="button" class="btn btn-sm" id="toggle-answer-btn" aria-expanded="false" aria-controls="reflection-a-wrap">عرض الإجابة النموذجية</button>' +
        '<div id="reflection-a-wrap" hidden style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(43,97,94,0.2);">' +
          '<p id="reflection-a" style="margin:0;">' + esc(lesson.reflection.modelAnswer) + "</p>" +
          '<p class="reflection-note">الإجابة النموذجية دي للمساعدة على التأمل فقط، ومش دليل إتقان — الدليل هو شرحك أنت.</p>' +
        "</div>" +
      "</section>";
    }

    /* evidence & limitations */
    var EV_LABEL = { "source-file": "ملف مصدر", "official-documentation": "توثيق رسمي", "user-statement": "بيان المستخدم", "test-output": "مخرجات اختبار" };
    html += '<section class="panel" id="lesson-evidence-sec" style="margin-top:var(--space-6);">' +
      "<h2 style=\"margin-top:0;\">الأدلة وحدود الصلاحية</h2>" +
      '<ul id="lesson-evidence">' + ((lesson.evidence || []).length ? lesson.evidence.map(function (e) {
        return "<li><strong>" + esc(EV_LABEL[e.type] || e.type) + ':</strong> <bdi class="ltr-inline">' + esc(e.ref) + "</bdi></li>";
      }).join("") : '<li class="muted">لا توجد أدلة مسجلة.</li>') + "</ul>" +
      "<h3>القيود والمحاذير</h3>" +
      '<ul id="lesson-limits">' + ((lesson.limitations || []).length ? lesson.limitations.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") : '<li class="muted">لا توجد قيود مسجلة.</li>') + "</ul>" +
    "</section>";

    article.innerHTML = html;

    /* ----- sidebar ----- */
    var side = document.getElementById("lesson-sidebar");
    var stateBadge = lpPrimary ? UI.learningBadge(lpPrimary.status) : UI.learningBadge("na");
    var otherLps = lpAll.filter(function (x) { return !lpPrimary || x.id !== lpPrimary.id; });
    side.innerHTML =
      "<h3>تقدم التعلّم الصادق</h3>" +
      '<div class="tag-row" style="margin-block-end:8px;">' + stateBadge + "</div>" +
      '<p class="small" style="margin-bottom:10px;">' + (lpPrimary && lpPrimary.status === "needs-review" && lpPrimary.reviewReason
        ? "سبب المراجعة: " + esc(lpPrimary.reviewReason)
        : "فتح الدرس لا يثبت الإتقان تلقائيًا. لتحديث سجلك الرسمي، انسخ الطلب للـ Agent مع شرحك ودليلك.") + "</p>" +
      '<button type="button" class="btn btn-primary btn-sm" id="copy-review-req-btn" style="width:100%;">' + icon("copy") + "نسخ طلب مراجعة الفهم للـ Agent</button>" +
      '<p id="copy-review-status" role="status" aria-live="polite" class="small muted" style="margin:8px 0 0;"></p>' +
      (otherLps.length ? '<div class="reflection-note">عناصر تانية مرتبطة بنفس الدرس: ' + otherLps.map(function (x) {
        return esc(x.title) + " " + UI.learningBadge(x.status);
      }).join(" · ") + "</div>" : "") +
      '<h3>فهرس الدرس</h3>' +
      '<ul class="sidebar-list" id="lesson-toc">' +
        '<li><a href="#sec-quick" data-toc="quick">' + icon("bookmark") + "أساسيات سريعة</a></li>" +
        '<li><a href="#lesson-flow" data-toc="flow">' + icon("branch") + "مخطط تدفق الدرس</a></li>" +
        '<li><a href="#sec-practical" data-toc="practical">' + icon("flask") + "فهم عملي وأمثلة</a></li>" +
        '<li><a href="#sec-deep" data-toc="deep">' + icon("layers") + "تعمق هندسي</a></li>" +
        '<li><a href="#lesson-evidence-sec" data-toc="evidence">' + icon("shield") + "الأدلة والقيود</a></li>" +
      "</ul>" +
      "<h3>الروابط المرتبطة</h3>" +
      '<ul class="sidebar-list">' +
        "<li><a href=\"" + esc(UI.projectUrl(slug)) + "\">" + icon("folder") + "صفحة مشروع " + esc(proj ? proj.name : slug) + "</a></li>" +
        "<li><a href=\"" + esc(UI.href("graph.html", { project: slug, view: "project" })) + "\">" + icon("map") + "خريطة معرفة المشروع</a></li>" +
        (relDecisionIds.length ? relDecisionIds.map(function (did) {
          var d = DATA.decisions.filter(function (x) { return x.id === did; })[0];
          return d ? "<li><a href=\"" + esc(UI.href("decision.html", { id: did, project: d.projectSlug || slug })) + "\">" + icon("flag") + "قرار: " + esc(d.title) + "</a></li>" : "";
        }).join("") : "") +
        relConcepts.map(function (c) {
          return "<li><a href=\"" + esc(UI.href("concept.html", { id: c.id, project: c.projectSlug || slug })) + "\">" + icon("compass") + esc(c.title) + "</a></li>";
        }).join("") +
        relCentral.map(function (c) {
          return "<li><a href=\"" + esc(UI.href("library.html", { project: slug, hash: "central-" + c.id.replace(/[^a-zA-Z0-9_-]/g, "-") })) + "\">" + icon("library") + esc(c.title) + "</a></li>";
        }).join("") +
        "<li><a href=\"" + esc(UI.href("learning-log.html", { project: slug })) + "\">" + icon("learning") + "سجل التعلّم في المشروع</a></li>" +
        "<li><a href=\"" + esc(UI.href("library.html", { project: slug })) + "\">" + icon("library") + "المكتبة المركزية المرتبطة</a></li>" +
      "</ul>";

    /* ----- interactions ----- */
    var depthBtns = Array.prototype.slice.call(article.querySelectorAll("[data-depth]"));
    var secPractical = document.getElementById("sec-practical");
    var secDeep = document.getElementById("sec-deep");
    function setDepth(level) {
      depthBtns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-depth") === level)); });
      secPractical.hidden = level === "quick";
      secDeep.hidden = level !== "deep";
    }
    depthBtns.forEach(function (btn) { btn.addEventListener("click", function () { setDepth(btn.getAttribute("data-depth")); }); });
    setDepth("practical");

    document.querySelectorAll("#lesson-toc a[data-toc]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var key = a.getAttribute("data-toc");
        if (key === "quick") setDepth("practical");
        else if (key === "practical") setDepth("practical");
        else if (key === "deep") setDepth("deep");
        var target = key === "flow" ? document.getElementById("lesson-flow") :
          key === "evidence" ? document.getElementById("lesson-evidence-sec") :
          document.getElementById(key === "quick" ? "sec-quick" : key === "practical" ? "sec-practical" : "sec-deep");
        if (target) target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      });
    });

    var toggleBtn = document.getElementById("toggle-answer-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        var wrap = document.getElementById("reflection-a-wrap");
        var willShow = wrap.hidden;
        wrap.hidden = !willShow;
        toggleBtn.setAttribute("aria-expanded", String(willShow));
        toggleBtn.textContent = willShow ? "إخفاء الإجابة النموذجية" : "عرض الإجابة النموذجية";
      });
    }
    var copyReqBtn = document.getElementById("copy-review-req-btn");
    if (copyReqBtn) {
      copyReqBtn.addEventListener("click", function () {
        var lp = lpPrimary || { title: lesson.title, conceptId: lesson.id };
        UI.copyTextHonest(reviewRequestText(lp), document.getElementById("copy-review-status"), side);
      });
    }
    var clBtn = document.getElementById("copy-checklist-btn");
    if (clBtn && pv.agentChecklist) {
      clBtn.addEventListener("click", function () {
        UI.copyTextHonest(pv.agentChecklist.map(function (x, i) { return (i + 1) + ". " + x; }).join("\n"), document.getElementById("copy-checklist-status"));
      });
    }

    /* Keep the data-derived flow diagram readable when the viewport crosses the narrow breakpoint:
       the same steps switch between the horizontal (RTL) and vertical (top → bottom) layouts. */
    window.addEventListener("resize", function () {
      if (flowIsVertical() === flowVertical) return;
      var oldFig = document.getElementById("lesson-flow");
      if (!oldFig) return;
      flowVertical = !flowVertical;
      var tmp = document.createElement("div");
      tmp.innerHTML = lessonFlowFigure(lesson, flowVertical);
      if (tmp.firstChild) oldFig.parentNode.replaceChild(tmp.firstChild, oldFig);
    });
  }

  /* ======================================================================
     CONCEPT — project-contextual content + derived sidebar
     ====================================================================== */
  function initConcept() {
    var id = UI.getParam("id");
    var concepts = DATA.concepts || [];
    var c = id ? concepts.filter(function (x) { return x.id === id; })[0] : null;
    var article = document.getElementById("concept-article");
    if (!c) {
      var ctxSlug = validContextSlug();
      UI.renderChrome("concept", ctxSlug);
      UI.setBreadcrumbs(ctxSlug
        ? [{ label: "الموسوعة", href: UI.href("index.html") }, { label: UI.findProject(ctxSlug).name, href: UI.projectUrl(ctxSlug) }, { label: "المفهوم غير موجود" }]
        : [{ label: "الموسوعة", href: UI.href("index.html") }, { label: "المفهوم غير موجود" }]);
      article.innerHTML = emptyState({
        icon: "compass",
        title: "المفهوم أو التقنية المطلوبة مش موجودة",
        text: "المعرّف «" + esc(id || "") + "» مش ضمن مفاهيم النموذج الحالي.",
        actions: (ctxSlug ? '<a class="btn btn-primary" href="' + esc(UI.projectUrl(ctxSlug, { hash: "knowledge" })) + '">الرجوع للمشروع</a>' : '<a class="btn btn-primary" href="' + esc(UI.href("index.html", { hash: "projects-heading" })) + '">رحلة المشاريع</a>') +
          '<a class="btn" href="' + esc(UI.href("search.html", ctxSlug ? { project: ctxSlug } : {})) + '">البحث الشامل</a>'
      });
      var s0 = document.getElementById("concept-sidebar");
      if (s0) s0.hidden = true;
      return;
    }
    var slug = c.projectSlug;
    var proj = UI.findProject(slug);
    UI.renderChrome("concept", slug);
    document.title = c.title + " — " + (proj ? proj.name : "") + " — موسوعة المعرفة الهندسية";
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: proj ? proj.name : slug, href: UI.projectUrl(slug) },
      { label: "المعرفة والدروس", href: UI.projectUrl(slug, { hash: "knowledge" }) },
      { label: "مفهوم أو تقنية" }
    ]);

    var cLearn = UI.learningResolution(c.id, slug);
    article.innerHTML =
      '<div class="eyebrow"><span class="badge badge-neutral">' + icon("compass") + esc(c.kind || "مفهوم") + "</span>" + UI.confidenceBadge(c.confidence) + UI.learningBadge(cLearn.status) + domainTags(c.domainIds) + "</div>" +
      "<h1>" + esc(c.title) + "</h1>" +
      '<p class="lesson-meta-line"><bdi class="ltr-inline">' + esc(c.englishTerm || "") + "</bdi></p>" +
      '<div class="callout"><div class="callout-title">' + icon("folder") + "الدور في مشروع " + esc(proj ? proj.name : slug) + '</div><p style="margin:0;">' + esc(c.roleInProject) + "</p></div>" +
      "<h2>التعريف البسيط</h2><p>" + esc(c.definition) + "</p>" +
      "<h2>المشكلة اللي بيحلها</h2><p>" + esc(c.problemSolved) + "</p>" +
      "<h2>النموذج الذهني (Mental Model)</h2><p>" + esc(c.mentalModel) + "</p>" +
      "<h2>متى نستخدمه؟</h2><ul>" + (c.whenToUse || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      "<h2>متى لا نستخدمه؟</h2><ul>" + (c.whenNotToUse || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      "<h2>القيود والمحاذير</h2><ul>" + (c.constraints || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      "<h2>البدائل</h2><ul>" + (c.alternatives || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";

    var side = document.getElementById("concept-sidebar");
    var adrWrap = document.getElementById("concept-adr-link");
    if (c.decisionId) {
      var d = DATA.decisions.filter(function (x) { return x.id === c.decisionId; })[0];
      adrWrap.innerHTML = d
        ? '<a class="btn btn-sm" href="' + esc(UI.href("decision.html", { id: c.decisionId, project: d.projectSlug || slug })) + '">' + icon("flag") + esc(d.title) + "</a>"
        : '<span class="badge badge-warning">القرار المرتبط مش موجود في البيانات.</span>';
    } else {
      adrWrap.innerHTML = '<span class="badge badge-warning">' + icon("alert") + "لا يوجد قرار هندسي معتمد بعد لهذا المفهوم</span>";
    }
    var lessonsWrap = document.getElementById("concept-lessons");
    lessonsWrap.innerHTML = (c.relatedLessons || []).map(function (lid) {
      var l = DATA.lessons.filter(function (x) { return x.id === lid; })[0];
      return l ? '<li><a href="' + esc(UI.href("lesson.html", { id: l.id, project: l.projectSlug || slug })) + '">' + icon("learning") + esc(l.title) + "</a></li>" : "";
    }).join("") || '<li class="muted small">لا توجد دروس مرتبطة مسجلة.</li>';
    var relCentral = DATA.centralLibrary.filter(function (x) {
      return (x.domainIds || []).some(function (d2) { return (c.domainIds || []).indexOf(d2) !== -1; });
    });
    var centralWrap = document.getElementById("concept-central");
    if (centralWrap) {
      centralWrap.innerHTML = relCentral.length ? relCentral.map(function (x) {
        return '<li><a href="' + esc(UI.href("library.html", { project: slug, hash: "central-" + x.id.replace(/[^a-zA-Z0-9_-]/g, "-") })) + '">' + icon("library") + esc(x.title) + "</a></li>";
      }).join("") : '<li class="muted small">لا توجد عناصر مركزية مرتبطة بنفس المجال.</li>';
    }
    var quickWrap = document.getElementById("concept-quick-links");
    if (quickWrap) {
      quickWrap.innerHTML =
        '<li><a href="' + esc(UI.projectUrl(slug)) + '">' + icon("folder") + "صفحة المشروع</a></li>" +
        '<li><a href="' + esc(UI.href("graph.html", { project: slug, view: "project" })) + '">' + icon("map") + "خريطة معرفة المشروع</a></li>" +
        '<li><a href="' + esc(UI.href("learning-log.html", { project: slug })) + '">' + icon("learning") + "سجل التعلّم</a></li>";
    }
  }

  /* ======================================================================
     DECISION — project-contextual ADR page with derived related links
     ====================================================================== */
  function initDecision() {
    var id = UI.getParam("id");
    var decisions = DATA.decisions || [];
    var d = id ? decisions.filter(function (x) { return x.id === id; })[0] : null;
    var article = document.getElementById("decision-article");
    if (!d) {
      var ctxSlug = validContextSlug();
      UI.renderChrome("decision", ctxSlug);
      UI.setBreadcrumbs(ctxSlug
        ? [{ label: "الموسوعة", href: UI.href("index.html") }, { label: UI.findProject(ctxSlug).name, href: UI.projectUrl(ctxSlug) }, { label: "القرار غير موجود" }]
        : [{ label: "الموسوعة", href: UI.href("index.html") }, { label: "القرار غير موجود" }]);
      article.innerHTML = emptyState({
        icon: "flag",
        title: "القرار الهندسي المطلوب مش موجود",
        text: "المعرّف «" + esc(id || "") + "» مش ضمن القرارات المسجلة في النموذج الحالي.",
        actions: (ctxSlug ? '<a class="btn btn-primary" href="' + esc(UI.projectUrl(ctxSlug, { hash: "decisions" })) + '">الرجوع لقرارات المشروع</a>' : '<a class="btn btn-primary" href="' + esc(UI.href("index.html", { hash: "projects-heading" })) + '">رحلة المشاريع</a>') +
          '<a class="btn" href="' + esc(UI.href("search.html", ctxSlug ? { project: ctxSlug } : {})) + '">البحث الشامل</a>'
      });
      return;
    }
    var slug = d.projectSlug;
    var proj = UI.findProject(slug);
    UI.renderChrome("decision", slug);
    document.title = d.title + " — " + (proj ? proj.name : "") + " — موسوعة المعرفة الهندسية";
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: proj ? proj.name : slug, href: UI.projectUrl(slug) },
      { label: "القرارات والتجارب", href: UI.projectUrl(slug, { hash: "decisions" }) },
      { label: "قرار هندسي" }
    ]);

    var conf = UI.decisionConfidence(d);
    var relConcepts = (DATA.concepts || []).filter(function (c) { return c.decisionId === d.id; });
    var relLessons = (DATA.lessons || []).filter(function (l) {
      return relConcepts.some(function (c) { return (c.relatedLessons || []).indexOf(l.id) !== -1; });
    });
    var html =
      '<div class="eyebrow">' +
        UI.decisionStatusBadge(d) +
        UI.confidenceBadge(conf) +
        '<span class="badge badge-neutral">' + icon("swap") + (d.reversible ? "قابل للتراجع" : "صعب التراجع") + "</span>" +
        '<span class="tag">' + icon("calendar") + " " + esc(d.date || "غير مؤرخ") + "</span>" +
        domainTags(d.domainIds) +
      "</div>" +
      "<h1>" + esc(d.title) + "</h1>" +
      "<p class=\"lesson-meta-line\">" + projectChip(proj) + "</p>" +
      "<h2>السياق والمشكلة</h2><p>" + esc(d.context) + "</p>" +
      "<h2>القيود</h2><ul>" + (d.constraints || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<h2>مقارنة البدائل</h2><div class="table-wrap"><table><thead><tr><th>الخيار</th><th>المزايا</th><th>العيوب</th></tr></thead><tbody>' +
        (d.alternatives || []).map(function (a) {
          return "<tr><td><strong>" + esc(a.option) + "</strong>" + (a.option === d.chosenOption ? ' <span class="badge badge-verified">' + icon("check") + "المختار</span>" : "") + "</td><td>" + esc(a.pros) + "</td><td>" + esc(a.cons) + "</td></tr>";
        }).join("") +
      "</tbody></table></div>" +
      '<div class="callout"><div class="callout-title">القرار المختار: ' + esc(d.chosenOption) + '</div><p style="margin:0;">' + esc(d.rationale) + "</p></div>" +
      "<h2>المفاضلات (Trade-offs)</h2><p>" + esc(d.tradeOffs) + "</p>" +
      "<h2>المخاطر والتخفيف</h2><p><strong>المخاطر:</strong> " + esc(d.risks) + " — <strong>التخفيف:</strong> " + esc(d.mitigations) + "</p>" +
      "<h2>التحقق والنتائج</h2><p><strong>خطة التحقق:</strong> " + esc(d.verificationPlan) + "</p>" +
      '<div class="split-2">' +
        '<div class="panel"><h3 style="margin-top:0;">النتيجة المرصودة فعليًا</h3><p style="margin:0;">' + esc(d.observedOutcome) + "</p></div>" +
        '<div class="panel"><h3 style="margin-top:0;">النتيجة المتوقعة</h3><p style="margin:0;">' + esc(d.expectedOutcome) + "</p></div>" +
      "</div>" +
      "<h2>شروط إعادة النظر في القرار</h2><ul>" + (d.revisitTriggers || []).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '<section class="section-card" aria-labelledby="adr-related-heading"><h2 id="adr-related-heading" style="margin-top:0;">الروابط المرتبطة</h2>' +
        '<p class="section-kicker">روابط مشتقة من القرار ومفاهيمه المرتبطة داخل نفس سياق المشروع.</p>' +
        '<ul class="sidebar-list" style="margin-top:10px;">' +
          "<li><a href=\"" + esc(UI.projectUrl(slug)) + "\">" + icon("folder") + "صفحة مشروع " + esc(proj ? proj.name : slug) + "</a></li>" +
          relConcepts.map(function (c) {
            return "<li><a href=\"" + esc(UI.href("concept.html", { id: c.id, project: c.projectSlug || slug })) + "\">" + icon("compass") + "مفهوم: " + esc(c.title) + "</a></li>";
          }).join("") +
          relLessons.map(function (l) {
            return "<li><a href=\"" + esc(UI.href("lesson.html", { id: l.id, project: l.projectSlug || slug })) + "\">" + icon("learning") + "درس: " + esc(l.title) + "</a></li>";
          }).join("") +
          "<li><a href=\"" + esc(UI.href("graph.html", { project: slug, view: "project" })) + "\">" + icon("map") + "موقعه على خريطة المشروع</a></li>" +
          "<li><a href=\"" + esc(UI.href("learning-log.html", { project: slug })) + "\">" + icon("learning") + "سجل التعلّم في المشروع</a></li>" +
        "</ul>" +
      "</section>";
    article.innerHTML = html;
  }

  /* ======================================================================
     LIBRARY — schematic organization: domains → approved knowledge vs
     promotion candidates → relations & reuse restrictions → project scope
     ====================================================================== */
  function initLibrary() {
    var ctxParam = UI.getParam("project");
    var ctxProj = ctxParam ? UI.findProject(ctxParam) : null;
    var projects = UI.orderedProjects();
    var domains = DATA.domains || [];
    var items = DATA.centralLibrary || [];
    var state = {
      project: ctxProj ? ctxProj.slug : "all",
      domain: UI.getParam("domain") || "all"
    };
    if (!domains.some(function (d) { return d.id === state.domain; })) state.domain = "all";

    UI.renderChrome("library", state.project === "all" ? null : state.project);
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: "المكتبة المركزية" }
    ]);

    var scopeMount = document.getElementById("library-scope-mount");
    var scopeNote = document.getElementById("library-scope-note");
    var grid = document.getElementById("library-domain-grid");
    var formsEl = document.getElementById("library-forms");
    var approvedEl = document.getElementById("library-approved");
    var candidatesEl = document.getElementById("library-candidates");
    var approvedCount = document.getElementById("library-approved-count");
    var candidatesCount = document.getElementById("library-candidates-count");
    var statusEl = document.getElementById("lib-copy-status");
    var wrapEl = document.getElementById("lib-copy-wrap");

    var scopeSel = window.LESSelect.create(scopeMount, {
      id: "library-scope", label: "ارتباط المكتبة بمشروع", searchable: true,
      searchPlaceholder: "ابحث عن مشروع...", emptyText: "مفيش مشروع بالاسم ده.",
      value: state.project,
      options: [{ value: "all", label: "كل المشاريع — المكتبة كاملة", description: "كل المعرفة المعممة" }].concat(projects.map(function (p) {
        return {
          value: p.slug, label: p.name, color: UI.projectColor(p),
          description: (p.status === "paused" ? "متوقف مؤقتًا" : p.status === "completed" ? "مكتمل" : "نشط") + " · " + (p.joinedAt || "تاريخ الانضمام غير مسجل")
        };
      })),
      onChange: function (v) { state.project = v; syncUrl(); paint(); }
    });

    function relationToProject(item, slug) {
      var p = UI.findProject(slug);
      if (!p) return null;
      if (item.sourceProject === slug) return "source";
      var overlap = (item.domainIds || []).some(function (d) { return (p.domainIds || []).indexOf(d) !== -1; });
      return overlap ? "domain" : null;
    }
    function matches(item) {
      if (state.domain !== "all" && (item.domainIds || []).indexOf(state.domain) === -1) return false;
      if (state.project !== "all" && !relationToProject(item, state.project)) return false;
      return true;
    }
    function syncUrl() {
      var qs = new URLSearchParams();
      if (state.project !== "all") qs.set("project", state.project);
      if (state.domain !== "all") qs.set("domain", state.domain);
      if (UI.isStress()) qs.set("stress", "20");
      var s = qs.toString();
      safeReplaceUrl("library.html" + (s ? "?" + s : ""));
      UI.renderChrome("library", state.project === "all" ? null : state.project);
    }

    function rowHtml(item) {
      var safeId = "central-" + item.id.replace(/[^a-zA-Z0-9_-]/g, "-");
      var approved = item.reviewStatus === "approved";
      var srcProj = UI.findProject(item.sourceProject);
      var openHref = UI.urlWithProject(item.link, item.sourceProject);
      var related = items.filter(function (x) {
        return x.id !== item.id && (x.domainIds || []).some(function (d) { return (item.domainIds || []).indexOf(d) !== -1; });
      });
      var relHtml = related.length ? '<div class="central-rel"><strong>' + icon("link") + " موضوعات قريبة:</strong> " + related.map(function (x) {
        var shared = (x.domainIds || []).filter(function (d) { return (item.domainIds || []).indexOf(d) !== -1; });
        var short = x.title.length > 40 ? x.title.slice(0, 38) + "…" : x.title;
        return '<button type="button" class="tag" data-rel-domain="' + esc(shared[0] || "all") + '" title="' + esc(x.title) + '">' + esc(short) + " · " + esc(UI.domainLabel(shared[0])) + "</button>";
      }).join(" ") + "</div>" : "";
      var scopeTag = "";
      if (state.project !== "all") {
        var rel = relationToProject(item, state.project);
        scopeTag = rel === "source"
          ? '<span class="badge badge-project">' + icon("folder") + "من المشروع نفسه</span>"
          : '<span class="badge badge-project">' + icon("link") + "مرتبط بمجال من مجالات المشروع</span>";
      }
      return '<li class="entity-row" id="' + safeId + '">' +
        '<div class="entity-main">' +
          '<div class="badge-row">' +
            (approved ? '<span class="badge badge-verified">' + icon("shield") + "معتمد في المكتبة المركزية</span>" : '<span class="badge badge-warning">' + icon("flask") + "مرشح ترقية — ينتظر الاعتماد</span>") +
            UI.confidenceBadge(item.confidence) + domainTags(item.domainIds) + scopeTag +
          "</div>" +
          '<a class="entity-title" href="' + esc(openHref) + '">' + esc(item.title) + "</a>" +
          '<p class="entity-summary">' + esc(item.summary) + "</p>" +
          '<div class="entity-meta"><span><strong>سبب التعميم وإعادة الاستخدام:</strong> ' + esc(item.reuseRationale || "غير مسجل") + "</span></div>" +
          '<div class="entity-meta">' +
            "<span><strong>المشروع المصدر:</strong> " + (srcProj ? '<a href="' + esc(UI.projectUrl(srcProj.slug)) + '">' + esc(srcProj.name) + "</a>" : esc(item.sourceProjectName || item.sourceProject || "غير مسجل")) + "</span>" +
            "<span><strong>قيود إعادة الاستخدام:</strong> " + esc(item.reuseRestrictions || "غير مسجلة") + "</span>" +
          "</div>" +
          relHtml +
        "</div>" +
        '<div class="entity-actions">' +
          '<a class="btn btn-sm btn-primary" href="' + esc(openHref) + '">' + icon("arrowUpLeft") + "افتح الأصل</a>" +
          (srcProj ? '<a class="btn btn-sm" href="' + esc(UI.projectUrl(srcProj.slug)) + '">صفحة المصدر</a>' : "") +
          (!approved ? '<button type="button" class="btn btn-sm" data-promote="' + esc(item.id) + '">' + icon("copy") + "نسخ طلب اعتماد الترقية</button>" : "") +
        "</div>" +
      "</li>";
    }

    function paintDomains(scoped) {
      var counts = {};
      scoped.forEach(function (it) { (it.domainIds || []).forEach(function (d) { counts[d] = (counts[d] || 0) + 1; }); });
      grid.innerHTML =
        '<button type="button" class="domain-btn" data-domain="all" aria-pressed="' + String(state.domain === "all") + '">' + icon("layers") + 'كل المجالات <span class="domain-count">' + scoped.length + "</span></button>" +
        domains.map(function (d) {
          return '<button type="button" class="domain-btn" data-domain="' + esc(d.id) + '" aria-pressed="' + String(state.domain === d.id) + '">' +
            esc(d.label) + ' <span class="domain-count">' + (counts[d.id] || 0) + "</span></button>";
        }).join("");
      grid.querySelectorAll("[data-domain]").forEach(function (b) {
        b.addEventListener("click", function () { state.domain = b.getAttribute("data-domain"); syncUrl(); paint(); });
      });
    }

    function paintScopeNote() {
      if (state.project === "all") {
        scopeNote.innerHTML = "بتعرض كل عناصر المكتبة المركزية عبر المشاريع. اختر مشروعًا من القائمة عشان تشوف <strong>المعرفة العامة المرتبطة بيه</strong> مقارنة بمعرفته الخاصة.";
        return;
      }
      var p = UI.findProject(state.project);
      if (!p) return;
      scopeNote.innerHTML = "بتعرض المعرفة العامة المرتبطة بـ <strong>" + esc(p.name) + '</strong>: عناصر مصدرها المشروع نفسه، أو عناصر معممة تشترك معاه في مجال معرفي. دي معرفة <strong>عامة</strong>؛ أما معرفة المشروع <strong>الخاصة</strong> (دروسه ومفاهيمه) فمكانها ' +
        '<a href="' + esc(UI.projectUrl(p.slug, { hash: "knowledge" })) + '">تبويب «المعرفة والدروس» في صفحة المشروع</a>.';
    }

    function paint() {
      var scoped = items.filter(function (it) { return state.project === "all" || relationToProject(it, state.project); });
      paintDomains(scoped);
      paintScopeNote();
      var filtered = scoped.filter(matches);
      var approved = filtered.filter(function (x) { return x.reviewStatus === "approved"; });
      var candidates = filtered.filter(function (x) { return x.reviewStatus !== "approved"; });

      var eng = filtered.filter(function (x) { return x.category !== "technical"; }).length;
      var tech = filtered.filter(function (x) { return x.category === "technical"; }).length;
      formsEl.innerHTML = '<div class="split-2">' +
        '<div class="knowledge-form panel-soft"><h3>' + icon("learning") + 'معرفة هندسية معممة</h3><p class="form-note">دروس وقواعد هندسية اتجردت من تفاصيل مشروع واحد بعد التحقق من أدلتها. العدد الحالي: <strong>' + eng + "</strong> عنصر.</p></div>" +
        '<div class="knowledge-form panel-soft"><h3>' + icon("flask") + 'أنماط ومسودات تقنية</h3><p class="form-note">مسودات وأنماط تقنية لسه محتاجة دليل أو تجربة إضافية قبل الاعتماد. العدد الحالي: <strong>' + tech + "</strong> عنصر.</p></div>" +
      "</div>";

      approvedCount.textContent = approved.length + " عنصر";
      candidatesCount.textContent = candidates.length + " عنصر";

      approvedEl.innerHTML = approved.length
        ? '<ul class="entity-list">' + approved.map(rowHtml).join("") + "</ul>"
        : emptyState({
            compact: true, icon: "shield", title: "مفيش معرفة معتمدة ضمن التصفية دي",
            text: "غيّر المجال أو ارتباط المشروع، أو اعرض المكتبة كاملة.",
            actions: (state.project !== "all" || state.domain !== "all") ? '<button type="button" class="btn btn-sm" data-lib-clear="all">اعرض كل المكتبة</button>' : ""
          });
      candidatesEl.innerHTML = candidates.length
        ? '<ul class="entity-list">' + candidates.map(rowHtml).join("") + "</ul>"
        : emptyState({
            compact: true, icon: "flask", title: "مفيش مرشحات ترقية ضمن التصفية دي",
            text: "كل العناصر المعروضة معتمدة بالفعل، أو مفيش مرشحات في النطاق الحالي.",
            actions: (state.project !== "all" || state.domain !== "all") ? '<button type="button" class="btn btn-sm" data-lib-clear="all">اعرض كل المكتبة</button>' : ""
          });

      var host = document.getElementById("library-sections");
      host.querySelectorAll("[data-promote]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var it = items.filter(function (x) { return x.id === btn.getAttribute("data-promote"); })[0];
          if (!it) return;
          var req = "أوافق على مراجعة واعتماد ترقية «" + it.title + "» (" + it.id + ") إلى central-library/ بعد التحقق من الأدلة.";
          UI.copyTextHonest(req, statusEl, wrapEl);
        });
      });
      host.querySelectorAll("[data-rel-domain]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.domain = btn.getAttribute("data-rel-domain") || "all";
          syncUrl(); paint();
          var target = document.getElementById("library-approved");
          if (target) target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
        });
      });
      host.querySelectorAll("[data-lib-clear]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.domain = "all"; state.project = "all";
          scopeSel.setValue("all");
          syncUrl(); paint();
        });
      });
    }
    paint();
  }

  /* ======================================================================
     SEARCH — schematic but functional: query-empty vs no-results, chips,
     URL state with pushState/popstate, grouping, learning "na" filter
     ====================================================================== */
  function initSearch() {
    var ctxParam = UI.getParam("project");
    var ctxProj = ctxParam ? UI.findProject(ctxParam) : null;
    var ctxProject = ctxProj ? ctxProj.slug : "";
    UI.renderChrome("search", ctxProject || null);
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: "البحث الشامل" }
    ]);

    var projects = UI.orderedProjects();
    var domains = DATA.domains || [];
    var qEl = document.getElementById("search-q");
    var form = document.getElementById("search-form");
    var detailsEl = document.getElementById("search-filters");
    var filterCountEl = document.getElementById("search-filter-count");
    var chipsEl = document.getElementById("active-filters");
    var countEl = document.getElementById("search-count");
    var resultsEl = document.getElementById("search-results");
    var DEFAULTS = { q: "", scope: "all", type: "all", domain: "all", confidence: "all", learning: "all", group: "none" };
    var state = Object.assign({}, DEFAULTS);
    var TYPE_ORDER = { lesson: 1, concept: 2, decision: 3, library: 4, problem_solution: 5, experiment: 6, review: 7, learning_question: 8, closure: 9, agent_workflow: 10 };
    var TYPE_LABEL = {
      lesson: "درس تعليمي",
      concept: "مفهوم / تقنية",
      decision: "قرار هندسي",
      library: "معرفة مركزية",
      problem_solution: "مشكلة وحل",
      experiment: "تجربة",
      review: "مراجعة مشروع",
      learning_question: "سؤال تعلّم",
      closure: "تقرير إغلاق",
      agent_workflow: "سير عمل الوكيل"
    };
    var CONF_KEYS = ["verified", "observed", "inferred", "proposed", "needs-review", "missing"];
    var LEARN_KEYS = ["not-started", "introduced", "observed", "practiced", "demonstrated", "needs-review", "na"];
    var DOMAIN_KEYS = ["all"].concat(domains.map(function (d) { return d.id; }));

    function scopeLabelOf(v) {
      if (v === "all") return "كل المشاريع والمكتبة المركزية";
      if (v === "central") return "المكتبة المركزية فقط";
      var p = UI.findProject(v);
      return p ? p.name : v;
    }
    var scopeSel = window.LESSelect.create(document.getElementById("search-scope-mount"), {
      id: "search-scope", label: "نطاق البحث", searchable: true, pill: true,
      searchPlaceholder: "ابحث عن مشروع...", emptyText: "مفيش مشروع بالاسم ده.",
      value: "all",
      options: [
        { value: "all", label: "كل المشاريع والمكتبة المركزية", description: "بحث شامل" },
        { value: "central", label: "المكتبة المركزية فقط", description: "المعرفة المعممة" },
        { value: "archived", label: "المشاريع المؤرشفة", description: "غير متاحة في النموذج الحالي", disabled: true }
      ].concat(projects.map(function (p) {
        return {
          value: p.slug, label: p.name, color: UI.projectColor(p),
          description: (p.status === "paused" ? "متوقف مؤقتًا" : p.status === "completed" ? "مكتمل" : "نشط") + " · " + (p.joinedAt || "تاريخ الانضمام غير مسجل")
        };
      })),
      onChange: function (v) { state.scope = v; applyHistory("push"); run(); }
    });
    var typeSel = window.LESSelect.create(document.getElementById("search-type-mount"), {
      id: "search-type", label: "شكل المحتوى", value: "all",
      options: [{ value: "all", label: "كل الأشكال" }].concat(Object.keys(TYPE_LABEL).map(function (k) { return { value: k, label: TYPE_LABEL[k] }; })),
      onChange: function (v) { state.type = v; applyHistory("push"); run(); }
    });
    var domainSel = window.LESSelect.create(document.getElementById("search-domain-mount"), {
      id: "search-domain", label: "المجال", value: "all",
      options: [{ value: "all", label: "كل المجالات" }].concat(domains.map(function (d) { return { value: d.id, label: d.label }; })),
      onChange: function (v) { state.domain = v; applyHistory("push"); run(); }
    });
    var confSel = window.LESSelect.create(document.getElementById("search-confidence-mount"), {
      id: "search-confidence", label: "درجة الثقة", value: "all",
      options: [{ value: "all", label: "كل درجات الثقة" }].concat(CONF_KEYS.map(function (k) { return { value: k, label: UI.confidenceLabel(k), description: k }; })),
      onChange: function (v) { state.confidence = v; applyHistory("push"); run(); }
    });
    var learnSel = window.LESSelect.create(document.getElementById("search-learning-mount"), {
      id: "search-learning", label: "حالة التعلم", value: "all",
      options: [{ value: "all", label: "كل حالات التعلم" }].concat(LEARN_KEYS.map(function (k) { return { value: k, label: UI.learningLabel(k), description: k === "na" ? "عناصر لا تنطبق عليها حالة تعلم (قرارات، مكتبة)" : k }; })),
      onChange: function (v) { state.learning = v; applyHistory("push"); run(); }
    });
    var groupSel = window.LESSelect.create(document.getElementById("search-group-mount"), {
      id: "search-group", label: "تجميع النتائج", value: "none",
      options: [
        { value: "none", label: "بدون تجميع" },
        { value: "scope", label: "حسب المشروع / النطاق" },
        { value: "domain", label: "حسب المجال" },
        { value: "type", label: "حسب شكل المحتوى" }
      ],
      onChange: function (v) { state.group = v; applyHistory("push"); run(); }
    });

    function validValue(v, allowed, fallback) { return allowed.indexOf(v) !== -1 ? v : fallback; }
    function readFromLocation() {
      var p = new URLSearchParams(location.search);
      state.q = p.get("q") || "";
      var scope = p.get("scope") || "";
      if (!scope && ctxProject) scope = ctxProject;
      if (scope !== "all" && scope !== "central" && !UI.findProject(scope)) scope = "all";
      state.scope = scope || "all";
      state.type = validValue(p.get("type") || "all", ["all"].concat(Object.keys(TYPE_LABEL)), "all");
      state.domain = validValue(p.get("domain") || "all", DOMAIN_KEYS, "all");
      state.confidence = validValue(p.get("confidence") || "all", ["all"].concat(CONF_KEYS), "all");
      state.learning = validValue(p.get("learning") || "all", ["all"].concat(LEARN_KEYS), "all");
      state.group = validValue(p.get("group") || "none", ["none", "scope", "domain", "type"], "none");
    }
    function stateToUrl() {
      var qs = new URLSearchParams();
      if (state.q.trim()) qs.set("q", state.q.trim());
      if (state.scope !== "all" || ctxProject) qs.set("scope", state.scope);
      if (state.type !== "all") qs.set("type", state.type);
      if (state.domain !== "all") qs.set("domain", state.domain);
      if (state.confidence !== "all") qs.set("confidence", state.confidence);
      if (state.learning !== "all") qs.set("learning", state.learning);
      if (state.group !== "none") qs.set("group", state.group);
      if (ctxProject) qs.set("project", ctxProject);
      if (UI.isStress()) qs.set("stress", "20");
      var s = qs.toString();
      return "search.html" + (s ? "?" + s : "");
    }
    function applyHistory(mode) {
      if (mode === "push") safePushUrl(stateToUrl()); else safeReplaceUrl(stateToUrl());
    }
    function syncControls() {
      qEl.value = state.q;
      scopeSel.setValue(state.scope); typeSel.setValue(state.type); domainSel.setValue(state.domain);
      confSel.setValue(state.confidence); learnSel.setValue(state.learning); groupSel.setValue(state.group);
      var secCount = [state.type, state.domain, state.confidence, state.learning].filter(function (v) { return v !== "all"; }).length;
      if (filterCountEl) { filterCountEl.textContent = String(secCount); filterCountEl.hidden = secCount === 0; }
      if (detailsEl && secCount > 0) detailsEl.open = true;
    }

    function matchItem(item, tokens, f) {
      if (f.scope === "central") { if (item.scope !== "central") return false; }
      else if (f.scope !== "all" && item.scope !== f.scope) return false;
      if (f.type !== "all" && item.type !== f.type) return false;
      if (f.domain !== "all" && (item.domainIds || []).indexOf(f.domain) === -1) return false;
      if (f.confidence !== "all" && item.confidence !== f.confidence) return false;
      if (f.learning !== "all" && item.learningStatus !== f.learning) return false;
      if (!tokens.length) return true;
      var hay = normAr([item.title, item.en, item.summary, item.extra || "", item.scopeLabel, item.typeLabel, (item.domainIds || []).map(UI.domainLabel).join(" ")].join(" "));
      return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
    }
    function scoreItem(item, tokens) {
      if (!tokens.length) return 0;
      var title = normAr(item.title), en = normAr(item.en), summary = normAr(item.summary), body = normAr(item.extra || "");
      var extra = normAr(item.scopeLabel + " " + item.typeLabel + " " + (item.domainIds || []).map(UI.domainLabel).join(" "));
      var score = 0;
      tokens.forEach(function (t) {
        if (title.indexOf(t) !== -1) score += 6;
        if (en.indexOf(t) !== -1) score += 4;
        if (summary.indexOf(t) !== -1) score += 2;
        if (body.indexOf(t) !== -1) score += 1;
        if (extra.indexOf(t) !== -1) score += 1;
      });
      return score;
    }
    function matchedIn(item, rawTokens) {
      if (!rawTokens.length) return "";
      var fields = [];
      var nTitle = normAr(item.title), nEn = normAr(item.en), nSum = normAr(item.summary), nBody = normAr(item.extra || "");
      rawTokens.forEach(function (t) {
        var n = normAr(t); if (!n) return;
        if (nTitle.indexOf(n) !== -1 && fields.indexOf("العنوان") === -1) fields.push("العنوان");
        if (nEn.indexOf(n) !== -1 && fields.indexOf("المصطلح الإنجليزي") === -1) fields.push("المصطلح الإنجليزي");
        if (nSum.indexOf(n) !== -1 && fields.indexOf("الملخص") === -1) fields.push("الملخص");
        if (nBody.indexOf(n) !== -1 && fields.indexOf("نص التفاصيل") === -1) fields.push("نص التفاصيل");
      });
      return fields.join("، ");
    }
    function rowHtml(item, rawTokens) {
      var href = UI.urlWithProject(item.url);
      var srcProj = item.scope !== "central" ? UI.findProject(item.scope) : null;
      var why = matchedIn(item, rawTokens);
      var badges =
        '<span class="badge badge-neutral">' + esc(item.typeLabel) + "</span>" +
        '<span class="badge badge-info">' + (srcProj ? '<span class="project-dot" style="--project-color:' + esc(UI.projectColor(srcProj)) + '" aria-hidden="true"></span>' : icon("library")) + esc(item.scopeLabel) + "</span>" +
        domainTags(item.domainIds) + UI.confidenceBadge(item.confidence) + UI.learningBadge(item.learningStatus);
      var meta = [];
      if (why) meta.push("<span>ظهرت بسبب المطابقة في: <strong>" + esc(why) + "</strong></span>");
      if (item.learningStatus === "na") meta.push("<span>لا يوجد سجل تعلّم مرتبط بهذا العنصر</span>");
      if (item.en) meta.push('<span><bdi class="ltr-inline">' + esc(item.en) + "</bdi></span>");
      return entityRow({
        badges: badges, href: href,
        titleHtml: highlight(item.title, rawTokens),
        summary: highlight(item.summary, rawTokens),
        meta: meta.join(""),
        actions: '<a class="btn btn-sm btn-primary" href="' + esc(href) + '">افتح النتيجة ' + icon("arrowLeft") + "</a>"
      });
    }

    function queryEmptyHtml() {
      return '<div class="empty-state query-empty">' +
        '<span class="empty-icon">' + icon("search", "ico-lg") + "</span>" +
        '<h2 class="empty-title">ابدأ بكتابة سؤالك أو مصطلحك</h2>' +
        '<p class="empty-text">البحث بيغطي الدروس والمفاهيم والقرارات في كل المشاريع + المكتبة المركزية. النتائج بتظهر وأنت بتكتب، وتقدر تحدد النطاق أو تستخدم الفلاتر الإضافية. لو حابب تتصفح بدون كلمة بحث، اختر فلترًا.</p>' +
        '<div class="suggest-grid" role="group" aria-label="اقتراحات بحث">' +
          (function () {
            var terms = [];
            (SEARCH || []).forEach(function (it) {
              var cand = (it.en && !/^ADR\b/i.test(it.en) ? it.en : "") || "";
              if (cand && terms.indexOf(cand) === -1 && terms.length < 4) terms.push(cand);
            });
            ["API", "قرار", "درس", "مفهوم"].forEach(function (fb) {
              if (terms.length < 6 && terms.indexOf(fb) === -1) terms.push(fb);
            });
            return terms.slice(0, 6);
          })().map(function (s) {
            return '<button type="button" class="suggest-chip" data-suggest="' + esc(s) + '">' + esc(s) + "</button>";
          }).join("") +
        "</div></div>";
    }
    function noResultsHtml(rawTokens, anyFilter, scopeText) {
      var text = rawTokens.length
        ? "لقينا 0 نتيجة لكلمة «" + esc(state.q.trim()) + "» ضمن نطاق «" + esc(scopeText) + "»" + (anyFilter ? " مع الفلاتر الحالية" : "") + ". جرّب كلمة أقصر أو بالإنجليزية، أو وسّع النطاق."
        : "مفيش عناصر ضمن الفلاتر الحالية في نطاق «" + esc(scopeText) + "».";
      var actions = "";
      if (rawTokens.length) actions += '<button type="button" class="btn btn-sm" data-action="clear-q">' + icon("close") + "امسح كلمة البحث</button>";
      if (state.scope !== "all") actions += '<button type="button" class="btn btn-sm" data-action="widen-scope">' + icon("layers") + "وسّع النطاق لكل المشاريع والمكتبة</button>";
      actions += '<button type="button" class="btn btn-sm btn-primary" data-action="reset-all">امسح كل البحث والفلاتر</button>';
      return '<div class="no-results">' + emptyState({ icon: "search", heading: "h2", title: "مفيش نتائج مطابقة", text: text, actions: actions }) + "</div>";
    }

    function chip(label, key) {
      return '<span class="filter-chip"><span class="chip-text">' + label + '</span><button type="button" data-remove="' + key + '" aria-label="إزالة الفلتر: ' + esc(label.replace(/<[^>]+>/g, "")) + '">' + icon("close") + "</button></span>";
    }
    function paintChips(rawTokens, anyFilter) {
      var html = "";
      if (state.q.trim()) html += chip("البحث: «" + esc(state.q.trim()) + "»", "q");
      if (state.scope !== "all") html += chip("النطاق: " + esc(scopeLabelOf(state.scope)), "scope");
      if (state.type !== "all") html += chip("الشكل: " + esc(TYPE_LABEL[state.type] || state.type), "type");
      if (state.domain !== "all") html += chip("المجال: " + esc(UI.domainLabel(state.domain)), "domain");
      if (state.confidence !== "all") html += chip("الثقة: " + esc(UI.confidenceLabel(state.confidence)), "confidence");
      if (state.learning !== "all") html += chip("التعلم: " + esc(UI.learningLabel(state.learning)), "learning");
      if (html) html += '<button type="button" class="clear-filters" id="clear-search-filters">' + icon("reset") + "مسح الكل</button>";
      chipsEl.innerHTML = html;
      chipsEl.querySelectorAll("[data-remove]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var key = btn.getAttribute("data-remove");
          state[key] = DEFAULTS[key];
          if (key === "q") qEl.value = "";
          var map = { scope: scopeSel, type: typeSel, domain: domainSel, confidence: confSel, learning: learnSel };
          if (map[key]) map[key].setValue(DEFAULTS[key]);
          applyHistory("push"); run();
        });
      });
      var clearAll = document.getElementById("clear-search-filters");
      if (clearAll) clearAll.addEventListener("click", function () { resetAll(true); });
    }
    function resetAll(focusQ) {
      state = Object.assign({}, DEFAULTS);
      syncControls();
      qEl.value = "";
      applyHistory("push");
      run();
      if (focusQ) qEl.focus();
    }

    function run() {
      var rawTokens = state.q.trim().split(/\s+/).filter(Boolean);
      var tokens = queryTokens(state.q);
      var anyFilter = ["scope", "type", "domain", "confidence", "learning"].some(function (k) { return state[k] !== "all"; });
      paintChips(rawTokens, anyFilter);

      if (!rawTokens.length && !anyFilter) {
        countEl.textContent = "لسه مفيش كلمة بحث — اكتب سؤالًا أو اختر فلترًا.";
        resultsEl.innerHTML = queryEmptyHtml();
        resultsEl.querySelectorAll("[data-suggest]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            state.q = btn.getAttribute("data-suggest");
            qEl.value = state.q;
            applyHistory("push"); run(); qEl.focus();
          });
        });
        return;
      }

      var hits = [];
      SEARCH.forEach(function (item, idx) {
        if (!matchItem(item, tokens, state)) return;
        hits.push({ item: item, score: scoreItem(item, tokens), idx: idx });
      });
      hits.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        var ta = TYPE_ORDER[a.item.type] || 9, tb = TYPE_ORDER[b.item.type] || 9;
        if (ta !== tb) return ta - tb;
        return String(a.item.title).localeCompare(String(b.item.title), "ar") || (a.idx - b.idx);
      });

      var scopeText = scopeLabelOf(state.scope);
      var extraFilters = ["type", "domain", "confidence", "learning"].some(function (k) { return state[k] !== "all"; });
      if (rawTokens.length) {
        countEl.innerHTML = "عدد النتائج: <strong>" + hits.length + "</strong> لكلمة «" + esc(state.q.trim()) + "» ضمن «" + esc(scopeText) + "»" + (extraFilters ? " مع الفلاتر الحالية" : "") + ".";
      } else {
        countEl.innerHTML = "عناصر معروضة: <strong>" + hits.length + "</strong> ضمن «" + esc(scopeText) + "» (تصفح بدون كلمة بحث).";
      }

      if (!hits.length) {
        resultsEl.innerHTML = noResultsHtml(rawTokens, anyFilter, scopeText);
        resultsEl.querySelectorAll("[data-action]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var act = btn.getAttribute("data-action");
            if (act === "clear-q") { state.q = ""; qEl.value = ""; applyHistory("push"); run(); qEl.focus(); }
            else if (act === "widen-scope") { state.scope = "all"; scopeSel.setValue("all"); applyHistory("push"); run(); }
            else { resetAll(true); }
          });
        });
        return;
      }

      var html = "";
      if (state.group === "none") {
        html = '<ul class="entity-list">' + hits.map(function (h) { return rowHtml(h.item, rawTokens); }).join("") + "</ul>";
      } else {
        var keyOf, labelOf, orderKeys;
        if (state.group === "scope") {
          keyOf = function (it) { return it.scope; };
          labelOf = function (k, it) { return k === "central" ? "المكتبة المركزية" : (it ? it.scopeLabel : k); };
          orderKeys = projects.map(function (p) { return p.slug; }).concat(["central"]);
        } else if (state.group === "domain") {
          keyOf = function (it) { return (it.domainIds && it.domainIds[0]) || "none"; };
          labelOf = function (k) { return k === "none" ? "غير مصنف بمجال" : UI.domainLabel(k); };
          orderKeys = domains.map(function (d) { return d.id; }).concat(["none"]);
        } else {
          keyOf = function (it) { return it.type; };
          labelOf = function (k, it) { return it ? it.typeLabel : (TYPE_LABEL[k] || k); };
          orderKeys = Object.keys(TYPE_LABEL);
        }
        var groups = {}, sampleOf = {};
        hits.forEach(function (h) {
          var k = keyOf(h.item);
          if (!groups[k]) { groups[k] = []; sampleOf[k] = h.item; }
          groups[k].push(h.item);
        });
        var keys = orderKeys.filter(function (k) { return groups[k] && groups[k].length; });
        Object.keys(groups).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); });
        keys.forEach(function (k) {
          var label = labelOf(k, sampleOf[k]);
          var dot = "";
          if (state.group === "scope" && k !== "central") {
            var p = UI.findProject(k);
            if (p) dot = '<span class="project-dot" style="--project-color:' + esc(UI.projectColor(p)) + '" aria-hidden="true"></span>';
          }
          html += '<section class="result-group" aria-label="' + esc(label) + '">' +
            '<h2 class="result-group-title">' + dot + esc(label) + " <span>" + groups[k].length + " نتيجة</span></h2>" +
            '<ul class="entity-list">' + groups[k].map(function (item) { return rowHtml(item, rawTokens); }).join("") + "</ul></section>";
        });
      }
      resultsEl.innerHTML = html;
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      state.q = qEl.value;
      applyHistory("push");
      run();
    });
    qEl.addEventListener("input", function () {
      state.q = qEl.value;
      applyHistory("replace");
      run();
    });
    window.addEventListener("popstate", function () {
      readFromLocation();
      syncControls();
      run();
    });

    readFromLocation();
    syncControls();
    run();
  }

  /* ======================================================================
     LEARNING LOG — three separated layers (plan / current state / history):
     "أكمل من هنا" + "رحلة فهمك" + "استكشف مفاهيمك"
     ====================================================================== */
  function entityForConcept(conceptId) {
    var l = DATA.lessons.filter(function (x) { return x.id === conceptId; })[0];
    if (l) return { type: "lesson", item: l, href: UI.href("lesson.html", { id: l.id, project: l.projectSlug }) };
    var c = DATA.concepts.filter(function (x) { return x.id === conceptId; })[0];
    if (c) return { type: "concept", item: c, href: UI.href("concept.html", { id: c.id, project: c.projectSlug }) };
    return null;
  }
  function lpHref(lp) {
    var ent = entityForConcept(lp.conceptId);
    if (ent) return ent.href;
    return UI.urlWithProject(lp.link || "library.html", lp.projectSlug);
  }
  function lpHasHistory(lp) { return !!(lp.history && lp.history.length); }
  function latestEvent(lp) {
    if (!lpHasHistory(lp)) return null;
    return lp.history.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); })[0];
  }
  var LP_STATUS_ORDER = ["needs-review", "practiced", "observed", "introduced", "not-started", "demonstrated"];
  var LP_STATUS_COLOR = { "needs-review": "#8f2b2b", "practiced": "#294f72", "observed": "#7a4a0c", "introduced": "#6b6257", "not-started": "#8a8172", "demonstrated": "#1f5a3f" };

  function initLearningLog() {
    var ctxParam = UI.getParam("project");
    var ctxProj = ctxParam ? UI.findProject(ctxParam) : null;
    UI.renderChrome("learning", ctxProj ? ctxProj.slug : null);
    UI.setBreadcrumbs([
      { label: "الموسوعة", href: UI.href("index.html") },
      { label: "سجل التعلم" }
    ]);
    document.title = "سجل التعلم — موسوعة المعرفة الهندسية";

    var all = DATA.learningProgress || [];
    var projects = UI.orderedProjects();
    var domains = DATA.domains || [];
    var layerState = document.getElementById("layers-state");
    var layerHistory = document.getElementById("layers-history");
    var suggestEl = document.getElementById("suggestions-grid");
    var suggestNote = document.getElementById("suggestions-note");
    var timelineEl = document.getElementById("learning-timeline");
    var timelineTools = document.getElementById("timeline-tools");
    var timelineCount = document.getElementById("timeline-count");
    var exploreTools = document.getElementById("explore-tools");
    var exploreCards = document.getElementById("explore-cards");
    var exploreNote = document.getElementById("explore-note");

    /* ----- layers strip: plan / current state / history ----- */
    var allEvents = [];
    all.forEach(function (lp) {
      (lp.history || []).forEach(function (ev) { allEvents.push({ lp: lp, ev: ev }); });
    });
    var planCount = all.filter(function (lp) { return lp.status === "not-started"; }).length +
      DATA.lessons.reduce(function (n, l) { return n + (l.prerequisites || []).length; }, 0);
    var withHistory = all.filter(lpHasHistory).length;
    var noHistory = all.length - withHistory;
    if (layerState) {
      layerState.innerHTML = "اللي <strong>واصل له فعليًا دلوقتي</strong>: " + all.length + " عنصر في السجل (" +
        all.filter(function (lp) { return lp.status === "demonstrated"; }).length + " مُثبت، " +
        all.filter(function (lp) { return lp.status === "practiced"; }).length + " مُطبّق، " +
        all.filter(function (lp) { return lp.status === "needs-review"; }).length + " يحتاج مراجعة). الحالة الحالية مش تاريخ.";
    }
    if (layerHistory) {
      layerHistory.innerHTML = "أحداث موثقة بتاريخ فعلي: <strong>" + allEvents.length + " حدث</strong> في " + withHistory + " عنصر. " +
        (noHistory ? "و" + noHistory + " عنصر (عناصر) مسجل بحالته الحالية فقط دون تاريخ أحداث مؤرخ." : "وكل العناصر ليها أحداث موثقة.");
    }

    /* ----- SECTION 1: أكمل من هنا ----- */
    var suggestScope = ctxProj ? ctxProj.slug : "all";
    var suggestTools = document.getElementById("suggest-tools");
    function findUnprovenPrereq() {
      /* map conceptId -> { lp, parentTitle, required } for prerequisites whose learning is not demonstrated yet */
      var out = {};
      var lpByConcept = {};
      all.forEach(function (lp) { lpByConcept[lp.conceptId] = lp; });
      function unproven(lp) { return lp && lp.status !== "demonstrated" && lp.status !== "na"; }
      (DATA.lessons || []).forEach(function (l) {
        var parentLp = lpByConcept[l.id];
        var parentOpen = !parentLp || parentLp.status !== "demonstrated";
        if (!parentOpen) return;
        (l.prerequisites || []).forEach(function (p) {
          var prLp = lpByConcept[p.id];
          if (!unproven(prLp)) return;
          if (!out[p.id]) out[p.id] = { lp: prLp, parentTitle: l.title, parentHref: entityForConcept(l.id) ? entityForConcept(l.id).href : null, required: !!p.required };
        });
      });
      (DATA.concepts || []).forEach(function (c) {
        var parentLp = lpByConcept[c.id];
        var parentOpen = !parentLp || parentLp.status !== "demonstrated";
        if (!parentOpen) return;
        (c.prerequisites || []).forEach(function (p) {
          var prLp = lpByConcept[typeof p === "string" ? p : p.id];
          if (!unproven(prLp)) return;
          var pid = prLp.conceptId;
          if (!out[pid]) out[pid] = { lp: prLp, parentTitle: c.title, parentHref: entityForConcept(c.id) ? entityForConcept(c.id).href : null, required: !!(p && p.required) };
        });
      });
      return out;
    }
    var prereqMap = findUnprovenPrereq();

    function suggestionReason(lp) {
      if (lp.status === "needs-review") {
        return { rank: 0, color: LP_STATUS_COLOR["needs-review"], text: (lp.reviewReason ? lp.reviewReason + " " : "") + "دي مش نهاية خطية: راجع الفكرة ومعاها الدليل الجديد واطلب إعادة التقييم." };
      }
      if (prereqMap[lp.conceptId]) {
        var pm = prereqMap[lp.conceptId];
        return pm.required
          ? { rank: 1, color: "#8f2b2b", text: "اعتماد لازم موثق لـ «" + pm.parentTitle + "» — يُفضّل إثبات فهمه قبل التقدم." }
          : { rank: 1, color: LP_STATUS_COLOR.observed, text: "متطلب سابق مقترح لـ «" + pm.parentTitle + "» — يُنصح بمراجعته أو فهمه لتسهيل استيعاب العنصر الأعلى." };
      }
      if (lp.status === "practiced") {
        return { rank: 2, color: LP_STATUS_COLOR.practiced, text: "طبّقت الفكرة في تمرين، لكن لسه مفيش دليل شرح منك يرقّيها لـ «مُثبت الفهم». اشرحها بكلماتك وسجّل الدليل." };
      }
      if (lp.status === "observed") {
        return { rank: 3, color: LP_STATUS_COLOR.observed, text: "شاهدت الشرح بس ما طبّقتش ولا شرحت الفكرة بنفسك. جرّب تطبيقًا صغيرًا أو اشرحها للوكيل." };
      }
      if (lp.status === "introduced") {
        return { rank: 3, color: LP_STATUS_COLOR.introduced, text: "الفكرة اتقدّمت لك فقط. اقرأ الدرس وابدأ أول خطوة تطبيق عملي." };
      }
      if (lp.status === "not-started") {
        return { rank: 4, color: LP_STATUS_COLOR["not-started"], text: "مرشح في خطة التعلم ولسه ما بدأتش. ابدأ من أول شرح متاح للعنصر." };
      }
      return { rank: 5, color: LP_STATUS_COLOR.demonstrated, text: "مُثبت الفهم بالفعل — تقدر تراجعه لاحقًا أو تساعد في عنصر تاني." };
    }
    function suggestionRank(lp) {
      var r = suggestionReason(lp).rank;
      var ev = latestEvent(lp);
      return { rank: r, order: LP_STATUS_ORDER.indexOf(lp.status), date: ev ? ev.at : "", id: lp.id };
    }
    var MAX_SUGGEST = 4;
    var sugSel = null;
    function paintSuggestions() {
      var scopedAll = suggestScope === "all" ? all : all.filter(function (lp) { return lp.projectSlug === suggestScope; });
      var ranked = scopedAll.map(function (lp) { return { lp: lp, info: suggestionReason(lp), key: suggestionRank(lp) }; })
        .filter(function (x) { return x.info.rank < 5; })
        .sort(function (a, b) {
          if (a.key.rank !== b.key.rank) return a.key.rank - b.key.rank;
          if (a.key.date !== b.key.date) return a.key.date < b.key.date ? 1 : -1;
          return a.key.id.localeCompare(b.key.id);
        });
      var shown = ranked.slice(0, MAX_SUGGEST);
      if (!suggestEl) return;
      if (!shown.length) {
        suggestEl.innerHTML = emptyState({
          icon: "checkCircle", compact: true,
          title: "مفيش اقتراحات مفتوحة في النطاق ده",
          text: suggestScope === "all"
            ? "كل العناصر المسجلة مُثبتة الفهم. استكشف مفاهيمك تحت أو راجع أي عنصر من سجل التعلم."
            : "كل عناصر المشروع ده مُثبتة الفهم أو مفيش عناصر مفتوحة فيه حاليًا. تقدر تعرض اقتراحات كل المشاريع.",
          actions: suggestScope !== "all" ? '<button type="button" class="btn btn-sm" id="suggest-show-all">عرض اقتراحات كل المشاريع</button>' : ""
        });
        var ssa = document.getElementById("suggest-show-all");
        if (ssa) ssa.addEventListener("click", function () {
          suggestScope = "all";
          if (sugSel) sugSel.setValue("all");
          paintSuggestions();
        });
      } else {
        suggestEl.innerHTML = shown.map(function (entry) {
          var lp = entry.lp, info = entry.info;
          var proj = UI.findProject(lp.projectSlug);
          var href = lpHref(lp);
          var ent = entityForConcept(lp.conceptId);
          var canReview = lp.status !== "not-started";
          var ev = latestEvent(lp);
          var pm = prereqMap[lp.conceptId];
          return '<article class="suggest-card" style="--suggest-color:' + esc(info.color) + ';">' +
            '<div class="badge-row">' + UI.learningBadge(lp.status) +
              (proj ? '<span class="badge badge-info"><span class="project-dot" style="--project-color:' + esc(UI.projectColor(proj)) + '" aria-hidden="true"></span>' + esc(proj.name) + "</span>" : "") +
              domainTags(lp.domainIds) +
            "</div>" +
            '<h3><a href="' + esc(href) + '">' + esc(lp.title) + "</a></h3>" +
            '<p class="suggest-reason"><strong>ليه ده مهم دلوقتي؟</strong> ' + esc(info.text) + "</p>" +
            (ent ? "" : '<p class="suggest-meta"><span class="badge badge-neutral">' + icon("info") + "العنصر ده مش موجود كمفهوم/درس مستقل في البيانات الحالية — ده بند خطة في السجل.</span></p>") +
            '<p class="suggest-meta">' +
              (ev ? "<span>آخر حدث موثق: " + esc(ev.at) + " · " + esc(UI.learningLabel(ev.type)) + "</span>" : "<span>لا يوجد تاريخ أحداث مسجل لهذا العنصر</span>") +
              (pm && pm.parentHref ? '<span>العنصر الأعلى: <a href="' + esc(pm.parentHref) + '">' + esc(pm.parentTitle) + "</a></span>" : "") +
            "</p>" +
            '<div class="btn-row">' +
              '<a class="btn btn-sm btn-primary" href="' + esc(href) + '">' + icon(ent ? (ent.type === "lesson" ? "learning" : "compass") : "library") + (lp.status === "not-started" ? "ابدأ من هنا" : "افتح العنصر") + "</a>" +
              (canReview ? '<button type="button" class="btn btn-sm" data-copy-review="' + esc(lp.id) + '" data-copy-zone="suggest">' + icon("copy") + "نسخ طلب مراجعة الفهم</button>" : "") +
            "</div>" +
          "</article>";
        }).join("");
      }
      if (suggestNote) {
        var scopeName = suggestScope === "all" ? "كل المشاريع" : ((UI.findProject(suggestScope) || {}).name || suggestScope);
        suggestNote.textContent = ranked.length
          ? "عرض " + shown.length + " من " + ranked.length + " عنصر ضمن «" + scopeName + "». الترتيب: يحتاج مراجعة ← متطلب مقترح ← مُطبّق بدون دليل ← مُشاهد/مُقدّم ← لم يبدأ."
          : "مفيش عناصر مفتوحة ضمن «" + scopeName + "».";
      }
      var sugStatus = document.getElementById("suggest-copy-status");
      suggestEl.querySelectorAll("[data-copy-review]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var lp = all.filter(function (x) { return x.id === btn.getAttribute("data-copy-review"); })[0];
          if (!lp) return;
          UI.copyTextHonest(reviewRequestText(lp), sugStatus, suggestEl);
        });
      });
    }
    if (suggestTools) {
      var sugMount = document.createElement("div");
      sugMount.id = "suggest-project-mount";
      suggestTools.appendChild(sugMount);
      sugSel = window.LESSelect.create(sugMount, {
        id: "suggest-project", label: "نطاق الاقتراحات", pill: true,
        value: suggestScope,
        options: [{ value: "all", label: "كل المشاريع" }].concat(projects.map(function (p) {
          return { value: p.slug, label: p.name, color: UI.projectColor(p) };
        })),
        onChange: function (v) { suggestScope = v; paintSuggestions(); }
      });
    }
    paintSuggestions();

    /* ----- SECTION 2: رحلة فهمك (timeline from history only) ----- */
    var timelineProject = ctxProj ? ctxProj.slug : "all";
    function paintTimeline() {
      var evs = allEvents.filter(function (x) { return timelineProject === "all" || x.lp.projectSlug === timelineProject; });
      evs.sort(function (a, b) {
        if (a.ev.at !== b.ev.at) return String(b.ev.at).localeCompare(String(a.ev.at));
        return a.lp.id.localeCompare(b.lp.id);
      });
      if (timelineCount) {
        timelineCount.textContent = evs.length
          ? evs.length + " حدث موثق" + (timelineProject === "all" ? "" : " في " + (UI.findProject(timelineProject) || {}).name)
          : "";
      }
      if (!evs.length) {
        timelineEl.innerHTML = emptyState({
          icon: "clock",
          title: "مفيش أحداث تاريخ موثقة في النطاق ده",
          text: timelineProject === "all"
            ? "سجل التعلم الحالي لا يوجد له أحداث بتاريخ فعلي. الحالة الحالية لعناصر التعلّم موجودة في «استكشف مفاهيمك» تحت."
            : "المشروع ده لا يوجد له أحداث تعلّم مؤرخة. جرّب «كل المشاريع» أو استكشف مفاهيمك تحت.",
          actions: '<button type="button" class="btn btn-sm" data-tl-all>اعرض كل المشاريع</button>'
        });
        var b = timelineEl.querySelector("[data-tl-all]");
        if (b) b.addEventListener("click", function () { timelineProject = "all"; tlSel.setValue("all"); paintTimeline(); });
        return;
      }
      var days = [], byDay = {};
      evs.forEach(function (x) {
        var k = x.ev.at;
        if (!byDay[k]) { byDay[k] = []; days.push(k); }
        byDay[k].push(x);
      });
      timelineEl.innerHTML = '<ol class="timeline">' + days.map(function (day) {
        return '<li class="timeline-day" style="--event-color:' + esc(LP_STATUS_COLOR[byDay[day][0].ev.type] || "#6b6257") + ';">' +
          '<span class="timeline-date" aria-hidden="true"></span>' +
          '<span class="timeline-date-label">' + esc(day) + " · " + byDay[day].length + " حدث</span>" +
          '<ul class="timeline-events">' + byDay[day].map(function (x) {
            var lp = x.lp, ev = x.ev;
            var proj = UI.findProject(lp.projectSlug);
            var href = lpHref(lp);
            return '<li class="timeline-event event-' + esc(ev.type) + '">' +
              '<div class="timeline-head">' +
                '<span class="badge badge-neutral">' + esc(UI.learningLabel(ev.type)) + "</span>" +
                (ev.actor === "agent" ? '<span class="badge badge-actor-agent">' + icon("bot") + "الوكيل</span>" : '<span class="badge badge-actor-user">' + icon("user") + "المستخدم</span>") +
                (proj ? '<span class="tag"><span class="project-dot" style="--project-color:' + esc(UI.projectColor(proj)) + '" aria-hidden="true"></span>' + esc(proj.name) + "</span>" : "") +
              "</div>" +
              '<span class="timeline-title"><a href="' + esc(href) + '">' + esc(lp.title) + "</a></span>" +
              '<p class="timeline-text">' + esc(ev.text) + "</p>" +
              '<div class="timeline-meta"><span>الدليل: ' + (ev.evidence ? esc(ev.evidence) : "غير موثق (ملاحظة بدون دليل مرفق)") + "</span>" +
                "<span>الحالة بعد الحدث في السجل: " + esc(UI.learningLabel(lp.status)) + "</span></div>" +
            "</li>";
          }).join("") + "</ul></li>";
      }).join("") + "</ol>";
    }
    var tlSel = null;
    if (timelineTools) {
      var tlMount = document.createElement("div");
      tlMount.id = "timeline-project-mount";
      timelineTools.appendChild(tlMount);
      tlSel = window.LESSelect.create(tlMount, {
        id: "timeline-project", label: "تصفية الرحلة حسب المشروع", pill: true,
        value: timelineProject,
        options: [{ value: "all", label: "كل المشاريع" }].concat(projects.map(function (p) {
          return { value: p.slug, label: p.name, color: UI.projectColor(p) };
        })),
        onChange: function (v) { timelineProject = v; paintTimeline(); }
      });
    }
    paintTimeline();

    /* ----- SECTION 3: استكشف مفاهيمك ----- */
    var explore = { project: ctxProj ? ctxProj.slug : "all", domain: "all", status: "all" };
    var lpDomains = [];
    all.forEach(function (lp) { (lp.domainIds || []).forEach(function (d) { if (lpDomains.indexOf(d) === -1) lpDomains.push(d); }); });
    var exploreSelects = { project: null, domain: null, status: null };
    if (exploreTools) {
      var mk = function (id, label) { var d = document.createElement("div"); d.className = "filter-field"; var s = document.createElement("span"); s.className = "filter-label"; s.id = id + "-label"; s.textContent = label; var m = document.createElement("div"); m.id = id + "-mount"; d.appendChild(s); d.appendChild(m); exploreTools.appendChild(d); return { mount: m, labelId: id + "-label" }; };
      var pM = mk("explore-project", "المشروع");
      var dM = mk("explore-domain", "المجال");
      var sM = mk("explore-status", "حالة التعلم");
      exploreSelects.project = window.LESSelect.create(pM.mount, {
        id: "explore-project", label: "المشروع", value: explore.project,
        options: [{ value: "all", label: "كل المشاريع" }].concat(projects.map(function (p) { return { value: p.slug, label: p.name, color: UI.projectColor(p) }; })),
        onChange: function (v) { explore.project = v; paintExplore(); }
      });
      exploreSelects.domain = window.LESSelect.create(dM.mount, {
        id: "explore-domain", label: "المجال", value: "all",
        options: [{ value: "all", label: "كل المجالات" }].concat(lpDomains.map(function (d) { return { value: d, label: UI.domainLabel(d) }; })),
        onChange: function (v) { explore.domain = v; paintExplore(); }
      });
      exploreSelects.status = window.LESSelect.create(sM.mount, {
        id: "explore-status", label: "حالة التعلم", value: "all",
        options: [{ value: "all", label: "كل الحالات" }].concat(LP_STATUS_ORDER.map(function (k) { return { value: k, label: UI.learningLabel(k), description: k }; })),
        onChange: function (v) { explore.status = v; paintExplore(); }
      });
    }

    function missingFor(lp) {
      if (lp.status === "needs-review") return "إعادة تقييم بعد سبب المراجعة: " + (lp.reviewReason || "غير موثق");
      if (lp.status === "practiced") return "دليل شرح منك (Demonstrated) — التطبيق لوحده مش كفاية.";
      if (lp.status === "observed") return "تطبيق عملي موثق (Practiced) أو شرح منك.";
      if (lp.status === "introduced") return "قراءة/مشاهدة موثقة ثم أول تطبيق عملي.";
      if (lp.status === "not-started") return "البدء من أول شرح متاح.";
      return "لا شيء مطلوب حاليًا — تقدر تراجعه في أي وقت.";
    }
    function exploreCard(lp) {
      var proj = UI.findProject(lp.projectSlug);
      var ent = entityForConcept(lp.conceptId);
      var href = lpHref(lp);
      var evs = (lp.history || []).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
      var last = evs[0] || null;
      var color = UI.projectColor(proj);
      var body = "";
      if (ent) {
        var def = ent.type === "concept" ? ent.item.definition : ent.item.summary;
        body += '<div class="detail-block"><h4>' + icon(ent.type === "concept" ? "compass" : "learning") + (ent.type === "concept" ? "تعريف المفهوم" : "ملخص الدرس") + "</h4><p>" + esc(def) + "</p></div>";
      } else {
        body += '<div class="detail-block"><h4>' + icon("info") + "ملاحظة على العنصر</h4><p class=\"muted\">العنصر ده مسجل في سجل التعلّم كبند خطة، لكن مفيش له صفحة مفهوم أو درس مستقلة في بيانات النموذج الحالي.</p></div>";
      }
      body += '<div class="detail-grid">' +
        '<div class="detail-item"><div class="detail-label">' + icon("circleDot") + 'الحالة الحالية</div><div class="detail-value">' + UI.learningBadge(lp.status) + "</div></div>" +
        '<div class="detail-item"><div class="detail-label">' + icon("swap") + 'ما الذي تغيّر؟ (آخر حدث تاريخي)</div><div class="detail-value' + (last ? "" : " is-missing") + '">' +
          (last ? esc(last.at) + " — " + esc(UI.learningLabel(last.type)) + " (" + (last.actor === "agent" ? "الوكيل" : "المستخدم") + ")" : "لا يوجد تاريخ أحداث") + "</div></div>" +
        '<div class="detail-item"><div class="detail-label">' + icon("shield") + 'الدليل وتاريخه</div><div class="detail-value' + (last && last.evidence ? "" : " is-missing") + '">' +
          (last ? (last.evidence ? esc(last.evidence) + " (" + esc(last.at) + ")" : "الحدث الأخير بدون دليل مرفق (" + esc(last.at) + ")") : (lp.userEvidence ? "دليل محفوظ في الحالة الحالية فقط: " + esc(lp.userEvidence) : "غير موثق")) + "</div></div>" +
        '<div class="detail-item"><div class="detail-label">' + icon("clock") + "آخر ممارسة</div><div class=\"detail-value" + (lp.lastPracticedAt ? "" : " is-missing") + '">' + (lp.lastPracticedAt ? esc(lp.lastPracticedAt) : "غير موثقة") + "</div></div>" +
        '<div class="detail-item"><div class="detail-label">' + icon("clock") + "آخر مراجعة</div><div class=\"detail-value" + (lp.lastReviewedAt ? "" : " is-missing") + '">' + (lp.lastReviewedAt ? esc(lp.lastReviewedAt) : "غير موثقة") + "</div></div>" +
        '<div class="detail-item"><div class="detail-label">' + icon("target") + "الخطوة التالية</div><div class=\"detail-value\">" + esc(missingFor(lp)) + "</div></div>" +
      "</div>";
      body += '<div class="detail-block"><h4>' + icon("bot") + "ما نفذه الوكيل</h4><p>" + esc(lp.agentAction || "غير مسجل") + "</p></div>";
      body += '<div class="detail-block"><h4>' + icon("user") + "دليل المستخدم</h4><p>" + esc(lp.userEvidence || "غير موثق") + "</p></div>";
      if (evs.length) {
        body += '<div class="detail-block"><h4>' + icon("branch") + "كل أحداث التاريخ (" + evs.length + ')</h4><ul>' + evs.map(function (ev) {
          return "<li><strong>" + esc(ev.at) + "</strong> — " + esc(UI.learningLabel(ev.type)) + " (" + (ev.actor === "agent" ? "الوكيل" : "المستخدم") + "): " + esc(ev.text) + (ev.evidence ? " — <em>الدليل: " + esc(ev.evidence) + "</em>" : "") + "</li>";
        }).join("") + "</ul></div>";
      } else {
        body += '<div class="detail-block"><h4>' + icon("clock") + 'أحداث التاريخ</h4><p class="muted">لا يوجد تاريخ أحداث مسجل لهذا العنصر — الحالة الحالية أعلاه مسجلة مباشرة في السجل فقط.</p></div>';
      }
      body += '<div class="btn-row">' +
        '<a class="btn btn-sm btn-primary" href="' + esc(href) + '">' + icon("arrowUpLeft") + "افتح العنصر</a>" +
        '<button type="button" class="btn btn-sm" data-copy-review="' + esc(lp.id) + '" data-copy-zone="explore">' + icon("copy") + "نسخ طلب تقييم الفهم</button>" +
      "</div>";
      return '<details class="concept-card" data-lp="' + esc(lp.id) + '" style="--project-color:' + esc(color) + ';">' +
        "<summary>" +
          '<div class="concept-summary">' +
            "<strong>" + esc(lp.title) + "</strong>" +
            '<span class="concept-sub">' + UI.learningBadge(lp.status) +
              (proj ? '<span><span class="project-dot" style="--project-color:' + esc(color) + '" aria-hidden="true"></span>' + esc(proj.name) + "</span>" : "") +
              domainTags(lp.domainIds) +
              (last ? "<span>آخر حدث: " + esc(last.at) + "</span>" : "<span>بدون تاريخ أحداث</span>") +
            "</span>" +
          "</div>" +
          '<span class="concept-chevron" aria-hidden="true">' + icon("chevronDown") + "</span>" +
        "</summary>" +
        '<div class="concept-details">' + body + "</div>" +
      "</details>";
    }
    function paintExplore() {
      var list = all.filter(function (lp) {
        if (explore.project !== "all" && lp.projectSlug !== explore.project) return false;
        if (explore.domain !== "all" && (lp.domainIds || []).indexOf(explore.domain) === -1) return false;
        if (explore.status !== "all" && lp.status !== explore.status) return false;
        return true;
      });
      list.sort(function (a, b) {
        var sa = LP_STATUS_ORDER.indexOf(a.status), sb = LP_STATUS_ORDER.indexOf(b.status);
        if (sa !== sb) return sa - sb;
        return a.id.localeCompare(b.id);
      });
      if (exploreNote) exploreNote.textContent = "عرض " + list.length + " من " + all.length + " عنصر في سجل التعلّم. افتح أي بطاقة تشوف الحالة الحالية والتاريخ والدليل والخطوة التالية.";
      if (!list.length) {
        exploreCards.innerHTML = emptyState({
          compact: true, icon: "learning",
          title: "مفيش عناصر مطابقة للفلاتر دي",
          text: "غيّر المشروع أو المجال أو حالة التعلم، أو اعرض كل العناصر.",
          actions: '<button type="button" class="btn btn-sm" id="explore-clear">اعرض كل العناصر</button>'
        });
        var clr = document.getElementById("explore-clear");
        if (clr) clr.addEventListener("click", function () {
          explore.project = "all"; explore.domain = "all"; explore.status = "all";
          if (exploreSelects.project) exploreSelects.project.setValue("all");
          if (exploreSelects.domain) exploreSelects.domain.setValue("all");
          if (exploreSelects.status) exploreSelects.status.setValue("all");
          paintExplore();
        });
        return;
      }
      exploreCards.innerHTML = list.map(exploreCard).join("");
      var exStatus = document.getElementById("explore-copy-status");
      exploreCards.querySelectorAll("[data-copy-review]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var lp = all.filter(function (x) { return x.id === btn.getAttribute("data-copy-review"); })[0];
          if (!lp) return;
          UI.copyTextHonest(reviewRequestText(lp), exStatus, exploreCards);
        });
      });
    }
    paintExplore();
  }

  document.addEventListener("DOMContentLoaded", function () {
    /* fill static [data-icon] slots (inline SVG only; CSP-safe, no emoji) */
    Array.prototype.slice.call(document.querySelectorAll("[data-icon]")).forEach(function (el) {
      var extra = el.getAttribute("data-icon-class") || "";
      var cls = (el.className && typeof el.className === "string" ? el.className : "") + (extra ? " " + extra : "");
      var tmp = document.createElement("span");
      tmp.innerHTML = icon(el.getAttribute("data-icon"), cls.trim());
      var svg = tmp.firstChild;
      if (!svg) return;
      if (el.id) svg.id = el.id;
      if (el.parentNode) el.parentNode.replaceChild(svg, el);
    });
    var page = document.body.getAttribute("data-page");
    if (page === "home") initHome();
    else if (page === "project") initProject();
    else if (page === "graph") initGraph();
    else if (page === "lesson") initLesson();
    else if (page === "concept") initConcept();
    else if (page === "decision") initDecision();
    else if (page === "learning") initLearningLog();
    else if (page === "library") initLibrary();
    else if (page === "search") initSearch();
  });
})();
