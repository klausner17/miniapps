import * as G from "../vendor/three-0.188.0.js";
import * as C from "./corrida.js";
import { CorridaOnline } from "./online.js";

const $ = (id) => document.getElementById(id);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const toque = matchMedia("(pointer: coarse)").matches;
const CORES = ["#ff6bcb", "#4dd9ff", "#a3ff5c", "#ffe14d", "#ff7a2f", "#9b7bff"];
const TEMAS = {
  campo: { ceu: "#8fdcff", chao: "#8fdc4f", faixa: "#7fcb42", asfalto: "#4a4a52", a: "#ff6bcb", b: "#ffffff", copa: "#3fa34d", tronco: "#8a5a34", luz: 1 },
  deserto: { ceu: "#ffd9a0", chao: "#f2bd62", faixa: "#e6ad50", asfalto: "#5a4f52", a: "#ff7a2f", b: "#ffffff", copa: "#4f9d57", tronco: "#4f9d57", luz: 1 },
  noite: { ceu: "#1c1442", chao: "#33246b", faixa: "#2c1f5e", asfalto: "#191728", a: "#4dd9ff", b: "#ff6bcb", copa: "#6a3fd0", tronco: "#241a4d", luz: 0.75 },
};
const guarda = {
  ler(k, p) { try { return JSON.parse(localStorage.getItem("pnt:" + k)) ?? p; } catch { return p; } },
  por(k, v) { try { localStorage.setItem("pnt:" + k, JSON.stringify(v)); } catch {} },
};
const tempo = (s) => (s == null ? "--" : `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`);
let cor = limitar(guarda.ler("cor", 0) | 0, 0, 5);

/* ---------- cena ---------- */
const canvas = $("tela");
const render = new G.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
render.setPixelRatio(Math.min(devicePixelRatio, toque ? 1.5 : 2));
const camera = new G.PerspectiveCamera(65, 1, 0.3, 900);
const preto = new G.MeshBasicMaterial({ color: 0x111111 }), contorno = new G.MeshBasicMaterial({ color: 0x111111, side: G.BackSide });
const fosco = (c) => new G.MeshLambertMaterial({ color: c });
let cena, mundo = null;

