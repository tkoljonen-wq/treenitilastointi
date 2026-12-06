# Treeniohjelmat — suunnitelma

Valmiin treeniohjelman tuonti sovellukseen ja käyttö kirjaamisen ohjaajana.
Ohjelma teetetään tekoälyllä määrämuodossa, tuodaan sovellukseen ja sen
jälkeen sovellus tietää joka kerta, mikä harjoitus on seuraavana ja millä
painoilla ja toistoilla.

Täydentää [SUUNNITELMA.md](SUUNNITELMA.md):ää. Tallennus on Firestoressa
(ks. [KAYTTOONOTTO.md](KAYTTOONOTTO.md)).

**Ensimmäisen version rajaus (päätetty 6.12.2026):**

- Vaiheet 1–8. Prosenttipainot (`75 %`) ja RPE näytetään tekstinä,
  laskenta tulee vaiheessa 9.
- Vain **kiertorytmi**. `rytmi = "viikko"` ja `paiva` ohitetaan varoituksella.
- **Ei jaksotusta**: `viikot`-rajaus ohitetaan varoituksella.
- Ohjelmaa voi **muokata sovelluksessa** (luku 7.5).

---

## 1. Perusratkaisut

| Kysymys | Valinta | Miksi |
|---------|---------|-------|
| Tiedostomuoto | **JSON**, versioitu `formaatti`-kentällä | Tekoäly tuottaa luotettavasti, ihminen pystyy tarkistamaan silmällä, selain jäsentää ilman kirjastoja |
| Tuontitapa | **Liitä teksti** + vaihtoehtoisesti tiedosto | Androidilla leikepöytä on nopein reitti; tiedostovalitsin tarpeen jos tekoäly antaa latauslinkin |
| Tallennus | Firestore `users/{uid}/programs` | Sama linja kuin kirjauksilla: Firestoren offline-välimuisti, palvelin on totuus |
| Ohjelman kohta | **Päätellään lokista**, ei erillistä tilaa | Erillinen laskuri menisi ennen pitkää epätahtiin todellisuuden kanssa |
| Ohjelma vs. vapaa kirjaus | Ohjelma **ehdottaa**, ei pakota | Sali on oikeasti sotkuisempi kuin ohjelma; vapaa kirjaus jää ennalleen |

Ohjelma ei koskaan estä kirjaamista eikä muuta jo kirjattua. Se vaikuttaa
vain siihen, mitä liikkeitä ehdotetaan ja millä arvoilla kentät esitäytetään.

---

## 2. Määrämuoto — `treeniohjelma/1`

### 2.1 Runko

```json
{
  "formaatti": "treeniohjelma/1",
  "nimi": "Perusvoima 8 vk",
  "kuvaus": "Kolmen harjoituksen kierto, painot nousevat sarjoittain.",
  "laatija": "Claude, 2026-07-26",
  "kesto_viikkoja": 8,
  "rytmi": "kierto",
  "progressio": "Kun kaikki sarjat menevät toistoalueen ylärajaan, lisää 2,5 kg.",
  "harjoitukset": [ ... ]
}
```

| Kenttä | Pakollinen | Arvo | Selite |
|--------|-----------|------|--------|
| `formaatti` | kyllä | `"treeniohjelma/1"` | Versiotunnus. Tuonti hylkää tuntemattoman version selkeällä viestillä |
| `nimi` | kyllä | teksti ≤ 80 | Näkyy sovelluksessa |
| `kuvaus` | ei | teksti ≤ 500 | |
| `laatija` | ei | teksti ≤ 80 | Esim. malli ja päivä |
| `kesto_viikkoja` | ei | 1–52 | Puuttuessa ohjelma jatkuu toistaen |
| `rytmi` | ei | `"kierto"` | Ainoa tuettu arvo ensimmäisessä versiossa |
| `progressio` | ei | teksti ≤ 500 | **Näytetään ohjeena, sovellus ei tulkitse.** Vapaa teksti pysyy vapaana tekstinä |
| `harjoitukset` | kyllä | 1–20 kpl | |

