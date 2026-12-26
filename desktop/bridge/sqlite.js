import { windows } from './windows.js';

const list = params => (params.length === 1 && Array.isArray(params[0]) ? params[0] : params);

/** expo-sqlite, on Windows: the SQLite that comes with the app, in its other process. */
export async function openDatabaseAsync(name) {
  const { open, exec, run, all, close } = windows.database;
  await open(name);
  const database = {
    execAsync: sql => exec(name, sql),
    runAsync: (sql, ...params) => run(name, sql, list(params)),
    getAllAsync: (sql, ...params) => all(name, sql, list(params)),
    getFirstAsync: async (sql, ...params) => (await all(name, sql, list(params)))[0] ?? null,
    async withTransactionAsync(task) {
      await exec(name, 'BEGIN');
      try {
        await task();
        await exec(name, 'COMMIT');
      } catch (error) {
        await exec(name, 'ROLLBACK').catch(() => {});
        throw error;
      }
    },
    closeAsync: () => close(name),
  };
  return database;
}