/** Caixa com contorno preto em volta, no estilo do site. */
function caixa(pai, l, a, p, mat, x, y, z, borda = 0.07) {
  const o = new G.Mesh(new G.BoxGeometry(l, a, p), mat); o.position.set(x, y, z); pai.add(o);
  if (borda) { const c = new G.Mesh(new G.BoxGeometry(l + borda * 2, a + borda * 2, p + borda * 2), contorno); c.position.copy(o.position); pai.add(c); }
  return o;
}
function placa(nome) {
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 384; c.height = 72; x.font = "700 42px 'Space Grotesk',sans-serif";
  const l = Math.min(380, x.measureText(nome).width + 36); x.fillStyle = "#111"; x.fillRect(192 - l / 2, 4, l, 64); x.fillStyle = "#fff"; x.fillRect(197 - l / 2, 9, l - 10, 54);
  x.fillStyle = "#111"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(nome, 192, 38, 350);
  const t = new G.CanvasTexture(c); t.colorSpace = G.SRGBColorSpace; t.minFilter = G.LinearFilter; t.generateMipmaps = false;
  const o = new G.Sprite(new G.SpriteMaterial({ map: t, fog: false })); o.scale.set(4.8, 0.9, 1); o.position.y = 3; return o;
}
function fazerCarro(c, nome) {
  const g = new G.Group(), corpo = new G.Group(); g.add(corpo);
  const lata = fosco(c);
  const letreiro = nome ? placa(nome) : null; if (letreiro) g.add(letreiro);
  const vidro = fosco("#26324d"), branco = fosco("#ffffff");
  caixa(corpo, 2, 0.55, 4.2, lata, 0, 0.68, 0);
  caixa(corpo, 1.56, 0.5, 1.9, vidro, 0, 1.18, -0.35);
  caixa(corpo, 1.5, 0.12, 1.5, lata, 0, 1.48, -0.4);
  caixa(corpo, 0.5, 0.05, 1.3, branco, 0, 0.97, 1.38, 0); caixa(corpo, 0.5, 0.05, 1.3, branco, 0, 1.56, -0.4, 0);
  for (const x of [-0.75, 0.75]) caixa(corpo, 0.12, 0.45, 0.2, preto, x, 1.1, -1.85, 0);
  caixa(corpo, 2.1, 0.12, 0.5, lata, 0, 1.38, -1.95);
  for (const x of [-0.65, 0.65]) { caixa(corpo, 0.4, 0.2, 0.06, new G.MeshBasicMaterial({ color: 0xfff6c8 }), x, 0.74, 2.12, 0); caixa(corpo, 0.45, 0.16, 0.06, new G.MeshBasicMaterial({ color: 0xff3b3b }), x, 0.76, -2.15, 0); }
  const rodas = [];
  for (const [x, z] of [[-1, 1.3], [1, 1.3], [-1, -1.3], [1, -1.3]]) {
    const r = new G.Group(); r.position.set(x, 0.4, z); g.add(r);
    const pneu = new G.Mesh(new G.CylinderGeometry(0.42, 0.42, 0.34, 14), preto); pneu.rotation.z = Math.PI / 2;
    const calota = new G.Mesh(new G.BoxGeometry(0.36, 0.34, 0.34), branco); const gira = new G.Group(); gira.add(pneu, calota); r.add(gira); rodas.push({ r, gira });
  }
  const sombra = new G.Mesh(new G.PlaneGeometry(2.7, 4.9), new G.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.y = 0.05; g.add(sombra);
  return { g, corpo, rodas, letreiro };
}

/** Faixa que acompanha a pista entre dois lados. cores(i) deixa pintar trecho a trecho. */
function faixa(p, l0, l1, y0, y1, mat, cores) {
  const n = p.N, pos = new Float32Array(n * 12), idx = [], col = cores && new Float32Array(n * 12), c = new G.Color();
  for (let i = 0; i < n; i++) {
    const a = C.ponto(p, i, l0), b = C.ponto(p, i, l1), d = C.ponto(p, i + 1, l0), e = C.ponto(p, i + 1, l1), k = i * 4;
    pos.set([a[0], y0, a[1], b[0], y1, b[1], d[0], y0, d[1], e[0], y1, e[1]], i * 12);
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    if (cores) { c.set(cores(i)); for (let q = 0; q < 4; q++) c.toArray(col, i * 12 + q * 3); }
  }
  const g = new G.BufferGeometry(); g.setAttribute("position", new G.BufferAttribute(pos, 3)); g.setIndex(idx);
  if (cores) g.setAttribute("color", new G.BufferAttribute(col, 3));
  const m = new G.Mesh(g, mat); mundo.add(m); return m;
}
const plano = (c) => new G.MeshBasicMaterial({ color: c, side: G.DoubleSide });
const pintado = () => new G.MeshBasicMaterial({ vertexColors: true, side: G.DoubleSide });

function montarMundo(p, tema) {
  cena = new G.Scene(); cena.background = new G.Color(tema.ceu); cena.fog = new G.Fog(tema.ceu, 130, 420);
  mundo = new G.Group(); cena.add(mundo);
  cena.add(new G.HemisphereLight(0xffffff, 0x8888a0, 1.9 * tema.luz + 0.3));
  const sol = new G.DirectionalLight(0xffffff, 1.9 * tema.luz); sol.position.set(60, 120, 40); cena.add(sol);
  let cx = 0, cz = 0; for (let i = 0; i < p.N; i++) { cx += p.x[i] / p.N; cz += p.z[i] / p.N; }
  const chao = new G.Mesh(new G.PlaneGeometry(1800, 1800), plano(tema.chao)); chao.rotation.x = -Math.PI / 2; chao.position.set(cx, -0.12, cz); mundo.add(chao);

  const { MEIA, MURO } = C, zebra = (i) => (Math.floor(i / 2) % 2 ? tema.a : tema.b);
  faixa(p, -MURO, MURO, -0.05, -0.05, plano(tema.faixa));
  faixa(p, -MEIA - 1.35, MEIA + 1.35, -0.02, -0.02, plano("#111111"));
  faixa(p, -MEIA - 1.2, MEIA + 1.2, 0.0, 0.0, pintado(), zebra);
  faixa(p, -MEIA, MEIA, 0.02, 0.02, plano(tema.asfalto));
  // tracejado do meio
  faixa(p, -0.14, 0.14, 0.035, 0.035, pintado(), (i) => (i % 6 < 3 ? "#ffffff" : tema.asfalto));
  for (const s of [-1, 1]) {
    faixa(p, s * MURO, s * MURO, 0, 0.9, pintado(), (i) => (Math.floor(i / 3) % 2 ? tema.a : tema.b));
    faixa(p, s * MURO, s * (MURO + 0.5), 0.9, 0.9, preto.clone()).material.side = G.DoubleSide;
    faixa(p, s * (MURO - 0.02), s * (MURO - 0.02), 0, 0.12, plano("#111111"));
    faixa(p, s * (MURO + 0.5), s * (MURO + 0.5), 0, 0.9, plano("#111111"));
  }
  // setas antes das curvas fechadas
  const seta = (dir) => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64; const x = c.getContext("2d");
    x.fillStyle = "#111"; x.fillRect(0, 0, 128, 64); x.fillStyle = "#ffe14d"; x.fillRect(5, 5, 118, 54); x.fillStyle = "#111";
    for (const o of [20, 54, 88]) { x.beginPath(); const q = (v) => (dir > 0 ? o + v : o + 22 - v); x.moveTo(q(0), 12); x.lineTo(q(10), 12); x.lineTo(q(24), 32); x.lineTo(q(10), 52); x.lineTo(q(0), 52); x.lineTo(q(13), 32); x.fill(); }
    const t = new G.CanvasTexture(c); t.colorSpace = G.SRGBColorSpace; return new G.MeshBasicMaterial({ map: t });
  };
  const setas = { 1: seta(1), "-1": seta(-1) };
  for (let i = 0, ultima = -99; i < p.N; i++) if (Math.abs(p.curva[i]) > 0.024 && i - ultima > 14) {
    ultima = i; const s = Math.sign(p.curva[i]), [x, z, h] = C.ponto(p, i + 8, s * (MURO + 2)); // por fora da curva
    const g = new G.Group(); g.position.set(x, 0, z); g.rotation.y = h + Math.PI - s * 0.5; mundo.add(g);
    const placa = new G.Mesh(new G.PlaneGeometry(5, 2.5), setas[-s]); placa.position.set(0, 2.6, 0.08); g.add(placa);
    caixa(g, 5, 2.5, 0.1, preto, 0, 2.6, 0, 0.1); caixa(g, 0.25, 1.6, 0.25, preto, 0, 0.7, 0, 0);
  }
  // largada: xadrez no chao e portico
  {
    const c = document.createElement("canvas"); c.width = 16; c.height = 4; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 16, 4); x.fillStyle = "#111";
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) x.fillRect(i, j, 1, 1);
    const t = new G.CanvasTexture(c); t.magFilter = G.NearestFilter; t.colorSpace = G.SRGBColorSpace;
    const [px, pz, h] = C.ponto(p, 0, 0), g = new G.Group(); g.position.set(px, 0, pz); g.rotation.y = h; mundo.add(g);
    const linha = new G.Mesh(new G.PlaneGeometry(MEIA * 2, 4), new G.MeshBasicMaterial({ map: t })); linha.rotation.x = -Math.PI / 2; linha.position.y = 0.05; g.add(linha);
    for (const s of [-1, 1]) caixa(g, 0.9, 8, 0.9, fosco(tema.a), s * (MEIA + 2.6), 4, 0, 0.12);
    caixa(g, MEIA * 2 + 7, 2.4, 0.9, fosco("#ffe14d"), 0, 8, 0, 0.14);
    const f = document.createElement("canvas"); f.width = 1024; f.height = 110; const y = f.getContext("2d");
    y.fillStyle = "#ffe14d"; y.fillRect(0, 0, 1024, 110); y.fillStyle = "#111"; y.font = "900 92px Archivo,sans-serif"; y.textAlign = "center"; y.textBaseline = "middle"; y.fillText("PÉ NA TÁBUA", 512, 60);
    const ft = new G.CanvasTexture(f); ft.colorSpace = G.SRGBColorSpace;
    const nome = new G.Mesh(new G.PlaneGeometry(20, 2.15), new G.MeshBasicMaterial({ map: ft })); nome.position.set(0, 8, -0.62); nome.rotation.y = Math.PI; g.add(nome);
  }
  // arvores, cactos ou cristais, sempre longe do asfalto
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < p.N; i++) { x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]); }
  const lugares = [];
  for (let t = 0; t < 4000 && lugares.length < 330; t++) {
    const x = x0 - 90 + r() * (x1 - x0 + 180), z = z0 - 90 + r() * (z1 - z0 + 180); let d = Infinity;
    for (let i = 0; i < p.N; i += 3) d = Math.min(d, (x - p.x[i]) ** 2 + (z - p.z[i]) ** 2);
    if (d > (MURO + 5) ** 2 && (d < 65 ** 2 || r() < 0.25)) lugares.push([x, z, 0.8 + r() * 0.9, r() * 6]);
  }
  const o = new G.Object3D();
  const plantar = (geo, mat, y, borda) => {
    const a = new G.InstancedMesh(geo, mat, lugares.length), b = new G.InstancedMesh(geo, contorno, lugares.length);
    a.frustumCulled = b.frustumCulled = false;
    lugares.forEach(([x, z, e, g], i) => {
      o.position.set(x, y * e, z); o.rotation.set(0, g, 0); o.scale.setScalar(e); o.updateMatrix(); a.setMatrixAt(i, o.matrix);
      o.scale.set(e * borda, e * (1 + (borda - 1) * 0.5), e * borda); o.updateMatrix(); b.setMatrixAt(i, o.matrix);
    });
    mundo.add(a, b);
  };
  const facetado = (c) => new G.MeshLambertMaterial({ color: c, flatShading: true });
  if (p.id === "campo") { plantar(new G.BoxGeometry(0.9, 2.4, 0.9), fosco(tema.tronco), 1.2, 1.2); plantar(new G.ConeGeometry(2.8, 5.5, 7), facetado(tema.copa), 4.6, 1.07); }
  else if (p.id === "deserto") { plantar(new G.BoxGeometry(1.1, 5, 1.1), fosco(tema.copa), 2.5, 1.17); plantar(new G.BoxGeometry(3.4, 0.9, 0.9), fosco(tema.copa), 2.6, 1.12); }
  else plantar(new G.ConeGeometry(1.7, 7, 5), facetado(tema.copa), 3.2, 1.08);
}

