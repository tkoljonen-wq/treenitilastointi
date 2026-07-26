# Käyttöönotto — Apps Script -taustapalvelu

Nämä vaiheet tehdään kerran. Kestää noin 10 minuuttia.

---

## Vaihe 1 — Luo skripti

1. Avaa [script.google.com](https://script.google.com) ja valitse
   **New project**.
2. Nimeä projekti esim. `Treenitilastointi`.
3. Poista editorin valmis `myFunction`-koodi ja liitä tilalle koko
   [`apps-script/Code.gs`](apps-script/Code.gs) -tiedoston sisältö.
4. Tallenna (Ctrl+S).

## Vaihe 2 — Tarkista taulukon ID

Tiedoston yläreunassa on lohko **ASETUKSET**. Siellä `SHEET_ID` on jo
asetettu nykyiseen kehitystaulukkoon:

```
1k-3iWrKIphYKasxzR_fX4gD6iDNeY907GEop13WExgo
```

Kun sovellus siirretään varsinaiselle käyttäjälle, tähän vaihdetaan hänen
oman taulukkonsa ID (taulukon osoitteesta `/d/` ja `/edit` väliltä), ja
`setup()` ajetaan uudelleen.

## Vaihe 3 — Arvo token

1. Valitse editorin funktiovalikosta **`arvoToken`** ja paina **Run**.
2. Avaa **Execution log** ja kopioi tulostettu token.
3. Liitä se `API_TOKEN`-riville korvaten tekstin
   `VAIHDA-TAMA-PITKAKSI-...`.
4. Tallenna.

## Vaihe 4 — Luo taulukon rakenne

1. Valitse funktiovalikosta **`setup`** ja paina **Run**.
2. Ensimmäisellä kerralla Google kysyy käyttöoikeudet:
   **Review permissions** → oma tili → *Advanced* → *Go to
   Treenitilastointi (unsafe)* → **Allow**.
   Varoitus johtuu siitä, että skripti on oma eikä Googlen
   varmentama — se ei ole virhe.
3. Avaa taulukko. Sinne on ilmestynyt kolme välilehteä:

   | Välilehti | Sisältö |
   |-----------|---------|
   | `Loki` | Varsinainen data, yksi rivi per sarja |
   | `Liikkeet` | Liikevalikoima, 9 oletusliikettä valmiina |
   | `Näkymä` | Ihmisluettava koonti, uusin ylimpänä |

`setup()`-funktion voi ajaa turvallisesti uudelleen milloin tahansa — se
ei tuhoa dataa eikä lisää oletusliikkeitä kahteen kertaan.

## Vaihe 5 — Julkaise Web App

1. Oikeasta yläkulmasta **Deploy** → **New deployment**.
2. Rataskuvake → **Web app**.
3. Asetukset:
   - **Execute as:** `Me` (skripti käyttää sinun oikeuksiasi, joten
     taulukkoa ei tarvitse jakaa julkisesti)
   - **Who has access:** `Anyone`
     (tarkoittaa "ei Google-kirjautumista" — pääsyn suojaa token)
4. **Deploy** ja kopioi **Web app URL**.

Osoite näyttää tältä:

```
https://script.google.com/macros/s/AKfycb.../exec
```

> **Tärkeää myöhemmin:** kun muokkaat `Code.gs`-tiedostoa, muutokset
> eivät tule voimaan ennen kuin julkaiset uudelleen:
> **Deploy → Manage deployments → kynäkuvake → Version: New version →
> Deploy**. Osoite säilyy samana.

## Vaihe 6 — Testaa

Liitä selaimeen (korvaa osoite ja token omillasi):

```
https://script.google.com/macros/s/AKfycb.../exec?action=ping&token=SINUN_TOKEN
```

`ping` ei vaadi tokenia — se kertoo aina mitä sai, jotta yhteysongelma ja
token-ongelma erottuvat toisistaan. Oikea vastaus:

```json
{"ok":true,"viesti":"Yhteys toimii","saadutParametrit":["action","token"],
 "tokenSaatu":40,"tokenOdotettu":40,"tokenTasmaa":true}
```

Tulkinta:

| Vastaus | Merkitys |
|---------|----------|
| `saadutParametrit` sisältää `token`, `tokenTasmaa: true` | Kaikki kunnossa |
| `saadutParametrit` on `["action"]` | Osoitteesta puuttuu `&token=`-osa |
| `saadutParametrit` sisältää `amp;token` | `&`-merkki muuttui matkalla muotoon `&amp;` — kirjoita osoite käsin |
| `tokenSaatu` ja `tokenOdotettu` eroavat | Eri token kuin julkaistussa koodissa |
| `tokenTasmaa: false`, pituudet samat | Sama pituus, eri merkit — isot ja pienet kirjaimet erotellaan |

### Jos vastaus on `{"ok":false,"virhe":"Virheellinen token …"}`

Virheilmoitus kertoo merkkimäärät, esim. *sain 12 merkkiä, odotin 40
merkkiä*. Käy läpi tässä järjestyksessä:

1. **Onko koodi julkaistu uudelleen tokenin vaihdon jälkeen?**
   Tämä on ylivoimaisesti yleisin syy. Apps Script julkaisee tilannekuvan
   koodista — pelkkä tallennus ei riitä.
   **Deploy → Manage deployments → kynäkuvake → Version: `New version`
   → Deploy.** Osoite pysyy samana.

2. **Täsmääkö token?** Aja editorista `naytaAsetukset` ja katso
   **Execution log**. Kopioi tokeni sieltä *ilman* `API_TOKEN: `
   -etuliitettä ja ilman rivin lopun välilyöntejä.

3. **Merkkimäärä 0?** Osoitteesta puuttuu `&token=`-osa kokonaan, tai
   `&`-merkki on vahingossa `?`. Oikea muoto on
   `...exec?action=ping&token=ABC123`.

4. **Merkkimäärät täsmäävät mutta virhe jatkuu?** Tokenissa on eri
   merkkejä — isot ja pienet kirjaimet erotellaan. Aja `arvoToken`,
   liitä uusi arvo `API_TOKEN`-riville, tallenna, julkaise uudelleen
   kohdan 1 mukaan ja testaa uudella tokenilla.

## Vaihe 7 — Kerro osoite sovellukselle

Kaksi tapaa. Nykyinen julkaisu käyttää tapaa A.

**A) Tiedostossa [`config.js`](config.js)** — *käytössä nyt*
Kirjoita arvot `APPS_SCRIPT_URL`- ja `API_TOKEN`-riveille. Sovellus toimii
heti eikä käyttäjän tarvitse syöttää mitään. Koska repo on julkinen, arvot
ovat kenen tahansa luettavissa — tämä on tietoinen valinta helppouden
vuoksi. Ks. [README.md](README.md#julkaisu).

**B) Sovelluksen asetusnäkymässä puhelimella**
Osoite ja token tallentuvat vain puhelimen muistiin ja ohittavat
`config.js`-tiedoston arvot. Näin toinen käyttäjä voi ottaa oman
taulukkonsa käyttöön koskematta koodiin — ja tämä on ainoa tapa pitää
arvot poissa julkisesta reposta.

