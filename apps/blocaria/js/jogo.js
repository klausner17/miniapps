import * as G from "../vendor/three-0.188.0.js";
import * as M from "./mundo.js";
import { FACES, NOMES, icone, pintar } from "./texturas.js";

const { T, ALT, CH, NCH, MAR, B, BLOCOS } = M;
const $ = (id) => document.getElementById(id);
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const toque = matchMedia("(pointer: coarse)").matches;
const CORES = ["#ff6bcb", "#4dd9ff", "#a3ff5c", "#ff8a3d", "#9b7bff", "#f4f1ea"];
const { dados: pixels, telas } = pintar();

/* ---------- guardado neste aparelho ---------- */
const guarda = {
  ler(k, padrao) { try { return JSON.parse(localStorage.getItem("blocaria:" + k)) ?? padrao; } catch { return padrao; } },
  por(k, v) { try { localStorage.setItem("blocaria:" + k, JSON.stringify(v)); } catch {} },
};
let meuId = guarda.ler("id", null);
if (!meuId) { meuId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join(""); guarda.por("id", meuId); }
let cor = guarda.ler("cor", Math.floor(Math.random() * CORES.length));

/* ---------- estado ---------- */
let mapa = null, sala = null, codigo = null, jogando = false, saindo = false;
let barra = guarda.ler("barra", null);
if (!Array.isArray(barra) || barra.length !== 9 || !barra.every((b) => M.quebravel(b))) barra = [B.tabuas, B.calcamento, B.tijolo, B.vidro, B.tocha, B.tronco, B.grama, B.vermelho, B.branco];
let vaga = 0;
const eu = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, giro: 0, olhar: 0, chao: false, nadando: false };
const relogio = { base: 0, em: 0, dia: 1200 };
const outros = new Map();

/* ---------- cena ---------- */
const canvas = $("tela");
const render = new G.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
render.setPixelRatio(Math.min(devicePixelRatio, toque ? 1.5 : 2));
const cena = new G.Scene();
cena.background = new G.Color();
cena.fog = new G.Fog(0xffffff, 1, 100);
const camera = new G.PerspectiveCamera(72, 1, 0.08, 400);
camera.rotation.order = "YXZ";
const luzCena = new G.HemisphereLight(0xffffff, 0x9a8f80, 3);
cena.add(luzCena);
let raioChunks = toque ? 5 : 8;

const textura = new G.DataArrayTexture(pixels, 16, 16, NOMES.length);
textura.format = G.RGBAFormat; textura.colorSpace = G.NoColorSpace;
textura.magFilter = G.NearestFilter; textura.minFilter = G.LinearMipmapLinearFilter;
textura.generateMipmaps = true; textura.needsUpdate = true;

const comuns = { mapa: { value: textura }, dia: { value: 1 }, nevoa: { value: new G.Color() }, perto: { value: 40 }, longe: { value: 90 } };
const VERT = `
attribute vec4 a_p; attribute vec4 a_l;
varying vec3 v_uv; varying vec3 v_luz; varying float v_d;
uniform float dia;
void main(){
  float cam = mod(a_p.w, 256.0), sombra = floor(a_p.w / 256.0) / 255.0;
  v_uv = vec3(a_l.xy / 16.0, cam);
  float c = a_l.z / 255.0, f = a_l.w / 255.0;
  c = mix(c * c, c, 0.35) * dia; f = mix(f * f, f, 0.4);
  vec3 ceu = mix(vec3(0.62, 0.74, 1.0), vec3(1.0), dia) * c;
  v_luz = max(max(ceu, vec3(1.0, 0.84, 0.6) * f), vec3(0.055, 0.06, 0.075)) * sombra;
  vec4 p = modelViewMatrix * vec4(a_p.xyz / 16.0, 1.0);
  v_d = length(p.xyz);
  gl_Position = projectionMatrix * p;
}`;
const FRAG = (agua) => `
precision highp sampler2DArray;
uniform sampler2DArray mapa; uniform vec3 nevoa; uniform float perto, longe;
varying vec3 v_uv; varying vec3 v_luz; varying float v_d;
void main(){
  vec4 t = texture(mapa, vec3(v_uv.xy, floor(v_uv.z + 0.5)));
  ${agua ? "" : "if (t.a < 0.5) discard;"}
  float n = smoothstep(perto, longe, v_d);
  gl_FragColor = vec4(mix(t.rgb * v_luz, nevoa, n), ${agua ? "mix(0.72, 1.0, n)" : "1.0"});
}`;
const matSolido = new G.ShaderMaterial({ uniforms: comuns, vertexShader: VERT, fragmentShader: FRAG(false) });
const matAgua = new G.ShaderMaterial({ uniforms: comuns, vertexShader: VERT, fragmentShader: FRAG(true), transparent: true, side: G.DoubleSide, depthWrite: false });

