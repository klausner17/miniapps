import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@colyseus/sdk";
import * as M from "../src/mundo.js";

const porta = 26000 + Math.floor(Math.random() * 300), url = `http://127.0.0.1:${porta}`;
const pasta = mkdtempSync(join(tmpdir(), "blocaria-"));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ate = async (cond, ms = 5000) => { const fim = Date.now() + ms; while (!cond()) { if (Date.now() > fim) throw new Error("tempo esgotado"); await espera(15); } };
let proc;
async function ligar() {
  proc = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "src/index.js"], { env: { ...process.env, PORT: porta, BANCO: join(pasta, "t.db") }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => proc.stdout.on("data", (d) => String(d).includes("ouvindo") && r()));
}
before(ligar);
after(() => { proc.kill("SIGKILL"); rmSync(pasta, { recursive: true }); });

const novo = async () => (await (await fetch(url + "/novo", { method: "POST" })).json()).codigo;
async function entrar(codigo, id, nome = id) {
  const r = await new Client(url).joinOrCreate("mundo", { codigo, id: id.padEnd(20, "0"), nome });
  r.reconnection.enabled = false;
  const j = { r, mapa: null, voltas: 0, recusas: 0 };
  r.onMessage("mundo", (m) => { j.info = m; j.mapa = M.gerar(m.seed); });
  r.onMessage("mudancas", (u) => { const v = new DataView(u.buffer, u.byteOffset, u.byteLength); for (let i = 0; i < u.byteLength; i += 5) j.mapa[v.getUint32(i, true)] = v.getUint8(i + 4); });
  r.onMessage("fim", () => { j.pronto = true; });
  r.onMessage("b", (l) => { for (let i = 0; i < l.length; i += 2) j.mapa[l[i]] = l[i + 1]; j.ultimo = l; });
  r.onMessage("volta", () => { j.voltas++; });
  r.onMessage("reinicio", () => { j.reinicio = true; });
  r.send("pronto");
  await ate(() => j.pronto);
  return j;
}

let codigo, alvo;
test("dois jogadores constroem no mesmo mundo", async () => {
  codigo = await novo();
  assert.match(codigo, /^[A-Z]{6}$/);
  const a = await entrar(codigo, "ana"), b = await entrar(codigo, "bia");
  assert.equal(a.r.roomId, b.r.roomId);
  // sem codigo, ou pelo id da sala, ninguem entra
  await assert.rejects(new Client(url).joinOrCreate("mundo", { id: "x".repeat(20) }));
  await assert.rejects(new Client(url).joinById(a.r.roomId, { id: "x".repeat(20) }));
  await ate(() => a.r.state.jogadores.size === 2);
  const { x, y, z } = a.info, X = Math.floor(x) + 2, Z = Math.floor(z);
  let Y = Math.floor(y) + 3; while (!M.solido(M.ler(a.mapa, X, Y - 1, Z))) Y--;
  while (M.ler(a.mapa, X, Y, Z) !== M.B.ar) Y++;
  alvo = [X, Y, Z];
  a.r.send("bloco", [...alvo, M.B.tijolo]);
  await ate(() => M.ler(b.mapa, ...alvo) === M.B.tijolo);

  // Pedidos absurdos voltam com o bloco certo e nao mudam nada para os outros.
  const antes = b.ultimo;
  for (const p of [[X, Y + 3, Z, M.B.pedra], [1, 5, 1, 0], [...alvo, 99], [...alvo, M.B.base], [...alvo, M.B.agua], [X, 0, Z, 0], [-1, 0, 0, 0], ["x"], null, [Math.floor(x), Math.floor(y), Z, M.B.pedra]]) a.r.send("bloco", p);
  await espera(200);
  assert.equal(b.ultimo, antes);
  assert.equal(M.ler(a.mapa, ...alvo), M.B.tijolo);

  a.r.send("andar", [x + 0.3, y, z, 1, 0]);
  await ate(() => Math.abs(b.r.state.jogadores.get(a.r.sessionId).x - x - 0.3) < 0.01);
  a.r.send("andar", [x + 60, y, z, 0, 0]); a.r.send("andar", [x, y - 5, z, 0, 0]);
  await ate(() => a.voltas === 2);
  assert.ok(Math.abs(b.r.state.jogadores.get(a.r.sessionId).x - x - 0.3) < 0.01);
  // o id secreto nao vaza para os outros
  assert.ok(!JSON.stringify(b.r.state).includes("ana000"));
  await a.r.leave(); await b.r.leave();
});

test("mundo continua depois de sair e de um deploy (SIGTERM)", async () => {
  let a = await entrar(codigo, "ana");
  assert.equal(M.ler(a.mapa, ...alvo), M.B.tijolo);
  assert.ok(Math.abs(a.info.giro - 1) < 0.01);
  a.r.send("bloco", [alvo[0], alvo[1] + 1, alvo[2], M.B.vidro]);
  await ate(() => M.ler(a.mapa, alvo[0], alvo[1] + 1, alvo[2]) === M.B.vidro);
  const saiu = new Promise((r) => proc.on("exit", r));
  proc.kill("SIGTERM"); await saiu;
  assert.ok(a.reinicio);
  await ligar();
  a = await entrar(codigo, "ana");
  assert.equal(M.ler(a.mapa, alvo[0], alvo[1] + 1, alvo[2]), M.B.vidro);
  await a.r.leave();
});

test("codigo inexistente e entrada simultanea", async () => {
  await assert.rejects(new Client(url).joinOrCreate("mundo", { codigo: "ZZZZZZ", id: "x".repeat(20) }), (e) => e.code === 4040);
  await assert.rejects(new Client(url).joinOrCreate("mundo", { id: "x".repeat(20) }), (e) => e.code === 4040);
  const c = await novo();
  const r = await Promise.allSettled(["um", "dois", "tres"].map((n) => entrar(c, n)));
  const ok = r.filter((x) => x.status === "fulfilled").map((x) => x.value);
  assert.ok(ok.length >= 1);
  assert.equal(new Set(ok.map((x) => x.r.roomId)).size, 1);
  for (const x of ok) await x.r.leave();
});
