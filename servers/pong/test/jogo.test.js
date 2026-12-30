import test from "node:test";
import assert from "node:assert/strict";
import * as J from "../src/jogo.js";

const dt = 1 / 60;

test("raquete respeita velocidade maxima e bordas", () => {
  assert.ok(J.moverRaquete(100, 0, dt) >= 100 - J.RAQ_V * dt - 1e-9);
  let y = 100;
  for (let i = 0; i < 200; i++) y = J.moverRaquete(y, 0, dt);
  assert.equal(y, J.RAQ_A / 2);
});

test("bola na velocidade maxima nao atravessa a raquete", () => {
  for (let inicio = 150; inicio < 160; inicio += 0.37) {
    const b = { x: inicio, y: 100, vx: -J.BOLA_VMAX, vy: 0 };
    for (let i = 0; i < 60; i++) assert.equal(J.andarBola(b, [100, 100], dt), -1);
    assert.ok(b.vx > 0);
  }
});

test("errou a raquete: ponto do outro lado", () => {
  const b = { x: 160, y: 100, vx: -J.BOLA_VMAX, vy: 0 };
  let p = -1;
  for (let i = 0; i < 120 && p === -1; i++) p = J.andarBola(b, [180, 100], dt);
  assert.equal(p, 1);
});

test("bola fica dentro da quadra na vertical", () => {
  const b = { x: 160, y: 100, vx: 1, vy: J.BOLA_VMAX };
  for (let i = 0; i < 500; i++) {
    J.andarBola(b, [100, 100], dt);
    assert.ok(b.y >= 0 && b.y <= J.A);
  }
});
