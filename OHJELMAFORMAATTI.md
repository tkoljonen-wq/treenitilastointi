# Treeniohjelman muoto — `treeniohjelma/1`

Sovellukseen tuotava treeniohjelma on JSON-tiedosto tässä muodossa.
Sovellus osaa myös tuottaa valmiin kehotteen tekoälylle
(Asetukset → Treeniohjelmat → Kopioi kehote). Kehote sisältää aina
ajantasaisen liikelistasi.

## Esimerkki

```json
{
  "formaatti": "treeniohjelma/1",
  "nimi": "Perusvoima 8 vk",
  "kuvaus": "Kahden harjoituksen kierto.",
  "laatija": "Claude, 2026-12-06",
  "kesto_viikkoja": 8,
  "rytmi": "kierto",
  "progressio": "Kun kaikki sarjat menevät toistoalueen ylärajaan, lisää 2,5 kg seuraavalla kerralla.",
  "harjoitukset": [
    {
      "tunnus": "A",
      "nimi": "Jalat ja selkä",
      "ohje": "Lämmittele 5 min ennen ensimmäistä liikettä.",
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

## Runko

| Kenttä | Pakollinen | Arvo |
|--------|-----------|------|
| `formaatti` | kyllä | `"treeniohjelma/1"` |
| `nimi` | kyllä | teksti, enintään 80 merkkiä |
| `kuvaus` | ei | teksti, enintään 500 |
| `laatija` | ei | teksti, enintään 80 |
| `kesto_viikkoja` | ei | 1–52 |
| `rytmi` | ei | `"kierto"`: harjoitukset tehdään järjestyksessä A → B → A viikonpäivästä riippumatta |
| `progressio` | ei | teksti, enintään 500. Näytetään ohjeena |
| `harjoitukset` | kyllä | 1–20 harjoitusta |

## Harjoitus

| Kenttä | Pakollinen | Arvo |
|--------|-----------|------|
| `tunnus` | kyllä | enintään 4 merkkiä, eri jokaisella harjoituksella (`"A"`, `"B"`) |
| `nimi` | kyllä | teksti, enintään 60 |
| `ohje` | ei | teksti, enintään 300 |
| `liikkeet` | kyllä | 1–40 liikettä |

## Liike

Kaksi muotoa. **Tiivis**, kun kaikki sarjat ovat samanlaisia: `sarjoja` +
`toistot` (+ `paino`). **Sarjakohtainen**, kun painot tai toistot vaihtelevat:
`sarjat` = lista `{ "paino": …, "toistot": … }`.

| Kenttä | Pakollinen | Arvo |
|--------|-----------|------|
| `liike` | kyllä | liikkeen nimi suomeksi |
| `aliakset` | ei | lista vaihtoehtoisia nimiä (esim. englanniksi) |
| `tyyppi` | ei | `"paino"` tai `"kehonpaino"` |
| `sarjoja` | tiiviissä muodossa | 1–30 |
| `toistot` | tiiviissä muodossa | `"10"`, `"8-10"` tai `"max"` |
| `paino` | ei | ks. painomerkinnät |
| `sarjat` | sarjakohtaisessa muodossa | 1–30 riviä `{ "paino", "toistot" }` |
| `lepo_s` | ei | lepo sekunteina, 0–600 |
| `ohje` | ei | teksti, enintään 200 |

## Painomerkinnät

| Merkintä | Tarkoitus |
|----------|-----------|
| `"60"`, `"60 kg"`, `"12,5"` | paino kiloina |
| `"ed+2,5"`, `"ed-5"` | edellisen kerran paino ± kiloa |
| `"75 %"` | prosenttia yhden toiston maksimista; sovellus arvioi maksimin historiastasi |
| `"RPE 8"` | koettu rasitus 1–10 (näytetään tekstinä) |
| `"kehonpaino"` | ei lisäpainoa |
| puuttuu | edellisen kerran paino |

## Kehote

Sovelluksen tuottama kehote on muotoa:

> Tee minulle treeniohjelma ja palauta se pelkkänä JSON-koodilohkona alla
> kuvatussa muodossa, ilman selityksiä koodilohkon ulkopuolella.
>
> *[muodon kuvaus]*
>
> Käytä ensisijaisesti näitä liikenimiä, koska ne ovat jo sovelluksessani:
> *[liikelista]*. Jos tarvitset muita liikkeitä, käytä suomenkielistä nimeä
> ja anna `aliakset`-kenttään englanninkielinen vastine.
>
> Lähtötiedot: *[kokemus, välineet, treenikerrat viikossa, tavoite,
> rajoitteet]*

Huomaa: lähtötiedot menevät sille tekoälypalvelulle, jota käytät.
Sovellukseen tuotu ohjelma tallentuu vain omiin tietoihisi.