---

## Rajapinta lyhyesti

| Kutsu | Tarkoitus |
|-------|-----------|
| `GET ?action=ping&token=…` | Yhteystesti |
| `GET ?action=bootstrap&token=…` | Liikelista + 12 kk historia |
| `POST {token, action:"save", entries:[…]}` | Tallenna tai muokkaa kirjauksia |
| `POST {token, action:"delete", ids:[…]}` | Poista kirjaukset |
| `POST {token, action:"addExercise", exercise:{…}}` | Lisää uusi liike |

POST-runko lähetetään `Content-Type: text/plain` -tyyppisenä, koska Apps
Script ei tue selaimen CORS-esitarkistusta.

Jokaisella kirjauksella on UUID. `save` kirjoittaa saman ID:n rivit uusiksi
samaan kohtaan lokia, joten sama kutsu käy sekä uudelle kirjaukselle että
muokkaukselle eikä uudelleenlähetys tuota kaksoiskappaleita. `delete`
ohittaa tuntemattoman ID:n hiljaisesti, joten sekin on turvallista toistaa.

## Editorista ajettavat apufunktiot

| Funktio | Tekee |
|---------|-------|
| `setup` | Luo tai täydentää taulukon rakenteen |
| `arvoToken` | Arpoo uuden tokenin |
| `naytaAsetukset` | Tulostaa nykyiset asetukset lokiin |
| `paivitaNakyma` | Kokoaa Näkymä-välilehden uudelleen |
