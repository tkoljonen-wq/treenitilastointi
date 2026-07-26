/**
 * Treenitilastointi — Google Apps Script -taustapalvelu
 *
 * Tämä skripti tekee kaksi asiaa:
 *   1. setup()  — luo Google Sheets -taulukon rakenteen (aja kerran käsin)
 *   2. doGet/doPost — rajapinta, jota PWA-sovellus käyttää
 *
 * Käyttöönotto-ohjeet: ks. KAYTTOONOTTO.md
 */

// ═══════════════════════════════════════════════════════════════════════
//   ASETUKSET — MUUTA VAIN TÄTÄ LOHKOA
// ═══════════════════════════════════════════════════════════════════════

/**
 * Google Sheets -taulukon ID.
 * Löytyy taulukon osoitteesta:
 *   docs.google.com/spreadsheets/d/ TÄMÄ_OSA /edit
 *
 * Kun sovellus otetaan käyttöön toiselle käyttäjälle, vaihda tähän
 * hänen oman taulukkonsa ID ja aja setup() uudelleen.
 */
const SHEET_ID = '1k-3iWrKIphYKasxzR_fX4gD6iDNeY907GEop13WExgo';

/**
 * Jaettu salasana, joka pitää olla mukana jokaisessa pyynnössä.
 * Vaihda tämä pitkäksi satunnaiseksi merkkijonoksi ennen käyttöönottoa!
 * Sama arvo syötetään sovelluksen asetuksiin puhelimessa.
 */
const API_TOKEN = 'VAIHDA-TAMA-PITKAKSI-SATUNNAISEKSI-MERKKIJONOKSI';

/** Kuinka monen kuukauden historia lähetetään sovellukselle käynnistyksessä. */
const HISTORY_MONTHS = 12;

// ═══════════════════════════════════════════════════════════════════════
//   Vakiot — näitä ei tarvitse muuttaa
// ═══════════════════════════════════════════════════════════════════════

const SHEET_LOKI = 'Loki';
const SHEET_LIIKKEET = 'Liikkeet';
const SHEET_NAKYMA = 'Näkymä';

const LOKI_HEADERS = [
  'ID', 'Pvm', 'Aika', 'Liike', 'Sarja', 'Paino', 'Toistot', 'Muistiinpano'
];

const LIIKKEET_HEADERS = [
  'Liike', 'Lihasryhmä', 'Tyyppi', 'Aliakset', 'Järjestys', 'Aktiivinen'
];

const NAKYMA_HEADERS = ['Pvm', 'Aika', 'Liike', 'Painot', 'Toistot', 'Muistiinpano'];

/** Liikkeet, jotka luodaan valmiiksi setup()-ajossa. */
const OLETUSLIIKKEET = [
  // Liike,                      Lihasryhmä,   Tyyppi,        Aliakset
  ['Kyykky',                     'Jalat',      'paino',       ''],
  ['Pystypunnerrus',             'Olkapäät',   'paino',       'pp'],
  ['Maastaveto',                 'Selkä',      'paino',       'mv'],
  ['Punnerrukset',               'Rinta',      'kehonpaino',  ''],
  ['Pohkeet',                    'Pohkeet',    'paino',       ''],
  ['Kulmasoutu',                 'Selkä',      'paino',       ''],
  ['Lantionnosto',               'Pakarat',    'paino',       ''],
  ['Suorin jaloin maastaveto',   'Takareidet', 'paino',       'sjmv'],
  ['Hauiskääntö',                'Hauis',      'paino',       '']
];

// ═══════════════════════════════════════════════════════════════════════
//   1. RAKENTEEN LUONTI
// ═══════════════════════════════════════════════════════════════════════

/**
 * Luo taulukon rakenteen: kolme välilehteä, otsikot, muotoilut ja
 * oletusliikkeet.
 *
 * Turvallinen ajaa monta kertaa — ei tuhoa olemassa olevaa dataa eikä
 * lisää oletusliikkeitä kahteen kertaan.
 *
 * AJA TÄMÄ KÄSIN Apps Script -editorista ennen sovelluksen käyttöä.
 */
