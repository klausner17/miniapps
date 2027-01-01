import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { Client } from "@colyseus/sdk";
import * as C from "../src/corrida.js";

const porta = 27000 + Math.floor(Math.random() * 300), url = `http://127.0.0.1:${porta}`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ate = async (cond, ms = 5000) => { const fim = Date.now() + ms; while (!cond()) { if (Date.now() > fim) throw new Error("tempo esgotado"); await espera(15); } };
let proc;
before(async () => {
  proc = spawn(process.execPath, ["src/index.js"], { env: { ...process.env, PORT: porta }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => proc.stdout.on("data", (d) => String(d).includes("ouvindo") && r()));
});
after(() => proc.kill("SIGKILL"));

function ouvir(r) { r.voltas = 0; r.onMessage("relogio", (v) => { r.rel = v; }); r.onMessage("volta", () => r.voltas++); r.onMessage("reinicio", () => { r.reinicio = true; }); return r; }

/** Uma pessoa de mentira: dirige com o piloto automatico, como o navegador faz. */
function dirigir(r) {
  const p = C.montarPista(C.PISTAS[r.state.pista]), c = C.criarCarro(p, r.state.carros.get(r.sessionId).vaga, { mania: 0, mao: 1 });
  let feito = 0; const base = performance.now() - r.state.t * 1000;
  return setInterval(() => {
    const t = (performance.now() - base) / 1000; if (t < 0) return;
    for (; feito < t; feito += C.PASSO) { C.andar(p, c, C.pilotar(p, c, [c], feito), C.PASSO); C.contarVolta(c, p.N, feito); }
    r.send("carro", [c.x, c.z, c.h, c.vx, c.vz, 0, feito]); r.eu = c;
  }, 50);
}

test("seis pessoas correm juntas ate o fim", { timeout: 120000 }, async () => {
  const a = ouvir(await new Client(url).create("corrida", { privada: true, nome: "Ana", cor: 2 }));
  const rs = [a]; for (let i = 0; i < 5; i++) rs.push(ouvir(await new Client(url).joinById(a.roomId, { nome: "P" + i, cor: 2 })));
  await assert.rejects(new Client(url).joinById(a.roomId, { nome: "setimo" }));
  await ate(() => rs.every((r) => r.state.carros?.size === 6));
  assert.equal(new Set([...a.state.carros.values()].map((c) => c.cor)).size, 6);
  rs[1].send("pista", 2); rs[1].send("largar"); await espera(150); assert.equal(a.state.fase, "sala"); // so o dono manda
  a.send("pista", 0); a.send("largar");
  await ate(() => rs.every((r) => r.state.fase === "corrida"));
  assert.equal(a.state.pista, 0);
  a.send("relogio", 7); await ate(() => a.rel); assert.ok(a.rel[0] === 7 && Math.abs(a.rel[1] - a.state.t) < 0.2);
  const ts = rs.map(dirigir);
  await ate(() => a.state.t > 5, 12000);
  // trapaca: teleporte, relogio adiantado e lixo
  const q = a.eu; a.send("carro", [q.x + 80, q.z, 0, 0, 0, 0, a.state.t]); a.send("carro", [q.x, q.z, 0, 0, 0, 0, 999]); a.send("carro", ["x"]);
  await ate(() => a.voltas > 0);
  await ate(() => a.state.fase === "sala", 90000); ts.forEach(clearInterval);
  const fim = [...a.state.carros.values()];
  assert.deepEqual(fim.map((c) => c.lugar).sort(), [1, 2, 3, 4, 5, 6]);
  assert.ok(fim.every((c) => c.chegou > 45 && c.chegou < 75), fim.map((c) => c.chegou).join());
  rs.slice(1).forEach((r) => assert.equal(r.voltas, 0));
  for (const r of rs) await r.leave();
});

test("sozinho em sala publica: robos completam, sala tranca, dono passa adiante", { timeout: 40000 }, async () => {
  const a = ouvir(await new Client(url).joinOrCreate("corrida", { nome: "Ana" })), b = ouvir(await new Client(url).joinOrCreate("corrida", { nome: "Bia" }));
  assert.equal(a.roomId, b.roomId); await ate(() => b.state.auto > 0 && b.state.carros.size === 2);
  a.send("largar"); await ate(() => b.state.fase === "corrida");
  assert.equal([...b.state.carros.values()].filter((c) => c.bot).length, 4);
  const c = ouvir(await new Client(url).joinOrCreate("corrida", {})); assert.notEqual(c.roomId, a.roomId);
  await ate(() => b.state.t > 2.5, 9000);
  assert.ok([...b.state.carros.values()].some((x) => x.bot && Math.hypot(x.vx, x.vz) > 10));
  const dono = b.state.dono; assert.equal(dono, a.sessionId); await a.leave(); await ate(() => b.state.dono === b.sessionId && b.state.carros.size === 5);
  await b.leave(); await c.leave();
});
