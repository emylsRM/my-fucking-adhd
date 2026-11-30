// Crea dist/dayquest-demo.html: l'interfaccia vera con un'API simulata, in un solo file.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const demoPlugin = {
  name: 'demo-api',
  setup(build) {
    build.onResolve({ filter: /^\.\/api\.js$/ }, (a) => (a.importer.includes(`${path.sep}public${path.sep}js${path.sep}`)
      ? { path: path.join(ROOT, 'demo', 'mock-api.js') } : undefined));
    build.onResolve({ filter: /^\.\/demo-bar\.js$/ }, () => ({ path: path.join(ROOT, 'demo', 'demo-bar.js') }));
  },
};

const out = await esbuild.build({
  entryPoints: [path.join(ROOT, 'public', 'js', 'app.js')],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2020', charset: 'utf8', plugins: [demoPlugin],
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync(path.join(ROOT, 'public', 'css', 'app.css'), 'utf8');
const icon = fs.readFileSync(path.join(ROOT, 'public', 'icons', 'icon.svg')).toString('base64');
const html = `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0e0f24"><title>My F*cking ADHD – demo</title>
<link rel="icon" href="data:image/svg+xml;base64,${icon}">
<style>${css}</style></head>
<body><main id="app" aria-live="polite"></main><div id="toasts"></div>
<script>${js}</script></body></html>
`;
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist', 'mfadhd-demo.html'), html);
console.log(`dist/mfadhd-demo.html (${Math.round(html.length / 1024)} KB)`);
