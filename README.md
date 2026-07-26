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

Jokaisella kirjauksella on oma tunniste. Palvelin kirjoittaa saman
tunnisteen rivit uusiksi, joten uudelleenlähetys ei tuota
kaksoiskappaleita, ja tuntemattoman tunnisteen poisto ohitetaan.

## Asennus puhelimeen

Avaa https://tkoljonen-wq.github.io/treenitilastointi/ Chromella
Androidilla → valikko (⋮) → **Lisää aloitusnäyttöön**. Sovellus
käynnistyy tämän jälkeen omana ikkunanaan ilman selaimen osoitepalkkia.

Palvelinosoite ja token ovat [`config.js`](config.js)-tiedostossa, joten
sovellus toimii heti eikä asetuksiin tarvitse koskea.

## Yhteyden vaihtaminen toiseen taulukkoon

Asetukset (⚙) → syötä Apps Script Web App -osoite ja token → **Testaa
yhteys** → **Tallenna**.

Näin annetut arvot tallentuvat vain kyseiseen puhelimeen ja ohittavat
`config.js`-tiedoston arvot. Toinen käyttäjä voi siis ottaa oman
taulukkonsa käyttöön koskematta koodiin.

## Julkaisu

Sovellus on julkaistu GitHub Pagesista `main`-haaran juuresta. Muutokset
menevät tuotantoon pushilla:

```bash
git push
```

Kaikki polut ovat suhteellisia, joten sovellus toimii alihakemistossa
`käyttäjä.github.io/repo/` sellaisenaan.

> **Repo on julkinen ja token on koodissa.** Tämä oli tietoinen valinta
> käytön helppouden vuoksi: kukaan ei joudu syöttämään mitään asetuksia.
> Hinta on, että kuka tahansa `config.js`-tiedoston löytävä voi lukea,
> muokata ja poistaa taulukon rivejä. Selaimessa ajettavaan sovellukseen
> ei voi piilottaa salaisuutta, joten vaihtoehdot ovat token koodissa tai
> token syötettynä puhelimessa.
>
> Tokenin vaihto, jos linja muuttuu:
> 1. Aja `arvoToken` Apps Script -editorissa
> 2. Päivitä `API_TOKEN` [`apps-script/Code.gs`](apps-script/Code.gs) ja
>    julkaise uusi versio — vanha token lakkaa toimimasta heti
> 3. Tyhjennä `API_TOKEN` [`config.js`](config.js), committaa ja pushaa
> 4. Syötä uusi token puhelimessa asetuksista
>
> Pelkkä tokenin poistaminen GitHubista ei riitä — arvo jää git-historiaan.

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
