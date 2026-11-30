// Principi della guida genitori, con le fonti da cui derivano.
const SRC = {
  aap: { label: 'AAP 2019 – Linea guida ADHD (Pediatrics)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7067282/' },
  cdcPt: { label: 'CDC – Parent training in behavior management', url: 'https://www.cdc.gov/adhd/treatment/behavior-therapy.html' },
  cdcTips: { label: 'CDC – Trattamento e consigli ai genitori', url: 'https://www.cdc.gov/adhd/treatment/index.html' },
  chadd: { label: 'CHADD – Behavioral therapy', url: 'https://chadd.org/about-adhd/treatment/behavioral-therapy/' },
  nice: { label: 'NICE NG87 – Rationale', url: 'https://www.nice.org.uk/guidance/ng87/chapter/Rationale-and-impact' },
  stand: { label: 'Sibley et al. – STAND (parent–teen + MI)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4949080/' },
  standLong: { label: 'STAND – follow-up a 3 anni', url: 'https://self-regulationlab.fiu.edu/publications-and-presentations/1-s2.0-s0890856724019488-2.pdf' },
  micro: { label: 'Sibley et al. – micromanagement e autonomia', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5625835/' },
  barkley: { label: 'Barkley 1997 – inibizione e funzioni esecutive', url: 'https://sciences.ucf.edu/psychology/childrenslearningclinic/wp-content/uploads/sites/24/2013/08/Barkley-1997-Psych-Bulletin.pdf' },
  hc: { label: 'AAP HealthyChildren – Behavior therapy', url: 'https://www.healthychildren.org/English/health-issues/conditions/adhd/Pages/Behavior-Therapy-Parent-Training.aspx' },
};

export const GUIDE = [
  {
    icon: '🎯',
    title: 'Aiuti esterni nel momento in cui serve agire',
    text: 'Nel modello di Barkley l\'ADHD è soprattutto una difficoltà di autoregolazione e di funzioni esecutive: il ragazzo spesso sa cosa fare, ma fatica a farlo al momento giusto. Per questo aiutano promemoria, timer visivi e liste di passi messi proprio lì, nel punto in cui l\'azione deve avvenire, invece di spiegazioni o prediche.',
    app: 'Promemoria all\'orario della missione (telefono e Alexa), timer visivo con tempo stimato e passi da spuntare uno alla volta.',
    sources: [SRC.barkley],
  },
  {
    icon: '⭐',
    title: 'Rinforzo positivo, subito e spesso',
    text: 'Il parent training comportamentale, raccomandato dalle linee guida, insegna a rafforzare i comportamenti desiderati con lodi e privilegi dati subito dopo l\'azione. Un sistema a punti o gettoni aiuta a tenerne traccia, e va usato con costanza nel tempo.',
    app: 'XP e gemme arrivano alla conferma, con una lode specifica; le gemme si spendono in premi concordati. Niente punti tolti.',
    sources: [SRC.cdcPt, SRC.hc, SRC.aap],
  },
  {
    icon: '🗓️',
    title: 'Routine prevedibili',
    text: 'I ragazzi con ADHD stanno meglio quando la giornata è prevedibile: stessi orari, dalla sveglia al momento di andare a letto, e regole chiare.',
    app: 'Le missioni si ripetono negli stessi giorni e orari; la timeline mostra in anticipo cosa arriva dopo.',
    sources: [SRC.cdcTips, SRC.chadd],
  },
  {
    icon: '🤝',
    title: 'Con gli adolescenti: collaborazione e autonomia',
    text: 'Per gli adolescenti i programmi con più evidenze lavorano con genitore e ragazzo insieme: obiettivi negoziati, accordi scritti, colloquio motivazionale. STAND, per esempio, ha mostrato benefici anche a distanza di anni, compresi meno conflitti tra genitori e figli. Il controllo minuzioso, al contrario, rischia di togliere spazio all\'autonomia.',
    app: 'Il ragazzo propone premi e ne negoziate il costo; può rinviare una volta, chiedere aiuto, tenere privato il suo umore. Anche i genitori hanno missioni che convalida lui.',
    sources: [SRC.stand, SRC.standLong, SRC.micro],
  },
  {
    icon: '🧘',
    title: 'Scegliere le battaglie',
    text: 'Le linee guida sul parent training suggeriscono di lodare spesso i comportamenti adeguati e di non dare attenzione a quelli fastidiosi ma innocui, preferendo premi e conseguenze non punitive.',
    app: 'Le missioni non completate non tolgono nulla: "domani si riparte". Puoi giustificare una missione senza penalità. Dopo troppi promemoria l\'app smette di insistere e chiede a te un intervento calmo e di persona.',
    sources: [SRC.chadd],
  },
  {
    icon: '🐉',
    title: 'Il mostro è il problema, non tuo figlio',
    text: 'Il mostro dello stress appartiene a tutta la famiglia: cresce quando dovete intervenire di persona, si rimpicciolisce con ogni missione (di più se fatta in autonomia). Al ragazzo non vengono mai tolti XP o gemme, e rimpicciolirlo è volutamente più facile che farlo crescere. I grafici dettagliati sugli interventi li vedete solo voi: servono a capire quali missioni vanno spezzate o rinegoziate, non a contare gli errori.',
    app: 'Registra un intervento con "🗣️ Gliel\'ho ricordato io" solo quando sei davvero dovuto intervenire. Chiedere aiuto non fa crescere il mostro.',
    sources: [SRC.chadd, SRC.stand],
  },
  {
    icon: '💬',
    title: 'Comunicazione positiva',
    text: 'Tra le abilità che il parent training insegna ci sono la comunicazione positiva (attenzione piena, ascolto), il rinforzo positivo e una struttura coerente.',
    app: 'Tutti i testi dell\'app evitano "devi", "ancora" e "sempre"; i messaggi di incoraggiamento ti ricordano di nominare l\'azione precisa.',
    sources: [SRC.cdcPt, SRC.chadd],
  },
  {
    icon: '🫶',
    title: 'Chiedere supporto non è un fallimento',
    text: 'NICE sottolinea che un invito a un percorso di parent training non significa essere cattivi genitori, e che i genitori di ragazzi con ADHD spesso si sentono isolati: il supporto di gruppo è previsto. Anche lo stress dei genitori conta.',
    app: 'La missione "tempo speciale insieme" e la classifica di famiglia ricordano che si gioca tutti nella stessa squadra.',
    sources: [SRC.nice],
  },
  {
    icon: '🩺',
    title: 'Un tassello di un percorso più ampio',
    text: 'Le linee guida raccomandano un approccio multimodale, adattato all\'età e guidato da professionisti: interventi comportamentali, supporto scolastico e, quando indicato, farmaci.',
    app: 'Usa l\'app insieme ai consigli del neuropsichiatra o dello psicoterapeuta che segue tuo figlio.',
    sources: [SRC.aap, SRC.cdcTips],
  },
];
