/**
 * Paikallinen tallennus.
 *
 * Kaikki data kirjoitetaan ensin tähän ja vasta sitten lähetetään
 * Sheetsiin. Näin sovellus toimii täysin ilman verkkoa, ja edellisen
 * treenikerran tiedot näkyvät heti ilman latausviivettä.
 *
 * IndexedDB:  entries (kirjaukset), exercises (liikkeet), meta
 * localStorage: palvelinasetukset (pieni, luettava heti käynnistyksessä)
 */

const Store = (function () {

  const DB_NIMI = 'treenitilastointi';
  const DB_VERSIO = 1;

  const ASETUS_URL = 'treeni.url';
  const ASETUS_TOKEN = 'treeni.token';

  let db = null;

  // ─── Tietokannan avaus ──────────────────────────────────────────────

  function avaa() {
    if (db) return Promise.resolve(db);

    return new Promise(function (resolve, reject) {
      const pyynto = indexedDB.open(DB_NIMI, DB_VERSIO);

      pyynto.onupgradeneeded = function (event) {
        const tietokanta = event.target.result;

        if (!tietokanta.objectStoreNames.contains('entries')) {
          const store = tietokanta.createObjectStore('entries', { keyPath: 'id' });
          store.createIndex('exercise', 'exercise', { unique: false });
          store.createIndex('date', 'date', { unique: false });
        }
        if (!tietokanta.objectStoreNames.contains('exercises')) {
          tietokanta.createObjectStore('exercises', { keyPath: 'name' });
        }
        if (!tietokanta.objectStoreNames.contains('meta')) {
          tietokanta.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      pyynto.onsuccess = function () { db = pyynto.result; resolve(db); };
      pyynto.onerror = function () { reject(pyynto.error); };
    });
  }

  function transaktio(storeNimi, tila, tehtava) {
    return avaa().then(function (tietokanta) {
      return new Promise(function (resolve, reject) {
        const tx = tietokanta.transaction(storeNimi, tila);
        const store = tx.objectStore(storeNimi);
        let tulos;

        try {
          tulos = tehtava(store);
        } catch (virhe) {
          reject(virhe);
          return;
        }

        tx.oncomplete = function () { resolve(tulos); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function kaikki(store) {
    return new Promise(function (resolve, reject) {
      const pyynto = store.getAll();
      pyynto.onsuccess = function () { resolve(pyynto.result || []); };
      pyynto.onerror = function () { reject(pyynto.error); };
    });
  }

  // ─── Asetukset ──────────────────────────────────────────────────────

  /**
   * Palvelinosoite. Sovelluksen asetusnäkymässä annettu arvo voittaa
   * config.js:n oletuksen — näin varsinainen käyttäjä voi ottaa oman
   * taulukkonsa käyttöön koskematta koodiin.
   */
  function haeUrl() {
    return (localStorage.getItem(ASETUS_URL) ||
            (window.TREENI_CONFIG && window.TREENI_CONFIG.APPS_SCRIPT_URL) ||
            '').trim();
  }

  function haeToken() {
    return (localStorage.getItem(ASETUS_TOKEN) ||
            (window.TREENI_CONFIG && window.TREENI_CONFIG.API_TOKEN) ||
            '').trim();
  }

  function tallennaAsetukset(url, token) {
    if (url) localStorage.setItem(ASETUS_URL, url.trim());
    else localStorage.removeItem(ASETUS_URL);

    if (token) localStorage.setItem(ASETUS_TOKEN, token.trim());
    else localStorage.removeItem(ASETUS_TOKEN);
  }

  function onAsetettu() {
    return Boolean(haeUrl() && haeToken());
  }

  // ─── Liikkeet ───────────────────────────────────────────────────────

  function haeLiikkeet() {
    return transaktio('exercises', 'readonly', kaikki).then(function (lista) {
      return lista
        .filter(function (liike) { return liike.active !== false; })
        .sort(function (a, b) { return (a.order || 9999) - (b.order || 9999); });
    });
  }

  function tallennaLiikkeet(liikkeet) {
    return transaktio('exercises', 'readwrite', function (store) {
      store.clear();
      liikkeet.forEach(function (liike) { store.put(liike); });
    });
  }

  function lisaaLiike(liike) {
    return transaktio('exercises', 'readwrite', function (store) {
      store.put(liike);
    });
  }

  // ─── Kirjaukset ─────────────────────────────────────────────────────

  /** Näkyvät kirjaukset — poistetuiksi merkityt jätetään pois. */
  function haeKirjaukset() {
    return transaktio('entries', 'readonly', kaikki).then(function (lista) {
      return lista.filter(function (kirjaus) { return !kirjaus.deleted; })
        .sort(function (a, b) {
        const avainA = a.date + ' ' + (a.time || '');
        const avainB = b.date + ' ' + (b.time || '');
        if (avainA === avainB) return 0;
        return avainA < avainB ? 1 : -1; // uusin ensin
      });
    });
  }

  function tallennaKirjaus(kirjaus) {
    return transaktio('entries', 'readwrite', function (store) {
      store.put(kirjaus);
    });
  }

  function poistaKirjaus(id) {
    return transaktio('entries', 'readwrite', function (store) {
      store.delete(id);
    });
  }

  /**
   * Merkitsee kirjauksen poistetuksi. Rivi katoaa käyttöliittymästä heti,
   * mutta säilyy paikallisesti kunnes poisto on saatu vietyä palvelimelle
   * — muuten offline-tilassa tehty poisto unohtuisi.
   */
  function merkitsePoistetuksi(id) {
    return transaktio('entries', 'readwrite', function (store) {
      const pyynto = store.get(id);
      pyynto.onsuccess = function () {
        const kirjaus = pyynto.result;
        if (!kirjaus) return;
        kirjaus.deleted = true;
        kirjaus.synced = false;
        store.put(kirjaus);
      };
    });
  }

  /** Poistot, joita ei ole vielä viety palvelimelle. */
  function haePoistojono() {
    return transaktio('entries', 'readonly', kaikki).then(function (lista) {
      return lista.filter(function (kirjaus) { return kirjaus.deleted; });
    });
  }

  /** Poistaa lopullisesti, kun palvelin on vahvistanut poiston. */
  function poistaLopullisesti(idt) {
    return transaktio('entries', 'readwrite', function (store) {
      idt.forEach(function (id) { store.delete(id); });
    });
  }

  /** Merkitsee kirjaukset synkronoiduiksi onnistuneen lähetyksen jälkeen. */
  function merkitseSynkronoiduiksi(idt) {
    return transaktio('entries', 'readwrite', function (store) {
      idt.forEach(function (id) {
        const pyynto = store.get(id);
        pyynto.onsuccess = function () {
          const kirjaus = pyynto.result;
          if (kirjaus) {
            kirjaus.synced = true;
            store.put(kirjaus);
          }
        };
      });
    });
  }

  /** Kirjaukset, joita ei ole vielä saatu lähetettyä palvelimelle. */
  function haeJono() {
    return transaktio('entries', 'readonly', kaikki).then(function (lista) {
      return lista.filter(function (kirjaus) {
        return !kirjaus.synced && !kirjaus.deleted;
      });
    });
  }

  /**
   * Yhdistää palvelimen historian paikalliseen tietoon.
   *
   * Paikallinen versio voittaa aina, kun sitä ei ole vielä ehditty viedä
   * palvelimelle. Muuten lähettämätön kirjaus katoaisi ja poistetuksi
   * merkitty heräisi henkiin.
   */
  function yhdistaHistoria(palvelimenKirjaukset) {
    return Promise.all([haeJono(), haePoistojono()]).then(function (tulokset) {
      const paikalliset = tulokset[0].concat(tulokset[1]);

      const paikallisetIdt = {};
      paikalliset.forEach(function (k) { paikallisetIdt[k.id] = true; });

      return transaktio('entries', 'readwrite', function (store) {
        store.clear();

        palvelimenKirjaukset.forEach(function (kirjaus) {
          if (paikallisetIdt[kirjaus.id]) return;
          kirjaus.synced = true;
          store.put(kirjaus);
        });

        paikalliset.forEach(function (kirjaus) { store.put(kirjaus); });
      });
    });
  }

  // ─── Meta ───────────────────────────────────────────────────────────

  function haeMeta(avain) {
    return transaktio('meta', 'readonly', function (store) {
      return new Promise(function (resolve) {
        const pyynto = store.get(avain);
        pyynto.onsuccess = function () {
          resolve(pyynto.result ? pyynto.result.value : null);
        };
        pyynto.onerror = function () { resolve(null); };
      });
    });
  }

  function tallennaMeta(avain, arvo) {
    return transaktio('meta', 'readwrite', function (store) {
      store.put({ key: avain, value: arvo });
    });
  }

  // ─── Tietojen poisto ────────────────────────────────────────────────

  /** Tyhjentää kaiken puhelimeen tallennetun datan. Sheets säilyy. */
  function tyhjennaKaikki() {
    localStorage.removeItem(ASETUS_URL);
    localStorage.removeItem(ASETUS_TOKEN);

    return avaa().then(function (tietokanta) {
      return new Promise(function (resolve, reject) {
        const tx = tietokanta.transaction(['entries', 'exercises', 'meta'], 'readwrite');
        tx.objectStore('entries').clear();
        tx.objectStore('exercises').clear();
        tx.objectStore('meta').clear();
        tx.oncomplete = resolve;
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  return {
    haeUrl: haeUrl,
    haeToken: haeToken,
    tallennaAsetukset: tallennaAsetukset,
    onAsetettu: onAsetettu,

    haeLiikkeet: haeLiikkeet,
    tallennaLiikkeet: tallennaLiikkeet,
    lisaaLiike: lisaaLiike,

    haeKirjaukset: haeKirjaukset,
    tallennaKirjaus: tallennaKirjaus,
    poistaKirjaus: poistaKirjaus,
    merkitsePoistetuksi: merkitsePoistetuksi,
    haePoistojono: haePoistojono,
    poistaLopullisesti: poistaLopullisesti,
    merkitseSynkronoiduiksi: merkitseSynkronoiduiksi,
    haeJono: haeJono,
    yhdistaHistoria: yhdistaHistoria,

    haeMeta: haeMeta,
    tallennaMeta: tallennaMeta,

    tyhjennaKaikki: tyhjennaKaikki
  };
})();
