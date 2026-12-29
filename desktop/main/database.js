import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { constants, DatabaseSync } from 'node:sqlite';

const safeName = /^[\w-]+(?:\.[\w-]+)*$/;
const keptStatements = 120;

const value = given => (given === undefined ? null : typeof given === 'boolean' ? Number(given) : given);

/**
 * What the window writes in SQL stays in its database: with ATTACH, or VACUUM INTO, it could read or write any file of the listener.
 * VACUUM uses a database without a name for itself. @param {number} action @param {string | null} place
 */
const stayInside = (action, place) => (action === constants.SQLITE_ATTACH && place !== '' ? constants.SQLITE_DENY : constants.SQLITE_OK);

/** The databases of the app: the library, with the same file as on a phone, and what AsyncStorage keeps there. */
export function createDatabases(folder) {
  mkdirSync(folder, { recursive: true });
  const connections = new Map();

  function open(name) {
    if (!safeName.test(name)) throw new Error('Ese nombre no es de una base de datos.');
    const known = connections.get(name);
    if (known) {
      // The page that was in the middle of something is gone: it was opened again.
      if (known.db.isTransaction) known.db.exec('ROLLBACK');
      return known;
    }
    const connection = { db: new DatabaseSync(join(folder, name)), statements: new Map() };
    connection.db.setAuthorizer(stayInside);
    connections.set(name, connection);
    return connection;
  }
  const of = name => connections.get(name) ?? open(name);
  function statement(name, sql) {
    const { db, statements } = of(name);
    const known = statements.get(sql);
    if (known) return known;
    if (statements.size >= keptStatements) statements.delete(statements.keys().next().value);
    const prepared = db.prepare(sql);
    statements.set(sql, prepared);
    return prepared;
  }

  const entries = 'storage.db';
  const storage = () => {
    if (!connections.has(entries)) {
      open(entries).db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE IF NOT EXISTS entries (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    }
    return entries;
  };

  return {
    calls: {
      open(name) { open(name); },
      exec(name, sql) { of(name).db.exec(sql); },
      run(name, sql, params = []) {
        const { changes, lastInsertRowid } = statement(name, sql).run(...params.map(value));
        return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
      },
      all: (name, sql, params = []) => statement(name, sql).all(...params.map(value)),
      close(name) {
        connections.get(name)?.db.close();
        connections.delete(name);
      },
    },
    storage: {
      keys: () => statement(storage(), 'SELECT key FROM entries').all().map(row => row.key),
      get: key => statement(storage(), 'SELECT value FROM entries WHERE key=?').get(key)?.value ?? null,
      set(key, text) { statement(storage(), 'INSERT OR REPLACE INTO entries(key,value) VALUES(?,?)').run(key, text); },
      remove(key) { statement(storage(), 'DELETE FROM entries WHERE key=?').run(key); },
    },
    closeAll() {
      for (const { db } of connections.values()) {
        try { db.close(); } catch { /* It was closed. */ }
      }
      connections.clear();
    },
  };
}