function setup() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  luoLoki_(ss);
  luoLiikkeet_(ss);
  luoNakyma_(ss);
  poistaOletusvalilehti_(ss);

  rebuildNakyma_(ss);

  SpreadsheetApp.flush();
  Logger.log('Rakenne luotu taulukkoon: ' + ss.getName());
  Logger.log('URL: ' + ss.getUrl());
}

function luoLoki_(ss) {
  const sheet = varmistaValilehti_(ss, SHEET_LOKI);

  kirjoitaOtsikot_(sheet, LOKI_HEADERS);

  // Pvm ja Aika tekstinä — näin ne siirtyvät sovelluksen ja taulukon
  // välillä täsmälleen samanlaisina ilman aikavyöhykkeiden aiheuttamia
  // päivän heittoja. ISO-muotoinen pvm järjestyy silti oikein.
  sheet.getRange('B:C').setNumberFormat('@');
  sheet.getRange('A:A').setNumberFormat('@');
  sheet.getRange('E:E').setNumberFormat('0');
  sheet.getRange('F:F').setNumberFormat('0.###');
  sheet.getRange('G:G').setNumberFormat('0');

  sheet.setColumnWidth(1, 250);  // ID
  sheet.setColumnWidth(2, 100);  // Pvm
  sheet.setColumnWidth(3, 60);   // Aika
  sheet.setColumnWidth(4, 200);  // Liike
  sheet.setColumnWidth(5, 60);   // Sarja
  sheet.setColumnWidth(6, 70);   // Paino
  sheet.setColumnWidth(7, 70);   // Toistot
  sheet.setColumnWidth(8, 250);  // Muistiinpano

  sheet.hideColumns(1); // ID on tekninen kenttä, piilotetaan näkyvistä
}

function luoLiikkeet_(ss) {
  const sheet = varmistaValilehti_(ss, SHEET_LIIKKEET);

  kirjoitaOtsikot_(sheet, LIIKKEET_HEADERS);

  sheet.setColumnWidth(1, 220);  // Liike
  sheet.setColumnWidth(2, 120);  // Lihasryhmä
  sheet.setColumnWidth(3, 110);  // Tyyppi
  sheet.setColumnWidth(4, 160);  // Aliakset
  sheet.setColumnWidth(5, 80);   // Järjestys
  sheet.setColumnWidth(6, 90);   // Aktiivinen

  // Pudotusvalikot, jotta käsin muokkaaminen ei riko dataa
  const viimeinen = Math.max(sheet.getMaxRows() - 1, 1);

  sheet.getRange(2, 3, viimeinen, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(['paino', 'kehonpaino'], true)
      .setAllowInvalid(false)
      .build()
  );

  sheet.getRange(2, 6, viimeinen, 1).setDataValidation(
    SpreadsheetApp.newDataValidation()
      .requireValueInList(['KYLLÄ', 'EI'], true)
      .setAllowInvalid(false)
      .build()
  );

  lisaaOletusliikkeet_(sheet);
}

function lisaaOletusliikkeet_(sheet) {
  const olemassa = {};
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
      .forEach(function (rivi) {
        const nimi = String(rivi[0]).trim();
        if (nimi) olemassa[nimi.toLowerCase()] = true;
      });
  }

  let jarjestys = sheet.getLastRow() - 1;
  const lisattavat = [];

  OLETUSLIIKKEET.forEach(function (liike) {
    if (olemassa[liike[0].toLowerCase()]) return;
    jarjestys += 1;
    lisattavat.push([liike[0], liike[1], liike[2], liike[3], jarjestys, 'KYLLÄ']);
  });

  if (lisattavat.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, lisattavat.length, LIIKKEET_HEADERS.length)
      .setValues(lisattavat);
  }
}

function luoNakyma_(ss) {
  const sheet = varmistaValilehti_(ss, SHEET_NAKYMA);

  kirjoitaOtsikot_(sheet, NAKYMA_HEADERS);

  sheet.setColumnWidth(1, 100);  // Pvm
  sheet.setColumnWidth(2, 60);   // Aika
  sheet.setColumnWidth(3, 200);  // Liike
  sheet.setColumnWidth(4, 220);  // Painot
  sheet.setColumnWidth(5, 220);  // Toistot
  sheet.setColumnWidth(6, 250);  // Muistiinpano

  sheet.getRange('A:F').setNumberFormat('@');

  sheet.getRange('A1').setNote(
    'Tämä välilehti kootaan automaattisesti Loki-välilehdeltä.\n' +
    'Älä muokkaa käsin — muutokset katoavat seuraavassa tallennuksessa.'
  );
}

