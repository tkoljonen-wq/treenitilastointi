# Treenitilastointi

PWA treenitulosten kirjaamiseen puhelimella (Android ja iPhone). Data on
Firebase Firestoressa (europe-north1), ja kirjautuminen tehdään Google-tilillä.
Sovellusta voi käyttää kaksi sallittua tiliä, ja kummallakin on omat tietonsa.

**Sovellus: https://tkoljonen-wq.github.io/treenitilastointi/**

- Suunnittelu ja tietomalli: [SUUNNITELMA.md](SUUNNITELMA.md)
- Firebase-projekti ja käyttöoikeudet: [KAYTTOONOTTO.md](KAYTTOONOTTO.md)

---

## Käyttö lyhyesti

1. **+ Lisää liike** → valitse liike valikosta (haku tunnistaa myös
   lyhenteet, esim. `sjmv`)
2. Sovellus näyttää heti **edellisen kerran** sarjat, painot ja toistot
3. Valitse **sarjojen määrä** → **painot** → **toistot**
4. **Tallenna**

Kentät esitäytetään edellisen kerran arvoilla, joten yleensä riittää
muuttaa yhtä lukua. `Kopioi edellinen sellaisenaan` täyttää kaiken kerralla.

Treenin ajankohta on oletuksena nykyhetki ja muokattavissa etusivun
yläreunasta. Kehonpainoliikkeiltä painovaihe ohitetaan kokonaan.

## Muokkaus ja poisto

Etusivun kirjauslistassa:

- **Napauta riviä** → kirjaus avautuu muokattavaksi. Kaikki vaiheet ovat
  heti auki ja täytettyinä. Voit muuttaa sarjojen määrää, painoja,
  toistoja, muistiinpanoa sekä kirjauksen omaa päivämäärää ja kellonaikaa.
- **Roskakori 🗑** → poistaa kirjauksen varmistuksen jälkeen.

Muokkaus säilyttää kirjauksen tunnisteen, joten tietokannassa oleva
kirjaus kirjoitetaan uusiksi eikä kaksoiskappaleita synny.

Molemmat toimivat myös ilman verkkoa: muutos näkyy sovelluksessa heti ja
siirtyy tietokantaan kun yhteys palaa.

## Treeniohjelmat

Asetukset (⚙) → **Treeniohjelmat**:

- **Kopioi kehote** → anna tekoälylle lähtötietojen kanssa → **Tuo ohjelma**
  (liitä vastaus). Muoto: [OHJELMAFORMAATTI.md](OHJELMAFORMAATTI.md)
- tai **Luo ohjelma itse**; ohjelmaa voi muokata myöhemmin
- **Aktivoi** aloituspäivällä

Aktiivinen ohjelma näkyy etusivulla: seuraava harjoitus kierrossa
(A → B → A …) päätellään kirjauksista. **Aloita harjoitus** avaa liikkeet
tarkistuslistana; liikkeen kentät esitäytetään ohjelman tavoitteesta ja
edellisestä kerrasta (esim. `ed+2,5`). Kirjataan aina toteutunut.
`75 %` lasketaan kiloiksi 1RM-arviosta (Epley, paras viidestä viimeisimmästä
kerrasta, sarjat enintään 12 toistoa; pyöristys `PROSENTTI_PYORISTYS`). RPE näkyy
tekstinä, ja paino esitäytetään edellisestä kerrasta.

Logiikan testit: `node --test testit/ohjelma.test.js`

## Offline

Firestoren oma välimuisti tallentaa kirjaukset puhelimeen, ja ne lähtevät
palvelimelle heti kun verkko on käytettävissä, myös jos sovellus suljetaan
välillä. Yläpalkin merkki kertoo tilan:

| Merkki | Tarkoitus |
|--------|-----------|
| `✓` | Kaikki tallessa palvelimella |
| `⏳ n` | n kirjausta odottaa lähetystä |
| `○ offline` | Ei yhteyttä, näytetään puhelimen välimuisti |
| `⚠` | Tietojen haku epäonnistui |

Ensimmäinen käynnistys ja kirjautuminen vaativat verkon. Sen jälkeen
sovellus käynnistyy myös ilman verkkoa.

## Vienti

Asetukset (⚙) → **Lataa CSV**: kaikki kirjaukset Exceliin, yksi rivi per
sarja (puolipiste-erotin, desimaalipilkku).

## Asennus puhelimeen

- **Android:** avaa https://tkoljonen-wq.github.io/treenitilastointi/
  Chromella → valikko (⋮) → **Lisää aloitusnäyttöön**.
- **iPhone:** avaa osoite Safarilla → Jaa → **Lisää Koti-valikkoon**.

Kirjaudu Google-tilillä. Kirjautuminen säilyy, eikä sitä tarvitse toistaa.
Uudelle käyttäjälle luodaan valmis liikelista ensimmäisellä kirjautumisella.

## Julkaisu

Sovellus on julkaistu GitHub Pagesista `main`-haaran juuresta. Muutokset
menevät tuotantoon pushilla:

```bash
git push
```

Kaikki polut ovat suhteellisia, joten sovellus toimii alihakemistossa
`käyttäjä.github.io/repo/` sellaisenaan.

Firebase-asetukset [`config.js`](config.js)-tiedostossa saavat olla
julkisia: ne tunnistavat projektin mutta eivät anna pääsyä dataan. Pääsy
ratkaistaan Firestoren säännöissä (`firestore.rules`, vain paikallisesti;
pohja [`firestore.rules.example`](firestore.rules.example)).

Sääntöjen julkaisu:

```bash
firebase deploy --only firestore:rules
```

## Kehitys

```bash
python -m http.server 8765
```

Avaa `http://localhost:8765` (Google-kirjautuminen toimii localhostissa
ja osoitteessa 127.0.0.1). Service worker käyttää network first
-strategiaa, joten muutokset näkyvät ilman välimuistin tyhjennystä.

## Tiedostot

| Tiedosto | Sisältö |
|----------|---------|
| `index.html` | Näkymät |
| `app.js` | Syöttövirta ja käyttöliittymälogiikka |
| `db.js` | Firestore ja Google-kirjautuminen |
| `ohjelma.js` | Treeniohjelmien logiikka (jäsennys, kierto, esitäyttö) |
| `testit/` | `ohjelma.js`:n yksikkötestit |
| `login.html` | Kirjautumisen varareitti asennetulle Android-sovellukselle |
| `config.js` | **Firebase-asetukset ja oletusasetukset** |
| `style.css` | Tyylit |
| `sw.js` | Service worker, network first |
| `manifest.json` | PWA-manifesti |
| `icons/` | SVG-ikonit (192, 512, maskable) |
| `firestore.rules.example` | Käyttöoikeuksien pohja; oikea `firestore.rules` vain paikallisesti |
| `firebase.json`, `.firebaserc` | Firebase CLI:n asetukset |