/* ---------- fumaca e fogo ---------- */
const MAXP = 90, particulas = []; let fumo;
function novaFumaca() {
  fumo = new G.InstancedMesh(new G.BoxGeometry(1, 1, 1), new G.MeshBasicMaterial({ color: 0xffffff }), MAXP);
  for (let i = 0; i < MAXP; i++) fumo.setColorAt(i, new G.Color(1, 1, 1));
  fumo.frustumCulled = false; cena.add(fumo); particulas.length = 0;
}
function soltar(x, y, z, c, t, tam) { if (particulas.length >= MAXP) particulas.shift(); particulas.push({ x, y, z, c, t, t0: t, tam, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2 }); }
const auxO = new G.Object3D(), auxC = new G.Color();
function animarFumaca(dt) {
  for (let i = particulas.length - 1; i >= 0; i--) { const q = particulas[i]; q.t -= dt; if (q.t <= 0) particulas.splice(i, 1); else { q.y += dt * 1.6; q.x += q.vx * dt; q.z += q.vz * dt; } }
  for (let i = 0; i < MAXP; i++) {
    const q = particulas[i];
    if (q) { auxO.position.set(q.x, q.y, q.z); auxO.rotation.set(q.t * 3, q.t * 2, 0); auxO.scale.setScalar(q.tam * Math.sin(Math.PI * Math.min(1, q.t / q.t0 * 0.9 + 0.05))); fumo.setColorAt(i, auxC.set(q.c)); } else auxO.scale.setScalar(0);
    auxO.updateMatrix(); fumo.setMatrixAt(i, auxO.matrix);
  }
  fumo.instanceMatrix.needsUpdate = true; fumo.instanceColor.needsUpdate = true;
}

