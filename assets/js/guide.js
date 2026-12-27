
/* ==========================================================================
   01URKOA Shared UI Controller (window.AppUI)
   ========================================================================== */
(function () {
  "use strict";

  var KEYS = {
    theme: "v2_01urkoa_theme",
    font: "v2_01urkoa_fontsize",
    density: "v2_01urkoa_density",
    imgFilter: "v2_01urkoa_imgfilter"
  };

  var THEME_COLORS = {
    light: "#F6F7FB",
    sepia: "#EFE6D5",
    dark: "#0D1117"
  };

  var ZOOM_LEVELS = [1, 1.75, 2.5];
  var DEFAULT_FONT = 16;
  var MIN_FONT = 13;
  var MAX_FONT = 20;

  var state = {
    theme: "light",
    font: DEFAULT_FONT,
    density: "comfortable",
    imgFilter: "invert",
    lbZoom: 1,
    lbBaseWidth: 0,
    initialized: false,
    callbacks: {}
  };

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, String(val)); } catch (_) {}
  }

  function getSystemTheme() {
    return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark"
      : "light";
  }

  function supportsNativePopover() {
    return typeof HTMLElement !== "undefined" && Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover");
  }

  function supportsDialogClosedBy() {
    return typeof HTMLDialogElement !== "undefined" && ("closedBy" in HTMLDialogElement.prototype);
  }

  // ---------------- Theme, Font, Density & Diagram Filter ----------------
  function syncMetaTags(theme) {
    var mcs = document.querySelector('meta[name="color-scheme"]');
    if (mcs) mcs.setAttribute("content", theme === "dark" ? "dark" : "light");
    var mtc = document.querySelector('meta[name="theme-color"]');
    if (!mtc) {
      mtc = document.createElement("meta");
      mtc.setAttribute("name", "theme-color");
      document.head.appendChild(mtc);
    }
    mtc.setAttribute("content", THEME_COLORS[theme] || THEME_COLORS.light);
  }

  function setTheme(theme, persist) {
    if (theme !== "light" && theme !== "sepia" && theme !== "dark") theme = "light";
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    syncMetaTags(theme);

    var btns = document.querySelectorAll("[data-set-theme]");
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute("data-set-theme") === theme;
      btns[i].classList.toggle("active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }

    if (persist !== false) safeSet(KEYS.theme, theme);
    if (typeof state.callbacks.onThemeChange === "function") {
      state.callbacks.onThemeChange(theme);
    }
    return theme;
  }

  function setFontSize(px, persist) {
    var val = parseFloat(px);
    if (isNaN(val)) val = DEFAULT_FONT;
    val = Math.round(Math.max(MIN_FONT, Math.min(MAX_FONT, val)));
    state.font = val;
    document.documentElement.style.setProperty("--base-font", val + "px");

    var pct = Math.round((val / DEFAULT_FONT) * 100) + "%";
    var readout = document.getElementById("font-readout");
    if (readout) readout.textContent = pct;
    var pxReadout = document.getElementById("font-px-readout");
    if (pxReadout) pxReadout.textContent = val + " px";

    var dec = document.getElementById("font-dec");
    var inc = document.getElementById("font-inc");
    if (dec) dec.disabled = val <= MIN_FONT;
    if (inc) inc.disabled = val >= MAX_FONT;

    if (persist !== false) safeSet(KEYS.font, val);
    if (typeof state.callbacks.onFontChange === "function") {
      state.callbacks.onFontChange(val);
    }
    return val;
  }

  function setDensity(density, persist) {
    if (density !== "compact" && density !== "comfortable") density = "comfortable";
    state.density = density;
    document.documentElement.setAttribute("data-density", density);

    var btns = document.querySelectorAll("[data-set-density]");
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute("data-set-density") === density;
      btns[i].classList.toggle("active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }

    if (persist !== false) safeSet(KEYS.density, density);
    if (typeof state.callbacks.onDensityChange === "function") {
      state.callbacks.onDensityChange(density);
    }
    return density;
  }

  function setImgFilter(mode, persist) {
    if (mode !== "original" && mode !== "invert") mode = "invert";
    state.imgFilter = mode;
    document.documentElement.setAttribute("data-img-filter", mode);

    var btns = document.querySelectorAll("[data-set-img-filter]");
    for (var i = 0; i < btns.length; i++) {
      var active = btns[i].getAttribute("data-set-img-filter") === mode;
      btns[i].classList.toggle("active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }

    var lbBtn = document.getElementById("lb-invert-btn");
    if (lbBtn) {
      var isOriginal = mode === "original";
      lbBtn.setAttribute("aria-pressed", isOriginal ? "true" : "false");
      lbBtn.textContent = isOriginal ? "Sfondo Scuro" : "Originale";
    }

    if (persist !== false) safeSet(KEYS.imgFilter, mode);
    return mode;
  }

  function toggleImgFilter() {
    return setImgFilter(state.imgFilter === "invert" ? "original" : "invert", true);
  }

  // ---------------- Dialog Light-Dismiss Fallback (Safari / older engines) ----------------
  function bindDialogLightDismiss(dialog) {
    if (!dialog || dialog.dataset.lbDismissBound === "1") return;
    dialog.dataset.lbDismissBound = "1";

    dialog.addEventListener("close", function () {
      dialog.returnValue = "";
    });

    if (!supportsDialogClosedBy()) {
      var pressedOutside = false;
      function isOutside(ev) {
        var r = dialog.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      }
      dialog.addEventListener("pointerdown", function (ev) {
        pressedOutside = isOutside(ev);
      });
      dialog.addEventListener("pointerup", function (ev) {
        if (pressedOutside && isOutside(ev) && dialog.open) {
          dialog.close();
        }
        pressedOutside = false;
      });
    }
  }

  // ---------------- Settings Popover Controller ----------------
  function getSettingsEls() {
    return {
      pop: document.getElementById("settings-popover"),
      btn: document.getElementById("settings-btn"),
      closeBtn: document.getElementById("settings-close-btn")
    };
  }

  function isSettingsOpen() {
    var els = getSettingsEls();
    if (!els.pop) return false;
    if (supportsNativePopover()) {
      try { return els.pop.matches(":popover-open"); } catch (_) {}
    }
    return els.pop.classList.contains("is-open");
  }

  function openSettings() {
    var els = getSettingsEls();
    if (!els.pop) return;
    if (supportsNativePopover()) {
      try { if (!els.pop.matches(":popover-open")) els.pop.showPopover(); } catch (_) {}
    } else {
      els.pop.classList.add("is-open");
      if (els.btn) els.btn.setAttribute("aria-expanded", "true");
    }
  }

  function closeSettings(returnFocus) {
    var els = getSettingsEls();
    if (!els.pop) return;
    if (supportsNativePopover()) {
      try { if (els.pop.matches(":popover-open")) els.pop.hidePopover(); } catch (_) {}
    } else {
      els.pop.classList.remove("is-open");
      if (els.btn) els.btn.setAttribute("aria-expanded", "false");
    }
    if (returnFocus && els.btn) els.btn.focus();
  }

  function toggleSettings() {
    if (isSettingsOpen()) closeSettings(false);
    else openSettings();
  }

  function initSettingsPopover() {
    var els = getSettingsEls();
    if (!els.pop || !els.btn) return;

    if (supportsNativePopover()) {
      els.pop.addEventListener("toggle", function (ev) {
        var open = ev.newState === "open";
        els.btn.setAttribute("aria-expanded", open ? "true" : "false");
      });
      if (els.closeBtn) {
        els.closeBtn.addEventListener("click", function () {
          closeSettings(true);
        });
      }
    } else {
      // Lightweight zero-dependency fallback when Popover API is unavailable
      els.btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleSettings();
      });
      if (els.closeBtn) {
        els.closeBtn.addEventListener("click", function () {
          closeSettings(true);
        });
      }
      document.addEventListener("click", function (ev) {
        if (!isSettingsOpen()) return;
        if (els.pop.contains(ev.target) || els.btn.contains(ev.target)) return;
        closeSettings(false);
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && isSettingsOpen()) {
          closeSettings(true);
        }
      });
    }
  }

  // ---------------- Zoomable <dialog> Lightbox Controller ----------------
  function getLightboxEls() {
    return {
      dlg: document.getElementById("app-lightbox"),
      vp: document.getElementById("app-lightbox-viewport"),
      img: document.getElementById("app-lightbox-img"),
      title: document.getElementById("lightbox-title"),
      cap: document.getElementById("app-lightbox-caption"),
      closeBtn: document.getElementById("lb-close-btn"),
      invertBtn: document.getElementById("lb-invert-btn")
    };
  }

  function applyLightboxZoom(level) {
    var els = getLightboxEls();
    if (!els.img || !els.vp) return;
    var z = parseFloat(level);
    if (isNaN(z) || z <= 1.01) z = 1;
    state.lbZoom = z;

    if (z === 1) {
      els.vp.setAttribute("data-zoomed", "false");
      els.img.style.width = "";
      els.vp.scrollTop = 0;
      els.vp.scrollLeft = 0;
    } else {
      var baseW = state.lbBaseWidth || els.img.getBoundingClientRect().width || Math.min(els.vp.clientWidth - 32, 900);
      if (baseW > 0) state.lbBaseWidth = baseW;
      var targetW = Math.round(state.lbBaseWidth * z);
      els.vp.setAttribute("data-zoomed", "true");
      els.img.style.width = targetW + "px";
      requestAnimationFrame(function () {
        els.vp.scrollLeft = Math.max(0, Math.round((els.vp.scrollWidth - els.vp.clientWidth) / 2));
        els.vp.scrollTop = Math.max(0, Math.round((els.vp.scrollHeight - els.vp.clientHeight) / 2));
      });
    }

    var btns = document.querySelectorAll("[data-lb-zoom]");
    for (var i = 0; i < btns.length; i++) {
      var bz = parseFloat(btns[i].getAttribute("data-lb-zoom"));
      var active = Math.abs(bz - z) < 0.05;
      btns[i].classList.toggle("active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function cycleLightboxZoom() {
    var idx = 0;
    for (var i = 0; i < ZOOM_LEVELS.length; i++) {
      if (Math.abs(ZOOM_LEVELS[i] - state.lbZoom) < 0.05) {
        idx = i;
        break;
      }
    }
    var next = ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length];
    applyLightboxZoom(next);
  }

  function openLightbox(src, caption) {
    var els = getLightboxEls();
    if (!els.dlg || !els.img || !src) return;

    var capText = (caption || "").trim() || "Diagramma ad alta risoluzione (300 DPI)";
    els.img.style.width = "";
    state.lbBaseWidth = 0;
    state.lbZoom = 1;
    els.img.src = src;
    els.img.alt = capText;
    if (els.title) els.title.textContent = capText;
    if (els.cap) els.cap.textContent = capText;

    if (!els.dlg.open) {
      if (typeof els.dlg.showModal === "function") els.dlg.showModal();
      else els.dlg.setAttribute("open", "");
    }

    applyLightboxZoom(1);
    requestAnimationFrame(function () {
      var w = els.img.getBoundingClientRect().width;
      if (w > 40) state.lbBaseWidth = w;
    });
  }

  function closeLightbox() {
    var els = getLightboxEls();
    if (!els.dlg || !els.dlg.open) return;
    if (typeof els.dlg.close === "function") els.dlg.close();
    else els.dlg.removeAttribute("open");
  }

  function initLightbox() {
    var els = getLightboxEls();
    if (!els.dlg) return;
    bindDialogLightDismiss(els.dlg);

    if (els.closeBtn) {
      els.closeBtn.addEventListener("click", closeLightbox);
    }
    if (els.invertBtn) {
      els.invertBtn.addEventListener("click", toggleImgFilter);
    }

    var zBtns = els.dlg.querySelectorAll("[data-lb-zoom]");
    for (var i = 0; i < zBtns.length; i++) {
      zBtns[i].addEventListener("click", function () {
        applyLightboxZoom(this.getAttribute("data-lb-zoom"));
      });
    }

    if (els.img) {
      var lastTap = 0;
      var zoomBeforeTap = 1;
      els.img.addEventListener("click", function () {
        var now = Date.now();
        if (now - lastTap < 300) {
          applyLightboxZoom(zoomBeforeTap <= 1.05 ? 2.5 : 1);
          lastTap = 0;
          return;
        }
        zoomBeforeTap = state.lbZoom;
        lastTap = now;
        cycleLightboxZoom();
      });
      els.img.addEventListener("load", function () {
        if (state.lbZoom === 1) {
          var w = els.img.getBoundingClientRect().width;
          if (w > 40) state.lbBaseWidth = w;
        }
      });
    }

    // Delegated click for all static & dynamically mounted 300 DPI figures
    document.addEventListener("click", function (ev) {
      var targetImg = ev.target && ev.target.closest ? ev.target.closest("img.zoomable-img") : null;
      if (!targetImg) return;
      var fig = targetImg.closest("figure");
      var capEl = fig ? fig.querySelector("figcaption") : null;
      var caption = (capEl && capEl.textContent) ? capEl.textContent.trim() : (targetImg.getAttribute("alt") || "");
      openLightbox(targetImg.currentSrc || targetImg.getAttribute("src"), caption);
    });
  }

  // ---------------- Accessible Scroll Wrapper Enhancement ----------------
  function enhanceScrollWrappers(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll(".scroll-x-wrap, .table-scroll, .sim-table-wrap");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
      if (!el.hasAttribute("role")) el.setAttribute("role", "region");
      if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby")) {
        el.setAttribute("aria-label", "Contenuto scorrevole orizzontalmente");
      }
    }
  }

  // ---------------- Control Binding & Boot ----------------
  function bindAppearanceControls() {
    document.addEventListener("click", function (ev) {
      var target = ev.target;
      if (!target || !target.closest) return;

      var themeBtn = target.closest("[data-set-theme]");
      if (themeBtn) {
        setTheme(themeBtn.getAttribute("data-set-theme"), true);
        return;
      }

      var densBtn = target.closest("[data-set-density]");
      if (densBtn) {
        setDensity(densBtn.getAttribute("data-set-density"), true);
        return;
      }

      var imgBtn = target.closest("[data-set-img-filter]");
      if (imgBtn) {
        setImgFilter(imgBtn.getAttribute("data-set-img-filter"), true);
        return;
      }

      var fontBtn = target.closest("#font-dec, #font-rst, #font-inc");
      if (fontBtn) {
        if (fontBtn.id === "font-dec") setFontSize(state.font - 1, true);
        else if (fontBtn.id === "font-inc") setFontSize(state.font + 1, true);
        else setFontSize(DEFAULT_FONT, true);
      }
    });
  }

  function init(options) {
    if (options && typeof options === "object") {
      state.callbacks = options;
    }
    if (state.initialized) return AppUI;
    state.initialized = true;

    // 1. Restore saved preferences (or respect OS color scheme if unset)
    var savedTheme = safeGet(KEYS.theme);
    if (savedTheme === "light" || savedTheme === "sepia" || savedTheme === "dark") {
      setTheme(savedTheme, false);
    } else {
      setTheme(getSystemTheme(), false);
    }

    var savedFont = parseFloat(safeGet(KEYS.font));
    setFontSize(isNaN(savedFont) ? DEFAULT_FONT : savedFont, false);

    var savedDensity = safeGet(KEYS.density);
    setDensity((savedDensity === "compact" || savedDensity === "comfortable") ? savedDensity : "comfortable", false);

    var savedImgFilter = safeGet(KEYS.imgFilter);
    setImgFilter((savedImgFilter === "original" || savedImgFilter === "invert") ? savedImgFilter : "invert", false);

    // 2. React to OS color-scheme changes only when no manual override is stored
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onSysChange = function (e) {
        if (!safeGet(KEYS.theme)) {
          setTheme(e.matches ? "dark" : "light", false);
        }
      };
      if (typeof mq.addEventListener === "function") mq.addEventListener("change", onSysChange);
      else if (typeof mq.addListener === "function") mq.addListener(onSysChange);
    }

    // 3. Keep Guide & Simulator synced live across open browser tabs
    window.addEventListener("storage", function (ev) {
      if (!ev || !ev.key) return;
      if (ev.key === KEYS.theme && ev.newValue) setTheme(ev.newValue, false);
      else if (ev.key === KEYS.font && ev.newValue) setFontSize(ev.newValue, false);
      else if (ev.key === KEYS.density && ev.newValue) setDensity(ev.newValue, false);
      else if (ev.key === KEYS.imgFilter && ev.newValue) setImgFilter(ev.newValue, false);
    });

    // 4. Bind appearance controls, popover, lightbox & any light-dismiss dialogs
    bindAppearanceControls();
    initSettingsPopover();
    initLightbox();
    enhanceScrollWrappers(document);

    var dialogs = document.querySelectorAll('dialog[closedby="any"]');
    for (var i = 0; i < dialogs.length; i++) {
      bindDialogLightDismiss(dialogs[i]);
    }

    return AppUI;
  }

  var AppUI = {
    KEYS: KEYS,
    THEME_COLORS: THEME_COLORS,
    init: init,
    getTheme: function () { return state.theme; },
    setTheme: setTheme,
    getFontSize: function () { return state.font; },
    setFontSize: setFontSize,
    getDensity: function () { return state.density; },
    setDensity: setDensity,
    getImgFilter: function () { return state.imgFilter; },
    setImgFilter: setImgFilter,
    toggleImgFilter: toggleImgFilter,
    openSettings: openSettings,
    closeSettings: closeSettings,
    toggleSettings: toggleSettings,
    openLightbox: openLightbox,
    closeLightbox: closeLightbox,
    setLightboxZoom: applyLightboxZoom,
    bindDialogLightDismiss: bindDialogLightDismiss,
    enhanceScrollWrappers: enhanceScrollWrappers
  };

  window.AppUI = AppUI;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { AppUI.init(); });
  } else {
    AppUI.init();
  }
})();


