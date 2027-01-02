import { Xash3D, type Xash3DRenderer } from 'xash3d-fwgs';
import { Unzip, UnzipInflate, zipSync } from 'fflate';
import type {
  AssetProgress,
  AssetStage,
  ClassicAssetMeta,
  ClassicBootConfig,
  ClassicEnginePort,
  ClassicTeam,
} from '../types';

export type { AssetProgress, AssetStage, ClassicAssetMeta, ClassicBootConfig, ClassicEnginePort, ClassicTeam };

interface CapturedWasmExports {
  SDL_SetRelativeMouseMode?: (enabled: number) => number;
  SDL_GetRelativeMouseMode?: () => number;
  SDL_SetWindowGrab?: (windowPtr: number, grabbed: number) => void;
  SDL_ShowCursor?: (toggle: number) => number;
  [key: string]: unknown;
}

interface EmscriptenFS {
  mkdir(path: string, mode?: number): void;
  mkdirTree(path: string, mode?: number): void;
  writeFile(path: string, data: Uint8Array | string): void;
  symlink(oldpath: string, newpath: string): void;
  chdir(path: string): void;
  analyzePath(path: string): { exists: boolean };
}

interface UnpackedAssets {
  meta: ClassicAssetMeta;
  files: Map<string, Uint8Array>;
}

interface StoredArchiveRecord {
  meta: ClassicAssetMeta;
  chunkCount?: number;
  totalBytes?: number;
  archiveBytes?: ArrayBuffer;
}

const IDB_NAME = 'cs16-classic-assets-v1';
const IDB_STORE = 'archives';
const IDB_KEY = 'active-archive';
const IDB_CHUNK_BYTES = 16 * 1024 * 1024; // 16MB (< Chromium 128MB IPC limit)
const IDB_TIMEOUT_MS = 5000;

const UNUSED_HL1_SOUND_PREFIXES = [
  'valve/sound/scientist/',
  'valve/sound/barney/',
  'valve/sound/hgrunt/',
  'valve/sound/nihilanth/',
  'valve/sound/agrunt/',
  'valve/sound/aslave/',
  'valve/sound/bullchicken/',
  'valve/sound/garg/',
  'valve/sound/hassassin/',
  'valve/sound/houndeye/',
  'valve/sound/ichthyosaur/',
  'valve/sound/tentacle/',
  'valve/sound/turret/',
  'valve/sound/vort/',
  'valve/sound/holo/',
  'valve/sound/tride/',
  'valve/sound/apache/',
  'valve/sound/osprey/',
];

const SKIPPED_EXTENSIONS = new Set([
  'exe', 'dll', 'so', 'dylib', 'pdb', 'lib', 'exp', 'msi', 'bat', 'sh', 'cmd', 'com',
]);

function normalizeBaseUrl(customBase?: string): string {
  if (customBase) {
    return customBase.endsWith('/') ? customBase : `${customBase}/`;
  }
  if (typeof window !== 'undefined') {
    const baseTag = document.querySelector('base')?.getAttribute('href');
    if (baseTag) return new URL(baseTag, window.location.href).href;
    return new URL('./', window.location.href).href;
  }
  return '/';
}

function resolveUrl(relPath: string, baseUrl?: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return new URL(clean, normalizeBaseUrl(baseUrl)).href;
}

export function normalizeGameAssetPath(rawPath: string): string | null {
  if (/[\x00-\x1f]/.test(rawPath)) return null;
  const slash = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!slash || slash.endsWith('/')) return null;

  const lower = slash.toLowerCase();
  const cstrikeIdx = lower.indexOf('cstrike/');
  const valveIdx = lower.indexOf('valve/');

  let rel: string | null = null;
  if (cstrikeIdx === 0 || (cstrikeIdx > 0 && lower[cstrikeIdx - 1] === '/')) {
    rel = slash.slice(cstrikeIdx);
  } else if (valveIdx === 0 || (valveIdx > 0 && lower[valveIdx - 1] === '/')) {
    rel = slash.slice(valveIdx);
  } else {
    return null;
  }

  if (rel.includes('..')) return null;

  const dot = rel.lastIndexOf('.');
  if (dot > rel.lastIndexOf('/')) {
    const ext = rel.slice(dot + 1).toLowerCase();
    if (SKIPPED_EXTENSIONS.has(ext) || ext === 'bin' || ext === 'dmg' || ext === 'zip') {
      return null;
    }
  }

  // Never let user archive overwrite engine extras.pk3
  const relLower = rel.toLowerCase();
  if (relLower === 'cstrike/extras.pk3' || relLower === 'valve/extras.pk3') {
    return null;
  }

  // Skip unused HL1 single-player / overview bloat so WKWebView stays well below OOM limits
  if (
    relLower.startsWith('valve/overviews/') ||
    relLower.startsWith('valve/maps/') ||
    (relLower.startsWith('valve/resource/') && relLower.endsWith('.tga')) ||
    (relLower.startsWith('cstrike/overviews/') && relLower.endsWith('.bmp')) ||
    UNUSED_HL1_SOUND_PREFIXES.some((p) => relLower.startsWith(p))
  ) {
    return null;
  }

  return rel;
}

export function collectMapsAndMeta(
  files: Map<string, Uint8Array>,
  sourceName: string,
  byteLength: number
): ClassicAssetMeta {
  const mapsByLower = new Map<string, string>();
  let hasCstrike = false;
  let hasValve = false;

  for (const key of files.keys()) {
    const lower = key.toLowerCase();
    if (lower.startsWith('cstrike/')) hasCstrike = true;
    if (lower.startsWith('valve/')) hasValve = true;
    if (lower.startsWith('cstrike/maps/') && lower.endsWith('.bsp')) {
      const name = key.slice('cstrike/maps/'.length, -4);
      if (name && !name.includes('/')) {
        const lowerName = name.toLowerCase();
        if (!mapsByLower.has(lowerName)) {
          mapsByLower.set(lowerName, lowerName === 'de_dust2' ? 'de_dust2' : name);
        }
      }
    }
  }

  const maps = Array.from(mapsByLower.values()).sort((a, b) => {
    if (a.toLowerCase() === 'de_dust2') return -1;
    if (b.toLowerCase() === 'de_dust2') return 1;
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  });

  return {
    sourceName,
    byteLength,
    fileCount: files.size,
    maps,
    hasDust2: mapsByLower.has('de_dust2'),
    hasCstrike,
    hasValve,
    savedAt: Date.now(),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

function openAssetDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this environment'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('IndexedDB open timeout')), IDB_TIMEOUT_MS);
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // Ignore close errors during cross-tab version upgrade
        }
      };
      resolve(db);
    };
    req.onblocked = () => {
      clearTimeout(timer);
      reject(new Error('IndexedDB open blocked by another tab'));
    };
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
}