// Todas as malhas usam o mesmo indice: 2 triangulos por quadrado.
const MAX_FACES = 60000;
const indices = new Uint32Array(MAX_FACES * 6);
for (let i = 0, v = 0, k = 0; i < MAX_FACES; i++, v += 4) { indices[k++] = v; indices[k++] = v + 1; indices[k++] = v + 2; indices[k++] = v; indices[k++] = v + 2; indices[k++] = v + 3; }
const indice = new G.BufferAttribute(indices, 1);
const esfera = new G.Sphere(new G.Vector3(CH / 2, ALT / 2, CH / 2), Math.hypot(CH / 2, ALT / 2, CH / 2));

function criarMalha(m, material, cx, cz, ordem) {
  const g = new G.BufferGeometry();
  g.setAttribute("a_p", new G.BufferAttribute(m.p, 4));
  g.setAttribute("a_l", new G.BufferAttribute(m.l, 4));
  g.setIndex(indice); g.setDrawRange(0, Math.min(m.n, MAX_FACES) * 6); g.boundingSphere = esfera;
  const o = new G.Mesh(g, material);
  o.position.set(cx * CH, 0, cz * CH); o.renderOrder = ordem;
  o.updateMatrix(); o.matrixAutoUpdate = false;
  cena.add(o);
  return o;
}
function soltar(o) { if (!o) return; cena.remove(o); o.geometry.setIndex(null); o.geometry.dispose(); }

// Mar em volta da ilha, ate a neblina.
const matMar = new G.MeshBasicMaterial({ color: 0x3f7fdc });
for (const [x, z, l, p] of [[T / 2, -T, 5 * T, 2 * T], [T / 2, 2 * T, 5 * T, 2 * T], [-T, T / 2, 2 * T, T], [2 * T, T / 2, 2 * T, T]]) {
  const o = new G.Mesh(new G.PlaneGeometry(l, p), matMar);
  o.rotation.x = -Math.PI / 2; o.position.set(x, MAR + 14 / 16, z); cena.add(o);
}
// Sol, lua e nuvens
const astro = (cor, t) => { const o = new G.Mesh(new G.PlaneGeometry(t, t), new G.MeshBasicMaterial({ color: cor, fog: false, depthWrite: false })); o.renderOrder = -2; cena.add(o); return o; };
const sol = astro(0xfff2b0, 34), lua = astro(0xe8eefc, 22);
const nuvens = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"); g.fillStyle = "#fff";
  let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { const x = r() * 64 | 0, y = r() * 64 | 0, l = 4 + r() * 9 | 0, a = 2 + r() * 4 | 0; for (const i2 of [0, -64]) for (const j2 of [0, -64]) { g.fillRect(x + i2, y + j2, l, a); g.fillRect(x + 2 + i2, y + a + j2, l - 2, 2); } }
  const t = new G.CanvasTexture(c); t.wrapS = t.wrapT = G.RepeatWrapping; t.repeat.set(1.6, 1.6); t.magFilter = t.minFilter = G.NearestFilter; t.generateMipmaps = false;
  const o = new G.Mesh(new G.PlaneGeometry(900, 900), new G.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.75, side: G.DoubleSide, fog: false, depthWrite: false }));
  o.rotation.x = -Math.PI / 2; o.position.y = ALT + 26; o.renderOrder = -1; cena.add(o); return o;
})();
// Contorno do bloco mirado e o escurecer enquanto quebra
const contorno = new G.LineSegments(new G.EdgesGeometry(new G.BoxGeometry(1.004, 1.004, 1.004)), new G.LineBasicMaterial({ color: 0x111111 }));
const quebra = new G.Mesh(new G.BoxGeometry(1.006, 1.006, 1.006), new G.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, depthWrite: false }));
contorno.visible = quebra.visible = false; quebra.renderOrder = 3; cena.add(contorno, quebra);

/* ---------- malhas dos chunks ---------- */
let obreiro = null, emVoo = 0;
const chunks = new Map(); // chave -> { solido, agua }
const urgentes = new Set(), depois = new Set(), pedidos = new Set();
const chave = (cx, cz) => cx + cz * NCH;

function ligarObreiro() {
  if (obreiro) return;
  obreiro = new Worker(new URL("./trabalho.js", import.meta.url), { type: "module" });
  obreiro.onerror = () => aviso("Não consegui montar o mundo neste navegador.");
  obreiro.onmessage = ({ data }) => {
    if (data.tipo === "mundo") { mapa = data.mapa; comecar(); return; }
    emVoo--;
    const k = chave(data.cx, data.cz);
    pedidos.delete(k);
    const velho = chunks.get(k);
    soltar(velho?.solido); soltar(velho?.agua);
    chunks.set(k, {
      solido: data.solido.n ? criarMalha(data.solido, matSolido, data.cx, data.cz, 0) : null,
      agua: data.agua.n ? criarMalha(data.agua, matAgua, data.cx, data.cz, 1) : null,
    });
  };
}
function pedir(k) {
  urgentes.delete(k); depois.delete(k); pedidos.add(k); emVoo++;
  obreiro.postMessage({ tipo: "malha", cx: k % NCH, cz: Math.floor(k / NCH) });
}
// Ordem dos chunks em volta, do mais perto para o mais longe.
const espiral = [];
for (let z = -10; z <= 10; z++) for (let x = -10; x <= 10; x++) espiral.push([x, z, Math.hypot(x, z)]);
espiral.sort((a, b) => a[2] - b[2]);