`rytmi = "kierto"`: harjoitukset tehdään järjestyksessä A → B → C → A,
riippumatta viikonpäivästä. Viikkorytmi (`paiva`) ja jaksotus (`viikot`)
ovat myöhempää versiota varten; ensimmäinen versio ohittaa ne varoituksella.

### 2.2 Harjoitus

```json
{
  "tunnus": "A",
  "nimi": "Jalat ja selkä",
  "paiva": "ma",
  "viikot": [1, 2, 3, 4],
  "ohje": "Lämmittele 5 min ennen ensimmäistä liikettä.",
  "liikkeet": [ ... ]
}
```

| Kenttä | Pakollinen | Arvo | Selite |
|--------|-----------|------|--------|
| `tunnus` | kyllä | ≤ 4 merkkiä, uniikki | `"A"`, `"B"`, `"1"` |
| `nimi` | kyllä | teksti ≤ 60 | |
| `paiva` | ei | `ma`…`su` | Vain kun `rytmi = "viikko"` |
| `viikot` | ei | lista lukuja | Jos annettu, harjoitus kuuluu vain näihin viikkoihin |
| `ohje` | ei | teksti ≤ 300 | |
| `liikkeet` | kyllä | 1–40 kpl | |

`viikot` on koko jaksotusmekanismi. Kevennysviikko tai nousujohteinen jakso
kuvataan omana harjoituksena eri viikoilla — sisäkkäisiä jaksorakenteita ei
tarvita:

```json
{ "tunnus": "A",  "nimi": "Jalat",           "viikot": [1,2,3,5,6,7], ... },
{ "tunnus": "A-k","nimi": "Jalat, kevennys", "viikot": [4,8],         ... }
```

### 2.3 Liike

Kaksi vaihtoehtoista muotoa. **Tiivis** kun kaikki sarjat ovat samanlaisia:

```json
{
  "liike": "Kyykky",
  "aliakset": ["squat", "back squat"],
  "sarjoja": 4,
  "toistot": "8-10",
  "paino": "60",
  "lepo_s": 120,
  "ohje": "Reisi vaakatasoon."
}
```

**Sarjakohtainen** kun painot tai toistot vaihtelevat sarjoittain — tämä
vastaa nykyistä tapaa kirjata nousevat sarjat `10-12,5-15-17,5`:

```json
{
  "liike": "Kyykky",
  "sarjat": [
    { "paino": "10",   "toistot": "10" },
    { "paino": "12,5", "toistot": "10" },
    { "paino": "15",   "toistot": "10" },
    { "paino": "17,5", "toistot": "8-10" }
  ]
}
```

| Kenttä | Pakollinen | Arvo | Selite |
|--------|-----------|------|--------|
| `liike` | kyllä | teksti ≤ 80 | Sovitetaan käyttäjän liikelistaan, ks. luku 4 |
| `aliakset` | ei | lista tekstejä | Parantaa nimen sovitusta |
| `tyyppi` | ei | `paino` \| `kehonpaino` | Oletus tulee liikelistasta |
| `sarjoja` | ehdollinen | 1–30 | Pakollinen jos `sarjat` puuttuu |
| `toistot` | ehdollinen | teksti | Pakollinen jos `sarjat` puuttuu |
| `paino` | ei | teksti | Ks. 2.4. Puuttuessa käytetään edellistä kertaa |
| `sarjat` | ehdollinen | lista `{paino, toistot}` | Vaihtoehto `sarjoja`+`toistot`-parille |
| `lepo_s` | ei | 0–600 | Näytetään, ei ajasteta (ainakaan vaiheessa 1) |
| `ohje` | ei | teksti ≤ 200 | |
| `korvaa` | ei | lista tekstejä | Vaihtoehtoiset liikkeet, jos varsinainen ei ole mahdollinen |

`toistot`: `"10"`, `"8-10"` tai `"max"`. Väli esitäytetään alarajalla, paitsi
jos edellisellä kerralla tehty toistomäärä osuu välille — silloin sillä.

