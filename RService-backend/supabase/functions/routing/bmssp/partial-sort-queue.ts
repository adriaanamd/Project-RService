import { AvlTree } from './avl-tree.ts';
import { partitionSmallest } from './bfprt-select.ts';
import { BmsspKey, compareBmsspKey } from './bmssp.types.ts';

interface QueueEntry {
  readonly vertexId: number;
  readonly key: BmsspKey;
  block: QueueBlock;
  indexInBlock: number;
}

interface QueueBlock {
  readonly id: number;
  readonly list: 'd0' | 'd1';
  upperBound: BmsspKey;
  entries: QueueEntry[];
  prev: QueueBlock | null;
  next: QueueBlock | null;
  isSentinel: boolean;
}

export interface PullResult {
  readonly bound: BmsspKey;
  readonly vertices: number[];
}

function compareEntries(a: QueueEntry, b: QueueEntry): number {
  return compareBmsspKey(a.key, b.key);
}

/**
 * Partial-sorting block data structure from Lemma 3.3 of Duan et al. (2025).
 *
 * Maintains two doubly-linked sequences of blocks:
 * - D0: blocks created exclusively by BatchPrepend (strictly smaller prefixes).
 * - D1: blocks created by Initialize and Insert, indexed by upperBound in an AVL tree.
 *
 * Supports:
 * - Insert(key, value) in amortized O(max(1, log(N/M))) time.
 * - BatchPrepend(L) in amortized O(|L| * max(1, log(|L|/M))) time using deterministic BFPRT.
 * - Pull() returning up to M smallest keys and a strict upper separator bound.
 */
export class PartialSortQueue {
  private readonly blockLimit: number;
  private readonly globalBound: BmsspKey;
  private readonly keyMap = new Map<number, QueueEntry>();
  private readonly d1Tree = new AvlTree<QueueBlock>();

  private d0Head: QueueBlock | null = null;
  private d0Tail: QueueBlock | null = null;
  private d1Head: QueueBlock | null = null;
  private d1Tail: QueueBlock | null = null;
  private nextBlockId = 1;

  insertCount = 0;
  batchPrependCount = 0;
  pullCount = 0;
  splitCount = 0;

  constructor(M: number, bound: BmsspKey) {
    this.blockLimit = Math.max(1, Math.floor(M));
    this.globalBound = bound;

    const sentinel = this.createBlock('d1', bound, true);
    this.d1Head = sentinel;
    this.d1Tail = sentinel;
    this.d1Tree.insert(sentinel.upperBound, sentinel.id, sentinel);
  }

  get size(): number {
    return this.keyMap.size;
  }

  get d1BlockCount(): number {
    return this.d1Tree.size;
  }

  get isEmpty(): boolean {
    return this.keyMap.size === 0;
  }

  has(vertexId: number): boolean {
    return this.keyMap.has(vertexId);
  }

  insert(vertexId: number, key: BmsspKey): boolean {
    this.insertCount++;
    const existing = this.keyMap.get(vertexId);
    if (existing) {
      if (compareBmsspKey(key, existing.key) >= 0) {
        return false;
      }
      this.removeEntry(existing);
    }

    let target = this.d1Tree.lowerBound(key);
    if (!target) {
      const bound = compareBmsspKey(key, this.globalBound) > 0 ? key : this.globalBound;
      target = this.createBlock('d1', bound, true);
      this.appendBlock(target);
      this.d1Tree.insert(target.upperBound, target.id, target);
    }

    const entry: QueueEntry = {
      vertexId,
      key,
      block: target,
      indexInBlock: target.entries.length,
    };
    target.entries.push(entry);
    this.keyMap.set(vertexId, entry);

    if (target.entries.length > this.blockLimit) {
      this.splitD1Block(target);
    }
    return true;
  }