function cuidarChunks() {
  const cx = Math.floor(eu.x / CH), cz = Math.floor(eu.z / CH);
  const visivel = (k) => Math.hypot(k % NCH - cx, Math.floor(k / NCH) - cz) <= raioChunks + 0.5;
  // Um chunk ja pedido pode ser pedido de novo: o segundo resultado vem depois e vale.
  for (const k of urgentes) { if (emVoo >= 6) break; if (visivel(k)) pedir(k); else { urgentes.delete(k); } }
  if (emVoo < 2) for (const [x, z, d] of espiral) {
    if (d > raioChunks || emVoo >= 2) break;
    const a = cx + x, b = cz + z;
    if (a < 0 || b < 0 || a >= NCH || b >= NCH) continue;
    const k = chave(a, b);
    if (!chunks.has(k) && !pedidos.has(k)) pedir(k);
  }
  if (emVoo < 2) for (const k of depois) { if (emVoo >= 2) break; if (chunks.has(k)) pedir(k); else depois.delete(k); }
  for (const [k, c] of chunks) if (!visivel(k) && Math.hypot(k % NCH - cx, Math.floor(k / NCH) - cz) > raioChunks + 2) { soltar(c.solido); soltar(c.agua); chunks.delete(k); }
}

/** Aplica [indice, bloco, ...] vindo daqui ou do servidor. */
function aplicar(lista) {
  const novas = [];
  for (let n = 0; n < lista.length; n += 2) {
    const i = lista[n], b = lista[n + 1];
    if (mapa[i] === b) continue;
    mapa[i] = b; novas.push(i, b);
    const x = i % T, z = Math.floor(i / T) % T, cx = x >> 4, cz = z >> 4;
    for (let j = -1; j <= 1; j++) for (let q = -1; q <= 1; q++) {
      const a = cx + j, c = cz + q;
      if (a < 0 || c < 0 || a >= NCH || c >= NCH) continue;
      const colado = (j === 0 || (j < 0 ? x % CH === 0 : x % CH === 15)) && (q === 0 || (q < 0 ? z % CH === 0 : z % CH === 15));
      (colado ? urgentes : depois).add(chave(a, c));
    }
  }
  if (novas.length) obreiro.postMessage({ tipo: "mudar", lista: novas });
  return novas.length > 0;
}

