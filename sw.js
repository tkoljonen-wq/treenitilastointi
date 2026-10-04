/**
 * Service worker — network first.
 *
 * Haetaan aina ensin verkosta ja käytetään välimuistia vain jos verkkoa ei
 * ole. Näin sovellus päivittyy automaattisesti eikä käyttäjän tarvitse
 * koskaan tyhjentää välimuistia.
 *
 * Kaikki polut ovat suhteellisia, koska sovellus ajetaan GitHub Pagesin
 * alihakemistosta.
 */

// Origin tkoljonen-wq.github.io on jaettu muiden sovellusten kanssa:
// poistetaan vain tämän sovelluksen omat vanhat välimuistit
const CACHE_PREFIX = 'treenitilastointi-';
const CACHE = CACHE_PREFIX + 'v2';

const TIEDOSTOT = [
  './',
  './index.html',
  './style.css',
  './config.js',
  './store.js',
  './sheets.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './icons/icon-maskable.svg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(TIEDOSTOT); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (avaimet) {
        return Promise.all(avaimet.map(function (avain) {
          if (avain.startsWith(CACHE_PREFIX) && avain !== CACHE) return caches.delete(avain);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const pyynto = event.request;

  if (pyynto.method !== 'GET') return;

  // Apps Script -kutsut eivät kuulu välimuistiin: vanha vastaus näyttäisi
  // virheellisesti tuoreelta datalta.
  if (pyynto.url.indexOf('script.google.com') !== -1 ||
      pyynto.url.indexOf('googleusercontent.com') !== -1) {
    return;
  }

  event.respondWith(
    fetch(pyynto)
      .then(function (vastaus) {
        if (vastaus && vastaus.ok) {
          const kopio = vastaus.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(pyynto, kopio);
          });
        }
        return vastaus;
      })
      .catch(function () {
        return caches.match(pyynto).then(function (osuma) {
          return osuma || caches.match('./index.html');
        });
      })
  );
});
