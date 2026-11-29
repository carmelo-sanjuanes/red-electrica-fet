// Adaptador de la API de better-sqlite3 sobre sql.js (SQLite compilado a WebAssembly).
// Permite ejecutar en el navegador exactamente las mismas consultas del servidor.

let SQL = null;
/** Se llama una vez, antes de abrir la base de datos. */
export function setSqlJs(instance) {
  SQL = instance;
}

/** Se invoca tras cada escritura confirmada (para guardar la demo en el navegador). */
let onWrite = () => {};
export function setWriteListener(fn) {
  onWrite = fn;
}

function normalize(value) {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'bigint') return Number(value);
  return value;
}

function bindArgs(args) {
  if (
    args.length === 1 &&
    args[0] &&
    typeof args[0] === 'object' &&
    !Array.isArray(args[0]) &&
    !(args[0] instanceof Uint8Array)
  ) {
    const named = {};
    for (const [k, v] of Object.entries(args[0])) named[`@${k}`] = normalize(v);
    return named;
  }
  return args.flat().map(normalize);
}

function wrapError(err) {
  const message = String(err?.message ?? err);
  if (/constraint failed/i.test(message)) {
    const e = new Error(message);
    e.code = /UNIQUE/i.test(message) ? 'SQLITE_CONSTRAINT_UNIQUE' : 'SQLITE_CONSTRAINT';
    return e;
  }
  return err;
}

class Statement {
  constructor(owner, sql) {
    this.owner = owner;
    this.sql = sql;
    this.plucked = false;
  }

  pluck(on = true) {
    this.plucked = on;
    return this;
  }

  #query(args, limit) {
    const st = this.owner.raw.prepare(this.sql);
    try {
      st.bind(bindArgs(args));
      const rows = [];
      while (st.step()) {
        rows.push(this.plucked ? st.get()[0] : st.getAsObject());
        if (rows.length === limit) break;
      }
      return rows;
    } catch (err) {
      throw wrapError(err);
    } finally {
      st.free();
    }
  }

  all(...args) {
    return this.#query(args, Infinity);
  }

  get(...args) {
    return this.#query(args, 1)[0];
  }

  run(...args) {
    const st = this.owner.raw.prepare(this.sql);
    try {
      st.run(bindArgs(args));
    } catch (err) {
      throw wrapError(err);
    } finally {
      st.free();
    }
    const changes = this.owner.raw.getRowsModified();
    this.owner.changed();
    return { changes, lastInsertRowid: 0 };
  }
}

export default class Database {
  constructor(_path, options = {}) {
    if (!SQL) throw new Error('sql.js no está inicializado');
    this.raw = options.data ? new SQL.Database(options.data) : new SQL.Database();
    this.depth = 0;
    this.dirty = false;
  }

  changed() {
    this.dirty = true;
    if (this.depth === 0) this.flush();
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    onWrite(this);
  }

  pragma(text) {
    if (/journal_mode|busy_timeout|synchronous/i.test(text)) return;
    this.raw.exec(`PRAGMA ${text}`);
  }

  exec(sql) {
    try {
      this.raw.exec(sql);
    } catch (err) {
      throw wrapError(err);
    }
    this.changed();
    return this;
  }

  prepare(sql) {
    return new Statement(this, sql);
  }

  transaction(fn) {
    const run = (...args) => {
      if (this.depth > 0) return fn(...args);
      this.raw.exec('BEGIN');
      this.depth++;
      try {
        const result = fn(...args);
        this.depth--;
        this.raw.exec('COMMIT');
        this.flush();
        return result;
      } catch (err) {
        this.depth--;
        this.raw.exec('ROLLBACK');
        this.dirty = false;
        throw err;
      }
    };
    run.immediate = run;
    run.deferred = run;
    run.exclusive = run;
    return run;
  }

  /** Copia binaria de la base de datos (para guardarla en el navegador). */
  serialize() {
    const bytes = this.raw.export();
    this.raw.exec('PRAGMA foreign_keys = ON');
    return bytes;
  }

  close() {
    this.raw.close();
  }
}
