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

  const tila = {
    pvm: null,           // '2026-07-26'
    aika: null,          // '14:40'
    liikkeet: [],
    kirjaukset: [],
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

      nappi.addEventListener('click', function () { valitseLiike(liike); });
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

    piirraEdellinen();
    piirraSarjavalinnat();
    piilotaAskelmat();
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
    naytaNakyma('koti');
    ilmoita((muokataan ? 'Muutokset tallennettu: ' : 'Tallennettu: ') +
            kirjaus.exercise, 'onnistui');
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
    naytaNakyma('koti');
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
  //   Tapahtumat
  // ═════════════════════════════════════════════════════════════════

  function sido() {
    document.addEventListener('click', function (event) {
      const nappi = event.target.closest('[data-toiminto]');
      if (!nappi) return;

      switch (nappi.dataset.toiminto) {
        case 'koti': naytaNakyma('koti'); break;
        case 'asetukset': avaaAsetukset(); break;
        case 'lisaa-liike': avaaLiikevalinta(); break;
        case 'takaisin-valintaan':
          // Muokkauksesta palataan kotiin, uudesta kirjauksesta liikevalintaan
          if (tila.muokattava) { tila.muokattava = null; naytaNakyma('koti'); }
          else avaaLiikevalinta();
          break;
        case 'uusi-liike': avaaUusiLiike(); break;
        case 'kirjaudu': kirjaudu(); break;
        case 'kirjaudu-ulos': kirjauduUlos(); break;
        case 'vie-csv': vieCsv(); break;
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
