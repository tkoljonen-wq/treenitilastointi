// Ajo: node --test testit/ohjelma.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Ohjelma = require('../ohjelma.js');

const ESIMERKKI = {
  formaatti: 'treeniohjelma/1',
  nimi: 'Perusvoima 8 vk',
  kesto_viikkoja: 8,
  rytmi: 'kierto',
  harjoitukset: [
    { tunnus: 'A', nimi: 'Jalat', liikkeet: [
      { liike: 'Kyykky', sarjoja: 4, toistot: '8-10', paino: 'ed+2,5', lepo_s: 150 },
      { liike: 'Deadlift', aliakset: ['mv'], sarjoja: 3, toistot: '5', paino: '80' }
    ] },
    { tunnus: 'B', nimi: 'Ylä', liikkeet: [
      { liike: 'Punnerrukset', sarjoja: 3, toistot: 'max', paino: 'kehonpaino' },
      { liike: 'Hauiskääntö', sarjat: [{ paino: '10', toistot: '12' }, { paino: '12,5', toistot: '10' }] }
    ] }
  ]
};

const LIIKKEET = [
  { name: 'Kyykky', aliases: '' },
  { name: 'Maastaveto', aliases: 'mv' },
  { name: 'Punnerrukset', aliases: '' },
  { name: 'Hauiskääntö', aliases: '' },
  { name: 'Suorin jaloin maastaveto', aliases: 'sjmv' }
];

test('painomerkinnät', () => {
  const t = Ohjelma.tulkitsePaino;
  assert.deepEqual(t('60'), { laji: 'kg', arvo: 60 });
  assert.deepEqual(t('12,5 kg'), { laji: 'kg', arvo: 12.5 });
  assert.deepEqual(t('ed+2,5'), { laji: 'ed', arvo: 2.5 });
  assert.deepEqual(t('ed - 5'), { laji: 'ed', arvo: -5 });
  assert.deepEqual(t('75 %'), { laji: 'pros', arvo: 75 });
  assert.deepEqual(t('RPE 8'), { laji: 'rpe', arvo: 8 });
  assert.deepEqual(t('kehonpaino'), { laji: 'kehonpaino' });
  assert.deepEqual(t(''), { laji: 'edellinen' });
  assert.deepEqual(t('raskas'), { laji: 'tuntematon' });
  assert.equal(Ohjelma.kuvaaPaino('ed-5'), 'edellinen − 5 kg');
});

test('toistot', () => {
  assert.deepEqual(Ohjelma.tulkitseToistot('10'), { min: 10, max: 10 });
  assert.deepEqual(Ohjelma.tulkitseToistot('8–10'), { min: 8, max: 10 });
  assert.deepEqual(Ohjelma.tulkitseToistot('max'), { maksimi: true });
  assert.equal(Ohjelma.tulkitseToistot('paljon'), null);
});

test('jäsennys normalisoi ja sietää koodilohkon ympärillä', () => {
  const teksti = 'Tässä ohjelma:\n```json\n' + JSON.stringify(ESIMERKKI) + '\n```\nOnnea!';
  const r = Ohjelma.jasenna(teksti);
  assert.deepEqual(r.virheet, []);
  assert.equal(r.ohjelma.harjoitukset.length, 2);
  const kyykky = r.ohjelma.harjoitukset[0].liikkeet[0];
  assert.equal(kyykky.sarjat.length, 4);
  assert.deepEqual(kyykky.sarjat[0], { paino: 'ed+2,5', toistot: '8-10' });
  assert.equal(kyykky.lepo_s, 150);
  assert.equal(r.ohjelma.harjoitukset[1].liikkeet[0].tyyppi, 'kehonpaino');
});

test('virheet estävät tuonnin', () => {
  assert.ok(Ohjelma.jasenna('').virheet.length);
  assert.match(Ohjelma.jasenna('{"formaatti":"x/2"}').virheet[0], /Tuntematon muoto/);
  assert.match(Ohjelma.jasenna('{ rikki').virheet[0], /JSON/);

  const tupla = JSON.parse(JSON.stringify(ESIMERKKI));
  tupla.harjoitukset[1].tunnus = 'a';
  const r = Ohjelma.jasenna(JSON.stringify(tupla));
  assert.equal(r.ohjelma, null);
  assert.match(r.virheet.join(), /kahdesti/);

  const eiToistoja = JSON.parse(JSON.stringify(ESIMERKKI));
  delete eiToistoja.harjoitukset[0].liikkeet[0].toistot;
  assert.match(Ohjelma.jasenna(JSON.stringify(eiToistoja)).virheet.join(), /toistot puuttuvat/);
});

