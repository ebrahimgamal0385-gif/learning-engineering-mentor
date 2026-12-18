/* ==========================================================================
   Phase 0.3.1 (Batch A) — Shared selection component (LESSelect)
   Accessible select-only combobox / listbox popup, with optional in-popup search.
   - Trigger: button[role=combobox | aria-haspopup=listbox] + aria-expanded + aria-controls
   - Popup: role=listbox with role=option items (aria-selected, aria-disabled), never role=menu
   - Keyboard: ArrowUp/Down, Home/End, Enter/Space, Escape, Tab, type-ahead
   - Closes on outside pointerdown, Escape, focus leaving the widget, page scroll & resize
   - RTL-aware placement: flips above when space is tight, flips inline on viewport overflow
   - One popup open at a time
   ========================================================================== */
(function () {
  "use strict";

  var UI = window.LES_UI;
  var esc = UI.esc;
  var icon = UI.icon;
  var instances = [];
  var uid = 0;

  function create(mount, config) {
    if (!mount) throw new Error("LESSelect.create: mount element is required");
    config = config || {};
    var id = config.id || ("les-sel-" + (++uid));
    var opts = {
      label: config.label || "اختر قيمة",
      searchLabel: config.searchLabel || ("ابحث داخل " + (config.label || "القائمة")),
      searchPlaceholder: config.searchPlaceholder || "اكتب للبحث...",
      emptyText: config.emptyText || "لا توجد نتائج مطابقة.",
      searchable: !!config.searchable,
      pill: !!config.pill,
      onChange: typeof config.onChange === "function" ? config.onChange : function () {}
    };
    var options = (config.options || []).map(function (o) { return Object.assign({}, o); });
    var value = config.value != null ? config.value : (options[0] ? options[0].value : "");
    var isOpen = false;
    var visible = [];
    var activeIdx = -1;
    var searchTerm = "";

    mount.classList.add("les-select");
    if (config.className) mount.classList.add(config.className);

    var triggerRole = opts.searchable
      ? 'aria-haspopup="listbox"'
      : 'role="combobox" aria-haspopup="listbox" aria-autocomplete="none"';

    mount.innerHTML =
      '<button type="button" class="les-select-trigger' + (opts.pill ? " is-pill" : "") + '" id="' + id + '-trigger" ' +
        triggerRole + ' aria-expanded="false" aria-controls="' + id + '-listbox" aria-label="' + esc(opts.label) + '">' +
        '<span class="les-select-value" id="' + id + '-value"></span>' +
        icon("chevronDown", "ico-chevron") +
      "</button>" +
      '<div class="les-select-popover" id="' + id + '-popover" hidden>' +
        (opts.searchable
          ? '<div class="les-select-search">' +
              '<input type="text" class="input" id="' + id + '-search" role="combobox" aria-expanded="true" ' +
                'aria-controls="' + id + '-listbox" aria-autocomplete="list" autocomplete="off" ' +
                'aria-label="' + esc(opts.searchLabel) + '" placeholder="' + esc(opts.searchPlaceholder) + '">' +
            "</div>"
          : "") +
        '<ul class="les-select-list" id="' + id + '-listbox" role="listbox" aria-label="' + esc(opts.label) + '"></ul>' +
        '<div class="les-select-empty" id="' + id + '-empty" role="status" hidden>' + esc(opts.emptyText) + "</div>" +
      "</div>";

    var trigger = mount.querySelector(".les-select-trigger");
    var valueEl = mount.querySelector(".les-select-value");
    var popover = mount.querySelector(".les-select-popover");
    var listEl = mount.querySelector(".les-select-list");
    var emptyEl = mount.querySelector(".les-select-empty");
    var searchInput = mount.querySelector(".les-select-search input");

    function optionById(v) {
      for (var i = 0; i < options.length; i++) if (options[i].value === v) return options[i];
      return null;
    }
    function selectedOption() { return optionById(value); }

    function syncValueLabel() {
      var o = selectedOption();
      var text = o ? o.label : "";
      valueEl.textContent = text;
      trigger.setAttribute("title", text);
    }

    function normalized(s) {
      return String(s == null ? "" : s).toLowerCase()
        .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
        .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
        .replace(/\s+/g, " ").trim();
    }

    function computeVisible() {
      var term = normalized(searchTerm);
      var base = options.map(function (o, i) { return { opt: o, oid: i }; });
      if (!term) return base;
      return base.filter(function (x) {
        var hay = normalized(x.opt.label + " " + (x.opt.description || "") + " " + x.opt.value);
        return hay.indexOf(term) !== -1;
      });
    }

    function renderOptions() {
      visible = computeVisible();
      if (!visible.length) {
        listEl.innerHTML = "";
        listEl.hidden = true;
        emptyEl.hidden = false;
        return;
      }
      listEl.hidden = false;
      emptyEl.hidden = true;
      listEl.innerHTML = visible.map(function (x) {
        var o = x.opt;
        return '<li class="les-select-option" id="' + id + '-opt-' + x.oid + '" role="option" data-oid="' + x.oid + '"' +
          ' aria-selected="' + (o.value === value ? "true" : "false") + '"' +
          (o.disabled ? ' aria-disabled="true"' : "") + ">" +
          '<span class="opt-check" aria-hidden="true">' + icon("check") + "</span>" +
          (o.color ? '<span class="opt-dot" style="--opt-color:' + esc(o.color) + '" aria-hidden="true"></span>' : "") +
          '<span class="opt-text">' + esc(o.label) +
            (o.description ? '<span class="opt-desc">' + esc(o.description) + "</span>" : "") +
          "</span></li>";
      }).join("");
    }

    function firstEnabled(from, step) {
      if (!visible.length) return -1;
      var i = from;
      for (var n = 0; n < visible.length; n++) {
        i = ((i % visible.length) + visible.length) % visible.length;
        if (!visible[i].opt.disabled) return i;
        i += step;
      }
      return -1;
    }
    function firstEnabledIndex() { return firstEnabled(0, 1); }
    function lastEnabledIndex() { return firstEnabled(visible.length - 1, -1); }

    function activeDescendantEl() { return opts.searchable ? searchInput : trigger; }

    function updateActive(scroll) {
      var items = listEl.querySelectorAll(".les-select-option");
      items.forEach(function (li, i) {
        li.classList.toggle("is-active", i === activeIdx);
      });
      var a = activeDescendantEl();
      if (isOpen && activeIdx >= 0 && visible[activeIdx]) {
        var elId = id + "-opt-" + visible[activeIdx].oid;
        a.setAttribute("aria-activedescendant", elId);
        if (scroll) {
          var el = document.getElementById(elId);
          if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
        }
      } else {
        a.removeAttribute("aria-activedescendant");
      }
    }

    function moveActive(delta) {
      if (!visible.length) return;
      var start = activeIdx === -1 ? (delta > 0 ? -1 : 0) : activeIdx;
      var next = -1;
      var i = start;
      for (var n = 0; n < visible.length; n++) {
        i += delta;
        if (i < 0) i = visible.length - 1;
        if (i >= visible.length) i = 0;
        if (!visible[i].opt.disabled) { next = i; break; }
      }
      if (next !== -1) { activeIdx = next; updateActive(true); }
    }

    function positionPopover() {
      popover.classList.remove("is-above", "is-flip-inline");
      listEl.style.maxHeight = "";
      var rect = trigger.getBoundingClientRect();
      var vh = window.innerHeight;
      var vw = window.innerWidth;
      var popH = popover.offsetHeight || 300;
      var below = vh - rect.bottom - 10;
      var above = rect.top - 10;
      if (below < popH && above > below) popover.classList.add("is-above");
      var avail = (popover.classList.contains("is-above") ? above : below) - (searchInput ? 52 : 14);
      listEl.style.maxHeight = Math.max(88, Math.min(260, Math.floor(avail))) + "px";
      var pr = popover.getBoundingClientRect();
      if (pr.left < 8) popover.classList.add("is-flip-inline");
      pr = popover.getBoundingClientRect();
      if (pr.right > vw - 8 && !popover.classList.contains("is-flip-inline")) popover.classList.add("is-flip-inline");
    }

    function closeAllExcept(except) {
      instances.forEach(function (inst) { if (inst !== api && inst !== except && inst._isOpen()) inst.close(false); });
    }

    function open(preferLast) {
      if (isOpen) return;
      closeAllExcept(api);
      isOpen = true;
      popover.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      if (searchInput) {
        searchTerm = "";
        searchInput.value = "";
        searchInput.setAttribute("aria-expanded", "true");
      }
      renderOptions();
      if (visible.length) {
        activeIdx = -1;
        for (var i = 0; i < visible.length; i++) {
          if (!visible[i].opt.disabled && visible[i].opt.value === value) { activeIdx = i; break; }
        }
        if (activeIdx === -1) activeIdx = preferLast ? lastEnabledIndex() : firstEnabledIndex();
      } else {
        activeIdx = -1;
      }
      positionPopover();
      updateActive(false);
      if (searchInput) searchInput.focus(); else trigger.focus();
      updateActive(true);
    }

    function close(returnFocus) {
      if (!isOpen) return;
      isOpen = false;
      popover.hidden = true;
      popover.classList.remove("is-above", "is-flip-inline");
      trigger.setAttribute("aria-expanded", "false");
      if (searchInput) searchInput.setAttribute("aria-expanded", "false");
      activeDescendantEl().removeAttribute("aria-activedescendant");
      listEl.querySelectorAll(".les-select-option.is-active").forEach(function (li) { li.classList.remove("is-active"); });
      if (returnFocus === true) trigger.focus();
    }

    function chooseActive() {
      if (activeIdx < 0 || !visible[activeIdx]) return;
      selectOption(visible[activeIdx].opt);
    }

    function selectOption(opt) {
      if (!opt || opt.disabled) return;
      var changed = value !== opt.value;
      value = opt.value;
      syncValueLabel();
      listEl.querySelectorAll(".les-select-option").forEach(function (li) {
        var o = options[Number(li.getAttribute("data-oid"))];
        li.setAttribute("aria-selected", o && o.value === value ? "true" : "false");
      });
      close(true);
      if (changed) opts.onChange(value, optionById(value));
    }

    /* ---------- events ---------- */
    trigger.addEventListener("click", function () {
      if (isOpen) close(true); else open(false);
    });

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        searchTerm = searchInput.value;
        renderOptions();
        activeIdx = visible.length ? (function () { for (var i = 0; i < visible.length; i++) if (!visible[i].opt.disabled) return i; return -1; })() : -1;
        updateActive(false);
        positionPopover();
      });
    }

    mount.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (isOpen) { e.preventDefault(); e.stopPropagation(); close(true); }
        return;
      }
      if (e.key === "Tab") { if (isOpen) close(false); return; }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!isOpen) open(false); else moveActive(1);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) open(true); else moveActive(-1);
        return;
      }
      if (isOpen && (e.key === "Home" || e.key === "End")) {
        e.preventDefault();
        if (e.key === "Home") { var f = firstEnabledIndex(); if (f !== -1) { activeIdx = f; updateActive(true); } }
        else { var l = lastEnabledIndex(); if (l !== -1) { activeIdx = l; updateActive(true); } }
        return;
      }
      if (isOpen && (e.key === "Enter" || (e.key === " " && e.target !== searchInput))) {
        e.preventDefault();
        chooseActive();
        return;
      }
      if (isOpen && e.key === " " && e.target === trigger) {
        e.preventDefault();
        chooseActive();
        return;
      }
      /* Type-ahead when closed (or while searching via keyboard on the trigger) */
      if (!isOpen && e.target === trigger && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var ch = normalized(e.key);
        if (!ch) return;
        var startAt = 0;
        for (var i = 0; i < options.length; i++) if (options[i].value === value) { startAt = i + 1; break; }
        for (var n = 0; n < options.length; n++) {
          var o = options[(startAt + n) % options.length];
          if (!o.disabled && normalized(o.label).indexOf(ch) === 0) {
            e.preventDefault();
            selectOption(o);
            break;
          }
        }
      }
    });

    listEl.addEventListener("mousedown", function (e) { e.preventDefault(); });
    listEl.addEventListener("click", function (e) {
      var li = e.target.closest ? e.target.closest(".les-select-option") : null;
      if (!li) return;
      var o = options[Number(li.getAttribute("data-oid"))];
      if (!o || o.disabled) return;
      selectOption(o);
    });
    listEl.addEventListener("mousemove", function (e) {
      var li = e.target.closest ? e.target.closest(".les-select-option") : null;
      if (!li) return;
      var idx = Array.prototype.indexOf.call(listEl.children, li);
      if (idx !== activeIdx && visible[idx] && !visible[idx].opt.disabled) { activeIdx = idx; updateActive(false); }
    });

    function onDocPointerDown(e) {
      if (isOpen && !mount.contains(e.target)) close(false);
    }
    function onScrollCapture(e) {
      if (isOpen && e.target && mount.contains(e.target)) return;
      if (isOpen) close(false);
    }
    function onResize() { if (isOpen) close(false); }
    document.addEventListener("pointerdown", onDocPointerDown, true);
    window.addEventListener("scroll", onScrollCapture, true);
    window.addEventListener("resize", onResize);
    mount.addEventListener("focusout", function (e) {
      if (isOpen && !mount.contains(e.relatedTarget)) close(false);
    });

    /* ---------- public API ---------- */
    var api = {
      id: id,
      root: mount,
      trigger: trigger,
      getValue: function () { return value; },
      getLabel: function () { var o = selectedOption(); return o ? o.label : ""; },
      setValue: function (v, silent) {
        var o = optionById(v);
        value = o ? v : value;
        syncValueLabel();
        if (isOpen) renderOptions();
        return o != null;
      },
      setOptions: function (list, keepValue) {
        options = (list || []).map(function (o) { return Object.assign({}, o); });
        if (!keepValue || !optionById(value)) {
          var firstEnabled = options.find(function (o) { return !o.disabled; });
          value = firstEnabled ? firstEnabled.value : "";
        }
        syncValueLabel();
        if (isOpen) { renderOptions(); positionPopover(); }
      },
      open: function () { open(false); },
      close: function (returnFocus) { close(returnFocus); },
      refresh: function () { syncValueLabel(); if (isOpen) { renderOptions(); positionPopover(); } },
      destroy: function () {
        document.removeEventListener("pointerdown", onDocPointerDown, true);
        window.removeEventListener("scroll", onScrollCapture, true);
        window.removeEventListener("resize", onResize);
        instances = instances.filter(function (x) { return x !== api; });
        mount.innerHTML = "";
        mount.classList.remove("les-select");
      },
      _isOpen: function () { return isOpen; }
    };

    syncValueLabel();
    instances.push(api);
    return api;
  }

  window.LESSelect = {
    create: create,
    closeAll: function () { instances.forEach(function (inst) { inst.close(false); }); }
  };
})();
