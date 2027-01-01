import { describe, expect, it } from 'vitest';
import { AvlTree } from './avl-tree';
import { BmsspKey } from './bmssp.types';

describe('AvlTree', () => {
  const key = (dist: number, vertexId = 0): BmsspKey => ({ dist, hops: 0, vertexId });

  it('maintains balance and sorted order under sequential inserts and deletes', () => {
    const tree = new AvlTree<number>();
    for (let i = 1; i <= 50; i++) {
      tree.insert(key(i * 10, i), i, i);
      expect(tree.isBalanced()).toBe(true);
    }

    expect(tree.size).toBe(50);
    expect(tree.height).toBeLessThanOrEqual(8);

    expect(tree.lowerBound(key(0))).toBe(1);
    expect(tree.lowerBound(key(145))).toBe(15);
    expect(tree.lowerBound(key(250, 25))).toBe(25);
    expect(tree.lowerBound(key(9999))).toBeNull();

    for (let i = 1; i <= 40; i += 2) {
      expect(tree.delete(key(i * 10, i), i)).toBe(true);
      expect(tree.isBalanced()).toBe(true);
    }
    expect(tree.size).toBe(30);
    expect(tree.delete(key(9999, 999), 999)).toBe(false);
  });

  it('breaks ties deterministically via tieId', () => {
    const tree = new AvlTree<string>();
    const same = key(100, 1);
    tree.insert(same, 2, 'second');
    tree.insert(same, 1, 'first');
    tree.insert(same, 3, 'third');
    expect(tree.inOrderValues()).toEqual(['first', 'second', 'third']);
    expect(tree.lowerBound(same)).toBe('first');
  });
});
