# Käyttöönotto — Firebase

Projekti: **treenitilastointi** (Spark, ilmainen). Firestore sijainnissa
**europe-north1**.

## Rakenne

```
users/{uid}/entries/{id}     date, time, exercise, note, sets[{set, weight, reps}], updatedAt
users/{uid}/exercises/{id}   name, muscle, type (paino | kehonpaino), aliases, order, active
```

Jokainen käyttäjä näkee vain omat tietonsa. Uudelle käyttäjälle luodaan
oletusliikkeet ([`db.js`](db.js), `OLETUSLIIKKEET`) ensimmäisellä
kirjautumisella.

## Käyttöoikeudet

Sallitut Google-tilit ovat vain säännöissä, tiedostossa `firestore.rules`. Se ei
ole repossa (`.gitignore`), koska siinä ovat sähköpostiosoitteet. Pohja ilman
osoitteita on [`firestore.rules.example`](firestore.rules.example): kopioi se
nimelle `firestore.rules` ja vaihda osoitteet, jos tiedosto puuttuu.
Vaatimukset ovat sallittu sähköposti, `email_verified` ja oma `uid`. Muu tili
saa sovelluksessa ilmoituksen "ei käyttöoikeutta", ja sovellus kirjaa sen ulos.

Tilin lisääminen tai vaihtaminen: muokkaa listaa ja julkaise säännöt.

```bash
firebase deploy --only firestore:rules
```

## Konsolissa tehtävät asetukset

Nämä tehdään kerran Firebase-konsolissa
(https://console.firebase.google.com/project/treenitilastointi):

1. **Authentication → Sign-in method → Google → Enable.** Valitse
   tukisähköposti ja tallenna.
2. **Authentication → Settings → Authorized domains:** lisää
   `tkoljonen-wq.github.io` ja `127.0.0.1`. `localhost` on listalla valmiina.
3. **Google Cloud Console → APIs & Services → Credentials → Browser key:**
   valitse Application restrictions → Websites ja lisää
   `https://tkoljonen-wq.github.io/*`, `https://treenitilastointi.firebaseapp.com/*`,
   `http://localhost:8765/*` ja `http://127.0.0.1:8765/*`.

## Kirjautuminen

- Ensisijaisesti ponnahdusikkuna (`signInWithPopup`).
- Asennetussa Android-sovelluksessa varareittinä [`login.html`](login.html),
  joka aukeaa Chromen Custom Tabiin. Kirjautuminen jaetaan IndexedDB:n kautta.
- `signInWithRedirect` jätetään tarkoituksella käyttämättä, koska se jää
  silmukkaan.
- Firebase-app on nimetty (`treenitilastointi`), koska GitHub Pagesin origin
  on yhteinen muiden sovellusten kanssa.