/* ---------- som ---------- */
let audio = null, motor = null, canto = null, mudo = guarda.ler("mudo", false);
function ligarSom() {
  try {
    audio ??= new AudioContext(); audio.resume(); if (motor) return;
    const o = audio.createOscillator(), o2 = audio.createOscillator(), f = audio.createBiquadFilter(), g = audio.createGain();
    o.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 500; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(audio.destination); o.start(); o2.start(); motor = { o, o2, f, g };
    const n = audio.sampleRate, b = audio.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const r = audio.createBufferSource(), p = audio.createBiquadFilter(), h = audio.createGain(); r.buffer = b; r.loop = true; p.type = "bandpass"; p.frequency.value = 1500; p.Q.value = 2.5; h.gain.value = 0;
    r.connect(p).connect(h).connect(audio.destination); r.start(); canto = h;
  } catch {}
}
function ronco(c, gas, ativo) {
  if (!motor) return;
  const t = audio.currentTime, v = Math.abs(c.vel ?? 0) / C.VMAX, marcha = Math.min(4, Math.floor(v * 5)), rpm = 0.35 + (v * 5 - marcha) * 0.5 + marcha * 0.07;
  motor.o.frequency.setTargetAtTime(55 + rpm * 120, t, 0.04); motor.o2.frequency.setTargetAtTime(28 + rpm * 60, t, 0.04); motor.f.frequency.setTargetAtTime(300 + rpm * 900 + (c.turbo ? 900 : 0), t, 0.05);
  motor.g.gain.setTargetAtTime(ativo && !mudo ? 0.022 + gas * 0.02 : 0, t, 0.05);
  canto.gain.setTargetAtTime(ativo && !mudo ? (c.derrapando ? 0.05 : c.fora && v > 0.1 ? 0.03 : 0) : 0, t, 0.05);
}
function bipe(f, ms, forca = 0.08) {
  if (!audio || mudo) return; const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(forca, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + ms / 1000);
}

/* ---------- controles ---------- */
const teclas = new Set(), dedo = { esq: false, dir: false, drift: false, freio: false };
function comando() {
  if (pausado) return { gas: 0, freio: 0, volante: 0, drift: false };
  const t = (...k) => k.some((x) => teclas.has(x)), freio = t("ArrowDown", "KeyS") || dedo.freio;
  return {
    gas: freio ? 0 : toque || t("ArrowUp", "KeyW") ? 1 : 0, freio: freio ? 1 : 0,
    volante: (t("ArrowRight", "KeyD") || dedo.dir ? 1 : 0) - (t("ArrowLeft", "KeyA") || dedo.esq ? 1 : 0),
    drift: t("Space", "ShiftLeft", "ShiftRight") || dedo.drift,
  };
}
addEventListener("keydown", (e) => {
  if (!corrida || e.ctrlKey || e.metaKey) return;
  if (e.code === "Escape" || e.code === "KeyP") { if (!e.repeat) pausar(); return; }
  if (pausado) return;
  if (/^Arrow|^Space$/.test(e.code)) e.preventDefault();
  if (e.code === "KeyR" && !e.repeat && corrida.t > 0) C.recolocar(corrida.pista, corrida.eu);
  teclas.add(e.code);
});
addEventListener("keyup", (e) => teclas.delete(e.code));
function soltarTudo() { teclas.clear(); for (const k in dedo) dedo[k] = false; document.querySelectorAll(".ativo").forEach((e) => e.classList.remove("ativo")); }
addEventListener("blur", soltarTudo);
document.addEventListener("visibilitychange", () => { if (document.hidden) soltarTudo(); });
for (const k of Object.keys(dedo)) {
  const e = $("b-" + k), p = (v) => (ev) => { ev.preventDefault(); dedo[k] = v; e.classList.toggle("ativo", v); if (v) try { e.setPointerCapture(ev.pointerId); } catch {} };
  e.addEventListener("pointerdown", p(true)); for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(t, p(false));
  e.addEventListener("contextmenu", (ev) => ev.preventDefault());
}

