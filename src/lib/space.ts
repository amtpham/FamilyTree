// Spreads things out along a line. No DOM, and nothing about families.

// Item `b` must be at least `by` to the right of item `a`.
export interface Rule { a: number; b: number; by: number }

const ROUNDS = 60, STEPS = 6;

// Moves items as near as possible to where they'd like to be while keeping every rule. `wants` is told where
// everything is now, and answers with where each item would like to be. Rules that contradict earlier ones are dropped.
export function space(start: number[], rules: Rule[], wants: (positions: number[]) => number[]): number[] {
  const after: Rule[][] = start.map(() => []), kept: Rule[] = [];
  const leadsTo = (from: number, to: number) => {
    const seen = new Set([from]);
    for (const i of seen) for (const { b } of after[i]) { if (b === to) return true; seen.add(b); }
    return false;
  };
  for (const rule of rules) if (rule.a !== rule.b && !leadsTo(rule.b, rule.a)) { after[rule.a].push(rule); kept.push(rule); }

  // Left to right: everything comes after whatever it must be right of.
  const sorted: number[] = [], visited = new Set<number>();
  const visit = (i: number) => { if (visited.has(i)) return; visited.add(i); after[i].forEach(r => visit(r.b)); sorted.unshift(i); };
  start.forEach((_, i) => visit(i));
  const settle = (x: number[]) => { for (const i of sorted) for (const { b, by } of after[i]) x[b] = Math.max(x[b], x[i] + by); return x; };

  // Every broken rule pushes its two items apart, and remembers how hard, so it can ease off again later.
  // (Hildreth's method: this settles on the least total movement.)
  let x = settle([...start]);
  const push = kept.map(() => 0);
  for (let round = 0; round < ROUNDS; round++) {
    // Half way there each time, so two items that want each other's place meet in the middle.
    const before = x;
    x = wants(x).map((want, i) => (want + before[i]) / 2);
    kept.forEach(({ a, b }, i) => { x[a] -= push[i]; x[b] += push[i]; });
    for (let step = 0; step < STEPS; step++) {
      kept.forEach(({ a, b, by }, i) => {
        const more = Math.max(-push[i], (by - x[b] + x[a]) / 2);
        push[i] += more; x[a] -= more; x[b] += more;
      });
    }
    if (x.every((at, i) => Math.abs(at - before[i]) < 0.02)) break;
  }
  return settle(x);
}
