/* ==========================================================================
   Phase 0.3.1 (Batch A) — Knowledge graph frame (D3, local only)
   - One title (page-level); description & legend live in optional <details> help
   - Shared tools: view toggle (2 direct buttons), search, LESSelect filter, text list
   - Deterministic layout + fit-to-content that accounts for label widths (no clipped labels)
   - Project-scoped: a project without a map gets an explicit empty state (never another project's map)
   - Preserved: inspector drawer, node links, text-list alternative, drag, keyboard, hover/click
   ========================================================================== */
(function () {
  "use strict";

  var KIND_META = {
    project:   { label: "مشروع",        color: "#9a4e2a", shape: "rect" },
    component: { label: "مكون برمجي",   color: "#57524a", shape: "rect-sm" },
    tech:      { label: "تقنية / أداة", color: "#2b615e", shape: "pill" },
    concept:   { label: "مفهوم هندسي",  color: "#2d5578", shape: "circle" },
    decision:  { label: "قرار هندسي",   color: "#805010", shape: "diamond" },
    failure:   { label: "مشكلة / فشل",  color: "#962f2f", shape: "triangle" },
    lesson:    { label: "درس تعليمي",   color: "#246144", shape: "circle-lg" },
    central:   { label: "معرفة مركزية", color: "#6c3d7a", shape: "double-circle" }
  };
  var KIND_ORDER = ["tech", "concept", "decision", "lesson", "central", "failure", "component", "project"];

  function drawNodeShape(sel, kind) {
    var meta = KIND_META[kind] || KIND_META.concept;
    var fill = "var(--bg-raised)", stroke = meta.color;
    if (kind === "project" || kind === "component") {
      var w = kind === "project" ? 38 : 28, h = kind === "project" ? 27 : 22;
      sel.append("rect").attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h).attr("rx", 6)
        .attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
    } else if (kind === "tech") {
      sel.append("rect").attr("x", -21).attr("y", -12).attr("width", 42).attr("height", 24).attr("rx", 12)
        .attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
    } else if (kind === "decision") {
      sel.append("polygon").attr("points", "0,-18 18,0 0,18 -18,0")
        .attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
    } else if (kind === "failure") {
      sel.append("polygon").attr("points", "0,-17 16,13 -16,13")
        .attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
    } else if (kind === "central") {
      sel.append("circle").attr("r", 18).attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
      sel.append("circle").attr("r", 12.5).attr("fill", "none").attr("stroke", stroke).attr("stroke-width", 1.2);
    } else {
      sel.append("circle").attr("r", kind === "lesson" ? 16 : 14).attr("fill", fill).attr("stroke", stroke).attr("stroke-width", 2.5);
    }
  }

  function legendShape(kind) {
    var c = (KIND_META[kind] || KIND_META.concept).color;
    var s = "";
    if (kind === "project") s = '<rect x="2.5" y="5" width="19" height="14" rx="4" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else if (kind === "component") s = '<rect x="4" y="6.5" width="16" height="11" rx="3" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else if (kind === "tech") s = '<rect x="2.5" y="6.5" width="19" height="11" rx="5.5" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else if (kind === "decision") s = '<polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else if (kind === "failure") s = '<polygon points="12,3.5 21,20 3,20" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else if (kind === "central") s = '<circle cx="12" cy="12" r="8.5" fill="none" stroke="' + c + '" stroke-width="2.2"/><circle cx="12" cy="12" r="4.8" fill="none" stroke="' + c + '" stroke-width="1.3"/>';
    else if (kind === "lesson") s = '<circle cx="12" cy="12" r="8" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    else s = '<circle cx="12" cy="12" r="6.8" fill="none" stroke="' + c + '" stroke-width="2.2"/>';
    return '<svg class="legend-shape" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + s + "</svg>";
  }

  function renderKnowledgeGraph(mountId, initialMode, opts) {
    var mount = document.getElementById(mountId);
    var DATA = window.__LES_DATA__;
    if (!mount || !DATA || !window.d3 || !window.LES_UI) return;

    opts = opts || {};
    var fullHeight = !!opts.fullHeight;
    var projectSlug = opts.projectSlug || null;
    var mode = initialMode === "conceptMap" ? "conceptMap" : "projectMap";
    var kindFilter = "all";
    var searchTerm = "";
    var showTextList = false;
    var focusNeighborsOnly = false;
    var selectedNodeId = null;
    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var kindControl = null;
    var currentNodes = [], currentEdges = [];
    var layoutWidth = 800, layoutHeight = 480;
    var lastStageW = 0, lastStageH = 0;

    var legendHtml = KIND_ORDER.map(function (k) {
      return '<span class="legend-item">' + legendShape(k) + "<span>" + KIND_META[k].label + "</span></span>";
    }).join("");

    mount.innerHTML =
      '<div class="graph-shell" data-mode="' + mode + '">' +
        '<div class="graph-toolbar">' +
          '<div class="graph-tool-group">' +
            '<div class="segmented" role="group" aria-label="تبديل عرض الخريطة">' +
              '<button type="button" data-mode="projectMap" aria-pressed="' + (mode === "projectMap") + '">' + window.LES_UI.icon("map") + "<span>خريطة المشروع</span></button>" +
              '<button type="button" data-mode="conceptMap" aria-pressed="' + (mode === "conceptMap") + '">' + window.LES_UI.icon("branch") + "<span>خريطة المفاهيم</span></button>" +
            "</div>" +
          "</div>" +
          '<div class="graph-tool-group" id="' + mountId + '-data-tools">' +
            '<div class="search-field">' +
              window.LES_UI.icon("search") +
              '<input type="search" class="input input-search" id="' + mountId + '-search" placeholder="ابحث في العقد..." aria-label="بحث داخل خريطة المعرفة">' +
            "</div>" +
            '<div id="' + mountId + '-kind-mount"></div>' +
            '<button type="button" class="btn btn-sm btn-pill" id="' + mountId + '-list-toggle" aria-pressed="false">' + window.LES_UI.icon("list") + '<span id="' + mountId + '-list-toggle-text">القائمة النصية</span></button>' +
            (opts.expandHref ? '<a class="btn btn-sm btn-pill" href="' + window.LES_UI.esc(opts.expandHref) + '">' + window.LES_UI.icon("arrowUpLeft") + "<span>تكبير الخريطة</span></a>" : "") +
          "</div>" +
          '<div class="graph-tool-group is-end">' +
            '<details class="graph-help" id="' + mountId + '-help-details"><summary>' + window.LES_UI.icon("help") + "<span>كيف تقرأ الخريطة؟</span></summary>" +
              '<div class="graph-help-panel" id="' + mountId + '-help"></div>' +
            "</details>" +
            '<details class="graph-legend" id="' + mountId + '-legend-details"><summary>' + window.LES_UI.icon("layers") + "<span>مفتاح الرموز</span></summary>" +
              '<div class="graph-legend-panel"><div class="graph-legend-grid">' + legendHtml + "</div></div>" +
            "</details>" +
          "</div>" +
          '<div class="graph-status" id="' + mountId + '-status" role="status" aria-live="polite"></div>' +
        "</div>" +
        '<div class="graph-stage' + (fullHeight ? " full" : "") + '" id="' + mountId + '-stage">' +
          '<svg id="' + mountId + '-svg" role="img" aria-label="خريطة معرفة تفاعلية"></svg>' +
          '<div class="graph-empty-wrap" id="' + mountId + '-empty" hidden></div>' +
          '<div class="graph-zoom" id="' + mountId + '-zoom" role="group" aria-label="أدوات عرض الخريطة">' +
            '<button type="button" id="' + mountId + '-zoom-in" aria-label="تكبير الخريطة" title="تكبير">' + window.LES_UI.icon("plus") + "</button>" +
            '<button type="button" id="' + mountId + '-zoom-out" aria-label="تصغير الخريطة" title="تصغير">' + window.LES_UI.icon("minus") + "</button>" +
            '<span class="zoom-sep" aria-hidden="true"></span>' +
            '<button type="button" id="' + mountId + '-fit" title="ملاءمة المحتوى للمساحة">' + window.LES_UI.icon("fit") + '<span class="zoom-text">ملاءمة</span></button>' +
            '<button type="button" id="' + mountId + '-reset" title="إعادة ضبط العرض وإغلاق المعاينة">' + window.LES_UI.icon("reset") + '<span class="zoom-text">إعادة الضبط</span></button>' +
          "</div>" +
          '<aside class="graph-inspector" id="' + mountId + '-inspector" aria-live="polite" aria-label="معاينة العقدة" hidden></aside>' +
        "</div>" +
        '<div class="graph-text-list" id="' + mountId + '-text-list" hidden></div>' +
      "</div>";

    var root = mount.querySelector(".graph-shell");
    var stageEl = document.getElementById(mountId + "-stage");
    var svgEl = document.getElementById(mountId + "-svg");
    var emptyEl = document.getElementById(mountId + "-empty");
    var zoomEl = document.getElementById(mountId + "-zoom");
    var listEl = document.getElementById(mountId + "-text-list");
    var inspectorEl = document.getElementById(mountId + "-inspector");
    var searchEl = document.getElementById(mountId + "-search");
    var dataTools = document.getElementById(mountId + "-data-tools");
    var statusEl = document.getElementById(mountId + "-status");
    var helpEl = document.getElementById(mountId + "-help");
    var helpDetails = document.getElementById(mountId + "-help-details");
    var legendDetails = document.getElementById(mountId + "-legend-details");
    var listToggleBtn = document.getElementById(mountId + "-list-toggle");
    var listToggleText = document.getElementById(mountId + "-list-toggle-text");
    var zoom = null, gSel = null, svgSel = null;

    /* only one disclosure (help / symbol key) open at a time so popovers never stack */
    helpDetails.addEventListener("toggle", function () { if (helpDetails.open && legendDetails.open) legendDetails.open = false; });
    legendDetails.addEventListener("toggle", function () { if (legendDetails.open && helpDetails.open) helpDetails.open = false; });

    kindControl = window.LESSelect.create(document.getElementById(mountId + "-kind-mount"), {
      id: mountId + "-kind",
      label: "تصفية نوع العقد",
      value: "all",
      options: [{ value: "all", label: "كل الأنواع" }].concat(KIND_ORDER.map(function (k) {
        return { value: k, label: KIND_META[k].label };
      })),
      onChange: function (v) { kindFilter = v; render(); }
    });

    function projectName(slug) {
      var p = window.LES_UI.findProject(slug);
      return p ? p.name : slug;
    }

    function getDataset() {
      if (mode === "conceptMap") return { raw: DATA.graphs.conceptMap || null, empty: !DATA.graphs.conceptMap };
      var maps = DATA.graphs.projectMaps || {};
      var raw = projectSlug ? maps[projectSlug] : null;
      return { raw: raw || null, empty: !raw };
    }

    /* Each node keeps its OWN project context in its link.
       Project map: the project being viewed. Concept map (cross-project): the owner of the
       node — lessons encode it in their id (lesson:<slug>:<key>), concepts carry projectSlug;
       central-library nodes are cross-project and link to the library anchor with no project scope. */
    function nodeHref(node) {
      var rawLink = typeof node === "string" ? node : (node && node.link) || "";
      var owner = projectSlug || null;
      if (mode === "conceptMap" && node && node.id) {
        var m = /^lesson:([^:]+):/.exec(String(node.id));
        if (m) owner = m[1];
        else if (node.kind === "central") {
          owner = null;
          if (rawLink === "library.html") rawLink = "library.html#central-" + String(node.id).replace(/[^a-zA-Z0-9_-]/g, "-");
        } else {
          var c = (DATA.concepts || []).filter(function (x) { return x.id === node.id; })[0];
          if (c && c.projectSlug) owner = c.projectSlug;
        }
      }
      return window.LES_UI.urlWithProject(rawLink, owner);
    }

    function escapeRegExp(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    function highlight(text, term) {
      var esc = window.LES_UI.escHtml(text || "");
      var t = (term || "").trim();
      if (!t) return esc;
      try {
        var re = new RegExp("(" + escapeRegExp(window.LES_UI.escHtml(t)) + ")", "gi");
        return esc.replace(re, "<mark>$1</mark>");
      } catch (e) { return esc; }
    }

    function setHelp(raw) {
      var desc = raw ? raw.description : "خريطة المعرفة بتربط مكونات المشروع وقراراته ودروسه، وخريطة المفاهيم بتربط المتطلبات المسبقة والدروس المعممة.";
      helpEl.innerHTML =
        "<p>" + window.LES_UI.escHtml(desc) + "</p>" +
        "<ul>" +
          "<li>اسحب أي عقدة لإعادة ترتيبها، أو اسحب خلفية الخريطة لتحريك الكاميرا.</li>" +
          "<li>اضغط على العقدة أو ركّز عليها بـ <bdi class=\"ltr-inline\">Tab</bdi> ثم <bdi class=\"ltr-inline\">Enter</bdi> لفتح المعاينة والروابط.</li>" +
          "<li>استخدم <bdi class=\"ltr-inline\">+</bdi> و<bdi class=\"ltr-inline\">−</bdi> للتقريب، و«ملاءمة» لإرجاع كل المحتوى للمساحة.</li>" +
          "<li>البحث بيخفّت العقد غير المطابقة من غير ما يغيّر ترتيب الخريطة.</li>" +
        "</ul>";
    }

    function hideInspector(returnFocus) {
      var nodeDomId = selectedNodeId ? ("gnode-" + mountId + "-" + String(selectedNodeId).replace(/[^a-zA-Z0-9_-]/g, "_")) : null;
      inspectorEl.hidden = true;
      selectedNodeId = null;
      if (returnFocus && nodeDomId) {
        var el = document.getElementById(nodeDomId);
        if (el) el.focus();
      }
    }

    function showEmpty(kind, raw) {
      currentNodes = []; currentEdges = [];
      svgSel && svgSel.selectAll("*").remove();
      stageEl.hidden = false;
      listEl.hidden = true;
      dataTools.hidden = true;
      zoomEl.hidden = true;
      hideInspector(false);
      emptyEl.hidden = false;
      if (kind === "no-data") {
        /* Any project map that exists in the data (derived, never hardcoded) can be offered as a labelled,
           explicit alternative when the current project has none. */
        var maps = (DATA.graphs && DATA.graphs.projectMaps) || {};
        var otherMapSlug = Object.keys(maps).filter(function (s) {
          return s !== projectSlug && !!window.LES_UI.findProject(s);
        })[0] || null;
        var otherMapLink = otherMapSlug
          ? '<a class="btn btn-quiet btn-sm" href="' + window.LES_UI.esc(window.LES_UI.href("graph.html", { project: otherMapSlug })) + '">شوف خريطة ' + window.LES_UI.escHtml(projectName(otherMapSlug)) + "</a>"
          : "";
        if (!projectSlug) {
          emptyEl.innerHTML =
            '<div class="empty-state">' +
              '<span class="empty-icon">' + window.LES_UI.icon("map", "ico-lg") + "</span>" +
              '<h3 class="empty-title">اختار مشروعًا لعرض خريطة معرفته</h3>' +
              '<p class="empty-text">خريطة المشروع بتتبني من مكوناته وقراراته ودروسه الموثقة. اختار مشروعًا من قائمة المشاريع فوق، أو استعرض خريطة المفاهيم العابرة للمشاريع.</p>' +
              '<div class="btn-row">' +
                '<button type="button" class="btn btn-primary btn-sm" data-graph-action="to-concept">' + window.LES_UI.icon("branch") + "اعرض خريطة المفاهيم العابرة للمشاريع</button>" +
                otherMapLink +
              "</div>" +
            "</div>";
        } else {
          var pname = projectName(projectSlug);
          emptyEl.innerHTML =
            '<div class="empty-state">' +
              '<span class="empty-icon">' + window.LES_UI.icon("map", "ico-lg") + "</span>" +
              '<h3 class="empty-title">مفيش خريطة معرفة موثقة لـ «' + window.LES_UI.escHtml(pname) + '» لسه</h3>' +
              '<p class="empty-text">خريطة المشروع بتتبني من مكوناته وقراراته ودروسه الموثقة. المشروع ده لسه مالهوش عقد مترابطة في البيانات — ومش هنعرض خريطة مشروع تاني مكانه.</p>' +
              '<div class="btn-row">' +
                '<button type="button" class="btn btn-primary btn-sm" data-graph-action="to-concept">' + window.LES_UI.icon("branch") + "اعرض خريطة المفاهيم العابرة للمشاريع</button>" +
                (opts.expandHref ? '<a class="btn btn-sm" data-graph-action="open-full" href="' + window.LES_UI.esc(opts.expandHref) + '">' + window.LES_UI.icon("arrowUpLeft") + "افتح صفحة الخريطة الكاملة</a>" : "") +
                '<a class="btn btn-sm" href="' + window.LES_UI.esc(window.LES_UI.projectUrl(projectSlug)) + '">' + window.LES_UI.icon("arrowRight") + "ارجع لصفحة المشروع</a>" +
                otherMapLink +
              "</div>" +
            "</div>";
        }
        var btn = emptyEl.querySelector('[data-graph-action="to-concept"]');
        if (btn) btn.addEventListener("click", function () { setMode("conceptMap"); });
      } else {
        emptyEl.innerHTML =
          '<div class="empty-state">' +
            '<span class="empty-icon">' + window.LES_UI.icon("search", "ico-lg") + "</span>" +
            '<h3 class="empty-title">' + (kind === "search" ? "مفيش عقد مطابقة للبحث في الخريطة" : "مفيش عقد مطابقة للتصفية الحالية") + "</h3>" +
            '<p class="empty-text">' + (kind === "search" ? "جرّب كلمة أقصر أو بالإنجليزية، أو امسح البحث." : "غيّر نوع العقد أو ارجع لكل الأنواع.") + "</p>" +
            '<div class="btn-row">' +
              (kind === "search"
                ? '<button type="button" class="btn btn-sm" data-graph-action="clear-search">امسح البحث</button>'
                : '<button type="button" class="btn btn-sm" data-graph-action="clear-kind">اعرض كل الأنواع</button>') +
            "</div>" +
          "</div>";
        var b2 = emptyEl.querySelector("[data-graph-action]");
        if (b2) b2.addEventListener("click", function () {
          if (kind === "search") { searchTerm = ""; searchEl.value = ""; render(); }
          else { kindFilter = "all"; kindControl.setValue("all"); render(); }
        });
      }
      statusEl.textContent = kind === "no-data"
        ? "وضع خريطة المشروع: مفيش بيانات خريطة للمشروع المحدد."
        : (kind === "search" ? "عدد العقد المطابقة للبحث: 0." : "عدد العقد المطابقة للتصفية: 0.");
      root.setAttribute("data-state", kind);
    }

    /* ---------- layout & camera ---------- */
    function measureHalfWidth(d) {
      var mainLen = String(d.label || "").length;
      var subLen = String(d.en || "").length;
      return Math.max(mainLen * 7.1, subLen * 6.2, 26) + 14;
    }
    function computeBounds(nodes, edges) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      nodes.forEach(function (d) {
        var hw = measureHalfWidth(d);
        x0 = Math.min(x0, d.x - hw); x1 = Math.max(x1, d.x + hw);
        y0 = Math.min(y0, d.y - 24); y1 = Math.max(y1, d.y + 52);
      });
      edges.forEach(function (e) {
        if (!e.source || !e.target || e.source.x == null || e.target.x == null) return;
        var mx = (e.source.x + e.target.x) / 2, my = (e.source.y + e.target.y) / 2 - 6;
        var hw = String(e.label || "").length * 3.6 + 8;
        x0 = Math.min(x0, mx - hw); x1 = Math.max(x1, mx + hw);
        y0 = Math.min(y0, my - 10); y1 = Math.max(y1, my + 8);
      });
      if (!isFinite(x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
      return { x0: x0, y0: y0, x1: x1, y1: y1 };
    }
    function fitToContent(animate) {
      if (!zoom || !svgSel || !currentNodes.length) return;
      var pad = 26;
      var b = computeBounds(currentNodes, currentEdges);
      var bw = Math.max(60, b.x1 - b.x0), bh = Math.max(60, b.y1 - b.y0);
      var k = Math.min((layoutWidth - pad * 2) / bw, (layoutHeight - pad * 2) / bh, 1.35);
      k = Math.max(0.42, Math.min(k, 2.2));
      var tx = layoutWidth / 2 - k * (b.x0 + b.x1) / 2;
      var ty = layoutHeight / 2 - k * (b.y0 + b.y1) / 2;
      var t = d3.zoomIdentity.translate(tx, ty).scale(k);
      if (animate && !reducedMotion) svgSel.transition().duration(240).call(zoom.transform, t);
      else svgSel.call(zoom.transform, t);
    }

    function applyStatus(matchCount, total) {
      var parts = ["عدد العقد المعروضة: " + total];
      if (searchTerm.trim()) parts.push("المطابق للبحث «" + searchTerm.trim() + "»: " + matchCount);
      if (kindFilter !== "all") parts.push("التصفية: " + (KIND_META[kindFilter] ? KIND_META[kindFilter].label : kindFilter));
      statusEl.textContent = parts.join(" · ");
    }

    function renderTextList(nodes, edges) {
      var term = searchTerm.trim();
      var rows = nodes.map(function (n) {
        var meta = KIND_META[n.kind] || { label: n.kind };
        var rels = edges.filter(function (e) {
          var sid = typeof e.source === "object" ? e.source.id : e.source;
          return sid === n.id;
        }).map(function (e) {
          var tid = typeof e.target === "object" ? e.target.id : e.target;
          var targetObj = nodes.find(function (x) { return x.id === tid; });
          return e.label + " ← " + (targetObj ? targetObj.label : tid);
        });
        return '<li class="entity-row"><div class="entity-main">' +
          '<a class="entity-title" href="' + window.LES_UI.escHtml(nodeHref(n)) + '">' + highlight(n.label, term) + "</a> " +
          '<span class="badge badge-neutral">' + window.LES_UI.escHtml(meta.label) + "</span> " +
          window.LES_UI.confidenceBadge(n.confidence) +
          '<p class="entity-summary">' + highlight(n.summary, term) + "</p>" +
          (rels.length ? '<p class="entity-meta">الروابط: ' + window.LES_UI.escHtml(rels.join(" · ")) + "</p>" : "") +
          "</div></li>";
      }).join("");
      listEl.innerHTML = '<h3>القائمة النصية البديلة للخريطة</h3>' +
        '<p class="graph-picker-note" style="margin-bottom:6px;">نفس العقد والروابط المعروضة على الخريطة، بدون سحب أو رسم.</p>' +
        (rows ? '<ul class="entity-list">' + rows + "</ul>" : '<div class="empty-state is-compact"><p class="empty-text">لا توجد عقد مطابقة.</p></div>');
    }

    function render() {
      root.setAttribute("data-mode", mode);
      mount.querySelectorAll("[data-mode]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode));
      });
      var ds = getDataset();
      setHelp(ds.raw);
      if (ds.empty) { showEmpty("no-data", ds.raw); return; }

      var raw = ds.raw;
      var nodes = raw.nodes.map(function (n) { return Object.assign({}, n); });
      var edges = raw.edges.map(function (e) { return Object.assign({}, e); });
      var allCount = nodes.length;

      if (kindFilter !== "all") {
        var keepIds = new Set(nodes.filter(function (n) { return n.kind === kindFilter; }).map(function (n) { return n.id; }));
        edges = edges.filter(function (e) { return keepIds.has(e.source) && keepIds.has(e.target); });
        nodes = nodes.filter(function (n) { return keepIds.has(n.id); });
      }
      if (focusNeighborsOnly && selectedNodeId) {
        var neighborIds = new Set([selectedNodeId]);
        edges.forEach(function (e) {
          if (e.source === selectedNodeId) neighborIds.add(e.target);
          if (e.target === selectedNodeId) neighborIds.add(e.source);
        });
        nodes = nodes.filter(function (n) { return neighborIds.has(n.id); });
        edges = edges.filter(function (e) { return neighborIds.has(e.source) && neighborIds.has(e.target); });
      }
      if (!nodes.length) { showEmpty("filter", raw); return; }

      var term = searchTerm.trim().toLowerCase();
      var matchCount = nodes.filter(function (n) {
        return !term || (n.label + " " + (n.en || "") + " " + (n.summary || "")).toLowerCase().indexOf(term) !== -1;
      }).length;
      if (term && matchCount === 0) { showEmpty("search", raw); return; }

      root.setAttribute("data-state", "ready");
      emptyEl.hidden = true;
      dataTools.hidden = false;
      currentNodes = nodes; currentEdges = edges;
      applyStatus(matchCount, nodes.length);
      renderTextList(nodes, edges);

      if (showTextList) {
        stageEl.hidden = true;
        listEl.hidden = false;
        return;
      }
      stageEl.hidden = false;
      listEl.hidden = true;
      zoomEl.hidden = false;

      layoutWidth = stageEl.clientWidth || 800;
      layoutHeight = stageEl.clientHeight || 480;
      lastStageW = layoutWidth; lastStageH = layoutHeight;

      svgSel = d3.select("#" + mountId + "-svg");
      svgSel.selectAll("*").remove();
      svgSel.attr("viewBox", null);

      var defs = svgSel.append("defs");
      defs.append("marker")
        .attr("id", mountId + "-arrow").attr("viewBox", "0 -5 10 10").attr("refX", 24).attr("refY", 0)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
        .append("path").attr("d", "M0,-5L10,0L0,5").attr("fill", "#8c8273");

      gSel = svgSel.append("g");
      zoom = d3.zoom().scaleExtent([0.35, 2.6]).on("zoom", function (event) { gSel.attr("transform", event.transform); });
      svgSel.call(zoom).on("dblclick.zoom", null);

      /* Deterministic pre-settled layout: generous spacing so node labels + edge labels do not collide. */
      var simulation = d3.forceSimulation(nodes)
        .force("link", d3.forceLink(edges).id(function (d) { return d.id; }).distance(165).strength(0.5))
        .force("charge", d3.forceManyBody().strength(-1000))
        .force("center", d3.forceCenter(layoutWidth / 2, layoutHeight / 2))
        .force("x", d3.forceX(layoutWidth / 2).strength(0.04))
        .force("y", d3.forceY(layoutHeight / 2).strength(0.05))
        .force("collision", d3.forceCollide().radius(78))
        .stop();
      for (var t = 0; t < 420; t++) simulation.tick();

      var linkGroup = gSel.append("g").selectAll("g").data(edges).enter().append("g");
      var linkLine = linkGroup.append("line")
        .attr("stroke", "#b8ae9e").attr("stroke-width", 1.6)
        .attr("marker-end", "url(#" + mountId + "-arrow)");
      var linkLabel = linkGroup.append("text")
        .attr("class", "g-link-label").attr("text-anchor", "middle")
        .attr("direction", "rtl").attr("unicode-bidi", "plaintext")
        .text(function (d) { return d.label; });

      var nodeGroup = gSel.append("g").selectAll("g")
        .data(nodes).enter().append("g")
        .attr("id", function (d) { return "gnode-" + mountId + "-" + String(d.id).replace(/[^a-zA-Z0-9_-]/g, "_"); })
        .attr("class", "graph-node")
        .attr("tabindex", "0")
        .attr("role", "button")
        .attr("aria-label", function (d) { return d.label + " — " + (KIND_META[d.kind] ? KIND_META[d.kind].label : "") + " — افتح المعاينة"; })
        .style("cursor", "pointer")
        .call(d3.drag()
          .on("start", function (event, d) {
            if (!event.active) simulation.alphaTarget(0.22).restart();
            d.fx = d.x; d.fy = d.y;
          })
          .on("drag", function (event, d) {
            d.fx = event.x; d.fy = event.y;
            if (reducedMotion) updatePositions();
          })
          .on("end", function (event, d) {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null; d.fy = null;
          })
        );

      nodeGroup.each(function (d) { drawNodeShape(d3.select(this), d.kind); });
      nodeGroup.append("circle").attr("class", "node-focus").attr("r", 24);
      nodeGroup.append("text")
        .attr("class", "gnode-label").attr("y", 30).attr("text-anchor", "middle")
        .attr("direction", "rtl").attr("unicode-bidi", "plaintext")
        .text(function (d) { return d.label; });
      nodeGroup.append("text")
        .attr("class", "gnode-sub").attr("y", 44).attr("text-anchor", "middle")
        .attr("direction", "ltr")
        .text(function (d) { return d.en || ""; });

      function updatePositions() {
        linkLine
          .attr("x1", function (d) { return d.source.x; }).attr("y1", function (d) { return d.source.y; })
          .attr("x2", function (d) { return d.target.x; }).attr("y2", function (d) { return d.target.y; });
        linkLabel
          .attr("x", function (d) { return (d.source.x + d.target.x) / 2; })
          .attr("y", function (d) { return (d.source.y + d.target.y) / 2 - 6; });
        nodeGroup.attr("transform", function (d) { return "translate(" + d.x + "," + d.y + ")"; });
      }
      updatePositions();
      simulation.on("tick", updatePositions);
      simulation.alpha(0); /* fully settled deterministic layout; drag restarts it on demand */

      function applyHighlight(targetId) {
        var m = searchTerm.trim().toLowerCase();
        var connected = new Set();
        if (targetId) {
          connected.add(targetId);
          edges.forEach(function (e) {
            var sid = typeof e.source === "object" ? e.source.id : e.source;
            var tid = typeof e.target === "object" ? e.target.id : e.target;
            if (sid === targetId) connected.add(tid);
            if (tid === targetId) connected.add(sid);
          });
        }
        nodeGroup.style("opacity", function (d) {
          if (m) {
            var hit = (d.label + " " + (d.en || "") + " " + (d.summary || "")).toLowerCase().indexOf(m) !== -1;
            return hit ? 1 : 0.2;
          }
          if (targetId) return connected.has(d.id) ? 1 : 0.24;
          return 1;
        });
        linkLine.style("opacity", function (e) {
          var sid = typeof e.source === "object" ? e.source.id : e.source;
          var tid = typeof e.target === "object" ? e.target.id : e.target;
          if (m) {
            var hit = false;
            nodes.forEach(function (n) {
              if ((n.id === sid || n.id === tid) && (n.label + " " + (n.en || "") + " " + (n.summary || "")).toLowerCase().indexOf(m) !== -1) hit = true;
            });
            return hit ? 1 : 0.16;
          }
          if (targetId) return (sid === targetId || tid === targetId) ? 1 : 0.14;
          return 0.85;
        });
        linkLabel.style("opacity", function () { return m ? (matchCount ? 0.9 : 0.2) : 0.95; });
      }

      function selectNode(d, keepFocus) {
        selectedNodeId = d.id;
        applyHighlight(d.id);
        var kindInfo = KIND_META[d.kind] || { label: d.kind };
        var neighbors = [];
        edges.forEach(function (e) {
          var s = typeof e.source === "object" ? e.source : nodes.find(function (x) { return x.id === e.source; });
          var t = typeof e.target === "object" ? e.target : nodes.find(function (x) { return x.id === e.target; });
          if (s && t && s.id === d.id) neighbors.push(e.label + " ← " + t.label);
          if (s && t && t.id === d.id) neighbors.push(s.label + " ← " + e.label);
        });
        var decRec = d.kind === "decision" ? (DATA.decisions || []).filter(function (x) { return x.id === d.id; })[0] : null;
        var confVal = decRec ? window.LES_UI.decisionConfidence(decRec) : d.confidence;
        var learnStatus = window.LES_UI.learningStatusFor(d.id, mode === "projectMap" ? projectSlug : null);
        inspectorEl.innerHTML =
          '<div class="graph-inspector-head">' +
            '<span class="badge badge-neutral">' + window.LES_UI.escHtml(kindInfo.label) + "</span>" +
            '<button type="button" class="btn btn-sm btn-icon" id="' + mountId + '-close-insp" aria-label="إغلاق المعاينة">' + window.LES_UI.icon("close") + "</button>" +
          "</div>" +
          "<h3>" + window.LES_UI.escHtml(d.label) + "</h3>" +
          '<div class="badge-row">' + window.LES_UI.confidenceBadge(confVal) + (learnStatus !== "na" ? window.LES_UI.learningBadge(learnStatus) : "") + "</div>" +
          '<p class="small" style="margin:8px 0 10px;">' + window.LES_UI.escHtml(d.summary) + "</p>" +
          (neighbors.length
            ? '<div class="small muted" style="font-size:var(--text-xs);"><strong>العلاقات المباشرة:</strong><ul class="rel-list">' + neighbors.map(function (x) { return "<li>" + window.LES_UI.escHtml(x) + "</li>"; }).join("") + "</ul></div>"
            : "") +
          '<div class="btn-row">' +
            '<a class="btn btn-primary btn-sm" href="' + window.LES_UI.escHtml(nodeHref(d)) + '">' + window.LES_UI.icon("arrowUpLeft") + "افتح الصفحة الكاملة</a>" +
            '<button type="button" class="btn btn-sm" id="' + mountId + '-focus-btn" aria-pressed="' + (focusNeighborsOnly ? "true" : "false") + '">' + (focusNeighborsOnly ? "عرض كل الخريطة" : "تركيز على الجيران") + "</button>" +
          "</div>";
        inspectorEl.hidden = false;
        document.getElementById(mountId + "-close-insp").onclick = function () {
          var id = selectedNodeId;
          hideInspector(true);
          applyHighlight(null);
        };
        document.getElementById(mountId + "-focus-btn").onclick = function () {
          focusNeighborsOnly = !focusNeighborsOnly;
          render();
        };
      }

      nodeGroup
        .on("click", function (event, d) { event.stopPropagation(); selectNode(d); })
        .on("keydown", function (event, d) {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); selectNode(d); }
        });

      var zb = function (id) { return document.getElementById(mountId + "-" + id); };
      zb("zoom-in").onclick = function () { svgSel.transition().duration(reducedMotion ? 0 : 160).call(zoom.scaleBy, 1.25); };
      zb("zoom-out").onclick = function () { svgSel.transition().duration(reducedMotion ? 0 : 160).call(zoom.scaleBy, 0.8); };
      zb("fit").onclick = function () { fitToContent(true); };
      zb("reset").onclick = function () {
        focusNeighborsOnly = false;
        hideInspector(false);
        applyHighlight(null);
        fitToContent(true);
      };

      fitToContent(false);
      applyHighlight(selectedNodeId);
      if (selectedNodeId) {
        var again = nodes.find(function (n) { return n.id === selectedNodeId; });
        if (again) selectNode(again);
      }
    }

    function setMode(next) {
      mode = next;
      selectedNodeId = null;
      focusNeighborsOnly = false;
      inspectorEl.hidden = true;
      if (searchTerm) { searchTerm = ""; searchEl.value = ""; }
      render();
    }

    mount.querySelectorAll("[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = btn.getAttribute("data-mode");
        if (next === mode) return;
        setMode(next);
      });
    });

    searchEl.addEventListener("input", function () {
      searchTerm = searchEl.value;
      if (currentNodes.length) {
        if (showTextList) render();
        else render(); /* re-evaluates search empty-state & status deterministically */
      } else {
        render();
      }
    });

    listToggleBtn.addEventListener("click", function () {
      showTextList = !showTextList;
      listToggleBtn.setAttribute("aria-pressed", String(showTextList));
      listToggleText.textContent = showTextList ? "العودة للخريطة" : "القائمة النصية";
      render();
    });

    /* Re-fit on container resize (e.g. rotation / breakpoint change) */
    var resizeTimer = null;
    function onStageResize() {
      if (stageEl.hidden || selectedNodeId === "__never__") return;
      var w = stageEl.clientWidth, h = stageEl.clientHeight;
      if (!w || !h || (Math.abs(w - lastStageW) < 6 && Math.abs(h - lastStageH) < 6)) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!root.getAttribute("data-state") || root.getAttribute("data-state") !== "ready") return;
        render();
      }, 90);
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(onStageResize);
      ro.observe(stageEl);
    } else {
      window.addEventListener("resize", onStageResize);
    }

    render();
    return { setMode: setMode, rerender: render };
  }

  window.LES_GRAPH = { renderKnowledgeGraph: renderKnowledgeGraph, KIND_META: KIND_META, KIND_ORDER: KIND_ORDER };
})();
