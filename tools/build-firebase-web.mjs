// Compila il modulo di accesso Firebase per il browser (public/vendor/firebase-auth.js).
// Il risultato è nel repository: il server non ha bisogno di compilare nulla.
// Uso: npm ci --prefix app && node tools/build-firebase-web.mjs
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const req = createRequire(path.join(ROOT, 'app', 'package.json'));
const esbuild = req('esbuild');
await esbuild.build({
  entryPoints: [path.join(ROOT, 'web', 'firebase-auth.js')],
  bundle: true, format: 'esm', minify: true, target: 'es2020', legalComments: 'none',
  outfile: path.join(ROOT, 'public', 'vendor', 'firebase-auth.js'),
  nodePaths: [path.join(ROOT, 'app', 'node_modules')],
  banner: { js: '// Firebase JS SDK (Apache-2.0) – modulo di accesso compilato da web/firebase-auth.js' },
});
console.log('public/vendor/firebase-auth.js pronto');
