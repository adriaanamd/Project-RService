import { describe, expect, it } from 'vitest';
import { compareBmsspKey } from './bmssp.types';
import { MinBinaryHeap } from './min-heap';

describe('MinBinaryHeap', () => {
  it('pops entries in strict BmsspKey order', () => {
    const heap = new MinBinaryHeap();
    const items = [
      { v: 5, dist: 12, hops: 1 },
      { v: 2, dist: 4, hops: 2 },
      { v: 9, dist: 4, hops: 1 },
      { v: 1, dist: 4, hops: 1 },
      { v: 7, dist: 0, hops: 0 },
    ];
    for (const item of items) {
      heap.pushOrDecrease(item.v, { dist: item.dist, hops: item.hops, vertexId: item.v });
    }

    const popped = [];
    while (!heap.isEmpty) {
      popped.push(heap.popMin()!);
    }

    expect(popped.map((p) => p.vertexId)).toEqual([7, 1, 9, 2, 5]);
    for (let i = 1; i < popped.length; i++) {
      expect(compareBmsspKey(popped[i - 1].key, popped[i].key)).toBe(-1);
    }
  });

  it('supports decrease-key and ignores worse updates', () => {
    const heap = new MinBinaryHeap();
    expect(heap.pushOrDecrease(3, { dist: 20, hops: 2, vertexId: 3 })).toBe(true);
    expect(heap.pushOrDecrease(4, { dist: 10, hops: 1, vertexId: 4 })).toBe(true);
    expect(heap.pushOrDecrease(3, { dist: 25, hops: 0, vertexId: 3 })).toBe(false);
    expect(heap.pushOrDecrease(3, { dist: 5, hops: 1, vertexId: 3 })).toBe(true);

    expect(heap.size).toBe(2);
    expect(heap.peek()?.vertexId).toBe(3);
    expect(heap.popMin()?.key.dist).toBe(5);
    expect(heap.popMin()?.vertexId).toBe(4);
    expect(heap.popMin()).toBeNull();
  });
});
