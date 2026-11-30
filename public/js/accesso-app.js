// Pagina aperta dall'app Android in una scheda di Chrome: accesso con Google (Firebase),
// poi un codice monouso torna all'app. Il codice vale solo insieme al segreto che l'app
// ha tenuto per sé (sfida PKCE nel frammento #c=…), quindi intercettarlo non serve a nulla.
const APP_PACKAGE = 'it.ubiquint.mfadhd';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('msg').textContent = text; };
const challenge = new URLSearchParams(location.hash.slice(1)).get('c') || '';

async function post(url, body) {
  const res = await fetch(`/api${url}`, {
    method: 'POST', credentials: 'omit',
    headers: { 'Content-Type': 'application/json', 'X-DQ': '1' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Errore ${res.status}`);
  return data;
}

function backToApp(code) {
  const url = `intent://accesso?code=${encodeURIComponent(code)}#Intent;scheme=mfadhd;package=${APP_PACKAGE};end`;
  const back = $('back');
  back.href = url;
  back.hidden = false;
  $('go').hidden = true;
  say('Fatto! Se l\'app non si apre da sola, tocca il pulsante.');
  location.href = url;
}

async function main() {
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) {
    say('Questa pagina si apre dall\'app: torna nell\'app e tocca "Accedi con Google".');
    return;
  }
  // Il frammento non serve più nella barra degli indirizzi.
  history.replaceState(null, '', location.pathname);
  let cfg = null;
  try {
    cfg = (await (await fetch('/api/status', { credentials: 'omit' })).json()).firebase;
  } catch { /* gestito sotto */ }
  if (!cfg) {
    say('L\'accesso con Google non è ancora configurato sul server.');
    return;
  }
  const go = $('go');
  go.hidden = false;
  go.addEventListener('click', async () => {
    go.disabled = true;
    say('Scegli il tuo account Google…');
    try {
      const fb = await import('/vendor/firebase-auth.js');
      const idToken = await fb.googleSignIn(cfg);
      const { code } = await post('/auth/handoff', { idToken, challenge });
      // Niente sessione lasciata in Chrome: il telefono potrebbe essere condiviso.
      await fb.googleSignOut(cfg);
      backToApp(code);
    } catch (e) {
      go.disabled = false;
      const closed = /popup-closed|cancelled-popup/.test(String(e?.code || e?.message));
      say(closed ? 'Accesso annullato: tocca di nuovo per riprovare.' : `Non è andata: ${e.message || e}. Riprova.`);
    }
  });
}

main();