/* ---------- corrida ---------- */
let corrida = null, pausado = false, fim = false, sobra = 0, ultimo = 0, avisoAte = 0, contraDesde = 0, voltaAntes = 0, semaforo = 9, sessao = 0;
const modelos = new Map(), cam = { h: 0, x: 0, z: 0, fov: 65, treme: 0 };

function comecar() {
  const def = C.PISTAS[sala.state.pista];
  if (cena) cena.traverse((o) => { if (!o.isSprite) o.geometry?.dispose(); if (o.material && o.material !== preto && o.material !== contorno) { o.material.map?.dispose(); o.material.dispose(); } });
  corrida = new CorridaOnline(sala); modelos.clear();
  montarMundo(corrida.pista, TEMAS[def.id]); novaFumaca();
  Object.assign(cam, { h: corrida.eu.h, fov: 65, treme: 0 });
  pausado = fim = false; sobra = 0; voltaAntes = 0; semaforo = 9; contraDesde = 0; soltarTudo();
  document.body.classList.add("jogando"); $("pausa").hidden = $("aviso").hidden = true;
  prepararMapa(); ajustar(); ultimo = performance.now(); const s = ++sessao; requestAnimationFrame((t) => quadro(t, s));
}
function aviso(t, ms = 1500) { $("aviso").textContent = t; $("aviso").hidden = false; avisoAte = performance.now() + ms; }

function terminouVolta(c) {
  const t = c.voltas.at(-1), id = corrida.pista.id, rec = guarda.ler(id, null), melhor = !(rec <= t);
  if (melhor) guarda.por(id, t);
  if (c.chegou === null) { aviso((melhor ? "Recorde! " : c.volta === C.VOLTAS - 1 ? "Última volta! " : "") + tempo(t), 2200); bipe(melhor ? 1040 : 780, 220); return; }
  fim = true; soltarTudo();
  const lugar = corrida.ordem().indexOf(c) + 1; aviso(lugar === 1 ? "Você venceu!" : `${lugar}º lugar`, 60000);
  (lugar === 1 ? [523, 659, 784, 1046] : [523, 494, 440]).forEach((f, i) => setTimeout(() => bipe(f, 200), i * 130));
}
/** Abre o menu por cima. A corrida continua: e online. */
function pausar() { if (!corrida) return; pausado = !pausado; $("pausa").hidden = !pausado; soltarTudo(); if (pausado) $("continuar").focus({ preventScroll: true }); }
function fechar() { sessao++; corrida = null; if (motor) ronco({}, 0, false); document.body.classList.remove("jogando"); scrollTo(0, 0); }