### 2.4 Painomerkinnät

`paino` on teksti, jotta ohjelma pysyy lyhyenä ja ihmisen luettavana.
Tuonti näyttää tulkintansa jokaisesta arvosta ennen hyväksymistä, joten
väärinluku ei jää huomaamatta.

| Merkintä | Tulkinta |
|----------|----------|
| `"60"`, `"60 kg"`, `"12,5"` | Absoluuttinen paino kiloina. Piste ja pilkku molemmat kelpaavat |
| `"75 %"` | Prosenttia arvioidusta 1RM:stä. Arvio lasketaan historiasta (Epley); ilman historiaa kenttä jää tyhjäksi ja perustelu näkyy vihjeenä |
| `"RPE 8"` | Tuntemustavoite. Kenttä esitäytetään edellisen kerran painolla, tavoite näkyy tekstinä |
| `"kehonpaino"` | Painovaihe ohitetaan kokonaan, kuten liikkeen tyypillä `kehonpaino` |
| `"ed+2,5"`, `"ed-5"` | Edellisen kerran paino ± muutos |
| puuttuu | Edellisen kerran paino |

### 2.5 Täysi esimerkki

```json
{
  "formaatti": "treeniohjelma/1",
  "nimi": "Perusvoima 8 vk",
  "laatija": "Claude, 2026-07-26",
  "kesto_viikkoja": 8,
  "rytmi": "kierto",
  "progressio": "Kun kaikki sarjat menevät ylärajaan, lisää 2,5 kg seuraavalla kerralla.",
  "harjoitukset": [
    {
      "tunnus": "A",
      "nimi": "Jalat ja selkä",
      "liikkeet": [
        { "liike": "Kyykky", "sarjoja": 4, "toistot": "8-10", "paino": "ed+2,5", "lepo_s": 150 },
        { "liike": "Maastaveto", "aliakset": ["mv"], "sarjoja": 3, "toistot": "5", "paino": "80" },
        { "liike": "Pohkeet", "sarjoja": 3, "toistot": "12-15" }
      ]
    },
    {
      "tunnus": "B",
      "nimi": "Ylävartalo",
      "liikkeet": [
        { "liike": "Pystypunnerrus", "sarjoja": 4, "toistot": "8", "paino": "75 %" },
        { "liike": "Punnerrukset", "sarjoja": 3, "toistot": "max", "paino": "kehonpaino" },
        { "liike": "Kulmasoutu", "sarjoja": 3, "toistot": "10" },
        { "liike": "Hauiskääntö", "sarjat": [
            { "paino": "10", "toistot": "12" },
            { "paino": "12,5", "toistot": "10" },
            { "paino": "12,5", "toistot": "8-10" }
        ] }
      ]
    }
  ]
}
```

---

## 3. Kehote tekoälylle

Sovellus tarvitsee ohjelman täsmälleen yllä kuvatussa muodossa, joten
tekoälylle annetaan valmis kehote. Se kirjoitetaan omaan tiedostoon
[`OHJELMAFORMAATTI.md`](OHJELMAFORMAATTI.md), josta sen voi kopioida
sellaisenaan. Runko:

> Tee minulle treeniohjelma ja palauta se **pelkkänä JSON-tiedostona**
> alla kuvatussa muodossa. Ei selityksiä JSONin ulkopuolelle, ei
> koodilohkon ulkopuolista tekstiä.
>
> *[muodon kuvaus, luku 2 lyhennettynä]*
>
> Käytä ensisijaisesti näitä liikenimiä, koska ne ovat jo sovelluksessa:
> Kyykky, Pystypunnerrus, Maastaveto, Punnerrukset, Pohkeet, Kulmasoutu,
> Lantionnosto, Suorin jaloin maastaveto, Hauiskääntö.
> Jos tarvitset muita liikkeitä, käytä suomenkielistä nimeä ja anna
> `aliakset`-kenttään englanninkielinen vastine.
>
> Lähtötiedot: *[kokemus, käytettävissä olevat laitteet, treenikerrat
> viikossa, tavoite, rajoitteet]*

