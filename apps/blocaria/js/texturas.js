// Texturas 16x16 desenhadas por codigo e os icones da barra.
import { BLOCOS } from "./mundo.js";

const N = 16;
function sorteador(s) { return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0; return ((s ^ (s >>> 14)) >>> 0) / 4294967296; }; }
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Cada receita recebe (x, y, sorteio) com y=0 no topo; devolve cor, ou null = transparente. */
const pontos = (cores, pesos) => (x, y, r) => { let v = r(), i = 0; while (i < cores.length - 1 && v > pesos[i]) v -= pesos[i++]; return cores[i]; };
const terra = pontos(["#8a5f3c", "#7a5232", "#996c46", "#6b472b"], [0.5, 0.25, 0.15, 0.1]);
const grama = pontos(["#6fb544", "#62a63b", "#7ec250", "#569434"], [0.45, 0.25, 0.2, 0.1]);
const pedra = pontos(["#8b8d92", "#7f8186", "#96989d", "#747679"], [0.5, 0.25, 0.15, 0.1]);
const neve = pontos(["#f4f8fc", "#e6eef6", "#ffffff"], [0.6, 0.25, 0.15]);
const minerio = (claro, escuro) => (x, y, r) => {
  const base = pedra(x, y, r);
  const m = [[4, 4], [11, 3], [8, 8], [3, 11], [12, 12]].some(([a, b]) => Math.abs(x - a) + Math.abs(y - b) <= 1 + ((a + b) % 2 && x > a ? 1 : 0));
  return m ? (r() < 0.6 ? claro : escuro) : base;
};
const folha = (a, b, c) => (x, y, r) => { const v = r(); return v < 0.12 ? null : v < 0.5 ? a : v < 0.8 ? b : c; };
const liso = (a, b, borda) => (x, y, r) => (x === 0 || y === 0 || x === 15 || y === 15 ? borda : r() < 0.85 ? a : b);
const flor = (petala, miolo) => (x, y) => {
  if (Math.abs(x - 7.5) < 1 && y > 7) return "#4d8f32";
  if ((x === 5 && y === 11) || (x === 6 && y === 12) || (x === 10 && y === 10) || (x === 9 && y === 11)) return "#5fa83f";
  const d = Math.hypot(x - 7.5, y - 5);
  return d < 1.2 ? miolo : d < 3.2 ? petala : null;
};

const RECEITAS = {
  grama_topo: grama, terra, pedra, neve,
  grama_lado: (x, y, r) => (y < 3 || (y < 5 && (x * 7 + y * 3) % 5 < 2) ? grama(x, y, r) : terra(x, y, r)),
  neve_lado: (x, y, r) => (y < 4 || (y < 6 && (x * 5 + y) % 4 < 2) ? neve(x, y, r) : terra(x, y, r)),
  areia: pontos(["#ead9a0", "#dfcc8f", "#f3e5b3"], [0.6, 0.25, 0.15]),
  argila: pontos(["#a4a9bb", "#989db0", "#b0b5c5"], [0.6, 0.25, 0.15]),
  cascalho: pontos(["#8d8683", "#6f6966", "#a39c98", "#5d5855"], [0.35, 0.3, 0.2, 0.15]),
  agua: (x, y, r) => ((y % 5 === 1 && (x + y * 3) % 9 < 4) ? "#6fa8ee" : r() < 0.8 ? "#3f7fdc" : "#4687e2"),
  tronco: (x, y, r) => (x % 4 === 0 ? "#5a3d22" : (x * 3 + y) % 11 === 0 ? "#634527" : r() < 0.7 ? "#7a5530" : "#846039"),
  tronco_topo: (x, y, r) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.6 ? "#5a3d22" : Math.floor(d) % 2 ? "#b98d56" : "#a87c48"; },
  folhas: folha("#4c9636", "#3f8430", "#5caa42"),
  folhas_pinho: folha("#2f6e52", "#275e47", "#3a7f5f"),
  tabuas: (x, y, r) => (y % 4 === 3 ? "#8b6236" : x === (Math.floor(y / 4) % 2 ? 4 : 12) ? "#93683a" : r() < 0.75 ? "#bd8f55" : "#b18349"),
  calcamento: (x, y, r) => { const l = Math.floor(y / 5), a = (x + l * 4) % 8; return y % 5 === 4 || a === 7 ? "#55575b" : a === 0 || y % 5 === 0 ? "#a5a7ab" : r() < 0.7 ? "#8d8f94" : "#818388"; },
  tijolo: (x, y, r) => { const l = Math.floor(y / 4); return y % 4 === 3 || (x + l * 4) % 8 === 7 ? "#d9cbbd" : r() < 0.7 ? "#b4523c" : "#a34733"; },
  vidro: (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? "#cfeaf2" : (x + y === 8 || x + y === 9 || (x + y === 21 && x > 8)) ? "#ffffff" : null),
  tocha: (x, y) => (x < 7 || x > 8 || y < 6 ? null : y < 8 ? (y === 6 ? "#fff3b0" : "#ffb52e") : x === 7 ? "#8b6236" : "#6f4c28"),
  carvao: minerio("#2d2e31", "#1f2022"),
  cobre: minerio("#e07b45", "#4fae8d"),
  base: pontos(["#3a3a3e", "#232326", "#515156"], [0.4, 0.35, 0.25]),
  cacto: (x, y, r) => (x % 5 === 2 ? "#2f7a35" : (x % 5 === 0 && y % 4 === 1) ? "#e9f3c9" : r() < 0.8 ? "#45994a" : "#3d8c42"),
  cacto_topo: (x, y) => (x < 2 || y < 2 || x > 13 || y > 13 ? "#2f7a35" : "#64b565"),
  flor_vermelha: flor("#e23b3b", "#2b1a1a"),
  flor_amarela: flor("#fff7e0", "#f5b921"),
  capim: (x, y) => { const h = [0, 9, 4, 0, 11, 6, 0, 8, 12, 0, 5, 10, 0, 7, 3, 0][x]; return 16 - y <= h ? (x % 2 ? "#62a63b" : "#78bd4c") : null; },
  branco: liso("#f1efe9", "#e8e5dd", "#d8d4ca"),
  vermelho: liso("#d8453f", "#cc3c37", "#ad302c"),
  azul: liso("#3f73d8", "#386aca", "#2c56a8"),
  amarelo: liso("#f6cb3c", "#ecc032", "#cfa425"),
};
export const NOMES = Object.keys(RECEITAS);
export const camada = Object.fromEntries(NOMES.map((n, i) => [n, i]));

