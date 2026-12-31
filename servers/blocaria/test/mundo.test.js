import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as M from "../src/mundo.js";

test("cliente e servidor usam o mesmo mundo.js", () => {
  const ler = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(ler("../src/mundo.js"), ler("../../../apps/blocaria/js/mundo.js"));
});

test("a mesma seed da o mesmo mundo, com inicio seco e livre", () => {
  assert.deepEqual(M.gerar(42), M.gerar(42));
  for (let s = 1; s <= 12; s++) {
    const m = M.gerar(s * 7919), [x, y, z] = M.inicio(m);
    assert.ok(y > M.MAR + 1 && !M.bate(m, x, y, z, 0.01) && M.bate(m, x, y - 0.1, z), "seed " + s);
  }
});

test("quebrar ao lado da agua alaga; quebrar embaixo derruba o apoiado", () => {
  const m = new Uint8Array(M.T * M.T * M.ALT), i = M.indice;
  m[i(5, 5, 5)] = M.B.pedra; m[i(6, 5, 5)] = M.B.agua;
  assert.deepEqual(M.efeitos(m, 5, 5, 5, M.B.ar), [[i(5, 5, 5), M.B.agua]]);
  m[i(9, 5, 9)] = M.B.pedra; m[i(9, 6, 9)] = M.B.tocha;
  assert.deepEqual(M.efeitos(m, 9, 5, 9, M.B.ar), [[i(9, 5, 9), M.B.ar], [i(9, 6, 9), M.B.ar]]);
});
