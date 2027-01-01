import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../src/corrida.js";

test("cliente e servidor usam o mesmo corrida.js", () => {
  const ler = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(ler("../src/corrida.js"), ler("../../../apps/pe-na-tabua/js/corrida.js"));
});

for (const def of C.PISTAS) test("pista " + def.nome + ": desenho e corrida so de robos", (t) => {
  const p = C.montarPista(def); let raio = Infinity, perto = Infinity;
  for (let i = 0; i < p.N; i++) {
    raio = Math.min(raio, 1 / Math.abs(p.curva[i]));
    for (let j = i + 40; j < p.N && j < i + p.N - 40; j++) perto = Math.min(perto, Math.hypot(p.x[i] - p.x[j], p.z[i] - p.z[j]));
  }
  assert.ok(raio > C.MURO + 1, "curva fechada demais"); assert.ok(perto > C.MURO * 2 + 2, "pista encosta nela mesma");
  for (const nivel of C.NIVEIS) {
    const cs = Array.from({ length: 6 }, (_, i) => C.criarBot(p, i, i, nivel)); let fora = 0, n = 0, s = 0;
    for (; s < 300 && cs.some((c) => c.chegou === null); s += C.PASSO, n++) for (const c of cs) {
      C.andarBot(p, c, cs, s, nivel, cs[0].progresso, C.PASSO); C.contarVolta(c, p.N, s);
      if (c.fora) fora++; assert.ok(c.parado < 2.4 && Math.abs(c.lado) < C.MURO + 3);
    }
    t.diagnostic(nivel.nome + " " + cs.map((c) => c.chegou?.toFixed(0)).join("/"));
    assert.ok(cs.every((c) => c.chegou !== null) && fora / n / 6 < 0.06);
  }
});

test("re nao conta volta; derrapar da turbo", () => {
  const p = C.montarPista(C.PISTAS[0]); let c = C.criarCarro(p, 0);
  for (let i = 0; i < 3600; i++) { C.andar(p, c, { gas: 0, freio: 1, volante: 0, drift: false }, C.PASSO); C.contarVolta(c, p.N, i); }
  assert.equal(c.volta, 0);
  c = C.criarCarro(p, 0);
  for (let i = 0; i < 410; i++) C.andar(p, c, { gas: 1, freio: 0, volante: i < 300 ? 0 : i % 60 < 30 ? 0.5 : 0.3, drift: i >= 300 }, C.PASSO);
  C.andar(p, c, { gas: 1, freio: 0, volante: 0, drift: false }, C.PASSO);
  assert.ok(c.turbo > 0.5);
});
