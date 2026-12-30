import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { Client } from "@colyseus/sdk";

const porta = 25670 + Math.floor(Math.random() * 300);
const url = `http://127.0.0.1:${porta}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ate = async (cond, ms = 6000) => {
  const fim = Date.now() + ms;
  while (!cond()) { if (Date.now() > fim) throw new Error("tempo esgotado"); await espera(20); }
};
let proc;
before(async () => {
  proc = spawn(process.execPath, ["src/index.js"], { env: { ...process.env, PORT: porta }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => proc.stdout.on("data", (d) => String(d).includes("ouvindo") && r()));
});
after(() => proc.kill("SIGKILL"));

test("dois jogadores se encontram, a raquete anda no limite e a partida acaba", { timeout: 60000 }, async () => {
  const a = await new Client(url).joinOrCreate("pong");
  await ate(() => a.state?.fase === "esperando");
  const b = await new Client(url).joinOrCreate("pong");
  assert.equal(a.roomId, b.roomId);
  await ate(() => a.state.fase === "contagem" && a.state.jogadores.size === 2);
  assert.deepEqual([...a.state.jogadores.values()].map((j) => j.lado).sort(), [0, 1]);

  a.send("alvo", "lixo"); a.send("alvo", NaN); a.send("alvo", { y: 1 });
  a.send("alvo", -9999);
  await ate(() => b.state.jogadores.get(a.sessionId).y === 18);
  assert.equal(b.state.jogadores.get(b.sessionId).y, 100);

  // b persegue a bola, a fica parado no canto: b deve vencer.
  const robo = setInterval(() => b.send("alvo", b.state.bola.y), 40);
  await ate(() => a.state.fase === "fim", 55000);
  clearInterval(robo);
  assert.equal(a.state.vencedor, a.state.jogadores.get(b.sessionId).lado);
  assert.equal(a.state.jogadores.get(b.sessionId).pontos, 7);

  a.send("revanche");
  await espera(150);
  assert.equal(a.state.fase, "fim");
  b.send("revanche");
  await ate(() => a.state.fase === "contagem");
  assert.equal(a.state.jogadores.get(b.sessionId).pontos, 0);

  await b.leave();
  await ate(() => a.state.fase === "esperando" && a.state.jogadores.size === 1);
  await a.leave();
});

test("sala privada so entra com o codigo, e recusa o terceiro", async () => {
  const a = await new Client(url).create("pong", { privada: true });
  assert.match(a.roomId, /^[A-Z]{5}$/);
  const outro = await new Client(url).joinOrCreate("pong");
  assert.notEqual(outro.roomId, a.roomId);
  const b = await new Client(url).joinById(a.roomId);
  await ate(() => b.state?.jogadores?.size === 2);
  await assert.rejects(new Client(url).joinById(a.roomId));
  await a.leave(); await b.leave(); await outro.leave();
});

test("queda de conexao pausa e volta", async () => {
  const a = await new Client(url).create("pong", { privada: true });
  const b = await new Client(url).joinById(a.roomId);
  b.reconnection.minUptime = 0;
  await ate(() => a.state?.jogadores?.size === 2);
  let caiu = false, voltou = false;
  a.onStateChange((s) => {
    const j = s.jogadores.get(b.sessionId);
    if (j && !j.online) caiu = true;
    if (caiu && j?.online) voltou = true;
  });
  b.connection.close(4010);
  await ate(() => caiu && voltou, 10000);
  assert.equal(a.state.fase, "contagem");
  await a.leave(); await b.leave();
});

test("deploy: SIGTERM avisa os jogadores e o processo sai", async () => {
  const a = await new Client(url).joinOrCreate("pong");
  let avisou = false;
  a.onMessage("reinicio", () => { avisou = true; });
  await espera(200);
  const saiu = new Promise((r) => proc.on("exit", r));
  proc.kill("SIGTERM");
  await saiu;
  assert.ok(avisou);
});
