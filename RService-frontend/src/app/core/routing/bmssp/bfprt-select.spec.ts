import { describe, expect, it } from 'vitest';
import { partitionSmallest, selectKth } from './bfprt-select';

describe('BFPRT deterministic selection', () => {
  const numCmp = (a: number, b: number) => a - b;

  it('finds exact order statistics across pseudo-random arrays', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed % 500;
    };

    for (const size of [1, 5, 17, 64, 150]) {
      const data = Array.from({ length: size }, () => rand());
      const sorted = [...data].sort(numCmp);
      for (const k of [0, Math.floor(size / 3), Math.floor(size / 2), size - 1]) {
        const copy = [...data];
        expect(selectKth(copy, k, numCmp)).toBe(sorted[k]);
      }
    }
  });

  it('handles heavy duplicates and partitionSmallest', () => {
    const data = [5, 2, 5, 2, 2, 9, 5, 1, 2, 5, 9, 1, 1, 2, 5, 2, 5, 2, 1, 5];
    const sorted = [...data].sort(numCmp);
    const pivot = partitionSmallest(data, 6, numCmp);

    expect(pivot).toBe(sorted[6]);
    const prefix = data.slice(0, 6).sort(numCmp);
    expect(prefix).toEqual(sorted.slice(0, 6));
  });

  it('throws on out-of-range arguments', () => {
    expect(() => selectKth([], 0, numCmp)).toThrow(RangeError);
    expect(() => selectKth([1, 2], 2, numCmp)).toThrow(RangeError);
  });
});