/* ---------- som ---------- */
let audio = null;
function som(tom, forca = 0.16) {
  try {
    audio ??= new AudioContext(); audio.resume();
    const n = audio.sampleRate * 0.09 | 0, buf = audio.createBuffer(1, n, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const f = audio.createBufferSource(), p = audio.createBiquadFilter(), g = audio.createGain();
    f.buffer = buf; p.type = "lowpass"; p.frequency.value = tom; g.gain.value = forca;
    f.connect(p).connect(g).connect(audio.destination); f.start();
  } catch {}
}
const tomDe = (b) => (BLOCOS[b].dureza ?? 0.3) * 3200 + 300;

/* ---------- mira ---------- */
const dir = new G.Vector3();
/** Anda de bloco em bloco pela linha do olhar. */
function mirar(d) {
  const o = [eu.x, eu.y + M.OLHO, eu.z], v = [d.x, d.y, d.z];
  const p = o.map(Math.floor), s = v.map(Math.sign), n = [0, 0, 0];
  const inc = v.map((a) => (a ? Math.abs(1 / a) : Infinity));
  const prox = v.map((a, i) => (a ? (a > 0 ? p[i] + 1 - o[i] : o[i] - p[i]) * inc[i] : Infinity));
  for (let t = 0; t <= M.ALCANCE;) {
    const b = M.ler(mapa, ...p);
    if (b !== B.ar && b !== B.agua && M.dentro(...p)) return { p, n, b, t };
    const e = prox[0] < prox[1] ? (prox[0] < prox[2] ? 0 : 2) : prox[1] < prox[2] ? 1 : 2;
    t = prox[e]; prox[e] += inc[e]; p[e] += s[e];
    n[0] = n[1] = n[2] = 0; n[e] = -s[e];
  }
  return null;
}
function direcao(px, py) {
  if (px === undefined) return camera.getWorldDirection(dir);
  return dir.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
}
function mudar(x, y, z, b) {
  if (!sala) return;
  aplicar(M.efeitos(mapa, x, y, z, b).flat());
  sala.send("bloco", [x, y, z, b]);
}
function colocar(alvo) {
  if (!alvo) return;
  const b = barra[vaga];
  let [x, y, z] = alvo.p;
  if (!M.substituivel(alvo.b)) { x += alvo.n[0]; y += alvo.n[1]; z += alvo.n[2]; }
  if (!M.dentro(x, y, z) || !M.substituivel(M.ler(mapa, x, y, z))) return;
  if (M.apoiado(b) && !M.opaco(M.ler(mapa, x, y - 1, z))) return aviso(BLOCOS[b].nome + " precisa de chão firme embaixo.");
  if (M.solido(b) && (M.encosta(x, y, z, eu) || [...outros.values()].some((o) => M.encosta(x, y, z, o.alvo)))) return;
  mudar(x, y, z, b); som(tomDe(b) * 0.7);
}
const quebrando = { ativo: false, px: undefined, py: undefined, p: null, t: 0, espera: 0 };
function cuidarMira(dt) {
  const q = quebrando, alvo = mirar(direcao(q.ativo ? q.px : undefined, q.py));
  contorno.visible = !!alvo && (!toque || q.ativo);
  if (alvo) contorno.position.set(alvo.p[0] + 0.5, alvo.p[1] + 0.5, alvo.p[2] + 0.5);
  q.espera -= dt;
  if (!q.ativo || !alvo || !M.quebravel(alvo.b) || q.espera > 0) { quebra.visible = false; q.t = 0; return; }
  if (!q.p || q.p.some((v, i) => v !== alvo.p[i])) { q.p = [...alvo.p]; q.t = 0; }
  q.t += dt;
  const total = BLOCOS[alvo.b].dureza;
  quebra.visible = true; quebra.position.copy(contorno.position);
  quebra.material.opacity = 0.55 * limitar(q.t / total, 0, 1);
  if (q.t >= total) { som(tomDe(alvo.b)); mudar(...alvo.p, B.ar); q.t = 0; q.p = null; q.espera = 0.12; }
}

/* ---------- movimento ---------- */
const teclas = new Set(), analogico = { x: 0, y: 0 };
let pulando = false;
function andar(dt) {
  let fx = (teclas.has("KeyD") || teclas.has("ArrowRight") ? 1 : 0) - (teclas.has("KeyA") || teclas.has("ArrowLeft") ? 1 : 0) + analogico.x;
  let fz = (teclas.has("KeyS") || teclas.has("ArrowDown") ? 1 : 0) - (teclas.has("KeyW") || teclas.has("ArrowUp") ? 1 : 0) + analogico.y;
  const f = Math.hypot(fx, fz); if (f > 1) { fx /= f; fz /= f; }
  const corre = teclas.has("ShiftLeft") || teclas.has("ShiftRight") || Math.hypot(analogico.x, analogico.y) > 0.95;
  const pe = M.ler(mapa, Math.floor(eu.x), Math.floor(eu.y + 0.4), Math.floor(eu.z));
  eu.nadando = pe === B.agua;
  const vel = eu.nadando ? 3.2 : corre ? 6.2 : 4.5, s = Math.sin(eu.giro), c = Math.cos(eu.giro);
  const k = Math.min(1, dt * (eu.chao ? 14 : 6));
  eu.vx += ((fx * c + fz * s) * vel - eu.vx) * k;
  eu.vz += ((fz * c - fx * s) * vel - eu.vz) * k;
  const pula = pulando || teclas.has("Space");
  if (eu.nadando) { eu.vy += (pula ? 16 : -7) * dt; eu.vy = limitar(eu.vy, -3, 3.6); }
  else { eu.vy = Math.max(-38, eu.vy - 26 * dt); if (pula && eu.chao) { eu.vy = 8.5; eu.chao = false; } }

  const partes = Math.ceil(Math.max(Math.abs(eu.vx), Math.abs(eu.vy), Math.abs(eu.vz)) * dt / 0.3) || 1;
  let travou = false;
  eu.chao = false;
  for (let i = 0; i < partes; i++) {
    const p = dt / partes;
    const y = eu.y + eu.vy * p;
    if (!M.bate(mapa, eu.x, y, eu.z, 0.001)) eu.y = y;
    else {
      if (eu.vy < 0) { eu.chao = true; const piso = Math.floor(y + 0.001) + 1; if (piso - eu.y < 0.01 && !M.bate(mapa, eu.x, piso, eu.z, 0.001)) eu.y = piso; }
      eu.vy = 0;
    }
    const x = limitar(eu.x + eu.vx * p, 0.4, T - 0.4);
    if (!M.bate(mapa, x, eu.y, eu.z, 0.001)) eu.x = x; else { travou = true; eu.vx = 0; }
    const z = limitar(eu.z + eu.vz * p, 0.4, T - 0.4);
    if (!M.bate(mapa, eu.x, eu.y, z, 0.001)) eu.z = z; else { travou = true; eu.vz = 0; }
  }
  // No toque, sobe degrau de 1 bloco sozinho; na agua, ajuda a sair para a margem.
  if (travou && f > 0.3 && ((toque && eu.chao) || (eu.nadando && pula))) {
    const ax = eu.x + (fx * c + fz * s) * 0.5, az = eu.z + (fz * c - fx * s) * 0.5;
    if (!M.bate(mapa, ax, Math.floor(eu.y) + 1.05, az)) eu.vy = eu.nadando ? 7.5 : 8.5;
  }
}
let enviadoEm = 0, enviado = "";
function contar(agora) {
  if (!sala || agora - enviadoEm < 80) return;
  const p = [eu.x, eu.y, eu.z, eu.giro, eu.olhar].map((v) => Math.round(v * 1000) / 1000), s = p.join();
  if (s === enviado) return;
  sala.send("andar", p); enviado = s; enviadoEm = agora;
}

/* ---------- outros jogadores ---------- */
function boneco(j) {
  const g = new G.Group(), roupa = new G.MeshLambertMaterial({ color: CORES[j.cor] }), pele = new G.MeshLambertMaterial({ color: 0xffdfb8 }), preto = new G.MeshLambertMaterial({ color: 0x222222 });
  const cubo = (l, a, p, m, x, y, z, pai = g) => { const o = new G.Mesh(new G.BoxGeometry(l, a, p), m); o.position.set(x, y, z); pai.add(o); return o; };
  cubo(0.62, 0.55, 0.4, roupa, 0, 0.68, 0);
  const cabeca = new G.Group(); cabeca.position.y = 0.96; g.add(cabeca);
  cubo(0.72, 0.66, 0.66, pele, 0, 0.33, 0, cabeca);
  cubo(0.78, 0.18, 0.72, roupa, 0, 0.66, 0, cabeca); cubo(0.5, 0.06, 0.24, roupa, 0, 0.6, -0.44, cabeca);
  for (const x of [-0.16, 0.16]) cubo(0.09, 0.16, 0.03, preto, x, 0.32, -0.335, cabeca);
  const membro = (l, a, m, x, y) => { const p = new G.Group(); p.position.set(x, y, 0); cubo(l, a, l, m, 0, -a / 2, 0, p); g.add(p); return p; };
  const pernas = [membro(0.22, 0.42, preto, -0.16, 0.42), membro(0.22, 0.42, preto, 0.16, 0.42)];
  const bracos = [membro(0.18, 0.46, pele, -0.41, 0.93), membro(0.18, 0.46, pele, 0.41, 0.93)];
  const c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 512; c.height = 80;
  x.font = "700 44px 'Space Grotesk',sans-serif"; const l = Math.min(500, x.measureText(j.nome).width + 40);
  x.fillStyle = "#111"; x.fillRect(256 - l / 2, 6, l, 68); x.fillStyle = "#fff"; x.fillRect(256 - l / 2 + 5, 11, l - 10, 58);
  x.fillStyle = "#111"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(j.nome, 256, 42);
  const t = new G.CanvasTexture(c); t.colorSpace = G.SRGBColorSpace; t.minFilter = G.LinearFilter; t.generateMipmaps = false;
  const nome = new G.Sprite(new G.SpriteMaterial({ map: t, fog: false })); nome.scale.set(2.4, 0.375, 1); nome.position.y = 2.15; g.add(nome);
  cena.add(g);
  return { g, cabeca, pernas, bracos, fase: 0, alvo: j, x: j.x, y: j.y, z: j.z, giro: j.giro };
}
function tirar(id) {
  const o = outros.get(id); if (!o) return;
  cena.remove(o.g); outros.delete(id);
  o.g.traverse((n) => { if (!n.isSprite) n.geometry?.dispose(); n.material?.map?.dispose(); n.material?.dispose(); });
}
function sincronizar() {
  const js = sala?.state?.jogadores; if (!js) return;
  js.forEach((j, id) => {
    if (id === sala.sessionId || outros.has(id)) return;
    outros.set(id, boneco(j)); if (jogando) aviso(j.nome + " entrou.");
  });
  for (const [id, o] of outros) if (!js.has(id)) { aviso(o.alvo.nome + " saiu."); tirar(id); }
  $("gente").textContent = js.size;
}
function animarOutros(dt) {
  const k = Math.min(1, dt * 12);
  for (const o of outros.values()) {
    const a = o.alvo, dx = (a.x - o.x) * k, dz = (a.z - o.z) * k;
    if (Math.hypot(a.x - o.x, a.z - o.z) > 8) { o.x = a.x; o.y = a.y; o.z = a.z; } else { o.x += dx; o.y += (a.y - o.y) * k; o.z += dz; }
    let dg = a.giro - o.giro; dg -= Math.round(dg / (2 * Math.PI)) * 2 * Math.PI; o.giro += dg * k;
    o.g.position.set(o.x, o.y, o.z); o.g.rotation.y = o.giro; o.cabeca.rotation.x = a.olhar * 0.8;
    o.g.visible = Math.hypot(o.x - eu.x, o.z - eu.z) > 0.7 || Math.abs(o.y - eu.y) > 1.5; // colado em mim, so taparia a tela
    const v = Math.hypot(dx, dz) / dt; o.fase += v * dt * 2.6;
    const b = Math.sin(o.fase) * Math.min(0.9, v * 0.25);
    o.pernas[0].rotation.x = o.bracos[1].rotation.x = b; o.pernas[1].rotation.x = o.bracos[0].rotation.x = -b;
  }
}

/* ---------- ceu ---------- */
const DIA = new G.Color("#8fd0ff"), NOITE = new G.Color("#0d1330"), POENTE = new G.Color("#ffab7a"), FUNDO = new G.Color("#2c62b8"), aux = new G.Color();
function ceu(agora) {
  const h = ((relogio.base + (agora - relogio.em) / 1000) % relogio.dia) / relogio.dia;
  // 70% dia, 30% noite
  const a = h < 0.7 ? (h / 0.7) * Math.PI : Math.PI + ((h - 0.7) / 0.3) * Math.PI, alt = Math.sin(a);
  const claro = limitar(alt * 3.2 + 0.35, 0, 1);
  comuns.dia.value = 0.2 + 0.8 * claro;
  aux.copy(NOITE).lerp(DIA, claro).lerp(POENTE, Math.max(0, 1 - Math.abs(alt) * 5) * 0.55);
  const submerso = M.ler(mapa, Math.floor(camera.position.x), Math.floor(camera.position.y + 0.1), Math.floor(camera.position.z)) === B.agua;
  if (submerso) aux.copy(FUNDO).multiplyScalar(0.3 + 0.7 * claro);
  const longe = submerso ? 18 : raioChunks * CH - 6;
  // O shader dos blocos usa a cor crua; o resto da cena, a do three.
  cena.background.copy(aux); cena.fog.color.copy(aux); cena.fog.far = longe; cena.fog.near = submerso ? 1 : longe * 0.55;
  comuns.nevoa.value.copy(aux).convertLinearToSRGB(); comuns.perto.value = cena.fog.near; comuns.longe.value = longe;
  matMar.color.set("#3f7fdc").multiplyScalar(0.12 + 0.75 * claro);
  luzCena.intensity = 0.7 + 2.4 * claro;
  const p = camera.position;
  for (const [o, s] of [[sol, 1], [lua, -1]]) { o.position.set(p.x + Math.cos(a) * 300 * s, p.y + alt * 300 * s, p.z + 60); o.lookAt(p); o.visible = !submerso && alt * s > -0.15; }
  nuvens.position.x = p.x; nuvens.position.z = p.z; nuvens.material.color.setScalar(0.12 + 0.88 * claro); nuvens.visible = !submerso;
  nuvens.material.map.offset.set(((p.x + agora * 0.0009) / 900 * 1.6) % 1, (-p.z / 900 * 1.6) % 1);
}

/* ---------- quadro a quadro ---------- */
let ultimo = 0, medida = 0, quadros = 0;
function quadro(agora) {
  if (!jogando) return;
  requestAnimationFrame(quadro);
  const dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora;
  if (dt <= 0) return;
  // So cai depois que o chao apareceu.
  if (chunks.has(chave(Math.floor(eu.x / CH), Math.floor(eu.z / CH)))) andar(dt);
  camera.position.set(eu.x, eu.y + M.OLHO, eu.z); camera.rotation.set(eu.olhar, eu.giro, 0); camera.updateMatrixWorld();
  cuidarMira(dt); contar(agora); cuidarChunks(); animarOutros(dt); ceu(agora);
  render.render(cena, camera);
  // Aparelho sofrendo: enxerga menos longe.
  quadros++; medida += dt;
  if (medida > 3) { const fps = quadros / medida; if (fps < 32 && raioChunks > 3 && emVoo === 0 && document.visibilityState === "visible") raioChunks--; quadros = medida = 0; }
}
function ajustar() { camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 82 : 72; camera.updateProjectionMatrix(); render.setSize(innerWidth, innerHeight, false); }
addEventListener("resize", ajustar); ajustar();

/* ---------- conexao ---------- */
const base = location.href.split(/[?#]/)[0];
const cliente = new Colyseus.Client(new URL("ws", base).href);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function entrar(c) {
  const r = await cliente.joinOrCreate("mundo", { codigo: c, id: meuId, nome: guarda.ler("nome", ""), cor });
  r.reconnection.enabled = false; // aqui se entra de novo pelo codigo, serve ate para deploy
  sala = r; enviado = "";
  let info; const mudancas = [], fila = [];
  let pronto = false;
  r.onMessage("mundo", (m) => { info = m; });
  r.onMessage("mudancas", (u8) => { const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); for (let i = 0; i < u8.byteLength; i += 5) mudancas.push(v.getUint32(i, true), v.getUint8(i + 4)); });
  r.onMessage("fim", () => {
    Object.assign(eu, { x: info.x, y: info.y, z: info.z, giro: info.giro, vx: 0, vy: 0, vz: 0 });
    Object.assign(relogio, { base: info.hora, em: performance.now(), dia: info.dia });
    if (mapa) { aplicar(mudancas); liberar(); }
    else { ligarObreiro(); obreiro.postMessage({ tipo: "gerar", seed: info.seed, mudancas, faces: FACES }); aoComecar = liberar; }
  });
  const liberar = () => { pronto = true; for (const l of fila) aplicar(l); };
  r.onMessage("b", (l) => { if (pronto) aplicar(l); else fila.push(l); });
  r.onMessage("volta", ([x, y, z]) => { eu.x = x; eu.y = y; eu.z = z; eu.vx = eu.vy = eu.vz = 0; });
  r.onMessage("reinicio", () => {});
  r.onStateChange(sincronizar);
  r.onError(() => {});
  r.onLeave(() => { if (sala === r) { sala = null; for (const id of [...outros.keys()]) tirar(id); if (!saindo) religar(); } });
  r.send("pronto");
}
let aoComecar = null;
const motivo = (e) => (e?.code === 4040 ? "Esse mundo não existe. Confira o código."
  : e?.code === 4290 ? e.message : "Não consegui falar com o servidor. Tente de novo daqui a pouco.");

async function religar() {
  $("caiu").hidden = false;
  for (let i = 0; !sala && !saindo; i++) {
    await espera(Math.min(8000, 700 * 1.6 ** i));
    try { await entrar(codigo); } catch (e) { if (e?.code === 4040) { sair(); return $("msg").textContent = motivo(e); } }
  }
  $("caiu").hidden = true;
}
async function abrir(c) {
  $("msg").textContent = "Entrando..."; document.body.classList.add("ocupado");
  guarda.por("nome", $("nome").value.trim()); guarda.por("cor", cor);
  try {
    if (!c) { const r = await fetch(new URL("ws/novo", base), { method: "POST" }); if (!r.ok) throw { code: r.status === 429 ? 4290 : 0, message: "Muitos mundos novos agora. Tente mais tarde." }; c = (await r.json()).codigo; }
    codigo = c.toUpperCase();
    try { await entrar(codigo); } catch (e) { if (e?.code === 4040 || e?.code === 4290) throw e; await espera(900); await entrar(codigo); }
    $("msg").textContent = "Montando o mundo...";
  } catch (e) { $("msg").textContent = motivo(e); document.body.classList.remove("ocupado"); }
}
function comecar() {
  aoComecar?.();
  const lista = guarda.ler("mundos", []).filter((m) => m !== codigo); guarda.por("mundos", [codigo, ...lista].slice(0, 8));
  history.replaceState(null, "", "?mundo=" + codigo);
  document.body.classList.remove("ocupado"); document.body.classList.add("jogando");
  $("codigo").textContent = codigo; jogando = true; saindo = false; ultimo = performance.now();
  sincronizar(); requestAnimationFrame(quadro);
  aviso(toque ? "Toque para colocar, segure para quebrar." : "Clique na tela para olhar em volta. Esquerdo quebra, direito coloca, E abre os blocos.", 6000);
}
// Recarregar garante memoria limpa para o proximo mundo.
function sair() { saindo = true; const s = sala; sala = null; Promise.resolve(s?.leave()).catch(() => {}).finally(() => { location.href = base; }); setTimeout(() => { location.href = base; }, 1500); }

/* ---------- interface ---------- */
let fimAviso;
function aviso(t, ms = 2800) { $("aviso").textContent = t; $("aviso").hidden = false; clearTimeout(fimAviso); fimAviso = setTimeout(() => { $("aviso").hidden = true; }, ms); }
const escolha = $("escolha"), menu = $("menu");
const aberto = () => escolha.open || menu.open;
function desenharBarra() {
  $("barra").replaceChildren(...barra.map((b, i) => {
    const e = document.createElement("button"); e.type = "button"; e.setAttribute("aria-label", BLOCOS[b].nome); e.setAttribute("aria-pressed", i === vaga);
    e.append(icone(telas, b)); e.onclick = () => { if (i === vaga) abrirEscolha(); else pegar(i); }; return e;
  }));
  $("nomeBloco").textContent = BLOCOS[barra[vaga]].nome;
}
function pegar(i) { vaga = (i + 9) % 9; desenharBarra(); }
function trocarVaga(b) { const i = barra.indexOf(b); if (i >= 0) vaga = i; else barra[vaga] = b; guarda.por("barra", barra); desenharBarra(); }
function abrirEscolha() { parar(); document.exitPointerLock?.(); escolha.showModal(); }
$("grade").append(...BLOCOS.flatMap((d, b) => {
  if (!M.quebravel(b)) return [];
  const e = document.createElement("button"); e.type = "button"; const s = document.createElement("span"); s.textContent = d.nome;
  e.append(icone(telas, b), s); e.onclick = () => { trocarVaga(b); escolha.close(); travar(); }; return [e];
}));
desenharBarra();
$("mais").onclick = abrirEscolha;
$("abrirMenu").onclick = () => { parar(); document.exitPointerLock?.(); menu.showModal(); };
$("sair").onclick = sair;
for (const d of [escolha, menu]) { d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); }); }
$("convite").onclick = async () => {
  const url = base + "?mundo=" + codigo;
  try {
    if (toque && navigator.share) await navigator.share({ title: "Blocaria", text: "Vem construir comigo!", url });
    else { await navigator.clipboard.writeText(url); aviso("Link copiado."); menu.close(); }
  } catch (e) { if (e.name !== "AbortError") { menu.close(); aviso(url, 9000); } }
};

