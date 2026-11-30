// Informazioni sull'app: cos'è, gli studi su cui si basa, cosa gli studi NON dicono, privacy, crediti.
// Ogni voce indica quale funzione dell'app ne deriva. Le citazioni sono verificate sulle fonti
// (DOI, PubMed, siti degli editori o delle università); tenere allineato LINEE-GUIDA.md.
import { html } from './ui.js';

const doi = (d) => `https://doi.org/${d}`;

export const STUDY_GROUPS = [
  {
    title: 'Aiuti esterni nel momento in cui serve agire',
    app: 'Promemoria all\'orario, passi piccoli da spuntare, giornata sempre visibile.',
    refs: [
      { who: 'Barkley R.A. (1997)', what: 'Behavioral inhibition, sustained attention, and executive functions: constructing a unifying theory of ADHD', where: 'Psychological Bulletin 121(1): 65–94', url: doi('10.1037/0033-2909.121.1.65'),
        note: 'L\'ADHD come difficoltà di inibizione e di funzioni esecutive: il problema non è sapere cosa fare, ma farlo al momento giusto.' },
      { who: 'Reid R., Trout A.L., Schartz M. (2005)', what: 'Self-regulation interventions for children with attention deficit/hyperactivity disorder', where: 'Exceptional Children 71(4): 361–377', url: 'https://eric.ed.gov/?id=EJ697216',
        note: 'Meta-analisi: automonitoraggio e autorinforzo migliorano attenzione al compito e produttività (studi in classe).' },
    ],
  },
  {
    title: 'Il tempo si vede, non si indovina',
    app: 'Il quadrante: lo spicchio colorato è il tempo che resta, senza dover leggere numeri.',
    refs: [
      { who: 'Noreika V., Falter C.M., Rubia K. (2013)', what: 'Timing deficits in attention-deficit/hyperactivity disorder (ADHD): evidence from neurocognitive and neuroimaging studies', where: 'Neuropsychologia 51(2): 235–266', url: doi('10.1016/j.neuropsychologia.2012.09.036'),
        note: 'Rassegna: nell\'ADHD sono frequenti difficoltà nella stima e nella gestione del tempo.' },
    ],
  },
  {
    title: 'Premi subito, spesso e prevedibili',
    app: 'XP e gemme alla conferma, bonus puntualità, missioni brevi, negozio di premi concordati.',
    refs: [
      { who: 'Luman M., Oosterlaan J., Sergeant J.A. (2005)', what: 'The impact of reinforcement contingencies on AD/HD: a review and theoretical appraisal', where: 'Clinical Psychology Review 25(2): 183–213', url: doi('10.1016/j.cpr.2004.11.001'),
        note: 'Rassegna di 22 studi: i rinforzi migliorano prestazioni e motivazione, nei ragazzi con ADHD come negli altri.' },
      { who: 'Sonuga-Barke E.J.S. (2003)', what: 'The dual pathway model of AD/HD: an elaboration of neuro-developmental characteristics', where: 'Neuroscience & Biobehavioral Reviews 27(7): 593–604', url: 'https://eprints.soton.ac.uk/18285/',
        note: 'Avversione all\'attesa: le ricompense lontane pesano meno. Per questo il premio arriva subito.' },
      { who: 'van der Oord S., Tripp G. (2020)', what: 'How to improve behavioral parent and teacher training for children with ADHD: integrating empirical research on learning and motivation into treatment', where: 'Clinical Child and Family Psychology Review 23(4): 577–604', url: doi('10.1007/s10567-020-00327-z'),
        note: 'Come adattare i programmi a punti al modo in cui i ragazzi con ADHD reagiscono a premi e attese.' },
    ],
  },
  {
    title: 'Parent training comportamentale',
    app: 'Conferme del genitore, lodi suggerite, premi negoziati, routine ripetute negli stessi orari.',
    refs: [
      { who: 'Wolraich M.L. et al., American Academy of Pediatrics (2019)', what: 'Clinical practice guideline for the diagnosis, evaluation, and treatment of ADHD in children and adolescents', where: 'Pediatrics 144(4): e20192528', url: doi('10.1542/peds.2019-2528'),
        note: 'Linea guida: il parent training comportamentale è l\'intervento psicosociale raccomandato.' },
      { who: 'NICE (2018, aggiornata 2019)', what: 'Attention deficit hyperactivity disorder: diagnosis and management (NG87)', where: 'National Institute for Health and Care Excellence', url: 'https://www.nice.org.uk/guidance/ng87',
        note: 'Linea guida britannica: supporto e training per i genitori, senza colpevolizzarli.' },
      { who: 'Daley D. et al. (2014)', what: 'Behavioral interventions in attention-deficit/hyperactivity disorder: a meta-analysis of randomized controlled trials across multiple outcome domains', where: 'Journal of the American Academy of Child & Adolescent Psychiatry 53(8): 835–847', url: doi('10.1016/j.jaac.2014.05.013'),
        note: 'Meta-analisi di 32 studi: migliorano il modo di fare i genitori e i problemi di comportamento.' },
      { who: 'Evans S.W., Owens J.S., Wymbs B.T., Ray A.R. (2018)', what: 'Evidence-based psychosocial treatments for children and adolescents with attention deficit/hyperactivity disorder', where: 'Journal of Clinical Child & Adolescent Psychology 47(2): 157–198', url: doi('10.1080/15374416.2017.1390757'),
        note: 'Rassegna dei trattamenti con prove solide: training dei genitori, gestione in classe, organizzazione.' },
    ],
  },
  {
    title: 'Lodi precise, niente punizioni',
    app: 'Nessun punto tolto mai; il "Non ancora" del genitore arriva come "Quasi!" con un consiglio; lodi che nominano l\'azione.',
    refs: [
      { who: 'Leijten P. et al. (2019)', what: 'Meta-analyses: key parenting program components for disruptive child behavior', where: 'Journal of the American Academy of Child & Adolescent Psychiatry 58(2): 180–190', url: doi('10.1016/j.jaac.2018.07.900'),
        note: 'Su 154 studi: rinforzo positivo e disciplina non violenta sono le tecniche che contano di più.' },
    ],
  },
  {
    title: 'Con gli adolescenti: autonomia e accordi',
    app: 'Il ragazzo propone premi e ne negozia il costo, sceglie chi evocare in aiuto, tiene privato il suo umore.',
    refs: [
      { who: 'Sibley M.H. et al. (2016)', what: 'Parent–teen behavior therapy + motivational interviewing for adolescents with ADHD (STAND)', where: 'Journal of Consulting and Clinical Psychology 84(8): 699–712', url: doi('10.1037/ccp0000106'),
        note: 'Studio randomizzato: programma che coinvolge genitore e ragazzo insieme, con obiettivi negoziati.' },
      { who: 'Sibley M.H. et al. (2021)', what: 'Effectiveness of motivational interviewing-enhanced behavior therapy for adolescents with ADHD: a randomized community-based trial', where: 'Journal of the American Academy of Child & Adolescent Psychiatry 60(6): 745–756', url: doi('10.1016/j.jaac.2020.07.907'),
        note: 'Lo stesso approccio nei servizi territoriali: STAND sostiene i genitori in un ruolo di supporto all\'autonomia, non di semplice controllo.' },
      { who: 'Sibley M.H., Graziano P.A., Coxe S., Page T.F., Martin P. (2025)', what: 'Three-year effects of motivational interviewing-enhanced behavior therapy for adolescents with ADHD: a randomized community-based trial', where: 'Journal of the American Academy of Child & Adolescent Psychiatry', url: 'https://self-regulationlab.fiu.edu/publications-and-presentations/1-s2.0-s0890856724019488-2.pdf',
        note: 'Follow-up a tre anni: meno conflitti genitore–ragazzo e migliori abilità di organizzazione quando il programma era seguito da terapeuti abilitati.' },
    ],
  },
  {
    title: 'Il mostro è il problema, non il ragazzo',
    app: 'Il mostro dello stress è di tutta la famiglia e si combatte insieme; al ragazzo non toglie nulla.',
    refs: [
      { who: 'White M., Epston D. (1990)', what: 'Narrative means to therapeutic ends', where: 'W.W. Norton, New York', url: 'https://search.worldcat.org/title/20828023',
        note: 'L\'esternalizzazione: il problema diventa un\'entità separata dalla persona, contro cui si lavora insieme.' },
    ],
  },
  {
    title: 'Angolo calma',
    app: 'Respiro guidato e umore, con la scelta di condividerlo o tenerlo per sé.',
    refs: [
      { who: 'Lee Y.-C., Chen C.-R., Lin K.-C. (2022)', what: 'Effects of mindfulness-based interventions in children and adolescents with ADHD: a systematic review and meta-analysis of randomized controlled trials', where: 'International Journal of Environmental Research and Public Health 19(22): 15198', url: doi('10.3390/ijerph192215198'),
        note: 'Possibili benefici nei ragazzi con ADHD; le prove sono ancora limitate.' },
    ],
  },
];