/* ---------- quadro ---------- */
function quadro(agora, s) {
  if (s !== sessao || !corrida) return;
  requestAnimationFrame((t) => quadro(t, s));
  const dt = Math.min(0.06, Math.max(0, (agora - ultimo) / 1000)); ultimo = agora;
  const eu = corrida.eu, cmd = comando();
  corrida.quadro(agora); sobra += dt;
  while (sobra >= C.PASSO) { sobra -= C.PASSO; corrida.passo(cmd); if (eu.volta > voltaAntes) { voltaAntes = eu.volta; terminouVolta(eu); } }
  const conta = Math.ceil(-corrida.t);
  if (corrida.t < 0 && conta < semaforo && conta <= 3) { semaforo = conta; aviso(String(conta), 950); bipe(440, 180); }
  if (corrida.t >= 0 && semaforo > 0) { semaforo = 0; if (corrida.t < 1) { aviso("Pé na tábua!", 1000); bipe(880, 450); } }
  const contra = Math.abs(C.voltaAng(eu.h - corrida.pista.ang[eu.i])) > 2 && Math.hypot(eu.vx, eu.vz) > 4;
  contraDesde = contra ? contraDesde + dt : 0; if (contraDesde > 0.8 && !fim) aviso("Contramão!", 400);
  efeitos(dt); animarFumaca(dt);
  if (!$("aviso").hidden && agora > avisoAte) $("aviso").hidden = true;
  for (const c of corrida.carros) { if (!modelos.has(c)) { const m = fazerCarro(CORES[c.cor], c !== eu && !c.bot && c.nome); modelos.set(c, m); cena.add(m.g); } vestir(modelos.get(c), c, dt); }
  for (const [c, m] of modelos) if (!corrida.carros.includes(c)) { cena.remove(m.g); modelos.delete(c); }
  filmar(eu, dt); painel(eu, agora);
  ronco(eu, cmd.gas, !fim);
  render.render(cena, camera);
}
function vestir(m, c, dt) {
  if (m.letreiro) m.letreiro.visible = Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 9; // colado na camera taparia a tela
  m.g.position.set(c.x, 0, c.z); m.g.rotation.y = c.h; const k = Math.min(1, dt * 9), v = c.vel ?? 0;
  const pulo = c.fora && Math.abs(v) > 6 ? Math.random() * 0.07 : 0;
  m.corpo.rotation.z += (c.giro * v * 0.0024 - m.corpo.rotation.z) * k; m.corpo.rotation.x += ((c.turbo ? -0.07 : 0) - m.corpo.rotation.x) * k; m.corpo.position.y = pulo;
  m.rodas.forEach((r, i) => { r.gira.rotation.x += v * dt / 0.42; if (i < 2) r.r.rotation.y = -c.volante * 0.45; });
}
function efeitos(dt) {
  for (const c of corrida.carros) {
    const sx = Math.sin(c.h), cz = Math.cos(c.h), tras = (l) => [c.x - sx * 2 - cz * l, 0.3, c.z - cz * 2 + sx * l];
    if (c.derrapando && Math.random() < dt * 50) soltar(...tras(Math.random() < 0.5 ? 0.9 : -0.9), c.carga > 1.5 ? "#ff6bcb" : c.carga > 0.6 ? "#4dd9ff" : "#ffffff", 0.4, 0.5);
    if (c.turbo && Math.random() < dt * 60) soltar(...tras((Math.random() - 0.5) * 0.8), Math.random() < 0.5 ? "#ffe14d" : "#ff7a2f", 0.25, 0.55);
    if (c.fora && Math.abs(c.vel) > 8 && Math.random() < dt * 22) soltar(...tras((Math.random() - 0.5) * 2), TEMAS[corrida.pista.id].chao, 0.4, 0.4);
  }
  const e = corrida.eu; if (e.batida > 0.25 && cam.treme <= 0.05) { cam.treme = 0.5; bipe(95, 130, 0.14); if (toque) navigator.vibrate?.(30); }
  cam.treme = Math.max(0, cam.treme - dt * 1.6);
}
function filmar(c, dt) {
  const v = Math.hypot(c.vx, c.vz), k = 1 - Math.exp(-dt * 5.5), rumo = v > 6 && (c.vel ?? 0) > 0 ? Math.atan2(c.vx, c.vz) : c.h;
  cam.h += C.voltaAng(c.h + C.voltaAng(rumo - c.h) * 0.5 - cam.h) * k;
  const retrato = innerWidth < innerHeight, longe = retrato ? 10.5 : 8.2, alto = retrato ? 5 : 3.7;
  let h = cam.h, l = longe + v * 0.035; if (fim) { cam.gira = (cam.gira ?? 0) + dt * 0.5; h += cam.gira; } else cam.gira = 0;
  const t = cam.treme * 0.5, tr = () => (Math.random() - 0.5) * t;
  camera.position.set(c.x - Math.sin(h) * l + tr(), alto + tr(), c.z - Math.cos(h) * l + tr());
  camera.lookAt(c.x + Math.sin(h) * 5, 1.2, c.z + Math.cos(h) * 5);
  cam.fov += ((retrato ? 74 : 62) + v * 0.16 + (c.turbo ? 11 : 0) - cam.fov) * Math.min(1, dt * 5); camera.fov = cam.fov; camera.updateProjectionMatrix();
}
function ajustar() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); render.setSize(innerWidth, innerHeight, false); }
addEventListener("resize", ajustar);