function varmistaValilehti_(ss, nimi) {
  let sheet = ss.getSheetByName(nimi);
  if (!sheet) sheet = ss.insertSheet(nimi);
  return sheet;
}

function kirjoitaOtsikot_(sheet, headers) {
  sheet.getRange(1, 1, 1, headers.length)
    .setValues([headers])
    .setFontWeight('bold')
    .setBackground('#1f1f1f')
    .setFontColor('#ffffff');

  sheet.setFrozenRows(1);
}

/** Poistaa Googlen luoman tyhjän "Sheet1"/"Taulukko1" -välilehden. */
function poistaOletusvalilehti_(ss) {
  ['Sheet1', 'Taulukko1'].forEach(function (nimi) {
    const sheet = ss.getSheetByName(nimi);
    if (sheet && ss.getSheets().length > 1 && sheet.getLastRow() === 0) {
      ss.deleteSheet(sheet);
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════
//   2. RAJAPINTA SOVELLUKSELLE
// ═══════════════════════════════════════════════════════════════════════

/**
 * GET-pyynnöt.
 *   ?action=ping&token=...       — yhteystesti
 *   ?action=bootstrap&token=...  — liikelista + historia
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};

    // ping on tarkoituksella tokenista vapaa: sillä testataan yhteys ja
    // nähdään mitä parametreja skripti oikeasti sai. Se ei palauta dataa.
    if (params.action === 'ping') {
      return json_(ping_(params));
    }

    tarkistaToken_(params.token);

    switch (params.action) {
      case 'bootstrap':
        return json_(bootstrap_());
      default:
        throw new Error('Tuntematon action: ' + params.action);
    }
  } catch (virhe) {
    return json_({ ok: false, virhe: String(virhe.message || virhe) });
  }
}

/** Yhteystesti ja vianetsintä. Ei palauta treenidataa. */
function ping_(params) {
  const odotettu = String(API_TOKEN || '').trim();
  const saatu = String(params.token || '').trim();

  return {
    ok: true,
    viesti: 'Yhteys toimii',
    saadutParametrit: Object.keys(params),
    tokenSaatu: saatu.length,
    tokenOdotettu: odotettu.length,
    tokenTasmaa: saatu.length > 0 && saatu === odotettu
  };
}

/**
 * POST-pyynnöt. Runko on JSON tekstinä (Content-Type: text/plain,
 * jotta selain ei tee CORS-esitarkistusta jota Apps Script ei tue).
 *
 *   { token, action: 'save',        entries: [ ...kirjaukset... ] }
 *   { token, action: 'delete',      ids: [ ...tunnisteet... ] }
 *   { token, action: 'addExercise', exercise: { name, muscle, type, aliases } }
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    tarkistaToken_(body.token);

    lock.waitLock(30000);

    switch (body.action) {
      case 'save': {
        const entries = body.entries || (body.entry ? [body.entry] : []);
        return json_(tallennaKirjaukset_(entries));
      }
      case 'delete': {
        const idt = body.ids || (body.id ? [body.id] : []);
        return json_(poistaKirjaukset_(idt));
      }
      case 'addExercise':
        return json_(lisaaLiike_(body.exercise));
      default:
        throw new Error('Tuntematon action: ' + body.action);
    }
  } catch (virhe) {
    return json_({ ok: false, virhe: String(virhe.message || virhe) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function tarkistaToken_(token) {
  const odotettu = String(API_TOKEN || '').trim();

  if (!odotettu || odotettu.indexOf('VAIHDA') === 0) {
    throw new Error('API_TOKEN on vielä vaihtamatta Code.gs-tiedostossa');
  }

  // Kopioinnissa tarttuvat välilyönnit ja rivinvaihdot ovat yleisin syy
  // turhaan "virheellinen token" -virheeseen, joten siistitään molemmat päät.
  const saatu = String(token || '').trim();

  if (saatu !== odotettu) {
    throw new Error(
      'Virheellinen token (sain ' + saatu.length + ' merkkiä, ' +
      'odotin ' + odotettu.length + ' merkkiä)'
    );
  }
}

function json_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ═══════════════════════════════════════════════════════════════════════
//   3. LUKU
// ═══════════════════════════════════════════════════════════════════════

/** Palauttaa liikelistan ja historian sovelluksen käynnistystä varten. */
function bootstrap_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  return {
    ok: true,
    exercises: lueLiikkeet_(ss),
    history: lueHistoria_(ss),
    palvelinAika: new Date().toISOString()
  };
}

function lueLiikkeet_(ss) {
  const sheet = ss.getSheetByName(SHEET_LIIKKEET);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const rivit = sheet.getRange(2, 1, sheet.getLastRow() - 1, LIIKKEET_HEADERS.length)
    .getValues();

  const liikkeet = [];
  rivit.forEach(function (rivi) {
    const nimi = String(rivi[0]).trim();
    if (!nimi) return;

    liikkeet.push({
      name: nimi,
      muscle: String(rivi[1] || '').trim(),
      type: String(rivi[2] || 'paino').trim().toLowerCase(),
      aliases: String(rivi[3] || '').trim(),
      order: Number(rivi[4]) || 9999,
      active: String(rivi[5] || 'KYLLÄ').trim().toUpperCase() !== 'EI'
    });
  });

  liikkeet.sort(function (a, b) { return a.order - b.order; });
  return liikkeet;
}

/** Lukee lokin ja ryhmittelee sarjat kirjauksiksi (yksi liike / treenikerta). */
function lueHistoria_(ss) {
  const sheet = ss.getSheetByName(SHEET_LOKI);
  if (!sheet || sheet.getLastRow() < 2) return [];

  const raja = new Date();
  raja.setMonth(raja.getMonth() - HISTORY_MONTHS);
  const rajaPvm = Utilities.formatDate(raja, Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const rivit = sheet.getRange(2, 1, sheet.getLastRow() - 1, LOKI_HEADERS.length)
    .getValues();

  const kirjaukset = {};
  const jarjestys = [];

  rivit.forEach(function (rivi) {
    const id = String(rivi[0]).trim();
    const pvm = String(rivi[1]).trim();
    if (!id || !pvm || pvm < rajaPvm) return;

    if (!kirjaukset[id]) {
      kirjaukset[id] = {
        id: id,
        date: pvm,
        time: String(rivi[2] || '').trim(),
        exercise: String(rivi[3] || '').trim(),
        note: String(rivi[7] || '').trim(),
        sets: []
      };
      jarjestys.push(id);
    }

    kirjaukset[id].sets.push({
      set: Number(rivi[4]) || kirjaukset[id].sets.length + 1,
      weight: rivi[5] === '' || rivi[5] === null ? null : Number(rivi[5]),
      reps: Number(rivi[6]) || 0
    });
  });

  return jarjestys.map(function (id) {
    const kirjaus = kirjaukset[id];
    kirjaus.sets.sort(function (a, b) { return a.set - b.set; });
    return kirjaus;
  });
}

// ═══════════════════════════════════════════════════════════════════════
//   4. KIRJOITUS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Tallentaa kirjaukset lokiin.
 *
 * Toimii korvaavasti: jos ID on jo lokissa, sen rivit kirjoitetaan uusiksi
 * samaan kohtaan. Näin sama kutsu tuottaa aina saman lopputuloksen, olipa
 * kyseessä uusi kirjaus, muokkaus tai offline-jonon uudelleenlähetys —
 * kaksoiskappaleita ei synny.
 */
function tallennaKirjaukset_(entries) {
  if (!entries || !entries.length) {
    return { ok: true, tallennettu: [] };
  }

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = haeLoki_(ss);

  let rivit = lueLokiRivit_(sheet);
  const tallennettu = [];

  entries.forEach(function (entry) {
    const id = String((entry && entry.id) || '').trim();
    if (!id) throw new Error('Kirjaukselta puuttuu ID');

    rivit = korvaaRivit_(rivit, id, rakennaRivit_(entry, id));
    tallennettu.push(id);
  });

  kirjoitaLokiRivit_(sheet, rivit);
  paivitaNakymaVarovasti_(ss);

  return { ok: true, tallennettu: tallennettu };
}

/** Poistaa kirjaukset lokista. Tuntematon ID ohitetaan hiljaisesti. */
function poistaKirjaukset_(idt) {
  if (!idt || !idt.length) return { ok: true, poistettu: [] };

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = haeLoki_(ss);

  const poistettavat = {};
  idt.forEach(function (id) {
    const siistitty = String(id || '').trim();
    if (siistitty) poistettavat[siistitty] = true;
  });

  const rivit = lueLokiRivit_(sheet).filter(function (rivi) {
    return !poistettavat[String(rivi[0]).trim()];
  });

  kirjoitaLokiRivit_(sheet, rivit);
  paivitaNakymaVarovasti_(ss);

  return { ok: true, poistettu: Object.keys(poistettavat) };
}

function haeLoki_(ss) {
  const sheet = ss.getSheetByName(SHEET_LOKI);
  if (!sheet) throw new Error('Loki-välilehteä ei löydy — aja setup() ensin');
  return sheet;
}

function lueLokiRivit_(sheet) {
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, LOKI_HEADERS.length).getValues();
}

/**
 * Kirjoittaa koko lokin kerralla. Muutokset tehdään muistissa ja
 * kirjoitetaan vasta lopuksi, jolloin rivi-indeksit eivät ehdi muuttua
 * kesken operaation.
 */
function kirjoitaLokiRivit_(sheet, rivit) {
  const vanhojaRiveja = Math.max(sheet.getLastRow() - 1, 0);

  if (rivit.length) {
    sheet.getRange(2, 1, rivit.length, LOKI_HEADERS.length).setValues(rivit);
  }

  if (vanhojaRiveja > rivit.length) {
    sheet.getRange(2 + rivit.length, 1, vanhojaRiveja - rivit.length,
                   LOKI_HEADERS.length).clearContent();
  }
}

function rakennaRivit_(entry, id) {
  const pvm = String(entry.date || '').trim();
  const aika = String(entry.time || '').trim();
  const liike = String(entry.exercise || '').trim();
  const muistiinpano = String(entry.note || '').trim();

  if (!pvm || !liike) throw new Error('Kirjaukselta puuttuu pvm tai liike');

  return (entry.sets || []).map(function (sarja, i) {
    return [
      id,
      pvm,
      aika,
      liike,
      i + 1,
      (sarja.weight === null || sarja.weight === undefined || sarja.weight === '')
        ? '' : Number(sarja.weight),
      Number(sarja.reps) || 0,
      i === 0 ? muistiinpano : ''
    ];
  });
}

/**
 * Korvaa ID:n rivit uusilla samassa kohdassa lokia. Näin muokattu kirjaus
 * ei hyppää taulukon loppuun. Uusi ID lisätään loppuun.
 */
function korvaaRivit_(rivit, id, uudet) {
  const tulos = [];
  let lisatty = false;

  rivit.forEach(function (rivi) {
    if (String(rivi[0]).trim() === id) {
      if (!lisatty) {
        uudet.forEach(function (uusi) { tulos.push(uusi); });
        lisatty = true;
      }
      return; // vanha rivi jää pois
    }
    tulos.push(rivi);
  });

  if (!lisatty) uudet.forEach(function (uusi) { tulos.push(uusi); });

  return tulos;
}

/** Näkymän päivitys ei saa koskaan kaataa tallennusta tai poistoa. */
function paivitaNakymaVarovasti_(ss) {
  try {
    rebuildNakyma_(ss);
  } catch (virhe) {
    Logger.log('Näkymän päivitys epäonnistui: ' + virhe);
  }
}

/** Lisää uuden liikkeen. Palauttaa olemassa olevan, jos nimi on jo käytössä. */
function lisaaLiike_(exercise) {
  const nimi = String((exercise && exercise.name) || '').trim();
  if (!nimi) throw new Error('Liikkeen nimi puuttuu');

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(SHEET_LIIKKEET);
  if (!sheet) throw new Error('Liikkeet-välilehteä ei löydy — aja setup() ensin');

  const olemassa = lueLiikkeet_(ss);
  const loytyi = olemassa.filter(function (liike) {
    return liike.name.toLowerCase() === nimi.toLowerCase();
  })[0];

  if (loytyi) {
    return { ok: true, exercise: loytyi, jokoOlemassa: true };
  }

  const tyyppi = String((exercise && exercise.type) || 'paino').trim().toLowerCase();
  const uusi = {
    name: nimi,
    muscle: String((exercise && exercise.muscle) || '').trim(),
    type: tyyppi === 'kehonpaino' ? 'kehonpaino' : 'paino',
    aliases: String((exercise && exercise.aliases) || '').trim(),
    order: olemassa.length + 1,
    active: true
  };

  sheet.appendRow([
    uusi.name, uusi.muscle, uusi.type, uusi.aliases, uusi.order, 'KYLLÄ'
  ]);

  return { ok: true, exercise: uusi, jokoOlemassa: false };
}

// ═══════════════════════════════════════════════════════════════════════
//   5. NÄKYMÄ-VÄLILEHTI
// ═══════════════════════════════════════════════════════════════════════

/**
 * Kokoaa Loki-välilehden ihmisluettavaan muotoon, esikuvana alkuperäinen
 * käsin täytetty taulukko:
 *
 *   26.7.2026 | Kyykky | 10-12,5-15-17,5 | 10-10-10-10
 *
 * Uusin ylimpänä.
 */
function rebuildNakyma_(ss) {
  const nakyma = ss.getSheetByName(SHEET_NAKYMA);
  if (!nakyma) return;

  const historia = lueHistoria_(ss);

  // Uusin ensin
  historia.sort(function (a, b) {
    const avainA = a.date + ' ' + a.time;
    const avainB = b.date + ' ' + b.time;
    if (avainA === avainB) return 0;
    return avainA < avainB ? 1 : -1;
  });

  const rivit = historia.map(function (kirjaus) {
    return [
      muotoilePvm_(kirjaus.date),
      kirjaus.time,
      kirjaus.exercise,
      kirjaus.sets.map(function (s) { return muotoiluLuku_(s.weight); }).join('-'),
      kirjaus.sets.map(function (s) { return muotoiluLuku_(s.reps); }).join('-'),
      kirjaus.note
    ];
  });

  // Tyhjennä vanha sisältö otsikkorivin alta
  if (nakyma.getLastRow() > 1) {
    nakyma.getRange(2, 1, nakyma.getLastRow() - 1, NAKYMA_HEADERS.length).clearContent();
  }

  if (rivit.length) {
    nakyma.getRange(2, 1, rivit.length, NAKYMA_HEADERS.length).setValues(rivit);
  }
}

/** 2026-07-26 -> 26.7.2026 */
function muotoilePvm_(iso) {
  const osat = String(iso).split('-');
  if (osat.length !== 3) return String(iso);
  return Number(osat[2]) + '.' + Number(osat[1]) + '.' + osat[0];
}

/** 12.5 -> "12,5", 10 -> "10", tyhjä -> "" */
function muotoiluLuku_(arvo) {
  if (arvo === null || arvo === undefined || arvo === '') return '';
  return String(arvo).replace('.', ',');
}

// ═══════════════════════════════════════════════════════════════════════
//   6. APUFUNKTIOT KEHITYKSEEN
// ═══════════════════════════════════════════════════════════════════════

/** Aja editorista: tulostaa lokiin sovelluksen tarvitseman asetusrivin. */
function naytaAsetukset() {
  Logger.log('SHEET_ID: ' + SHEET_ID);
  Logger.log('API_TOKEN: ' + API_TOKEN);
  Logger.log('Web App URL saat Deploy-napista → Manage deployments');
}

/** Aja editorista: arpoo uuden tokenin, jonka voit kopioida API_TOKENiin. */
function arvoToken() {
  const merkit = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 40; i++) {
    token += merkit.charAt(Math.floor(Math.random() * merkit.length));
  }
  Logger.log('Uusi token: ' + token);
  return token;
}

/** Aja editorista: kokoaa Näkymä-välilehden uudelleen. */
function paivitaNakyma() {
  rebuildNakyma_(SpreadsheetApp.openById(SHEET_ID));
}