/* ==========================================================================
   01URKOA Study Guide Controller (Offline + Chunked Web Module Loader)
   ========================================================================== */
(function () {
  "use strict";

  var CHK_KEY = "v2_01urkoa_checklist";
  var VIEW_MODE_KEY = "v2_01urkoa_viewmode";
  var DESKTOP_BP = 1120;

  var body = document.body;
  var cfg = (window.GUIDE_WEB_CONFIG && window.GUIDE_WEB_CONFIG.chunked) ? window.GUIDE_WEB_CONFIG : null;
  var isChunked = !!cfg;

  // Core DOM handles
  var sidebar = document.getElementById("sidebar-drawer");
  var backdrop = document.getElementById("drawer-backdrop");
  var toggleSidebarBtn = document.getElementById("toggle-sidebar");
  var closeDrawerBtn = document.getElementById("close-drawer-btn");
  var host = document.getElementById("guide-modules-host");
  var pagerEl = document.getElementById("mod-pager");
  var progBar = document.getElementById("progress-bar");
  var topBtn = document.getElementById("btn-top");
  var flashBtn = document.getElementById("toggle-flash");
  var toastEl = document.getElementById("guide-load-toast");

  // Search Command Palette DOM
  var searchDialog = document.getElementById("search-dialog");
  var openSearchBtn = document.getElementById("open-search-btn");
  var closeSearchBtn = document.getElementById("search-close-btn");
  var searchInput = document.getElementById("search-input");
  var searchCount = document.getElementById("search-count");
  var searchResultsEl = document.getElementById("search-results");

  // Floating Hit Stepper DOM
  var stepperEl = document.getElementById("search-stepper");
  var stepperLabel = document.getElementById("search-stepper-label");
  var stepperPrev = document.getElementById("search-prev");
  var stepperNext = document.getElementById("search-next");
  var stepperClear = document.getElementById("search-clear");

  // TOC Filter DOM
  var tocFilterInput = document.getElementById("toc-filter");
  var tocFilterClear = document.getElementById("toc-filter-clear");
  var tocNav = document.querySelector(".toc-scroll");

  // State
  var modulesMeta = [];
  var headingToModIdx = new Map();
  var moduleCache = new Map();
  var inflightFetches = new Map();
  var currentModIdx = 0;
  var viewMode = "all"; // "module" | "all"
  var allFlashExpanded = false;
  var scrollSpyObserver = null;
  var activeHits = [];
  var activeHitIdx = -1;
  var activeSearchQuery = "";

  // Search indexes (lazy)
  var webSearchIndex = null;
  var webSearchPromise = null;
  var offlineSearchIndex = null;
  var lastPaletteResults = [];
  var selectedPaletteIdx = -1;

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (_) { return null; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, String(v)); } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
  }

  function hideToast() {
    if (!toastEl) return;
    toastEl.classList.remove("is-visible");
  }

  function isDesktop() {
    return window.innerWidth >= DESKTOP_BP;
  }

  // =========================================================================
  // 1. Metadata Bootstrap (works in BOTH Chunked Web Mode & Offline Mode)
  // =========================================================================
  function initModulesMeta() {
    if (isChunked && Array.isArray(cfg.modules)) {
      modulesMeta = cfg.modules.map(function (m, i) {
        var idx = typeof m.idx === "number" ? m.idx : (typeof m.index === "number" ? m.index : i);
        var domId = m.domId || ("mod-" + String(idx).padStart(2, "0"));
        var hIds = Array.isArray(m.headingIds) ? m.headingIds.slice() : (m.id ? [m.id] : []);
        return {
          idx: idx,
          id: m.id || hIds[0] || domId,
          domId: domId,
          title: m.title || ("Modulo " + idx),
          part: m.part || "intro",
          url: m.url || ("assets/modules/mod_" + String(idx).padStart(2, "0") + ".html"),
          headingIds: hIds
        };
      });
    } else {
      var secs = Array.from(host.querySelectorAll("section.guide-module"));
      modulesMeta = secs.map(function (sec, i) {
        var idx = parseInt(sec.getAttribute("data-mod-index") || String(i), 10);
        var hIds = Array.from(sec.querySelectorAll("h1[id], h2[id]")).map(function (h) { return h.id; });
        return {
          idx: isNaN(idx) ? i : idx,
          id: sec.getAttribute("data-mod-id") || hIds[0] || sec.id,
          domId: sec.id || ("mod-" + String(i).padStart(2, "0")),
          title: sec.getAttribute("data-mod-title") || ("Modulo " + i),
          part: sec.getAttribute("data-part") || "intro",
          url: "",
          headingIds: hIds
        };
      });
    }

    headingToModIdx.clear();
    modulesMeta.forEach(function (m) {
      headingToModIdx.set(m.domId, m.idx);
      headingToModIdx.set(m.id, m.idx);
      m.headingIds.forEach(function (hid) {
        headingToModIdx.set(hid, m.idx);
      });
    });

    // Cache any modules already present in DOM (e.g., mod-00 in chunked mode)
    host.querySelectorAll("section.guide-module").forEach(function (sec) {
      var idx = parseInt(sec.getAttribute("data-mod-index") || "0", 10);
      if (!isNaN(idx) && !moduleCache.has(idx)) {
        moduleCache.set(idx, sec.outerHTML);
      }
    });
  }

  // =========================================================================
  // 2. Responsive Drawer & Desktop Sidebar Controller
  // =========================================================================
  function syncToggleAria() {
    if (!toggleSidebarBtn) return;
    var open = isDesktop() ? !body.classList.contains("sidebar-collapsed") : body.classList.contains("drawer-open");
    toggleSidebarBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function openMobileDrawer() {
    if (isDesktop()) return;
    body.classList.add("drawer-open");
    syncToggleAria();
    if (closeDrawerBtn) closeDrawerBtn.focus();
  }

  function closeMobileDrawer(returnFocus) {
    if (!body.classList.contains("drawer-open")) return;
    body.classList.remove("drawer-open");
    syncToggleAria();
    if (returnFocus && toggleSidebarBtn) toggleSidebarBtn.focus();
  }

  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener("click", function () {
      if (isDesktop()) {
        body.classList.toggle("sidebar-collapsed");
        syncToggleAria();
      } else {
        if (body.classList.contains("drawer-open")) closeMobileDrawer(false);
        else openMobileDrawer();
      }
    });
  }
  if (closeDrawerBtn) {
    closeDrawerBtn.addEventListener("click", function () { closeMobileDrawer(true); });
  }
  if (backdrop) {
    backdrop.addEventListener("click", function () { closeMobileDrawer(false); });
  }
  window.addEventListener("resize", function () {
    if (isDesktop() && body.classList.contains("drawer-open")) {
      body.classList.remove("drawer-open");
    }
    syncToggleAria();
  }, { passive: true });
  syncToggleAria();

  // =========================================================================
  // 3. Collapsible TOC + Quick Filter + Active Sync
  // =========================================================================
  function setGroupExpanded(groupEl, expanded) {
    if (!groupEl) return;
    groupEl.classList.toggle("is-expanded", expanded);
    var btn = groupEl.querySelector(".toc-caret-btn");
    if (btn) btn.setAttribute("aria-expanded", expanded ? "true" : "false");
  }

  if (tocNav) {
    tocNav.addEventListener("click", function (ev) {
      var caret = ev.target && ev.target.closest ? ev.target.closest(".toc-caret-btn") : null;
      if (caret) {
        var grp = caret.closest(".toc-group");
        setGroupExpanded(grp, !grp.classList.contains("is-expanded"));
        return;
      }
    });
  }

  function setActiveTocTarget(secId, modIdx) {
    if (!tocNav) return;
    var links = tocNav.querySelectorAll(".toc-link");
    var activeLink = null;
    for (var i = 0; i < links.length; i++) {
      var l = links[i];
      var match = secId && l.getAttribute("data-target") === secId;
      l.classList.toggle("active", !!match);
      if (match) activeLink = l;
    }
    if (!activeLink && typeof modIdx === "number") {
      activeLink = tocNav.querySelector('.toc-group[data-mod-index="' + modIdx + '"] .toc-h1');
      if (activeLink) activeLink.classList.add("active");
    }
    if (activeLink) {
      var grp = activeLink.closest(".toc-group");
      if (grp && !grp.classList.contains("is-expanded")) {
        setGroupExpanded(grp, true);
      }
      try {
        activeLink.scrollIntoView({ block: "nearest" });
      } catch (_) {}
    }
  }

  // Instant TOC filter
  function filterToc(rawQuery) {
    if (!tocNav) return;
    var q = (rawQuery || "").trim().toLowerCase();
    if (tocFilterClear) tocFilterClear.classList.toggle("is-visible", q.length > 0);

    var oldEmpty = tocNav.querySelector(".toc-empty-msg");
    if (oldEmpty) oldEmpty.remove();

    var groups = Array.from(tocNav.querySelectorAll(".toc-group"));
    var partHdrs = Array.from(tocNav.querySelectorAll(".toc-part-hdr"));
    var preLinks = Array.from(tocNav.querySelectorAll(".toc-pre-link"));

    if (!q) {
      groups.forEach(function (g) {
        g.classList.remove("is-filtered-out");
        g.querySelectorAll(".toc-link").forEach(function (l) { l.classList.remove("is-filtered-out"); });
        var idx = parseInt(g.getAttribute("data-mod-index") || "-1", 10);
        setGroupExpanded(g, idx === currentModIdx);
      });
      partHdrs.forEach(function (h) { h.classList.remove("is-filtered-out"); });
      preLinks.forEach(function (l) { l.classList.remove("is-filtered-out"); });
      return;
    }

    var visibleParts = new Set();
    var anyVisible = false;

    preLinks.forEach(function (l) {
      var ok = l.textContent.toLowerCase().indexOf(q) !== -1;
      l.classList.toggle("is-filtered-out", !ok);
      if (ok) { visibleParts.add("intro"); anyVisible = true; }
    });

    groups.forEach(function (g) {
      var h1 = g.querySelector(".toc-h1");
      var h2s = Array.from(g.querySelectorAll(".toc-h2"));
      var h1Match = h1 && h1.textContent.toLowerCase().indexOf(q) !== -1;
      var anyH2 = false;
      h2s.forEach(function (l) {
        var m = h1Match || l.textContent.toLowerCase().indexOf(q) !== -1;
        l.classList.toggle("is-filtered-out", !m);
        if (m) anyH2 = true;
      });
      var showGrp = h1Match || anyH2;
      g.classList.toggle("is-filtered-out", !showGrp);
      if (showGrp) {
        setGroupExpanded(g, anyH2);
        visibleParts.add(g.getAttribute("data-part") || "intro");
        anyVisible = true;
      }
    });

    partHdrs.forEach(function (h) {
      h.classList.toggle("is-filtered-out", !visibleParts.has(h.getAttribute("data-part")));
    });

    if (!anyVisible) {
      var empty = document.createElement("div");
      empty.className = "toc-empty-msg";
      empty.textContent = "Nessun capitolo corrisponde a \"" + rawQuery.trim() + "\"";
      tocNav.appendChild(empty);
    }
  }

  if (tocFilterInput) {
    tocFilterInput.addEventListener("input", function () { filterToc(tocFilterInput.value); });
  }
  if (tocFilterClear) {
    tocFilterClear.addEventListener("click", function () {
      tocFilterInput.value = "";
      filterToc("");
      tocFilterInput.focus();
    });
  }

  // =========================================================================
  // 4. Checklist Persistence (re-bindable after module swaps)
  // =========================================================================
  function initChecklistInScope(scope) {
    var root = scope || host;
    var chkBoxes = Array.from(root.querySelectorAll(".chk-box"));
    if (!chkBoxes.length) return;

    var chkCountEl = root.querySelector("#chk-count");
    var chkFillEl = root.querySelector("#chk-progress-fill");
    var resetBtn = root.querySelector("#chk-reset");
    var chkState = {};
    try { chkState = JSON.parse(safeGet(CHK_KEY) || "{}"); } catch (_) { chkState = {}; }

    function updateUI() {
      var done = chkBoxes.filter(function (cb) { return cb.checked; }).length;
      var total = chkBoxes.length;
      if (chkCountEl) chkCountEl.textContent = done + " / " + total;
      if (chkFillEl) chkFillEl.style.width = (total > 0 ? Math.round((done / total) * 100) : 0) + "%";
    }

    chkBoxes.forEach(function (cb) {
      var id = cb.getAttribute("data-id");
      cb.checked = !!chkState[id];
      if (cb.dataset.chkBound === "1") return;
      cb.dataset.chkBound = "1";
      cb.addEventListener("change", function () {
        chkState[id] = cb.checked;
        safeSet(CHK_KEY, JSON.stringify(chkState));
        updateUI();
      });
    });
    updateUI();

    if (resetBtn && resetBtn.dataset.chkBound !== "1") {
      resetBtn.dataset.chkBound = "1";
      resetBtn.addEventListener("click", function () {
        chkState = {};
        try { localStorage.removeItem(CHK_KEY); } catch (_) {}
        chkBoxes.forEach(function (cb) { cb.checked = false; });
        updateUI();
      });
    }
  }

  // =========================================================================
  // 5. Global Flashcards Toggle
  // =========================================================================
  function syncFlashcardsInScope(scope) {
    if (!allFlashExpanded) return;
    (scope || host).querySelectorAll("details.flashcard").forEach(function (d) {
      d.open = true;
    });
  }

  if (flashBtn) {
    flashBtn.addEventListener("click", function () {
      allFlashExpanded = !allFlashExpanded;
      host.querySelectorAll("details.flashcard").forEach(function (d) {
        d.open = allFlashExpanded;
      });
      var lbl = flashBtn.querySelector(".flash-btn-text");
      if (lbl) lbl.textContent = allFlashExpanded ? "Chiudi tutte le Flashcard" : "Apri tutte le Flashcard";
      else flashBtn.textContent = allFlashExpanded ? "Chiudi Flash" : "Apri Flash";
      flashBtn.setAttribute("aria-pressed", allFlashExpanded ? "true" : "false");
    });
  }

  // =========================================================================
  // 6. Scroll-Spy, Progress Bar & Floating Back-to-Top
  // =========================================================================
  function setupScrollSpy() {
    if (scrollSpyObserver) {
      scrollSpyObserver.disconnect();
      scrollSpyObserver = null;
    }
    if (!("IntersectionObserver" in window)) return;

    var headings = Array.from(host.querySelectorAll("h1[id], h2[id]"));
    if (!headings.length) return;

    scrollSpyObserver = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          var id = entries[i].target.id;
          var mIdx = headingToModIdx.has(id) ? headingToModIdx.get(id) : currentModIdx;
          currentModIdx = mIdx;
          setActiveTocTarget(id, mIdx);
          break;
        }
      }
    }, { rootMargin: "-68px 0px -72% 0px", threshold: 0 });

    headings.forEach(function (h) { scrollSpyObserver.observe(h); });
  }

  function updateScrollChrome() {
    var scrollY = window.scrollY || window.pageYOffset || 0;
    var docH = document.documentElement.scrollHeight - window.innerHeight;
    if (progBar && !progBar.classList.contains("is-loading")) {
      var pct = docH > 0 ? Math.min(100, (scrollY / docH) * 100) : 0;
      progBar.style.width = pct.toFixed(1) + "%";
    }
    if (topBtn) {
      topBtn.classList.toggle("is-visible", scrollY > 320);
    }
  }

  window.addEventListener("scroll", updateScrollChrome, { passive: true });
  if (topBtn) {
    topBtn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // =========================================================================
  // 7. Prev / Next Module Pager & Chunked Web Module Loader
  // =========================================================================
  function renderModulePager() {
    if (!pagerEl) return;
    if (!isChunked || viewMode !== "module" || !modulesMeta.length) {
      // In full-document mode, render a compact Simulator CTA footer
      var simHref = (document.getElementById("sim-link") && document.getElementById("sim-link").getAttribute("href")) || "Simulatore_Esame_01URKOA.html";
      pagerEl.hidden = false;
      pagerEl.innerHTML =
        '<button type="button" class="mod-pager-card" data-pager-top="1">' +
          '<span class="mod-pager-dir">↑ Inizio guida</span>' +
          '<span class="mod-pager-title">Torna alla copertina &amp; Sezione 0</span>' +
        '</button>' +
        '<a href="' + escapeHtml(simHref) + '" class="mod-pager-card is-next is-cta">' +
          '<span class="mod-pager-dir">Mettiti alla prova →</span>' +
          '<span class="mod-pager-title">Apri il Simulatore d\'Esame 01URKOA (30 + 90 min)</span>' +
        '</a>';
      return;
    }

    var prev = currentModIdx > 0 ? modulesMeta[currentModIdx - 1] : null;
    var next = currentModIdx + 1 < modulesMeta.length ? modulesMeta[currentModIdx + 1] : null;
    var simUrl = (document.getElementById("sim-link") && document.getElementById("sim-link").getAttribute("href")) || "simulatore.html";

    var leftHtml = prev
      ? '<button type="button" class="mod-pager-card" data-load-mod="' + prev.idx + '">' +
          '<span class="mod-pager-dir">← Modulo precedente</span>' +
          '<span class="mod-pager-title">' + escapeHtml(prev.title) + '</span>' +
        '</button>'
      : '<span class="mod-pager-spacer"></span>';

    var rightHtml = next
      ? '<button type="button" class="mod-pager-card is-next" data-load-mod="' + next.idx + '">' +
          '<span class="mod-pager-dir">Modulo successivo →</span>' +
          '<span class="mod-pager-title">' + escapeHtml(next.title) + '</span>' +
        '</button>'
      : '<a href="' + escapeHtml(simUrl) + '" class="mod-pager-card is-next is-cta">' +
          '<span class="mod-pager-dir">Fine guida · Simulazione →</span>' +
          '<span class="mod-pager-title">Passa al Simulatore d\'Esame 01URKOA</span>' +
        '</a>';

    pagerEl.hidden = false;
    pagerEl.innerHTML = leftHtml + rightHtml;
  }

  if (pagerEl) {
    pagerEl.addEventListener("click", function (ev) {
      var topTrigger = ev.target && ev.target.closest ? ev.target.closest("[data-pager-top]") : null;
      if (topTrigger) {
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      var btn = ev.target && ev.target.closest ? ev.target.closest("[data-load-mod]") : null;
      if (btn) {
        var idx = parseInt(btn.getAttribute("data-load-mod"), 10);
        if (!isNaN(idx)) loadModule(idx, { scroll: true, updateHash: true });
      }
    });
  }

  function fetchModuleHtml(idx) {
    if (moduleCache.has(idx)) return Promise.resolve(moduleCache.get(idx));
    if (inflightFetches.has(idx)) return inflightFetches.get(idx);
    var meta = modulesMeta[idx];
    if (!meta || !meta.url) return Promise.resolve("");

    var p = fetch(meta.url)
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status + " (" + meta.url + ")");
        return resp.text();
      })
      .then(function (html) {
        moduleCache.set(idx, html);
        inflightFetches.delete(idx);
        return html;
      })
      .catch(function (err) {
        inflightFetches.delete(idx);
        throw err;
      });
    inflightFetches.set(idx, p);
    return p;
  }

  function prefetchAdjacent(idx) {
    if (!isChunked) return;
    var schedule = window.requestIdleCallback || function (cb) { setTimeout(cb, 320); };
    schedule(function () {
      if (idx + 1 < modulesMeta.length && !moduleCache.has(idx + 1)) {
        fetchModuleHtml(idx + 1).catch(function () {});
      }
      if (idx - 1 >= 0 && !moduleCache.has(idx - 1)) {
        fetchModuleHtml(idx - 1).catch(function () {});
      }
    });
  }

  function onContentMounted() {
    initChecklistInScope(host);
    syncFlashcardsInScope(host);
    if (window.AppUI && typeof window.AppUI.enhanceScrollWrappers === "function") {
      window.AppUI.enhanceScrollWrappers(host);
    }
    setupScrollSpy();
    renderModulePager();
    updateScrollChrome();
  }

  function scrollToElementId(targetId, instant) {
    if (!targetId) {
      window.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
      return;
    }
    var el = document.getElementById(targetId);
    if (el) {
      var det = el.closest("details.flashcard");
      if (det) det.open = true;
      el.scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
    }
  }

  function loadModule(idx, opts) {
    opts = opts || {};
    idx = Math.max(0, Math.min(modulesMeta.length - 1, idx));
    var meta = modulesMeta[idx];
    if (!meta) return Promise.resolve();

    var targetId = opts.targetId || "";

    // Full-document mode (offline or web "all" mode)
    if (!isChunked || viewMode === "all") {
      currentModIdx = idx;
      var dest = targetId || meta.id;
      setActiveTocTarget(dest, idx);
      if (opts.updateHash !== false) {
        try { history.replaceState(null, "", "#" + dest); } catch (_) {}
      }
      if (opts.scroll !== false) {
        scrollToElementId(dest, !!opts.instant);
      }
      if (opts.highlightQuery) {
        var modSec = document.getElementById(meta.domId) || host;
        highlightQueryInScope(modSec, opts.highlightQuery, opts.blockTextHint);
      }
      return Promise.resolve();
    }

    // Chunked single-module mode
    var mountedSec = host.querySelector("section.guide-module");
    var alreadyMounted = mountedSec && parseInt(mountedSec.getAttribute("data-mod-index") || "-1", 10) === idx && host.querySelectorAll("section.guide-module").length === 1;

    if (alreadyMounted) {
      currentModIdx = idx;
      setActiveTocTarget(targetId || meta.id, idx);
      if (opts.updateHash !== false) {
        try { history.replaceState(null, "", "#" + (targetId || meta.id)); } catch (_) {}
      }
      if (opts.highlightQuery) {
        highlightQueryInScope(mountedSec, opts.highlightQuery, opts.blockTextHint);
      } else if (opts.scroll !== false) {
        scrollToElementId(targetId || "", !!opts.instant);
      }
      return Promise.resolve();
    }

    if (progBar) progBar.classList.add("is-loading");
    return fetchModuleHtml(idx)
      .then(function (html) {
        if (progBar) progBar.classList.remove("is-loading");
        clearHighlights();
        host.innerHTML = html;
        currentModIdx = idx;
        onContentMounted();
        setActiveTocTarget(targetId || meta.id, idx);
        if (opts.updateHash !== false) {
          try { history.replaceState(null, "", "#" + (targetId || meta.id)); } catch (_) {}
        }
        if (opts.highlightQuery) {
          highlightQueryInScope(host, opts.highlightQuery, opts.blockTextHint);
        } else if (opts.scroll !== false) {
          scrollToElementId(targetId || "", true);
        }
        prefetchAdjacent(idx);
      })
      .catch(function (err) {
        if (progBar) progBar.classList.remove("is-loading");
        showToast("Errore caricamento modulo: " + err.message);
        setTimeout(hideToast, 3200);
      });
  }

  function loadAllModulesProgressive() {
    if (!isChunked) return Promise.resolve();
    var total = modulesMeta.length;
    var loaded = 0;
    var results = new Array(total);
    var nextIdx = 0;
    var CONCURRENCY = 4;

    if (progBar) progBar.classList.add("is-loading");
    showToast("Caricamento guida completa: 0 / " + total + " moduli…");

    function worker() {
      if (nextIdx >= total) return Promise.resolve();
      var idx = nextIdx++;
      return fetchModuleHtml(idx).then(function (html) {
        results[idx] = html;
        loaded++;
        showToast("Caricamento guida completa: " + loaded + " / " + total + " moduli…");
        return worker();
      });
    }

    var pool = [];
    for (var w = 0; w < Math.min(CONCURRENCY, total); w++) {
      pool.push(worker());
    }

    return Promise.all(pool).then(function () {
      if (progBar) progBar.classList.remove("is-loading");
      hideToast();
      clearHighlights();
      host.innerHTML = results.join("\n");
      // Mark only module 0 as above-fold; let others enjoy content-visibility:auto
      host.querySelectorAll("section.guide-module").forEach(function (sec, i) {
        sec.classList.toggle("is-above-fold", i === 0);
      });
      onContentMounted();
      var activeMeta = modulesMeta[currentModIdx];
      if (activeMeta) {
        scrollToElementId(activeMeta.id, true);
        setActiveTocTarget(activeMeta.id, currentModIdx);
      }
    }).catch(function (err) {
      if (progBar) progBar.classList.remove("is-loading");
      showToast("Errore caricamento guida completa: " + err.message);
      setTimeout(hideToast, 3200);
    });
  }

  function setViewMode(mode, persist) {
    if (!isChunked) {
      viewMode = "all";
      body.setAttribute("data-view-mode", "all");
      return Promise.resolve();
    }
    mode = mode === "all" ? "all" : "module";
    var changed = viewMode !== mode;
    viewMode = mode;
    body.setAttribute("data-view-mode", mode);

    document.querySelectorAll("[data-set-view-mode]").forEach(function (btn) {
      var active = btn.getAttribute("data-set-view-mode") === mode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    if (persist !== false) safeSet(VIEW_MODE_KEY, mode);
    if (!changed) return Promise.resolve();

    if (mode === "all") {
      return loadAllModulesProgressive();
    }
    return loadModule(currentModIdx, { scroll: true, updateHash: true });
  }

  function initViewModeControl() {
    var group = document.getElementById("settings-view-mode");
    if (!isChunked) {
      body.setAttribute("data-view-mode", "all");
      if (group) group.hidden = true;
      return;
    }
    if (group) group.hidden = false;

    var saved = safeGet(VIEW_MODE_KEY);
    viewMode = (saved === "all" || saved === "module") ? saved : (cfg.defaultViewMode || "module");
    body.setAttribute("data-view-mode", viewMode);

    document.querySelectorAll("[data-set-view-mode]").forEach(function (btn) {
      var m = btn.getAttribute("data-set-view-mode");
      var active = m === viewMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.addEventListener("click", function () {
        setViewMode(m, true);
      });
    });
  }

  // Intercept TOC, Jump Pill & in-page #sec-NNN links seamlessly
  document.addEventListener("click", function (ev) {
    var link = ev.target && ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!link) return;
    var href = link.getAttribute("href");
    if (!href || href === "#") return;
    var targetId = href.slice(1);
    var isTocOrJump = link.classList.contains("toc-link") || link.classList.contains("jump-pill");
    var attrModIdx = link.getAttribute("data-mod-index");

    var modIdx = attrModIdx !== null ? parseInt(attrModIdx, 10) : (headingToModIdx.has(targetId) ? headingToModIdx.get(targetId) : -1);
    if (modIdx >= 0) {
      ev.preventDefault();
      if (isTocOrJump) closeMobileDrawer(false);
      loadModule(modIdx, { targetId: targetId, scroll: true, updateHash: true });
    }
  });

  window.addEventListener("hashchange", function () {
    var hash = (window.location.hash || "").replace(/^#/, "");
    if (!hash) return;
    if (headingToModIdx.has(hash)) {
      loadModule(headingToModIdx.get(hash), { targetId: hash, scroll: true, updateHash: false });
    }
  });

  // =========================================================================
  // 8. Safe In-Module Highlighting & Floating Stepper (never touches .katex!)
  // =========================================================================
  function clearHighlights() {
    document.querySelectorAll("mark.search-hit").forEach(function (mk) {
      var parent = mk.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(mk.textContent), mk);
        parent.normalize();
      }
    });
    activeHits = [];
    activeHitIdx = -1;
    activeSearchQuery = "";
    if (stepperEl) stepperEl.hidden = true;
  }

  function jumpActiveHit(delta) {
    if (!activeHits.length) return;
    if (activeHitIdx >= 0 && activeHits[activeHitIdx]) {
      activeHits[activeHitIdx].classList.remove("active");
    }
    activeHitIdx = (activeHitIdx + delta + activeHits.length) % activeHits.length;
    var cur = activeHits[activeHitIdx];
    cur.classList.add("active");
    var det = cur.closest("details.flashcard");
    if (det) det.open = true;
    cur.scrollIntoView({ behavior: "smooth", block: "center" });
    if (stepperLabel) {
      stepperLabel.textContent = "«" + activeSearchQuery + "» · " + (activeHitIdx + 1) + " / " + activeHits.length;
    }
    if (stepperEl) stepperEl.hidden = false;
  }

  function highlightQueryInScope(scopeEl, query, hintText) {
    clearHighlights();
    var q = (query || "").trim();
    if (q.length < 2 || !scopeEl) return;
    activeSearchQuery = q;
    var qLower = q.toLowerCase();

    var walker = document.createTreeWalker(scopeEl, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var p = node.parentElement;
        if (!p || p.closest(".katex, .katex-mathml, script, style, .fc-badge, .checklist-bar, .mod-pager")) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue.toLowerCase().indexOf(qLower) !== -1
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      }
    });

    var nodes = [];
    var cur;
    while ((cur = walker.nextNode())) nodes.push(cur);

    var hintLower = (hintText || "").trim().slice(0, 36).toLowerCase();
    var preferredIdx = -1;

    for (var i = 0; i < nodes.length; i++) {
      var textNode = nodes[i];
      var txt = textNode.nodeValue;
      var low = txt.toLowerCase();
      var pos = 0;
      var frag = document.createDocumentFragment();
      while (true) {
        var found = low.indexOf(qLower, pos);
        if (found === -1) break;
        if (found > pos) frag.appendChild(document.createTextNode(txt.slice(pos, found)));
        var mk = document.createElement("mark");
        mk.className = "search-hit";
        mk.textContent = txt.slice(found, found + q.length);
        frag.appendChild(mk);
        if (preferredIdx === -1 && hintLower && low.indexOf(hintLower) !== -1) {
          preferredIdx = activeHits.length;
        }
        activeHits.push(mk);
        pos = found + q.length;
      }
      if (pos < txt.length) frag.appendChild(document.createTextNode(txt.slice(pos)));
      textNode.parentNode.replaceChild(frag, textNode);
    }

    if (activeHits.length) {
      activeHitIdx = preferredIdx >= 0 ? preferredIdx - 1 : -1;
      jumpActiveHit(1);
    }
  }

  if (stepperPrev) stepperPrev.addEventListener("click", function () { jumpActiveHit(-1); });
  if (stepperNext) stepperNext.addEventListener("click", function () { jumpActiveHit(1); });
  if (stepperClear) stepperClear.addEventListener("click", clearHighlights);

  // =========================================================================
  // 9. Ultra-Snappy Command Palette Search (<dialog id="search-dialog">)
  //    - Chunked Web Mode: lazy fetches assets/search-index.json once (< 10ms query)
  //    - Offline Mode: lazy builds flat text index once (0 KaTeX DOM walks while typing!)
  // =========================================================================
  function extractPlainTextFast(el) {
    // Extracts readable text skipping .katex / .katex-mathml for fast indexing
    var out = [];
    var stack = [el];
    while (stack.length) {
      var node = stack.pop();
      if (node.nodeType === 3) {
        out.push(node.nodeValue);
      } else if (node.nodeType === 1) {
        var cls = node.className;
        if (typeof cls === "string" && (cls.indexOf("katex") !== -1 || cls.indexOf("fc-badge") !== -1)) {
          continue;
        }
        var tag = node.tagName;
        if (tag === "SCRIPT" || tag === "STYLE") continue;
        for (var i = node.childNodes.length - 1; i >= 0; i--) {
          stack.push(node.childNodes[i]);
        }
      }
    }
    return out.join("").replace(/\s+/g, " ").trim();
  }

  function buildOfflineSearchIndex() {
    if (offlineSearchIndex) return offlineSearchIndex;
    var index = [];
    var secs = Array.from(host.querySelectorAll("section.guide-module"));

    secs.forEach(function (sec, fallbackIdx) {
      var idx = parseInt(sec.getAttribute("data-mod-index") || String(fallbackIdx), 10);
      var modId = sec.getAttribute("data-mod-id") || sec.id;
      var modTitle = sec.getAttribute("data-mod-title") || ("Modulo " + idx);
      var part = sec.getAttribute("data-part") || "intro";

      var headings = [];
      sec.querySelectorAll("h1[id], h2[id]").forEach(function (h) {
        var txt = (h.textContent || "").replace(/\s+/g, " ").trim();
        headings.push({ id: h.id, text: txt, lower: txt.toLowerCase(), level: h.tagName === "H1" ? 1 : 2 });
      });

      var blocks = [];
      var curHeadingId = modId;
      var blockEls = sec.querySelectorAll("h1[id], h2[id], h3, p, .box-header, .box-p, .formula-title, .formula-note, .fc-qtext, .flashcard-a, li, figcaption, td");
      for (var i = 0; i < blockEls.length; i++) {
        var el = blockEls[i];
        if ((el.tagName === "H1" || el.tagName === "H2") && el.id) {
          curHeadingId = el.id;
          continue;
        }
        var txt = extractPlainTextFast(el);
        if (txt.length < 4) continue;
        blocks.push({ id: curHeadingId, text: txt, lower: txt.toLowerCase(), el: el });
      }

      index.push({
        idx: idx,
        id: modId,
        title: modTitle,
        lowerTitle: modTitle.toLowerCase(),
        part: part,
        headings: headings,
        blocks: blocks
      });
    });

    offlineSearchIndex = index;
    return offlineSearchIndex;
  }

  function loadWebSearchIndex() {
    if (webSearchIndex) return Promise.resolve(webSearchIndex);
    if (webSearchPromise) return webSearchPromise;
    var url = (cfg && cfg.searchIndexUrl) || "assets/search-index.json";
    webSearchPromise = fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        var arr = Array.isArray(data) ? data : (Array.isArray(data.modules) ? data.modules : []);
        webSearchIndex = arr.map(function (m, i) {
          var idx = typeof m.idx === "number" ? m.idx : i;
          var title = m.title || (modulesMeta[idx] ? modulesMeta[idx].title : ("Modulo " + idx));
          return {
            idx: idx,
            id: m.id || (modulesMeta[idx] ? modulesMeta[idx].id : ("mod-" + idx)),
            title: title,
            lowerTitle: title.toLowerCase(),
            part: m.part || (modulesMeta[idx] ? modulesMeta[idx].part : "intro"),
            headings: (m.headings || []).map(function (h) {
              return { id: h.id || "", text: h.text || "", lower: (h.text || "").toLowerCase(), level: h.level || 2 };
            }),
            blocks: (m.blocks || []).map(function (b) {
              return { id: b.id || "", text: b.text || "", lower: (b.text || "").toLowerCase() };
            })
          };
        });
        return webSearchIndex;
      })
      .catch(function () {
        webSearchPromise = null;
        return buildOfflineSearchIndex();
      });
    return webSearchPromise;
  }

  function buildSnippetHtml(text, query) {
    var low = text.toLowerCase();
    var qLow = query.toLowerCase();
    var pos = low.indexOf(qLow);
    if (pos === -1) {
      var firstTok = qLow.split(/\s+/).filter(Boolean)[0] || qLow;
      pos = low.indexOf(firstTok);
      qLow = firstTok;
    }
    var start = Math.max(0, (pos === -1 ? 0 : pos) - 52);
    var end = Math.min(text.length, start + 150);
    var slice = (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");

    if (!qLow) return escapeHtml(slice);
    var re = new RegExp("(" + qLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
    return escapeHtml(slice).replace(re, "<mark>$1</mark>");
  }

  function searchInIndex(index, rawQuery) {
    var q = rawQuery.trim();
    var qLow = q.toLowerCase();
    var tokens = qLow.split(/\s+/).filter(function (t) { return t.length >= 2; });
    var matches = [];
    var totalCount = 0;
    var modHitSet = new Set();
    var MAX_DISPLAY = 60;

    function textMatches(lower) {
      if (lower.indexOf(qLow) !== -1) return 2;
      if (tokens.length > 1) {
        for (var t = 0; t < tokens.length; t++) {
          if (lower.indexOf(tokens[t]) === -1) return 0;
        }
        return 1;
      }
      return 0;
    }

    for (var i = 0; i < index.length; i++) {
      var mod = index[i];
      var perModCount = 0;

      // 1. Heading matches (highest priority)
      for (var h = 0; h < mod.headings.length; h++) {
        var hd = mod.headings[h];
        var scH = textMatches(hd.lower);
        if (scH > 0) {
          totalCount++;
          modHitSet.add(mod.idx);
          if (matches.length < MAX_DISPLAY && perModCount < 6) {
            matches.push({
              modIdx: mod.idx,
              modTitle: mod.title,
              part: mod.part,
              targetId: hd.id || mod.id,
              title: hd.text,
              badge: hd.level === 1 ? "Modulo" : "Sezione",
              snippetHtml: buildSnippetHtml(hd.text, q),
              hintText: hd.text,
              el: null,
              score: scH + 10
            });
            perModCount++;
          }
        }
      }

      // 2. Body block matches
      for (var b = 0; b < mod.blocks.length; b++) {
        var blk = mod.blocks[b];
        var scB = textMatches(blk.lower);
        if (scB > 0) {
          totalCount++;
          modHitSet.add(mod.idx);
          if (matches.length < MAX_DISPLAY && perModCount < 5) {
            matches.push({
              modIdx: mod.idx,
              modTitle: mod.title,
              part: mod.part,
              targetId: blk.id || mod.id,
              title: mod.title,
              badge: mod.part === "fisica" ? "Fisica II" : (mod.part === "elt" ? "Elettrotecnica" : (mod.part === "finale" ? "Finale" : "Intro")),
              snippetHtml: buildSnippetHtml(blk.text, q),
              hintText: blk.text,
              el: blk.el || null,
              score: scB
            });
            perModCount++;
          }
        }
      }
    }

    matches.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.modIdx - b.modIdx;
    });

    return { items: matches, totalCount: totalCount, modCount: modHitSet.size };
  }

  function renderPaletteIdle() {
    lastPaletteResults = [];
    selectedPaletteIdx = -1;
    if (searchCount) searchCount.textContent = "0 risultati";
    if (!searchResultsEl) return;
    searchResultsEl.innerHTML =
      '<div class="cmd-empty">' +
        'Digita almeno 2 caratteri per cercare in tutti i 12 CFU<br/>' +
        '<span style="font-size:0.78rem;opacity:0.85;">Es: <strong>Maxwell</strong>, <strong>Thévenin</strong>, <strong>Bode</strong>, <strong>Gauss</strong>, <strong>Boucherot</strong>, <strong>Fourier</strong></span>' +
      '</div>';
  }

  function setSelectedPaletteIndex(idx) {
    var items = searchResultsEl ? Array.from(searchResultsEl.querySelectorAll(".cmd-item")) : [];
    if (!items.length) { selectedPaletteIdx = -1; return; }
    selectedPaletteIdx = (idx + items.length) % items.length;
    items.forEach(function (el, i) {
      var sel = i === selectedPaletteIdx;
      el.classList.toggle("is-selected", sel);
      el.setAttribute("aria-selected", sel ? "true" : "false");
      if (sel) {
        try { el.scrollIntoView({ block: "nearest" }); } catch (_) {}
      }
    });
  }

  function activatePaletteResult(idx) {
    var item = lastPaletteResults[idx];
    if (!item) return;
    var q = (searchInput && searchInput.value || "").trim();
    closeSearchDialog();

    // Direct offline block click when already in DOM
    if ((!isChunked || viewMode === "all") && item.el && document.body.contains(item.el)) {
      var modSec = item.el.closest("section.guide-module") || host;
      highlightQueryInScope(modSec, q, item.hintText);
      var det = item.el.closest("details.flashcard");
      if (det) det.open = true;
      item.el.scrollIntoView({ behavior: "smooth", block: "center" });
      currentModIdx = item.modIdx;
      setActiveTocTarget(item.targetId, item.modIdx);
      return;
    }

    loadModule(item.modIdx, {
      targetId: item.targetId,
      scroll: true,
      updateHash: true,
      highlightQuery: q,
      blockTextHint: item.hintText
    });
  }

  function renderPaletteResults(res, query) {
    lastPaletteResults = res.items;
    selectedPaletteIdx = res.items.length ? 0 : -1;

    if (searchCount) {
      if (res.totalCount === 0) {
        searchCount.textContent = "0 risultati";
      } else {
        searchCount.textContent = res.totalCount + " risultati" + (res.modCount > 1 ? " · " + res.modCount + " mod." : "");
      }
    }

    if (!searchResultsEl) return;
    if (!res.items.length) {
      searchResultsEl.innerHTML = '<div class="cmd-empty">Nessun risultato trovato per «' + escapeHtml(query) + '».</div>';
      return;
    }

    var html = [];
    var lastMod = -1;
    for (var i = 0; i < res.items.length; i++) {
      var it = res.items[i];
      if (it.modIdx !== lastMod) {
        lastMod = it.modIdx;
        html.push('<div class="cmd-group-title">' + escapeHtml(it.modTitle) + '</div>');
      }
      var selCls = i === 0 ? " is-selected" : "";
      var ariaSel = i === 0 ? "true" : "false";
      html.push(
        '<button type="button" class="cmd-item' + selCls + '" role="option" aria-selected="' + ariaSel + '" data-res-idx="' + i + '">' +
          '<div class="cmd-item-head">' +
            '<span class="cmd-item-title">' + escapeHtml(it.title) + '</span>' +
            '<span class="cmd-item-badge">' + escapeHtml(it.badge) + '</span>' +
          '</div>' +
          '<div class="cmd-item-snippet">' + it.snippetHtml + '</div>' +
        '</button>'
      );
    }
    searchResultsEl.innerHTML = html.join("");
  }

  function runPaletteSearch(rawQuery) {
    var q = (rawQuery || "").trim();
    if (q.length < 2) {
      renderPaletteIdle();
      return;
    }
    if (isChunked) {
      if (!webSearchIndex && searchResultsEl) {
        searchResultsEl.innerHTML = '<div class="cmd-empty">Caricamento indice di ricerca 12 CFU…</div>';
      }
      loadWebSearchIndex().then(function (idx) {
        // Ensure input hasn't changed while fetching
        if (!searchInput || searchInput.value.trim() !== q) return;
        renderPaletteResults(searchInIndex(idx, q), q);
      });
    } else {
      var idx = buildOfflineSearchIndex();
      renderPaletteResults(searchInIndex(idx, q), q);
    }
  }

  function openSearchDialog() {
    if (!searchDialog) return;
    closeMobileDrawer(false);
    if (window.AppUI && typeof window.AppUI.closeSettings === "function") {
      window.AppUI.closeSettings(false);
    }
    if (!searchDialog.open) {
      if (typeof searchDialog.showModal === "function") searchDialog.showModal();
      else searchDialog.setAttribute("open", "");
    }
    if (isChunked && !webSearchIndex) {
      loadWebSearchIndex();
    }
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
      if (searchInput.value.trim().length >= 2) runPaletteSearch(searchInput.value);
      else renderPaletteIdle();
    }
  }

  function closeSearchDialog() {
    if (!searchDialog || !searchDialog.open) return;
    if (typeof searchDialog.close === "function") searchDialog.close();
    else searchDialog.removeAttribute("open");
  }

  if (searchDialog && window.AppUI && typeof window.AppUI.bindDialogLightDismiss === "function") {
    window.AppUI.bindDialogLightDismiss(searchDialog);
  }
  if (openSearchBtn) openSearchBtn.addEventListener("click", openSearchDialog);
  if (closeSearchBtn) closeSearchBtn.addEventListener("click", closeSearchDialog);

  var searchDebounce = null;
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(function () {
        runPaletteSearch(searchInput.value);
      }, 90);
    });
    searchInput.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        setSelectedPaletteIndex(selectedPaletteIdx + 1);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        setSelectedPaletteIndex(selectedPaletteIdx - 1);
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        if (selectedPaletteIdx >= 0) activatePaletteResult(selectedPaletteIdx);
      } else if (ev.key === "Escape") {
        closeSearchDialog();
      }
    });
  }

  if (searchResultsEl) {
    searchResultsEl.addEventListener("click", function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest(".cmd-item") : null;
      if (!btn) return;
      var idx = parseInt(btn.getAttribute("data-res-idx"), 10);
      if (!isNaN(idx)) activatePaletteResult(idx);
    });
  }

  // Global keyboard shortcuts: Ctrl/Cmd+K, /, Escape
  document.addEventListener("keydown", function (ev) {
    var tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : "";
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (ev.target && ev.target.isContentEditable);

    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      if (searchDialog && searchDialog.open) closeSearchDialog();
      else openSearchDialog();
      return;
    }
    if (ev.key === "/" && !typing && !(searchDialog && searchDialog.open)) {
      ev.preventDefault();
      openSearchDialog();
      return;
    }
    if (ev.key === "Escape") {
      if (body.classList.contains("drawer-open")) {
        closeMobileDrawer(true);
      }
    }
  });

  // =========================================================================
  // 10. Boot Sequence
  // =========================================================================
  function boot() {
    initModulesMeta();
    initViewModeControl();
    onContentMounted();

    var initialHash = (window.location.hash || "").replace(/^#/, "");
    if (isChunked) {
      if (viewMode === "all") {
        loadAllModulesProgressive().then(function () {
          if (initialHash && headingToModIdx.has(initialHash)) {
            scrollToElementId(initialHash, true);
            setActiveTocTarget(initialHash, headingToModIdx.get(initialHash));
          }
        });
      } else if (initialHash && headingToModIdx.has(initialHash)) {
        var targetMod = headingToModIdx.get(initialHash);
        if (targetMod !== 0) {
          loadModule(targetMod, { targetId: initialHash, scroll: true, updateHash: false, instant: true });
        } else {
          scrollToElementId(initialHash, true);
          setActiveTocTarget(initialHash, 0);
          prefetchAdjacent(0);
        }
      } else {
        setActiveTocTarget(modulesMeta[0] ? modulesMeta[0].id : "sec-002", 0);
        prefetchAdjacent(0);
      }
    } else {
      if (initialHash && headingToModIdx.has(initialHash)) {
        var mIdx = headingToModIdx.get(initialHash);
        currentModIdx = mIdx;
        setActiveTocTarget(initialHash, mIdx);
      } else {
        setActiveTocTarget(modulesMeta[0] ? modulesMeta[0].id : "sec-002", 0);
      }
    }

    // Expose tiny diagnostic/interop hook for scripts & tests
    window.GuideUI = {
      isChunked: isChunked,
      getViewMode: function () { return viewMode; },
      setViewMode: setViewMode,
      loadModule: loadModule,
      openSearch: openSearchDialog,
      closeSearch: closeSearchDialog,
      getModulesCount: function () { return modulesMeta.length; },
      getCurrentModuleIndex: function () { return currentModIdx; }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