  batchPrepend(items: ReadonlyArray<readonly [number, BmsspKey]>): void {
    this.batchPrependCount++;
    if (items.length === 0) return;

    // Deduplicate within the batch keeping the smallest key per vertex.
    const bestByVertex = new Map<number, BmsspKey>();
    for (let i = 0; i < items.length; i++) {
      const [vertexId, key] = items[i];
      const prev = bestByVertex.get(vertexId);
      if (!prev || compareBmsspKey(key, prev) < 0) {
        bestByVertex.set(vertexId, key);
      }
    }

    const filtered: Array<{ vertexId: number; key: BmsspKey }> = [];
    bestByVertex.forEach((key, vertexId) => {
      const existing = this.keyMap.get(vertexId);
      if (existing) {
        if (compareBmsspKey(key, existing.key) >= 0) return;
        this.removeEntry(existing);
      }
      filtered.push({ vertexId, key });
    });

    if (filtered.length === 0) return;

    if (filtered.length <= this.blockLimit) {
      this.prependD0Chunk(filtered);
      return;
    }

    // Partition into ordered chunks of size <= ceil(M / 2) using deterministic BFPRT.
    const chunkCap = Math.max(1, Math.ceil(this.blockLimit / 2));
    const chunks: Array<Array<{ vertexId: number; key: BmsspKey }>> = [];
    this.partitionIntoOrderedChunks(filtered, chunkCap, chunks);

    // Prepend from largest chunk down to smallest so d0Head holds the smallest keys.
    for (let i = chunks.length - 1; i >= 0; i--) {
      this.prependD0Chunk(chunks[i]);
    }
  }

  pull(): PullResult {
    this.pullCount++;
    if (this.keyMap.size === 0) {
      return { bound: this.globalBound, vertices: [] };
    }

    const collected: QueueEntry[] = [];
    this.collectPrefixEntries(this.d0Head, collected);
    const d0Count = collected.length;
    this.collectPrefixEntries(this.d1Head, collected);
    const d1Count = collected.length - d0Count;

    if (d0Count + d1Count === 0) {
      return { bound: this.globalBound, vertices: [] };
    }

    if (collected.length <= this.blockLimit) {
      const vertices = new Array<number>(collected.length);
      for (let i = 0; i < collected.length; i++) {
        vertices[i] = collected[i].vertexId;
        this.removeEntry(collected[i]);
      }
      const nextBound = this.isEmpty ? this.globalBound : this.findMinRemainingKey();
      return { bound: nextBound, vertices };
    }

    const vertices = new Array<number>(this.blockLimit);
    partitionSmallest(collected, this.blockLimit, compareEntries);
    for (let i = 0; i < this.blockLimit; i++) {
      vertices[i] = collected[i].vertexId;
      this.removeEntry(collected[i]);
    }
    const nextBound = this.isEmpty ? this.globalBound : this.findMinRemainingKey();
    return { bound: nextBound, vertices };
  }

  private findMinRemainingKey(): BmsspKey {
    let best: BmsspKey = this.globalBound;
    const scanHead = (head: QueueBlock | null) => {
      let cur = head;
      while (cur !== null && cur.entries.length === 0) {
        cur = cur.next;
      }
      if (!cur) return;
      for (let i = 0; i < cur.entries.length; i++) {
        if (compareBmsspKey(cur.entries[i].key, best) < 0) {
          best = cur.entries[i].key;
        }
      }
    };
    scanHead(this.d0Head);
    scanHead(this.d1Head);
    return best;
  }

  private collectPrefixEntries(head: QueueBlock | null, out: QueueEntry[]): void {
    const startLen = out.length;
    let cur = head;
    while (cur !== null && out.length - startLen < this.blockLimit) {
      for (let i = 0; i < cur.entries.length; i++) {
        out.push(cur.entries[i]);
      }
      cur = cur.next;
    }
  }

  private partitionIntoOrderedChunks(
    items: Array<{ vertexId: number; key: BmsspKey }>,
    chunkCap: number,
    outChunks: Array<Array<{ vertexId: number; key: BmsspKey }>>,
  ): void {
    if (items.length <= chunkCap) {
      outChunks.push(items);
      return;
    }
    const mid = items.length >> 1;
    partitionSmallest(items, mid, (a, b) => compareBmsspKey(a.key, b.key));
    const left = items.slice(0, mid);
    const right = items.slice(mid);
    this.partitionIntoOrderedChunks(left, chunkCap, outChunks);
    this.partitionIntoOrderedChunks(right, chunkCap, outChunks);
  }

