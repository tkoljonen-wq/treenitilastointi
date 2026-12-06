/**
 * Treeniohjelmat — puhdas logiikka ilman DOM-riippuvuutta.
 *
 * Jäsennys ja validointi (treeniohjelma/1), painomerkintöjen ja toistojen
 * tulkinta, liikenimien sovitus, ohjelman kohdan päättely lokista,
 * esitäytön ehdotus ja kehotteen tuotto. Muoto: OHJELMAFORMAATTI.md.
 *
 * Tuotu ohjelma on epäluotettavaa dataa: vain JSON.parse, tekstit
 * katkaistaan pituusrajoihin, eikä mitään tulkita koodina.
 */

const Ohjelma = (function () {

  const FORMAATTI = 'treeniohjelma/1';
  const MAX_TAVUJA = 200 * 1024;
  const MAX_HARJOITUKSIA = 20;
  const MAX_LIIKKEITA = 40;
  const MAX_SARJOJA = 30;

  // ─── Apurit ─────────────────────────────────────────────────────────

  function teksti(arvo, maxPituus) {
    if (arvo === null || arvo === undefined) return '';
    return String(arvo).trim().slice(0, maxPituus);
  }

  function luku(teksti) {
    const n = parseFloat(String(teksti).replace(',', '.'));
    return isNaN(n) ? null : n;
  }

  function normalisoiNimi(nimi) {
    return String(nimi || '').toLowerCase().replace(/[^a-z0-9åäö]/g, '');
  }

  /** Liikkeen aliakset: taulukko tai pilkuin eroteltu teksti. */
  function aliasLista(aliakset) {
    if (Array.isArray(aliakset)) {
      return aliakset.map(function (a) { return String(a).trim(); }).filter(Boolean);
    }
    return String(aliakset || '').split(/[,;]/)
      .map(function (a) { return a.trim(); }).filter(Boolean);
  }

  // ─── Painomerkinnät ─────────────────────────────────────────────────

  /**
   * '60' / '60 kg' / '12,5' → { laji: 'kg', arvo: 60 }
   * 'ed+2,5' / 'ed-5'       → { laji: 'ed', arvo: 2.5 }
   * '75 %'                  → { laji: 'pros', arvo: 75 }
   * 'RPE 8'                 → { laji: 'rpe', arvo: 8 }
   * 'kehonpaino'            → { laji: 'kehonpaino' }
   * ''                      → { laji: 'edellinen' }
   * muu                     → { laji: 'tuntematon' }
   */
  function tulkitsePaino(merkinta) {
    const t = String(merkinta === null || merkinta === undefined ? '' : merkinta)
      .trim().toLowerCase().replace(/\s+/g, ' ');
    const NUM = '(\\d+(?:[.,]\\d+)?)';
    let m;

    if (t === '') return { laji: 'edellinen' };
    if (t === 'kehonpaino' || t === 'bw') return { laji: 'kehonpaino' };
    if ((m = t.match(new RegExp('^ed ?([+\\-−]) ?' + NUM + ' ?(kg)?$')))) {
      const etumerkki = m[1] === '+' ? 1 : -1;
      return { laji: 'ed', arvo: etumerkki * luku(m[2]) };
    }
    if (t === 'ed') return { laji: 'edellinen' };
    if ((m = t.match(new RegExp('^' + NUM + ' ?%( ?1rm)?$')))) {
      return { laji: 'pros', arvo: luku(m[1]) };
    }
    if ((m = t.match(new RegExp('^rpe ?' + NUM + '$')))) {
      return { laji: 'rpe', arvo: luku(m[1]) };
    }
    if ((m = t.match(new RegExp('^' + NUM + ' ?(kg)?$')))) {
      return { laji: 'kg', arvo: luku(m[1]) };
    }
    return { laji: 'tuntematon' };
  }

  function lukuTekstina(n) {
    return String(Math.round(n * 1000) / 1000).replace('.', ',');
  }

  /** Tulkinta ihmisluettavana: näytetään tuonnissa ja muokkauksessa. */
  function kuvaaPaino(merkinta) {
    const p = tulkitsePaino(merkinta);
    switch (p.laji) {
      case 'kg': return lukuTekstina(p.arvo) + ' kg';
      case 'ed':
        return 'edellinen ' + (p.arvo >= 0 ? '+ ' : '− ') + lukuTekstina(Math.abs(p.arvo)) + ' kg';
      case 'pros': return lukuTekstina(p.arvo) + ' % 1RM:stä';
      case 'rpe': {
        const varasto = 10 - p.arvo;
        return 'RPE ' + lukuTekstina(p.arvo) +
          (varasto >= 0 && varasto <= 5 ? ' (n. ' + lukuTekstina(varasto) + ' toistoa varastoon)' : '');
      }
      case 'kehonpaino': return 'kehonpaino';
      case 'edellinen': return 'edellisen kerran paino';
      default: return 'tunnistamaton: "' + String(merkinta) + '"';
    }
  }

  // ─── Toistot ────────────────────────────────────────────────────────

  /** '10' → {min:10,max:10}, '8-10' → {min:8,max:10}, 'max' → {maksimi:true} */
  function tulkitseToistot(merkinta) {
    const t = String(merkinta === null || merkinta === undefined ? '' : merkinta)
      .trim().toLowerCase();
    let m;
    if (t === 'max' || t === 'maks') return { maksimi: true };
    if ((m = t.match(/^(\d+)$/))) return { min: Number(m[1]), max: Number(m[1]) };
    if ((m = t.match(/^(\d+) ?[-–—] ?(\d+)$/))) {
      const a = Number(m[1]), b = Number(m[2]);
      return { min: Math.min(a, b), max: Math.max(a, b) };
    }
    return null;
  }

  // ─── Jäsennys ja validointi ─────────────────────────────────────────

  /**
   * Hakee JSONin tekstistä. Tekoäly lisää usein koodilohkon merkit tai
   * selitystä ympärille, joten otetaan ensimmäisestä {:stä viimeiseen }:iin.
   */
  function irrotaJson(syote) {
    const alku = syote.indexOf('{');
    const loppu = syote.lastIndexOf('}');
    if (alku === -1 || loppu <= alku) return null;
    return syote.slice(alku, loppu + 1);
  }

  /**
   * Jäsentää ja normalisoi ohjelman.
   * Palauttaa { ohjelma, virheet[], varoitukset[] }. Jos virheitä on,
   * ohjelma on null eikä tuontia saa tehdä.
   *
   * Normalisoitu liike: { liike, aliakset[], tyyppi, sarjat[{paino, toistot}],
   * lepo_s, ohje } — aina sarjakohtainen muoto.
   */
  function jasenna(syote) {
    const virheet = [];
    const varoitukset = [];
    const tulos = function (ohjelma) {
      return { ohjelma: virheet.length ? null : ohjelma, virheet: virheet, varoitukset: varoitukset };
    };

    const raaka = String(syote || '');
    if (!raaka.trim()) { virheet.push('Ohjelma on tyhjä.'); return tulos(null); }
    if (raaka.length > MAX_TAVUJA) { virheet.push('Ohjelma on liian suuri (yli 200 kt).'); return tulos(null); }

    const json = irrotaJson(raaka);
    if (!json) { virheet.push('Tekstistä ei löytynyt JSON-objektia.'); return tulos(null); }

    let data;
    try {
      data = JSON.parse(json);
    } catch (virhe) {
      virheet.push('JSON ei ole kelvollista: ' + virhe.message);
      return tulos(null);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      virheet.push('Ohjelman pitää olla JSON-objekti.');
      return tulos(null);
    }
    if (data.formaatti !== FORMAATTI) {
      virheet.push('Tuntematon muoto "' + teksti(data.formaatti, 40) +
        '". Sovellus tukee muotoa "' + FORMAATTI + '".');
      return tulos(null);
    }

    const ohjelma = {
      formaatti: FORMAATTI,
      nimi: teksti(data.nimi, 80),
      kuvaus: teksti(data.kuvaus, 500),
      laatija: teksti(data.laatija, 80),
      kesto_viikkoja: null,
      rytmi: 'kierto',
      progressio: teksti(data.progressio, 500),
      harjoitukset: []
    };

    if (!ohjelma.nimi) virheet.push('Ohjelmalta puuttuu nimi.');

    if (data.kesto_viikkoja !== undefined && data.kesto_viikkoja !== null) {
      const kesto = Number(data.kesto_viikkoja);
      if (Number.isInteger(kesto) && kesto >= 1 && kesto <= 52) ohjelma.kesto_viikkoja = kesto;
      else varoitukset.push('kesto_viikkoja ohitettiin: pitää olla 1–52.');
    }

    if (data.rytmi !== undefined && data.rytmi !== 'kierto') {
      varoitukset.push('Rytmi "' + teksti(data.rytmi, 20) + '" ei ole vielä tuettu: harjoitukset tehdään kiertona.');
    }

    if (!Array.isArray(data.harjoitukset) || !data.harjoitukset.length) {
      virheet.push('Ohjelmassa ei ole yhtään harjoitusta.');
      return tulos(null);
    }
    if (data.harjoitukset.length > MAX_HARJOITUKSIA) {
      virheet.push('Harjoituksia on ' + data.harjoitukset.length + ', enintään ' + MAX_HARJOITUKSIA + '.');
      return tulos(null);
    }

    const tunnukset = {};
    let viikotOhitettu = false;
    let paivaOhitettu = false;

    data.harjoitukset.forEach(function (h, hi) {
      const paikka = 'Harjoitus ' + (hi + 1);
      if (!h || typeof h !== 'object') { virheet.push(paikka + ': ei ole objekti.'); return; }

      const harjoitus = {
        tunnus: teksti(h.tunnus, 4),
        nimi: teksti(h.nimi, 60),
        ohje: teksti(h.ohje, 300),
        liikkeet: []
      };

      if (!harjoitus.tunnus) virheet.push(paikka + ': tunnus puuttuu.');
      else if (tunnukset[harjoitus.tunnus.toLowerCase()]) {
        virheet.push(paikka + ': tunnus "' + harjoitus.tunnus + '" esiintyy kahdesti.');
      }
      tunnukset[harjoitus.tunnus.toLowerCase()] = true;
      if (!harjoitus.nimi) virheet.push(paikka + ': nimi puuttuu.');

      if (h.viikot !== undefined) viikotOhitettu = true;
      if (h.paiva !== undefined) paivaOhitettu = true;

      const nimiPaikka = 'Harjoitus ' + (harjoitus.tunnus || hi + 1);

      if (!Array.isArray(h.liikkeet) || !h.liikkeet.length) {
        virheet.push(nimiPaikka + ': ei yhtään liikettä.');
        return;
      }
      if (h.liikkeet.length > MAX_LIIKKEITA) {
        virheet.push(nimiPaikka + ': liikkeitä on ' + h.liikkeet.length + ', enintään ' + MAX_LIIKKEITA + '.');
        return;
      }

      h.liikkeet.forEach(function (l, li) {
        const lPaikka = nimiPaikka + ', liike ' + (li + 1);
        const liike = normalisoiLiike(l, lPaikka, virheet, varoitukset);
        if (liike) harjoitus.liikkeet.push(liike);
      });

      ohjelma.harjoitukset.push(harjoitus);
    });

    if (viikotOhitettu) varoitukset.push('Viikkorajaukset (viikot) ohitettiin: jaksotus ei ole vielä tuettu.');
    if (paivaOhitettu) varoitukset.push('Viikonpäivät (paiva) ohitettiin: harjoitukset tehdään kiertona.');

    return tulos(ohjelma);
  }

  function normalisoiLiike(l, paikka, virheet, varoitukset) {
    if (!l || typeof l !== 'object') { virheet.push(paikka + ': ei ole objekti.'); return null; }

    const nimi = teksti(l.liike, 80);
    if (!nimi) { virheet.push(paikka + ': liikkeen nimi puuttuu.'); return null; }
    const lp = paikka.replace(/liike \d+$/, nimi);

    const liike = {
      liike: nimi,
      aliakset: aliasLista(l.aliakset).slice(0, 10).map(function (a) { return a.slice(0, 40); }),
      tyyppi: l.tyyppi === 'kehonpaino' || l.tyyppi === 'paino' ? l.tyyppi : null,
      sarjat: [],
      lepo_s: null,
      ohje: teksti(l.ohje, 200)
    };

    if (Array.isArray(l.sarjat) && l.sarjat.length) {
      if (l.sarjat.length > MAX_SARJOJA) {
        virheet.push(lp + ': sarjoja on ' + l.sarjat.length + ', enintään ' + MAX_SARJOJA + '.');
        return null;
      }
      l.sarjat.forEach(function (s) {
        s = s || {};
        liike.sarjat.push({ paino: teksti(s.paino, 20), toistot: teksti(s.toistot, 10) });
      });
    } else {
      const sarjoja = Number(l.sarjoja);
      if (!Number.isInteger(sarjoja) || sarjoja < 1 || sarjoja > MAX_SARJOJA) {
        virheet.push(lp + ': sarjoja pitää olla 1–' + MAX_SARJOJA + ' (tai anna sarjat-lista).');
        return null;
      }
      if (l.toistot === undefined || l.toistot === null || l.toistot === '') {
        virheet.push(lp + ': toistot puuttuvat.');
        return null;
      }
      for (let i = 0; i < sarjoja; i++) {
        liike.sarjat.push({ paino: teksti(l.paino, 20), toistot: teksti(l.toistot, 10) });
      }
    }

    const tuntematonPaino = liike.sarjat.some(function (s) {
      return tulkitsePaino(s.paino).laji === 'tuntematon';
    });
    if (tuntematonPaino) varoitukset.push(lp + ': tunnistamaton painomerkintä, käytetään edellisen kerran painoa.');

    const tuntematonToisto = liike.sarjat.some(function (s) { return !tulkitseToistot(s.toistot); });
    if (tuntematonToisto) varoitukset.push(lp + ': tunnistamaton toistomäärä, kenttä esitäytetään edellisestä kerrasta.');

    if (l.lepo_s !== undefined && l.lepo_s !== null) {
      const lepo = Number(l.lepo_s);
      if (Number.isFinite(lepo) && lepo >= 0 && lepo <= 600) liike.lepo_s = Math.round(lepo);
    }

    if (liike.sarjat.every(function (s) { return tulkitsePaino(s.paino).laji === 'kehonpaino'; })) {
      liike.tyyppi = 'kehonpaino';
    }

    return liike;
  }

  // ─── Liikenimien sovitus ────────────────────────────────────────────

  /**
   * Etsii ohjelman liikkeelle vastineen käyttäjän liikelistasta.
   * Järjestys: nimi → liikkeen aliakset → ohjelman aliakset → normalisoitu
   * vertailu. Sumeaa hakua ei ole tarkoituksella: väärin arvattu liike
   * sotkisi historian hiljaa. Palauttaa liikkeen tai null.
   */
  function sovitaLiike(ohjelmanLiike, liikkeet) {
    const nimi = String(ohjelmanLiike.liike || '').trim().toLowerCase();
    const omat = (ohjelmanLiike.aliakset || []).map(function (a) { return a.toLowerCase(); });

    const ehdot = [
      function (l) { return l.name.toLowerCase() === nimi; },
      function (l) {
        return aliasLista(l.aliases).some(function (a) { return a.toLowerCase() === nimi; });
      },
      function (l) {
        const nimet = [l.name.toLowerCase()].concat(
          aliasLista(l.aliases).map(function (a) { return a.toLowerCase(); }));
        return omat.some(function (a) { return nimet.indexOf(a) !== -1; });
      },
      function (l) { return normalisoiNimi(l.name) === normalisoiNimi(nimi); }
    ];

    for (let i = 0; i < ehdot.length; i++) {
      const osuma = liikkeet.filter(ehdot[i])[0];
      if (osuma) return osuma;
    }
    return null;
  }

  // ─── Ohjelman kohta ─────────────────────────────────────────────────

  function paivaEro(alku, loppu) {
    const a = Date.UTC(+alku.slice(0, 4), +alku.slice(5, 7) - 1, +alku.slice(8, 10));
    const b = Date.UTC(+loppu.slice(0, 4), +loppu.slice(5, 7) - 1, +loppu.slice(8, 10));
    return Math.round((b - a) / 86400000);
  }

  /**
   * Päättelee lokista, mikä harjoitus on vuorossa.
   *   ohjelmaDoc: { id, startDate, program }
   *   kirjaukset: kaikki kirjaukset (uusin ensin tai ei, järjestetään itse)
   *   tanaan:     'YYYY-MM-DD'
   *   paatetty:   { program, tunnus, date } — käyttäjä päätti harjoituksen
   *               kesken; silloin siirrytään seuraavaan (valinnainen)
   * Palauttaa { harjoitus, viikko, kesken, viimeisin: {tunnus, date} | null,
   *             tehdyt: {liikenimi: kirjaus} } — tehdyt vain kesken-tilassa.
   *
   * Keskeneräinen: viimeisimmän harjoituksen kirjauksia on tältä päivältä,
   * mutta kaikkia sen liikkeitä ei ole kirjattu.
   */
  function seuraavaHarjoitus(ohjelmaDoc, kirjaukset, tanaan, paatetty) {
    const harjoitukset = ohjelmaDoc.program.harjoitukset;
    const viikko = ohjelmaDoc.startDate
      ? Math.max(1, Math.floor(paivaEro(ohjelmaDoc.startDate, tanaan) / 7) + 1)
      : 1;

    const omat = kirjaukset.filter(function (k) {
      return k.program === ohjelmaDoc.id && k.session;
    }).sort(function (a, b) {
      const x = a.date + ' ' + (a.time || ''), y = b.date + ' ' + (b.time || '');
      return x < y ? 1 : x > y ? -1 : 0;
    });

    if (!omat.length) {
      return { harjoitus: harjoitukset[0], viikko: viikko, kesken: false, viimeisin: null, tehdyt: {} };
    }

    const viimeisin = { tunnus: omat[0].session, date: omat[0].date };
    const indeksi = harjoitukset.map(function (h) { return h.tunnus; }).indexOf(viimeisin.tunnus);

    if (indeksi !== -1 && viimeisin.date === tanaan) {
      const harjoitus = harjoitukset[indeksi];
      const tehdyt = {};
      omat.forEach(function (k) {
        if (k.session === harjoitus.tunnus && k.date === tanaan && !tehdyt[k.exercise]) {
          tehdyt[k.exercise] = k;
        }
      });
      const kaikkiTehty = harjoitus.liikkeet.every(function (l) { return tehdyt[l.liike]; });
      const paatettiin = paatetty && paatetty.program === ohjelmaDoc.id &&
        paatetty.tunnus === harjoitus.tunnus && paatetty.date === tanaan;
      if (!kaikkiTehty && !paatettiin) {
        return { harjoitus: harjoitus, viikko: viikko, kesken: true, viimeisin: viimeisin, tehdyt: tehdyt };
      }
    }

    // Tuntematon tunnus (harjoitus poistettu muokkauksessa) → alusta
    const seuraava = indeksi === -1 ? 0 : (indeksi + 1) % harjoitukset.length;
    return { harjoitus: harjoitukset[seuraava], viikko: viikko, kesken: false, viimeisin: viimeisin, tehdyt: {} };
  }

  // ─── 1RM-arvio ──────────────────────────────────────────────────────

  const ARVIO_KIRJAUKSIA = 5;   // montako viimeisintä kertaa huomioidaan
  const ARVIO_MAX_TOISTOT = 12; // Epley epätarkka tätä pidemmillä sarjoilla

  /**
   * Yhden toiston maksimin arvio liikkeen viimeisimmistä kirjauksista
   * (Epley: paino × (1 + toistot / 30), 1 toisto = paino). Paras arvio
   * viidestä viimeisimmästä kerrasta; yli 12 toiston sarjat ohitetaan.
   * Palauttaa { arvo, paino, toistot, date } tai null.
   */
  function arvio1RM(kirjaukset, liikeNimi) {
    const omat = kirjaukset.filter(function (k) { return k.exercise === liikeNimi; })
      .sort(function (a, b) {
        const x = a.date + ' ' + (a.time || ''), y = b.date + ' ' + (b.time || '');
        return x < y ? 1 : x > y ? -1 : 0;
      })
      .slice(0, ARVIO_KIRJAUKSIA);

    let paras = null;
    omat.forEach(function (k) {
      (k.sets || []).forEach(function (s) {
        const w = Number(s.weight), r = Number(s.reps);
        if (!(w > 0) || !(r >= 1) || r > ARVIO_MAX_TOISTOT) return;
        const arvo = r === 1 ? w : w * (1 + r / 30);
        if (!paras || arvo > paras.arvo) paras = { arvo: arvo, paino: w, toistot: r, date: k.date };
      });
    });
    return paras;
  }

  function pyorista(arvo, askel) {
    const a = askel > 0 ? askel : 2.5;
    return Math.round(Math.round(arvo / a) * a * 1000) / 1000;
  }

  /** Prosenttitavoite kiloina 1RM-arviosta, pyöristettynä. null = ei arviota. */
  function prosenttiPaino(prosentti, arvio, askel) {
    if (!arvio) return null;
    return pyorista(arvio.arvo * prosentti / 100, askel);
  }

  // ─── Esitäyttö ──────────────────────────────────────────────────────

  /**
   * Ehdotetut painot ja toistot ohjelman tavoitteesta ja edellisestä kerrasta.
   *   tavoite:   normalisoitu ohjelman liike
   *   edellinen: saman liikkeen edellinen kirjaus tai null
   *   kehonpaino: liike on kehonpainoliike
   *   arvio:     arvio1RM():n tulos tai null (prosenttitavoitteisiin)
   *   askel:     prosenttipainon pyöristys kiloina (oletus 2,5)
   * Palauttaa { sarjoja, painot[], toistot[] } — null = ei ehdotusta.
   * %1RM: arviosta, ilman arviota edellisen kerran paino. RPE: edellisen
   * kerran paino; tavoite näytetään tekstinä.
   */
  function ehdotus(tavoite, edellinen, kehonpaino, arvio, askel) {
    const edSarjat = edellinen && edellinen.sets ? edellinen.sets : [];
    const edSarja = function (i) { return edSarjat[i] || edSarjat[edSarjat.length - 1] || null; };

    const painot = [];
    const toistot = [];

    tavoite.sarjat.forEach(function (sarja, i) {
      const ed = edSarja(i);
      const edPaino = ed && ed.weight !== null && ed.weight !== undefined ? Number(ed.weight) : null;
      const edToistot = ed && ed.reps ? Number(ed.reps) : null;

      const p = tulkitsePaino(sarja.paino);
      let paino;
      if (kehonpaino || p.laji === 'kehonpaino') paino = null;
      else if (p.laji === 'kg') paino = p.arvo;
      else if (p.laji === 'ed') paino = edPaino === null ? null : Math.max(0, Math.round((edPaino + p.arvo) * 1000) / 1000);
      else if (p.laji === 'pros' && arvio) paino = prosenttiPaino(p.arvo, arvio, askel);
      else paino = edPaino;
      painot.push(paino);

      const t = tulkitseToistot(sarja.toistot);
      let toisto;
      if (!t) toisto = edToistot;
      else if (t.maksimi) toisto = edToistot;
      else if (edToistot !== null && edToistot >= t.min && edToistot <= t.max) toisto = edToistot;
      else toisto = t.min;
      toistot.push(toisto);
    });

    return { sarjoja: tavoite.sarjat.length, painot: painot, toistot: toistot };
  }

  /** Tavoite tiiviisti: '4 × 8-10 @ ed+2,5' tai '3 × 12/10/8-10 @ 10/12,5/12,5' */
  function kuvaaTavoite(tavoite) {
    const sarjat = tavoite.sarjat;
    const toistot = sarjat.map(function (s) { return s.toistot || '?'; });
    const painot = sarjat.map(function (s) { return s.paino; });
    const samat = function (lista) { return lista.every(function (x) { return x === lista[0]; }); };

    let tulos = sarjat.length + ' × ' + (samat(toistot) ? toistot[0] : toistot.join('/'));
    if (painot.some(Boolean)) {
      tulos += ' @ ' + (samat(painot) ? painot[0] : painot.map(function (p) { return p || 'ed'; }).join('/'));
    }
    return tulos;
  }

  // ─── Kehote ─────────────────────────────────────────────────────────

  function luoKehote(liikkeet) {
    const nimet = liikkeet.map(function (l) { return l.name; }).join(', ');
    return [
      'Tee minulle treeniohjelma ja palauta se pelkkänä JSON-koodilohkona alla kuvatussa muodossa, ilman selityksiä koodilohkon ulkopuolella.',
      '',
      'MUOTO (treeniohjelma/1):',
      '{',
      '  "formaatti": "treeniohjelma/1",            // pakollinen, juuri tämä arvo',
      '  "nimi": "…",                               // pakollinen, enintään 80 merkkiä',
      '  "kuvaus": "…",                             // valinnainen',
      '  "laatija": "…",                            // valinnainen, esim. malli ja päivä',
      '  "kesto_viikkoja": 8,                       // valinnainen, 1–52',
      '  "rytmi": "kierto",                         // harjoitukset tehdään järjestyksessä A → B → A',
      '  "progressio": "…",                         // valinnainen, ohje painojen nostamiseen',
      '  "harjoitukset": [                          // 1–20 kpl',
      '    {',
      '      "tunnus": "A",                         // pakollinen, enintään 4 merkkiä, uniikki',
      '      "nimi": "…",                           // pakollinen',
      '      "ohje": "…",                           // valinnainen',
      '      "liikkeet": [                          // 1–40 kpl',
      '        { "liike": "Kyykky", "sarjoja": 4, "toistot": "8-10", "paino": "60", "lepo_s": 120, "ohje": "…" },',
      '        { "liike": "Hauiskääntö", "sarjat": [ { "paino": "10", "toistot": "12" }, { "paino": "12,5", "toistot": "10" } ] }',
      '      ]',
      '    }',
      '  ]',
      '}',
      '',
      'Liikkeessä joko "sarjoja" + "toistot" (+ "paino"), kun kaikki sarjat ovat samanlaisia, tai "sarjat"-lista, kun painot tai toistot vaihtelevat sarjoittain.',
      'toistot: "10", "8-10" tai "max".',
      'paino: kiloina ("60", "12,5"), muutos edelliseen kertaan ("ed+2,5", "ed-5"), "75 %" (yhden toiston maksimista), "RPE 8" tai "kehonpaino". Jätä pois, jos paino valitaan edellisen kerran mukaan.',
      'Valinnaiset: "aliakset" (lista vaihtoehtoisia nimiä), "tyyppi" ("paino" tai "kehonpaino"). Älä käytä kommentteja JSONissa.',
      '',
      'Käytä ensisijaisesti näitä liikenimiä, koska ne ovat jo sovelluksessani: ' + nimet + '.',
      'Jos tarvitset muita liikkeitä, käytä suomenkielistä nimeä ja anna "aliakset"-kenttään englanninkielinen vastine.',
      '',
      'Lähtötiedot:',
      '- Kokemus: ',
      '- Välineet: ',
      '- Treenikertoja viikossa: ',
      '- Tavoite: ',
      '- Rajoitteet: '
    ].join('\n');
  }

  // ─── Muokkaus ───────────────────────────────────────────────────────

  /** Uusi harjoitustunnus, jota ohjelmassa ei vielä ole: A, B, … Z, H1, H2 … */
  function uusiTunnus(harjoitukset) {
    const kaytetyt = {};
    harjoitukset.forEach(function (h) { kaytetyt[h.tunnus.toLowerCase()] = true; });
    for (let i = 0; i < 26; i++) {
      const t = String.fromCharCode(65 + i);
      if (!kaytetyt[t.toLowerCase()]) return t;
    }
    for (let n = 1; ; n++) if (!kaytetyt['h' + n]) return 'H' + n;
  }

  function tyhjaOhjelma() {
    return {
      formaatti: FORMAATTI, nimi: 'Uusi ohjelma', kuvaus: '', laatija: '',
      kesto_viikkoja: null, rytmi: 'kierto', progressio: '',
      harjoitukset: [{ tunnus: 'A', nimi: 'Harjoitus A', ohje: '', liikkeet: [] }]
    };
  }

  /** Muokatun ohjelman tarkistus ennen tallennusta: palauttaa virhelistan. */
  function tarkistaMuokattu(ohjelma) {
    const virheet = [];
    if (!String(ohjelma.nimi || '').trim()) virheet.push('Ohjelmalta puuttuu nimi.');
    if (!ohjelma.harjoitukset.length) virheet.push('Ohjelmassa ei ole yhtään harjoitusta.');
    ohjelma.harjoitukset.forEach(function (h) {
      if (!String(h.nimi || '').trim()) virheet.push('Harjoitukselta ' + h.tunnus + ' puuttuu nimi.');
      if (!h.liikkeet.length) virheet.push('Harjoituksessa ' + h.tunnus + ' ei ole liikkeitä.');
      h.liikkeet.forEach(function (l) {
        if (!l.sarjat.length) virheet.push(h.tunnus + ' / ' + l.liike + ': ei sarjoja.');
      });
    });
    return virheet;
  }

  return {
    FORMAATTI: FORMAATTI,
    jasenna: jasenna,
    tulkitsePaino: tulkitsePaino,
    kuvaaPaino: kuvaaPaino,
    tulkitseToistot: tulkitseToistot,
    sovitaLiike: sovitaLiike,
    seuraavaHarjoitus: seuraavaHarjoitus,
    ehdotus: ehdotus,
    arvio1RM: arvio1RM,
    prosenttiPaino: prosenttiPaino,
    kuvaaTavoite: kuvaaTavoite,
    luoKehote: luoKehote,
    uusiTunnus: uusiTunnus,
    tyhjaOhjelma: tyhjaOhjelma,
    tarkistaMuokattu: tarkistaMuokattu
  };
})();

if (typeof module !== 'undefined') module.exports = Ohjelma;