/** Bloco -> [topo, lado, baixo] em numero de camada. */
export const FACES = BLOCOS.map((b) => {
  if (!b.tex) return [0, 0, 0];
  return (Array.isArray(b.tex) ? b.tex : [b.tex, b.tex, b.tex]).map((n) => camada[n]);
});

/** Pixels de todas as camadas, linha de baixo primeiro (como o WebGL espera). */
export function pintar() {
  const dados = new Uint8Array(N * N * 4 * NOMES.length);
  const telas = {};
  NOMES.forEach((nome, c) => {
    const r = sorteador(c * 7919 + 13), tela = document.createElement("canvas");
    tela.width = tela.height = N;
    const cx = tela.getContext("2d"), im = cx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const cor = RECEITAS[nome](x, y, r), a = (x + y * N) * 4, b = c * N * N * 4 + (x + (N - 1 - y) * N) * 4;
      // Transparente leva a cor media das folhas, para a borda nao escurecer de longe.
      const rgb = cor ? hex(cor) : [90, 140, 70];
      for (let i = 0; i < 3; i++) dados[b + i] = im.data[a + i] = rgb[i];
      dados[b + 3] = im.data[a + 3] = cor ? 255 : 0;
    }
    cx.putImageData(im, 0, 0);
    telas[nome] = tela;
  });
  return { dados, telas };
}

/** Icone do bloco: cubinho visto de cima, ou a planta de frente. */
export function icone(telas, b, lado = 48) {
  const c = document.createElement("canvas"); c.width = c.height = lado;
  const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
  const def = BLOCOS[b], t = Array.isArray(def.tex) ? def.tex : [def.tex, def.tex, def.tex];
  if (def.forma) { g.drawImage(telas[t[0]], lado * 0.1, lado * 0.06, lado * 0.8, lado * 0.8); return c; }
  const u = lado / 16 / 16 * 7.2, m = lado / 2;
  const face = (tela, a, b2, c2, d, e, f, sombra) => {
    g.setTransform(a, b2, c2, d, e, f); g.drawImage(tela, 0, 0);
    if (sombra) { g.globalCompositeOperation = "source-atop"; g.fillStyle = `rgba(0,0,0,${sombra})`; g.fillRect(0, 0, 16, 16); g.globalCompositeOperation = "source-over"; }
  };
  const h = 16 * u, y0 = lado * 0.05;
  face(telas[t[0]], u, u / 2, -u, u / 2, m, y0, 0);
  face(telas[t[1]], u, u / 2, 0, u * 1.1, m - h, y0 + h / 2, 0.18);
  face(telas[t[1]], u, -u / 2, 0, u * 1.1, m, y0 + h, 0.36);
  return c;
}
