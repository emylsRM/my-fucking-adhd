// Missioni e premi di partenza: un punto di inizio da rivedere INSIEME al
// ragazzo (le routine concordate funzionano meglio di quelle imposte).

const SCHOOL = [1, 2, 3, 4, 5];
const SCHOOL_EVE = [0, 1, 2, 3, 4];
const EVERY = [0, 1, 2, 3, 4, 5, 6];

export const QUEST_TEMPLATES = [
  { icon: '🎒', title: 'Zaino pronto e vestiti per domani', time: '20:30', days: SCHOOL_EVE, xp: 30, duration_min: 15,
    steps: ['Controlla il registro per domani', 'Libri e quaderni nello zaino', 'Astuccio completo', 'Vestiti pronti sulla sedia'] },
  { icon: '☀️', title: 'Sveglia e colazione', time: '07:00', days: SCHOOL, xp: 20, duration_min: 20,
    steps: ['Giù dal letto', 'Colazione', 'Denti lavati'] },
  { icon: '📚', title: 'Compiti: primo round da 25 minuti', time: '15:30', days: SCHOOL, xp: 30, duration_min: 30,
    steps: ['Scrivania libera', 'Telefono in un\'altra stanza', 'Timer da 25 minuti', 'Pausa di 5 minuti 🎉'] },
  { icon: '🚿', title: 'Doccia', time: '19:30', days: EVERY, xp: 15, duration_min: 15, steps: [] },
  { icon: '📵', title: 'Schermi off e relax', time: '22:00', days: EVERY, xp: 25, duration_min: 10,
    steps: ['Telefono in carica fuori dalla camera', 'Luce soffusa', 'Qualcosa di rilassante'] },
];

export const PARENT_TEMPLATES = [
  { icon: '🤝', title: '15 minuti di tempo speciale insieme', time: '18:30', days: EVERY, xp: 20, duration_min: 15,
    steps: ['Sceglie lui l\'attività', 'Niente domande sui compiti, niente correzioni', 'Commenta ciò che fa di positivo'] },
  { icon: '💬', title: 'Una lode specifica (nomina l\'azione)', time: '20:00', days: EVERY, xp: 15, duration_min: 5, steps: [] },
];

export const REWARD_TEMPLATES = [
  { icon: '🎮', title: '30 minuti extra di videogiochi', cost: 60 },
  { icon: '🍕', title: 'Scelgo io la cena', cost: 80 },
  { icon: '🛌', title: 'Mezz\'ora in più sveglio nel weekend', cost: 90 },
  { icon: '🎬', title: 'Serata film: scelgo io', cost: 100 },
  { icon: '🧹', title: 'Un pomeriggio libero da faccende', cost: 120 },
];
