/**
 * Yhteys Google Sheetsiin Apps Script -rajapinnan kautta.
 *
 * POST-runko lähetetään text/plain-tyyppisenä tarkoituksella: JSON-tyyppi
 * saisi selaimen tekemään CORS-esitarkistuksen, jota Apps Script ei tue.
 */

const Sheets = (function () {

  const AIKAKATKAISU_MS = 20000;

  function osoite() {
    const url = Store.haeUrl();
    if (!url) throw new Error('Palvelinosoite puuttuu — käy asetuksissa');
    return url;
  }

  function token() {
    const arvo = Store.haeToken();
    if (!arvo) throw new Error('Token puuttuu — käy asetuksissa');
    return arvo;
  }

  /** Katkaisee roikkuvan pyynnön, jottei käyttöliittymä jää odottamaan. */
  function aikakatkaisulla(promise) {
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error('Palvelin ei vastannut ajoissa'));
        }, AIKAKATKAISU_MS);
      })
    ]);
  }

  function kasitteleVastaus(vastaus) {
    if (!vastaus.ok) {
      throw new Error('Palvelin vastasi virheellä ' + vastaus.status);
    }
    return vastaus.json().then(function (data) {
      if (!data || data.ok !== true) {
        throw new Error((data && data.virhe) || 'Tuntematon virhe');
      }
      return data;
    });
  }

  function get(parametrit) {
    const kysely = Object.keys(parametrit)
      .map(function (avain) {
        return encodeURIComponent(avain) + '=' + encodeURIComponent(parametrit[avain]);
      })
      .join('&');

    return aikakatkaisulla(
      fetch(osoite() + '?' + kysely, { method: 'GET', redirect: 'follow' })
    ).then(kasitteleVastaus);
  }

  function post(runko) {
    return aikakatkaisulla(
      fetch(osoite(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(runko),
        redirect: 'follow'
      })
    ).then(kasitteleVastaus);
  }

  // ─── Rajapinnan kutsut ──────────────────────────────────────────────

  /** Yhteystesti. Ei vaadi tokenia, mutta kertoo täsmääkö se. */
  function ping(urlOhitus, tokenOhitus) {
    const url = (urlOhitus || Store.haeUrl() || '').trim();
    if (!url) return Promise.reject(new Error('Palvelinosoite puuttuu'));

    const t = (tokenOhitus !== undefined ? tokenOhitus : Store.haeToken() || '').trim();

    return aikakatkaisulla(
      fetch(url + '?action=ping&token=' + encodeURIComponent(t),
            { method: 'GET', redirect: 'follow' })
    ).then(kasitteleVastaus);
  }

  /** Liikelista ja historia sovelluksen käynnistystä varten. */
  function bootstrap() {
    return get({ action: 'bootstrap', token: token() });
  }

  /**
   * Lähettää kirjaukset. Palvelin kirjoittaa saman ID:n rivit uusiksi,
   * joten sama kutsu käy sekä uudelle kirjaukselle että muokkaukselle.
   */
  function tallenna(kirjaukset) {
    return post({
      token: token(),
      action: 'save',
      entries: kirjaukset.map(function (k) {
        return {
          id: k.id,
          date: k.date,
          time: k.time,
          exercise: k.exercise,
          note: k.note || '',
          sets: k.sets
        };
      })
    });
  }

  /** Poistaa kirjaukset. Tuntematon ID ohitetaan, joten kutsu on turvallinen toistaa. */
  function poista(idt) {
    return post({ token: token(), action: 'delete', ids: idt });
  }

  function lisaaLiike(liike) {
    return post({ token: token(), action: 'addExercise', exercise: liike });
  }

  return {
    ping: ping,
    bootstrap: bootstrap,
    tallenna: tallenna,
    poista: poista,
    lisaaLiike: lisaaLiike
  };
})();