  private prependD0Chunk(chunk: ReadonlyArray<{ vertexId: number; key: BmsspKey }>): void {
    if (chunk.length === 0) return;
    let maxKey = chunk[0].key;
    for (let i = 1; i < chunk.length; i++) {
      if (compareBmsspKey(chunk[i].key, maxKey) > 0) {
        maxKey = chunk[i].key;
      }
    }
    const block = this.createBlock('d0', maxKey, false);
    for (let i = 0; i < chunk.length; i++) {
      const entry: QueueEntry = {
        vertexId: chunk[i].vertexId,
        key: chunk[i].key,
        block,
        indexInBlock: i,
      };
      block.entries.push(entry);
      this.keyMap.set(entry.vertexId, entry);
    }
    this.prependBlock(block);
  }

  private splitD1Block(block: QueueBlock): void {
    this.splitCount++;
    const entries = block.entries;
    const mid = Math.ceil(entries.length / 2);
    partitionSmallest(entries, mid, compareEntries);

    const leftEntries = entries.slice(0, mid);
    const rightEntries = entries.slice(mid);

    let leftUpper = leftEntries[0].key;
    for (let i = 1; i < leftEntries.length; i++) {
      if (compareBmsspKey(leftEntries[i].key, leftUpper) > 0) {
        leftUpper = leftEntries[i].key;
      }
    }

    const oldUpper = block.upperBound;
    this.d1Tree.delete(oldUpper, block.id);

    const leftBlock = this.createBlock('d1', leftUpper, false);
    for (let i = 0; i < leftEntries.length; i++) {
      const e = leftEntries[i];
      e.block = leftBlock;
      e.indexInBlock = i;
      leftBlock.entries.push(e);
    }

    block.entries = rightEntries;
    for (let i = 0; i < rightEntries.length; i++) {
      rightEntries[i].indexInBlock = i;
    }

    // Insert leftBlock immediately before block in the D1 doubly-linked list.
    leftBlock.prev = block.prev;
    leftBlock.next = block;
    if (block.prev) {
      block.prev.next = leftBlock;
    } else {
      this.d1Head = leftBlock;
    }
    block.prev = leftBlock;

    this.d1Tree.insert(leftBlock.upperBound, leftBlock.id, leftBlock);
    this.d1Tree.insert(block.upperBound, block.id, block);
  }

  private removeEntry(entry: QueueEntry): void {
    this.keyMap.delete(entry.vertexId);
    const block = entry.block;
    const lastIdx = block.entries.length - 1;
    const idx = entry.indexInBlock;

    if (idx !== lastIdx) {
      const swapped = block.entries[lastIdx];
      block.entries[idx] = swapped;
      swapped.indexInBlock = idx;
    }
    block.entries.pop();

    if (block.entries.length === 0 && !block.isSentinel) {
      this.unlinkBlock(block);
      if (block.list === 'd1') {
        this.d1Tree.delete(block.upperBound, block.id);
      }
    }
  }

  private createBlock(list: 'd0' | 'd1', upperBound: BmsspKey, isSentinel: boolean): QueueBlock {
    return {
      id: this.nextBlockId++,
      list,
      upperBound,
      entries: [],
      prev: null,
      next: null,
      isSentinel,
    };
  }

  private prependBlock(block: QueueBlock): void {
    if (block.list === 'd0') {
      block.next = this.d0Head;
      if (this.d0Head) {
        this.d0Head.prev = block;
      } else {
        this.d0Tail = block;
      }
      this.d0Head = block;
    } else {
      block.next = this.d1Head;
      if (this.d1Head) {
        this.d1Head.prev = block;
      } else {
        this.d1Tail = block;
      }
      this.d1Head = block;
    }
  }

  private appendBlock(block: QueueBlock): void {
    if (block.list === 'd1') {
      block.prev = this.d1Tail;
      if (this.d1Tail) {
        this.d1Tail.next = block;
      } else {
        this.d1Head = block;
      }
      this.d1Tail = block;
    } else {
      block.prev = this.d0Tail;
      if (this.d0Tail) {
        this.d0Tail.next = block;
      } else {
        this.d0Head = block;
      }
      this.d0Tail = block;
    }
  }

  private unlinkBlock(block: QueueBlock): void {
    if (block.prev) {
      block.prev.next = block.next;
    } else if (block.list === 'd0') {
      this.d0Head = block.next;
    } else {
      this.d1Head = block.next;
    }

    if (block.next) {
      block.next.prev = block.prev;
    } else if (block.list === 'd0') {
      this.d0Tail = block.prev;
    } else {
      this.d1Tail = block.prev;
    }
    block.prev = null;
    block.next = null;
  }
}
