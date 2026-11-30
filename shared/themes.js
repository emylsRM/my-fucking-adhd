// Temi grafici: ognuno sceglie il suo (vale per il suo profilo, su tutti i suoi dispositivi).
// I colori e i caratteri stanno in public/css/app.css, sotto [data-theme="…"].
export const THEMES = [
  { id: 'diario', name: 'Diario', note: 'quadretti ed evidenziatore' },
  { id: 'cyber', name: 'Cyber', note: 'terminale al neon' },
  { id: 'margherite', name: 'Margherite', note: 'un prato in fiore' },
  { id: 'estate', name: 'Estate', note: 'sole, sabbia e onde' },
  { id: 'autunno', name: 'Autunno', note: 'foglie e zucche' },
  { id: 'inverno', name: 'Inverno', note: 'neve e ghiaccio' },
  { id: 'scacchi', name: 'Scacchi', note: 'bianco, nero e cavalli' },
  { id: 'arcano', name: 'Arcano', note: 'carte incantate e rune' },
];

export const THEME_IDS = THEMES.map((t) => t.id);
export const DEFAULT_THEME = 'diario';
export const validTheme = (t) => (THEME_IDS.includes(t) ? t : DEFAULT_THEME);
