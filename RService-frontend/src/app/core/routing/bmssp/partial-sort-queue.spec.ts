import { describe, expect, it } from 'vitest';
import { BmsspKey, compareBmsspKey, INF_KEY } from './bmssp.types';
import { PartialSortQueue } from './partial-sort-queue';

describe('PartialSortQueue (Lemma 3.3)', () => {
  const k = (dist: number, vertexId: number): BmsspKey => ({ dist, hops: 0, vertexId });

  it('splits D1 blocks and pulls M smallest entries with accurate separator bound', () => {
    const pq = new PartialSortQueue(3, INF_KEY);
    const values = [40, 10, 80, 30, 50, 20, 70, 60, 90, 5];
    values.forEach((d, idx) => pq.insert(idx, k(d, idx)));

    expect(pq.size).toBe(10);
    expect(pq.splitCount).toBeGreaterThan(0);

    const first = pq.pull();
    expect(first.vertices.length).toBe(3);
    expect(first.vertices.sort((a, b) => values[a] - values[b]).map((i) => values[i])).toEqual([
      5, 10, 20,
    ]);
    expect(first.bound.dist).toBe(30);

    const second = pq.pull();
    expect(second.vertices.map((i) => values[i]).sort((a, b) => a - b)).toEqual([30, 40, 50]);
    expect(second.bound.dist).toBe(60);

    const third = pq.pull();
    expect(third.vertices.map((i) => values[i]).sort((a, b) => a - b)).toEqual([60, 70, 80]);
    expect(third.bound.dist).toBe(90);

    const fourth = pq.pull();
    expect(fourth.vertices.map((i) => values[i])).toEqual([90]);
    expect(compareBmsspKey(fourth.bound, INF_KEY)).toBe(0);
    expect(pq.isEmpty).toBe(true);
  });

  it('handles BatchPrepend larger than M and decrease-key updates across D0/D1', () => {
    const pq = new PartialSortQueue(4, k(1000, -1));
    for (let i = 0; i < 10; i++) {
      pq.insert(i, k(500 + i * 10, i));
    }

    // Improve vertex 5 from 550 down to 12 and prepend a large batch < 500
    const batch: Array<[number, BmsspKey]> = [
      [5, k(12, 5)],
      [100, k(40, 100)],
      [101, k(15, 101)],
      [102, k(90, 102)],
      [103, k(5, 103)],
      [104, k(70, 104)],
      [105, k(25, 105)],
      [106, k(110, 106)],
      [107, k(2, 107)],
      [108, k(60, 108)],
      [5, k(50, 5)], // Worse duplicate for vertex 5 must be ignored
    ];
    pq.batchPrepend(batch);
    expect(pq.size).toBe(19);

    const pulled1 = pq.pull();
    const pulledKeys1 = pulled1.vertices.map((v) => v);
    expect(pulledKeys1).toContain(107);
    expect(pulledKeys1).toContain(103);
    expect(pulledKeys1).toContain(5);
    expect(pulledKeys1).toContain(101);
    expect(pulled1.bound.dist).toBe(25);
  });

  it('handles M = 1 boundary cleanly', () => {
    const pq = new PartialSortQueue(1, INF_KEY);
    pq.insert(1, k(30, 1));
    pq.insert(2, k(10, 2));
    pq.insert(3, k(20, 3));

    const order: number[] = [];
    while (!pq.isEmpty) {
      order.push(...pq.pull().vertices);
    }
    expect(order).toEqual([2, 3, 1]);
  });
});
