/**
 * Treenitilastointi — asetukset
 */

window.TREENI_CONFIG = {

  // ─────────────────────────────────────────────────────────────────
  //  1) Firebase-projekti
  //
  //  Nämä arvot saa olla julkisessa repossa: ne tunnistavat projektin,
  //  mutta eivät anna pääsyä dataan. Pääsy ratkaistaan Firestoren
  //  säännöissä (firestore.rules), ja API-avain on rajattu sovelluksen
  //  osoitteeseen.
  // ─────────────────────────────────────────────────────────────────
  FIREBASE: {
    apiKey: 'AIzaSyCNtbLJLkkDI9sskqzVDcV75wvtHPLj14M',
    authDomain: 'treenitilastointi.firebaseapp.com',
    projectId: 'treenitilastointi',
    storageBucket: 'treenitilastointi.firebasestorage.app',
    messagingSenderId: '123287676066',
    appId: '1:123287676066:web:eede8ea5f6c360febe63fb'
  },

  // ─────────────────────────────────────────────────────────────────
  //  2) Syötön oletusarvot
  // ─────────────────────────────────────────────────────────────────

  /** Painonapin askel kilogrammoina. */
  PAINO_ASKEL: 0.5,

  /** Ohjelman prosenttipainon (75 % 1RM:stä) pyöristys kiloina. */
  PROSENTTI_PYORISTYS: 2.5,

  /** Sarjamäärän pikavalinnat syöttönäkymässä. */
  SARJA_PIKAVALINNAT: [1, 2, 3, 4, 5, 6],

  /** Montako edellistä treenikertaa liikkeen historiassa näytetään. */
  HISTORIA_NAYTETAAN: 3
};
