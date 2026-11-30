// Driver SQLite per Cloudflare: lo storage SQL di un Durable Object, con la
// stessa interfaccia di better-sqlite3 usata dal resto del server.
const NAMED = /(?<![\w@:$])[@:$]([A-Za-z_]\w*)/g;
const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) && !(v instanceof ArrayBuffer);

// better-sqlite3 accetta anche parametri con nome (@nome): qui diventano posizionali.
function bind(src, args) {
  if (args.length === 1 && isPlainObject(args[0])) {
    const obj = args[0];
    const values = [];
    const text = src.replace(NAMED, (_, name) => { values.push(obj[name]); return '?'; });
    return [text, values.map(fix)];
  }
  return [src, args.map(fix)];
}
const fix = (v) => (v === undefined ? null : v);

// I BLOB arrivano come ArrayBuffer: li restituiamo come Buffer, come better-sqlite3.
function rowOut(row) {
  if (!row) return row;
  for (const k of Object.keys(row)) if (row[k] instanceof ArrayBuffer) row[k] = Buffer.from(row[k]);
  return row;
}

export function doDatabase(storage) {
  const sql = storage.sql;
  const run = (src, args) => { const [t, v] = bind(src, args); return sql.exec(t, ...v); };
  return {
    prepare(src) {
      return {
        get: (...a) => rowOut(run(src, a).toArray()[0]),
        all: (...a) => run(src, a).toArray().map(rowOut),
        run: (...a) => {
          run(src, a);
          const r = sql.exec('SELECT changes() AS c, last_insert_rowid() AS id').one();
          return { changes: r.c, lastInsertRowid: r.id };
        },
      };
    },
    exec(src) { sql.exec(src); },
    transaction(fn) { return (...a) => storage.transactionSync(() => fn(...a)); },
    // WAL e chiavi esterne sono gestiti da Cloudflare.
    pragma(text) {
      if (/^\s*(journal_mode|foreign_keys)\b/i.test(text)) return [];
      return sql.exec(`PRAGMA ${text}`).toArray();
    },
  };
}