export async function getCachedAssetMeta(): Promise<ClassicAssetMeta | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAssetDb();
    const activeDb = db;
    return await withTimeout(
      new Promise<ClassicAssetMeta | null>((resolve) => {
        const tx = activeDb.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => {
          const val = req.result as StoredArchiveRecord | undefined;
          resolve(val?.meta ?? null);
        };
        req.onerror = () => resolve(null);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      }),
      IDB_TIMEOUT_MS,
      null
    );
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }
}

export async function clearAssetCache(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openAssetDb();
    const activeDb = db;
    await withTimeout(
      new Promise<void>((resolve) => {
        const tx = activeDb.transaction(IDB_STORE, 'readwrite');
        const req = tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        req.onerror = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      }),
      IDB_TIMEOUT_MS,
      undefined
    );
  } catch {
    // Ignore if IDB unavailable
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
  }
}

async function saveArchiveChunkedToIndexedDB(
  archiveBytes: ArrayBuffer,
  meta: ClassicAssetMeta,
  onLog?: (msg: string) => void
): Promise<void> {
  let db: IDBDatabase | null = null;
  const clearPartial = async (): Promise<void> => {
    if (!db) return;
    await withTimeout(
      new Promise<void>((resolve) => {
        const tx = db!.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      }),
      IDB_TIMEOUT_MS,
      undefined
    );
  };

  try {
    db = await openAssetDb();
    const totalBytes = archiveBytes.byteLength;
    const chunkCount = Math.max(1, Math.ceil(totalBytes / IDB_CHUNK_BYTES));

    // Clear previous chunks first
    await clearPartial();

    for (let i = 0; i < chunkCount; i++) {
      const start = i * IDB_CHUNK_BYTES;
      const end = Math.min(totalBytes, start + IDB_CHUNK_BYTES);
      const slice = archiveBytes.slice(start, end);
      const writeResult = await withTimeout<{ ok: boolean; reason?: string }>(
        new Promise((resolve) => {
          const tx = db!.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(slice, `${IDB_KEY}:chunk:${i}`);
          tx.oncomplete = () => resolve({ ok: true });
          tx.onerror = () =>
            resolve({ ok: false, reason: tx.error?.name || tx.error?.message || 'tx error' });
          tx.onabort = () =>
            resolve({ ok: false, reason: tx.error?.name || tx.error?.message || 'tx aborted' });
        }),
        IDB_TIMEOUT_MS,
        { ok: false, reason: 'timeout' }
      );
      if (!writeResult.ok) {
        onLog?.(
          `[idb] chunk ${i + 1}/${chunkCount} write failed (${writeResult.reason ?? 'unknown'}), clearing partial cache`
        );
        await clearPartial();
        db.close();
        db = null;
        return;
      }
    }

    const metaResult = await withTimeout<{ ok: boolean; reason?: string }>(
      new Promise((resolve) => {
        const tx = db!.transaction(IDB_STORE, 'readwrite');
        const record: StoredArchiveRecord = { meta, chunkCount, totalBytes };
        tx.objectStore(IDB_STORE).put(record, IDB_KEY);
        tx.oncomplete = () => resolve({ ok: true });
        tx.onerror = () =>
          resolve({ ok: false, reason: tx.error?.name || tx.error?.message || 'tx error' });
        tx.onabort = () =>
          resolve({ ok: false, reason: tx.error?.name || tx.error?.message || 'tx aborted' });
      }),
      IDB_TIMEOUT_MS,
      { ok: false, reason: 'timeout' }
    );

    if (!metaResult.ok) {
      onLog?.(
        `[idb] metadata write failed (${metaResult.reason ?? 'unknown'}), clearing partial cache`
      );
      await clearPartial();
      db.close();
      db = null;
      return;
    }

    db.close();
    db = null;
    onLog?.(`[idb] cached ${meta.sourceName} in ${chunkCount} chunks (${Math.round(totalBytes / (1024 * 1024))}MB)`);
  } catch (err) {
    if (db) {
      await clearPartial().catch(() => {});
      db.close();
    }
    onLog?.(`[idb] cache skipped: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function readArchiveChunksFromIndexedDB(): Promise<{
  meta: ClassicAssetMeta;
  chunks: Uint8Array[];
  totalBytes: number;
  expectedTotalBytes?: number;
} | null> {
  let db: IDBDatabase | null = null;
  let shouldClear = false;
  try {
    db = await openAssetDb();
    const activeDb = db;
    const metaRec = await withTimeout(
      new Promise<StoredArchiveRecord | null>((resolve) => {
        const tx = activeDb.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => resolve((req.result as StoredArchiveRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      }),
      IDB_TIMEOUT_MS,
      null
    );

    if (!metaRec) {
      return null;
    }

    const validMeta =
      Boolean(metaRec.meta) &&
      typeof metaRec.meta.sourceName === 'string' &&
      Array.isArray(metaRec.meta.maps);
    if (!validMeta) {
      shouldClear = true;
      return null;
    }

    if (metaRec.archiveBytes) {
      return {
        meta: metaRec.meta,
        chunks: [new Uint8Array(metaRec.archiveBytes)],
        totalBytes: metaRec.archiveBytes.byteLength,
        expectedTotalBytes: metaRec.totalBytes,
      };
    }

    const chunkCount = metaRec.chunkCount ?? 0;
    if (!Number.isInteger(chunkCount) || chunkCount <= 0) {
      shouldClear = true;
      return null;
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    for (let i = 0; i < chunkCount; i++) {
      const buf = await withTimeout(
        new Promise<ArrayBuffer | null>((resolve) => {
          const tx = activeDb.transaction(IDB_STORE, 'readonly');
          const req = tx.objectStore(IDB_STORE).get(`${IDB_KEY}:chunk:${i}`);
          req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
          req.onerror = () => resolve(null);
          tx.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        }),
        IDB_TIMEOUT_MS,
        null
      );
      if (!buf) {
        shouldClear = true;
        return null;
      }
      const u8 = new Uint8Array(buf);
      chunks.push(u8);
      totalBytes += u8.byteLength;
    }

    return {
      meta: metaRec.meta,
      chunks,
      totalBytes,
      expectedTotalBytes: metaRec.totalBytes,
    };
  } catch {
    return null;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close errors
    }
    if (shouldClear) {
      await clearAssetCache();
    }
  }
}

async function extractZipStream(
  source: Uint8Array | Uint8Array[] | Blob | ReadableStream<Uint8Array>,
  sourceName: string,
  totalBytes?: number,
  onProgress?: (ev: AssetProgress) => void,
  onLog?: (msg: string) => void
): Promise<UnpackedAssets> {
  const files = new Map<string, Uint8Array>();
  let loadedBytes = 0;
  let lastNotifyAt = 0;

  const unzip = new Unzip((file) => {
    const norm = normalizeGameAssetPath(file.name);
    if (!norm) return;

    const parts: Uint8Array[] = [];
    let size = 0;

    file.ondata = (err, data, final) => {
      if (err) {
        onLog?.(`[unzip] skip ${file.name}: ${err.message}`);
        return;
      }
      if (data && data.length > 0) {
        parts.push(data);
        size += data.length;
      }
      if (final) {
        const merged = new Uint8Array(size);
        let offset = 0;
        for (const p of parts) {
          merged.set(p, offset);
          offset += p.length;
        }
        files.set(norm, merged);
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);

  const feedChunk = (chunk: Uint8Array, isFinal: boolean) => {
    loadedBytes += chunk.byteLength;
    unzip.push(chunk, isFinal);

    const now = performance.now();
    if (isFinal || now - lastNotifyAt >= 60) {
      lastNotifyAt = now;
      onProgress?.({
        stage: 'extracting',
        message: `正在流式解压 ${sourceName} (${files.size} 个文件)...`,
        loadedBytes,
        totalBytes,
        fileCount: files.size,
      });
    }
  };

  if (Array.isArray(source)) {
    for (let i = 0; i < source.length; i++) {
      const chunk = source[i];
      const subSize = 2 * 1024 * 1024;
      for (let off = 0; off < chunk.byteLength; off += subSize) {
        const end = Math.min(chunk.byteLength, off + subSize);
        const isLast = i === source.length - 1 && end >= chunk.byteLength;
        feedChunk(chunk.subarray(off, end), isLast);
        if (!isLast) await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (source.length === 0) unzip.push(new Uint8Array(0), true);
  } else if (source instanceof Uint8Array) {
    const chunkSize = 2 * 1024 * 1024;
    for (let offset = 0; offset < source.byteLength; offset += chunkSize) {
      const end = Math.min(source.byteLength, offset + chunkSize);
      feedChunk(source.subarray(offset, end), end >= source.byteLength);
      if (end < source.byteLength) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (source.byteLength === 0) unzip.push(new Uint8Array(0), true);
  } else {
    const stream = source instanceof Blob ? source.stream() : source;
    const reader = stream.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          feedChunk(new Uint8Array(0), true);
          break;
        }
        if (value && value.byteLength > 0) {
          feedChunk(value, false);
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore if reader already released
      }
    }
  }

  // Yield a macrotask so any final UnzipInflate callbacks settle before building metadata
  await new Promise((r) => setTimeout(r, 0));
  onLog?.(`[assets] stream unzip complete: ${files.size} files (${loadedBytes} bytes)`);

  const meta = collectMapsAndMeta(files, sourceName, totalBytes ?? loadedBytes);
  return { meta, files };
}

function ensureDir(fs: EmscriptenFS, dirPath: string): void {
  if (!dirPath || dirPath === '/') return;
  if (!fs.analyzePath(dirPath).exists) {
    fs.mkdirTree(dirPath);
  }
}

function safeSymlink(fs: EmscriptenFS, target: string, linkPath: string): void {
  try {
    if (!fs.analyzePath(linkPath).exists) {
      fs.symlink(target, linkPath);
    }
  } catch {
    // Ignore if symlink exists or unsupported
  }
}

function clampFiniteInt(val: number, min: number, max: number, fallback: number): number {
  const safe = Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Math.round(safe)));
}

export function buildPostSpawnBotCommands(cfg: {
  team: 'CT' | 'T' | 'AUTO';
  botQuota: number;
  botDifficulty: number;
  soloVsBots?: boolean;
  useYaPB?: boolean;
}): string[] {
  const solo = Boolean(cfg.soloVsBots);
  const botJoinTeam = solo
    ? cfg.team === 'CT'
      ? 't'
      : cfg.team === 'T'
        ? 'ct'
        : 'any'
    : 'any';
  const quota = clampFiniteInt(cfg.botQuota, 0, 31, 0);
  const ybDiff = clampFiniteInt(cfg.botDifficulty, 0, 4, 1);
  const csDiff = clampFiniteInt(cfg.botDifficulty, 0, 3, 1);

  const cmds: string[] = [
    'bot_join_after_player 1',
    'bot_quota_mode normal',
    `bot_join_team ${botJoinTeam}`,
  ];
  if (cfg.useYaPB) {
    cmds.push(`yb_difficulty ${ybDiff}`);
  }
  cmds.push(`bot_difficulty ${csDiff}`);
  if (quota > 0) {
    if (cfg.useYaPB) {
      cmds.push(`yb_quota ${quota}`);
    }
    cmds.push(`bot_quota ${quota}`);
  }
  if (solo) {
    cmds.push('mp_autoteambalance 0', 'mp_limitteams 0');
  } else {
    cmds.push('mp_autoteambalance 1', 'mp_limitteams 1');
  }
  return cmds;
}

export class XashClassicEngine implements ClassicEnginePort {
  private xash: Xash3D | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private wasmExports: CapturedWasmExports | null = null;
  private assets: UnpackedAssets | null = null;
  private useYaPB = true;
  private pointerLocked = false;
  private logListeners = new Set<(line: string) => void>();
  private statusListeners = new Set<(ev: AssetProgress) => void>();
  private cleanupListeners: Array<() => void> = [];
  private currentMap = 'de_dust2';
  private firstFrameSeen = false;
  private enteredGameSeen = false;
  private bootGeneration = 0;
  private cacheGeneration = 0;
  private pendingDirCacheTimer: ReturnType<typeof setTimeout> | null = null;

  onLog(cb: (line: string) => void): () => void {
    this.logListeners.add(cb);
    return () => this.logListeners.delete(cb);
  }

  onStatus(cb: (ev: AssetProgress) => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private emitStatus(ev: AssetProgress): void {
    for (const cb of this.statusListeners) cb(ev);
  }

  private emitLog(line: string): void {
    for (const cb of this.logListeners) cb(line);
  }

  getLoadedAssetsMeta(): ClassicAssetMeta | null {
    return this.assets?.meta ?? null;
  }

  isRunning(): boolean {
    return Boolean(this.xash?.running && !this.xash?.exited);
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  async probeLocalArchive(
    relUrl = 'game-assets/valve.zip',
    engineBaseUrl?: string
  ): Promise<boolean> {
    const url = resolveUrl(relUrl, engineBaseUrl);
    const fetchWithTimeout = async (init: RequestInit): Promise<Response> => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
      try {
        return await fetch(url, controller ? { ...init, signal: controller.signal } : init);
      } finally {
        if (timer !== null) clearTimeout(timer);
      }
    };

    try {
      const headRes = await fetchWithTimeout({ method: 'HEAD' });
      if (headRes.status === 405 || headRes.status === 501) {
        const rangeRes = await fetchWithTimeout({
          method: 'GET',
          headers: { Range: 'bytes=0-3' },
        });
        const rangeType = (rangeRes.headers.get('content-type') ?? '').toLowerCase();
        const rangeLen = rangeRes.headers.get('content-length');
        try {
          void rangeRes.body?.cancel?.().catch?.(() => {});
        } catch {
          // Ignore stream cancel errors
        }
        return (
          (rangeRes.ok || rangeRes.status === 206) &&
          !rangeType.includes('text/html') &&
          rangeLen !== '0'
        );
      }
      const contentType = (headRes.headers.get('content-type') ?? '').toLowerCase();
      const contentLength = headRes.headers.get('content-length');
      return headRes.ok && !contentType.includes('text/html') && contentLength !== '0';
    } catch {
      return false;
    }
  }

  private async clearIndexedDbSafely(reason: string): Promise<void> {
    this.emitLog(`[idb] clearing corrupted/incomplete cache (${reason})`);
    await clearAssetCache();
  }

  async loadAssetsFromCache(): Promise<ClassicAssetMeta | null> {
    this.emitStatus({ stage: 'probing', message: '检查 IndexedDB 本地资产缓存...' });
    const rec = await readArchiveChunksFromIndexedDB();
    if (!rec) {
      this.emitStatus({ stage: 'idle', message: '' });
      return null;
    }

    if (rec.expectedTotalBytes && rec.totalBytes !== rec.expectedTotalBytes) {
      await this.clearIndexedDbSafely(
        `size mismatch ${rec.totalBytes} != ${rec.expectedTotalBytes}`
      );
      this.emitStatus({ stage: 'idle', message: '' });
      return null;
    }

    try {
      const assets = await extractZipStream(
        rec.chunks,
        rec.meta.sourceName,
        rec.totalBytes,
        (ev) => this.emitStatus(ev),
        (m) => this.emitLog(m)
      );
      if (assets.meta.fileCount === 0 || (!assets.meta.hasCstrike && !assets.meta.hasValve)) {
        await this.clearIndexedDbSafely('unpacked cache missing valve/cstrike files');
        this.emitStatus({ stage: 'idle', message: '' });
        return null;
      }
      this.assets = assets;
      this.emitStatus({
        stage: 'idle',
        message: `已从本地缓存秒速加载 ${assets.meta.fileCount} 个 CS 1.6 资源文件`,
        fileCount: assets.meta.fileCount,
      });
      return assets.meta;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.clearIndexedDbSafely(`unzip failed: ${msg}`);
      this.emitStatus({ stage: 'idle', message: '' });
      return null;
    }
  }

  async loadAssetsFromUrl(
    relUrl = 'game-assets/valve.zip',
    engineBaseUrl?: string
  ): Promise<ClassicAssetMeta> {
    const url = resolveUrl(relUrl, engineBaseUrl);
    this.emitStatus({ stage: 'downloading', message: `正在加载 ${relUrl}...` });

    const res = await fetch(url);
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    const rawContentLength = res.headers.get('content-length');
    const parsedLength = rawContentLength !== null ? Number(rawContentLength) : Number.NaN;
    if (
      !res.ok ||
      contentType.includes('text/html') ||
      (rawContentLength !== null && (!Number.isFinite(parsedLength) || parsedLength <= 0))
    ) {
      throw new Error(`未找到本地资产包 (${relUrl})，请运行 fetch-cs16-assets.sh 或手动导入 valve.zip`);
    }

    const totalBytes = Number.isFinite(parsedLength) && parsedLength > 0 ? parsedLength : undefined;
    const streamOrBlob = res.body ?? (await res.blob());
    const assets = await extractZipStream(
      streamOrBlob,
      'valve.zip',
      totalBytes,
      (ev) => this.emitStatus(ev),
      (m) => this.emitLog(m)
    );

    if (assets.meta.fileCount === 0 || (!assets.meta.hasCstrike && !assets.meta.hasValve)) {
      throw new Error(
        `本地资产包 (${relUrl}) 无效或已损坏（未包含 valve/ 或 cstrike/ 资源），请重新运行 fetch-cs16-assets.sh 或手动导入 valve.zip`
      );
    }

    this.assets = assets;
    this.emitLog(`[assets] HTTP archive ready: ${assets.meta.fileCount} files, ${assets.meta.maps.length} maps`);
    this.emitStatus({
      stage: 'idle',
      message: `资产包加载完成（${assets.meta.fileCount} 个文件，${assets.meta.maps.length} 张地图）`,
      fileCount: assets.meta.fileCount,
    });
    return assets.meta;
  }

  async loadAssetsFromFile(file: File): Promise<ClassicAssetMeta> {
    this.emitStatus({
      stage: 'extracting',
      message: `正在读取 ${file.name}...`,
      totalBytes: file.size,
    });

    const assets = await extractZipStream(
      file,
      file.name,
      file.size,
      (ev) => this.emitStatus(ev),
      (m) => this.emitLog(m)
    );
    if (!assets.meta.hasCstrike && !assets.meta.hasValve) {
      throw new Error('压缩包中未检测到 valve/ 或 cstrike/ 目录，请选择包含 CS 1.6 资源的 valve.zip');
    }

    this.assets = assets;
    // Persist in background via <=16MB chunks so boot() is never blocked
    const writeGen = ++this.cacheGeneration;
    this.cancelPendingDirCache();
    void file
      .arrayBuffer()
      .then((buf) => {
        if (this.cacheGeneration !== writeGen) return;
        return saveArchiveChunkedToIndexedDB(buf, assets.meta, (m) => this.emitLog(m));
      })
      .catch(() => {});

    this.emitStatus({
      stage: 'idle',
      message: `导入成功：${assets.meta.fileCount} 个文件，${assets.meta.maps.length} 张地图`,
      fileCount: assets.meta.fileCount,
    });
    return assets.meta;
  }

  async loadAssetsFromDirectoryFiles(fileList: FileList | File[]): Promise<ClassicAssetMeta> {
    const list = Array.from(fileList);
    const files = new Map<string, Uint8Array>();
    const zipEntries: Record<string, Uint8Array> = {};
    let totalBytes = 0;

    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const relSource = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const norm = normalizeGameAssetPath(relSource);
      if (!norm) continue;

      const bytes = new Uint8Array(await f.arrayBuffer());
      files.set(norm, bytes);
      zipEntries[norm] = bytes;
      totalBytes += bytes.byteLength;

      if (i % 40 === 0 || i === list.length - 1) {
        this.emitStatus({
          stage: 'extracting',
          message: `正在读取目录文件 (${files.size})...`,
          loadedBytes: totalBytes,
          fileCount: files.size,
        });
      }
    }

    if (files.size === 0) {
      throw new Error('所选目录中未找到 valve/ 或 cstrike/ 下的有效 CS 1.6 资源文件');
    }

    const meta = collectMapsAndMeta(files, 'local-folder', totalBytes);
    if (!meta.hasCstrike && !meta.hasValve) {
      throw new Error('所选目录中未找到 valve/ 或 cstrike/ 下的有效 CS 1.6 资源文件');
    }
    this.assets = { meta, files };

    // Pack & cache in background chunks without blocking boot()
    const writeGen = ++this.cacheGeneration;
    this.cancelPendingDirCache();
    this.pendingDirCacheTimer = setTimeout(() => {
      this.pendingDirCacheTimer = null;
      if (this.cacheGeneration !== writeGen) return;
      try {
        const packed = zipSync(zipEntries, { level: 0 });
        const archiveCopy = packed.slice().buffer;
        if (this.cacheGeneration !== writeGen) return;
        void saveArchiveChunkedToIndexedDB(
          archiveCopy,
          { ...meta, byteLength: archiveCopy.byteLength },
          (m) => this.emitLog(m)
        );
      } catch (err) {
        this.emitLog(`[idb] dir cache skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }, 50);

    this.emitStatus({
      stage: 'idle',
      message: `目录导入成功：${meta.fileCount} 个文件，${meta.maps.length} 张地图`,
      fileCount: meta.fileCount,
    });
    return meta;
  }

  private cancelPendingDirCache(): void {
    if (this.pendingDirCacheTimer !== null) {
      clearTimeout(this.pendingDirCacheTimer);
      this.pendingDirCacheTimer = null;
    }
  }

  async clearCache(): Promise<void> {
    this.cacheGeneration++;
    this.cancelPendingDirCache();
    this.assets = null;
    await clearAssetCache();
    this.emitStatus({ stage: 'idle', message: '已清理本地 IndexedDB 资产缓存' });
  }

  async boot(opts: ClassicBootConfig): Promise<void> {
    if (this.xash) {
      this.destroy();
    }

    const {
      canvas,
      map = 'de_dust2',
      botQuota = 9,
      botDifficulty = 1,
      team = 'CT',
      soloVsBots = false,
      playerName = 'Player',
      useYaPB = true,
      renderer = 'gles3compat',
      engineBaseUrl,
    } = opts;

    const useYaPBRuntime = false; // cs_emscripten_wasm32.wasm provides full CSBot without YaPB mod-detect abort
    if (canvas.id !== 'canvas') {
      canvas.id = 'canvas';
    }
    this.canvas = canvas;
    this.useYaPB = useYaPBRuntime;
    this.currentMap = map;
    const myBootGen = ++this.bootGeneration;

    // If assets were previously drained into MEMFS on an earlier boot, re-load them cleanly
    if (this.assets && this.assets.files.size === 0) {
      const cached = await this.loadAssetsFromCache();
      if (this.bootGeneration !== myBootGen) return;
      if (!cached) {
        const hasLocal = await this.probeLocalArchive('game-assets/valve.zip', engineBaseUrl);
        if (this.bootGeneration !== myBootGen) return;
        if (hasLocal) {
          await this.loadAssetsFromUrl('game-assets/valve.zip', engineBaseUrl);
          if (this.bootGeneration !== myBootGen) return;
        }
      }
      if (this.assets && this.assets.files.size === 0) {
        this.assets = null;
      }
    }

    if (!this.assets || this.assets.files.size === 0) {
      throw new Error('原版 CS 1.6 资产未就绪或已失效，请重新导入 valve.zip 或运行 fetch-cs16-assets.sh');
    }

    this.emitStatus({ stage: 'initializing', message: '加载 Xash3D-FWGS & CS 1.6 WASM 引擎...' });

    const urls = {
      xash: resolveUrl('engine/xash/xash.wasm', engineBaseUrl),
      filesystem: resolveUrl('engine/xash/filesystem_stdio.wasm', engineBaseUrl),
      webgl2: resolveUrl('engine/xash/libref_webgl2.wasm', engineBaseUrl),
      soft: resolveUrl('engine/xash/libref_soft.wasm', engineBaseUrl),
      menu: resolveUrl('engine/cstrike/cl_dlls/menu_emscripten_wasm32.wasm', engineBaseUrl),
      client: resolveUrl('engine/cstrike/cl_dlls/client_emscripten_wasm32.wasm', engineBaseUrl),
      csServer: resolveUrl('engine/cstrike/dlls/cs_emscripten_wasm32.wasm', engineBaseUrl),
      yapb: resolveUrl('engine/cstrike/dlls/yapb_emscripten_wasm32.wasm', engineBaseUrl),
      valveExtras: resolveUrl('engine/xash/extras.pk3', engineBaseUrl),
      cstrikeExtras: resolveUrl('engine/cstrike/extras.pk3', engineBaseUrl),
    };

    let effectiveRenderer: Xash3DRenderer = renderer as Xash3DRenderer;
    if (effectiveRenderer === 'soft' && typeof WebGL2RenderingContext !== 'undefined') {
      this.emitLog('[renderer] soft renderer exceeds xash.wasm 256MB fixed heap with CS1.6; switching to WebGL2 (gles3compat)');
      effectiveRenderer = 'gles3compat';
    }

    const width = effectiveRenderer === 'soft' ? 640 : canvas.width || 1280;
    const height = effectiveRenderer === 'soft' ? 480 : canvas.height || 800;
    const engineArgs = [
      '-game', 'cstrike',
      '-windowed',
      '-width', String(width),
      '-height', String(height),
      '+deathmatch', '1',
      '+maxplayers', '16',
      '+sv_lan', '1',
      '+_vgui_menus', '0',
      '+m_rawinput', '1',
      '+mlook',
      '+gl_vsync', '0',
      '+fps_max', '120',
      '+name', this.sanitizeConsoleArg(playerName, 'Player'),
    ];

    this.wasmExports = null;
    this.firstFrameSeen = false;
    this.enteredGameSeen = false;

    const dynamicLibraries = [
      'dlls/cs_emscripten_wasm32.wasm',
    ];

    const xash = new Xash3D({
      canvas,
      renderer: effectiveRenderer,
      arguments: engineArgs,
      libraries: {
        xash: urls.xash,
        filesystem: urls.filesystem,
        menu: urls.menu,
        client: urls.client,
        server: urls.csServer,
        render: {
          gles3compat: urls.webgl2,
          gl4es: urls.webgl2,
          soft: urls.soft,
        },
      },
      dynamicLibraries,
      filesMap: {
        'xash.wasm': urls.xash,
        'filesystem_stdio.wasm': urls.filesystem,
        '/rodir/filesystem_stdio.wasm': urls.filesystem,
        'libref_webgl2.wasm': urls.webgl2,
        'libref_gles3compat.wasm': urls.webgl2,
        'libref_soft.wasm': urls.soft,
        'cl_dlls/menu_emscripten_wasm32.wasm': urls.menu,
        'cl_dlls/client_emscripten_wasm32.wasm': urls.client,
        'dlls/hl_emscripten_wasm32.wasm': urls.csServer,
        'dlls/cs_emscripten_wasm32.wasm': urls.csServer,
        'dlls/yapb_emscripten_wasm32.wasm': urls.yapb,
      },
      module: {
        elementPointerLock: true,
        preRun: [
          (mod: Record<string, unknown>) => {
            const env = (mod.ENV as Record<string, string> | undefined) ?? {};
            env.XASH3D_BASEDIR = '/rodir';
            env.XASH3D_RODIR = '/rodir';
            env.XASH3D_GAME = 'cstrike';
            env.XASH3D_GAMELIBDIR = '/rodir/cstrike/dlls';
            env.XASH3D_GAMELIBPATH = '/rodir/cstrike/dlls/cs_emscripten_wasm32.wasm';
            env.YAPB_SINGLE_THREADED = '1';
            mod.ENV = env;
          },
        ],
        print: (line: string) => {
          if (line.includes('Time to first frame')) this.firstFrameSeen = true;
          if (
            line.includes('client connected') ||
            line.includes('entered the game') ||
            line.includes('ClientPutInServer')
          ) {
            this.enteredGameSeen = true;
          }
          this.emitLog(line);
        },
        printErr: (line: string) => this.emitLog(`[err] ${line}`),
      } as Record<string, unknown>,
    });

    this.xash = xash;
    try {
      await xash.init();
      if (this.bootGeneration !== myBootGen) {
        try {
          xash.quit();
        } catch {
          // Ignore quit errors on superseded boot
        }
        return;
      }

      const emAny = xash.em as unknown as Record<string, unknown> | undefined;
      const emMod = emAny?.Module as Record<string, unknown> | undefined;
      this.wasmExports =
        (emAny?.wasmExports as CapturedWasmExports | undefined) ??
        (emAny?.asm as CapturedWasmExports | undefined) ??
        (emMod?.wasmExports as CapturedWasmExports | undefined) ??
        (emMod?.asm as CapturedWasmExports | undefined) ??
        null;
      const hasRelMouse =
        typeof this.wasmExports?.SDL_SetRelativeMouseMode === 'function' ||
        typeof emMod?._SDL_SetRelativeMouseMode === 'function';
      this.emitLog(`[input] SDL_SetRelativeMouseMode hook: ${hasRelMouse ? 'ready' : 'elementPointerLock-only'}`);

      const fs = xash.em?.FS as EmscriptenFS | undefined;
      if (!fs) {
        throw new Error('Xash3D Emscripten 文件系统未就绪');
      }

      this.emitStatus({ stage: 'mounting', message: '正在挂载 CS 1.6 虚拟文件系统与 Bot...' });
      await this.prepareAndMountFS(fs, urls, useYaPBRuntime);
      if (this.bootGeneration !== myBootGen) return;

      this.installPointerLockAndInputBridge(canvas);

      this.emitStatus({ stage: 'running', message: `启动地图 ${map} 中...` });
      xash.main();

      void this.runStartupSequence(xash, myBootGen, {
        map,
        botQuota,
        botDifficulty,
        team,
        soloVsBots,
      });
    } catch (err) {
      if (this.bootGeneration === myBootGen) {
        this.destroy();
      }
      throw err;
    }
  }

  private async runStartupSequence(
    xash: Xash3D,
    bootGen: number,
    cfg: {
      map: string;
      botQuota: number;
      botDifficulty: 0 | 1 | 2 | 3 | 4;
      team: 'CT' | 'T' | 'AUTO';
      soloVsBots?: boolean;
    }
  ): Promise<void> {
    const stillActive = (): boolean => this.bootGeneration === bootGen && this.xash === xash && this.isRunning();
    // Wait briefly for the first rendered frame (do NOT rely solely on xash.waitLog
    // because removing -dev 2 silences "Time to first frame" and xash.waitLog only checks
    // timeouts when a new log arrives!)
    if (!this.firstFrameSeen) {
      await new Promise<void>((r) => {
        const timer = setTimeout(r, 900);
        void xash.waitLog('Time to first frame', undefined, 900).then(
          () => {
            clearTimeout(timer);
            r();
          },
          () => {
            clearTimeout(timer);
            r();
          }
        );
      });
    }
    if (!stillActive()) return;

    this.exec('deathmatch 1');
    this.exec('maxplayers 16');
    this.exec('sv_lan 1');
    this.exec('m_rawinput 1');
    this.exec('+mlook');
    this.exec('hostname "CS 1.6 Arena Classic"');
    this.exec(`map ${this.sanitizeMapName(cfg.map)}`);

    // Wait for server activation & player spawn with a real JS deadline fallback
    if (!this.enteredGameSeen) {
      await new Promise<void>((r) => {
        const deadline = Date.now() + 2600;
        const poll = () => {
          if (!stillActive() || this.enteredGameSeen || Date.now() >= deadline) {
            r();
            return;
          }
          setTimeout(poll, 120);
        };
        poll();
      });
    }
    if (!stillActive()) return;

    await new Promise<void>((r) => setTimeout(r, 700));
    if (!stillActive()) return;

    this.exec('mp_autoteambalance 0');
    this.exec('mp_limitteams 0');
    this.exec('mp_freezetime 2');
    this.exec('mp_roundtime 2');
    this.exec('mp_startmoney 800');
    this.exec('m_rawinput 1');
    this.exec('m_ignore 0');
    this.exec('+mlook');

    // Select team & class directly via menuselect so player spawns armed with HUD
    const teamMenuCode = cfg.team === 'T' ? 1 : cfg.team === 'CT' ? 2 : 5;
    this.exec(`menuselect ${teamMenuCode}`);
    await new Promise<void>((r) => setTimeout(r, 500));
    if (!stillActive()) return;
    this.exec('menuselect 1');

    // Wait for player spawn settle, then add bots and apply team balance policy
    await new Promise<void>((r) => setTimeout(r, 600));
    if (!stillActive()) return;

    for (const cmd of buildPostSpawnBotCommands({
      team: cfg.team,
      botQuota: cfg.botQuota,
      botDifficulty: cfg.botDifficulty,
      soloVsBots: cfg.soloVsBots,
      useYaPB: this.useYaPB,
    })) {
      this.exec(cmd);
    }
  }

  private async fetchBinary(url: string, label: string): Promise<Uint8Array> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`无法加载引擎文件 ${label}: HTTP ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw new Error(`引擎文件 ${label} 响应异常（返回了 HTML 页面而非二进制文件）`);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0) {
      throw new Error(`引擎文件 ${label} 为空（0 字节）`);
    }
    return bytes;
  }

  private async prepareAndMountFS(
    fs: EmscriptenFS,
    urls: {
      filesystem: string;
      menu: string;
      client: string;
      valveExtras: string;
      cstrikeExtras: string;
      csServer: string;
      yapb: string;
    },
    useYaPB: boolean
  ): Promise<void> {
    const [
      filesystemBuf,
      menuBuf,
      clientBuf,
      valveExtrasBuf,
      cstrikeExtrasBuf,
      csServerBuf,
    ] = await Promise.all([
      this.fetchBinary(urls.filesystem, 'filesystem_stdio.wasm'),
      this.fetchBinary(urls.menu, 'menu_emscripten_wasm32.wasm'),
      this.fetchBinary(urls.client, 'client_emscripten_wasm32.wasm'),
      this.fetchBinary(urls.valveExtras, 'valve/extras.pk3'),
      this.fetchBinary(urls.cstrikeExtras, 'cstrike/extras.pk3'),
      this.fetchBinary(urls.csServer, 'cs_emscripten_wasm32.wasm'),
    ]);

    this.mountVirtualFilesystem(
      fs,
      filesystemBuf,
      menuBuf,
      clientBuf,
      valveExtrasBuf,
      cstrikeExtrasBuf,
      csServerBuf,
      null,
      useYaPB
    );
  }

  private mountVirtualFilesystem(
    fs: EmscriptenFS,
    filesystemBuf: Uint8Array,
    menuBuf: Uint8Array,
    clientBuf: Uint8Array,
    valveExtras: Uint8Array,
    cstrikeExtras: Uint8Array,
    csServerWasm: Uint8Array,
    yapbWasm: Uint8Array | null,
    _useYaPB: boolean
  ): void {
    ensureDir(fs, '/rodir/valve');
    ensureDir(fs, '/rodir/cstrike/dlls');
    ensureDir(fs, '/rodir/cstrike/cl_dlls');
    ensureDir(fs, '/rodir/cstrike/addons/yapb/bin');
    ensureDir(fs, '/rodir/cstrike/addons/yapb/dlls');
    ensureDir(fs, '/rwdir/valve');
    ensureDir(fs, '/rwdir/cstrike');

    if (this.assets) {
      for (const [relPath, bytes] of this.assets.files) {
        const target = `/rodir/${relPath}`;
        const slashIdx = target.lastIndexOf('/');
        if (slashIdx > 0) {
          ensureDir(fs, target.slice(0, slashIdx));
        }
        fs.writeFile(target, bytes);
        // Drain JS Map reference immediately so JS heap doesn't duplicate ~400MB with MEMFS
        this.assets.files.delete(relPath);
      }
    }

    // Write real WASM & PK3 bytes into /rodir (avoid symlinks for Emscripten dlopen)
    fs.writeFile('/rodir/filesystem_stdio.wasm', filesystemBuf);
    fs.writeFile('/rodir/valve/extras.pk3', valveExtras);
    fs.writeFile('/rodir/cstrike/extras.pk3', cstrikeExtras);
    fs.writeFile('/rodir/cstrike/cl_dlls/menu_emscripten_wasm32.wasm', menuBuf);
    fs.writeFile('/rodir/cstrike/cl_dlls/client_emscripten_wasm32.wasm', clientBuf);

    fs.writeFile('/rodir/cstrike/dlls/cs_emscripten_wasm32.wasm', csServerWasm);
    fs.writeFile('/rodir/cstrike/dlls/cs.so', csServerWasm);

    if (yapbWasm) {
      fs.writeFile('/rodir/cstrike/dlls/yapb_emscripten_wasm32.wasm', yapbWasm);
      fs.writeFile('/rodir/cstrike/addons/yapb/bin/yapb_emscripten_wasm32.wasm', yapbWasm);
      fs.writeFile('/rodir/cstrike/addons/yapb/dlls/yapb_emscripten_wasm32.wasm', yapbWasm);
    }

    // Always override valve.zip's liblist.gam to load cs_emscripten_wasm32.wasm cleanly
    const gamedllPath = 'dlls/cs.so';
    fs.writeFile(
      '/rodir/cstrike/liblist.gam',
      [
        'game "Counter-Strike"',
        'url_info "www.counter-strike.net"',
        'version "1.6"',
        'type "multiplayer_only"',
        `gamedll_linux "${gamedllPath}"`,
        `gamedll "${gamedllPath}"`,
        'cldll "1"',
        '',
      ].join('\n')
    );

    safeSymlink(fs, '/rodir/valve', '/valve');
    safeSymlink(fs, '/rodir/cstrike', '/cstrike');
    try {
      fs.chdir('/rodir');
    } catch {
      // Ignore if chdir not needed
    }
  }

  private installPointerLockAndInputBridge(canvas: HTMLCanvasElement): void {
    const applyRelativeMouseMode = (locked: boolean): void => {
      this.pointerLocked = locked;
      const setRel =
        this.wasmExports?.SDL_SetRelativeMouseMode ??
        (this.xash?.em?.Module as Record<string, unknown> | undefined)?._SDL_SetRelativeMouseMode;
      if (typeof setRel === 'function') {
        try {
          (setRel as (enabled: number) => number)(locked ? 1 : 0);
        } catch {
          // Ignore SDL errors prior to window init
        }
      }
      if (locked && this.isRunning()) {
        canvas.focus({ preventScroll: true });
        this.exec('+mlook');
        this.exec('m_rawinput 1');
        this.exec('m_ignore 0');
      } else if (!locked && this.isRunning()) {
        this.releaseStickyInputs();
      }
    };

    const onPointerLockChange = (): void => {
      const doc = document as Document & { webkitPointerLockElement?: Element | null };
      const lockedEl = document.pointerLockElement ?? doc.webkitPointerLockElement;
      applyRelativeMouseMode(lockedEl === canvas);
    };

    const onPointerLockError = (): void => {
      applyRelativeMouseMode(false);
    };

    const onWindowBlur = (): void => {
      if (this.pointerLocked) {
        this.exitPointerLock();
      }
      applyRelativeMouseMode(false);
    };

    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') {
        onWindowBlur();
      }
    };

    const onCanvasClick = (): void => {
      this.unlockAudio();
      canvas.focus({ preventScroll: true });
      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      this.unlockAudio();
      if (
        this.pointerLocked &&
        (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow'))
      ) {
        e.preventDefault();
      }
    };

    const onContextMenu = (e: MouseEvent): void => {
      if (e.target === canvas) e.preventDefault();
    };

    // 3. Re-focusing or resizing window clears stale pointer-lock warmup and ensures clean canvas viewport
    const onResize = (): void => {
      if (!this.isRunning() || !this.canvas) return;
      const parent = this.canvas.parentElement;
      const cssW = parent?.clientWidth || window.innerWidth;
      const cssH = parent?.clientHeight || window.innerHeight;
      if (cssW > 0 && cssH > 0) {
        const setSize = (this.xash?.em?.Module as { setCanvasSize?: (w: number, h: number) => void } | undefined)
          ?.setCanvasSize;
        if (typeof setSize === 'function') {
          try {
            setSize(Math.round(cssW), Math.round(cssH));
          } catch {
            // Ignore resize errors during teardown
          }
        }
      }
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('webkitpointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    canvas.addEventListener('click', onCanvasClick);
    window.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('contextmenu', onContextMenu);

    this.cleanupListeners.push(() => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('webkitpointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('click', onCanvasClick);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('contextmenu', onContextMenu);
    });
  }

  private releaseStickyInputs(): void {
    // Release any held movement/fire/use actions when focus or pointer lock is lost
    this.exec(
      '-forward; -back; -moveleft; -moveright; -attack; -attack2; -jump; -duck; -speed; -use; -showscores'
    );
  }

  requestPointerLock(): void {
    const c = this.canvas as (HTMLCanvasElement & { webkitRequestPointerLock?: () => void }) | null;
    if (!c) return;
    c.focus({ preventScroll: true });
    const doc = document as Document & { webkitPointerLockElement?: Element | null };
    if ((document.pointerLockElement ?? doc.webkitPointerLockElement) === c) return;
    const req = c.requestPointerLock ?? c.webkitRequestPointerLock;
    if (!req) return;
    try {
      const maybePromise = req.call(c) as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Ignore pointer lock rejection
    }
  }

  exitPointerLock(): void {
    const doc = document as Document & {
      webkitPointerLockElement?: Element | null;
      webkitExitPointerLock?: () => void;
    };
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      } else if (doc.webkitPointerLockElement && doc.webkitExitPointerLock) {
        doc.webkitExitPointerLock();
      }
    } catch {
      // Ignore pointer lock exit errors during teardown/detached frames
    }
  }

  async requestFullscreen(): Promise<void> {
    const target = (this.canvas?.parentElement ?? this.canvas) as
      | (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!target) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      } else if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else if (target.webkitRequestFullscreen) {
        await target.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  unlockAudio(): void {
    const emMod = this.xash?.em?.Module as Record<string, unknown> | undefined;
    const alCtx = (emMod?.AL as { currentCtx?: { audioCtx?: AudioContext } } | undefined)?.currentCtx?.audioCtx;
    if (alCtx && (alCtx.state === 'suspended' || (alCtx.state as string) === 'interrupted')) {
      void alCtx.resume().catch(() => {});
    }
    const sdlAudio = (emMod?.SDL2 as { audioContext?: AudioContext } | undefined)?.audioContext;
    if (sdlAudio && (sdlAudio.state === 'suspended' || (sdlAudio.state as string) === 'interrupted')) {
      void sdlAudio.resume().catch(() => {});
    }
  }

  exec(command: string): void {
    if (!this.xash || this.xash.exited) return;
    const cleaned = command.replace(/\0/g, '').trim();
    if (!cleaned) return;
    try {
      this.xash.Cmd_ExecuteString(cleaned);
    } catch {
      // Ignore console errors when shutting down
    }
  }

  private sanitizeConsoleArg(raw: string, fallback: string): string {
    const cleaned = raw.replace(/[;"\r\n]+/g, ' ').trim();
    return cleaned || fallback;
  }

  private sanitizeMapName(raw: string): string {
    const cleaned = raw.replace(/[^a-zA-Z0-9_.-]/g, '');
    return cleaned || 'de_dust2';
  }

  changeMap(mapName: string): void {
    const safeMap = this.sanitizeMapName(mapName);
    this.currentMap = safeMap;
    this.exec('deathmatch 1');
    this.exec('maxplayers 16');
    this.exec('sv_lan 1');
    this.exec(`changelevel ${safeMap}`);
  }

  setBotQuota(quota: number): void {
    const clamped = clampFiniteInt(quota, 0, 31, 0);
    if (this.useYaPB) {
      this.exec(`yb_quota ${clamped}`);
    }
    this.exec(`bot_quota ${clamped}`);
  }

  setBotDifficulty(difficulty: 0 | 1 | 2 | 3 | 4): void {
    const ybDiff = clampFiniteInt(difficulty, 0, 4, 1);
    const csDiff = clampFiniteInt(difficulty, 0, 3, 1);
    if (this.useYaPB) {
      this.exec(`yb_difficulty ${ybDiff}`);
    }
    this.exec(`bot_difficulty ${csDiff}`);
  }

  joinTeam(team: ClassicTeam): void {
    const code = team === 'T' ? 1 : team === 'CT' ? 2 : team === 'SPEC' ? 6 : 5;
    this.exec(`jointeam ${code}`);
  }

  restartRound(delaySec = 1): void {
    this.exec(`sv_restartround ${clampFiniteInt(delaySec, 1, 60, 1)}`);
  }

  kickAllBots(): void {
    if (this.useYaPB) {
      this.exec('yb kickall');
      this.exec('yb_quota 0');
    }
    this.exec('bot_kick');
    this.exec('bot_quota 0');
  }

  getCurrentMap(): string {
    return this.currentMap;
  }

  destroy(): void {
    this.bootGeneration++;
    this.cancelPendingDirCache();
    for (const fn of this.cleanupListeners) fn();
    this.cleanupListeners = [];
    if (this.xash && !this.xash.exited) {
      this.releaseStickyInputs();
    }
    this.exitPointerLock();
    // Exit fullscreen cleanly if the canvas or its container is currently fullscreen
    if (typeof document !== 'undefined') {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          void Promise.resolve(document.exitFullscreen()).catch(() => {});
        } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          void Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
        }
      } catch {
        // Ignore fullscreen exit errors during teardown
      }
    }
    if (this.xash) {
      try {
        this.xash.quit();
      } catch {
        // Ignore quit errors
      }
      this.xash = null;
    }
    this.wasmExports = null;
    this.pointerLocked = false;
  }
}