test('varoitukset eivät estä tuontia', () => {
  const o = JSON.parse(JSON.stringify(ESIMERKKI));
  o.rytmi = 'viikko';
  o.harjoitukset[0].viikot = [1, 2];
  o.harjoitukset[0].liikkeet[0].paino = 'raskas';
  const r = Ohjelma.jasenna(JSON.stringify(o));
  assert.ok(r.ohjelma);
  assert.equal(r.varoitukset.length, 3);
});

test('liikenimien sovitus', () => {
  const s = (liike, aliakset) => Ohjelma.sovitaLiike({ liike, aliakset: aliakset || [] }, LIIKKEET);
  assert.equal(s('kyykky').name, 'Kyykky');
  assert.equal(s('MV').name, 'Maastaveto');
  assert.equal(s('Deadlift', ['mv']).name, 'Maastaveto');
  assert.equal(s('Suorin-jaloin maastaveto').name, 'Suorin jaloin maastaveto');
  assert.equal(s('Penkkipunnerrus'), null);
});

test('seuraava harjoitus ja keskeneräinen', () => {
  const ohjelma = Ohjelma.jasenna(JSON.stringify(ESIMERKKI)).ohjelma;
  const doc = { id: 'p1', startDate: '2026-12-01', program: ohjelma };

  let r = Ohjelma.seuraavaHarjoitus(doc, [], '2026-12-06');
  assert.equal(r.harjoitus.tunnus, 'A');
  assert.equal(r.viikko, 1);

  const k = (date, time, session, exercise, program) => ({ date, time, session, exercise, program: program || 'p1', sets: [] });

  // A tehty kokonaan eilen → B
  r = Ohjelma.seuraavaHarjoitus(doc, [k('2026-12-05', '10:00', 'A', 'Kyykky'), k('2026-12-05', '10:20', 'A', 'Deadlift')], '2026-12-06');
  assert.equal(r.harjoitus.tunnus, 'B');
  assert.equal(r.kesken, false);

  // B aloitettu tänään → jatketaan B:tä
  r = Ohjelma.seuraavaHarjoitus(doc, [k('2026-12-05', '10:00', 'A', 'Kyykky'), k('2026-12-06', '09:00', 'B', 'Punnerrukset')], '2026-12-06');
  assert.equal(r.harjoitus.tunnus, 'B');
  assert.equal(r.kesken, true);
  assert.ok(r.tehdyt.Punnerrukset);

  // B päätetty kesken tänään → seuraavaksi A
  r = Ohjelma.seuraavaHarjoitus(doc, [k('2026-12-06', '09:00', 'B', 'Punnerrukset')], '2026-12-06',
    { program: 'p1', tunnus: 'B', date: '2026-12-06' });
  assert.equal(r.harjoitus.tunnus, 'A');
  assert.equal(r.kesken, false);

  // B tehty kesken eilen → kierto jatkuu A:han
  r = Ohjelma.seuraavaHarjoitus(doc, [k('2026-12-05', '09:00', 'B', 'Punnerrukset')], '2026-12-06');
  assert.equal(r.harjoitus.tunnus, 'A');

  // Toisen ohjelman ja vapaat kirjaukset eivät vaikuta
  r = Ohjelma.seuraavaHarjoitus(doc, [k('2026-12-05', '09:00', 'A', 'Kyykky', 'muu'), { date: '2026-12-06', exercise: 'Kyykky', sets: [] }], '2026-12-06');
  assert.equal(r.harjoitus.tunnus, 'A');

  // Viikko
  assert.equal(Ohjelma.seuraavaHarjoitus(doc, [], '2026-12-15').viikko, 3);
});