Liikelista kehotteessa on olennainen: se estää sen, että tuonti alkaa
tarjota kymmentä uutta liikettä nimillä, jotka ovat samat liikkeet eri
sanoin.

Sovellus voi myös **tuottaa kehotteen itse** ja kopioida sen leikepöydälle
(`Asetukset → Treeniohjelmat → Kopioi kehote`) — silloin liikelista on
aina ajan tasalla eikä sitä tarvitse ylläpitää dokumentissa käsin.

---

## 4. Tuonti

### 4.1 Kulku

```
Asetukset → Treeniohjelmat → Tuo ohjelma
┌──────────────────────────┐   ┌───────────────────────────────┐
│ Liitä ohjelma (JSON)     │   │ Esikatselu                    │
│ ┌──────────────────────┐ │   │ Perusvoima 8 vk               │
│ │                      │ │   │ 2 harjoitusta · 8 vk · kierto │
│ │  (textarea)          │ │──▶│                               │
│ └──────────────────────┘ │   │ Liikkeet:                     │
│ [Valitse tiedosto]       │   │  ✓ Kyykky                     │
│ [Tarkista]               │   │  ✓ Maastaveto                 │
└──────────────────────────┘   │  ~ Penkkipunnerrus → [valikko]│
                               │  + Etunojapunnerrus (uusi)    │
                               │                               │
                               │ ⚠ 1 varoitus, 0 virhettä      │
                               │ [Peruuta]  [Tuo ohjelma]      │
                               └───────────────────────────────┘
```

**Virhe estää tuonnin, varoitus ei.** Virheitä: JSON ei jäsenny, tuntematon
`formaatti`, pakollinen kenttä puuttuu, ei yhtään harjoitusta, `tunnus`
esiintyy kahdesti, kokorajat ylittyvät. Varoituksia: tunnistamaton
painomerkintä (jätetään tyhjäksi), tuntematon liike (luodaan uusi),
`paiva` annettu vaikka `rytmi = "kierto"`.

Kokorajat: tiedosto ≤ 200 kt, harjoituksia ≤ 20, liikkeitä ≤ 40 per
harjoitus, sarjoja ≤ 30 per liike. Rajat ovat siksi, ettei ylipitkä tai
epäonnistunut generointi jumita puhelinta.

### 4.2 Liikenimien sovitus

Sovitus järjestyksessä, ensimmäinen osuma voittaa:

1. Nimi täsmälleen sama (isot/pienet kirjaimet ohittaen)
2. Nimi osuu liikkeen aliaksiin
3. Ohjelman `aliakset` osuu liikkeen nimeen tai aliakseen
4. Normalisoitu vertailu: pienet kirjaimet, välimerkit ja välilyönnit pois
5. Ei osumaa → käyttäjä valitsee esikatselussa: **olemassa oleva liike
   valikosta** tai **luodaan uusi**

Kohta 5 on tuonnin arvokkain osa. Automaattinen sumea haku jätetään pois
tarkoituksella: väärin arvattu liike sotkisi historian hiljaisesti, kun
taas yksi napautus esikatselussa ei ole kohtuuton hinta.

Uudet liikkeet luodaan samalla logiikalla kuin nykyinen `+ Uusi liike`, tyyppi ohjelman `tyyppi`-kentästä (oletus `paino`).

### 4.3 Tuotu ohjelma on epäluotettavaa dataa

Ohjelmatiedosto tulee sovelluksen ulkopuolelta ja voi sisältää mitä
tahansa. Siksi:

- vain `JSON.parse`, ei `eval`-tyylistä käsittelyä
- kaikki tuotu teksti sijoitetaan `textContent`-kautta, ei `innerHTML` —
  sama tapa kuin sovelluksessa muuallakin
- tekstikentät katkaistaan luvun 2 pituusrajoihin ennen tallennusta
- ohjelman `progressio`- ja `ohje`-tekstit ovat pelkkää näytettävää
  tekstiä; sovellus ei tulkitse niistä mitään toimintaa

