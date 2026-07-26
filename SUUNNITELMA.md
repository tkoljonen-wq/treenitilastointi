# Treenitilastointi — suunnitelma

PWA-sovellus treenitulosten kirjaamiseen Android-puhelimella. Data tallentuu
käyttäjän omaan Google Sheets -taulukkoon. Sovellus ajetaan GitHub Pagesilta.

Lähtökohtana kuvakaappaus olemassa olevasta käsin täytetystä taulukosta
(`WhatsApp Image 2026-07-26 at 14.40.33.jpeg`).

---

## 1. Arkkitehtuuri

```
Android-puhelin                GitHub Pages              Google-tili
┌──────────────────┐          ┌─────────────┐          ┌──────────────────┐
│ PWA (standalone) │──HTTPS──▶│ staattiset  │          │ Apps Script      │
│  IndexedDB-cache │          │ tiedostot   │          │ Web App (API)    │
│  offline-jono    │──────────────POST/GET──────────────▶ Google Sheets   │
└──────────────────┘                                    └──────────────────┘
```

Ei omaa palvelinta, ei tietokantaa, ei kolmatta osapuolta. Data on vain
käyttäjän omassa Google Sheetsissä ja puhelimen paikallisessa välimuistissa.

**Valittu ratkaisu:** Apps Script Web App -endpoint + normalisoitu loki,
jonka päälle erillinen näkymävälilehti kaavoilla.

---

## 2. Tietomalli (Google Sheets)

### Välilehti `Loki` — yksi rivi per sarja

| Sarake | Selite |
|--------|--------|
| ID | UUID, ryhmittää saman treenikerran saman liikkeen sarjat |
| Pvm | ISO-muodossa `2026-07-26` |
| Aika | `14:40` |
| Liike | Liikkeen nimi (viittaa `Liikkeet`-välilehteen) |
| Sarja | Sarjan järjestysnumero, 1..n |
| Paino | Numero, kg (tyhjä kehonpainoliikkeillä) |
| Toistot | Kokonaisluku |
| Muistiinpano | Vapaa teksti, valinnainen |

Esimerkki:

| ID | Pvm | Aika | Liike | Sarja | Paino | Toistot | Muistiinpano |
|----|-----|------|-------|-------|-------|---------|--------------|
| a1b2… | 2026-07-26 | 14:40 | Kyykky | 1 | 10 | 10 | |
| a1b2… | 2026-07-26 | 14:40 | Kyykky | 2 | 12,5 | 10 | |
| a1b2… | 2026-07-26 | 14:40 | Kyykky | 3 | 15 | 10 | |
| a1b2… | 2026-07-26 | 14:40 | Kyykky | 4 | 17,5 | 10 | |

Rivi per sarja tekee analytiikasta (kokonaisvolyymi, ennätykset,
kehityskäyrät) suoraviivaista.

### Välilehti `Liikkeet` — liikevalikoiman lähde

| Sarake | Selite |
|--------|--------|
| Liike | Nimi, uniikki |
| Lihasryhmä | Valinnainen, ryhmittelyyn valikossa |
| Tyyppi | `paino` tai `kehonpaino` |
| Aliakset | Hakusanoja, esim. `sjmv` löytää suorin jaloin maastavedon |
| Järjestys | Näyttöjärjestys valikossa |
| Aktiivinen | `KYLLÄ` / `EI` — piilottaa vanhat liikkeet historiaa rikkomatta |

`Tyyppi = kehonpaino` ohittaa painonsyöttövaiheen kokonaan (kuvassa
Punnerruksilla ei ole painoja).

Esiladattavat liikkeet kuvan perusteella:

| Liike | Tyyppi |
|-------|--------|
| Kyykky | paino |
| Pystypunnerrus | paino |
| Maastaveto | paino |
| Punnerrukset | kehonpaino |
| Pohkeet | paino |
| Kulmasoutu | paino |
| Lantionnosto | paino |
| Suorin jaloin maastaveto | paino |
| Hauiskääntö | paino |

Kuvan lyhenne "Sjmv" = suorin jaloin maastaveto. Valikossa käytetään koko
nimeä; haku löytää sen myös lyhenteellä.

### Välilehti `Näkymä`

Skripti kokoaa `Loki`-datan kuvan mukaiseen ihmisluettavaan muotoon
treenikerroittain, uusin ylimpänä:

```
26.7.2026 | 14:40 | Kyykky | 10-12,5-15-17,5 | 10-10-10-10
```

Koonti tehdään skriptillä eikä taulukkokaavoilla: ryhmittely treenikerran
tunnisteen mukaan ja arvojen yhdistäminen viivalla menisi kaavoina
hauraaksi. Näkymä päivittyy automaattisesti jokaisen tallennuksen
yhteydessä.

---

## 3. Yhteys Sheetsiin — Apps Script Web App

