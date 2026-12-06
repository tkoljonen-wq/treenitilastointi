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
const CACHE = CACHE_PREFIX + 'v6';

// Firebase SDK välimuistiin, jotta sovellus käynnistyy myös ilman verkkoa.
// Versio sama kuin db.js:ssä.
const SDK = 'https://www.gstatic.com/firebasejs/13.1.0/';

const TIEDOSTOT = [
  './',
  './index.html',
  './login.html',
  './style.css',
  './config.js',
  './ohjelma.js',
  './db.js',
  './app.js',
  './manifest.json',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './icons/icon-maskable.svg',
  SDK + 'firebase-app.js',
  SDK + 'firebase-auth.js',
  SDK + 'firebase-firestore.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return cache.addAll(TIEDOSTOT.map(function (url) {
          return new Request(url, { cache: 'reload' });
        }));
      })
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

/** Vain sovelluksen omat staattiset tiedostot ja Firebase SDK. */
function kasitellaanko(pyynto) {
  if (pyynto.method !== 'GET') return false;

  const url = new URL(pyynto.url);

  if (url.origin === self.location.origin) {
    // Kyselyparametrit = rajapintakutsu; /__/ = Firebase Auth
    if (url.search) return false;
    if (url.pathname.indexOf('/__/') !== -1) return false;
    return true;
  }

  // Firestore, Auth ja Googlen kirjautuminen kulkevat aina suoraan verkkoon
  return url.href.indexOf(SDK) === 0;
}

self.addEventListener('fetch', function (event) {
  const pyynto = event.request;
  if (!kasitellaanko(pyynto)) return;

  event.respondWith(
    fetch(pyynto, { cache: 'no-cache' })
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
          return osuma || (pyynto.mode === 'navigate' ? caches.match('./index.html') : Response.error());
        });
      })
  );
});
