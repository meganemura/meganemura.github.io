// Turns the metrics history of each tool repository into one board, grouped by metric,
// so the same kind of number from every repository sits side by side with what it counts.
// Boundary: pure. The caller fetches each history.jsonl; this module parses text and
// returns words and numbers, and knows nothing of the DOM or the network.

export type Lang = "en" | "ja";

// The two repositories that publish a history today, each on its own Pages site.
export const sources = [
  { repo: "sigfactory", history: "https://meganemura.github.io/sigfactory/history.jsonl" },
  { repo: "tydy", history: "https://meganemura.github.io/tydy/history.jsonl" },
] as const;

interface Lean {
  models: number;
  theorems: number;
  sorry: number;
  axioms: number;
  stages: Record<string, number>;
  build: string;
}

interface Line {
  at: string;
  lean?: Lean;
  target?: { name: string };
  features?: { calls: Record<string, number> };
  types?: { typed: number; all: number };
  commands?: { writes: number; stages: Record<string, number> };
}

export interface Row {
  subject: string;
  value: string;
  detail: string;
  at: string;
  href: string;
}

export interface Card {
  id: string;
  title: string;
  meaning: string;
  rows: Row[];
}

export function parseHistory(text: string): Line[] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Line);
}

// The newest run: every line written at the newest time, one per target app, in file order.
function newestRun(lines: readonly Line[]): Line[] {
  const at = lines.reduce((max, line) => (line.at > max ? line.at : max), "");
  return lines.filter((line) => line.at === at);
}

const appTitles: Record<string, string> = { codetriage: "CodeTriage", writebook: "Writebook", lobsters: "Lobsters", fizzy: "Fizzy", campfire: "Campfire" };
const appTitle = (name: string) => appTitles[name] ?? name;

const count = (n: number) => n.toLocaleString("en-US");
const percent = (n: number, d: number) => (d === 0 ? "-" : `${Math.floor((100 * n) / d)}%`);

const words = {
  en: {
    of: (n: number, d: number, unit: string) => `${count(n)} of ${count(d)} ${unit}`,
    calls: "calls",
    models: "models",
    writes: "commands that write code",
    leanTail: (l: Lean) => `sorry ${l.sorry}, axioms ${l.axioms}, build ${l.build}`,
    cards: {
      theorems: ["Lean theorems", "Theorems the Lean models prove. sorry and axioms count proofs left open."],
      certified: ["Lean models with a checked certificate", "Share of the Lean models where a real run writes a certificate that Lean checks."],
      covered: ["Work backed by a Lean model", "Share of the tool's work that goes through something modeled in Lean. sigfactory counts an app's calls to Rails features; tydy counts its commands that write code."],
      checked: ["Work checked on a real app", "Share of an app's calls to Rails features whose Lean model was checked on that same app."],
      typed: ["Calls with a known type", "Share of an app's method calls where the type checker knows the receiver's type, after sigfactory writes its RBS."],
    },
  },
  ja: {
    of: (n: number, d: number, unit: string) => `${count(n)} / ${count(d)} ${unit}`,
    calls: "呼び出し",
    models: "モデル",
    writes: "書き換えるコマンド",
    leanTail: (l: Lean) => `sorry ${l.sorry}、公理 ${l.axioms}、ビルド ${l.build}`,
    cards: {
      theorems: ["Lean の定理", "Lean モデルが証明している定理の数です。sorry と公理は、証明が残っている数です。"],
      certified: ["証明書を Lean で確かめたモデル", "Lean モデルのうち、実際の実行が書いた証明書を Lean が確かめているものの割合です。"],
      covered: ["Lean モデルのある処理", "ツールの処理のうち、Lean でモデルにした部分を通るものの割合です。sigfactory はアプリから Rails の機能への呼び出し、tydy はコードを書き換えるコマンドで数えます。"],
      checked: ["実際のアプリで確かめた処理", "アプリから Rails の機能への呼び出しのうち、その機能の Lean モデルを同じアプリで確かめたものの割合です。"],
      typed: ["型がわかる呼び出し", "sigfactory が RBS を書いたあと、アプリのメソッド呼び出しのうち型検査器が受け手の型を知っているものの割合です。"],
    },
  },
} as const;

export function board(histories: Readonly<Record<string, string>>, lang: Lang): Card[] {
  const w = words[lang];
  const cards: Record<keyof typeof w.cards, Row[]> = { theorems: [], certified: [], covered: [], checked: [], typed: [] };
  for (const { repo } of sources) {
    const text = histories[repo];
    if (text === undefined) continue;
    const run = newestRun(parseHistory(text));
    const first = run[0];
    if (!first) continue;
    const href = `https://meganemura.github.io/${repo}/`;
    const at = first.at.slice(0, 10);
    const row = (subject: string, value: string, detail: string): Row => ({ subject, value, detail, at, href });
    if (first.lean) {
      const lean = first.lean;
      cards.theorems.push(row(repo, count(lean.theorems), w.leanTail(lean)));
      const certified = lean.stages.certified ?? 0;
      cards.certified.push(row(repo, percent(certified, lean.models), w.of(certified, lean.models, w.models)));
    }
    for (const line of run) {
      const subject = line.target ? `${repo} · ${appTitle(line.target.name)}` : repo;
      if (line.features) {
        const calls = line.features.calls;
        const all = Object.values(calls).reduce((sum, n) => sum + n, 0);
        const modeled = (calls.shop ?? 0) + (calls.target ?? 0);
        cards.covered.push(row(subject, percent(modeled, all), w.of(modeled, all, w.calls)));
        cards.checked.push(row(subject, percent(calls.target ?? 0, all), w.of(calls.target ?? 0, all, w.calls)));
      }
      if (line.types) cards.typed.push(row(subject, percent(line.types.typed, line.types.all), w.of(line.types.typed, line.types.all, w.calls)));
      if (line.commands) {
        const backed = (line.commands.stages.modeled ?? 0) + (line.commands.stages.certified ?? 0);
        cards.covered.push(row(subject, percent(backed, line.commands.writes), w.of(backed, line.commands.writes, w.writes)));
      }
    }
  }
  return (Object.keys(cards) as (keyof typeof cards)[])
    .filter((id) => cards[id].length > 0)
    .map((id) => ({ id, title: w.cards[id][0], meaning: w.cards[id][1], rows: cards[id] }));
}
