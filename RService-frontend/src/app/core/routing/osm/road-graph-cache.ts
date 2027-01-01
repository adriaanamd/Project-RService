import { OverpassResponse } from './overpass-parser';

interface CachedOsmEntry {
  readonly key: string;
  readonly savedAt: number;
  readonly regionLabel: string;
  readonly mirrorUsed?: string;
  readonly payload: OverpassResponse;
}

const DB_NAME = 'rservice_osm_cache_v1';
const STORE_NAME = 'networks';
const DEFAULT_MAX_MEMORY_ENTRIES = 8;
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

/**
 * Two-tier cache (in-memory LRU + IndexedDB) for raw Overpass API world road
 * network payloads, preventing repeated API hits when revisiting regions.
 */
export class RoadGraphCache {
  private readonly memory = new Map<string, CachedOsmEntry>();
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  constructor(
    private readonly maxMemoryEntries = DEFAULT_MAX_MEMORY_ENTRIES,
    private readonly ttlMs = DEFAULT_TTL_MS,
  ) {}

  async get(key: string): Promise<CachedOsmEntry | null> {
    const now = Date.now();
    const memHit = this.memory.get(key);
    if (memHit) {
      if (now - memHit.savedAt <= this.ttlMs) {
        // Refresh LRU order.
        this.memory.delete(key);
        this.memory.set(key, memHit);
        return memHit;
      }
      this.memory.delete(key);
    }

    const db = await this.openDb();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => {
          const entry = req.result as CachedOsmEntry | undefined;
          if (!entry || now - entry.savedAt > this.ttlMs) {
            resolve(null);
            return;
          }
          this.setMemory(entry);
          resolve(entry);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async set(
    key: string,
    payload: OverpassResponse,
    regionLabel: string,
    mirrorUsed?: string,
  ): Promise<void> {
    const entry: CachedOsmEntry = {
      key,
      savedAt: Date.now(),
      regionLabel,
      mirrorUsed,
      payload,
    };
    this.setMemory(entry);

    const db = await this.openDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  clearMemory(): void {
    this.memory.clear();
  }

  get memorySize(): number {
    return this.memory.size;
  }

  private setMemory(entry: CachedOsmEntry): void {
    if (this.memory.has(entry.key)) {
      this.memory.delete(entry.key);
    } else if (this.memory.size >= this.maxMemoryEntries) {
      const oldestKey = this.memory.keys().next().value;
      if (oldestKey !== undefined) {
        this.memory.delete(oldestKey);
      }
    }
    this.memory.set(entry.key, entry);
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }
}
