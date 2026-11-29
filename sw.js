/* Service worker: keeps the page and the slide images available when the
 * mosque's internet drops. Images (unique names, never change): cache first.
 * Page files and slides.json: network first, cache when offline. */
var SHELL = "shell-v2";
var IMAGES = "images-v2";
var MAX_IMAGES = 300;

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return c.addAll(["./", "index.html", "display.css", "display.js", "config.js"]);
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== SHELL && k !== IMAGES; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function trim(cache) {
  return cache.keys().then(function (keys) {
    var extra = keys.length - MAX_IMAGES;
    for (var i = 0; i < extra; i++) cache.delete(keys[i]);
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.indexOf("/slides/") >= 0) {
    e.respondWith(caches.open(IMAGES).then(function (cache) {
      return cache.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res.ok) cache.put(req, res.clone()).then(function () { trim(cache); });
          return res;
        });
      });
    }));
    return;
  }

  // slides.json?t=… : one cache entry regardless of the query string
  var key = url.pathname.endsWith("slides.json") ? url.pathname : req;
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok) {
      var copy = res.clone();
      caches.open(SHELL).then(function (c) { c.put(key, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(key);
  }));
});
