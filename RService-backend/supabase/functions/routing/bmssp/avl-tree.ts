import { BmsspKey, compareBmsspKey } from './bmssp.types.ts';

interface AvlNode<V> {
  key: BmsspKey;
  tieId: number;
  value: V;
  height: number;
  left: AvlNode<V> | null;
  right: AvlNode<V> | null;
}

/**
 * Deterministic balanced AVL tree keyed by `(BmsspKey, tieId)`.
 * Used by Lemma 3.3's PartialSortQueue to index block upper bounds in D1
 * with worst-case O(log(|D1|)) insert, delete, and lowerBound lookup.
 */
export class AvlTree<V> {
  private root: AvlNode<V> | null = null;
  private count = 0;

  get size(): number {
    return this.count;
  }

  get height(): number {
    return this.nodeHeight(this.root);
  }

  insert(key: BmsspKey, tieId: number, value: V): void {
    let inserted = false;
    this.root = this.insertNode(this.root, key, tieId, value, () => {
      inserted = true;
    });
    if (inserted) this.count++;
  }

  delete(key: BmsspKey, tieId: number): boolean {
    let deleted = false;
    this.root = this.deleteNode(this.root, key, tieId, () => {
      deleted = true;
    });
    if (deleted) this.count--;
    return deleted;
  }

  /**
   * Returns the entry with the smallest key >= target (ignoring tieId for
   * target comparison; breaks ties by smallest tieId).
   */
  lowerBound(target: BmsspKey): V | null {
    let node = this.root;
    let best: AvlNode<V> | null = null;
    while (node !== null) {
      const cmp = compareBmsspKey(node.key, target);
      if (cmp >= 0) {
        best = node;
        node = node.left;
      } else {
        node = node.right;
      }
    }
    return best ? best.value : null;
  }

  inOrderValues(): V[] {
    const out: V[] = [];
    this.collectInOrder(this.root, out);
    return out;
  }

  /** Checks AVL height-balance invariant at every node (used in unit tests). */
  isBalanced(): boolean {
    return this.checkBalance(this.root);
  }

  private compareEntry(k1: BmsspKey, t1: number, k2: BmsspKey, t2: number): number {
    const cmp = compareBmsspKey(k1, k2);
    if (cmp !== 0) return cmp;
    if (t1 !== t2) return t1 < t2 ? -1 : 1;
    return 0;
  }

  private nodeHeight(node: AvlNode<V> | null): number {
    return node === null ? 0 : node.height;
  }

  private updateHeight(node: AvlNode<V>): void {
    const lh = this.nodeHeight(node.left);
    const rh = this.nodeHeight(node.right);
    node.height = (lh > rh ? lh : rh) + 1;
  }

  private balanceFactor(node: AvlNode<V> | null): number {
    if (node === null) return 0;
    return this.nodeHeight(node.left) - this.nodeHeight(node.right);
  }

  private rotateRight(y: AvlNode<V>): AvlNode<V> {
    const x = y.left!;
    const t2 = x.right;
    x.right = y;
    y.left = t2;
    this.updateHeight(y);
    this.updateHeight(x);
    return x;
  }

  private rotateLeft(x: AvlNode<V>): AvlNode<V> {
    const y = x.right!;
    const t2 = y.left;
    y.left = x;
    x.right = t2;
    this.updateHeight(x);
    this.updateHeight(y);
    return y;
  }

  private rebalance(node: AvlNode<V>): AvlNode<V> {
    this.updateHeight(node);
    const bf = this.balanceFactor(node);
    if (bf > 1) {
      if (this.balanceFactor(node.left) < 0) {
        node.left = this.rotateLeft(node.left!);
      }
      return this.rotateRight(node);
    }
    if (bf < -1) {
      if (this.balanceFactor(node.right) > 0) {
        node.right = this.rotateRight(node.right!);
      }
      return this.rotateLeft(node);
    }
    return node;
  }

  private insertNode(
    node: AvlNode<V> | null,
    key: BmsspKey,
    tieId: number,
    value: V,
    onInsert: () => void,
  ): AvlNode<V> {
    if (node === null) {
      onInsert();
      return { key, tieId, value, height: 1, left: null, right: null };
    }
    const cmp = this.compareEntry(key, tieId, node.key, node.tieId);
    if (cmp < 0) {
      node.left = this.insertNode(node.left, key, tieId, value, onInsert);
    } else if (cmp > 0) {
      node.right = this.insertNode(node.right, key, tieId, value, onInsert);
    } else {
      node.value = value;
      return node;
    }
    return this.rebalance(node);
  }

  private deleteNode(
    node: AvlNode<V> | null,
    key: BmsspKey,
    tieId: number,
    onDelete: () => void,
  ): AvlNode<V> | null {
    if (node === null) return null;
    const cmp = this.compareEntry(key, tieId, node.key, node.tieId);
    if (cmp < 0) {
      node.left = this.deleteNode(node.left, key, tieId, onDelete);
    } else if (cmp > 0) {
      node.right = this.deleteNode(node.right, key, tieId, onDelete);
    } else {
      onDelete();
      if (node.left === null || node.right === null) {
        return node.left ?? node.right;
      }
      let successor = node.right;
      while (successor.left !== null) {
        successor = successor.left;
      }
      node.key = successor.key;
      node.tieId = successor.tieId;
      node.value = successor.value;
      node.right = this.deleteNode(node.right, successor.key, successor.tieId, () => {
        // Already marked deleted above for the target node.
      });
    }
    return this.rebalance(node);
  }

  private collectInOrder(node: AvlNode<V> | null, out: V[]): void {
    if (node === null) return;
    this.collectInOrder(node.left, out);
    out.push(node.value);
    this.collectInOrder(node.right, out);
  }

  private checkBalance(node: AvlNode<V> | null): boolean {
    if (node === null) return true;
    const bf = this.balanceFactor(node);
    if (bf < -1 || bf > 1) return false;
    return this.checkBalance(node.left) && this.checkBalance(node.right);
  }
}