// menu inicial
$("nome").value = guarda.ler("nome", "");
$("cores").append(...CORES.map((c, i) => {
  const e = document.createElement("button"); e.type = "button"; e.style.background = c; e.setAttribute("aria-label", "Cor " + (i + 1)); e.setAttribute("aria-pressed", i === cor);
  e.onclick = () => { cor = i; [...$("cores").children].forEach((o, n) => o.setAttribute("aria-pressed", n === i)); }; return e;
}));
$("novo").onclick = () => abrir();
$("porCodigo").onsubmit = (e) => { e.preventDefault(); const c = $("cod").value.trim().toUpperCase(); if (/^[A-Z]{6}$/.test(c)) abrir(c); else $("msg").textContent = "O código tem 6 letras."; };
{
  const c = new URLSearchParams(location.search).get("mundo");
  if (c && /^[a-z]{6}$/i.test(c)) { $("cod").value = c.toUpperCase(); $("msg").textContent = "Você foi chamado para um mundo. Escolha seu nome e entre."; $("entrarCod").classList.add("go"); $("novo").classList.remove("go"); }
  const l = guarda.ler("mundos", []);
  if (l.length) { $("recentes").hidden = false; $("lista").append(...l.map((m) => { const e = document.createElement("button"); e.type = "button"; e.textContent = m; e.onclick = () => abrir(m); return e; })); }
}

