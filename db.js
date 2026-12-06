/**
 * Tallennus: Firebase Firestore + Google-kirjautuminen.
 *
 * Firestoren oma offline-välimuisti (IndexedDB) hoitaa sen, mitä aiemmin
 * tehtiin itse: kirjaus näkyy heti, ja kirjoitus lähtee palvelimelle kun
 * verkko palaa — myös jos sovellus suljetaan välillä.
 *
 * Rakenne. Jokaisella käyttäjällä on omat tietonsa, joita toinen ei näe:
 *   users/{uid}/entries/{id}     date, time, exercise, note, sets[], updatedAt
 *   users/{uid}/exercises/{id}   name, muscle, type, aliases, order, active
 *   users/{uid}/programs/{id}    name, active, startDate, imported, program
 *
 * Ohjelmasta tehdyissä kirjauksissa on lisäksi program (ohjelman ID) ja
 * session (harjoituksen tunnus). Ohjelman normalisoitu muoto: ohjelma.js.
 *
 * Sallitut tilit ovat vain Firestoren säännöissä (firestore.rules), eivät
 * tässä julkisessa koodissa. Muu tili saa lukiessaan permission-denied-
 * virheen, jolloin sovellus kirjaa sen ulos (ks. app.js).
 */

const Db = (function () {

  const SDK = 'https://www.gstatic.com/firebasejs/13.1.0/';

  /** Uuden käyttäjän liikelista. Tunniste on nimestä johdettu, joten kahden
      laitteen yhtäaikainen alustus ei tee tuplia. */
  const OLETUSLIIKKEET = [
    // nimi,                       lihasryhmä,   tyyppi,        aliakset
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

  let A = null;      // firebase-auth
  let F = null;      // firebase-firestore
  let auth = null;
  let db = null;
  let kayttaja = null;
  let peruutukset = [];

  // ─── Käynnistys ─────────────────────────────────────────────────────

  function alusta() {
    return Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js')
    ]).then(function (moduulit) {
      const appModuuli = moduulit[0];
      A = moduulit[1];
      F = moduulit[2];

      // Nimetty app: origin on jaettu muiden sovellusten kanssa, eikä
      // kirjautumistila saa sekoittua niihin.
      const app = appModuuli.initializeApp(window.TREENI_CONFIG.FIREBASE, 'treenitilastointi');
      auth = A.getAuth(app);

      try {
        db = F.initializeFirestore(app, {
          localCache: F.persistentLocalCache({
            tabManager: F.persistentMultipleTabManager()
          })
        });
      } catch (virhe) {
        console.warn('Offline-välimuisti ei käytössä', virhe);
        db = F.getFirestore(app);
      }
    });
  }

  // ─── Kirjautuminen ──────────────────────────────────────────────────

  /**
   * cb(kayttaja | null, virheviesti?). Kutsutaan heti käynnistyksessä
   * (myös offline-tilassa tallennetulla kirjautumisella) ja aina kun tila
   * muuttuu.
   */
  function kunKirjautuminenMuuttuu(cb) {
    A.onAuthStateChanged(auth, function (u) {
      lopetaKuuntelu();

      if (u && !u.emailVerified) {
        const viesti = 'Tilin ' + u.email + ' sähköpostia ei ole vahvistettu.';
        A.signOut(auth);
        kayttaja = null;
        cb(null, viesti);
        return;
      }

      kayttaja = u;
      cb(u ? { nimi: u.displayName, email: u.email } : null);
    });
  }

  /**
   * Google-kirjautuminen ponnahdusikkunalla. Jos ikkuna ei aukea
   * asennetussa sovelluksessa (Androidilla window.opener voi olla null),
   * kirjautuminen tehdään erillisellä sivulla, joka aukeaa Chromen
   * Custom Tabiin. Kirjautumistila jaetaan IndexedDB:n kautta, ja
   * onAuthStateChanged huomaa sen.
   */
  function kirjaudu() {
    const tarjoaja = new A.GoogleAuthProvider();
    tarjoaja.setCustomParameters({ prompt: 'select_account' });

    return A.signInWithPopup(auth, tarjoaja).catch(function (virhe) {
      if (virhe.code === 'auth/popup-closed-by-user' ||
          virhe.code === 'auth/cancelled-popup-request') {
        return;
      }
      if (onAndroidStandalone() && (
          virhe.code === 'auth/popup-blocked' ||
          virhe.code === 'auth/operation-not-supported-in-this-environment' ||
          virhe.code === 'auth/internal-error')) {
        window.open('login.html', '_blank');
        return;
      }
      throw virhe;
    });
  }

  function onAndroidStandalone() {
    return /Android/i.test(navigator.userAgent) &&
      window.matchMedia('(display-mode: standalone)').matches;
  }

  function kirjauduUlos() {
    lopetaKuuntelu();
    return A.signOut(auth);
  }

  // ─── Kuuntelu ───────────────────────────────────────────────────────

  function kokoelma(nimi) {
    return F.collection(db, 'users', kayttaja.uid, nimi);
  }

  function dokumentti(nimi, id) {
    return F.doc(db, 'users', kayttaja.uid, nimi, id);
  }

  /**
   * Kuuntelee käyttäjän kirjauksia ja liikkeitä. cb saa aina koko tilan:
   * { kirjaukset, liikkeet, ohjelmat, odottaa, valimuistista }.
   *   odottaa       — kirjoituksia, joita palvelin ei ole vielä vahvistanut
   *   valimuistista — tieto tulee puhelimen välimuistista (ei yhteyttä)
   */
  function kuuntele(cb, virheCb) {
    lopetaKuuntelu();

    const tila = {
      kirjaukset: [], liikkeet: [], ohjelmat: [],
      odottaaK: false, odottaaL: false, odottaaO: false,
      valimuistiK: true, valimuistiL: true, valimuistiO: true,
      alustettu: false
    };

    function laheta() {
      cb({
        kirjaukset: tila.kirjaukset,
        liikkeet: tila.liikkeet,
        ohjelmat: tila.ohjelmat,
        odottaa: tila.odottaaK || tila.odottaaL || tila.odottaaO,
        valimuistista: tila.valimuistiK || tila.valimuistiL || tila.valimuistiO
      });
    }

    const asetukset = { includeMetadataChanges: true };

    peruutukset.push(F.onSnapshot(kokoelma('entries'), asetukset, function (snap) {
      tila.kirjaukset = snap.docs.map(function (d) {
        const data = d.data();
        return {
          id: d.id,
          date: data.date,
          time: data.time || '',
          exercise: data.exercise,
          note: data.note || '',
          sets: data.sets || [],
          program: data.program || null,
          session: data.session || null,
          synced: !d.metadata.hasPendingWrites
        };
      }).sort(uusinEnsin);
      tila.odottaaK = snap.metadata.hasPendingWrites;
      tila.valimuistiK = snap.metadata.fromCache;
      laheta();
    }, virheCb));

    peruutukset.push(F.onSnapshot(kokoelma('exercises'), asetukset, function (snap) {
      // Uusi käyttäjä: oletusliikkeet luodaan vasta kun palvelin on
      // vahvistanut listan tyhjäksi — välimuistin tyhjyys ei kerro mitään.
      if (snap.empty && !snap.metadata.fromCache && !tila.alustettu) {
        tila.alustettu = true;
        luoOletusliikkeet();
        return;
      }

      tila.liikkeet = snap.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data());
      })
        .filter(function (liike) { return liike.active !== false; })
        .sort(function (a, b) { return (a.order || 9999) - (b.order || 9999); });
      tila.odottaaL = snap.metadata.hasPendingWrites;
      tila.valimuistiL = snap.metadata.fromCache;
      laheta();
    }, virheCb));

    peruutukset.push(F.onSnapshot(kokoelma('programs'), asetukset, function (snap) {
      tila.ohjelmat = snap.docs.map(function (d) {
        const data = d.data();
        return {
          id: d.id,
          name: data.name,
          active: data.active === true,
          startDate: data.startDate || null,
          program: data.program
        };
      }).sort(function (a, b) { return a.name.localeCompare(b.name, 'fi'); });
      tila.odottaaO = snap.metadata.hasPendingWrites;
      tila.valimuistiO = snap.metadata.fromCache;
      laheta();
    }, virheCb));
  }

  function lopetaKuuntelu() {
    peruutukset.forEach(function (peruuta) { peruuta(); });
    peruutukset = [];
  }

  function uusinEnsin(a, b) {
    const avainA = a.date + ' ' + (a.time || '');
    const avainB = b.date + ' ' + (b.time || '');
    if (avainA === avainB) return 0;
    return avainA < avainB ? 1 : -1;
  }

  // ─── Kirjoitus ──────────────────────────────────────────────────────

  /**
   * Kirjoituksia ei odoteta: offline-tilassa lupaus ratkeaa vasta kun
   * palvelin vahvistaa. Muutos näkyy silti heti kuuntelijassa.
   */
  function laukaise(lupaus) {
    lupaus.catch(function (virhe) {
      window.dispatchEvent(new CustomEvent('db-virhe', { detail: virhe }));
    });
  }

  function tallennaKirjaus(kirjaus) {
    const data = {
      date: kirjaus.date,
      time: kirjaus.time || '',
      exercise: kirjaus.exercise,
      note: kirjaus.note || '',
      sets: kirjaus.sets.map(function (s) {
        return { set: s.set, weight: s.weight === undefined ? null : s.weight, reps: s.reps };
      }),
      updatedAt: F.serverTimestamp()
    };
    if (kirjaus.program && kirjaus.session) {
      data.program = kirjaus.program;
      data.session = kirjaus.session;
    }
    laukaise(F.setDoc(dokumentti('entries', kirjaus.id), data));
  }

  function poistaKirjaus(id) {
    laukaise(F.deleteDoc(dokumentti('entries', id)));
  }

  /** Liikkeen tunniste nimestä: 'Suorin jaloin maastaveto' → 'suorin-jaloin-maastaveto' */
  function liikeId(nimi) {
    return String(nimi).trim().toLowerCase()
      .replace(/[^a-z0-9åäö]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'liike';
  }

  function lisaaLiike(liike) {
    laukaise(F.setDoc(dokumentti('exercises', liikeId(liike.name)), {
      name: liike.name,
      muscle: liike.muscle || '',
      type: liike.type || 'paino',
      aliases: liike.aliases || '',
      order: liike.order || 9999,
      active: true
    }));
  }

  function luoOletusliikkeet() {
    const era = F.writeBatch(db);
    OLETUSLIIKKEET.forEach(function (rivi, i) {
      era.set(dokumentti('exercises', liikeId(rivi[0])), {
        name: rivi[0], muscle: rivi[1], type: rivi[2], aliases: rivi[3],
        order: i + 1, active: true
      });
    });
    laukaise(era.commit());
  }

  // ─── Ohjelmat ───────────────────────────────────────────────────────

  /** Tallentaa uuden ohjelman (ei aktiivinen). Palauttaa ID:n heti. */
  function lisaaOhjelma(ohjelma) {
    const viite = F.doc(kokoelma('programs'));
    laukaise(F.setDoc(viite, {
      name: ohjelma.nimi,
      active: false,
      startDate: null,
      imported: F.serverTimestamp(),
      program: ohjelma
    }));
    return viite.id;
  }

  /** Muokattu ohjelma: aktiivisuus ja aloituspäivä säilyvät. */
  function paivitaOhjelma(id, ohjelma) {
    laukaise(F.updateDoc(dokumentti('programs', id), {
      name: ohjelma.nimi,
      program: ohjelma
    }));
  }

  /**
   * Aktivoi ohjelman ja poistaa muiden aktiivisuuden samassa erässä, jotta
   * aktiivisia ei ole koskaan kahta. id = null lopettaa aktiivisen ohjelman.
   */
  function aktivoiOhjelma(id, aloitus, ohjelmat) {
    const era = F.writeBatch(db);
    ohjelmat.forEach(function (o) {
      if (o.id === id) {
        era.update(dokumentti('programs', o.id), { active: true, startDate: aloitus });
      } else if (o.active) {
        era.update(dokumentti('programs', o.id), { active: false });
      }
    });
    laukaise(era.commit());
  }

  /** Kirjaukset säilyvät: niiden program-kenttä jää viittaamaan poistettuun. */
  function poistaOhjelma(id) {
    laukaise(F.deleteDoc(dokumentti('programs', id)));
  }

  return {
    alusta: alusta,
    kunKirjautuminenMuuttuu: kunKirjautuminenMuuttuu,
    kirjaudu: kirjaudu,
    kirjauduUlos: kirjauduUlos,
    kuuntele: kuuntele,
    tallennaKirjaus: tallennaKirjaus,
    poistaKirjaus: poistaKirjaus,
    lisaaLiike: lisaaLiike,
    lisaaOhjelma: lisaaOhjelma,
    paivitaOhjelma: paivitaOhjelma,
    aktivoiOhjelma: aktivoiOhjelma,
    poistaOhjelma: poistaOhjelma
  };
})();
