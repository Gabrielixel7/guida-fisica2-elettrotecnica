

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


(function() {
  "use strict";

  const DATA = window.SIM_DATA;
  const HIST_KEY = "sim_01urkoa_history_v1";
  const LETTERS = ["A", "B", "C", "D"];

  if (window.AppUI && typeof window.AppUI.init === "function") {
    window.AppUI.init();
  }

  function escHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSimFigure(src, cap, fallbackAlt) {
    if (!src) return "";
    const alt = escHtml(cap || fallbackAlt || "Schema d'esame");
    const capText = cap ? escHtml(cap) : "Schema d'esame ad alta risoluzione";
    return `<figure class="sim-figure">`
      + `<div class="sim-fig-canvas"><img src="${src}" class="zoomable-img" loading="lazy" decoding="async" alt="${alt}"/></div>`
      + `<div class="sim-fig-foot"><figcaption>${capText}</figcaption>`
      + `<button type="button" class="zoom-hint-btn" data-zoom-trigger aria-label="Ingrandisci schema">🔍 Tocca per zoom</button>`
      + `</div></figure>`;
  }

  // Delegated tap-to-zoom trigger button -> opens shared <dialog id="app-lightbox">
  document.addEventListener("click", (e) => {
    const trig = e.target && e.target.closest ? e.target.closest("[data-zoom-trigger]") : null;
    if (!trig) return;
    const fig = trig.closest("figure.sim-figure");
    const img = fig ? fig.querySelector("img.zoomable-img") : null;
    if (!img || !window.AppUI) return;
    const capEl = fig.querySelector("figcaption");
    const caption = (capEl && capEl.textContent) ? capEl.textContent.trim() : (img.getAttribute("alt") || "");
    window.AppUI.openLightbox(img.currentSrc || img.getAttribute("src"), caption);
  });

  // ---------------- History Storage ----------------
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }
  function saveHistory(list) {
    try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 60))); } catch (e) {}
  }
  function pushHistory(entry) {
    const list = loadHistory();
    list.unshift(entry);
    saveHistory(list);
    renderStatsTab();
  }

  // ---------------- Grade Calculation Helper (Exact PoliTo 01URKOA Rules) ----------------
  function evaluateFinalGrade(vtf, vf, ve1, ve2) {
    const total = Number((0.3 * vtf + vf + ve1 + ve2).toFixed(2));
    const passedPC = vtf >= 14.5;
    let outcome = "";
    let status = "fail";
    if (!passedPC) {
      outcome = "NON AMMESSO (Sbarramento Test PC < 14.5/30)";
      status = "fail";
    } else if (total < 18.0) {
      outcome = "NON SUPERATO (" + total.toFixed(2) + " < 18)";
      status = "fail";
    } else if (total < 29.5) {
      outcome = "SUPERATO — " + Math.round(total) + " / 30";
      status = vtf < 15.0 ? "warn" : "pass";
    } else if (total < 31.5) {
      outcome = "SUPERATO — 30 / 30";
      status = vtf < 15.0 ? "warn" : "pass";
    } else {
      outcome = "SUPERATO — 30 e Lode (30L)";
      status = vtf < 15.0 ? "warn" : "pass";
    }
    return { total, passedPC, outcome, status };
  }

  // ---------------- Tabs Navigation ----------------
  let activeTab = "pc";
  function switchTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll(".tab-btn").forEach(b => {
      const active = b.dataset.tab === tabId;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach(p => {
      p.classList.toggle("active", p.id === "panel-" + tabId);
    });
    if (tabId === "stats") renderStatsTab();
    if (tabId === "pc") requestAnimationFrame(centerActiveNavPill);
  }
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // ---------------- Compact Countdown Timer with Visual Progress Bar ----------------
  function makeTimer(defaultSec, displayEl, barEl, startBtn, pauseBtn) {
    let sec = defaultSec;
    let handle = null;
    function fmt(s) {
      const m = Math.floor(s / 60);
      const r = s % 60;
      return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    }
    function syncBtns() {
      const running = handle !== null;
      if (startBtn) startBtn.hidden = running;
      if (pauseBtn) pauseBtn.hidden = !running;
      displayEl.classList.toggle("is-running", running && sec > 300);
    }
    function render() {
      displayEl.textContent = fmt(sec);
      const isLow = sec <= 300;
      const isWarn = !isLow && sec <= Math.round(defaultSec * 0.33);
      displayEl.classList.toggle("low", isLow);
      if (barEl) {
        const pct = Math.max(0, Math.min(100, (sec / defaultSec) * 100));
        barEl.style.width = pct.toFixed(2) + "%";
        barEl.classList.toggle("is-low", isLow);
        barEl.classList.toggle("is-warn", isWarn);
      }
      syncBtns();
    }
    function start() {
      if (handle) return;
      handle = setInterval(() => {
        if (sec > 0) {
          sec -= 1;
          render();
        } else {
          pause();
        }
      }, 1000);
      render();
    }
    function pause() {
      if (handle) { clearInterval(handle); handle = null; }
      render();
    }
    function reset() {
      pause();
      sec = defaultSec;
      render();
    }
    render();
    return { start, pause, reset, getSeconds: () => sec };
  }

  // =========================================================================
  // TAB 1 — TEST PC FISICA II (30 MIN, 15 MCQ, 40 QUIZ IN BANCA)
  // =========================================================================
  const pcStartBtn = document.getElementById("pc-start");
  const pcPauseBtn = document.getElementById("pc-pause");
  const pcTimer = makeTimer(
    30 * 60,
    document.getElementById("pc-timer"),
    document.getElementById("pc-timer-bar"),
    pcStartBtn,
    pcPauseBtn
  );
  pcStartBtn.addEventListener("click", () => pcTimer.start());
  pcPauseBtn.addEventListener("click", () => pcTimer.pause());
  document.getElementById("pc-reset").addEventListener("click", () => pcTimer.reset());

  const pcState = {
    mode: "sim1",       // sim1 | sim2 | random | train
    chapterFilter: "all",
    showAll: false,
    questions: [],
    answers: {},        // q.id -> 0..3
    curIdx: 0,
    submitted: false,
    lastVtf: 24.0,
  };

  function pickBalancedRandom15() {
    const byChap = {};
    DATA.quizzes.forEach(q => {
      const k = String(q.chapter_num);
      if (!byChap[k]) byChap[k] = [];
      byChap[k].push(q);
    });
    const shuffle = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const picked = [];
    const usedIds = new Set();
    Object.keys(byChap).sort((a, b) => Number(a) - Number(b)).forEach(ch => {
      const pool = shuffle(byChap[ch]);
      if (pool.length && picked.length < 15) {
        picked.push(pool[0]);
        usedIds.add(pool[0].id);
      }
    });
    const rest = shuffle(DATA.quizzes.filter(q => !usedIds.has(q.id)));
    while (picked.length < 15 && rest.length) {
      picked.push(rest.pop());
    }
    return shuffle(picked);
  }

  function centerActiveNavPill() {
    const grid = document.getElementById("pc-nav-grid");
    if (!grid) return;
    const active = grid.querySelector(".nav-cell.current");
    if (!active || grid.scrollWidth <= grid.clientWidth + 2) return;
    const target = active.offsetLeft - (grid.clientWidth - active.offsetWidth) / 2;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    grid.scrollTo({ left: Math.max(0, target), behavior: reduced ? "auto" : "smooth" });
  }

  function loadPcMode(mode) {
    pcState.mode = mode;
    pcState.answers = {};
    pcState.curIdx = 0;
    pcState.submitted = false;
    pcTimer.reset();

    if (mode === "sim1") {
      pcState.questions = DATA.quizzes.filter(q => q.sim_set === 1);
    } else if (mode === "sim2") {
      pcState.questions = DATA.quizzes.filter(q => q.sim_set === 2);
    } else if (mode === "random") {
      pcState.questions = pickBalancedRandom15();
    } else {
      pcState.questions = pcState.chapterFilter === "all"
        ? DATA.quizzes.slice()
        : DATA.quizzes.filter(q => String(q.chapter_num) === pcState.chapterFilter);
    }

    document.querySelectorAll("[data-pc-mode]").forEach(b => {
      const active = b.dataset.pcMode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.getElementById("pc-train-bar").style.display = mode === "train" ? "flex" : "none";
    document.getElementById("pc-reshuffle").style.display = mode === "random" ? "inline-flex" : "none";
    document.getElementById("pc-submit").hidden = mode === "train";
    document.getElementById("pc-result-box").innerHTML = "";
    renderPcView();
  }

  document.querySelectorAll("[data-pc-mode]").forEach(btn => {
    btn.addEventListener("click", () => loadPcMode(btn.dataset.pcMode));
  });
  document.getElementById("pc-reshuffle").addEventListener("click", () => loadPcMode("random"));
  document.getElementById("pc-chapter-filter").addEventListener("change", (e) => {
    pcState.chapterFilter = e.target.value;
    loadPcMode("train");
  });
  document.getElementById("pc-toggle-all").addEventListener("click", () => {
    pcState.showAll = !pcState.showAll;
    document.getElementById("pc-toggle-all").textContent = pcState.showAll ? "Vista singola (1)" : "Mostra tutte";
    renderPcView();
  });

  function renderSingleQuizCard(q, idx, total) {
    const chosen = pcState.answers[q.id];
    const isTrain = pcState.mode === "train";
    const reveal = pcState.submitted || (isTrain && chosen !== undefined);

    const imgHtml = renderSimFigure(q.img_b64, q.img_cap, q.id);

    const optsHtml = q.options.map((optHtml, oi) => {
      let cls = "opt-btn";
      let stateIco = "";
      if (chosen === oi) cls += " selected";
      if (reveal) {
        if (oi === q.correct) { cls += " is-correct"; stateIco = `<span class="opt-state-ico" aria-hidden="true">✓</span>`; }
        else if (chosen === oi && oi !== q.correct) { cls += " is-wrong"; stateIco = `<span class="opt-state-ico" aria-hidden="true">✕</span>`; }
      }
      const dis = pcState.submitted ? "disabled" : "";
      return `<button type="button" class="${cls}" data-qid="${q.id}" data-opt="${oi}" ${dis}>`
        + `<span class="opt-letter">${LETTERS[oi]}</span>`
        + `<span class="opt-text">${optHtml}</span>`
        + `${stateIco}</button>`;
    }).join("");

    let solHtml = "";
    if (reveal) {
      let ptBadge = `<span class="app-badge">Bianca (0.00 pt)</span>`;
      if (chosen === q.correct) ptBadge = `<span class="app-badge app-badge-ok">Corretta (+2.00 pt)</span>`;
      else if (chosen !== undefined) ptBadge = `<span class="app-badge app-badge-err">Errata (−0.66 pt)</span>`;
      solHtml = `<div class="solution-box">`
        + `<h4><span>Svolgimento · Esatta: ${LETTERS[q.correct]}</span>${ptBadge}</h4>`
        + `<div class="solution-body">${q.explanation}</div>`
        + renderSimFigure(q.sol_img_b64, q.sol_img_cap, q.id)
        + (q.trap ? `<div class="trap-note"><strong>Trappola d'esame:</strong> ${q.trap}</div>` : "")
        + `</div>`;
    }

    const officialBadge = q.official ? `<span class="app-badge app-badge-warn">Ufficiale PoliTo</span>` : "";
    const clearBtn = (!pcState.submitted && chosen !== undefined)
      ? `<button type="button" class="app-btn app-btn-ghost" data-clear-q="${q.id}">✕ Lascia in bianco</button>` : "";

    return `
      <div class="card" id="pc-qcard-${idx}">
        <div class="q-meta">
          <span class="app-badge app-badge-accent tabular-nums">Domanda ${idx + 1} / ${total}</span>
          <span class="app-badge app-badge-fisica">${q.chapter}</span>
          ${officialBadge}
          <span class="app-badge">${q.source}</span>
        </div>
        <div class="q-stem">${q.question}</div>
        ${imgHtml}
        <div class="opt-list">${optsHtml}</div>
        <div class="q-footer-row">
          <div>${clearBtn}</div>
          ${!pcState.showAll ? `<div class="q-nav-pair">
            <button type="button" class="app-btn" data-pc-nav="prev" ${idx === 0 ? "disabled" : ""}>← Prec.</button>
            <button type="button" class="app-btn app-btn-primary" data-pc-nav="next" ${idx === total - 1 ? "disabled" : ""}>Succ. →</button>
          </div>` : ""}
        </div>
        ${solHtml}
      </div>`;
  }

  function renderPcView() {
    const qs = pcState.questions;
    const answeredCount = qs.filter(q => pcState.answers[q.id] !== undefined).length;
    const progEl = document.getElementById("pc-progress");
    progEl.textContent = `${answeredCount}/${qs.length}`;
    progEl.title = `Risposte date: ${answeredCount} su ${qs.length} (bianche: ${qs.length - answeredCount})`;

    const navHtml = qs.map((q, i) => {
      const ch = pcState.answers[q.id];
      let cls = "nav-cell";
      const isCur = !pcState.showAll && i === pcState.curIdx;
      if (isCur) cls += " current";
      if (pcState.submitted || (pcState.mode === "train" && ch !== undefined)) {
        if (ch === undefined) cls += " res-blank";
        else if (ch === q.correct) cls += " res-ok";
        else cls += " res-err";
      } else if (ch !== undefined) {
        cls += " answered";
      }
      const ariaCur = isCur ? ' aria-current="step"' : "";
      return `<button type="button" class="${cls}" data-pc-jump="${i}"${ariaCur} aria-label="Domanda ${i + 1}">${i + 1}</button>`;
    }).join("");
    document.getElementById("pc-nav-grid").innerHTML = navHtml;

    const host = document.getElementById("pc-questions-host");
    if (!qs.length) {
      host.innerHTML = `<div class="card">Nessuna domanda trovata per il filtro selezionato.</div>`;
      return;
    }
    if (pcState.showAll || pcState.submitted) {
      host.innerHTML = qs.map((q, i) => renderSingleQuizCard(q, i, qs.length)).join("");
    } else {
      host.innerHTML = renderSingleQuizCard(qs[pcState.curIdx], pcState.curIdx, qs.length);
    }
    requestAnimationFrame(centerActiveNavPill);
  }

  document.getElementById("pc-nav-grid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pc-jump]");
    if (!btn) return;
    const idx = Number(btn.dataset.pcJump);
    pcState.curIdx = idx;
    if (pcState.showAll || pcState.submitted) {
      const target = document.getElementById("pc-qcard-" + idx);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      renderPcView();
    }
  });

  document.getElementById("pc-questions-host").addEventListener("click", (e) => {
    const optBtn = e.target.closest("[data-opt]");
    if (optBtn && !pcState.submitted) {
      pcState.answers[optBtn.dataset.qid] = Number(optBtn.dataset.opt);
      renderPcView();
      return;
    }
    const clrBtn = e.target.closest("[data-clear-q]");
    if (clrBtn && !pcState.submitted) {
      delete pcState.answers[clrBtn.dataset.clearQ];
      renderPcView();
      return;
    }
    const navBtn = e.target.closest("[data-pc-nav]");
    if (navBtn) {
      if (navBtn.dataset.pcNav === "prev" && pcState.curIdx > 0) pcState.curIdx -= 1;
      if (navBtn.dataset.pcNav === "next" && pcState.curIdx < pcState.questions.length - 1) pcState.curIdx += 1;
      renderPcView();
    }
  });

  // Desktop keyboard shortcuts for Tab 1 (1-4 / A-D select option, ArrowLeft / ArrowRight navigate)
  document.addEventListener("keydown", (e) => {
    if (activeTab !== "pc" || pcState.showAll || !pcState.questions.length) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;

    if (e.key === "ArrowLeft") {
      if (pcState.curIdx > 0) {
        e.preventDefault();
        pcState.curIdx -= 1;
        renderPcView();
      }
      return;
    }
    if (e.key === "ArrowRight") {
      if (pcState.curIdx < pcState.questions.length - 1) {
        e.preventDefault();
        pcState.curIdx += 1;
        renderPcView();
      }
      return;
    }
    if (pcState.submitted) return;
    const keyMap = { "1": 0, "2": 1, "3": 2, "4": 3, "a": 0, "b": 1, "c": 2, "d": 3 };
    const optIdx = keyMap[String(e.key || "").toLowerCase()];
    if (optIdx !== undefined) {
      const q = pcState.questions[pcState.curIdx];
      if (q && optIdx < q.options.length) {
        e.preventDefault();
        pcState.answers[q.id] = optIdx;
        renderPcView();
      }
    }
  });

  document.getElementById("pc-submit").addEventListener("click", () => {
    if (pcState.submitted || pcState.mode === "train") return;
    pcTimer.pause();
    pcState.submitted = true;

    let nOk = 0, nErr = 0, nBlank = 0;
    const chapStats = {};
    pcState.questions.forEach(q => {
      const ch = pcState.answers[q.id];
      if (!chapStats[q.chapter]) chapStats[q.chapter] = { ok: 0, total: 0 };
      chapStats[q.chapter].total += 1;
      if (ch === undefined) nBlank += 1;
      else if (ch === q.correct) { nOk += 1; chapStats[q.chapter].ok += 1; }
      else nErr += 1;
    });

    const rawScore = Number((nOk * 2.0 - nErr * 0.66).toFixed(2));
    const vtf = Math.max(0, rawScore);
    const contrib = Number((0.3 * vtf).toFixed(2));
    pcState.lastVtf = vtf;

    let bannerCls = "banner-fail";
    let bannerTxt = `SBARRAMENTO NON SUPERATO (${vtf.toFixed(2)} / 30 < 14.5) — Riprova controllando gli svolgimenti qui sotto.`;
    if (vtf >= 15.0) {
      bannerCls = "banner-pass";
      bannerTxt = `SBARRAMENTO TEST PC SUPERATO (${vtf.toFixed(2)} / 30 ≥ 15/30) — Accesso alla Prova Scritta garantito!`;
    } else if (vtf >= 14.5) {
      bannerCls = "banner-warn";
      bannerTxt = `ZONA LIMITE (${vtf.toFixed(2)} / 30): la presentazione riporta 14.5/30 nel box riassuntivo e 15/30 nel testo. Punta ad almeno 16/30 (8 giuste, 0 sbagliate) per sicurezza.`;
    }

    const modeNames = { sim1: "Simulazione Ufficiale 1", sim2: "Simulazione 2", random: "Simulazione Casuale" };
    pushHistory({
      id: Date.now(),
      date: new Date().toLocaleString("it-IT"),
      type: "Test PC Fisica II",
      label: modeNames[pcState.mode] || pcState.mode,
      vtf,
      contrib,
      nOk,
      nErr,
      nBlank,
      passed: vtf >= 14.5,
      chapStats,
    });

    document.getElementById("pc-result-box").innerHTML = `
      <div class="card">
        <div class="${bannerCls}">${bannerTxt}</div>
        <div class="score-hero">
          <div class="metric-box"><div class="metric-val">${vtf.toFixed(2)} / 30</div><div class="metric-lbl">Punteggio V_TF (grezzo: ${rawScore.toFixed(2)})</div></div>
          <div class="metric-box"><div class="metric-val">${contrib.toFixed(2)} / 9.00</div><div class="metric-lbl">Contributo 0.3 × V_TF</div></div>
          <div class="metric-box"><div class="metric-val" style="color:var(--ok)">${nOk}</div><div class="metric-lbl">Corrette (+2.00)</div></div>
          <div class="metric-box"><div class="metric-val" style="color:var(--err)">${nErr}</div><div class="metric-lbl">Errate (−0.66)</div></div>
          <div class="metric-box"><div class="metric-val">${nBlank}</div><div class="metric-lbl">In bianco (0.00)</div></div>
        </div>
        <div class="result-actions">
          <button type="button" class="app-btn btn-carry-cta" id="btn-carry-vtf">Usa V_TF = ${vtf.toFixed(2)} nella Prova Scritta →</button>
          <button type="button" class="app-btn" id="btn-retry-pc">↺ Nuova Simulazione</button>
        </div>
      </div>`;

    document.getElementById("btn-carry-vtf").addEventListener("click", () => {
      document.getElementById("wr-vtf-input").value = vtf.toFixed(2);
      updateWrVtfDisplay();
      switchTab("written");
    });
    document.getElementById("btn-retry-pc").addEventListener("click", () => loadPcMode(pcState.mode));
    renderPcView();
    document.getElementById("pc-result-box").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // =========================================================================
  // TAB 2 — PROVA SCRITTA COMPLETA (90 MIN: FISICA 5 PT + PARTE A 14 PT + PARTE B 5 PT)
  // =========================================================================
  const wrStartBtn = document.getElementById("wr-start");
  const wrPauseBtn = document.getElementById("wr-pause");
  const wrTimer = makeTimer(
    90 * 60,
    document.getElementById("wr-timer"),
    document.getElementById("wr-timer-bar"),
    wrStartBtn,
    wrPauseBtn
  );
  wrStartBtn.addEventListener("click", () => wrTimer.start());
  wrPauseBtn.addEventListener("click", () => wrTimer.pause());
  document.getElementById("wr-reset").addEventListener("click", () => wrTimer.reset());

  const wrState = {
    examCode: "A",
    paAnswers: {},      // qa.id -> 0..3
    vfRubric: [0, 0, 0, 0],
    vfManual: null,
    ve2Rubric: [0, 0, 0, 0],
    showFpSol: false,
    showPbSol: false,
    fpNotes: "",
    pbNotes: "",
    submitted: false,
    historyId: null,
  };

  function getWrVtf() {
    const v = parseFloat(document.getElementById("wr-vtf-input").value);
    if (isNaN(v)) return 24.0;
    return Math.max(0, Math.min(30, v));
  }
  function updateWrVtfDisplay() {
    const v = getWrVtf();
    document.getElementById("wr-vtf-contrib").textContent = (0.3 * v).toFixed(2) + " / 9.00 pt";
    if (wrState.submitted) renderWrResults(false);
  }
  document.getElementById("wr-vtf-input").addEventListener("input", updateWrVtfDisplay);

  function computeVfScore(ex) {
    if (wrState.vfManual !== null) return wrState.vfManual;
    let sum = 0;
    ex.fisica_problem.rubric.forEach((r, i) => { sum += r.points * (wrState.vfRubric[i] || 0); });
    return Number((Math.round(sum * 2) / 2).toFixed(2));
  }
  function computeVe2Score(ex) {
    let sum = 0;
    ex.parte_b.rubric.forEach((r, i) => { sum += r.points * (wrState.ve2Rubric[i] || 0); });
    return Number(sum.toFixed(2));
  }
  function computeVe1Details(ex) {
    let raw = 0, nOk = 0, nErr = 0, nBlank = 0;
    const topicStats = {};
    ex.parte_a.forEach(qa => {
      const ch = wrState.paAnswers[qa.id];
      if (!topicStats[qa.topic]) topicStats[qa.topic] = { ok: 0, total: 0 };
      topicStats[qa.topic].total += 1;
      if (ch === undefined) {
        nBlank += 1;
      } else if (ch === qa.correct) {
        nOk += 1;
        raw += qa.points;
        topicStats[qa.topic].ok += 1;
      } else {
        nErr += 1;
        raw -= qa.points / 3.0;
      }
    });
    const rawRounded = Number(raw.toFixed(2));
    const score = Math.max(0, rawRounded);
    return { score, rawRounded, nOk, nErr, nBlank, topicStats };
  }

  function updateWrSectionPills() {
    const ex = DATA.exams[wrState.examCode];
    const vf = computeVfScore(ex);
    const ve2 = computeVe2Score(ex);
    const paDone = ex.parte_a.filter(qa => wrState.paAnswers[qa.id] !== undefined).length;
    const paTot = ex.parte_a.length;

    const pillVf = document.getElementById("wr-pill-vf");
    const pillPa = document.getElementById("wr-pill-pa");
    const pillPb = document.getElementById("wr-pill-pb");
    const hudProg = document.getElementById("wr-progress");

    if (pillVf) pillVf.textContent = vf > 0 ? `${vf.toFixed(1)}/5` : "5 pt";
    if (pillPa) pillPa.textContent = `${paDone}/${paTot}`;
    if (pillPb) pillPb.textContent = ve2 > 0 ? `${ve2.toFixed(1)}/5` : "5 pt";
    if (hudProg) {
      hudProg.textContent = `${paDone}/${paTot} A`;
      hudProg.title = `Parte A completata: ${paDone}/${paTot} · V_F=${vf.toFixed(1)}/5 · V_E2=${ve2.toFixed(2)}/5`;
    }
  }

  function loadWrittenExam(code) {
    wrState.examCode = code;
    wrState.paAnswers = {};
    wrState.vfRubric = [0, 0, 0, 0];
    wrState.vfManual = null;
    wrState.ve2Rubric = [0, 0, 0, 0];
    wrState.showFpSol = false;
    wrState.showPbSol = false;
    wrState.fpNotes = "";
    wrState.pbNotes = "";
    wrState.submitted = false;
    wrState.historyId = null;
    wrTimer.reset();
    document.querySelectorAll("[data-exam-code]").forEach(b => {
      const active = b.dataset.examCode === code;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.getElementById("wr-result-box").innerHTML = "";
    renderWrittenExam();
  }
  document.querySelectorAll("[data-exam-code]").forEach(btn => {
    btn.addEventListener("click", () => loadWrittenExam(btn.dataset.examCode));
  });

  // Quick Section Switcher Pills
  document.querySelectorAll("[data-wr-jump]").forEach(btn => {
    btn.addEventListener("click", () => {
      const sec = btn.dataset.wrJump;
      document.querySelectorAll("[data-wr-jump]").forEach(b => b.classList.toggle("active", b === btn));
      const target = document.getElementById("wr-sec-" + sec);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  function renderRubricRows(rubric, stateArr, prefix) {
    return rubric.map((r, i) => {
      const cur = stateArr[i] || 0;
      return `<div class="rubric-row">
        <div class="rubric-lbl">${r.label} <strong>(max ${r.points.toFixed(2)} pt)</strong></div>
        <div class="rubric-btns">
          <button type="button" class="r-pill ${cur === 0 ? "active" : ""}" data-rubric="${prefix}" data-ridx="${i}" data-rval="0">0%</button>
          <button type="button" class="r-pill ${cur === 0.5 ? "active" : ""}" data-rubric="${prefix}" data-ridx="${i}" data-rval="0.5">50% (${(r.points * 0.5).toFixed(2)})</button>
          <button type="button" class="r-pill ${cur === 1 ? "active" : ""}" data-rubric="${prefix}" data-ridx="${i}" data-rval="1">100% (${r.points.toFixed(2)})</button>
        </div>
      </div>`;
    }).join("");
  }

  function renderWrittenExam() {
    const ex = DATA.exams[wrState.examCode];
    const fp = ex.fisica_problem;
    const pb = ex.parte_b;
    const vf = computeVfScore(ex);
    const ve2 = computeVe2Score(ex);
    updateWrSectionPills();

    // Sezione 1: Problema Fisica II
    const fpImgHtml = fp.img_b64
      ? renderSimFigure(fp.img_b64, fp.img_cap, fp.title)
      : `<div class="circuit-spec"><div class="circuit-spec-hdr">Configurazione Geometrica del Problema</div>${fp.geometry_note}</div>`;

    const fpSolHtml = wrState.showFpSol ? `
      <div class="solution-box">
        <h4><span>Svolgimento Ufficiale Passo-Passo — ${fp.ref}</span></h4>
        ${fp.solution_steps.map(s => `<div class="solution-step">${s}</div>`).join("")}
        ${renderSimFigure(fp.sol_img_b64, fp.sol_img_cap, fp.title)}
        <div class="rubric-box">
          <div class="rubric-hdr">
            <strong>Rubrica Auto-Valutazione Fisica II (V_F)</strong>
            <span class="app-badge app-badge-accent tabular-nums">V_F: ${vf.toFixed(1)} / 5.0 pt</span>
          </div>
          ${renderRubricRows(fp.rubric, wrState.vfRubric, "vf")}
          <div class="vf-fine-row">
            <label for="vf-fine-slider">Regolazione fine V_F (step 0.5 pt):</label>
            <input type="range" id="vf-fine-slider" class="sim-range" min="0" max="5" step="0.5" value="${vf}" style="max-width:210px;"/>
            <strong class="tabular-nums">${vf.toFixed(1)} / 5.0 pt</strong>
          </div>
        </div>
      </div>` : "";

    // Sezione 2: Parte A Elettrotecnica (6 MCQ)
    const paHtml = ex.parte_a.map((qa, idx) => {
      const ch = wrState.paAnswers[qa.id];
      const circuitHtml = qa.img_b64
        ? renderSimFigure(qa.img_b64, qa.img_cap, qa.id)
        : (qa.circuit_desc ? `<div class="circuit-spec"><div class="circuit-spec-hdr">Topologia Circuitale (${qa.source})</div>${qa.circuit_desc}</div>` : "");

      const optsHtml = qa.options.map((o, oi) => {
        let cls = "opt-btn";
        let stateIco = "";
        if (ch === oi) cls += " selected";
        if (wrState.submitted) {
          if (oi === qa.correct) { cls += " is-correct"; stateIco = `<span class="opt-state-ico" aria-hidden="true">✓</span>`; }
          else if (ch === oi && oi !== qa.correct) { cls += " is-wrong"; stateIco = `<span class="opt-state-ico" aria-hidden="true">✕</span>`; }
        }
        const dis = wrState.submitted ? "disabled" : "";
        return `<button type="button" class="${cls}" data-pa-id="${qa.id}" data-pa-opt="${oi}" ${dis}>`
          + `<span class="opt-letter">${LETTERS[oi]}</span>`
          + `<span class="opt-text">${o}</span>`
          + `${stateIco}</button>`;
      }).join("");

      let solHtml = "";
      if (wrState.submitted) {
        let bdg = `<span class="app-badge">Bianca (0.00 pt)</span>`;
        if (ch === qa.correct) bdg = `<span class="app-badge app-badge-ok">Corretta (+${qa.points.toFixed(2)} pt)</span>`;
        else if (ch !== undefined) bdg = `<span class="app-badge app-badge-err">Errata (−${qa.penalty.toFixed(2)} pt)</span>`;
        solHtml = `<div class="solution-box"><h4><span>Soluzione Quesito ${idx + 1} · Esatta: ${LETTERS[qa.correct]}</span>${bdg}</h4><div class="solution-body">${qa.explanation}</div></div>`;
      }
      const clearBtn = (!wrState.submitted && ch !== undefined)
        ? `<button type="button" class="app-btn app-btn-ghost" data-pa-clear="${qa.id}">✕ Lascia in bianco</button>` : "";

      return `
        <div class="card">
          <div class="q-meta">
            <span class="app-badge app-badge-accent tabular-nums">Parte A · Q${idx + 1}/6 · ${qa.points} pt (errata −${qa.penalty.toFixed(2)})</span>
            <span class="app-badge">${qa.topic}</span>
            <span class="app-badge">${qa.source}</span>
          </div>
          ${circuitHtml}
          <div class="q-stem">${qa.question}</div>
          <div class="opt-list">${optsHtml}</div>
          ${clearBtn}
          ${solHtml}
        </div>`;
    }).join("");

    // Sezione 3: Parte B Elettrotecnica
    const pbImgHtml = pb.img_b64
      ? renderSimFigure(pb.img_b64, pb.img_cap, pb.title)
      : `<div class="circuit-spec"><div class="circuit-spec-hdr">Topologia Circuitale (${pb.source})</div>${pb.circuit_desc}</div>`;

    const pbSolHtml = wrState.showPbSol ? `
      <div class="solution-box">
        <h4><span>Svolgimento Passo-Passo — ${pb.source}</span></h4>
        ${pb.solution_steps.map(s => `<div class="solution-step">${s}</div>`).join("")}
        <div class="rubric-box">
          <div class="rubric-hdr">
            <strong>Rubrica a 4 Blocchi — Parte B (V_E2)</strong>
            <span class="app-badge app-badge-accent tabular-nums">V_E2: ${ve2.toFixed(2)} / 5.00 pt</span>
          </div>
          ${renderRubricRows(pb.rubric, wrState.ve2Rubric, "ve2")}
        </div>
      </div>` : "";

    document.getElementById("wr-content-host").innerHTML = `
      <div class="card sim-anchor" id="wr-sec-fisica">
        <div class="card-hdr">
          <div>
            <h3 class="card-title">Sezione 1 — Problema Aperto Fisica II (V_F · max 5.0 pt)</h3>
            <div class="card-sub">${fp.ref} · ${fp.chapter}</div>
          </div>
          <span class="app-badge app-badge-fisica tabular-nums">V_F: ${vf.toFixed(1)} / 5.0 pt</span>
        </div>
        ${fpImgHtml}
        <div class="q-stem">${fp.statement}</div>
        <textarea class="scratchpad" data-note-key="fp" placeholder="Appunti / passaggi intermedi per il Problema Fisica II (opzionale)...">${escHtml(wrState.fpNotes)}</textarea>
        <div style="margin-top:10px;">
          <button type="button" class="app-btn app-btn-primary" id="btn-toggle-fp-sol">${wrState.showFpSol ? "▾ Nascondi Svolgimento & Rubrica" : "▸ Mostra Svolgimento & Rubrica (V_F)"}</button>
        </div>
        ${fpSolHtml}
      </div>

      <h3 class="wr-part-heading sim-anchor" id="wr-sec-partea">
        <span>Sezione 2 — Parte A Elettrotecnica (V_E1 · 6 MCQ)</span>
        <span class="app-badge app-badge-accent">4×2 pt + 2×3 pt = max 14 pt</span>
      </h3>
      ${paHtml}

      <div class="card sim-anchor" id="wr-sec-parteb">
        <div class="card-hdr">
          <div>
            <h3 class="card-title">Sezione 3 — Parte B Elettrotecnica (V_E2 · max 5.0 pt)</h3>
            <div class="card-sub">${pb.source} · ${pb.title}</div>
          </div>
          <span class="app-badge app-badge-accent tabular-nums">V_E2: ${ve2.toFixed(2)} / 5.00 pt</span>
        </div>
        ${pbImgHtml}
        <div class="q-stem">${pb.statement}</div>
        <textarea class="scratchpad" data-note-key="pb" placeholder="Appunti / svolgimento simbolico Parte B (opzionale)...">${escHtml(wrState.pbNotes)}</textarea>
        <div style="margin-top:10px;">
          <button type="button" class="app-btn app-btn-primary" id="btn-toggle-pb-sol">${wrState.showPbSol ? "▾ Nascondi Svolgimento & Rubrica" : "▸ Mostra Svolgimento & Rubrica a 4 Blocchi (V_E2)"}</button>
        </div>
        ${pbSolHtml}
      </div>`;
  }

  function renderWrResults(isNewSave) {
    const ex = DATA.exams[wrState.examCode];
    const vtf = getWrVtf();
    const vf = computeVfScore(ex);
    const ve1d = computeVe1Details(ex);
    const ve2 = computeVe2Score(ex);
    const ev = evaluateFinalGrade(vtf, vf, ve1d.score, ve2);

    const bannerCls = ev.status === "pass" ? "banner-pass" : (ev.status === "warn" ? "banner-warn" : "banner-fail");
    document.getElementById("wr-result-box").innerHTML = `
      <div class="card">
        <div class="${bannerCls}">${ev.outcome}</div>
        <div class="score-hero">
          <div class="metric-box"><div class="metric-val">${ev.total.toFixed(2)} / 33</div><div class="metric-lbl">Voto Finale (0.3·V_TF + V_F + V_E1 + V_E2)</div></div>
          <div class="metric-box"><div class="metric-val">${(0.3 * vtf).toFixed(2)} / 9</div><div class="metric-lbl">Test PC (V_TF = ${vtf.toFixed(2)})</div></div>
          <div class="metric-box"><div class="metric-val">${vf.toFixed(1)} / 5</div><div class="metric-lbl">Problema Fisica II (V_F)</div></div>
          <div class="metric-box"><div class="metric-val">${ve1d.score.toFixed(2)} / 14</div><div class="metric-lbl">Parte A (${ve1d.nOk}✓ ${ve1d.nErr}✗ ${ve1d.nBlank}○)</div></div>
          <div class="metric-box"><div class="metric-val">${ve2.toFixed(2)} / 5</div><div class="metric-lbl">Parte B (V_E2)</div></div>
        </div>
        <div style="font-size:0.86em;color:var(--muted);">
          Puoi ancora aggiornare le spunte delle rubriche di <strong>V_F</strong> e <strong>V_E2</strong> qui sotto: il voto finale e la cronologia si aggiornano in tempo reale.
        </div>
      </div>`;

    const entry = {
      id: wrState.historyId || Date.now(),
      date: new Date().toLocaleString("it-IT"),
      type: "Prova Scritta 12 CFU",
      label: ex.title,
      vtf,
      vf,
      ve1: ve1d.score,
      ve2,
      total: ev.total,
      outcome: ev.outcome,
      passed: ev.status !== "fail",
      chapStats: ve1d.topicStats,
    };
    wrState.historyId = entry.id;
    const hist = loadHistory();
    const idx = hist.findIndex(x => x.id === entry.id);
    if (idx >= 0) { hist[idx] = entry; saveHistory(hist); renderStatsTab(); }
    else if (isNewSave) { pushHistory(entry); }
  }

  document.getElementById("wr-content-host").addEventListener("click", (e) => {
    const paBtn = e.target.closest("[data-pa-opt]");
    if (paBtn && !wrState.submitted) {
      wrState.paAnswers[paBtn.dataset.paId] = Number(paBtn.dataset.paOpt);
      renderWrittenExam();
      return;
    }
    const paClr = e.target.closest("[data-pa-clear]");
    if (paClr && !wrState.submitted) {
      delete wrState.paAnswers[paClr.dataset.paClear];
      renderWrittenExam();
      return;
    }
    if (e.target.id === "btn-toggle-fp-sol") {
      wrState.showFpSol = !wrState.showFpSol;
      renderWrittenExam();
      return;
    }
    if (e.target.id === "btn-toggle-pb-sol") {
      wrState.showPbSol = !wrState.showPbSol;
      renderWrittenExam();
      return;
    }
    const rBtn = e.target.closest("[data-rubric]");
    if (rBtn) {
      const idx = Number(rBtn.dataset.ridx);
      const val = Number(rBtn.dataset.rval);
      if (rBtn.dataset.rubric === "vf") {
        wrState.vfManual = null;
        wrState.vfRubric[idx] = val;
      } else {
        wrState.ve2Rubric[idx] = val;
      }
      renderWrittenExam();
      if (wrState.submitted) renderWrResults(false);
    }
  });

  document.getElementById("wr-content-host").addEventListener("input", (e) => {
    if (e.target.id === "vf-fine-slider") {
      wrState.vfManual = parseFloat(e.target.value);
      renderWrittenExam();
      if (wrState.submitted) renderWrResults(false);
      return;
    }
    const nk = e.target.dataset ? e.target.dataset.noteKey : "";
    if (nk === "fp") wrState.fpNotes = e.target.value;
    else if (nk === "pb") wrState.pbNotes = e.target.value;
  });

  document.getElementById("wr-submit").addEventListener("click", () => {
    wrTimer.pause();
    wrState.submitted = true;
    wrState.showFpSol = true;
    wrState.showPbSol = true;
    renderWrittenExam();
    renderWrResults(true);
    document.getElementById("wr-result-box").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // =========================================================================
  // TAB 3 — CALCOLATORE VOTO & STATISTICHE PERSONALI
  // =========================================================================
  const sVtf = document.getElementById("calc-vtf");
  const sVf  = document.getElementById("calc-vf");
  const sVe1 = document.getElementById("calc-ve1");
  const sVe2 = document.getElementById("calc-ve2");

  function updateCalculator() {
    const vtf = parseFloat(sVtf.value);
    const vf  = parseFloat(sVf.value);
    const ve1 = parseFloat(sVe1.value);
    const ve2 = parseFloat(sVe2.value);
    const vtfPt = 0.3 * vtf;

    document.getElementById("calc-vtf-val").textContent = `${vtf.toFixed(1)} (${vtfPt.toFixed(2)} pt)`;
    document.getElementById("calc-vf-val").textContent  = `${vf.toFixed(1)} / 5.0`;
    document.getElementById("calc-ve1-val").textContent = `${ve1.toFixed(1)} / 14.0`;
    document.getElementById("calc-ve2-val").textContent = `${ve2.toFixed(2)} / 5.00`;

    const ev = evaluateFinalGrade(vtf, vf, ve1, ve2);
    const stateCls = ev.status === "pass" ? "is-pass" : (ev.status === "warn" ? "is-warn" : "is-fail");

    document.getElementById("calc-output").innerHTML = `
      <div class="vote-hero-card ${stateCls}">
        <div class="vote-hero-top">
          <div class="vote-hero-score">${ev.total.toFixed(2)} <small>/ 33.00 pt</small></div>
          <span class="vote-hero-outcome">${ev.outcome}</span>
        </div>
        <div class="vote-breakdown-pills">
          <span class="vote-pill"><span>0.3·V_TF</span> ${vtfPt.toFixed(2)}/9</span>
          <span class="vote-pill"><span>V_F</span> ${vf.toFixed(1)}/5</span>
          <span class="vote-pill"><span>V_E1</span> ${ve1.toFixed(1)}/14</span>
          <span class="vote-pill"><span>V_E2</span> ${ve2.toFixed(2)}/5</span>
        </div>
      </div>`;

    const milestones = [
      { thr: 18.0, lbl: "Sufficienza (18)" },
      { thr: 23.5, lbl: "24 / 30" },
      { thr: 26.5, lbl: "27 / 30" },
      { thr: 29.5, lbl: "30 / 30" },
      { thr: 31.5, lbl: "30 e Lode" },
    ];
    document.getElementById("calc-milestones").innerHTML = `
      <div class="milestone-grid">${milestones.map(m => {
        const d = m.thr - ev.total;
        const ok = d <= 0;
        return `<div class="milestone-chip ${ok ? "reached" : ""}">
          <div class="milestone-val">${ok ? "Raggiunto ✓" : ("+" + d.toFixed(2) + " pt")}</div>
          <div class="milestone-lbl">${m.lbl}</div>
        </div>`;
      }).join("")}</div>`;
  }
  [sVtf, sVf, sVe1, sVe2].forEach(el => el.addEventListener("input", updateCalculator));

  function renderStatsTab() {
    const hist = loadHistory();
    const agg = {};
    hist.forEach(h => {
      if (!h.chapStats) return;
      Object.entries(h.chapStats).forEach(([k, v]) => {
        if (!agg[k]) agg[k] = { ok: 0, total: 0 };
        agg[k].ok += v.ok;
        agg[k].total += v.total;
      });
    });

    const chapHost = document.getElementById("stats-chapters-host");
    const chapKeys = Object.keys(agg).sort();
    if (!chapKeys.length) {
      chapHost.innerHTML = `<p style="color:var(--muted);margin:4px 0;">Completa almeno un Test PC o una Prova Scritta per visualizzare le medie per capitolo e argomento.</p>`;
    } else {
      chapHost.innerHTML = `<div class="scroll-x-wrap sim-table-wrap"><table class="sim-table">
        <thead><tr><th>Capitolo / Argomento</th><th>Corrette / Totali</th><th>Precisione</th><th>Andamento</th></tr></thead>
        <tbody>${chapKeys.map(k => {
          const pct = Math.round((agg[k].ok / agg[k].total) * 100);
          const barCls = pct >= 70 ? "ok" : (pct >= 50 ? "warn" : "err");
          return `<tr><td><strong>${escHtml(k)}</strong></td><td class="tabular-nums">${agg[k].ok} / ${agg[k].total}</td><td class="tabular-nums"><strong>${pct}%</strong></td>
            <td><div class="bar-track"><div class="bar-fill ${barCls}" style="width:${pct}%"></div></div></td></tr>`;
        }).join("")}</tbody></table></div>`;
    }

    const histHost = document.getElementById("stats-history-host");
    if (!hist.length) {
      histHost.innerHTML = `<p style="color:var(--muted);margin:4px 0;">Nessun tentativo salvato finora in <code>localStorage</code>.</p>`;
    } else {
      histHost.innerHTML = `<div class="scroll-x-wrap sim-table-wrap"><table class="sim-table">
        <thead><tr><th>Data</th><th>Tipo</th><th>Prova</th><th>Dettaglio Punteggi</th><th>Esito</th></tr></thead>
        <tbody>${hist.map(h => {
          const det = h.type.includes("PC")
            ? `V_TF = <strong class="tabular-nums">${h.vtf.toFixed(2)}/30</strong> (${h.nOk}✓ ${h.nErr}✗ ${h.nBlank}○ · 0.3·V_TF = ${h.contrib.toFixed(2)})`
            : `Tot = <strong class="tabular-nums">${h.total.toFixed(2)}/33</strong> (PC:${(0.3*h.vtf).toFixed(1)} · F:${h.vf.toFixed(1)} · A:${h.ve1.toFixed(1)} · B:${h.ve2.toFixed(1)})`;
          const bdg = h.passed
            ? `<span class="app-badge app-badge-ok">${escHtml(h.outcome || "Superato")}</span>`
            : `<span class="app-badge app-badge-err">${escHtml(h.outcome || "Non superato")}</span>`;
          return `<tr><td class="tabular-nums">${escHtml(h.date)}</td><td>${escHtml(h.type)}</td><td>${escHtml(h.label)}</td><td>${det}</td><td>${bdg}</td></tr>`;
        }).join("")}</tbody></table></div>`;
    }

    if (window.AppUI && typeof window.AppUI.enhanceScrollWrappers === "function") {
      window.AppUI.enhanceScrollWrappers(document.getElementById("panel-stats"));
    }
  }

  document.getElementById("btn-clear-history").addEventListener("click", () => {
    saveHistory([]);
    renderStatsTab();
  });

  // ---------------- Boot ----------------
  loadPcMode("sim1");
  loadWrittenExam("A");
  updateWrVtfDisplay();
  updateCalculator();
  renderStatsTab();
})();

