# Treenitilastointi

PWA treenitulosten kirjaamiseen Android-puhelimella. Data tallentuu omaan
Google Sheets -taulukkoon. Ei omaa palvelinta, ei tilejä, ei seurantaa.

**Sovellus: https://tkoljonen-wq.github.io/treenitilastointi/**

- Suunnittelu ja tietomalli: [SUUNNITELMA.md](SUUNNITELMA.md)
- Taustapalvelun käyttöönotto: [KAYTTOONOTTO.md](KAYTTOONOTTO.md)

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

Muokkaus säilyttää kirjauksen tunnisteen, joten taulukossa olevat rivit
kirjoitetaan uusiksi samaan kohtaan — kaksoiskappaleita ei synny. Poisto
poistaa rivit myös Google Sheetsistä.

Molemmat toimivat myös ilman verkkoa: muutos näkyy sovelluksessa heti ja
siirtyy taulukkoon kun yhteys palaa.

## Offline

Kirjaukset tallentuvat aina ensin puhelimeen ja lähtevät Sheetsiin heti
kun verkko on käytettävissä. Yläpalkin merkki kertoo tilan:

| Merkki | Tarkoitus |
|--------|-----------|
| `✓` | Kaikki synkronoitu |
| `⏳ n` | n kirjausta odottaa lähetystä |
| `⚠` | Synkronointi epäonnistui, yritetään uudelleen |
| `⚙` | Yhteyttä ei ole vielä määritetty |

Jokaisella kirjauksella on oma tunniste, ja palvelin ohittaa jo tallennetut
— uudelleenlähetys ei tuota kaksoiskappaleita.

## Asennus puhelimeen

Avaa GitHub Pages -osoite Chromella Androidilla → valikko →
**Lisää aloitusnäyttöön**. Sovellus käynnistyy tämän jälkeen omana
ikkunanaan ilman selaimen osoitepalkkia.

## Yhteyden määritys puhelimessa

Asetukset (⚙) → syötä Apps Script Web App -osoite ja token → **Testaa
yhteys** → **Tallenna**.

Arvot tallentuvat vain tähän puhelimeen. Näin oman taulukon voi ottaa
käyttöön koskematta sovelluksen koodiin.

## Julkaisu GitHub Pagesiin

```bash
git init && git add . && git commit -m "Treenitilastointi" && git branch -M main
```

Luo repo GitHubissa, työnnä sisältö sinne ja ota **Settings → Pages →
Deploy from a branch → main / (root)** käyttöön.

Kaikki polut ovat suhteellisia, joten sovellus toimii sellaisenaan
alihakemistossa `käyttäjä.github.io/repo/`.

> Jos repo on julkinen, [`config.js`](config.js)-tiedostoon kirjoitetut
> arvot ovat kenen tahansa luettavissa. Selaimessa ajettavaan sovellukseen
> ei voi piilottaa salaisuutta. Jätä siis kenttä `API_TOKEN` tyhjäksi ja
> syötä arvot sovelluksen asetusnäkymässä.

## Kehitys

```bash
python -m http.server 8765
```

Avaa `http://localhost:8765`. Service worker käyttää network first
-strategiaa, joten muutokset näkyvät ilman välimuistin tyhjennystä.

## Tiedostot

| Tiedosto | Sisältö |
|----------|---------|
| `index.html` | Näkymät |
| `app.js` | Syöttövirta ja käyttöliittymälogiikka |
| `store.js` | IndexedDB, asetukset, synkronointijono |
| `sheets.js` | Apps Script -rajapinnan kutsut |
| `config.js` | **Palvelinosoite ja oletusasetukset** |
| `style.css` | Tyylit |
| `sw.js` | Service worker, network first |
| `manifest.json` | PWA-manifesti |
| `icons/` | SVG-ikonit (192, 512, maskable) |
| `apps-script/Code.gs` | Google Apps Script -taustapalvelu |
