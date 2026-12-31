// Um arquivo SQLite: mundos (seed), o que foi mudado neles e quem jogou.
import { DatabaseSync } from "node:sqlite";

export function abrirBanco(caminho) {
  const db = new DatabaseSync(caminho);
  db.exec(`
    PRAGMA journal_mode = TRUNCATE;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS mundos (
      codigo TEXT PRIMARY KEY, seed INTEGER NOT NULL,
      criado INTEGER NOT NULL, usado INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS mudancas (
      mundo TEXT NOT NULL, i INTEGER NOT NULL, bloco INTEGER NOT NULL,
      PRIMARY KEY (mundo, i)) STRICT, WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS jogadores (
      mundo TEXT NOT NULL, id TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, z REAL NOT NULL, giro REAL NOT NULL,
      PRIMARY KEY (mundo, id)) STRICT, WITHOUT ROWID;
  `);
  const q = {
    criar: db.prepare("INSERT INTO mundos VALUES (?, ?, ?, ?)"),
    mundo: db.prepare("SELECT seed FROM mundos WHERE codigo = ?"),
    usar: db.prepare("UPDATE mundos SET usado = ? WHERE codigo = ?"),
    mudancas: db.prepare("SELECT i, bloco FROM mudancas WHERE mundo = ?"),
    mudar: db.prepare("INSERT INTO mudancas VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET bloco = excluded.bloco"),
    jogador: db.prepare("SELECT x, y, z, giro FROM jogadores WHERE mundo = ? AND id = ?"),
    guardar: db.prepare("INSERT OR REPLACE INTO jogadores VALUES (?, ?, ?, ?, ?, ?)"),
    // Mundo aberto e abandonado sem ninguem construir nada: some depois de 7 dias.
    vazios: db.prepare("DELETE FROM mundos WHERE usado < ? AND NOT EXISTS (SELECT 1 FROM mudancas WHERE mundo = codigo)"),
    orfaos: db.prepare("DELETE FROM jogadores WHERE mundo NOT IN (SELECT codigo FROM mundos)"),
  };
  return {
    criarMundo: (codigo, seed) => q.criar.run(codigo, seed, Date.now(), Date.now()),
    mundo: (codigo) => q.mundo.get(codigo),
    mudancas: (codigo) => new Map(q.mudancas.all(codigo).map((r) => [r.i, r.bloco])),
    jogador: (codigo, id) => q.jogador.get(codigo, id),
    /** mudancas: Map indice -> bloco; jogadores: [{id, x, y, z, giro}] */
    salvar(codigo, mudancas, jogadores) {
      db.exec("BEGIN");
      try {
        for (const [i, b] of mudancas) q.mudar.run(codigo, i, b);
        for (const j of jogadores) q.guardar.run(codigo, j.id, j.x, j.y, j.z, j.giro);
        q.usar.run(Date.now(), codigo);
        db.exec("COMMIT");
      } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
    limpar(dias = 7) {
      q.vazios.run(Date.now() - dias * 864e5);
      q.orfaos.run();
    },
    fechar: () => db.close(),
  };
}