const LIMITS = [
  'Nessuno di questi studi ha valutato My F*cking ADHD: l\'app traduce i loro principi in funzioni, ma non è un trattamento validato.',
  'XP, livelli, gemme e mostro sono una scelta di design per rendere i rinforzi immediati e visibili; non sono stati studiati in questa forma.',
  'Gli interventi comportamentali migliorano il clima in famiglia e i problemi di comportamento; quando chi valuta non sa chi ha ricevuto il trattamento, l\'effetto sui sintomi principali dell\'ADHD non si conferma (Daley et al., 2014).',
  'Nei servizi territoriali, a tre anni, STAND non ha fatto meglio delle cure abituali nel complesso; i benefici si sono visti con terapeuti abilitati (Sibley et al., 2025).',
  'Per respiro e mindfulness le prove nei ragazzi con ADHD sono ancora preliminari.',
];

const FONTS = 'Atkinson Hyperlegible Next, Kalam, Share Tech Mono, Fredoka, Lilita One, Zilla Slab, Quicksand, Playfair Display, Cinzel';

export function aboutHtml({ version, isNative }) {
  const n = STUDY_GROUPS.reduce((a, g) => a + g.refs.length, 0);
  return html`<div class="about">
    <p>My F*cking ADHD trasforma la giornata in missioni, con premi subito, un mostro dello stress da calmare in squadra e promemoria nel momento in cui servono.</p>
    <p class="small muted">${isNative ? `Versione ${version || '…'}` : 'Versione web: si aggiorna da sola.'}</p>
    <div class="bubble warm small">Non è un dispositivo medico e non sostituisce il percorso con il neuropsichiatra infantile o lo psicoterapeuta. Le linee guida raccomandano un approccio multimodale guidato da professionisti: usate l'app dentro quel percorso.</div>

    <h2 class="about-h">Gli studi su cui si basa (${n})</h2>
    ${STUDY_GROUPS.map((g) => html`<section class="about-group">
      <h3>${g.title}</h3>
      <div class="small"><b>Nell'app:</b> ${g.app}</div>
      ${g.refs.map((r) => html`<div class="ref">
        <div class="ref-who">${r.who}</div>
        <div class="ref-what">${r.what}</div>
        <div class="tiny muted">${r.where}</div>
        <div class="small">${r.note}</div>
        <a class="ext small" href="${r.url}" target="_blank" rel="noopener">Apri la fonte</a></div>`)}
    </section>`)}

    <h2 class="about-h">Cosa gli studi non dicono</h2>
    <ul class="about-list small">${LIMITS.map((l) => html`<li>${l}</li>`)}</ul>

    <h2 class="about-h">Privacy in breve</h2>
    <ul class="about-list small">
      <li>I dati stanno sul server della vostra famiglia, non vengono venduti né usati per pubblicità.</li>
      <li>Le foto sono facoltative, perdono posizione e metadati e si cancellano dopo 7 giorni.</li>
      <li>L'umore del ragazzo resta privato finché non decide lui di condividerlo.</li>
    </ul>

    <h2 class="about-h">Crediti</h2>
    <p class="small">Caratteri con licenza SIL Open Font License: ${FONTS}. Codice su
      <a class="ext" href="https://github.com/emylsRM/my-fucking-adhd" target="_blank" rel="noopener">GitHub</a>.</p>
  </div>`;
}
