import { BmsspKey, compareBmsspKey } from './bmssp.types.ts';

export interface HeapEntry {
  readonly vertexId: number;
  readonly key: BmsspKey;
}

/**
 * Indexed binary min-heap supporting O(log n) push, popMin, and decreaseKey.
 * Used by Algorithm 2 (BaseCase) and the reference Dijkstra baseline.
 */
export class MinBinaryHeap {
  private readonly keys: BmsspKey[] = [];
  private readonly vertices: number[] = [];
  private readonly positions = new Map<number, number>();

  get size(): number {
    return this.vertices.length;
  }

  get isEmpty(): boolean {
    return this.vertices.length === 0;
  }

  has(vertexId: number): boolean {
    return this.positions.has(vertexId);
  }

  peek(): HeapEntry | null {
    if (this.vertices.length === 0) return null;
    return { vertexId: this.vertices[0], key: this.keys[0] };
  }

  pushOrDecrease(vertexId: number, key: BmsspKey): boolean {
    const existing = this.positions.get(vertexId);
    if (existing !== undefined) {
      if (compareBmsspKey(key, this.keys[existing]) >= 0) {
        return false;
      }
      this.keys[existing] = key;
      this.siftUp(existing);
      return true;
    }

    const idx = this.vertices.length;
    this.vertices.push(vertexId);
    this.keys.push(key);
    this.positions.set(vertexId, idx);
    this.siftUp(idx);
    return true;
  }

  popMin(): HeapEntry | null {
    const n = this.vertices.length;
    if (n === 0) return null;

    const minVertex = this.vertices[0];
    const minKey = this.keys[0];
    this.positions.delete(minVertex);

    const lastIdx = n - 1;
    const lastVertex = this.vertices.pop()!;
    const lastKey = this.keys.pop()!;

    if (lastIdx > 0) {
      this.vertices[0] = lastVertex;
      this.keys[0] = lastKey;
      this.positions.set(lastVertex, 0);
      this.siftDown(0);
    }

    return { vertexId: minVertex, key: minKey };
  }

  clear(): void {
    this.vertices.length = 0;
    this.keys.length = 0;
    this.positions.clear();
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compareBmsspKey(this.keys[i], this.keys[parent]) >= 0) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private siftDown(index: number): void {
    const n = this.vertices.length;
    let i = index;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;

      if (left < n && compareBmsspKey(this.keys[left], this.keys[smallest]) < 0) {
        smallest = left;
      }
      if (right < n && compareBmsspKey(this.keys[right], this.keys[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
  }

  private swap(i: number, j: number): void {
    const tmpV = this.vertices[i];
    const tmpK = this.keys[i];
    this.vertices[i] = this.vertices[j];
    this.keys[i] = this.keys[j];
    this.vertices[j] = tmpV;
    this.keys[j] = tmpK;
    this.positions.set(this.vertices[i], i);
    this.positions.set(this.vertices[j], j);
  }
}