---

## 5. Tallennus

### 5.1 Firestore

Uusi kokoelma `users/{uid}/programs/{id}`. Nykyiset säännöt kattavat sen
sellaisenaan (`users/{uid}/{kokoelma}/{dokumentti}`), ja offline-toiminta
tulee Firestoren välimuistista kuten kirjauksillakin.

```js
{
  name: 'Perusvoima 8 vk',
  active: true,          // vain yksi ohjelma aktiivisena kerrallaan
  startDate: '2026-07-27',
  imported: serverTimestamp(),
  program: { ...koko jäsennetty ja siistitty ohjelma... }
}
```

`program` on **normalisoitu**: jokaisella liikkeellä on aina `sarjat`-lista
(`[{paino, toistot}]`), vaikka tuotu ohjelma käyttäisi tiivistä muotoa, ja
`liike` on sovitettu käyttäjän liikelistan nimeen. Näin näkymät ja muokkaus
käsittelevät vain yhtä muotoa.

Kirjauksiin tulee kaksi kenttää: `program` (ohjelman ID) ja `session`
(harjoituksen `tunnus`). Vapaassa kirjauksessa ne puuttuvat.

`program` säilytetään kokonaisena objektina, jotta myöhempi versio voi lukea
kenttiä, joita nykyinen ei vielä käytä. Aktiivisen ohjelman vaihto tehdään
yhdellä `writeBatch`-erällä, jotta kaksi ohjelmaa ei ole koskaan aktiivisena.

---

## 6. Missä kohdassa ohjelmaa ollaan

Ohjelman kohta **päätellään lokista**, ei erillisestä laskurista.

```
viikko           = floor((tänään − startDate) / 7) + 1
tehdyt kirjaukset= lokin rivit, joilla program = aktiivisen ohjelman ID
viimeisin        = niistä uusin (date + time)
seuraava (kierto)= viimeisimmän session jälkeinen tunnus, kiertäen
seuraava (viikko)= tämän tai seuraavan päivän harjoitus paiva-kentän mukaan
```

Jos `harjoitukset`-listalla on `viikot`-rajaus, valinta tehdään vain
kyseiselle viikolle kelpaavista.

**Keskeneräinen harjoitus** tunnistetaan siitä, että viimeisimmän
harjoituksen kirjauksia on samalta päivältä mutta kaikkia sen liikkeitä ei
ole vielä kirjattu. Silloin sovellus tarjoaa jatkamista, ei seuraavaa
harjoitusta.

Näin ei ole erillistä tilaa, joka voisi mennä epätahtiin: puhelimen
vaihto tai toinen laite eivät riko laskentaa. Hinta on, että ohjelman ulkopuolella tehty ylimääräinen
harjoitus ei siirrä kohtaa — mikä on oikea käyttäytyminen.

---

## 7. Käyttöliittymä

### 7.1 Koti — ohjelmakortti

Aktiivisen ohjelman kanssa etusivulle tulee kortti ajankohdan alle:

```
┌─────────────────────────────────┐
│ Perusvoima 8 vk    vko 3/8      │
│ Seuraava: B — Ylävartalo        │
│ 4 liikettä · viimeksi A 24.7.   │
│ [Aloita harjoitus]              │
└─────────────────────────────────┘
```

Ilman aktiivista ohjelmaa korttia ei ole, ja etusivu on täsmälleen
nykyisenlainen. `+ Lisää liike` säilyy paikallaan ohjelmakortin rinnalla —
vapaa kirjaus ei katoa mihinkään.

### 7.2 Harjoitusnäkymä

Uusi näkymä `nakyma-harjoitus`: ohjelman harjoitus tarkistuslistana.