Sovellus puhuu yhdelle endpointille. Skripti ajetaan omistajan oikeuksilla,
joten taulukkoa ei tarvitse jakaa julkisesti.

| Kutsu | Tarkoitus |
|-------|-----------|
| `GET ?action=bootstrap` | Liikelista + lokihistoria (esim. 12 kk) käynnistyksessä |
| `POST {action:"save"}` | Yhden liikkeen sarjat yhdellä kertaa |
| `POST {action:"addExercise"}` | Uusi liike `Liikkeet`-välilehdelle |

**Suojaus:** pitkä satunnainen token jokaisessa pyynnössä, jotta pelkän
URL:n arvaaminen ei riitä.

Osoite ja token voidaan antaa kahdella tavalla:

1. **Sovelluksen asetusnäkymässä** — arvot tallentuvat vain puhelimen
   muistiin. Tämä on ainoa tapa pitää ne poissa julkisesta reposta, ja se
   antaa varsinaisen käyttäjän ottaa oman taulukkonsa käyttöön koskematta
   koodiin.
2. **`config.js`-tiedostossa** — kätevää kehitysvaiheessa. Huomaa, että
   GitHub Pages tarjoilee tiedoston sellaisenaan, joten julkisessa repossa
   arvot ovat kenen tahansa luettavissa. Salaisuutta ei voi piilottaa
   selaimessa ajettavaan sovellukseen.

**Idempotenssi:** jokaisella kirjauksella UUID; skripti ohittaa jo
tunnetun ID:n, joten offline-jonon uudelleenlähetys ei tuota duplikaatteja.

---

## 4. Käyttöliittymä ja syöttövirta

```
Etusivu                    Liikevalinta            Edellinen kerta
┌─────────────┐            ┌─────────────┐         ┌──────────────────┐
│ 26.7. 14:40 │            │ [haku...]   │         │ Ed. 12.7.        │
│  ✎ muokkaa  │  ──────▶   │ ★ Kyykky    │ ──────▶ │ 4 sarjaa         │
│             │            │ ★ Maastaveto│         │ 10×10  12,5×10   │
│ Tänään:     │            │ ─────────── │         │ 15×10  17,5×10   │
│ • Kyykky 4  │            │ Hauiskääntö │         │                  │
│             │            │ Kulmasoutu  │         │ [Kopioi edellinen]│
│ [+ Lisää]   │            │ [+ Uusi]    │         │ [Syötä uudet]    │
└─────────────┘            └─────────────┘         └──────────────────┘
        │                                                   │
        │          Sarjat            Painot           Toistot
        │       ┌───────────┐    ┌────────────┐   ┌────────────┐
        └──────▶│ 1 2 3 [4] │───▶│ 1. [10   ] │──▶│ 1. [10]    │──▶ Yhteenveto
                │ 5 6 muu   │    │ 2. [12,5 ] │   │ 2. [10]    │    → Tallenna
                └───────────┘    │ − +  0,5kg │   │ ⟳ sama kaikkiin │
                                 └────────────┘   └────────────┘
```

Syöttöjärjestys on käyttäjän määrittelemä: **liike → sarjojen määrä →
painot → toistot**.

Yksityiskohdat:

- **Päivämäärä ja kellonaika** oletuksena nykyhetki, muokattavissa etusivun
  yläreunasta yhdellä napautuksella. Muutos koskee kaikkia sen istunnon
  kirjauksia.
- **Painokentät esitäytetään** edellisen kerran arvoilla — yleensä riittää
  muuttaa yhtä lukua.
- **Desimaalipilkku** hyväksytään suomalaisittain (`12,5`), tallennus
  numerona. `inputmode="decimal"`.
- **± -askelnapit**, askel 0,5 kg. Piilossa kehonpainoliikkeillä. Pitkä
  painallus toistaa askelta nopeasti, jotta isokin muutos onnistuu ilman
  kymmeniä napautuksia.
- **"Sama kaikkiin"** kopioi ensimmäisen arvon kaikille sarjoille — kuvassa
  toistot ovat lähes aina `10-10-10-10`.
- **Sama liike kahdesti** samassa treenissä on sallittu (kuvassa Kyykyllä on
  kaksi riviä) — kyseessä on vain kaksi erillistä kirjausta.

---

## 5. Edellisen kerran näyttäminen

Sovellus pitää paikallista peilikopiota lokista IndexedDB:ssä, päivitetään
käynnistyksessä `bootstrap`-kutsulla. Edellisen kerran tiedot haetaan siis
paikallisesta cachesta:

- näkyvät **välittömästi** liikkeen valinnan jälkeen, ei latausviivettä
- toimivat **ilman verkkoa** salin kellarissa

Näytöllä lisäksi ero edelliseen (esim. `+2,5 kg`) ja mahdollisuus katsoa
kolme edellistä kertaa.

