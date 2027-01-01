/**
 * Deterministic worst-case O(n) k-th order statistic selection (Blum-Floyd-Pratt-Rivest-Tarjan,
 * median-of-medians) matching the deterministic guarantee of Duan et al. (2025) Lemma 3.3.
 *
 * Uses three-way Dutch National Flag partitioning so duplicate keys also run in linear time.
 */
export function selectKth<T>(
  items: T[],
  k: number,
  compare: (a: T, b: T) => number,
): T {
  if (items.length === 0) {
    throw new RangeError('selectKth called on empty array');
  }
  if (k < 0 || k >= items.length) {
    throw new RangeError(`selectKth index ${k} out of bounds [0, ${items.length - 1}]`);
  }

  let left = 0;
  let right = items.length - 1;

  while (left < right) {
    if (right - left + 1 <= 16) {
      insertionSortRange(items, left, right, compare);
      return items[k];
    }

    const pivotIndex = medianOfMediansIndex(items, left, right, compare);
    const pivotValue = items[pivotIndex];
    const [eqStart, eqEnd] = threeWayPartition(items, left, right, pivotValue, compare);

    if (k < eqStart) {
      right = eqStart - 1;
    } else if (k > eqEnd) {
      left = eqEnd + 1;
    } else {
      return items[k];
    }
  }

  return items[left];
}

/**
 * Partitions `items` in-place so the `count` smallest elements occupy `[0, count)`.
 * Returns the `(count)`-th smallest element (at index `count`) if `count < items.length`.
 */
export function partitionSmallest<T>(
  items: T[],
  count: number,
  compare: (a: T, b: T) => number,
): T | undefined {
  if (count <= 0 || items.length === 0) return items[0];
  if (count >= items.length) return undefined;
  return selectKth(items, count, compare);
}

function medianOfMediansIndex<T>(
  items: T[],
  left: number,
  right: number,
  compare: (a: T, b: T) => number,
): number {
  let writeIdx = left;
  for (let i = left; i <= right; i += 5) {
    const groupEnd = Math.min(i + 4, right);
    insertionSortRange(items, i, groupEnd, compare);
    const medianIdx = i + ((groupEnd - i) >> 1);
    swap(items, writeIdx, medianIdx);
    writeIdx++;
  }

  const mediansCount = writeIdx - left;
  const targetOffset = mediansCount >> 1;
  if (mediansCount <= 5) {
    insertionSortRange(items, left, writeIdx - 1, compare);
    return left + targetOffset;
  }

  const targetVal = selectSubrangeValue(items, left, writeIdx - 1, left + targetOffset, compare);
  for (let i = left; i < writeIdx; i++) {
    if (compare(items[i], targetVal) === 0) return i;
  }
  return left + targetOffset;
}

function selectSubrangeValue<T>(
  items: T[],
  left: number,
  right: number,
  k: number,
  compare: (a: T, b: T) => number,
): T {
  let l = left;
  let r = right;
  while (l < r) {
    if (r - l + 1 <= 16) {
      insertionSortRange(items, l, r, compare);
      return items[k];
    }
    const pIdx = medianOfMediansIndex(items, l, r, compare);
    const [eqStart, eqEnd] = threeWayPartition(items, l, r, items[pIdx], compare);
    if (k < eqStart) {
      r = eqStart - 1;
    } else if (k > eqEnd) {
      l = eqEnd + 1;
    } else {
      return items[k];
    }
  }
  return items[l];
}

function threeWayPartition<T>(
  items: T[],
  left: number,
  right: number,
  pivotValue: T,
  compare: (a: T, b: T) => number,
): [number, number] {
  let lt = left;
  let i = left;
  let gt = right;

  while (i <= gt) {
    const cmp = compare(items[i], pivotValue);
    if (cmp < 0) {
      swap(items, lt, i);
      lt++;
      i++;
    } else if (cmp > 0) {
      swap(items, i, gt);
      gt--;
    } else {
      i++;
    }
  }

  return [lt, gt];
}

function insertionSortRange<T>(
  items: T[],
  left: number,
  right: number,
  compare: (a: T, b: T) => number,
): void {
  for (let i = left + 1; i <= right; i++) {
    const current = items[i];
    let j = i - 1;
    while (j >= left && compare(items[j], current) > 0) {
      items[j + 1] = items[j];
      j--;
    }
    items[j + 1] = current;
  }
}

function swap<T>(items: T[], i: number, j: number): void {
  const tmp = items[i];
  items[i] = items[j];
  items[j] = tmp;
}
