// Il mostro dello stress della famiglia. Cresce quando i genitori devono
// intervenire di persona, si rimpicciolisce con le missioni completate.
// Stadio 0 = minuscolo e timoroso … stadio 4 = enorme e mostruoso.

const COLORS = ['#c4bcff', '#a99cff', '#8b7bff', '#a04ed6', '#c2316b'];
const INK = ['#2b2466', '#2b2466', '#1d1650', '#2a0f3d', '#2a0717'];

export function monsterSvg(stage = 2, ratio = 0.3) {
  const c = COLORS[stage];
  const ink = INK[stage];
  const scale = (0.5 + 0.6 * Math.max(0, Math.min(1, ratio))).toFixed(3);
  const horns = [
    'M44 30 L42 22 L50 27 Z M76 30 L78 22 L70 27 Z',
    'M42 30 L39 19 L50 26 Z M78 30 L81 19 L70 26 Z',
    'M40 30 L34 14 L50 25 Z M80 30 L86 14 L70 25 Z',
    'M38 32 L28 8 L50 24 Z M82 32 L92 8 L70 24 Z',
    'M36 34 L20 2 L50 23 Z M84 34 L100 2 L70 23 Z',
  ][stage];
  const brows = [
    `<path d="M36 50 L52 45 M84 50 L68 45" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`,
    `<path d="M37 49 L53 47 M83 49 L67 47" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`,
    `<path d="M38 51 L54 51 M82 51 L66 51" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`,
    `<path d="M36 47 L54 55 M84 47 L66 55" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M33 44 L55 57 M87 44 L65 57" stroke="${ink}" stroke-width="6" stroke-linecap="round"/>`,
  ][stage];
  const pupil = stage === 0 ? 2.6 : stage === 4 ? 5 : 4.4;
  const px = stage === 0 ? -4 : stage >= 3 ? 2 : 0; // lo sguardo: sfuggente da piccolo, fisso da grande
  const eyeFill = stage === 4 ? '#ffd7de' : '#fff';
  const eyes = `<circle cx="46" cy="64" r="${stage === 0 ? 10.5 : 9.5}" fill="${eyeFill}"/><circle cx="74" cy="64" r="${stage === 0 ? 10.5 : 9.5}" fill="${eyeFill}"/>
    <circle cx="${46 + px}" cy="66" r="${pupil}" fill="${stage === 4 ? '#8a0f2c' : '#15112e'}"/><circle cx="${74 + px}" cy="66" r="${pupil}" fill="${stage === 4 ? '#8a0f2c' : '#15112e'}"/>
    <circle cx="${44 + px}" cy="62" r="1.6" fill="#fff"/><circle cx="${72 + px}" cy="62" r="1.6" fill="#fff"/>`;
  const mouth = [
    `<path d="M50 86 q3 -3 5 0 t5 0 t5 0 t5 0" stroke="${ink}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    `<ellipse cx="60" cy="86" rx="4.5" ry="5" fill="${ink}"/>`,
    `<path d="M49 86 L71 86" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`,
    `<path d="M45 90 Q60 78 75 90" stroke="${ink}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`,
    `<path d="M40 82 Q60 72 80 82 L80 96 Q60 106 40 96 Z" fill="${ink}"/>
     <path d="M42 83 L47 91 L52 80 L57 90 L62 79 L67 90 L72 80 L77 89 L79 82 Z" fill="#fff"/>
     <path d="M43 96 L48 89 L53 98 L58 90 L63 99 L68 90 L73 97 L77 91 L78 96 Q60 104 43 96 Z" fill="#fff"/>`,
  ][stage];
  const extra = [
    // goccia di sudore: è un po' spaventato
    '<path class="drop" d="M90 44 q5 8 0 11 q-5 -3 0 -11z" fill="#8fd3ff"/>',
    '<path class="drop" d="M88 46 q4 7 0 9 q-4 -2 0 -9z" fill="#8fd3ff" opacity=".8"/>',
    '',
    '<path class="cloud" d="M10 42 q-6 -6 0 -12 q6 -6 0 -12" stroke="#c9c5e8" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>',
    `<g class="cloud"><path d="M74 6 a10 10 0 0 1 19 -4 a9 9 0 0 1 16 7 a8 8 0 0 1 -2 15 h-29 a9 9 0 0 1 -4 -18z" fill="#4b4f6a"/>
       <path d="M92 24 l-6 10 h7 l-5 11" stroke="#ffd34d" stroke-width="3" fill="none" stroke-linejoin="round"/></g>
     <path class="cloud" d="M8 44 q-7 -7 0 -14 q7 -7 0 -14" stroke="#ffb3c2" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>`,
  ][stage];
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <g transform="translate(60 112) scale(${scale}) translate(-60 -112)"><g class="body ${stage === 0 ? 'tremble' : ''}">
      <ellipse cx="60" cy="112" rx="34" ry="5" fill="rgba(0,0,0,.25)"/>
      <path d="${horns}" fill="${c}" stroke="rgba(0,0,0,.2)" stroke-width="2" stroke-linejoin="round"/>
      <path d="M60 22 C90 22 106 46 106 72 C106 98 86 110 60 110 C34 110 14 98 14 72 C14 46 30 22 60 22 Z" fill="${c}"/>
      <path d="M60 22 C90 22 106 46 106 72 C106 98 86 110 60 110 C34 110 14 98 14 72 C14 46 30 22 60 22 Z" fill="url(#gl${stage})" opacity=".5"/>
      <defs><radialGradient id="gl${stage}" cx=".35" cy=".25" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      ${brows}${eyes}${mouth}
    </g></g>${extra}</svg>`;
}