/* ---------- controles ---------- */
function parar() { teclas.clear(); quebrando.ativo = false; analogico.x = analogico.y = 0; pulando = false; }
function travar() { if (!toque && jogando) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} } }
const preso = () => document.pointerLockElement === canvas;
const virar = (dx, dy, k) => { eu.giro -= dx * k; eu.olhar = limitar(eu.olhar - dy * k, -1.55, 1.55); };
addEventListener("keydown", (e) => {
  if (!jogando || aberto() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^Digit[1-9]$/.test(e.code)) return pegar(+e.code[5] - 1);
  if (e.code === "KeyE") { e.preventDefault(); return abrirEscolha(); }
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  teclas.add(e.code);
});
addEventListener("keyup", (e) => teclas.delete(e.code));
addEventListener("blur", parar);
document.addEventListener("pointerlockchange", () => { if (!preso()) parar(); });
document.addEventListener("mousemove", (e) => { if (preso()) virar(limitar(e.movementX, -200, 200), limitar(e.movementY, -200, 200), 0.0023); });
addEventListener("wheel", (e) => { if (jogando && !aberto()) pegar(vaga + Math.sign(e.deltaY)); }, { passive: true });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

const dedos = new Map();
canvas.addEventListener("pointerdown", (e) => {
  if (!jogando) return;
  if (e.pointerType === "mouse") {
    if (!preso()) return travar();
    if (e.button === 0) Object.assign(quebrando, { ativo: true, px: undefined, py: undefined, espera: 0 });
    if (e.button === 2) colocar(mirar(direcao()));
    if (e.button === 1) { e.preventDefault(); const a = mirar(direcao()); if (a && M.quebravel(a.b)) trocarVaga(a.b); }
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  const mov = e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.4 && ![...dedos.values()].some((d) => d.mov);
  const d = { mov, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, andou: false, quebrou: false };
  dedos.set(e.pointerId, d);
  if (mov) { const a = $("analogico"); a.style.left = e.clientX + "px"; a.style.top = e.clientY + "px"; a.hidden = false; $("pino").style.transform = ""; }
  else d.relogio = setTimeout(() => { if (!d.andou) { d.quebrou = true; Object.assign(quebrando, { ativo: true, px: d.x, py: d.y, espera: 0, dedo: e.pointerId }); navigator.vibrate?.(12); } }, 260);
});
canvas.addEventListener("pointermove", (e) => {
  const d = dedos.get(e.pointerId); if (!d) return;
  if (d.mov) {
    let x = (e.clientX - d.x0) / 46, y = (e.clientY - d.y0) / 46; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; }
    analogico.x = Math.abs(x) < 0.12 ? 0 : x; analogico.y = Math.abs(y) < 0.12 ? 0 : y;
    $("pino").style.transform = `translate(${x * 40}px,${y * 40}px)`;
  } else {
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 9) d.andou = true;
    if (d.andou) virar(e.clientX - d.x, e.clientY - d.y, 0.0062);
    if (quebrando.ativo && quebrando.dedo === e.pointerId) { quebrando.px = e.clientX; quebrando.py = e.clientY; }
  }
  d.x = e.clientX; d.y = e.clientY;
});
function soltou(e) {
  const d = dedos.get(e.pointerId);
  if (e.pointerType === "mouse") { if (e.button === 0) quebrando.ativo = false; return; }
  if (!d) return;
  dedos.delete(e.pointerId); clearTimeout(d.relogio);
  if (d.mov) { analogico.x = analogico.y = 0; $("analogico").hidden = true; }
  else if (d.quebrou) quebrando.ativo = false;
  else if (!d.andou && e.type === "pointerup") colocar(mirar(direcao(e.clientX, e.clientY)));
}
addEventListener("pointerup", soltou); addEventListener("pointercancel", soltou);
$("pular").addEventListener("pointerdown", (e) => { e.preventDefault(); pulando = true; $("pular").setPointerCapture(e.pointerId); });
for (const t of ["pointerup", "pointercancel"]) $("pular").addEventListener(t, () => { pulando = false; });

// Para inspecionar no console e nos testes.
window.blocaria = { eu, get mapa() { return mapa; }, get sala() { return sala; }, get chunks() { return chunks.size; }, get raio() { return raioChunks; }, outros, relogio, info: render.info };