/* ---------- painel ---------- */
const mini = $("mini"), mx = mini.getContext("2d"); let fundoMapa, escala;
function caminho(p, t, folga) {
  const x0 = Math.min(...p.x), x1 = Math.max(...p.x), z0 = Math.min(...p.z), z1 = Math.max(...p.z), e = (t - folga * 2) / Math.max(x1 - x0, z1 - z0);
  const ox = (t - (x1 - x0) * e) / 2, oz = (t - (z1 - z0) * e) / 2;
  return (x, z) => [t - (ox + (x - x0) * e), t - (oz + (z - z0) * e)]; // +z para cima, direita de verdade a direita
}
function prepararMapa() {
  const p = corrida.pista; escala = caminho(p, 240, 22); fundoMapa = new Path2D();
  for (let i = 0; i < p.N; i += 2) fundoMapa[i ? "lineTo" : "moveTo"](...escala(p.x[i], p.z[i])); fundoMapa.closePath();
}
function painel(c, agora) {
  const por = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  por("pos", `${corrida.ordem().indexOf(c) + 1}º/${corrida.carros.length}`);
  por("volta", `Volta ${Math.min(C.VOLTAS, Math.max(1, c.volta + 1))}/${C.VOLTAS}`); por("tempo", tempo(c.chegou ?? Math.max(0, corrida.t)));
  por("vel", String(Math.round(Math.abs(c.vel ?? 0) * 3.6)));
  const b = $("carga"); b.style.transform = `scaleX(${c.turbo ? Math.min(1, c.turbo / 1.5) : Math.min(1, c.carga / 1.5)})`; b.style.background = c.turbo ? "#ff7a2f" : c.carga > 1.5 ? "#ff6bcb" : c.carga > 0.6 ? "#4dd9ff" : "#fff";
  mx.clearRect(0, 0, 240, 240); mx.lineJoin = "round"; mx.strokeStyle = "#111"; mx.lineWidth = 17; mx.stroke(fundoMapa); mx.strokeStyle = "#fff"; mx.lineWidth = 9; mx.stroke(fundoMapa);
  for (const o of corrida.carros) { const [x, y] = escala(o.x, o.z), r = o === c ? 13 : 9; mx.fillStyle = "#111"; mx.fillRect(x - r, y - r, r * 2, r * 2); mx.fillStyle = CORES[o.cor]; mx.fillRect(x - r + 4, y - r + 4, r * 2 - 8, r * 2 - 8); }
}

