/**
 * Treenitilastointi — käyttöliittymä ja syöttövirta.
 *
 * Syöttöjärjestys: liike → sarjojen määrä → painot → toistot.
 * Edellisen treenikerran tiedot näytetään heti liikkeen valinnan jälkeen
 * ja käytetään kenttien esitäyttöön.
 */

(function () {
  'use strict';

  const CFG = window.TREENI_CONFIG || {};
  const PAINO_ASKEL = CFG.PAINO_ASKEL || 0.5;
  const SARJA_PIKAVALINNAT = CFG.SARJA_PIKAVALINNAT || [1, 2, 3, 4, 5, 6];
  const HISTORIA_NAYTETAAN = CFG.HISTORIA_NAYTETAAN || 3;
  const PROSENTTI_PYORISTYS = CFG.PROSENTTI_PYORISTYS || 2.5;

  const tila = {
    pvm: null,           // '2026-07-26'
    aika: null,          // '14:40'
    liikkeet: [],
    kirjaukset: [],
    ohjelmat: [],        // tuodut treeniohjelmat (db.js)
    avoinOhjelmaId: null,
    tuonti: null,
    muokkaus: null,
    harjoitus: null,           // { ohjelmaId, tunnus } — avoin ohjelman harjoitus
    ohjelmaKonteksti: null,    // { ohjelmaId, tunnus, tavoite } — syöttö ohjelmasta
    liikevalintaHarjoitukseen: false,      // { id | null, ohjelma: muokattava kopio, muuttunut }        // { tulos: Ohjelma.jasenna(), valinnat: {liike: oma liike} }
    valittu: null,       // valittu liike
    muokattava: null,    // muokattava kirjaus, tai null uutta kirjattaessa
    edelliset: [],       // saman liikkeen aiemmat kirjaukset, uusin ensin
    sarjoja: 0,
    painot: [],
    toistot: [],
    vaihe: 'sarjat',
    kayttaja: null,      // { nimi, email }
    odottaa: false,      // kirjoituksia, joita palvelin ei ole vielä vahvistanut
    valimuistista: true  // tieto puhelimen välimuistista, ei palvelimelta
  };

  // ═════════════════════════════════════════════════════════════════
  //   Apurit
  // ═════════════════════════════════════════════════════════════════

  function $(valitsin) { return document.querySelector(valitsin); }
  function $$(valitsin) { return Array.prototype.slice.call(document.querySelectorAll(valitsin)); }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  /** 12.5 → "12,5", 10 → "10", tyhjä → "" */
  function muotoiluLuku(arvo) {
    if (arvo === null || arvo === undefined || arvo === '') return '';
    return String(Math.round(Number(arvo) * 1000) / 1000).replace('.', ',');
  }

  /** "12,5" → 12.5, virheellinen → null */
  function lueLuku(teksti) {
    const siistitty = String(teksti === null || teksti === undefined ? '' : teksti)
      .trim().replace(',', '.');
    if (siistitty === '') return null;
    const luku = parseFloat(siistitty);
    return isNaN(luku) ? null : luku;
  }

  /** '2026-07-26' → '26.7.2026' */
  function muotoilePvm(iso) {
    const osat = String(iso || '').split('-');
    if (osat.length !== 3) return String(iso || '');
    return Number(osat[2]) + '.' + Number(osat[1]) + '.' + osat[0];
  }

  function isoPvm(paiva) {
    const kk = String(paiva.getMonth() + 1).padStart(2, '0');
    const pv = String(paiva.getDate()).padStart(2, '0');
    return paiva.getFullYear() + '-' + kk + '-' + pv;
  }

  function isoAika(paiva) {
    return String(paiva.getHours()).padStart(2, '0') + ':' +
           String(paiva.getMinutes()).padStart(2, '0');
  }

  let ilmoitusAjastin = null;

  function ilmoita(viesti, tyyppi) {
    const el = $('#ilmoitus');
    el.textContent = viesti;
    el.className = 'ilmoitus' + (tyyppi ? ' ' + tyyppi : '');
    el.hidden = false;

    clearTimeout(ilmoitusAjastin);
    ilmoitusAjastin = setTimeout(function () { el.hidden = true; }, 3500);
  }

  function naytaNakyma(nimi) {
    $$('.nakyma').forEach(function (osa) {
      osa.classList.toggle('aktiivinen', osa.id === 'nakyma-' + nimi);
    });
    window.scrollTo(0, 0);
  }

  // ═════════════════════════════════════════════════════════════════
  //   Ajankohta
  // ═════════════════════════════════════════════════════════════════

  function asetaNykyhetki() {
    const nyt = new Date();
    tila.pvm = isoPvm(nyt);
    tila.aika = isoAika(nyt);
    paivitaAjankohta();
  }

  function paivitaAjankohta() {
    $('#ajankohta-teksti').textContent = muotoilePvm(tila.pvm) + ' klo ' + tila.aika;
    $('#kentta-pvm').value = tila.pvm;
    $('#kentta-aika').value = tila.aika;

    const tanaan = isoPvm(new Date());
    $('#paivan-otsikko').textContent =
      tila.pvm === tanaan ? 'Tänään kirjatut' : muotoilePvm(tila.pvm) + ' kirjatut';
  }

  // ═════════════════════════════════════════════════════════════════
  //   Koti
  // ═════════════════════════════════════════════════════════════════

  function piirraKoti() {
    paivitaAjankohta();
    piirraOhjelmakortti();

    const sailio = $('#paivan-kirjaukset');
    sailio.innerHTML = '';

    const paivan = tila.kirjaukset.filter(function (k) { return k.date === tila.pvm; });

    if (!paivan.length) {
      const tyhja = document.createElement('div');
      tyhja.className = 'tyhja';
      tyhja.textContent = 'Ei vielä kirjauksia. Aloita napista alhaalta.';
      sailio.appendChild(tyhja);
      return;
    }

    paivan.forEach(function (kirjaus) {
      const rivi = document.createElement('div');
      rivi.className = 'kirjaus';

      // Rivin napautus avaa muokkaukseen
      const tiedot = document.createElement('button');
      tiedot.className = 'kirjaus-tiedot';
      tiedot.type = 'button';

      const liike = document.createElement('div');
      liike.className = 'liike';
      liike.textContent = kirjaus.exercise;

      const tilamerkki = document.createElement('span');
      tilamerkki.className = 'tila ' + (kirjaus.synced ? 'valmis' : 'odottaa');
      tilamerkki.textContent = kirjaus.synced ? ' ✓' : ' ⏳';
      tilamerkki.title = kirjaus.synced ? 'Synkronoitu' : 'Odottaa lähetystä';
      liike.appendChild(tilamerkki);

      const sarjat = document.createElement('div');
      sarjat.className = 'sarjat';
      sarjat.textContent = kuvaaSarjat(kirjaus);

      tiedot.appendChild(liike);
      tiedot.appendChild(sarjat);
      tiedot.addEventListener('click', function () { avaaMuokkaus(kirjaus); });

      const poista = document.createElement('button');
      poista.className = 'kuvakenappi';
      poista.type = 'button';
      poista.textContent = '🗑';
      poista.setAttribute('aria-label', 'Poista kirjaus ' + kirjaus.exercise);
      poista.addEventListener('click', function () { varmistaPoisto(kirjaus); });

      rivi.appendChild(tiedot);
      rivi.appendChild(poista);
      sailio.appendChild(rivi);
    });
  }

  /** "10-12,5-15-17,5 kg  ×  10-10-10-10" */
  function kuvaaSarjat(kirjaus) {
    const sarjat = kirjaus.sets || [];
    const toistot = sarjat.map(function (s) { return muotoiluLuku(s.reps); }).join('-');
    const onPainoja = sarjat.some(function (s) {
      return s.weight !== null && s.weight !== undefined && s.weight !== '';
    });

    if (!onPainoja) return sarjat.length + ' × ' + toistot;

    const painot = sarjat.map(function (s) { return muotoiluLuku(s.weight); }).join('-');
    return painot + ' kg  ×  ' + toistot;
  }

  // ═════════════════════════════════════════════════════════════════
  //   Liikkeen valinta
  // ═════════════════════════════════════════════════════════════════

  function avaaLiikevalinta() {
    $('#liikehaku').value = '';
    piirraLiikelista('');
    naytaNakyma('liikevalinta');
  }

  function piirraLiikelista(haku) {
    const sailio = $('#liikelista');
    sailio.innerHTML = '';

    const hakusana = String(haku || '').trim().toLowerCase();

    if (!tila.liikkeet.length) {
      const tyhja = document.createElement('div');
      tyhja.className = 'tyhja';
      tyhja.textContent = tila.valimuistista
        ? 'Liikelista latautuu, kun verkkoyhteys on käytettävissä.'
        : 'Liikelista on tyhjä. Lisää liike alhaalta.';
      sailio.appendChild(tyhja);
      return;
    }

    if (hakusana) {
      const osumat = tila.liikkeet.filter(function (liike) {
        return (liike.name + ' ' + (liike.aliases || '') + ' ' + (liike.muscle || ''))
          .toLowerCase().indexOf(hakusana) !== -1;
      });
      lisaaLiikerivit(sailio, osumat);
      return;
    }

    // Viimeksi käytetyt ylimmäisenä — ne osuvat lähes aina oikeaan
    const viimeksi = [];
    const nahdyt = {};
    tila.kirjaukset.forEach(function (kirjaus) {
      if (viimeksi.length >= 5 || nahdyt[kirjaus.exercise]) return;
      const liike = tila.liikkeet.filter(function (l) { return l.name === kirjaus.exercise; })[0];
      if (liike) { nahdyt[kirjaus.exercise] = true; viimeksi.push(liike); }
    });

    if (viimeksi.length) {
      lisaaOtsikko(sailio, 'Viimeksi käytetyt');
      lisaaLiikerivit(sailio, viimeksi);
      lisaaOtsikko(sailio, 'Kaikki liikkeet');
    }

    lisaaLiikerivit(sailio, tila.liikkeet);
  }

  function lisaaOtsikko(sailio, teksti) {
    const otsikko = document.createElement('div');
    otsikko.className = 'ryhmaotsikko';
    otsikko.textContent = teksti;
    sailio.appendChild(otsikko);
  }

  function lisaaLiikerivit(sailio, liikkeet) {
    if (!liikkeet.length) {
      const tyhja = document.createElement('div');
      tyhja.className = 'tyhja';
      tyhja.textContent = 'Ei osumia.';
      sailio.appendChild(tyhja);
      return;
    }

    liikkeet.forEach(function (liike) {
      const nappi = document.createElement('button');
      nappi.className = 'liikerivi';
      nappi.type = 'button';

      const nimi = document.createElement('span');
      nimi.className = 'nimi';
      nimi.textContent = liike.name;
      nappi.appendChild(nimi);

      const viimeisin = etsiEdelliset(liike.name)[0];
      const lisatieto = document.createElement('span');
      lisatieto.className = 'lisatieto';
      lisatieto.textContent = viimeisin ? muotoilePvm(viimeisin.date) : (liike.muscle || '');
      nappi.appendChild(lisatieto);

      nappi.addEventListener('click', function () { valitseLiikeListalta(liike); });
      sailio.appendChild(nappi);
    });
  }

  /** Saman liikkeen aiemmat kirjaukset. Muokattava kirjaus jätetään pois,
      jottei se näy itselleen "edellisenä kertana". */
  function etsiEdelliset(liikeNimi, ohitaId) {
    return tila.kirjaukset.filter(function (kirjaus) {
      return kirjaus.exercise === liikeNimi && kirjaus.id !== ohitaId;
    });
  }

  // ═════════════════════════════════════════════════════════════════
  //   Syöttö
  // ═════════════════════════════════════════════════════════════════

  /** Liikevalinnasta: harjoituksen "+ Muu liike" kirjaa osaksi harjoitusta. */
  function valitseLiikeListalta(liike) {
    tila.ohjelmaKonteksti = tila.liikevalintaHarjoitukseen && tila.harjoitus
      ? { ohjelmaId: tila.harjoitus.ohjelmaId, tunnus: tila.harjoitus.tunnus, tavoite: null }
      : null;
    valitseLiike(liike);
  }

  function valitseLiike(liike) {
    tila.valittu = liike;
    tila.muokattava = null;
    tila.edelliset = etsiEdelliset(liike.name);
    tila.sarjoja = 0;
    tila.painot = [];
    tila.toistot = [];
    tila.vaihe = 'sarjat';

    $('#syotto-otsikko').textContent = liike.name;
    $('#kentta-muistiinpano').value = '';
    $('#muokkaus-ajankohta').hidden = true;
    $('#poista-kirjaus').hidden = true;

    piirraTavoite();
    piirraEdellinen();
    piirraSarjavalinnat();
    piilotaAskelmat();
    esitaytaOhjelmasta();
    paivitaJatkonappi();

    naytaNakyma('syotto');
  }

  /**
   * Avaa olemassa olevan kirjauksen muokattavaksi. Sama näkymä kuin
   * uudessa kirjauksessa, mutta kaikki vaiheet ovat heti auki ja
   * täytettyinä, ja kirjauksella on oma muokattava ajankohtansa.
   */
  function avaaMuokkaus(kirjaus) {
    const tunnettu = tila.liikkeet.filter(function (liike) {
      return liike.name === kirjaus.exercise;
    })[0];

    const onPainoja = kirjaus.sets.some(function (sarja) {
      return sarja.weight !== null && sarja.weight !== undefined && sarja.weight !== '';
    });

    // Poistettu liike ei löydy listalta — päätellään tyyppi kirjauksesta
    tila.valittu = tunnettu || {
      name: kirjaus.exercise,
      type: onPainoja ? 'paino' : 'kehonpaino'
    };

    tila.muokattava = kirjaus;
    tila.ohjelmaKonteksti = null;
    $('#tavoite-kortti').innerHTML = '';
    tila.edelliset = etsiEdelliset(kirjaus.exercise, kirjaus.id);
    tila.painot = kirjaus.sets.map(function (sarja) { return sarja.weight; });
    tila.toistot = kirjaus.sets.map(function (sarja) { return sarja.reps; });
    tila.vaihe = 'toistot';

    $('#syotto-otsikko').textContent = 'Muokkaa: ' + kirjaus.exercise;
    $('#kentta-muistiinpano').value = kirjaus.note || '';
    $('#muokkaus-ajankohta').hidden = false;
    $('#muokkaus-pvm').value = kirjaus.date;
    $('#muokkaus-aika').value = kirjaus.time || '';
    $('#poista-kirjaus').hidden = false;

    piirraEdellinen();
    piirraSarjavalinnat();
    piilotaAskelmat();

    valitseSarjamaara(kirjaus.sets.length);
    piirraSarjarivit();
    if (!onKehonpaino()) naytaAskelma('painot');
    naytaAskelma('toistot');
    paivitaJatkonappi();

    naytaNakyma('syotto');
  }

  function piirraEdellinen() {
    const sailio = $('#edellinen-kortti');
    sailio.innerHTML = '';

    if (!tila.edelliset.length) {
      const kortti = document.createElement('div');
      kortti.className = 'kortti';
      kortti.innerHTML = '<h2>Edellinen kerta</h2>';
      const tyhja = document.createElement('p');
      tyhja.className = 'ohje';
      tyhja.style.margin = '0';
      tyhja.textContent = 'Ei aiempia kirjauksia tästä liikkeestä.';
      kortti.appendChild(tyhja);
      sailio.appendChild(kortti);
      return;
    }

    tila.edelliset.slice(0, HISTORIA_NAYTETAAN).forEach(function (kirjaus, jarjestys) {
      const kortti = document.createElement('div');
      kortti.className = 'kortti' + (jarjestys === 0 ? ' edellinen' : '');

      const otsikko = document.createElement('h2');
      otsikko.textContent = jarjestys === 0 ? 'Edellinen kerta' : 'Sitä ennen';
      kortti.appendChild(otsikko);

      const paiva = document.createElement('div');
      paiva.className = 'paiva';
      paiva.textContent = muotoilePvm(kirjaus.date) +
        (kirjaus.time ? ' klo ' + kirjaus.time : '') +
        ' — ' + kirjaus.sets.length + ' sarjaa';
      kortti.appendChild(paiva);

      const liput = document.createElement('div');
      liput.className = 'sarjaliput';
      kirjaus.sets.forEach(function (sarja) {
        const lippu = document.createElement('span');
        lippu.className = 'sarjalippu';
        const paino = muotoiluLuku(sarja.weight);
        lippu.textContent = paino
          ? paino + ' kg × ' + muotoiluLuku(sarja.reps)
          : muotoiluLuku(sarja.reps) + ' toistoa';
        liput.appendChild(lippu);
      });
      kortti.appendChild(liput);

      if (kirjaus.note) {
        const muistiinpano = document.createElement('div');
        muistiinpano.className = 'paiva';
        muistiinpano.textContent = kirjaus.note;
        kortti.appendChild(muistiinpano);
      }

      if (jarjestys === 0) {
        const nappi = document.createElement('button');
        nappi.className = 'nappi';
        nappi.type = 'button';
        nappi.textContent = 'Kopioi edellinen sellaisenaan';
        nappi.addEventListener('click', function () { kopioiEdellinen(kirjaus); });
        kortti.appendChild(nappi);
      }

      // Vanhemmat kerrat vain jos niitä on — muuten kortti jää tyhjäksi
      if (jarjestys === 0 || tila.edelliset.length > 1) sailio.appendChild(kortti);
    });
  }

  function kopioiEdellinen(kirjaus) {
    valitseSarjamaara(kirjaus.sets.length);

    kirjaus.sets.forEach(function (sarja, i) {
      tila.painot[i] = sarja.weight;
      tila.toistot[i] = sarja.reps;
    });

    piirraSarjarivit();
    naytaAskelma('painot');
    naytaAskelma('toistot');
    tila.vaihe = 'toistot';
    paivitaJatkonappi();
  }

  function piirraSarjavalinnat() {
    const sailio = $('#sarjavalinnat');
    sailio.innerHTML = '';

    SARJA_PIKAVALINNAT.forEach(function (maara) {
      const nappi = document.createElement('button');
      nappi.className = 'valinta';
      nappi.type = 'button';
      nappi.textContent = maara;
      nappi.dataset.maara = maara;
      nappi.addEventListener('click', function () {
        asetaSarjamaara(maara);
      });
      sailio.appendChild(nappi);
    });

    const muu = document.createElement('button');
    muu.className = 'valinta';
    muu.type = 'button';
    muu.textContent = 'muu';
    muu.addEventListener('click', function () {
      const vastaus = prompt('Sarjojen määrä?', String(tila.sarjoja || 4));
      const maara = parseInt(vastaus, 10);
      if (!maara || maara < 1 || maara > 30) return;

      asetaSarjamaara(maara);
    });
    sailio.appendChild(muu);
  }

  /**
   * Sarjamäärän valinta avaa seuraavan vaiheen. Muokkaustilassa kaikki
   * vaiheet ovat jo auki, joten siellä ei palata taaksepäin painovaiheeseen.
   */
  function asetaSarjamaara(maara) {
    valitseSarjamaara(maara);
    piirraSarjarivit();

    if (!onKehonpaino()) naytaAskelma('painot');
    if (tila.muokattava || onKehonpaino()) naytaAskelma('toistot');

    if (!tila.muokattava) tila.vaihe = onKehonpaino() ? 'toistot' : 'painot';

    paivitaJatkonappi();
  }

  function onKehonpaino() {
    return tila.valittu && tila.valittu.type === 'kehonpaino';
  }

  function valitseSarjamaara(maara) {
    tila.sarjoja = maara;

    const edellinen = tila.edelliset[0];
    const uudetPainot = [];
    const uudetToistot = [];

    for (let i = 0; i < maara; i++) {
      // Esitäyttö edellisestä kerrasta; puuttuvat sarjat perivät viimeisen arvon
      let paino = tila.painot[i];
      let toisto = tila.toistot[i];

      if (paino === undefined && edellinen) {
        const lahde = edellinen.sets[i] || edellinen.sets[edellinen.sets.length - 1];
        paino = lahde ? lahde.weight : null;
      }
      if (toisto === undefined && edellinen) {
        const lahde = edellinen.sets[i] || edellinen.sets[edellinen.sets.length - 1];
        toisto = lahde ? lahde.reps : null;
      }

      uudetPainot.push(paino === undefined ? null : paino);
      uudetToistot.push(toisto === undefined ? null : toisto);
    }

    tila.painot = uudetPainot;
    tila.toistot = uudetToistot;

    $$('#sarjavalinnat .valinta').forEach(function (nappi) {
      nappi.classList.toggle('valittu', Number(nappi.dataset.maara) === maara);
    });
  }

  function piirraSarjarivit() {
    piirraRivit($('#painorivit'), 'paino');
    piirraRivit($('#toistorivit'), 'toisto');
  }

  function piirraRivit(sailio, laji) {
    sailio.innerHTML = '';

    const arvot = laji === 'paino' ? tila.painot : tila.toistot;
    const askel = laji === 'paino' ? PAINO_ASKEL : 1;

    for (let i = 0; i < tila.sarjoja; i++) {
      const rivi = document.createElement('div');
      rivi.className = 'sarjarivi';

      const numero = document.createElement('span');
      numero.className = 'numero';
      numero.textContent = (i + 1) + '.';
      rivi.appendChild(numero);

      const vahenna = document.createElement('button');
      vahenna.className = 'askel';
      vahenna.type = 'button';
      vahenna.textContent = '−';
      vahenna.setAttribute('aria-label', 'Vähennä');

      const kentta = document.createElement('input');
      kentta.type = 'text';
      kentta.inputMode = 'decimal';
      kentta.value = muotoiluLuku(arvot[i]);
      kentta.setAttribute('aria-label',
        (laji === 'paino' ? 'Paino' : 'Toistot') + ', sarja ' + (i + 1));

      const lisaa = document.createElement('button');
      lisaa.className = 'askel';
      lisaa.type = 'button';
      lisaa.textContent = '+';
      lisaa.setAttribute('aria-label', 'Lisää');

      const yksikko = document.createElement('span');
      yksikko.className = 'yksikko';
      yksikko.textContent = laji === 'paino' ? 'kg' : 'krt';

      kentta.addEventListener('input', function () {
        arvot[i] = lueLuku(kentta.value);
        paivitaJatkonappi();
      });

      kentta.addEventListener('blur', function () {
        kentta.value = muotoiluLuku(arvot[i]);
      });

      const muuta = function (suunta) {
        const nykyinen = arvot[i] === null || arvot[i] === undefined ? 0 : arvot[i];
        let uusi = Math.round((nykyinen + suunta * askel) * 1000) / 1000;
        if (uusi < 0) uusi = 0;
        arvot[i] = uusi;
        kentta.value = muotoiluLuku(uusi);
        paivitaJatkonappi();
      };

      toistuvaPainallus(vahenna, function () { muuta(-1); });
      toistuvaPainallus(lisaa, function () { muuta(1); });

      rivi.appendChild(vahenna);
      rivi.appendChild(kentta);
      rivi.appendChild(lisaa);
      rivi.appendChild(yksikko);
      sailio.appendChild(rivi);
    }
  }

  /**
   * Napautus muuttaa arvoa kerran, pohjassa pito toistaa nopeasti.
   * 0,5 kg:n askeleella iso muutos veisi muuten kymmeniä napautuksia.
   */
  function toistuvaPainallus(nappi, tehtava) {
    let viiveAjastin = null;
    let toistoAjastin = null;

    function aloita(event) {
      event.preventDefault();

      // Nollataan edellinen kierros ensin. Ilman tätä peräkkäiset
      // pointerdownit ilman väliin tulevaa pointerupia (monikosketus,
      // keskeytynyt ele) jättäisivät ajastimia päälle ja arvo lähtisi
      // kasvamaan itsestään.
      lopeta();

      tehtava();
      viiveAjastin = setTimeout(function () {
        toistoAjastin = setInterval(tehtava, 80);
      }, 450);
    }

    function lopeta() {
      clearTimeout(viiveAjastin);
      clearInterval(toistoAjastin);
      viiveAjastin = null;
      toistoAjastin = null;
    }

    nappi.addEventListener('pointerdown', aloita);
    nappi.addEventListener('pointerup', lopeta);
    nappi.addEventListener('pointerleave', lopeta);
    nappi.addEventListener('pointercancel', lopeta);
  }

  function naytaAskelma(nimi) {
    $('#askelma-' + nimi).hidden = false;
    if (nimi === 'toistot') $('#askelma-muistiinpano').hidden = false;
  }

  function piilotaAskelmat() {
    $('#askelma-painot').hidden = true;
    $('#askelma-toistot').hidden = true;
    $('#askelma-muistiinpano').hidden = true;
    $$('#sarjavalinnat .valinta').forEach(function (nappi) {
      nappi.classList.remove('valittu');
    });
  }

  function paivitaJatkonappi() {
    const nappi = $('#jatka-nappi');

    if (!tila.sarjoja) {
      nappi.textContent = 'Valitse sarjojen määrä';
      nappi.disabled = true;
      return;
    }

    if (tila.vaihe === 'painot') {
      nappi.textContent = 'Seuraava: toistot';
      nappi.disabled = !painotTaytetty();
      return;
    }

    nappi.textContent = tila.muokattava ? 'Tallenna muutokset' : 'Tallenna';
    nappi.disabled = !painotTaytetty() || !toistotTaytetty();
  }

  function painotTaytetty() {
    if (onKehonpaino()) return true;
    return tila.painot.slice(0, tila.sarjoja).every(function (arvo) {
      return arvo !== null && arvo !== undefined;
    });
  }

  function toistotTaytetty() {
    return tila.toistot.slice(0, tila.sarjoja).every(function (arvo) {
      return arvo !== null && arvo !== undefined && arvo > 0;
    });
  }

  function jatkaNapista() {
    if (tila.vaihe === 'painot') {
      naytaAskelma('toistot');
      tila.vaihe = 'toistot';
      paivitaJatkonappi();
      $('#askelma-toistot').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    tallennaKirjaus();
  }

  // ═════════════════════════════════════════════════════════════════
  //   Tallennus
  // ═════════════════════════════════════════════════════════════════

  function tallennaKirjaus() {
    const sarjat = [];
    for (let i = 0; i < tila.sarjoja; i++) {
      sarjat.push({
        set: i + 1,
        weight: onKehonpaino() ? null : tila.painot[i],
        reps: tila.toistot[i]
      });
    }

    const muokataan = Boolean(tila.muokattava);

    // Muokatessa tunniste säilyy, jolloin palvelin kirjoittaa saman
    // kirjauksen rivit uusiksi eikä lisää kaksoiskappaletta.
    const kirjaus = {
      id: muokataan ? tila.muokattava.id : uuid(),
      date: muokataan ? ($('#muokkaus-pvm').value || tila.muokattava.date) : tila.pvm,
      time: muokataan ? ($('#muokkaus-aika').value || tila.muokattava.time) : tila.aika,
      exercise: tila.valittu.name,
      note: $('#kentta-muistiinpano').value.trim(),
      sets: sarjat,
      // Ohjelmasta tehdyn kirjauksen muokkaus säilyttää ohjelmaviittauksen
      program: muokataan ? tila.muokattava.program
        : (tila.ohjelmaKonteksti ? tila.ohjelmaKonteksti.ohjelmaId : null),
      session: muokataan ? tila.muokattava.session
        : (tila.ohjelmaKonteksti ? tila.ohjelmaKonteksti.tunnus : null),
      synced: false
    };

    // Firestore näyttää kirjauksen kuuntelijassa heti, myös ilman verkkoa,
    // ja lähettää sen palvelimelle kun yhteys on olemassa.
    try {
      Db.tallennaKirjaus(kirjaus);
    } catch (virhe) {
      ilmoita('Tallennus epäonnistui: ' + virhe.message, 'virhe');
      return;
    }

    tila.muokattava = null;
    tila.ohjelmaKonteksti = null;
    palaaSyotosta();
    ilmoita((muokataan ? 'Muutokset tallennettu: ' : 'Tallennettu: ') +
            kirjaus.exercise, 'onnistui');
  }

  /** Syötön jälkeen takaisin harjoituksen listaan, jos sieltä tultiin. */
  function palaaSyotosta() {
    if (tila.harjoitus && avoinHarjoitus()) {
      piirraHarjoitus();
      naytaNakyma('harjoitus');
    } else {
      tila.harjoitus = null;
      naytaNakyma('koti');
    }
  }

  function varmistaPoisto(kirjaus) {
    const vahvistus = confirm(
      'Poistetaanko kirjaus?\n\n' +
      kirjaus.exercise + '\n' +
      kuvaaSarjat(kirjaus) + '\n' +
      muotoilePvm(kirjaus.date) + (kirjaus.time ? ' klo ' + kirjaus.time : '')
    );
    if (!vahvistus) return;

    try {
      Db.poistaKirjaus(kirjaus.id);
    } catch (virhe) {
      ilmoita('Poisto epäonnistui: ' + virhe.message, 'virhe');
      return;
    }

    tila.muokattava = null;
    tila.ohjelmaKonteksti = null;
    palaaSyotosta();
    ilmoita('Kirjaus poistettu', 'onnistui');
  }

  // ═════════════════════════════════════════════════════════════════
  //   Uusi liike
  // ═════════════════════════════════════════════════════════════════

  function avaaUusiLiike() {
    $('#uusi-nimi').value = $('#liikehaku').value.trim();
    $('#uusi-lihasryhma').value = '';
    $('#uusi-tyyppi').value = 'paino';
    $('#dialogi-uusi-liike').showModal();
  }

  function kasitteleUusiLiike() {
    const dialogi = $('#dialogi-uusi-liike');
    if (dialogi.returnValue !== 'ok') return;

    const nimi = $('#uusi-nimi').value.trim();
    if (!nimi) return;

    const onJo = tila.liikkeet.some(function (liike) {
      return liike.name.toLowerCase() === nimi.toLowerCase();
    });
    if (onJo) {
      ilmoita('Liike "' + nimi + '" on jo listalla', 'virhe');
      return;
    }

    const liike = {
      name: nimi,
      muscle: $('#uusi-lihasryhma').value.trim(),
      type: $('#uusi-tyyppi').value,
      aliases: '',
      order: tila.liikkeet.length + 1,
      active: true
    };

    // Kuuntelija päivittää listan heti, myös ilman verkkoa.
    Db.lisaaLiike(liike);
    ilmoita('Liike lisätty', 'onnistui');
  }

  // ═════════════════════════════════════════════════════════════════
  //   Synkronointitila
  // ═════════════════════════════════════════════════════════════════

  function paivitaTila(teksti, luokka) {
    const el = $('#synkronointitila');
    el.textContent = teksti;
    el.className = 'tila' + (luokka ? ' ' + luokka : '');
  }

  /** Yläpalkin merkki Firestoren metatiedoista. */
  function piirraSynkronointitila() {
    const odottavia = tila.kirjaukset.filter(function (k) { return !k.synced; }).length;

    if (tila.odottaa) {
      paivitaTila('⏳' + (odottavia ? ' ' + odottavia : ''), 'odottaa');
    } else if (tila.valimuistista) {
      paivitaTila('○ offline', 'odottaa');
    } else {
      paivitaTila('✓', 'valmis');
    }
  }

  /** Firestoren kuuntelija kutsuu tätä aina kun data tai sen tila muuttuu. */
  function kunDataMuuttuu(data) {
    tila.kirjaukset = data.kirjaukset;
    tila.liikkeet = data.liikkeet;
    tila.ohjelmat = data.ohjelmat || [];
    tila.odottaa = data.odottaa;
    tila.valimuistista = data.valimuistista;

    piirraKoti();
    piirraSynkronointitila();

    if ($('#nakyma-liikevalinta').classList.contains('aktiivinen')) {
      piirraLiikelista($('#liikehaku').value);
    }
    if ($('#nakyma-asetukset').classList.contains('aktiivinen')) {
      piirraAsetustiedot();
    }
    if ($('#nakyma-ohjelmat').classList.contains('aktiivinen')) {
      piirraOhjelmalista();
    }
    if ($('#nakyma-ohjelma').classList.contains('aktiivinen')) {
      piirraOhjelma();
    }
    if ($('#nakyma-harjoitus').classList.contains('aktiivinen')) {
      piirraHarjoitus();
    }
  }

  /**
   * Lukuvirhe. permission-denied tarkoittaa, että tili ei ole sallittujen
   * listalla (Firestoren säännöt) — kirjataan ulos.
   */
  function kunLukuEpaonnistuu(virhe) {
    console.error(virhe);
    if (virhe && virhe.code === 'permission-denied') {
      const email = tila.kayttaja ? tila.kayttaja.email : '';
      Db.kirjauduUlos();
      naytaKirjautuminen('Tilillä ' + email + ' ei ole käyttöoikeutta tähän sovellukseen.');
      return;
    }
    paivitaTila('⚠', 'virhe');
    ilmoita('Tietojen haku epäonnistui: ' + virhe.message, 'virhe');
  }

  // ═════════════════════════════════════════════════════════════════
  //   Kirjautuminen
  // ═════════════════════════════════════════════════════════════════

  function naytaKirjautuminen(virheviesti) {
    tila.kayttaja = null;
    tila.kirjaukset = [];
    tila.liikkeet = [];
    $('#kirjautumisvirhe').textContent = virheviesti ? '⚠ ' + virheviesti : '';
    paivitaTila('', '');
    naytaNakyma('kirjautuminen');
  }

  function kunKirjautuminenMuuttuu(kayttaja, virheviesti) {
    if (!kayttaja) {
      naytaKirjautuminen(virheviesti);
      return;
    }

    const vaihtui = !tila.kayttaja || tila.kayttaja.email !== kayttaja.email;
    tila.kayttaja = kayttaja;
    Db.kuuntele(kunDataMuuttuu, kunLukuEpaonnistuu);
    if (vaihtui) naytaNakyma('koti');
  }

  function kirjaudu() {
    $('#kirjautumisvirhe').textContent = '';
    Db.kirjaudu().catch(function (virhe) {
      $('#kirjautumisvirhe').textContent = '⚠ ' + (virhe.message || 'Kirjautuminen epäonnistui');
    });
  }

  function kirjauduUlos() {
    if (!confirm('Kirjaudutaanko ulos?')) return;
    Db.kirjauduUlos();
  }

  // ═════════════════════════════════════════════════════════════════
  //   Asetukset
  // ═════════════════════════════════════════════════════════════════

  function avaaAsetukset() {
    piirraAsetustiedot();
    naytaNakyma('asetukset');
  }

  function piirraAsetustiedot() {
    const k = tila.kayttaja;
    $('#tilitiedot').textContent = k ? 'Kirjautuneena: ' + (k.nimi ? k.nimi + ', ' : '') + k.email : '';

    const odottavia = tila.kirjaukset.filter(function (kirjaus) { return !kirjaus.synced; }).length;
    let teksti;
    if (tila.odottaa) {
      teksti = 'Muutoksia odottaa lähetystä' +
        (odottavia ? ' (' + odottavia + ' kirjausta)' : '') +
        '. Ne lähtevät automaattisesti, kun verkko on käytettävissä.';
    } else if (tila.valimuistista) {
      teksti = 'Ei yhteyttä palvelimeen. Kirjaukset tallentuvat puhelimeen ja lähtevät myöhemmin.';
    } else {
      teksti = 'Kaikki tiedot ovat tallessa palvelimella.';
    }
    const aktiivinen = aktiivinenOhjelma();
    $('#ohjelmatiedot').textContent = aktiivinen
      ? 'Aktiivinen: ' + aktiivinen.name
      : (tila.ohjelmat.length ? 'Ei aktiivista ohjelmaa' : 'Ei vielä ohjelmia');

    $('#synkronointitiedot').textContent = teksti +
      ' Kirjauksia yhteensä ' + tila.kirjaukset.length + '.';
  }

  /**
   * CSV Suomen Exceliin: puolipiste-erotin, desimaalipilkku, UTF-8 BOM.
   * Yksi rivi per sarja, vanhin ensin.
   */
  function vieCsv() {
    if (!tila.kirjaukset.length) { ilmoita('Ei vietävää', 'virhe'); return; }

    function kentta(arvo) {
      const teksti = String(arvo === null || arvo === undefined ? '' : arvo);
      return /[;"\n\r]/.test(teksti) ? '"' + teksti.replace(/"/g, '""') + '"' : teksti;
    }

    const rivit = [['Pvm', 'Aika', 'Liike', 'Sarja', 'Paino (kg)', 'Toistot', 'Muistiinpano']];
    tila.kirjaukset.slice().reverse().forEach(function (kirjaus) {
      kirjaus.sets.forEach(function (sarja) {
        rivit.push([
          muotoilePvm(kirjaus.date), kirjaus.time || '', kirjaus.exercise, sarja.set,
          muotoiluLuku(sarja.weight), muotoiluLuku(sarja.reps), kirjaus.note || ''
        ]);
      });
    });

    const csv = '﻿' + rivit.map(function (rivi) {
      return rivi.map(kentta).join(';');
    }).join('\r\n') + '\r\n';

    const linkki = document.createElement('a');
    linkki.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    linkki.download = 'treenit-' + isoPvm(new Date()) + '.csv';
    document.body.appendChild(linkki);
    linkki.click();
    setTimeout(function () {
      URL.revokeObjectURL(linkki.href);
      linkki.remove();
    }, 1000);
  }

  /**
   * Sheets-version jäänteet tämän sovelluksen omista avaimista. Vanhaa
   * dataa ei tuoda, joten paikallinen tietokanta ja asetukset poistetaan.
   * Muiden sovellusten tietoihin ei kosketa (jaettu origin).
   */
  function siivoaVanhaTallennus() {
    try {
      localStorage.removeItem('treeni.url');
      localStorage.removeItem('treeni.token');
      if (window.indexedDB) indexedDB.deleteDatabase('treenitilastointi');
    } catch (virhe) {
      console.warn('Vanhan tallennuksen siivous epäonnistui', virhe);
    }
  }

  // ═════════════════════════════════════════════════════════════════
  //   Treeniohjelmat — hallinta ja tuonti
  // ═════════════════════════════════════════════════════════════════

  /** Elementti tekstisisällöllä. Ohjelman tekstit ovat ulkopuolista dataa:
      aina textContent, ei koskaan innerHTML. */
  function el(tagi, luokka, teksti) {
    const e = document.createElement(tagi);
    if (luokka) e.className = luokka;
    if (teksti !== undefined && teksti !== null) e.textContent = teksti;
    return e;
  }

  function aktiivinenOhjelma() {
    return tila.ohjelmat.filter(function (o) { return o.active; })[0] || null;
  }

  function ohjelmanKohta(ohjelma) {
    return Ohjelma.seuraavaHarjoitus(ohjelma, tila.kirjaukset, isoPvm(new Date()));
  }

  function viikkoteksti(ohjelma, viikko) {
    const kesto = ohjelma.program.kesto_viikkoja;
    return 'vko ' + viikko + (kesto ? '/' + kesto : '');
  }

  // ─── Lista ──────────────────────────────────────────────────────────

  function avaaOhjelmat() {
    piirraOhjelmalista();
    naytaNakyma('ohjelmat');
  }

  function piirraOhjelmalista() {
    const sailio = $('#ohjelmalista');
    sailio.innerHTML = '';

    if (!tila.ohjelmat.length) {
      sailio.appendChild(el('div', 'tyhja', 'Ei vielä ohjelmia. Tuo ohjelma alta.'));
      return;
    }

    tila.ohjelmat.forEach(function (o) {
      const nappi = el('button', 'liikerivi');
      nappi.type = 'button';
      nappi.appendChild(el('span', 'nimi', o.name));

      const harjoituksia = o.program.harjoitukset.length;
      const lisa = o.active
        ? 'aktiivinen · ' + viikkoteksti(o, ohjelmanKohta(o).viikko)
        : harjoituksia + (harjoituksia === 1 ? ' harjoitus' : ' harjoitusta');
      nappi.appendChild(el('span', 'lisatieto' + (o.active ? ' korostus' : ''), lisa));

      nappi.addEventListener('click', function () { avaaOhjelma(o.id); });
      sailio.appendChild(nappi);
    });
  }

  function kopioiKehote() {
    const kehote = Ohjelma.luoKehote(tila.liikkeet);

    function varalla() {
      // Vanhempi tapa, jos leikepöydän rajapinta ei ole käytettävissä
      const alue = el('textarea');
      alue.value = kehote;
      alue.style.position = 'fixed';
      alue.style.opacity = '0';
      document.body.appendChild(alue);
      alue.select();
      const onnistui = document.execCommand && document.execCommand('copy');
      alue.remove();
      if (onnistui) ilmoita('Kehote kopioitu', 'onnistui');
      else ilmoita('Kopiointi ei onnistunut tässä selaimessa', 'virhe');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(kehote)
        .then(function () { ilmoita('Kehote kopioitu. Täydennä lähtötiedot loppuun.', 'onnistui'); })
        .catch(varalla);
    } else {
      varalla();
    }
  }

  // ─── Tuonti ─────────────────────────────────────────────────────────

  function avaaTuonti() {
    $('#tuonti-esikatselu').innerHTML = '';
    $('#tuonti-alapalkki').hidden = true;
    tila.tuonti = null;
    naytaNakyma('tuonti');
  }

  function liitaLeikepoydalta() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      ilmoita('Liitä tekstikenttään pitkällä painalluksella', 'virhe');
      return;
    }
    navigator.clipboard.readText()
      .then(function (teksti) {
        $('#tuonti-teksti').value = teksti;
        tarkistaTuonti();
      })
      .catch(function () {
        ilmoita('Leikepöytää ei voitu lukea. Liitä kenttään pitkällä painalluksella.', 'virhe');
      });
  }

  function lueTiedosto(event) {
    const tiedosto = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!tiedosto) return;
    if (tiedosto.size > 200 * 1024) {
      ilmoita('Tiedosto on liian suuri (yli 200 kt)', 'virhe');
      return;
    }
    tiedosto.text().then(function (teksti) {
      $('#tuonti-teksti').value = teksti;
      tarkistaTuonti();
    });
  }

  function avainNimelle(nimi) { return String(nimi).trim().toLowerCase(); }

  function tarkistaTuonti() {
    const tulos = Ohjelma.jasenna($('#tuonti-teksti').value);
    tila.tuonti = { tulos: tulos, valinnat: {} };
    piirraEsikatselu();
  }

  function piirraEsikatselu() {
    const sailio = $('#tuonti-esikatselu');
    sailio.innerHTML = '';
    const tulos = tila.tuonti.tulos;

    if (tulos.virheet.length) {
      const kortti = el('div', 'kortti virhekortti');
      kortti.appendChild(el('h2', null, 'Virheet — ohjelmaa ei voi tuoda'));
      const lista = el('ul', 'viestilista');
      tulos.virheet.forEach(function (v) { lista.appendChild(el('li', null, v)); });
      kortti.appendChild(lista);
      sailio.appendChild(kortti);
      $('#tuonti-alapalkki').hidden = true;
      return;
    }

    const ohjelma = tulos.ohjelma;

    const yhteenveto = el('div', 'kortti');
    yhteenveto.appendChild(el('h2', null, 'Esikatselu'));
    yhteenveto.appendChild(el('div', 'ohjelmanimi', ohjelma.nimi));
    yhteenveto.appendChild(el('p', 'ohje', kuvaaOhjelma(ohjelma)));
    if (ohjelma.kuvaus) yhteenveto.appendChild(el('p', 'ohje', ohjelma.kuvaus));
    sailio.appendChild(yhteenveto);

    if (tulos.varoitukset.length) {
      const kortti = el('div', 'kortti varoituskortti');
      kortti.appendChild(el('h2', null, 'Huomautukset (' + tulos.varoitukset.length + ')'));
      const lista = el('ul', 'viestilista');
      tulos.varoitukset.forEach(function (v) { lista.appendChild(el('li', null, v)); });
      kortti.appendChild(lista);
      sailio.appendChild(kortti);
    }

    sailio.appendChild(piirraLiikesovitus(ohjelma));
    piirraHarjoitukset(sailio, ohjelma);

    $('#tuonti-alapalkki').hidden = false;
  }

  function kuvaaOhjelma(ohjelma) {
    const n = ohjelma.harjoitukset.length;
    return n + (n === 1 ? ' harjoitus' : ' harjoitusta') + ' kiertona' +
      (ohjelma.kesto_viikkoja ? ' · ' + ohjelma.kesto_viikkoja + ' vk' : '') +
      (ohjelma.laatija ? ' · ' + ohjelma.laatija : '');
  }

  /**
   * Ohjelman liikkeet sovitettuna omaan liikelistaan. Tunnistamattomille
   * käyttäjä valitsee: uusi liike tai olemassa oleva. Sumeaa arvausta ei
   * tehdä, koska väärä liike sotkisi historian.
   */
  function piirraLiikesovitus(ohjelma) {
    const kortti = el('div', 'kortti');
    kortti.appendChild(el('h2', null, 'Liikkeet'));

    const nahdyt = {};
    let tunnistamattomia = 0;

    ohjelma.harjoitukset.forEach(function (h) {
      h.liikkeet.forEach(function (l) {
        const avain = avainNimelle(l.liike);
        if (nahdyt[avain]) return;
        nahdyt[avain] = true;

        const rivi = el('div', 'sovitusrivi');
        const osuma = Ohjelma.sovitaLiike(l, tila.liikkeet);

        if (osuma) {
          rivi.appendChild(el('span', 'merkki valmis', '✓'));
          const nimi = el('span', 'nimi', l.liike);
          if (osuma.name !== l.liike) nimi.textContent = l.liike + ' → ' + osuma.name;
          rivi.appendChild(nimi);
          kortti.appendChild(rivi);
          return;
        }

        tunnistamattomia++;
        rivi.appendChild(el('span', 'merkki odottaa', '?'));
        const sisus = el('div', 'nimi');
        sisus.appendChild(el('div', null, l.liike));

        const valinta = el('select');
        valinta.setAttribute('aria-label', 'Liike ' + l.liike);
        const uusi = el('option', null, 'Luo uusi liike "' + l.liike + '"');
        uusi.value = '';
        valinta.appendChild(uusi);
        tila.liikkeet.forEach(function (liike) {
          const vaihtoehto = el('option', null, liike.name);
          vaihtoehto.value = liike.name;
          valinta.appendChild(vaihtoehto);
        });
        valinta.value = tila.tuonti.valinnat[avain] || '';
        valinta.addEventListener('change', function () {
          tila.tuonti.valinnat[avain] = valinta.value;
        });
        sisus.appendChild(valinta);
        rivi.appendChild(sisus);
        kortti.appendChild(rivi);
      });
    });

    if (tunnistamattomia) {
      kortti.insertBefore(el('p', 'ohje',
        tunnistamattomia + ' liikettä ei löytynyt listaltasi. Valitse vastine tai luo uusi.'),
        kortti.children[1]);
    }
    return kortti;
  }

  /**
   * Prosenttimerkinnän tulkinta 1RM-arviolla: '75 % 1RM:stä ≈ 40 kg'.
   * Ilman historiaa kerrotaan, ettei arviota ole.
   */
  function kuvaaProsentti(merkinta, liikeNimi, pitka) {
    const p = Ohjelma.tulkitsePaino(merkinta);
    const arvio = Ohjelma.arvio1RM(tila.kirjaukset, liikeNimi);
    if (!arvio) {
      return merkinta + ' 1RM:stä: ei historiaa arvioon' + (pitka ? ', valitse paino itse' : '');
    }
    let teksti = merkinta + ' ≈ ' + muotoiluLuku(Ohjelma.prosenttiPaino(p.arvo, arvio, PROSENTTI_PYORISTYS)) + ' kg';
    if (pitka) {
      teksti += ' (1RM-arvio ' + muotoiluLuku(Math.round(arvio.arvo * 10) / 10) + ' kg: ' +
        muotoiluLuku(arvio.paino) + ' kg × ' + arvio.toistot + ', ' + muotoilePvm(arvio.date) + ')';
    }
    return teksti;
  }

  /** Tavoitteen painomerkintöjen tulkinnat, joita ei näe merkinnästä suoraan. */
  function painotulkinnat(tavoite, pitka) {
    const merkinnat = {};
    tavoite.sarjat.forEach(function (s) { if (s.paino) merkinnat[s.paino] = true; });
    const tulos = [];
    Object.keys(merkinnat).forEach(function (m) {
      const laji = Ohjelma.tulkitsePaino(m).laji;
      if (laji === 'pros') tulos.push(kuvaaProsentti(m, tavoite.liike, pitka));
      else if (laji === 'rpe') tulos.push(Ohjelma.kuvaaPaino(m));
      else if (laji === 'ed' || laji === 'tuntematon') tulos.push(m + ' = ' + Ohjelma.kuvaaPaino(m));
    });
    return tulos;
  }

  /** Harjoitukset kortteina: tuonnin esikatselu ja ohjelman yhteenveto. */
  function piirraHarjoitukset(sailio, ohjelma, korostaTunnus) {
    ohjelma.harjoitukset.forEach(function (h) {
      const kortti = el('div', 'kortti' + (h.tunnus === korostaTunnus ? ' edellinen' : ''));
      kortti.appendChild(el('h2', null, h.tunnus + ' — ' + h.nimi +
        (h.tunnus === korostaTunnus ? ' · seuraavana' : '')));
      if (h.ohje) kortti.appendChild(el('p', 'ohje', h.ohje));

      h.liikkeet.forEach(function (l) {
        const rivi = el('div', 'tavoiterivi');
        const otsikko = el('div', 'tavoite-otsikko');
        otsikko.appendChild(el('span', 'nimi', l.liike));
        if (l.lepo_s) otsikko.appendChild(el('span', 'lisatieto', 'lepo ' + l.lepo_s + ' s'));
        rivi.appendChild(otsikko);
        rivi.appendChild(el('div', 'tavoite', Ohjelma.kuvaaTavoite(l)));

        // Painomerkintöjen tulkinta näkyviin, jottei väärinluku jää huomaamatta
        const tulkinnat = painotulkinnat(l, false);
        if (tulkinnat.length) rivi.appendChild(el('div', 'tulkinta', tulkinnat.join(' · ')));

        if (l.ohje) rivi.appendChild(el('div', 'tulkinta', l.ohje));
        kortti.appendChild(rivi);
      });

      sailio.appendChild(kortti);
    });
  }

  /**
   * Vie tuonnin loppuun: liikenimet vaihdetaan omiin, uudet liikkeet
   * luodaan, ja ohjelma tallennetaan ei-aktiivisena.
   */
  function teeTuonti() {
    if (!tila.tuonti || !tila.tuonti.tulos.ohjelma) return;

    const ohjelma = JSON.parse(JSON.stringify(tila.tuonti.tulos.ohjelma));
    const luodut = {};
    let jarjestys = tila.liikkeet.length;

    ohjelma.harjoitukset.forEach(function (h) {
      h.liikkeet.forEach(function (l) {
        const avain = avainNimelle(l.liike);
        const osuma = Ohjelma.sovitaLiike(l, tila.liikkeet);
        const valittu = tila.tuonti.valinnat[avain];
        let liike = osuma || (valittu && tila.liikkeet.filter(function (x) {
          return x.name === valittu;
        })[0]);

        if (!liike) {
          liike = luodut[avain];
          if (!liike) {
            liike = {
              name: l.liike,
              muscle: '',
              type: l.tyyppi || 'paino',
              aliases: l.aliakset.join(', '),
              order: ++jarjestys,
              active: true
            };
            luodut[avain] = liike;
            Db.lisaaLiike(liike);
          }
        }

        l.liike = liike.name;
        l.tyyppi = l.tyyppi || liike.type || 'paino';
      });
    });

    const id = Db.lisaaOhjelma(ohjelma);
    const uusia = Object.keys(luodut).length;

    $('#tuonti-teksti').value = '';
    tila.tuonti = null;
    ilmoita('Ohjelma tuotu' + (uusia ? ', ' + uusia + ' uutta liikettä' : ''), 'onnistui');

    avaaOhjelma(id);
    if (!aktiivinenOhjelma()) avaaAktivointi();
  }

  // ─── Yhteenveto ─────────────────────────────────────────────────────

  function avaaOhjelma(id) {
    tila.avoinOhjelmaId = id;
    piirraOhjelma();
    naytaNakyma('ohjelma');
  }

  function avoinOhjelma() {
    return tila.ohjelmat.filter(function (o) { return o.id === tila.avoinOhjelmaId; })[0] || null;
  }

  function piirraOhjelma() {
    const o = avoinOhjelma();
    const sailio = $('#ohjelma-sisalto');
    sailio.innerHTML = '';

    if (!o) {
      $('#ohjelma-otsikko').textContent = 'Ohjelma';
      sailio.appendChild(el('div', 'tyhja', 'Ladataan…'));
      return;
    }

    const ohjelma = o.program;
    $('#ohjelma-otsikko').textContent = o.name;

    const tilakortti = el('div', 'kortti' + (o.active ? ' edellinen' : ''));
    tilakortti.appendChild(el('h2', null, o.active ? 'Aktiivinen' : 'Ei aktiivinen'));
    let korostus = null;

    if (o.active) {
      const kohta = ohjelmanKohta(o);
      korostus = kohta.harjoitus.tunnus;
      tilakortti.appendChild(el('div', 'ohjelmanimi',
        (kohta.kesken ? 'Kesken: ' : 'Seuraavana: ') + kohta.harjoitus.tunnus + ' — ' + kohta.harjoitus.nimi));
      tilakortti.appendChild(el('p', 'ohje',
        'Aloitettu ' + muotoilePvm(o.startDate) + ' · ' + viikkoteksti(o, kohta.viikko) +
        (kohta.viimeisin ? ' · viimeksi ' + kohta.viimeisin.tunnus + ' ' + muotoilePvm(kohta.viimeisin.date) : '')));
    } else {
      tilakortti.appendChild(el('p', 'ohje', kuvaaOhjelma(ohjelma)));
    }
    sailio.appendChild(tilakortti);

    if (ohjelma.kuvaus || ohjelma.progressio) {
      const kortti = el('div', 'kortti');
      kortti.appendChild(el('h2', null, 'Ohje'));
      if (ohjelma.kuvaus) kortti.appendChild(el('p', 'ohje', ohjelma.kuvaus));
      if (ohjelma.progressio) {
        const p = el('p', 'ohje');
        p.appendChild(el('strong', null, 'Progressio: '));
        p.appendChild(document.createTextNode(ohjelma.progressio));
        kortti.appendChild(p);
      }
      sailio.appendChild(kortti);
    }

    piirraHarjoitukset(sailio, ohjelma, korostus);

    $('#ohjelma-aktivoi').textContent = o.active ? 'Vaihda aloituspäivä' : 'Aktivoi';
    $('#ohjelma-lopeta').hidden = !o.active;
  }

  function avaaAktivointi() {
    const o = avoinOhjelma();
    $('#aktivointi-pvm').value = (o && o.active && o.startDate) || isoPvm(new Date());
    $('#dialogi-aktivointi').showModal();
  }

  function kasitteleAktivointi() {
    const dialogi = $('#dialogi-aktivointi');
    if (dialogi.returnValue !== 'ok') return;
    const pvm = $('#aktivointi-pvm').value;
    if (!pvm || !tila.avoinOhjelmaId) return;

    // Juuri tuotu ohjelma ei ehkä vielä ole listassa: lisätään se erään
    const ohjelmat = tila.ohjelmat.slice();
    if (!avoinOhjelma()) ohjelmat.push({ id: tila.avoinOhjelmaId, active: false });

    Db.aktivoiOhjelma(tila.avoinOhjelmaId, pvm, ohjelmat);
    ilmoita('Ohjelma aktivoitu', 'onnistui');
  }

  function lopetaOhjelma() {
    const o = avoinOhjelma();
    if (!o || !confirm('Lopetetaanko ohjelma "' + o.name + '"?\n\nKirjaukset säilyvät, ja ohjelman voi aktivoida myöhemmin uudelleen.')) return;
    Db.aktivoiOhjelma(null, null, tila.ohjelmat);
    ilmoita('Ohjelma lopetettu', 'onnistui');
  }

  function poistaOhjelma() {
    const o = avoinOhjelma();
    if (!o || !confirm('Poistetaanko ohjelma "' + o.name + '"?\n\nKirjaukset säilyvät. Poistoa ei voi perua.')) return;
    Db.poistaOhjelma(o.id);
    tila.avoinOhjelmaId = null;
    ilmoita('Ohjelma poistettu', 'onnistui');
    avaaOhjelmat();
  }

  // ─── Muokkaus ───────────────────────────────────────────────────────
  //
  // Muokataan kopiota normalisoidusta ohjelmasta (tila.muokkaus.ohjelma).
  // Tekstikentät päivittävät mallia suoraan ilman uudelleenpiirtoa, jottei
  // kohdistus katoa kesken kirjoituksen. Rakenteen muutokset (lisäys,
  // poisto, siirto) piirtävät näkymän uudelleen.

  function avaaOhjelmanMuokkaus(id) {
    const o = id ? tila.ohjelmat.filter(function (x) { return x.id === id; })[0] : null;
    tila.muokkaus = {
      id: o ? o.id : null,
      ohjelma: o ? JSON.parse(JSON.stringify(o.program)) : Ohjelma.tyhjaOhjelma(),
      muuttunut: !o
    };
    $('#muokkaus-otsikko').textContent = o ? 'Muokkaa ohjelmaa' : 'Uusi ohjelma';
    piirraMuokkaus();
    naytaNakyma('muokkaus');
  }

  function muuttui() { tila.muokkaus.muuttunut = true; }

  function siirra(lista, i, suunta) {
    const j = i + suunta;
    if (j < 0 || j >= lista.length) return;
    const x = lista[i];
    lista[i] = lista[j];
    lista[j] = x;
    muuttui();
    piirraMuokkaus();
  }

  function poistaListasta(lista, i) {
    lista.splice(i, 1);
    muuttui();
    piirraMuokkaus();
  }

  let kenttaLaskuri = 0;

  /** Tekstikenttä, joka kirjoittaa suoraan malliin. */
  function tekstikentta(otsikko, arvo, maxPituus, kunMuuttuu, monirivinen) {
    const kentta = el('div', 'kentta');
    const id = 'mk-' + (++kenttaLaskuri);
    const label = el('label', null, otsikko);
    label.htmlFor = id;
    const syote = el(monirivinen ? 'textarea' : 'input', monirivinen ? 'lyhyt' : null);
    syote.id = id;
    if (!monirivinen) syote.type = 'text';
    syote.value = arvo || '';
    syote.maxLength = maxPituus;
    syote.addEventListener('input', function () { kunMuuttuu(syote.value); muuttui(); });
    kentta.appendChild(label);
    kentta.appendChild(syote);
    return kentta;
  }

  function pikkunappi(teksti, nimi, tehtava, luokka) {
    const nappi = el('button', 'pikkunappi' + (luokka ? ' ' + luokka : ''), teksti);
    nappi.type = 'button';
    nappi.setAttribute('aria-label', nimi);
    nappi.addEventListener('click', tehtava);
    return nappi;
  }

  function piirraMuokkaus() {
    const sailio = $('#muokkaus-sisalto');
    sailio.innerHTML = '';
    const ohjelma = tila.muokkaus.ohjelma;

    const perus = el('div', 'kortti');
    perus.appendChild(el('h2', null, 'Ohjelma'));
    perus.appendChild(tekstikentta('Nimi', ohjelma.nimi, 80, function (v) { ohjelma.nimi = v; }));
    perus.appendChild(tekstikentta('Kuvaus', ohjelma.kuvaus, 500, function (v) { ohjelma.kuvaus = v; }, true));
    perus.appendChild(tekstikentta('Progressio (ohje painojen nostoon)', ohjelma.progressio, 500,
      function (v) { ohjelma.progressio = v; }, true));

    const kesto = tekstikentta('Kesto viikkoina (valinnainen)',
      ohjelma.kesto_viikkoja ? String(ohjelma.kesto_viikkoja) : '', 2, function (v) {
        const n = parseInt(v, 10);
        ohjelma.kesto_viikkoja = n >= 1 && n <= 52 ? n : null;
      });
    kesto.querySelector('input').inputMode = 'numeric';
    perus.appendChild(kesto);
    sailio.appendChild(perus);

    ohjelma.harjoitukset.forEach(function (h, hi) {
      sailio.appendChild(piirraHarjoitusMuokkaus(ohjelma, h, hi));
    });

    const lisaa = el('button', 'nappi', '+ Harjoitus');
    lisaa.type = 'button';
    lisaa.addEventListener('click', function () {
      const tunnus = Ohjelma.uusiTunnus(ohjelma.harjoitukset);
      ohjelma.harjoitukset.push({ tunnus: tunnus, nimi: 'Harjoitus ' + tunnus, ohje: '', liikkeet: [] });
      muuttui();
      piirraMuokkaus();
    });
    sailio.appendChild(lisaa);
  }

  function piirraHarjoitusMuokkaus(ohjelma, h, hi) {
    const kortti = el('div', 'kortti');

    const otsikko = el('div', 'muokkausotsikko');
    otsikko.appendChild(el('h2', null, 'Harjoitus ' + h.tunnus));
    const napit = el('div', 'pikkunapit');
    napit.appendChild(pikkunappi('↑', 'Siirrä ylös', function () { siirra(ohjelma.harjoitukset, hi, -1); }));
    napit.appendChild(pikkunappi('↓', 'Siirrä alas', function () { siirra(ohjelma.harjoitukset, hi, 1); }));
    napit.appendChild(pikkunappi('🗑', 'Poista harjoitus ' + h.tunnus, function () {
      if (!confirm('Poistetaanko harjoitus ' + h.tunnus + ' — ' + h.nimi + '?')) return;
      poistaListasta(ohjelma.harjoitukset, hi);
    }, 'vaarallinen'));
    otsikko.appendChild(napit);
    kortti.appendChild(otsikko);

    kortti.appendChild(tekstikentta('Nimi', h.nimi, 60, function (v) { h.nimi = v; }));
    kortti.appendChild(tekstikentta('Ohje (valinnainen)', h.ohje, 300, function (v) { h.ohje = v; }));

    h.liikkeet.forEach(function (l, li) {
      kortti.appendChild(piirraLiikeMuokkaus(h, l, li));
    });

    // Liikkeen lisäys omasta liikelistasta
    const lisays = el('div', 'liikelisays');
    const valinta = el('select');
    valinta.setAttribute('aria-label', 'Lisättävä liike harjoitukseen ' + h.tunnus);
    const tyhja = el('option', null, 'Valitse lisättävä liike…');
    tyhja.value = '';
    valinta.appendChild(tyhja);
    tila.liikkeet.forEach(function (liike) {
      const v = el('option', null, liike.name);
      v.value = liike.name;
      valinta.appendChild(v);
    });
    valinta.addEventListener('change', function () {
      const liike = tila.liikkeet.filter(function (x) { return x.name === valinta.value; })[0];
      if (!liike) return;
      const kehonpaino = liike.type === 'kehonpaino';
      const sarja = function () { return { paino: kehonpaino ? 'kehonpaino' : '', toistot: '10' }; };
      h.liikkeet.push({
        liike: liike.name, aliakset: [], tyyppi: liike.type || 'paino',
        sarjat: [sarja(), sarja(), sarja()], lepo_s: null, ohje: ''
      });
      muuttui();
      piirraMuokkaus();
    });
    lisays.appendChild(valinta);
    kortti.appendChild(lisays);

    return kortti;
  }

  function piirraLiikeMuokkaus(h, l, li) {
    const lohko = el('div', 'liikemuokkaus');

    const otsikko = el('div', 'muokkausotsikko');
    otsikko.appendChild(el('span', 'nimi', l.liike));
    const napit = el('div', 'pikkunapit');
    napit.appendChild(pikkunappi('↑', 'Siirrä ' + l.liike + ' ylös', function () { siirra(h.liikkeet, li, -1); }));
    napit.appendChild(pikkunappi('↓', 'Siirrä ' + l.liike + ' alas', function () { siirra(h.liikkeet, li, 1); }));
    napit.appendChild(pikkunappi('🗑', 'Poista ' + l.liike, function () {
      poistaListasta(h.liikkeet, li);
    }, 'vaarallinen'));
    otsikko.appendChild(napit);
    lohko.appendChild(otsikko);

    const otsakkeet = el('div', 'sarjamuokkaus otsakkeet');
    otsakkeet.appendChild(el('span', null, ''));
    otsakkeet.appendChild(el('span', null, 'Paino'));
    otsakkeet.appendChild(el('span', null, 'Toistot'));
    otsakkeet.appendChild(el('span', null, ''));
    lohko.appendChild(otsakkeet);

    l.sarjat.forEach(function (s, si) {
      const rivi = el('div', 'sarjamuokkaus');
      rivi.appendChild(el('span', 'numero', (si + 1) + '.'));

      const paino = el('input');
      paino.type = 'text';
      paino.value = s.paino;
      paino.maxLength = 20;
      paino.placeholder = 'ed.';
      paino.setAttribute('aria-label', l.liike + ', sarja ' + (si + 1) + ', paino');

      const toistot = el('input');
      toistot.type = 'text';
      toistot.value = s.toistot;
      toistot.maxLength = 10;
      toistot.setAttribute('aria-label', l.liike + ', sarja ' + (si + 1) + ', toistot');

      const tulkinta = el('div', 'tulkinta sarjatulkinta');
      const paivitaTulkinta = function () {
        const p = Ohjelma.tulkitsePaino(s.paino);
        const t = Ohjelma.tulkitseToistot(s.toistot);
        const osat = [];
        if (p.laji !== 'kg' && p.laji !== 'kehonpaino') osat.push(Ohjelma.kuvaaPaino(s.paino));
        if (!t) osat.push('toistot: tunnistamaton');
        tulkinta.textContent = osat.join(' · ');
        tulkinta.classList.toggle('varoitus', p.laji === 'tuntematon' || !t);
      };

      paino.addEventListener('input', function () { s.paino = paino.value.trim(); muuttui(); paivitaTulkinta(); });
      toistot.addEventListener('input', function () { s.toistot = toistot.value.trim(); muuttui(); paivitaTulkinta(); });

      rivi.appendChild(paino);
      rivi.appendChild(toistot);
      rivi.appendChild(pikkunappi('✕', 'Poista sarja ' + (si + 1), function () {
        if (l.sarjat.length <= 1) { ilmoita('Liikkeellä pitää olla vähintään yksi sarja', 'virhe'); return; }
        poistaListasta(l.sarjat, si);
      }));
      lohko.appendChild(rivi);

      paivitaTulkinta();
      lohko.appendChild(tulkinta);
    });

    const lisaaSarja = el('button', 'nappi pieni', '+ sarja');
    lisaaSarja.type = 'button';
    lisaaSarja.addEventListener('click', function () {
      if (l.sarjat.length >= 30) return;
      const viimeinen = l.sarjat[l.sarjat.length - 1] || { paino: '', toistot: '10' };
      l.sarjat.push({ paino: viimeinen.paino, toistot: viimeinen.toistot });
      muuttui();
      piirraMuokkaus();
    });
    lohko.appendChild(lisaaSarja);

    const lisat = el('div', 'liikelisat');
    const lepo = tekstikentta('Lepo (s)', l.lepo_s ? String(l.lepo_s) : '', 3, function (v) {
      const n = parseInt(v, 10);
      l.lepo_s = n >= 0 && n <= 600 ? n : null;
    });
    lepo.querySelector('input').inputMode = 'numeric';
    lisat.appendChild(lepo);
    lisat.appendChild(tekstikentta('Ohje', l.ohje, 200, function (v) { l.ohje = v; }));
    lohko.appendChild(lisat);

    return lohko;
  }

  function siistiTeksti(t, max) { return String(t || '').trim().slice(0, max); }

  function tallennaMuokkaus() {
    const m = tila.muokkaus;
    const ohjelma = m.ohjelma;

    ohjelma.nimi = siistiTeksti(ohjelma.nimi, 80);
    ohjelma.kuvaus = siistiTeksti(ohjelma.kuvaus, 500);
    ohjelma.progressio = siistiTeksti(ohjelma.progressio, 500);
    ohjelma.harjoitukset.forEach(function (h) {
      h.nimi = siistiTeksti(h.nimi, 60);
      h.ohje = siistiTeksti(h.ohje, 300);
      h.liikkeet.forEach(function (l) { l.ohje = siistiTeksti(l.ohje, 200); });
    });

    const virheet = Ohjelma.tarkistaMuokattu(ohjelma);
    if (virheet.length) {
      ilmoita(virheet[0] + (virheet.length > 1 ? ' (+' + (virheet.length - 1) + ')' : ''), 'virhe');
      return;
    }

    let id = m.id;
    if (id) Db.paivitaOhjelma(id, ohjelma);
    else id = Db.lisaaOhjelma(ohjelma);

    tila.muokkaus = null;
    ilmoita('Ohjelma tallennettu', 'onnistui');
    avaaOhjelma(id);
  }

  function peruMuokkaus() {
    const m = tila.muokkaus;
    if (m && m.muuttunut && !confirm('Hylätäänkö tallentamattomat muutokset?')) return;
    tila.muokkaus = null;
    if (m && m.id) avaaOhjelma(m.id);
    else avaaOhjelmat();
  }

  // ═════════════════════════════════════════════════════════════════
  //   Ohjelman harjoitus — kotikortti ja tarkistuslista
  // ═════════════════════════════════════════════════════════════════

  // Käyttäjän kesken päättämä harjoitus (vain tällä laitteella).
  // Avaimessa sovelluksen etuliite, koska origin on jaettu.
  const PAATETTY_AVAIN = 'treenitilastointi-paatetty';

  function luePaatetty() {
    try { return JSON.parse(localStorage.getItem(PAATETTY_AVAIN)) || null; }
    catch (virhe) { return null; }
  }

  /** Aktiivisen ohjelman kohta treenin päivämäärällä (tila.pvm). */
  function kohtaNyt(ohjelma) {
    return Ohjelma.seuraavaHarjoitus(ohjelma, tila.kirjaukset, tila.pvm, luePaatetty());
  }

  /** Tämän harjoituskerran kirjaukset liikkeittäin: { liikenimi: kirjaus } */
  function harjoituksenKirjaukset(ohjelmaId, tunnus) {
    const tulos = {};
    tila.kirjaukset.forEach(function (k) {
      if (k.program === ohjelmaId && k.session === tunnus && k.date === tila.pvm && !tulos[k.exercise]) {
        tulos[k.exercise] = k;
      }
    });
    return tulos;
  }

  function piirraOhjelmakortti() {
    const sailio = $('#ohjelmakortti');
    sailio.innerHTML = '';
    const o = aktiivinenOhjelma();
    if (!o || !o.program || !o.program.harjoitukset.length) return;

    const kohta = kohtaNyt(o);
    const h = kohta.harjoitus;
    const tehdyt = harjoituksenKirjaukset(o.id, h.tunnus);
    const tehty = h.liikkeet.filter(function (l) { return tehdyt[l.liike]; }).length;

    const kortti = el('div', 'kortti edellinen');
    const otsikko = el('div', 'muokkausotsikko');
    otsikko.appendChild(el('h2', null, o.name));
    otsikko.appendChild(el('span', 'lisatieto korostus', viikkoteksti(o, kohta.viikko)));
    kortti.appendChild(otsikko);

    kortti.appendChild(el('div', 'ohjelmanimi',
      (kohta.kesken ? 'Kesken: ' : 'Seuraavana: ') + h.tunnus + ' — ' + h.nimi));
    kortti.appendChild(el('p', 'ohje',
      h.liikkeet.length + (h.liikkeet.length === 1 ? ' liike' : ' liikettä') +
      (kohta.kesken ? ' · ' + tehty + ' kirjattu' : '') +
      (kohta.viimeisin && !kohta.kesken
        ? ' · viimeksi ' + kohta.viimeisin.tunnus + ' ' + muotoilePvm(kohta.viimeisin.date) : '')));

    const nappi = el('button', 'nappi ensisijainen', kohta.kesken ? 'Jatka harjoitusta' : 'Aloita harjoitus');
    nappi.type = 'button';
    nappi.addEventListener('click', function () { avaaHarjoitus(o.id, h.tunnus); });
    kortti.appendChild(nappi);

    sailio.appendChild(kortti);
  }

  function avaaHarjoitus(ohjelmaId, tunnus) {
    tila.harjoitus = { ohjelmaId: ohjelmaId, tunnus: tunnus };
    piirraHarjoitus();
    naytaNakyma('harjoitus');
  }

  /** { ohjelma, harjoitus } avoimelle harjoitukselle tai null */
  function avoinHarjoitus() {
    if (!tila.harjoitus) return null;
    const o = tila.ohjelmat.filter(function (x) { return x.id === tila.harjoitus.ohjelmaId; })[0];
    if (!o) return null;
    const h = o.program.harjoitukset.filter(function (x) { return x.tunnus === tila.harjoitus.tunnus; })[0];
    return h ? { ohjelma: o, harjoitus: h } : null;
  }

  function piirraHarjoitus() {
    const avoin = avoinHarjoitus();
    const sailio = $('#harjoitus-sisalto');
    sailio.innerHTML = '';

    if (!avoin) {
      // Ohjelma tai harjoitus poistettiin kesken kaiken
      tila.harjoitus = null;
      naytaNakyma('koti');
      return;
    }

    const o = avoin.ohjelma;
    const h = avoin.harjoitus;
    const tehdyt = harjoituksenKirjaukset(o.id, h.tunnus);

    $('#harjoitus-otsikko').textContent = h.tunnus + ' — ' + h.nimi;
    $('#harjoitus-viikko').textContent = viikkoteksti(o, kohtaNyt(o).viikko);

    if (h.ohje) {
      const ohje = el('div', 'kortti');
      ohje.appendChild(el('p', 'ohje', h.ohje));
      ohje.lastChild.style.margin = '0';
      sailio.appendChild(ohje);
    }

    const lista = el('div', 'liikelista');
    h.liikkeet.forEach(function (l) {
      lista.appendChild(harjoitusrivi(l.liike, l, tehdyt[l.liike]));
    });

    // Ohjelman ulkopuoliset liikkeet, jotka kirjattiin osaksi tätä harjoitusta
    Object.keys(tehdyt).forEach(function (nimi) {
      const ohjelmassa = h.liikkeet.some(function (l) { return l.liike === nimi; });
      if (!ohjelmassa) lista.appendChild(harjoitusrivi(nimi, null, tehdyt[nimi]));
    });

    sailio.appendChild(lista);

    if (o.program.progressio) {
      const kortti = el('div', 'kortti');
      kortti.style.marginTop = '12px';
      kortti.appendChild(el('h2', null, 'Progressio'));
      kortti.appendChild(el('p', 'ohje', o.program.progressio));
      kortti.lastChild.style.margin = '0';
      sailio.appendChild(kortti);
    }
  }

  function harjoitusrivi(nimi, tavoite, kirjaus) {
    const nappi = el('button', 'liikerivi harjoitusrivi' + (kirjaus ? ' tehty' : ''));
    nappi.type = 'button';

    nappi.appendChild(el('span', 'merkki ' + (kirjaus ? 'valmis' : ''), kirjaus ? '✓' : '○'));

    const tiedot = el('span', 'nimi');
    tiedot.appendChild(el('div', null, nimi));
    if (tavoite) {
      const edellinen = etsiEdelliset(nimi)[0];
      let rivi = Ohjelma.kuvaaTavoite(tavoite);
      const prosentit = painotulkinnat(tavoite, false).filter(function (x) { return x.indexOf('≈') !== -1; });
      if (prosentit.length) {
        rivi += ' (' + prosentit.map(function (x) { return x.replace(/^.*≈/, '≈'); }).join(', ') + ')';
      }
      if (!kirjaus && edellinen) rivi += ' · ed. ' + kuvaaSarjat(edellinen);
      tiedot.appendChild(el('div', 'tulkinta', rivi));
    } else {
      tiedot.appendChild(el('div', 'tulkinta', 'ohjelman ulkopuolelta'));
    }
    if (kirjaus) tiedot.appendChild(el('div', 'tulkinta kirjattu', 'Kirjattu: ' + kuvaaSarjat(kirjaus)));
    nappi.appendChild(tiedot);

    if (tavoite && tavoite.lepo_s) nappi.appendChild(el('span', 'lisatieto', 'lepo ' + tavoite.lepo_s + ' s'));

    nappi.addEventListener('click', function () {
      if (kirjaus) { avaaMuokkaus(kirjaus); return; }
      kirjaaOhjelmasta(nimi, tavoite);
    });
    return nappi;
  }

  /** Liike ohjelmasta syöttöön: tavoite näkyviin ja kentät esitäytettynä. */
  function kirjaaOhjelmasta(nimi, tavoite) {
    const liike = tila.liikkeet.filter(function (l) { return l.name === nimi; })[0] ||
      { name: nimi, type: (tavoite && tavoite.tyyppi) || 'paino' };
    tila.ohjelmaKonteksti = {
      ohjelmaId: tila.harjoitus.ohjelmaId,
      tunnus: tila.harjoitus.tunnus,
      tavoite: tavoite
    };
    valitseLiike(liike);
  }

  function muuLiikeHarjoitukseen() {
    tila.liikevalintaHarjoitukseen = true;
    avaaLiikevalinta();
  }

  function paataHarjoitus() {
    const avoin = avoinHarjoitus();
    if (avoin) {
      const tehdyt = harjoituksenKirjaukset(avoin.ohjelma.id, avoin.harjoitus.tunnus);
      const puuttuu = avoin.harjoitus.liikkeet.filter(function (l) { return !tehdyt[l.liike]; }).length;
      if (puuttuu) {
        if (!confirm(puuttuu + ' liikettä on kirjaamatta. Päätetäänkö harjoitus silti?\n\n' +
                     'Seuraavalla kerralla ohjelma jatkuu seuraavasta harjoituksesta.')) return;
        localStorage.setItem(PAATETTY_AVAIN, JSON.stringify({
          program: avoin.ohjelma.id, tunnus: avoin.harjoitus.tunnus, date: tila.pvm
        }));
      }
    }
    tila.harjoitus = null;
    naytaNakyma('koti');
    piirraKoti();
    ilmoita('Harjoitus päätetty', 'onnistui');
  }

  /** Tavoitekortti syöttönäkymään, kun liike kirjataan ohjelmasta. */
  function piirraTavoite() {
    const sailio = $('#tavoite-kortti');
    sailio.innerHTML = '';
    const k = tila.ohjelmaKonteksti;
    if (!k || !k.tavoite) return;

    const t = k.tavoite;
    const kortti = el('div', 'kortti tavoitekortti');
    const otsikko = el('div', 'muokkausotsikko');
    otsikko.appendChild(el('h2', null, 'Ohjelman tavoite'));
    if (t.lepo_s) otsikko.appendChild(el('span', 'lisatieto', 'lepo ' + t.lepo_s + ' s'));
    kortti.appendChild(otsikko);

    kortti.appendChild(el('div', 'ohjelmanimi', Ohjelma.kuvaaTavoite(t)));

    painotulkinnat(t, true).forEach(function (rivi) {
      kortti.appendChild(el('div', 'tulkinta', rivi));
    });
    if (t.ohje) kortti.appendChild(el('div', 'tulkinta', t.ohje));

    sailio.appendChild(kortti);
  }

  /**
   * Esitäyttö ohjelman tavoitteesta: sarjamäärä valittuna ja kaikki vaiheet
   * auki, jolloin yleensä riittää tarkistaa luvut ja tallentaa.
   */
  function esitaytaOhjelmasta() {
    const k = tila.ohjelmaKonteksti;
    if (!k || !k.tavoite) return;

    const arvio = Ohjelma.arvio1RM(tila.kirjaukset, tila.valittu.name);
    const e = Ohjelma.ehdotus(k.tavoite, tila.edelliset[0] || null, onKehonpaino(),
      arvio, PROSENTTI_PYORISTYS);
    tila.painot = e.painot.slice();
    tila.toistot = e.toistot.slice();
    valitseSarjamaara(e.sarjoja);
    piirraSarjarivit();
    if (!onKehonpaino()) naytaAskelma('painot');
    naytaAskelma('toistot');
    tila.vaihe = 'toistot';
  }

  // ═════════════════════════════════════════════════════════════════
  //   Tapahtumat
  // ═════════════════════════════════════════════════════════════════

  function sido() {
    document.addEventListener('click', function (event) {
      const nappi = event.target.closest('[data-toiminto]');
      if (!nappi) return;

      switch (nappi.dataset.toiminto) {
        case 'koti': naytaNakyma('koti'); break;
        case 'asetukset': avaaAsetukset(); break;
        case 'lisaa-liike':
          tila.harjoitus = null;
          tila.liikevalintaHarjoitukseen = false;
          avaaLiikevalinta();
          break;
        case 'takaisin-liikevalinnasta':
          if (tila.liikevalintaHarjoitukseen && tila.harjoitus) palaaSyotosta();
          else naytaNakyma('koti');
          break;
        case 'harjoitus-kotiin':
          tila.harjoitus = null;
          naytaNakyma('koti');
          break;
        case 'harjoitus-muu-liike': muuLiikeHarjoitukseen(); break;
        case 'paata-harjoitus': paataHarjoitus(); break;
        case 'takaisin-valintaan':
          // Muokkauksesta ja ohjelman liikkeestä palataan sinne mistä tultiin,
          // vapaasta kirjauksesta liikevalintaan
          if (tila.muokattava || (tila.ohjelmaKonteksti && tila.ohjelmaKonteksti.tavoite)) {
            tila.muokattava = null;
            tila.ohjelmaKonteksti = null;
            palaaSyotosta();
          } else {
            avaaLiikevalinta();
          }
          break;
        case 'uusi-liike': avaaUusiLiike(); break;
        case 'kirjaudu': kirjaudu(); break;
        case 'kirjaudu-ulos': kirjauduUlos(); break;
        case 'vie-csv': vieCsv(); break;
        case 'ohjelmat': avaaOhjelmat(); break;
        case 'kopioi-kehote': kopioiKehote(); break;
        case 'avaa-tuonti': avaaTuonti(); break;
        case 'liita-leikepoydalta': liitaLeikepoydalta(); break;
        case 'tarkista-tuonti': tarkistaTuonti(); break;
        case 'aktivoi-ohjelma': avaaAktivointi(); break;
        case 'lopeta-ohjelma': lopetaOhjelma(); break;
        case 'poista-ohjelma': poistaOhjelma(); break;
        case 'muokkaa-ohjelmaa': avaaOhjelmanMuokkaus(tila.avoinOhjelmaId); break;
        case 'uusi-ohjelma': avaaOhjelmanMuokkaus(null); break;
        case 'tallenna-ohjelma': tallennaMuokkaus(); break;
        case 'peru-muokkaus': peruMuokkaus(); break;
        case 'sama-paino': samaKaikkiin('paino'); break;
        case 'sama-toisto': samaKaikkiin('toisto'); break;
        case 'kopioi-painot': kopioiEdelliseltaRivit('paino'); break;
        case 'kopioi-toistot': kopioiEdelliseltaRivit('toisto'); break;
      }
    });

    $('#muokkaa-ajankohtaa').addEventListener('click', function () {
      const kentat = $('#aikakentat');
      kentat.hidden = !kentat.hidden;
    });

    $('#kentta-pvm').addEventListener('change', function (event) {
      if (!event.target.value) return;
      tila.pvm = event.target.value;
      piirraKoti();
    });

    $('#kentta-aika').addEventListener('change', function (event) {
      if (!event.target.value) return;
      tila.aika = event.target.value;
      paivitaAjankohta();
    });

    $('#liikehaku').addEventListener('input', function (event) {
      piirraLiikelista(event.target.value);
    });

    $('#jatka-nappi').addEventListener('click', jatkaNapista);

    $('#poista-kirjaus').addEventListener('click', function () {
      if (tila.muokattava) varmistaPoisto(tila.muokattava);
    });

    $('#dialogi-uusi-liike').addEventListener('close', kasitteleUusiLiike);
    $('#dialogi-aktivointi').addEventListener('close', kasitteleAktivointi);
    $('#tuonti-tiedosto').addEventListener('change', lueTiedosto);
    $('#tuonti-nappi').addEventListener('click', teeTuonti);

    // Palvelin hylkäsi kirjoituksen (esim. säännöt) — muuten hiljainen
    window.addEventListener('db-virhe', function (event) {
      const virhe = event.detail || {};
      console.error(virhe);
      ilmoita('Tallennus palvelimelle epäonnistui: ' + (virhe.message || virhe.code), 'virhe');
    });
  }

  function samaKaikkiin(laji) {
    const arvot = laji === 'paino' ? tila.painot : tila.toistot;
    const ensimmainen = arvot[0];
    if (ensimmainen === null || ensimmainen === undefined) return;

    for (let i = 0; i < tila.sarjoja; i++) arvot[i] = ensimmainen;

    piirraRivit($(laji === 'paino' ? '#painorivit' : '#toistorivit'), laji);
    paivitaJatkonappi();
  }

  function kopioiEdelliseltaRivit(laji) {
    const edellinen = tila.edelliset[0];
    if (!edellinen) { ilmoita('Ei aiempaa kirjausta', 'virhe'); return; }

    const arvot = laji === 'paino' ? tila.painot : tila.toistot;

    for (let i = 0; i < tila.sarjoja; i++) {
      const lahde = edellinen.sets[i] || edellinen.sets[edellinen.sets.length - 1];
      if (!lahde) continue;
      arvot[i] = laji === 'paino' ? lahde.weight : lahde.reps;
    }

    piirraRivit($(laji === 'paino' ? '#painorivit' : '#toistorivit'), laji);
    paivitaJatkonappi();
  }

  // ═════════════════════════════════════════════════════════════════
  //   Käynnistys
  // ═════════════════════════════════════════════════════════════════

  function kaynnista() {
    sido();
    asetaNykyhetki();
    siivoaVanhaTallennus();

    Db.alusta()
      .then(function () {
        Db.kunKirjautuminenMuuttuu(kunKirjautuminenMuuttuu);
      })
      .catch(function (virhe) {
        console.error(virhe);
        naytaKirjautuminen('Käynnistys epäonnistui: ' + virhe.message +
          '. Tarvitaan verkkoyhteys ensimmäisellä käynnistyskerralla.');
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', kaynnista);
  } else {
    kaynnista();
  }
})();
