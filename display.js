/* Mosque Screen display: endless slideshow of the images listed in slides.json
 * (same GitHub Pages site). Written in plain ES2017 so the TV's built-in browser can run it. */
(function () {
  "use strict";

  var cfg = window.MOSQUE_SCREEN_CONFIG || {};
  var CACHE_KEY = "mosque-screen:last-playlist";
  var DEFAULT_DURATION = 10;

  var layers = [document.getElementById("layerA"), document.getElementById("layerB")];
  var front = 0;                 // index in layers of the visible image
  var playlist = [];             // [{id, url, duration}]
  var settings = { default_duration_sec: DEFAULT_DURATION, fit: "contain" };
  var current = -1;              // index in playlist
  var timer = null;
  var signature = "";

  function showMessage(text) {
    var el = document.getElementById("message");
    if (text) { el.textContent = text; el.hidden = false; }
    else { el.hidden = true; }
  }

  // ------------------------------------------------------------ data
  function loadPlaylist() {
    // the query string skips GitHub Pages' 10-minute cache for the list only;
    // image names never change, so images stay cached
    return fetch("slides.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        return {
          settings: {
            default_duration_sec: data.default_duration_sec || DEFAULT_DURATION,
            fit: data.fit === "cover" ? "cover" : "contain"
          },
          slides: (data.slides || []).filter(function (s) { return s.active !== false; })
            .map(function (s) { return { id: s.id, url: s.file, duration: s.duration_sec }; })
        };
      });
  }

  function applyData(data, fromCache) {
    var sig = JSON.stringify(data);
    if (sig === signature) return;
    signature = sig;
    settings = data.settings;
    var keepId = playlist[current] && playlist[current].id;
    playlist = data.slides;
    layers.forEach(function (img) { img.classList.toggle("cover", settings.fit === "cover"); });
    if (!fromCache) {
      try { localStorage.setItem(CACHE_KEY, sig); } catch (e) { /* storage full */ }
    }
    if (!playlist.length) {
      clearTimeout(timer);
      layers.forEach(function (img) { img.classList.remove("visible"); });
      current = -1;
      showMessage("لا توجد صور في العرض بعد.\nأضفها من تطبيق «شاشة جامع الرضوان».");
      return;
    }
    showMessage("");
    var idx = playlist.findIndex(function (p) { return p.id === keepId; });
    if (idx < 0) { current = -1; next(); }      // first start, or current slide removed
    else { current = idx; }                     // keep showing, new order applies next
  }

  function refresh() {
    loadPlaylist()
      .then(function (data) { applyData(data, false); })
      .catch(function () {
        if (!playlist.length) showMessage("تعذّر الاتصال بالإنترنت… ستبدأ الصور عند عودة الاتصال.");
      });
  }

  // ------------------------------------------------------------ slideshow
  function durationOf(item) {
    return (item.duration || settings.default_duration_sec || DEFAULT_DURATION) * 1000;
  }

  function next() {
    clearTimeout(timer);
    if (!playlist.length) return;
    var target = (current + 1) % playlist.length;
    var item = playlist[target];
    var back = layers[1 - front];
    var done = false;

    function show(ok) {
      if (done) return;
      done = true;
      current = target;
      if (ok) {
        back.classList.add("visible");
        layers[front].classList.remove("visible");
        front = 1 - front;
      }
      // a broken or not-yet-published image is skipped quickly
      timer = setTimeout(next, ok ? durationOf(item) : 1500);
    }

    back.onload = function () { show(true); };
    back.onerror = function () { show(false); };
    if (back.getAttribute("src") === item.url && back.complete && back.naturalWidth) show(true);
    else back.src = item.url;
  }

  // ------------------------------------------------------------ full screen
  function toggleFullscreen() {
    var d = document, el = d.documentElement;
    var isFull = d.fullscreenElement || d.webkitFullscreenElement;
    if (isFull) {
      (d.exitFullscreen || d.webkitExitFullscreen || function () {}).call(d);
    } else {
      var req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        var p = req.call(el);
        if (p && p.catch) p.catch(function () {});
      }
    }
  }

  function setupFullscreenHint() {
    var el = document.documentElement;
    if (!(el.requestFullscreen || el.webkitRequestFullscreen)) return;
    var hint = document.getElementById("hint");
    hint.hidden = false;
    setTimeout(function () { hint.classList.add("fade"); }, 8000);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.keyCode === 13) toggleFullscreen();
    });
    document.addEventListener("click", toggleFullscreen);
  }

  // ------------------------------------------------------------ start
  function start() {
    try {
      var cached = localStorage.getItem(CACHE_KEY);
      if (cached) applyData(JSON.parse(cached), true);
    } catch (e) { /* ignore bad cache */ }
    refresh();
    setInterval(refresh, (cfg.refreshSeconds || 120) * 1000);
    setupFullscreenHint();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }

  start();
})();
