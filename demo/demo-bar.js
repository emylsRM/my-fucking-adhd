// Barra della demo: cambio profilo al volo e promemoria simulati.
import { demo } from './mock-api.js';
import { toast, sound } from '../public/js/ui.js';

export function mountDemoBar(ctx, { enterApp }) {
  document.body.classList.add('has-demo');
  const bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.innerHTML = '<span>🧪 DEMO</span><button data-d="2">🦊 Vista Leo</button><button data-d="1">🦉 Vista Papà</button><button data-d="3">🐺 Vista Marco</button>'
    + '<button data-d="nudge">🔔 Simula promemoria</button><button data-d="reset">↺ Ricomincia</button>';
  document.body.prepend(bar);
  const go = async (mid) => {
    demo.loginAs(mid);
    Object.assign(ctx.S, { quests: null, settings: null, mood: null });
    await enterApp();
  };
  bar.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset.d;
    if (d === 'nudge') {
      const speech = demo.simulateNudge();
      if (!speech) { toast('Nessuna missione da ricordare', 'Leo ha completato tutto!'); return; }
      sound.chime();
      toast('🔊 Alexa in cameretta dice:', `«${speech}»`, { ms: 6000 });
      if (demo.current() === 2) ctx.refresh();
      else toast('Il promemoria è arrivato sul telefono di Leo', 'Passa alla vista Leo per vederlo.');
    } else if (d === 'reset') {
      demo.reset();
      await go(demo.current());
      toast('Demo ripristinata ↺');
    } else {
      await go(Number(d));
    }
  });
}
