// Testi dell'app. Regole di tono (vedi LINEE-GUIDA.md):
// - mai "devi", "ancora non hai...", "sempre", "mai": niente rimproveri né etichette;
// - promemoria brevi, neutri, al presente, con una via d'uscita ("Mi serve una mano");
// - lodi specifiche (si nomina l'azione), immediate e sincere;
// - al genitore si suggerisce un'azione calma, non un altro sollecito.

const pick = (arr, i) => arr[Math.min(i, arr.length - 1)];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));

const CHILD_NUDGES = [
  'È l\'ora della missione «{title}» {icon} Pochi minuti e sei a posto!',
  'Piccolo promemoria amichevole: «{title}» ti aspetta {icon}',
  'Ehi {name}, «{title}» è ancora lì. Un passo alla volta 💪',
  'Se ti blocchi va benissimo chiedere: premi «Mi serve una mano» 🙋',
  '{monster} si sta gonfiando… «{title}» lo fa rimpicciolire 😉',
  'Ultimo promemoria per «{title}». Ci sei tu al comando 🎮',
];

const CHILD_SPEECH = [
  '{name}, è l\'ora della missione {title}. Quando hai finito, segnala nell\'app.',
  '{name}, piccolo promemoria: la missione {title} ti aspetta.',
  '{name}, la missione {title} è ancora aperta. Un passo alla volta.',
  '{name}, se ti serve una mano con {title}, puoi chiederla dall\'app.',
  '{name}, la missione {title} fa rimpicciolire {monster}. Ce la fai.',
  '{name}, ultimo promemoria per {title}.',
];

export function nudgeText(i, v) {
  return { title: `${v.icon} ${v.title}`, body: fill(pick(CHILD_NUDGES, i), v), speech: fill(pick(CHILD_SPEECH, i), v) };
}

// Modalità rigorosa: il promemoria continua finché il genitore conferma.
export function waitingConfirmText(v) {
  return {
    title: `⏳ ${v.title}`,
    body: fill('Hai segnato «{title}» come fatta ✅ Il promemoria si ferma appena arriva la conferma.', v),
    speech: fill('{name}, la missione {title} è segnata come fatta. Il promemoria si ferma appena arriva la conferma.', v),
  };
}

export function claimedForParent(v) {
  return {
    title: `✅ ${v.name}: ${v.title}`,
    body: fill('{name} dice di aver completato «{title}» {icon}. Dai un\'occhiata e conferma: una lode subito vale doppio!', v),
    speech: fill('{name} ha completato la missione {title}. Conferma dall\'app.', v),
  };
}

export function claimedReminderForParent(v) {
  return {
    title: `⏳ In attesa: ${v.title}`,
    body: fill('«{title}» di {name} aspetta ancora la tua conferma.', v),
  };
}

export function escalationForParent(v) {
  return {
    title: `🤝 ${v.name} e «${v.title}»`,
    body: fill('{name} non è ancora partito con «{title}». Forse gli serve un aiuto per iniziare: un invito calmo, da vicino, funziona meglio di un altro promemoria.', v),
  };
}

export function helpForParent(v) {
  return {
    title: `🙋 ${v.name} chiede una mano`,
    body: fill('{name} ha chiesto aiuto con «{title}». I promemoria sono in pausa finché non riprendi tu la missione.', v),
    speech: fill('{name} chiede una mano con la missione {title}.', v),
  };
}

// ---------- Guardiani ----------
export const SPELL = 'Adesto, Custos!';

export function summonForGuardian(v) {
  return {
    title: `✨ ${v.name} ti evoca!`,
    body: fill(`«${SPELL}» {name} chiede il tuo aiuto con «{title}» {icon}. Tocca «Arrivo!» per rispondere.`, v),
    speech: fill('{guardian}, {name} ti evoca come Guardiano per la missione {title}.', v),
  };
}

export function summonInfoForParent(v) {
  return { title: `✨ ${v.name} ha evocato ${v.guardian}`, body: fill('Per «{title}» ha chiamato {guardian}. Se non risponde, ti avviso.', v) };
}

export function guardianComingForChild(v) {
  return { title: `🛡️ ${v.guardian} sta arrivando!`, body: fill('L\'incantesimo ha funzionato: {monster} si rimpicciolisce. Intanto respira, non sei solo.', v) };
}

export function guardianBusyForChild(v) {
  return { title: `${v.guardian} ora non può`, body: 'Prova con un altro Guardiano, oppure ho già avvisato mamma e papà 🙋' };
}

export function guardianThanks(v) {
  return { title: `✨ Il tuo aiuto ha funzionato! +${v.xp} XP`, body: fill('{name} ha completato «{title}» grazie a te. Sei un vero Guardiano 🛡️', v) };
}

export function validatedForChild(v) {
  const extra = v.bonuses?.length ? ` (${v.bonuses.join(', ')})` : '';
  return {
    title: `🎉 +${v.xp} XP · +${v.gems} 💎`,
    body: v.praise ? `${v.praise}${extra}` : fill('Missione «{title}» convalidata! Grande!', v) + extra,
  };
}

export function rejectedForChild(v) {
  return {
    title: `🧩 Quasi! ${v.title}`,
    body: v.note ? `Ci sei quasi: ${v.note}` : 'Ci sei quasi, manca solo un dettaglio 👀',
  };
}

export function levelUpText(v) {
  return { title: `🆙 LIVELLO ${v.level}!`, body: `Sei diventato «${v.levelTitle}». Il mostro dello stress trema 😄` };
}

export function monsterCalmedText(v) {
  return { title: `🐭 ${v.monster} è diventato minuscolo!`, body: `Ridotto al minimo: forziere della settimana aperto, +${v.gems} 💎 per tutta la squadra.` };
}

export const PRAISE_CHIPS = [
  'Ottimo lavoro con «{title}»! 💪',
  'Fatto da solo: grande! ⭐',
  'Si vede l\'impegno, bravo 👏',
  'Grazie, mi hai dato una mano 🙏',
];

export const REJECT_CHIPS = [
  'Manca un dettaglio, dai un\'occhiata 👀',
  'Ricontrolla la lista dei passi ✔️',
  'Lo finiamo insieme tra 5 minuti? 🤝',
];

export const ENCOURAGE_CHIPS = [
  'Sono fiero di te, oggi più che mai 💙',
  'Ho notato quanto ti sei impegnato. Grazie!',
  'Qualunque cosa succeda, siamo una squadra 🤝',
  'Mi piace un sacco passare tempo con te',
];

export const CALM_TIPS = [
  { icon: '🌬️', text: 'Respira con il cerchio: dentro 4, fermo 4, fuori 6.' },
  { icon: '🚶', text: 'Muovi il corpo 2 minuti: salti, stretching, un giro di casa.' },
  { icon: '💧', text: 'Un bicchiere d\'acqua fresca fa più di quanto pensi.' },
  { icon: '🎧', text: 'Una canzone che ti piace, a occhi chiusi.' },
  { icon: '🧩', text: 'Missione grossa? Fai solo il primo passo. Poi si vede.' },
  { icon: '🗣️', text: 'Dillo con parole tue a qualcuno: "Sono stressato perché…"' },
];

export { fill };
