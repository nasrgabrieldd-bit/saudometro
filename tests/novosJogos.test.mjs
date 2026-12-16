// Testes da lógica pura dos 5 jogos rápidos (sem DOM, sem Supabase). Rodam com: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateLevel, isSolvable, isFree, sizeFor, countFor, DIR } from "../js/games/capifuga.js";
import { N, SHAPES, shapeCells, dims, emptyGrid, fits, canPlaceAnywhere, fullLines, clearFull, scoreFor } from "../js/games/capibloco.js";
import { CAT, MECH } from "../js/games/capizap.js";
import { G, CS, paintAt, countOwners } from "../js/games/capitinta.js";
import { STEP, tapBar, roundWinner, clampBar } from "../js/games/capidedao.js";

// gerador de números repetível, pra o teste dar o mesmo resultado sempre
function seeded(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

test("CapiFuga: toda fase gerada tem solução (200 fases de vários tamanhos)", () => {
  for (let lvl = 0; lvl < 20; lvl++) {
    for (let seed = 1; seed <= 10; seed++) {
      const level = generateLevel(lvl, seeded(seed * 97 + lvl));
      assert.equal(level.N, sizeFor(lvl));
      assert.ok(level.pieces.length >= 3, `fase ${lvl} veio com poucas capivaras`);
      assert.ok(level.pieces.length <= countFor(lvl));
      assert.ok(isSolvable(level), `fase ${lvl} (semente ${seed}) sem solução`);
    }
  }
});

test("CapiFuga: capivara com o caminho bloqueado não sai, com caminho livre sai", () => {
  const a = { x: 0, y: 0, d: "r" }, b = { x: 2, y: 0, d: "d" };
  assert.equal(isFree([a, b], 4, a), false);
  assert.equal(isFree([a, b], 4, b), true);
  assert.equal(isFree([a], 4, a), true);
  assert.deepEqual(Object.keys(DIR).sort(), ["d", "l", "r", "u"]);
});

test("CapiBloco: encaixe respeita borda e peças já colocadas", () => {
  const g = emptyGrid();
  const linha3 = shapeCells(["###"]);
  assert.ok(fits(g, linha3, 0, 0));
  assert.ok(fits(g, linha3, 0, N - 3));
  assert.ok(!fits(g, linha3, 0, N - 2), "passou da borda direita");
  assert.ok(!fits(g, linha3, -1, 0), "passou da borda de cima");
  g[0][1] = 1;
  assert.ok(!fits(g, linha3, 0, 0), "encaixou em cima de outra peça");
});

test("CapiBloco: linha e coluna cheias somem juntas e o placar combina", () => {
  const g = emptyGrid();
  for (let i = 0; i < N; i++) { g[3][i] = 1; g[i][5] = 1; } // linha 3 + coluna 5 (cruzam em [3][5])
  const { rows, cols } = fullLines(g);
  assert.deepEqual(rows, [3]); assert.deepEqual(cols, [5]);
  assert.equal(clearFull(g), 2);
  assert.ok(g.every((r) => r.every((v) => v === 0)), "sobrou peça depois da limpeza");
  assert.equal(scoreFor(4, 0), 4);
  assert.equal(scoreFor(4, 1), 14);
  assert.equal(scoreFor(4, 2), 44, "combo de 2 linhas vale mais que 2 linhas separadas");
});

test("CapiBloco: fim de jogo só quando nenhuma peça cabe", () => {
  const g = emptyGrid();
  assert.ok(SHAPES.every((s) => canPlaceAnywhere(g, shapeCells(s))));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if ((r + c) % 2 === 0) g[r][c] = 1; // xadrez: só sobra casa solta
  assert.ok(canPlaceAnywhere(g, shapeCells(["#"])));
  assert.ok(!canPlaceAnywhere(g, shapeCells(["##"])));
  for (const s of SHAPES) { const [h, w] = dims(shapeCells(s)); assert.ok(h <= N && w <= N); }
});

test("CapiZap: catálogo tem 150+ variações, todas com mecânica existente e comando", () => {
  assert.ok(CAT.length >= 150, `só ${CAT.length} variações`);
  for (const v of CAT) {
    assert.ok(MECH[v.m], `mecânica ${v.m} não existe`);
    assert.ok(typeof v.verb === "string" && v.verb.length > 0);
  }
  assert.ok(new Set(CAT.map((v) => v.m)).size >= 15, "poucas mecânicas diferentes");
  const unicas = new Set(CAT.map((v) => JSON.stringify(v)));
  assert.equal(unicas.size, CAT.length, "tem variação repetida no catálogo");
});

test("CapiTinta: pinta só dentro do raio e conta cada dono", () => {
  const own = new Uint8Array(G * G);
  paintAt(own, 5, 5, 17, 1);
  const [a, b] = countOwners(own);
  assert.ok(a > 0 && b === 0);
  paintAt(own, 5, 5, 17, 2); // o outro passa por cima
  const [a2, b2] = countOwners(own);
  assert.equal(a2, 0); assert.equal(b2, a);
  const fora = new Uint8Array(G * G);
  paintAt(fora, 5, 5, 17, 1);
  assert.equal(fora[(G - 1) * G + (G - 1)], 0, "pintou longe do raio");
  assert.ok(CS > 0);
});

test("Capidedão: a barra anda STEP por toque, trava em ±1 e define o vencedor", () => {
  assert.equal(tapBar(0, 1), STEP);
  assert.equal(tapBar(0, -1), -STEP);
  assert.equal(clampBar(5), 1);
  let s = 0, toques = 0;
  while (roundWinner(s) === null && toques < 1000) { s = tapBar(s, 1); toques++; }
  assert.equal(roundWinner(s), 0);
  assert.ok(toques >= 25 && toques <= 30, `rodada de ${toques} toques`);
  assert.equal(roundWinner(-1), 1);
  assert.equal(roundWinner(0.3), null);
});

test("jogos rápidos: tudo que o jogo usa está no cache offline do service worker", () => {
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  for (const f of ["capidedao", "capizap", "capitinta", "capibloco", "capifuga", "ngCommon"]) assert.ok(sw.includes(`js/games/${f}.js`), `sw.js não guarda ${f}.js`);
  const todos = ["oi", "brava", "gamer", "festa", "fitness", "thug", "pipoca", "cafe", "mochila", "laptop", "apaixonada", "leitura"];
  for (const p of todos) assert.ok(sw.includes(`img/capi/${p}.webp`), `sw.js não guarda a pose ${p}`);
  const jogos = ["capidedao", "capizap", "capitinta", "capibloco", "capifuga", "ngCommon"].map((f) => readFileSync(new URL(`../js/games/${f}.js`, import.meta.url), "utf8")).join("\n");
  assert.ok(!/fetch\(|supabase|XMLHttpRequest|https?:\/\//.test(jogos.replace(/\/\/.*$/gm, "")), "um jogo rápido fala com a rede e não funcionaria offline");
});
