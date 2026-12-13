import { expect, test } from "vitest";
import { board } from "../scripts/metrics/index.ts";

const lean = { models: 64, theorems: 271, sorry: 0, axioms: 0, stages: { modeled: 7, replayed: 5, certified: 52 }, build: "pass" };
const sigfactory = [
  { at: "2026-12-12T18:00:00Z", target: { name: "codetriage" }, lean: { ...lean, theorems: 1 }, features: { calls: { open: 1, shop: 0, target: 0 } }, types: { typed: 1, all: 2 } },
  { at: "2026-12-13T21:05:55Z", target: { name: "codetriage" }, lean, features: { calls: { open: 70, shop: 82, target: 319 } }, types: { typed: 1279, all: 2114 } },
  { at: "2026-12-13T21:05:55Z", target: { name: "writebook" }, lean, features: { calls: { open: 174, shop: 308, target: 319 } }, types: { typed: 2360, all: 3322 } },
].map((line) => JSON.stringify(line)).join("\n");
const tydy = JSON.stringify({
  at: "2026-12-13T08:21:01Z",
  lean: { models: 56, theorems: 205, sorry: 0, axioms: 0, stages: { modeled: 16, certified: 40 }, build: "fail" },
  commands: { writes: 48, stages: { open: 26, modeled: 0, certified: 22 } },
});

const flat = (lang: "en" | "ja") =>
  board({ sigfactory, tydy }, lang).map((card) => [card.title, ...card.rows.map((row) => `${row.subject}: ${row.value} (${row.detail}) ${row.at}`)]);

test("groups the newest run of each repository by metric", () => {
  expect(flat("en")).toEqual([
    ["Lean theorems", "sigfactory: 271 (sorry 0, axioms 0, build pass) 2026-12-13", "tydy: 205 (sorry 0, axioms 0, build fail) 2026-12-13"],
    ["Lean models with a checked certificate", "sigfactory: 81% (52 of 64 models) 2026-12-13", "tydy: 71% (40 of 56 models) 2026-12-13"],
    [
      "Work backed by a Lean model",
      "sigfactory · CodeTriage: 85% (401 of 471 calls) 2026-12-13",
      "sigfactory · Writebook: 78% (627 of 801 calls) 2026-12-13",
      "tydy: 45% (22 of 48 commands that write code) 2026-12-13",
    ],
    ["Work checked on a real app", "sigfactory · CodeTriage: 67% (319 of 471 calls) 2026-12-13", "sigfactory · Writebook: 39% (319 of 801 calls) 2026-12-13"],
    ["Calls with a known type", "sigfactory · CodeTriage: 60% (1,279 of 2,114 calls) 2026-12-13", "sigfactory · Writebook: 71% (2,360 of 3,322 calls) 2026-12-13"],
  ]);
});

test("writes the counts in Japanese order", () => {
  expect(flat("ja")[2]?.[1]).toBe("sigfactory · CodeTriage: 85% (401 / 471 呼び出し) 2026-12-13");
});

test("leaves out a repository whose history did not load", () => {
  expect(board({ tydy }, "en").map((card) => card.rows.map((row) => row.subject))).toEqual([["tydy"], ["tydy"], ["tydy"]]);
});