/* ---------- conexao e sala ---------- */
const base = location.href.split(/[?#]/)[0], cliente = new Colyseus.Client(new URL("ws", base).href);
let sala = null, ocupado = false, desenho = "";
const msg = (t) => { if ($("msg").textContent !== t) $("msg").textContent = t; };

async function entrar(abrir, porCodigo) {
  if (ocupado || sala) return;
  ocupado = true; ligarSom(); mostrar(); msg("Conectando...");
  guarda.por("nome", $("nome").value.trim()); guarda.por("cor", cor);
  try {
    const r = await abrir({ nome: $("nome").value, cor }); let motivo = "";
    sala = r; history.replaceState(null, "", "?sala=" + r.roomId); $("msg").textContent = "";
    r.onStateChange(atualizar); r.onError(() => {});
    r.onMessage("relogio", ([eco, t]) => corrida?.acertar(eco, t));
    r.onMessage("volta", ([x, z, h, i, progresso]) => { if (corrida) Object.assign(corrida.eu, { x, z, h, i, progresso, vx: 0, vz: 0 }); });
    r.onMessage("reinicio", () => { motivo = "O servidor foi atualizado. É só entrar de novo."; });
    r.onDrop(() => { motivo = "A conexão caiu. Tente entrar de novo."; if (corrida) aviso("Sem conexão...", 15000); else msg("Conexão caiu. Reconectando..."); });
    r.onReconnect(() => { motivo = ""; $("aviso").hidden = true; msg(""); atualizar(); });
    r.onLeave(() => { sala = null; if (corrida) fechar(); history.replaceState(null, "", base); convidado = null; mostrar(); msg(motivo); });
  } catch (e) {
    msg(porCodigo && e instanceof Colyseus.MatchMakeError ? "Essa sala encheu, está no meio de uma corrida ou não existe mais." : "Não consegui falar com o servidor. Tente de novo daqui a pouco.");
  }
  ocupado = false; if (sala?.state) atualizar(); else mostrar();
}
function atualizar() {
  const s = sala?.state, meu = s?.carros?.get(sala.sessionId); if (!meu) return;
  cor = meu.cor;
  if (s.fase === "corrida" && meu.correndo && !corrida) comecar();
  if (s.fase === "sala" && corrida) fechar();
  // Durante a corrida o estado muda 20 vezes por segundo: so refaz a sala se algo dela mudou.
  const marca = JSON.stringify([s.fase, s.pista, s.nivel, s.dono, s.auto, [...s.carros].map(([id, c]) => [id, c.nome, c.cor, c.online, c.lugar])]);
  if (marca !== desenho && !corrida) { desenho = marca; mostrar(); }
}
const botao = (texto, apertado, acao) => { const b = document.createElement("button"); b.type = "button"; b.textContent = texto; b.setAttribute("aria-pressed", apertado); b.onclick = acao; return b; };
const MAPAS = C.PISTAS.map((d) => {
  const p = C.montarPista(d), e = caminho(p, 120, 14); let s = ""; for (let k = 0; k < p.N; k += 4) s += (k ? "L" : "M") + e(p.x[k], p.z[k]).map((v) => v.toFixed(1)).join(" ");
  return { km: (p.total / 1000).toFixed(1).replace(".", ","), svg: `<svg viewBox="0 0 120 120" aria-hidden="true" style="background:${TEMAS[d.id].chao}"><path d="${s}Z" fill="none" stroke="#111" stroke-width="13" stroke-linejoin="round"/><path d="${s}Z" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></svg>` };
});
function mostrar() {
  const s = sala?.state, dentro = !!s?.carros?.size;
  $("fora").hidden = dentro; $("sala").hidden = !dentro;
  for (const id of ["rapida", "criar", "entrarSala"]) $(id).disabled = ocupado;
  $("convidado").hidden = !convidado; $("normal").hidden = !!convidado;
  const gente = dentro ? [...s.carros.values()].filter((c) => !c.bot) : [];
  const usadas = gente.map((c) => c.cor);
  $("cores").replaceChildren(...CORES.map((c, i) => {
    const b = botao("", i === cor, () => { if (sala) sala.send("cor", i); else { cor = i; mostrar(); } }); b.style.background = c; b.setAttribute("aria-label", "Cor " + (i + 1)); b.disabled = i !== cor && usadas.includes(i); return b;
  }));
  if (!dentro) return;
  const mando = s.dono === sala.sessionId, todos = [...s.carros], correndo = s.fase === "corrida", resultado = !correndo && todos.some(([, c]) => c.lugar);
  $("tSala").textContent = correndo ? "Corrida em andamento" : resultado ? "Resultado" : "Sala " + sala.roomId;
  const lista = resultado ? todos.sort(([, a], [, b]) => (a.lugar || 99) - (b.lugar || 99)) : todos.filter(([, c]) => !c.bot);
  $("gente").replaceChildren(...lista.map(([id, c]) => {
    const l = document.createElement("li"), q = document.createElement("i"), n = document.createElement("span"), t = document.createElement("b"); q.style.background = CORES[c.cor];
    n.textContent = (c.lugar && !correndo ? c.lugar + "º " : "") + c.nome + (id === sala.sessionId ? " (você)" : "") + (c.online ? "" : " (caiu)");
    t.textContent = c.lugar && !correndo ? (c.chegou >= 0 ? tempo(c.chegou) : c.bot ? "" : "não chegou") : id === s.dono ? "dono" : ""; l.append(q, n, t); return l;
  }));
  const vagas = 6 - gente.length; $("vagas").textContent = `${gente.length} de 6 pessoas.` + (vagas ? ` Robôs completam ${vagas === 1 ? "a vaga" : "as " + vagas + " vagas"}.` : "");
  $("pistas").replaceChildren(...C.PISTAS.map((d, i) => {
    const b = botao("", i === s.pista, () => sala.send("pista", i)), rec = guarda.ler(d.id, null);
    b.innerHTML = `${MAPAS[i].svg}<b>${d.nome}</b><small>${typeof rec === "number" ? "Sua volta " + tempo(rec) : MAPAS[i].km + " km"}</small>`; b.disabled = !mando || correndo; return b;
  }));
  $("niveis").replaceChildren(...C.NIVEIS.map((d, i) => { const b = botao(d.nome, i === s.nivel, () => sala.send("nivel", i)); b.disabled = !mando || correndo; return b; }));
  $("largar").hidden = !mando || correndo; $("largar").textContent = resultado ? "Correr de novo" : "Largar";
  $("espera").textContent = correndo ? "Você entra na próxima." : s.auto >= 0 ? `Larga sozinho em ${s.auto} s.` : mando ? "" : "Esperando o dono da sala largar.";
}
let convidado = new URLSearchParams(location.search).get("sala"); if (!/^[a-z]{5}$/i.test(convidado ?? "")) convidado = null;
$("nome").value = guarda.ler("nome", ""); mostrar();
if (convidado) { convidado = convidado.toUpperCase(); msg("Você foi chamado para a sala " + convidado + "."); }
$("rapida").onclick = () => entrar((d) => cliente.joinOrCreate("corrida", d));
$("criar").onclick = () => entrar((d) => cliente.create("corrida", { ...d, privada: true }));
$("entrarSala").onclick = () => entrar((d) => cliente.joinById(convidado, d), true);
$("outra").onclick = () => { convidado = null; history.replaceState(null, "", base); msg(""); mostrar(); };
$("largar").onclick = () => { ligarSom(); sala?.send("largar"); };
$("sairSala").onclick = $("sairCorrida").onclick = () => sala?.leave();
$("convite").onclick = async () => {
  const url = base + "?sala=" + sala.roomId;
  try { if (toque && navigator.share) await navigator.share({ title: "Pé na Tábua", text: "Bora correr?", url }); else { await navigator.clipboard.writeText(url); msg("Link copiado."); } }
  catch (e) { if (e.name !== "AbortError") msg(url); }
};
const somTexto = () => { $("som").textContent = mudo ? "Som: desligado" : "Som: ligado"; }; somTexto();
$("parar").onclick = $("continuar").onclick = pausar; $("som").onclick = () => { mudo = !mudo; guarda.por("mudo", mudo); somTexto(); };

// Para inspecionar no console e nos testes.
window.pnt = { get corrida() { return corrida; }, get sala() { return sala; }, C, modelos, info: render.info };