test('esitäytön ehdotus', () => {
  const ohjelma = Ohjelma.jasenna(JSON.stringify(ESIMERKKI)).ohjelma;
  const kyykky = ohjelma.harjoitukset[0].liikkeet[0];
  const edellinen = { sets: [{ weight: 60, reps: 10 }, { weight: 60, reps: 9 }, { weight: 62.5, reps: 7 }] };

  const e = Ohjelma.ehdotus(kyykky, edellinen, false);
  assert.equal(e.sarjoja, 4);
  assert.deepEqual(e.painot, [62.5, 62.5, 65, 65]);   // ed+2,5, puuttuva sarja perii viimeisen
  assert.deepEqual(e.toistot, [10, 9, 8, 8]);         // välillä → edellinen, alle → alaraja

  const ilman = Ohjelma.ehdotus(kyykky, null, false);
  assert.deepEqual(ilman.painot, [null, null, null, null]);
  assert.deepEqual(ilman.toistot, [8, 8, 8, 8]);

  const hauis = ohjelma.harjoitukset[1].liikkeet[1];
  assert.deepEqual(Ohjelma.ehdotus(hauis, null, false).painot, [10, 12.5]);

  const punn = ohjelma.harjoitukset[1].liikkeet[0];
  const ep = Ohjelma.ehdotus(punn, { sets: [{ weight: null, reps: 20 }] }, true);
  assert.deepEqual(ep.painot, [null, null, null]);
  assert.deepEqual(ep.toistot, [20, 20, 20]);
});

test('tavoitteen kuvaus, tunnus ja kehote', () => {
  const ohjelma = Ohjelma.jasenna(JSON.stringify(ESIMERKKI)).ohjelma;
  assert.equal(Ohjelma.kuvaaTavoite(ohjelma.harjoitukset[0].liikkeet[0]), '4 × 8-10 @ ed+2,5');
  assert.equal(Ohjelma.kuvaaTavoite(ohjelma.harjoitukset[1].liikkeet[1]), '2 × 12/10 @ 10/12,5');
  assert.equal(Ohjelma.uusiTunnus(ohjelma.harjoitukset), 'C');
  assert.match(Ohjelma.luoKehote(LIIKKEET), /Kyykky, Maastaveto/);
  assert.deepEqual(Ohjelma.tarkistaMuokattu(ohjelma), []);
  assert.ok(Ohjelma.tarkistaMuokattu(Ohjelma.tyhjaOhjelma()).length);
});

test('1RM-arvio ja prosenttipainot', () => {
  const k = (date, sets) => ({ date, time: '10:00', exercise: 'Pystypunnerrus', sets });
  const historia = [
    k('2026-12-01', [{ weight: 40, reps: 8 }, { weight: 45, reps: 5 }]),   // 50,67 ja 52,5
    k('2026-11-20', [{ weight: 30, reps: 20 }]),                            // yli 12 → ohitetaan
    { date: '2026-12-02', exercise: 'Kyykky', sets: [{ weight: 100, reps: 5 }] }
  ];
  const a = Ohjelma.arvio1RM(historia, 'Pystypunnerrus');
  assert.equal(Math.round(a.arvo * 10) / 10, 52.5);
  assert.equal(a.paino, 45);
  assert.equal(Ohjelma.arvio1RM(historia, 'Maastaveto'), null);
  assert.equal(Ohjelma.arvio1RM([k('2026-12-01', [{ weight: 60, reps: 1 }])], 'Pystypunnerrus').arvo, 60);

  assert.equal(Ohjelma.prosenttiPaino(75, a, 2.5), 40);     // 39,4 → 40
  assert.equal(Ohjelma.prosenttiPaino(75, a, 1), 39);
  assert.equal(Ohjelma.prosenttiPaino(75, null, 2.5), null);

  const tavoite = { sarjat: [{ paino: '75 %', toistot: '8' }, { paino: '80 %', toistot: '6' }] };
  const e = Ohjelma.ehdotus(tavoite, { sets: [{ weight: 35, reps: 8 }] }, false, a, 2.5);
  assert.deepEqual(e.painot, [40, 42.5]);
  // Ilman arviota: edellisen kerran paino
  assert.deepEqual(Ohjelma.ehdotus(tavoite, { sets: [{ weight: 35, reps: 8 }] }, false, null).painot, [35, 35]);

  assert.equal(Ohjelma.kuvaaPaino('RPE 8'), 'RPE 8 (n. 2 toistoa varastoon)');
});
