import type { Pair } from "./pack.ts";

/**
 * Hierarchical clustering of divers, for the Krill swarms page.
 *
 * Distance between two divers is 100 minus their pack score (0 = dive exactly alike, 100 = least alike
 * of anyone). Pairs without enough dives in common have no distance. Clusters are joined bottom-up,
 * closest first, using the average distance between their members ("average linkage"), and missing
 * pairs are left out of that average. The join heights make the tree (dendrogram), and reading its
 * leaves left to right gives an order that puts alike divers next to each other in the matrix.
 */
export type Tree = { ids: number[]; height: number; left?: Tree; right?: Tree };

/** Two divers further apart than this never share a swarm: average pack score of 70 or more. */
export const SWARM_MAX_DISTANCE = 30;

export type Distances = (a: number, b: number) => number | null;

export function distancesFrom(pairs: Pair[]): Distances {
  const d = new Map<string, number>();
  for (const p of pairs) d.set(`${Math.min(p.a, p.b)}-${Math.max(p.a, p.b)}`, 100 - p.overall);
  return (a, b) => (a === b ? 0 : (d.get(`${Math.min(a, b)}-${Math.max(a, b)}`) ?? null));
}

/** Average distance between two groups over the pairs we know; null when we know none. */
function linkage(x: number[], y: number[], dist: Distances): number | null {
  let sum = 0;
  let n = 0;
  for (const a of x)
    for (const b of y) {
      const v = dist(a, b);
      if (v == null) continue;
      sum += v;
      n++;
    }
  return n ? sum / n : null;
}

export function cluster(ids: number[], dist: Distances): Tree | null {
  let nodes: Tree[] = ids.map((id) => ({ ids: [id], height: 0 }));
  if (!nodes.length) return null;
  while (nodes.length > 1) {
    let best: { i: number; j: number; h: number } | null = null;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        // Groups with nothing in common go last, at the top of the scale.
        const h = linkage(nodes[i].ids, nodes[j].ids, dist) ?? 100;
        if (!best || h < best.h) best = { i, j, h };
      }
    const { i, j, h } = best!;
    const [left, right] = [nodes[i], nodes[j]];
    // Keep heights monotonic so the tree never draws a join below its children.
    const joined: Tree = { ids: [...left.ids, ...right.ids], height: Math.max(h, left.height, right.height), left, right };
    nodes = [...nodes.filter((_, k) => k !== i && k !== j), joined];
  }
  return nodes[0];
}

/** The swarms: subtrees joined at or below `maxDistance`, biggest first. Singletons swim solo. */
export function swarms(tree: Tree | null, maxDistance = SWARM_MAX_DISTANCE): number[][] {
  if (!tree) return [];
  const out: number[][] = [];
  const walk = (t: Tree) => {
    if (t.height <= maxDistance || !t.left || !t.right) out.push(t.ids);
    else {
      walk(t.left);
      walk(t.right);
    }
  };
  walk(tree);
  return out.sort((a, b) => b.length - a.length);
}