---

## 6. Uuden liikkeen lisääminen

Liikevalikon lopussa `+ Uusi liike`:

1. Nimi (pakollinen)
2. Lihasryhmä (valinnainen)
3. Tyyppi: paino / kehonpaino

Tallennus lisää rivin `Liikkeet`-välilehdelle ja paikalliseen cacheen heti,
ja liike on käytettävissä välittömästi samassa syötössä. Duplikaattitarkistus
isot/pienet kirjaimet ohittaen.

Liikkeitä voi lisätä myös suoraan Sheets-taulukkoon — sovellus synkronoi ne
seuraavalla käynnistyksellä.

---

## 7. Offline ja synkronointi

Tallennus, muokkaus ja poisto kirjoittavat **aina ensin paikallisesti** ja
asettavat muutoksen jonoon. Jono purkautuu automaattisesti kun verkko palaa
(`online`-tapahtuma ja sovelluksen palaaminen etualalle).

Käyttöliittymässä tilamerkki: `✓ synkronoitu` / `⏳ 2 odottaa`.

Poistettu kirjaus katoaa käyttöliittymästä heti, mutta säilyy paikallisesti
poistomerkinnällä kunnes palvelin on vahvistanut poiston. Näin offline-tilassa
tehty poisto ei unohdu eikä palvelimen historia herätä sitä henkiin.

---

## 8. PWA-toteutus

- `manifest.json`: `start_url: "."`, `display: "standalone"`, theme_color ja
  background_color sovelluksen taustavärillä
- `sw.js`: **network first** — haetaan aina ensin verkosta, välimuisti vain
  offline-tilassa. Sovellus päivittyy automaattisesti ilman välimuistin
  tyhjennystä. Suhteelliset polut (`./index.html`).
- Ikonit: `icons/icon-192.svg`, `icons/icon-512.svg`, `icons/icon-maskable.svg`
- `<head>`: manifest-linkki, theme-color, apple-touch-icon,
  service workerin rekisteröinti suhteellisella polulla `sw.js`
- Tumma teema, suuret kosketusalueet, ei vaakasuuntaista vieritystä

---

## 9. Tietosuoja

Treenidata on terveyteen liittyvää tietoa. Arkkitehtuuri on tarkoituksella
sellainen, ettei dataa päädy käyttäjän hallinnan ulkopuolelle:

- ei analytiikkaa eikä seurantaa
- ei ulkoisia CDN-kirjastoja (kaikki koodi omassa repossa)
- ei omaa backendiä eikä välipalvelinta
- data vain käyttäjän omassa Google Sheetsissä ja puhelimen paikallisessa
  muistissa
- sovelluksessa "Tyhjennä paikallinen data" -toiminto

---

## 10. Tiedostorakenne

```
index.html            käyttöliittymä
style.css             tyylit
app.js                näkymälogiikka ja syöttövirta
store.js              IndexedDB + synkronointijono
sheets.js             Apps Script -endpointin kutsut
config.js             Web App URL + token, yksi selkeä lohko
manifest.json
sw.js
icons/icon-192.svg
icons/icon-512.svg
icons/icon-maskable.svg
apps-script/Code.gs   kopioidaan Google Apps Scriptiin
```

---

## 11. Toteutusjärjestys

| | Vaihe | Tila |
|---|-------|------|
| 1 | Google Sheets -pohja + Apps Script -endpoint | ✅ valmis |
| 2 | PWA-runko: manifest, service worker, ikonit | ✅ valmis |
| 3 | Paikallinen tallennus (IndexedDB) + liikelista | ✅ valmis |
| 4 | Syöttövirta: liike → sarjat → painot → toistot | ✅ valmis |
| 5 | Edellisen kerran näyttö ja kenttien esitäyttö | ✅ valmis |
| 6 | Uuden liikkeen lisääminen | ✅ valmis |
| 7 | Offline-jono ja synkronointi-indikaattori | ✅ valmis |
| 8 | `Näkymä`-välilehti + viimeistely | ✅ valmis |

| 9 | Kirjauksen muokkaus ja poisto sovelluksesta | ✅ valmis |

Testaamatta oikealla laitteella: asennus aloitusnäytölle ja
standalone-tila. Nämä vaativat GitHub Pages -julkaisun.

### Myöhemmin harkittavaa

- Kehityskäyrät ja ennätykset — `Loki`-rakenne tukee näitä sellaisenaan

---

## 12. Päätökset

- Sheets-yhteys: **Apps Script Web App** (ei kirjautumista sovelluksessa)
- Taulukon muoto: **normalisoitu `Loki` + `Näkymä`-välilehti**
- Kuvan "Sjmv" = **suorin jaloin maastaveto**
- Painoyksikkö **kg**, askelnappien askel **0,5 kg**
