/**
 * Treenitilastointi — asetukset
 *
 * ┌───────────────────────────────────────────────────────────────────┐
 * │  TÄSSÄ TIEDOSTOSSA VAIHDETAAN PALVELIMEN OSOITE.                  │
 * │  Muuta vain alla olevan APPS_SCRIPT_URL- ja API_TOKEN-rivin       │
 * │  arvot — muualle koodiin ei tarvitse koskea.                      │
 * └───────────────────────────────────────────────────────────────────┘
 */

window.TREENI_CONFIG = {

  // ─────────────────────────────────────────────────────────────────
  //  1) Apps Script Web App -osoite
  //
  //  Saat tämän Apps Script -editorista: Deploy → New deployment →
  //  Web app. Osoite näyttää tältä:
  //    https://script.google.com/macros/s/AKfycb.../exec
  //
  //  Kun sovellus siirretään varsinaiselle käyttäjälle, vaihda tähän
  //  hänen oman skriptinsä osoite. Vaihtoehtoisesti hän voi syöttää
  //  sen suoraan sovelluksen asetusnäkymässä puhelimella, jolloin
  //  tätä tiedostoa ei tarvitse muokata lainkaan.
  // ─────────────────────────────────────────────────────────────────
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbw7cic_XYv0bBZ3F3r2EDesCkc4Ca4Ga7iiUi-HbgdixSIBgqZH2ndd5Hi4-kdNT04FAA/exec',

  // ─────────────────────────────────────────────────────────────────
  //  2) Jaettu token
  //
  //  Sama arvo kuin Code.gs-tiedoston API_TOKEN.
  //
  //  HUOM: jos tämä repo on julkinen GitHubissa, tähän kirjoitettu
  //  osoite ja token ovat kenen tahansa luettavissa. Silloin jätä
  //  molemmat tyhjiksi ja syötä ne sovelluksen asetusnäkymässä —
  //  ne tallentuvat vain puhelimen omaan muistiin.
  // ─────────────────────────────────────────────────────────────────
  API_TOKEN: 'EjrB4hQ3NqHC0475Kj1pAXIGmylRidkuFyJcdD8I',

  // ─────────────────────────────────────────────────────────────────
  //  3) Syötön oletusarvot
  // ─────────────────────────────────────────────────────────────────

  /** Painonapin askel kilogrammoina. */
  PAINO_ASKEL: 0.5,

  /** Sarjamäärän pikavalinnat syöttönäkymässä. */
  SARJA_PIKAVALINNAT: [1, 2, 3, 4, 5, 6],

  /** Montako edellistä treenikertaa liikkeen historiassa näytetään. */
  HISTORIA_NAYTETAAN: 3
};
