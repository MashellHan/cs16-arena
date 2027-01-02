import { describe, it, expect } from 'vitest';
import {
  classifyMap,
  groupMapsByMission,
  pickDefaultMap,
} from '../../web-classic/src/ui/mapCatalog';
import { resolveClassicShortcutAction } from '../../web-classic/src/ui/launcherUi';
import {
  normalizeGameAssetPath,
  collectMapsAndMeta,
  buildPostSpawnBotCommands,
  XashClassicEngine,
} from '../../web-classic/src/engine/xashBootstrap';

describe('web-classic offline asset path & map catalog regression suite', () => {
  it('normalizes valid cstrike/valve paths and filters unsafe or bloat entries', () => {
    expect(normalizeGameAssetPath('cstrike/maps/de_dust2.bsp')).toBe('cstrike/maps/de_dust2.bsp');
    expect(normalizeGameAssetPath('/prefix/valve/halflife.wad')).toBe('valve/halflife.wad');
    expect(normalizeGameAssetPath('C:\\Games\\CS16\\cstrike\\models\\v_ak47.mdl')).toBe(
      'cstrike/models/v_ak47.mdl'
    );

    // Path traversal, executables, engine extras.pk3 overwrite, and unused HL1 SP bloat must be rejected
    expect(normalizeGameAssetPath('cstrike/../secret.txt')).toBeNull();
    expect(normalizeGameAssetPath('cstrike/hl.exe')).toBeNull();
    expect(normalizeGameAssetPath('cstrike/dlls/mp.dll')).toBeNull();
    expect(normalizeGameAssetPath('cstrike/extras.pk3')).toBeNull();
    expect(normalizeGameAssetPath('valve/sound/scientist/hello.wav')).toBeNull();
    expect(normalizeGameAssetPath('valve/maps/c1a0.bsp')).toBeNull();
    expect(normalizeGameAssetPath('random/readme.txt')).toBeNull();
  });

  it('collects map metadata from in-memory map files without proprietary assets', () => {
    const dummy = new Uint8Array([1, 2, 3]);
    const files = new Map<string, Uint8Array>([
      ['valve/halflife.wad', dummy],
      ['cstrike/maps/cs_italy.bsp', dummy],
      ['cstrike/maps/de_dust2.bsp', dummy],
      ['cstrike/maps/de_inferno.bsp', dummy],
      ['cstrike/maps/nested/ignored.bsp', dummy],
    ]);

    const meta = collectMapsAndMeta(files, 'synthetic.zip', 1024);
    expect(meta.sourceName).toBe('synthetic.zip');
    expect(meta.byteLength).toBe(1024);
    expect(meta.fileCount).toBe(5);
    expect(meta.hasCstrike).toBe(true);
    expect(meta.hasValve).toBe(true);
    expect(meta.hasDust2).toBe(true);
    // de_dust2 always sorted first, followed alphabetically
    expect(meta.maps).toEqual(['de_dust2', 'cs_italy', 'de_inferno']);
  });

  it('classifies, groups, and selects default CS 1.6 mission maps accurately', () => {
    expect(classifyMap('de_dust2').category).toBe('de');
    expect(classifyMap('cs_office').category).toBe('cs');
    expect(classifyMap('as_oilrig').category).toBe('as');
    expect(classifyMap('aim_map').category).toBe('other');

    const groups = groupMapsByMission(['cs_italy', 'de_inferno', 'de_dust2', 'as_oilrig', 'de_dust2']);
    expect(groups.map((g) => g.id)).toEqual(['de', 'cs', 'as']);
    expect(groups[0].maps).toEqual(['de_dust2', 'de_inferno']);

    expect(pickDefaultMap(['cs_italy', 'de_inferno', 'de_dust2'])).toBe('de_dust2');
    expect(pickDefaultMap(['cs_italy', 'de_nuke'])).toBe('de_nuke');
    expect(pickDefaultMap(['cs_italy'])).toBe('cs_italy');
    expect(pickDefaultMap([])).toBe('de_dust2');
  });

  it('rejects boot cleanly when no assets are loaded and sanitizes changeMap arguments', async () => {
    const engine = new XashClassicEngine();
    const fakeCanvas = { id: 'canvas', width: 1280, height: 800 } as unknown as HTMLCanvasElement;

    await expect(engine.boot({ canvas: fakeCanvas, map: 'de_dust2' })).rejects.toThrow(
      /原版 CS 1\.6 资产未就绪/
    );

    engine.changeMap('de_inferno; quit');
    expect(engine.getCurrentMap()).toBe('de_infernoquit');

    engine.changeMap(';;;');
    expect(engine.getCurrentMap()).toBe('de_dust2');
  });

  it('auto-clears corrupted IndexedDB cache entries and returns null gracefully', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const store = new Map<string, unknown>();

    // Seed a corrupted archive record whose chunks are non-zip garbage and mismatched size
    store.set('active-archive', {
      meta: {
        sourceName: 'corrupted.zip',
        byteLength: 500,
        fileCount: 2,
        maps: ['de_dust2'],
        hasDust2: true,
        hasCstrike: true,
        hasValve: true,
        savedAt: Date.now(),
      },
      chunkCount: 1,
      totalBytes: 500,
    });
    store.set('active-archive:chunk:0', new Uint8Array([0, 1, 2, 3]).buffer);

    const makeReq = <T>(val: T) => {
      const req: any = { result: val, onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    };

    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => {},
      close: () => {},
      transaction: () => {
        const tx: any = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            get: (k: string) => makeReq(store.get(k)),
            put: (v: unknown, k: string) => {
              store.set(k, v);
              queueMicrotask(() => tx.oncomplete?.());
              return makeReq(undefined);
            },
            clear: () => {
              store.clear();
              const r = makeReq(undefined);
              queueMicrotask(() => tx.oncomplete?.());
              return r;
            },
          }),
        };
        return tx;
      },
    };

    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    try {
      const logs: string[] = [];
      const engine = new XashClassicEngine();
      engine.onLog((l) => logs.push(l));

      const meta = await engine.loadAssetsFromCache();
      expect(meta).toBeNull();
      expect(store.size).toBe(0);
      expect(logs.some((l) => l.includes('size mismatch'))).toBe(true);
    } finally {
      (globalThis as any).indexedDB = origIdb;
    }
  });

  it('rejects empty or non-CS16 HTTP archive in loadAssetsFromUrl without polluting loaded state', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), {
        status: 200,
        headers: { 'content-type': 'application/zip' },
      })) as typeof fetch;

    try {
      const engine = new XashClassicEngine();
      await expect(
        engine.loadAssetsFromUrl('game-assets/valve.zip', 'http://127.0.0.1:4174/')
      ).rejects.toThrow(/无效或已损坏/);
      expect(engine.getLoadedAssetsMeta()).toBeNull();
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('cancels pending background directory cache write when clearCache() is called immediately', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const store = new Map<string, unknown>();

    const makeReq = <T>(val: T) => {
      const req: any = { result: val, onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    };

    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => {},
      close: () => {},
      transaction: () => {
        const tx: any = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            get: (k: string) => makeReq(store.get(k)),
            put: (v: unknown, k: string) => {
              store.set(k, v);
              queueMicrotask(() => tx.oncomplete?.());
              return makeReq(undefined);
            },
            clear: () => {
              store.clear();
              const r = makeReq(undefined);
              queueMicrotask(() => tx.oncomplete?.());
              return r;
            },
          }),
        };
        return tx;
      },
    };

    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    try {
      const engine = new XashClassicEngine();
      const syntheticFile = {
        name: 'de_dust2.bsp',
        webkitRelativePath: 'cstrike/maps/de_dust2.bsp',
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      } as unknown as File;

      const meta = await engine.loadAssetsFromDirectoryFiles([syntheticFile]);
      expect(meta.maps).toEqual(['de_dust2']);

      // Immediately clear cache before the 50ms deferred directory zipSync timer fires
      await engine.clearCache();
      await new Promise((r) => setTimeout(r, 90));

      expect(engine.getLoadedAssetsMeta()).toBeNull();
      expect(store.size).toBe(0);
    } finally {
      (globalThis as any).indexedDB = origIdb;
    }
  });

  it('preserves 1vN soloVsBots team balance & enemy bot_join_team in post-spawn startup commands', () => {
    const soloCt = buildPostSpawnBotCommands({
      team: 'CT',
      botQuota: 5,
      botDifficulty: 2,
      soloVsBots: true,
    });
    expect(soloCt).toContain('bot_join_team t');
    expect(soloCt).toContain('bot_quota 5');
    expect(soloCt).toContain('bot_difficulty 2');
    expect(soloCt).toContain('mp_autoteambalance 0');
    expect(soloCt).toContain('mp_limitteams 0');
    expect(soloCt).not.toContain('mp_autoteambalance 1');

    const soloT = buildPostSpawnBotCommands({
      team: 'T',
      botQuota: 5,
      botDifficulty: 3,
      soloVsBots: true,
    });
    expect(soloT).toContain('bot_join_team ct');
    expect(soloT).toContain('mp_autoteambalance 0');
    expect(soloT).toContain('mp_limitteams 0');

    const balanced = buildPostSpawnBotCommands({
      team: 'CT',
      botQuota: 9,
      botDifficulty: 1,
      soloVsBots: false,
    });
    expect(balanced).toContain('bot_join_team any');
    expect(balanced).toContain('bot_quota 9');
    expect(balanced).toContain('mp_autoteambalance 1');
    expect(balanced).toContain('mp_limitteams 1');

    // Non-finite values must never leak NaN/Infinity into console commands
    const sanitized = buildPostSpawnBotCommands({
      team: 'AUTO',
      botQuota: Number.NaN,
      botDifficulty: Number.POSITIVE_INFINITY,
      soloVsBots: false,
    });
    expect(sanitized.every((c) => !c.includes('NaN') && !c.includes('Infinity'))).toBe(true);
    expect(sanitized).toContain('bot_difficulty 1');
    expect(sanitized.some((c) => c.startsWith('bot_quota '))).toBe(false);
  });

  it('guards setBotQuota, setBotDifficulty, and restartRound against NaN and non-finite arguments', () => {
    const engine = new XashClassicEngine();
    const sent: string[] = [];
    (engine as unknown as { xash: { exited: boolean; Cmd_ExecuteString: (cmd: string) => void } }).xash = {
      exited: false,
      Cmd_ExecuteString: (cmd: string) => {
        sent.push(cmd);
      },
    };

    engine.setBotQuota(Number.NaN);
    engine.setBotQuota(Number.POSITIVE_INFINITY);
    engine.setBotQuota(-4);
    engine.setBotQuota(99);
    engine.setBotDifficulty(Number.NaN as unknown as 1);
    engine.setBotDifficulty(Number.NEGATIVE_INFINITY as unknown as 1);
    engine.setBotDifficulty(4);
    engine.restartRound(Number.NaN);
    engine.restartRound(Number.POSITIVE_INFINITY);
    engine.restartRound(0);
    engine.restartRound(120);

    expect(sent.every((cmd) => !cmd.includes('NaN') && !cmd.includes('Infinity'))).toBe(true);
    expect(sent).toEqual([
      'yb_quota 0',
      'bot_quota 0',
      'yb_quota 0',
      'bot_quota 0',
      'yb_quota 0',
      'bot_quota 0',
      'yb_quota 31',
      'bot_quota 31',
      'yb_difficulty 1',
      'bot_difficulty 1',
      'yb_difficulty 1',
      'bot_difficulty 1',
      'yb_difficulty 4',
      'bot_difficulty 3',
      'sv_restartround 1',
      'sv_restartround 1',
      'sv_restartround 1',
      'sv_restartround 60',
    ]);
  });

  it('clears partial IndexedDB chunks on QuotaExceededError and recovers from malformed cache metadata', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const store = new Map<string, unknown>();
    let failOnPutKey: string | null = null;

    const makeReq = <T>(val: T) => {
      const req: any = { result: val, onsuccess: null, onerror: null };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    };

    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => {},
      close: () => {},
      transaction: () => {
        const tx: any = {
          error: null,
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            get: (k: string) => makeReq(store.get(k)),
            put: (v: unknown, k: string) => {
              if (failOnPutKey && k === failOnPutKey) {
                tx.error = { name: 'QuotaExceededError', message: 'Quota exceeded' };
                queueMicrotask(() => tx.onabort?.());
                return makeReq(undefined);
              }
              store.set(k, v);
              queueMicrotask(() => tx.oncomplete?.());
              return makeReq(undefined);
            },
            clear: () => {
              store.clear();
              const r = makeReq(undefined);
              queueMicrotask(() => tx.oncomplete?.());
              return r;
            },
          }),
        };
        return tx;
      },
    };

    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    try {
      // 1. Malformed metadata (missing maps array) must be auto-cleared instead of throwing
      store.set('active-archive', { meta: { sourceName: 'broken.zip' }, chunkCount: 1 });
      store.set('active-archive:chunk:0', new Uint8Array([1, 2, 3]).buffer);
      const engine = new XashClassicEngine();
      const logs: string[] = [];
      engine.onLog((l) => logs.push(l));

      expect(await engine.loadAssetsFromCache()).toBeNull();
      expect(store.size).toBe(0);

      // 2. QuotaExceededError on metadata write after chunk 0 succeeds must clear orphaned chunk 0
      failOnPutKey = 'active-archive';
      const syntheticFile = {
        name: 'de_dust2.bsp',
        webkitRelativePath: 'cstrike/maps/de_dust2.bsp',
        arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
      } as unknown as File;
      await engine.loadAssetsFromDirectoryFiles([syntheticFile]);
      await new Promise((r) => setTimeout(r, 120));

      expect(store.size).toBe(0);
      expect(logs.some((l) => l.includes('QuotaExceededError') && l.includes('clearing partial cache'))).toBe(
        true
      );
    } finally {
      (globalThis as any).indexedDB = origIdb;
    }
  });

  it('falls back to Range GET when HEAD returns 405 and rejects 0-byte local archives', async () => {
    const origFetch = globalThis.fetch;
    const calls: Array<{ method: string; range?: string | null }> = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      const range =
        init?.headers && !Array.isArray(init.headers)
          ? (init.headers as Record<string, string>).Range ?? null
          : null;
      calls.push({ method, range });

      if (method === 'HEAD') {
        return new Response(null, { status: 405 });
      }
      return new Response(new Uint8Array([80, 75, 3, 4]), {
        status: 206,
        headers: { 'content-type': 'application/zip', 'content-length': '4' },
      });
    }) as typeof fetch;

    try {
      const engine = new XashClassicEngine();
      const ok = await engine.probeLocalArchive('game-assets/valve.zip', 'http://127.0.0.1:4174/');
      expect(ok).toBe(true);
      expect(calls).toEqual([
        { method: 'HEAD', range: null },
        { method: 'GET', range: 'bytes=0-3' },
      ]);

      // Empty 0-byte HEAD response must report NOT FOUND
      globalThis.fetch = (async () =>
        new Response(null, {
          status: 200,
          headers: { 'content-type': 'application/zip', 'content-length': '0' },
        })) as typeof fetch;
      expect(await engine.probeLocalArchive('game-assets/valve.zip', 'http://127.0.0.1:4174/')).toBe(
        false
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('isolates text-input typing from global F8 shortcut while allowing Escape to close drawers and strips empty/null exec commands', () => {
    // While focused in INPUT, F8 is ignored so typing is undisturbed, but Escape still closes drawers
    expect(
      resolveClassicShortcutAction('F8', 'INPUT', { isRunning: true, drawerOpen: true })
    ).toBe('ignore');
    expect(
      resolveClassicShortcutAction('Escape', 'INPUT', { isRunning: true, drawerOpen: true })
    ).toBe('close_drawer');
    expect(
      resolveClassicShortcutAction('F8', 'CANVAS', { isRunning: true, drawerOpen: false })
    ).toBe('toggle_topbar');
    expect(
      resolveClassicShortcutAction('F8', 'CANVAS', { isRunning: false, drawerOpen: false })
    ).toBe('ignore');

    const engine = new XashClassicEngine();
    const sent: string[] = [];
    (engine as unknown as { xash: { exited: boolean; Cmd_ExecuteString: (cmd: string) => void } }).xash = {
      exited: false,
      Cmd_ExecuteString: (cmd: string) => {
        sent.push(cmd);
      },
    };

    engine.exec('   ');
    engine.exec('\0');
    engine.exec('  sv_restart 1\0 ');
    expect(sent).toEqual(['sv_restart 1']);
  });

  it('deduplicates mixed-case map names, handles blocked IndexedDB open, and releases stream reader on error', async () => {
    const dummy = new Uint8Array([1, 2]);
    const files = new Map<string, Uint8Array>([
      ['cstrike/maps/DE_DUST2.BSP', dummy],
      ['cstrike/maps/de_dust2.bsp', dummy],
      ['cstrike/maps/De_Inferno.bsp', dummy],
      ['cstrike/maps/de_inferno.bsp', dummy],
    ]);
    const meta = collectMapsAndMeta(files, 'mixed-case.zip', 64);
    expect(meta.hasDust2).toBe(true);
    expect(meta.maps).toEqual(['de_dust2', 'De_Inferno']);

    const groups = groupMapsByMission(['DE_DUST2', 'de_dust2', 'CS_Italy', 'cs_italy']);
    expect(groups.map((g) => g.maps)).toEqual([['DE_DUST2'], ['CS_Italy']]);

    // Blocked IndexedDB open must return null cleanly without hanging for IDB_TIMEOUT_MS
    const origIdb = (globalThis as any).indexedDB;
    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { onblocked: null, onsuccess: null, onerror: null, onupgradeneeded: null };
        queueMicrotask(() => req.onblocked?.());
        return req;
      },
    };
    try {
      const engine = new XashClassicEngine();
      const t0 = Date.now();
      expect(await engine.loadAssetsFromCache()).toBeNull();
      expect(Date.now() - t0).toBeLessThan(1500);
    } finally {
      (globalThis as any).indexedDB = origIdb;
    }

    // Stream read failure must still release the reader lock
    const origFetch = globalThis.fetch;
    let released = false;
    globalThis.fetch = (async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/zip', 'content-length': '100' }),
      body: {
        getReader: () => ({
          read: async () => {
            throw new Error('network interrupted');
          },
          releaseLock: () => {
            released = true;
          },
        }),
      },
    })) as unknown as typeof fetch;
    try {
      const engine = new XashClassicEngine();
      await expect(
        engine.loadAssetsFromUrl('game-assets/valve.zip', 'http://127.0.0.1:4174/')
      ).rejects.toThrow(/network interrupted/);
      expect(released).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('resets probing status to idle on cache miss, clears drained stale assets on failed reboot, and rejects HTML/0-byte archive & binary responses', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const origFetch = globalThis.fetch;
    (globalThis as any).indexedDB = undefined;

    try {
      // 1. Empty/unavailable IndexedDB must emit terminal 'idle' status so launcher progress bar never sticks at 'probing'
      const engine = new XashClassicEngine();
      const stages: string[] = [];
      engine.onStatus((ev) => stages.push(ev.stage));
      expect(await engine.loadAssetsFromCache()).toBeNull();
      expect(stages[0]).toBe('probing');
      expect(stages[stages.length - 1]).toBe('idle');

      // 2. Drained this.assets (files.size === 0) that fails to rehydrate on 2nd boot must clear stale metadata
      (engine as unknown as { assets: { meta: unknown; files: Map<string, Uint8Array> } | null }).assets = {
        meta: {
          sourceName: 'valve.zip',
          fileCount: 42,
          totalBytes: 1024,
          maps: ['de_dust2'],
          hasDust2: true,
          hasCstrike: true,
          hasValve: true,
        },
        files: new Map(),
      };
      globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
      const fakeCanvas = { id: 'canvas' } as unknown as HTMLCanvasElement;
      await expect(
        engine.boot({ canvas: fakeCanvas, engineBaseUrl: 'http://127.0.0.1:4174/' })
      ).rejects.toThrow(/资产未就绪或已失效/);
      expect(engine.getLoadedAssetsMeta()).toBeNull();

      // 3. loadAssetsFromUrl must reject uppercase TEXT/HTML and content-length: 0 responses
      globalThis.fetch = (async () =>
        new Response('<html>fallback</html>', {
          status: 200,
          headers: { 'Content-Type': 'TEXT/HTML; charset=utf-8' },
        })) as typeof fetch;
      await expect(
        engine.loadAssetsFromUrl('game-assets/valve.zip', 'http://127.0.0.1:4174/')
      ).rejects.toThrow(/未找到本地资产包/);

      globalThis.fetch = (async () =>
        new Response(new Uint8Array(), {
          status: 200,
          headers: { 'content-type': 'application/zip', 'content-length': '0' },
        })) as typeof fetch;
      await expect(
        engine.loadAssetsFromUrl('game-assets/valve.zip', 'http://127.0.0.1:4174/')
      ).rejects.toThrow(/未找到本地资产包/);

      // 4. fetchBinary must reject HTML SPA fallback or empty 0-byte WASM responses
      const fetchBinary = (
        engine as unknown as { fetchBinary: (url: string, label: string) => Promise<Uint8Array> }
      ).fetchBinary.bind(engine);

      globalThis.fetch = (async () =>
        new Response('<!doctype html>', {
          status: 200,
          headers: { 'content-type': 'Text/Html' },
        })) as typeof fetch;
      await expect(fetchBinary('http://127.0.0.1:4174/xash.wasm', 'xash.wasm')).rejects.toThrow(
        /HTML/
      );

      globalThis.fetch = (async () =>
        new Response(new Uint8Array(), {
          status: 200,
          headers: { 'content-type': 'application/wasm' },
        })) as typeof fetch;
      await expect(fetchBinary('http://127.0.0.1:4174/xash.wasm', 'xash.wasm')).rejects.toThrow(
        /0 字节/
      );
    } finally {
      (globalThis as any).indexedDB = origIdb;
      globalThis.fetch = origFetch;
    }
  });

  it('releases sticky keys, exits fullscreen, survives throwing exitPointerLock, and forwards resize on classic engine bridge', () => {
    const origDoc = (globalThis as any).document;
    const origWin = (globalThis as any).window;
    const winListeners = new Map<string, Set<(ev?: any) => void>>();
    const docListeners = new Map<string, Set<(ev?: any) => void>>();
    const addMap = (m: Map<string, Set<(ev?: any) => void>>) => ({
      addEventListener: (t: string, fn: (ev?: any) => void) => {
        if (!m.has(t)) m.set(t, new Set());
        m.get(t)!.add(fn);
      },
      removeEventListener: (t: string, fn: (ev?: any) => void) => {
        m.get(t)?.delete(fn);
      },
      dispatch: (t: string, ev: any = {}) => {
        for (const fn of m.get(t) ?? []) fn(ev);
      },
    });
    const fakeWin = Object.assign(addMap(winListeners), { innerWidth: 1440, innerHeight: 900 });
    let exitedFullscreen = 0;
    const fakeDoc = Object.assign(addMap(docListeners), {
      pointerLockElement: { id: 'canvas' },
      fullscreenElement: { id: 'canvas' },
      visibilityState: 'visible',
      exitPointerLock: () => {
        throw new Error('detached frame');
      },
      exitFullscreen: async () => {
        exitedFullscreen++;
      },
    });
    (globalThis as any).window = fakeWin;
    (globalThis as any).document = fakeDoc;

    try {
      const engine = new XashClassicEngine();
      const cmds: string[] = [];
      const resized: Array<[number, number]> = [];
      let quitCalled = 0;
      const fakeCanvas = {
        id: 'canvas',
        parentElement: { clientWidth: 1024, clientHeight: 640 },
        focus: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      } as unknown as HTMLCanvasElement;

      (engine as unknown as { canvas: HTMLCanvasElement; xash: unknown }).canvas = fakeCanvas;
      (engine as unknown as { xash: unknown }).xash = {
        running: true,
        exited: false,
        Cmd_ExecuteString: (c: string) => cmds.push(c),
        quit: () => {
          quitCalled++;
        },
        em: {
          Module: {
            setCanvasSize: (w: number, h: number) => resized.push([w, h]),
          },
        },
      };

      (
        engine as unknown as { installPointerLockAndInputBridge: (c: HTMLCanvasElement) => void }
      ).installPointerLockAndInputBridge(fakeCanvas);

      // Window resize forwards CSS dimensions to Emscripten setCanvasSize
      fakeWin.dispatch('resize');
      expect(resized).toEqual([[1024, 640]]);

      // destroy() must release sticky keys, survive throwing exitPointerLock(), exit fullscreen, and quit
      expect(() => engine.destroy()).not.toThrow();
      expect(cmds.some((c) => c.includes('-forward') && c.includes('-attack'))).toBe(true);
      expect(exitedFullscreen).toBe(1);
      expect(quitCalled).toBe(1);
      expect(winListeners.get('resize')?.size ?? 0).toBe(0);
    } finally {
      (globalThis as any).document = origDoc;
      (globalThis as any).window = origWin;
    }
  });

  it('closes IDB handles on aborted transactions and cancels Range probe body stream', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const origFetch = globalThis.fetch;
    let dbClosed = 0;

    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => {},
      close: () => {
        dbClosed++;
      },
      transaction: () => {
        const tx: any = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            get: () => {
              const req: any = { onsuccess: null, onerror: null };
              queueMicrotask(() => tx.onabort?.());
              return req;
            },
            clear: () => {
              const req: any = { onsuccess: null, onerror: null };
              queueMicrotask(() => tx.onabort?.());
              return req;
            },
          }),
        };
        return tx;
      },
    };
    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    let bodyCanceled = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'HEAD') {
        return new Response(null, { status: 405 });
      }
      return {
        ok: true,
        status: 206,
        headers: new Headers({ 'content-type': 'application/zip', 'content-length': '4' }),
        body: {
          cancel: async () => {
            bodyCanceled++;
          },
        },
      } as unknown as Response;
    }) as typeof fetch;

    try {
      const engine = new XashClassicEngine();
      await engine.clearCache();
      expect(dbClosed).toBe(1);

      const ok = await engine.probeLocalArchive('game-assets/valve.zip', 'http://127.0.0.1:4174/');
      expect(ok).toBe(true);
      expect(bodyCanceled).toBe(1);
    } finally {
      (globalThis as any).indexedDB = origIdb;
      globalThis.fetch = origFetch;
    }
  });

  it('rejects control/NUL asset paths and trims blank entries in classifyMap & pickDefaultMap', () => {
    expect(normalizeGameAssetPath('cstrike/maps/de_dust2.bsp\0.txt')).toBeNull();
    expect(normalizeGameAssetPath('cstrike/maps/de_dust2\n.bsp')).toBeNull();
    expect(pickDefaultMap(['   ', '', ' cs_italy ', 'de_inferno'])).toBe('de_inferno');
    expect(pickDefaultMap(['   ', '  '])).toBe('de_dust2');
    expect(classifyMap('  de_dust2  ')).toMatchObject({ name: 'de_dust2', category: 'de' });
    expect(classifyMap('   ')).toMatchObject({ name: 'de_dust2', category: 'de' });
  });

  it('closes IDB handles on aborted cache reads and cancels boot when destroy() runs during asset rehydration', async () => {
    const origIdb = (globalThis as any).indexedDB;
    const origFetch = globalThis.fetch;
    let dbClosed = 0;

    // 1. Aborted read transaction inside readArchiveChunksFromIndexedDB must resolve fast and close db
    const fakeDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: () => {},
      close: () => {
        dbClosed++;
      },
      transaction: () => {
        const tx: any = {
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            get: () => {
              const req: any = { onsuccess: null, onerror: null };
              queueMicrotask(() => tx.onabort?.());
              return req;
            },
          }),
        };
        return tx;
      },
    };
    (globalThis as any).indexedDB = {
      open: () => {
        const req: any = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
        queueMicrotask(() => req.onsuccess?.());
        return req;
      },
    };

    try {
      const engine = new XashClassicEngine();
      const t0 = Date.now();
      expect(await engine.loadAssetsFromCache()).toBeNull();
      expect(Date.now() - t0).toBeLessThan(1500);
      expect(dbClosed).toBe(1);

      // 2. Calling destroy() while boot() is rehydrating drained assets must abort boot cleanly without throwing
      (globalThis as any).indexedDB = undefined;
      let resolveProbe!: (res: Response) => void;
      globalThis.fetch = (() =>
        new Promise<Response>((resolve) => {
          resolveProbe = resolve;
        })) as typeof fetch;

      (engine as unknown as { assets: { meta: unknown; files: Map<string, Uint8Array> } | null }).assets = {
        meta: {
          sourceName: 'valve.zip',
          byteLength: 1024,
          fileCount: 5,
          maps: ['de_dust2'],
          hasDust2: true,
          hasCstrike: true,
          hasValve: true,
          savedAt: Date.now(),
        },
        files: new Map(),
      };
      const fakeCanvas = { id: 'canvas' } as unknown as HTMLCanvasElement;
      const bootPromise = engine.boot({
        canvas: fakeCanvas,
        engineBaseUrl: 'http://127.0.0.1:4174/',
      });
      await new Promise((r) => setTimeout(r, 10));
      engine.destroy();
      resolveProbe(new Response(null, { status: 404 }));
      await expect(bootPromise).resolves.toBeUndefined();
      expect(engine.isRunning()).toBe(false);
    } finally {
      (globalThis as any).indexedDB = origIdb;
      globalThis.fetch = origFetch;
    }
  });
});
