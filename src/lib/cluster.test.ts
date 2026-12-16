import { test } from "node:test";
import assert from "node:assert/strict";
import type { Pair } from "./pack.ts";
import { cluster, distancesFrom, swarms } from "./cluster.ts";

const pair = (a: number, b: number, overall: number): Pair => ({ a, b, overall, shared: 20, gap: 0, together: null, sameTier: 0 });

test("divers who dive alike end up in the same swarm, next to each other", () => {
  // 1, 2 and 3 dive alike; 4 and 5 dive alike; the two groups don't.
  const pairs = [pair(1, 2, 90), pair(1, 3, 85), pair(2, 3, 88), pair(4, 5, 92), pair(1, 4, 20), pair(1, 5, 25), pair(2, 4, 30), pair(3, 5, 15)];
  const tree = cluster([1, 2, 3, 4, 5], distancesFrom(pairs))!;
  assert.deepEqual(swarms(tree, 30).map((s) => [...s].sort()), [[1, 2, 3], [4, 5]]);
  const order = tree.ids;
  assert.ok(Math.abs(order.indexOf(4) - order.indexOf(5)) === 1, `4 and 5 sit together in ${order}`);
  assert.equal(tree.height > 30, true);
});

test("a diver with no pairs swims solo", () => {
  const tree = cluster([1, 2, 3], distancesFrom([pair(1, 2, 95)]))!;
  assert.deepEqual(swarms(tree, 30), [[1, 2], [3]]);
  assert.equal(tree.height, 100);
  assert.equal(cluster([], distancesFrom([])), null);
});