```
┌─────────────────────────────────┐
│ ← B — Ylävartalo      vko 3/8   │
├─────────────────────────────────┤
│ Lämmittele 5 min.               │
│                                 │
│ ✓ Pystypunnerrus                │
│   4 × 8 @ 75 % (≈ 42,5 kg)      │
│   Kirjattu: 42,5 kg × 8-8-8-7   │
│                                 │
│ ○ Punnerrukset                  │
│   3 × max · kehonpaino          │
│                                 │
│ ○ Kulmasoutu        lepo 90 s   │
│   3 × 10 · ed. 30 kg            │
├─────────────────────────────────┤
│ [+ Muu liike]   [Päätä harjoitus]│
└─────────────────────────────────┘
```

Rivin napautus vie tuttuun syöttönäkymään. Kirjauksen jälkeen palataan
tähän listaan ja rivi saa ✓. `+ Muu liike` avaa normaalin liikevalinnan,
jolloin ohjelman ulkopuolinen liike kirjautuu osaksi samaa harjoitusta.

### 7.3 Syöttönäkymä

Syöttövirta säilyy ennallaan: **liike → sarjojen määrä → painot → toistot.**
Ohjelmasta tullessa muuttuu kaksi asiaa:

1. `Edellinen kerta` -kortin yläpuolelle tulee **`Ohjelman tavoite`** -kortti:
   sarjat, toistot, painomerkintä sellaisenaan (`75 %`, `ed+2,5`) sekä
   sovelluksen laskema konkreettinen ehdotus ja liikkeen `ohje`.
2. Esitäytön etusija: **ohjelman tavoite → edellinen kerta → tyhjä.**
   Sarjamäärä valitaan valmiiksi ohjelman mukaan, joten yleensä riittää
   tarkistaa luvut ja painaa Tallenna.

Kentät ovat aina vapaasti muokattavissa. Toteutunut kirjataan, ei
suunniteltua — muuten tilastot kertoisivat ohjelmasta eivätkä treenistä.

### 7.4 Ohjelmien hallinta

`Asetukset → Treeniohjelmat`:

- lista tuoduista ohjelmista, aktiivinen merkittynä
- **Tuo ohjelma** (luku 4)
- **Kopioi kehote** — luku 3, liikelista mukaan lukien
- ohjelman napautus → yhteenveto: harjoitukset ja liikkeet, sekä
  **Aktivoi** (kysyy aloituspäivän, oletus tänään), **Näytä ohje**
  (`progressio`-teksti) ja **Poista**

Aktivointi asettaa muiden `active`-arvon epätodeksi. Poisto ei koske
kirjauksia: `program`-kenttä jää lokiin viittaamaan poistettuun ohjelmaan,
mikä on harmitonta ja pitää historian ehjänä.

### 7.5 Ohjelman muokkaus

Ohjelman yhteenvedossa on **Muokkaa**. Muokkaus käsittelee normalisoitua
muotoa (luku 5.1), joten tiivis ja sarjakohtainen muoto näyttävät samalta.

- Ohjelma: nimi, kuvaus, progressio
- Harjoitukset: lisää, poista, nimeä, siirrä ylös/alas (kiertojärjestys)
- Harjoituksen liikkeet: lisää (liikevalinnasta), poista, siirrä ylös/alas
- Liike: sarjarivit (paino- ja toistomerkintä tekstinä, `+ sarja` / `− sarja`),
  lepo ja ohje

Painomerkinnän tulkinta näkyy kentän alla heti (`ed+2,5` → "edellinen + 2,5 kg"),
samoin kuin tuonnin esikatselussa. Tallennus kirjoittaa koko dokumentin
uusiksi. Tunnuksen muutos katkaisee kierron jatkuvuuden (vanhat kirjaukset
viittaavat vanhaan tunnukseen), joten tunnusta ei voi muuttaa: uusi harjoitus
saa uuden tunnuksen.

Muokkaus mahdollistaa myös **tyhjän ohjelman luonnin** ilman tekoälyä.

---

## 8. Tietosuoja

Treeniohjelma kertoo terveydentilasta enemmän kuin yksittäinen kirjaus:
siitä näkyy taso, tavoitteet ja mahdolliset rajoitteet. Linja on sama kuin
muualla sovelluksessa:

- ohjelma tallentuu **vain** käyttäjän omiin tietoihin Firestoressa, eikä toinen käyttäjä näe sitä
- tuonti tapahtuu leikepöydältä tai paikallisesta tiedostosta — sovellus ei
  hae ohjelmia mistään verkosta eikä lähetä niitä minnekään muualle
- ohjelman poisto sovelluksesta poistaa sen myös palvelimelta

**Huomio ohjelman teettämisestä:** ohjelmaa teetettäessä lähtötiedot
(ikä, paino, vammat, sairaudet) menevät sille tekoälypalvelulle, jota
käytetään. Se on tämän sovelluksen ulkopuolinen valinta, mutta kannattaa
tietää — sovellukseen tuotu ohjelma pysyy omassa hallinnassa, kehotteeseen
kirjoitetut tiedot eivät.

---

## 9. Toteutusjärjestys

| | Vaihe | Sisältö |
|---|-------|---------|
| 1 | Muoto ja dokumentaatio | `OHJELMAFORMAATTI.md`: spesifikaatio, esimerkki, valmis kehote |
| 2 | Jäsennin ja validointi | `ohjelma.js`: `jasenna()`, `validoi()`, painomerkintöjen tulkinta, kokorajat. Puhdas logiikka, ei DOM-riippuvuutta |
| 3 | Tallennus | `db.js`: `programs`-kokoelman kuuntelu, tallennus, aktivointi ja poisto; kirjauksiin kentät `program` ja `session` |
| 4 | Tuontinäkymä | Liitä/tiedosto → esikatselu → liikkeiden sovitus → tuonti |
| 5 | Ohjelmien hallinta | Lista, aktivointi aloituspäivällä, poisto, kehotteen kopiointi |
| 6 | Muokkaus | Luku 7.5 |
| 7 | Kohdan päättely | Luku 6 omana funktiona, yksikkötestattavissa ilman käyttöliittymää |
| 8 | Koti ja harjoitusnäkymä | Ohjelmakortti, tarkistuslista, `program`/`session` kirjauksiin |
| 9 | Esitäyttö ohjelmasta | Tavoitekortti syöttönäkymään, esitäytön etusija, %1RM-arvio historiasta |
| 10 | Viimeistely | Dokumentaation päivitys, testaus oikealla ohjelmalla ja puhelimella |

Vaiheet 1–3 ovat käytettävissä jo ennen käyttöliittymää, ja ne voi testata
ilman näkymiä.

---

## 10. Päätökset

- Muoto **JSON**, versiotunnus `treeniohjelma/1` — tuntematon versio
  hylätään heti selkeällä viestillä sen sijaan että jäsennettäisiin puoliksi
- **`paino` on teksti**, ei objekti. Lyhyempi tiedosto, luettavampi
  ihmiselle, ja tekoäly kirjoittaa `"75 %"` luotettavammin kuin
  `{"tyyppi":"1rm","arvo":75}`. Riski väärinluvusta hoidetaan sillä, että
  esikatselu näyttää tulkinnan ennen tuontia
- **Kaksi liikemuotoa** (`sarjoja`+`toistot` tai `sarjat`-lista) — nousevat
  sarjat ovat nykyisen kirjaustavan ydin, eikä niitä voi pakottaa tiiviiseen
  muotoon
- **`viikot`-lista** jaksotusmekanismina, ei sisäkkäisiä jaksoja (myöhempi versio)
- Ensimmäisessä versiossa **vain kierto**, ohjelmaa voi muokata sovelluksessa
- **Ohjelman kohta päätellään lokista**, erillistä laskuria ei ole
- **Ei automaattista sumeaa liikkeiden sovitusta** — käyttäjä valitsee
  tunnistamattomat itse. Hiljaa väärin arvattu liike olisi pahempi virhe
  kuin yksi napautus lisää
- **Koko ohjelma yhtenä Firestore-dokumenttina**, ei normalisoitua
  ohjelmarakennetta
- **Ohjelma ehdottaa, ei pakota** — vapaa kirjaus säilyy täysin ennallaan
  ja kirjattu arvo on aina toteutunut, ei suunniteltu
