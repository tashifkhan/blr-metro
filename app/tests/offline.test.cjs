const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function transpile(path) {
  const source = fs.readFileSync(path, 'utf8');
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
}

/**
 * The web store and the catalog cache, running against an in-memory
 * localStorage. Native uses the same catalog cache over SQLite, so the
 * fallback rules checked here are the rules both platforms share.
 */
function loadCache() {
  const storage = new Map();
  const listeners = [];
  const sandbox = {
    window: {
      addEventListener: (type, listener) => listeners.push({ type, listener }),
      localStorage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
      },
    },
  };

  function require(name) {
    if (name === './webStore') return evaluate('src/storage/webStore.ts');
    if (name === './offlineStore') return evaluate('src/storage/offlineStore.web.ts');
    throw new Error(`unexpected import ${name}`);
  }

  function evaluate(path) {
    const exports = {};
    vm.runInNewContext(transpile(path), { exports, require, ...sandbox });
    return exports;
  }

  return {
    cache: evaluate('src/storage/catalogCache.ts').catalogCache,
    // The store reads `window` from this sandbox, not from the test.
    window: sandbox.window,
    /** What a browser does here when another tab writes to storage. */
    otherTabSaves(key, document) {
      storage.set(key, JSON.stringify(document));
      for (const { type, listener } of listeners) if (type === 'storage') listener({ key });
    },
  };
}

function same(actual, expected) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected));
}

test('a failed catalog read returns the stored copy and says so', async () => {
  const { cache } = loadCache();

  const live = await cache.lines(async () => [{ line_code: 'RED' }]);
  assert.equal(live.fromCache, false);
  assert.equal(live.data[0].line_code, 'RED');

  const stored = await cache.lines(async () => {
    throw new Error('offline');
  });
  assert.equal(stored.fromCache, true);
  assert.equal(stored.data[0].line_code, 'RED');
  assert.equal(stored.savedAt, live.savedAt);
});

test('a live response replaces the stored copy', async () => {
  const { cache } = loadCache();
  await cache.notifications(async () => [{ id: 1 }]);

  const fresh = await cache.notifications(async () => [{ id: 2 }]);
  assert.equal(fresh.fromCache, false);
  assert.equal(fresh.data[0].id, 2);

  const stored = await cache.notifications(async () => {
    throw new Error('offline');
  });
  same(stored.data, [{ id: 2 }]);
});

test('a catalog that was never fetched still fails when the network does', async () => {
  const { cache } = loadCache();

  await assert.rejects(
    cache.stationDetail('KB', async () => {
      throw new Error('offline');
    }),
    { message: 'offline' },
  );
});

test('after a failed refresh the newest answer stays, marked as a saved copy', async () => {
  const { cache } = loadCache();
  const offline = async () => {
    throw new Error('offline');
  };
  const stored = await cache.lines(async () => ['stored']);

  // The answer on screen is newer: its copy could not be written. However many
  // refreshes fail, the older one in storage must not take its place.
  const shown = { data: ['on screen'], savedAt: stored.savedAt + 1, fromCache: false };
  const once = await cache.lines(offline, shown);
  same(once, { data: ['on screen'], savedAt: shown.savedAt, fromCache: true });
  same(await cache.lines(offline, once), once);

  // Another screen fetched a newer one since.
  const older = await cache.lines(offline, { data: ['on screen'], savedAt: 123, fromCache: false });
  same(older, { ...stored, fromCache: true });
});

test('queries run without a connection, so they can answer from storage', async () => {
  const query = require('@tanstack/react-query');
  const exports = {};
  vm.runInNewContext(transpile('src/api/queryClient.ts'), { exports, require: () => query });
  query.onlineManager.setOnline(false);
  const observer = new query.QueryObserver(exports.queryClient, {
    queryKey: ['stations-cache'],
    queryFn: async () => ['KGWA'],
  });
  try {
    const data = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`still ${observer.getCurrentResult().fetchStatus}`)), 500);
      observer.subscribe((result) => {
        if (!result.data) return;
        clearTimeout(timer);
        resolve(result.data);
      });
    });
    same(data, ['KGWA']);
  } finally {
    observer.destroy();
    exports.queryClient.clear();
    query.onlineManager.setOnline(true);
  }
});

test('copies stored by earlier versions still load', async () => {
  // The dmrc ids come from the Delhi fork. Changing one would strand what
  // people already have on their phones.
  const { cache, window } = loadCache();
  const document = JSON.stringify({ payload: ['stored'], savedAt: 5 });
  for (const key of [
    'lines:dmrc',
    'notifications:dmrc',
    'line-stations:dmrc:PL',
    'station:dmrc:KGWA',
    'map:schematic:dmrc',
  ]) {
    window.localStorage.setItem(`dmrc:offline:${key}`, document);
  }

  for (const read of [
    cache.readLines(),
    cache.readNotifications(),
    cache.readStationsByLine('pl'),
    cache.readStationDetail(' kgwa '),
    cache.readMap('schematic'),
  ]) {
    same((await read).payload, ['stored']);
  }
});

test('a plan saved by an earlier version opens offline', () => {
  const exports = {};
  vm.runInNewContext(transpile('src/storage/storedJourney.ts'), { exports });
  assert.equal(
    exports.journeyKey('kgwa', ' WHTM', 'least-distance'),
    'dmrc:KGWA_WHTM_least-distance',
  );

  // What 1.2.2 wrote, trimmed. BMRCL publishes no times, so `total_time` is
  // null; requiring it kept every saved plan from loading.
  const plan = {
    source: 'dmrc',
    networks: ['dmrc'],
    strategy: 'least-distance',
    origin: { name: 'Majestic', code: 'KGWA', slug: null },
    destination: { name: 'Whitefield', code: 'WHTM', slug: null },
    station_count: 22,
    total_time: null,
    fare: { normal: 60, bmrc: { zone: 'Z9', token: 60, smart_card_peak: 57, smart_card_off_peak: 54, group_ticket: 51 } },
    legs: [],
    interchanges: [],
    bookings: [],
  };
  assert.equal(exports.isPlannedJourney(plan), true);
  assert.equal(exports.isPlannedJourney({ ...plan, fare: { normal: 60 } }), false);
  assert.equal(exports.isPlannedJourney(null), false);
});

test('a failed write does not turn a good response into an error', async () => {
  const { cache, window: sandboxWindow } = loadCache();
  const original = sandboxWindow.localStorage.setItem;
  sandboxWindow.localStorage.setItem = () => {
    throw new Error('full');
  };

  try {
    const result = await cache.lines(async () => ['delhi']);
    same(result.data, ['delhi']);
    assert.equal(result.fromCache, false);
  } finally {
    sandboxWindow.localStorage.setItem = original;
  }
});

function loadExports(path) {
  const exports = {};
  vm.runInNewContext(transpile(path), { exports, require: () => ({}) });
  return exports;
}

test('a journey shows before its copy is written, and a failed write is no error', async () => {
  const exports = {};
  const plan = { strategy: 'least-distance' };
  let finishWrite;
  let saved = 0;
  let down = false;
  const mocks = {
    '../storage/catalogCache': { savedCopy: loadExports('src/storage/catalogCache.ts').savedCopy },
    '../storage/stationSearchCacheRepository': {},
    '../storage/popularRoutesRepository': {
      popularRoutesRepository: {
        savePlannedJourney: () => new Promise((resolve, reject) => { finishWrite = { resolve, reject }; }),
        getPlannedJourney: async () => ({ plan: 'an older plan', savedAt: 1 }),
      },
    },
    './bmrcApi': {
      bmrcApi: {
        planJourney: async () => {
          if (down) throw new Error('offline');
          return plan;
        },
      },
    },
  };
  vm.runInNewContext(transpile('src/services/dmrcService.ts'), { exports, require: (name) => mocks[name] });
  const service = new exports.DmrcService({});
  const request = { fromStationCode: 'KGWA', toStationCode: 'WHTM', strategy: 'least-distance' };

  const first = await service.planJourneyWithLocalCache(request, undefined, () => saved++);
  assert.equal(first.data, plan);
  assert.equal(first.fromCache, false);
  assert.equal(saved, 0);
  finishWrite.resolve();
  await new Promise(setImmediate);
  assert.equal(saved, 1);

  const second = await service.planJourneyWithLocalCache(request, undefined, () => saved++);
  finishWrite.reject(new Error('disk full'));
  await new Promise(setImmediate);
  assert.equal(second.fromCache, false);
  assert.equal(saved, 1);

  // Planning it again fails: the plan stays, dated when it was fetched.
  down = true;
  const kept = await service.planJourneyWithLocalCache(request, { ...first, savedAt: 123 }, () => saved++);
  assert.equal(kept.data, plan);
  assert.equal(kept.fromCache, true);
  assert.equal(kept.savedAt, 123);
  const again = await service.planJourneyWithLocalCache(request, kept, () => saved++);
  assert.equal(again.data, plan, 'an older plan on disk replaced it');
});

test('a newer copy saved by another tab wins over the one this tab remembers', async () => {
  const { cache, otherTabSaves } = loadCache();
  const mine = await cache.notifications(async () => [{ id: 1 }]);
  otherTabSaves('dmrc:offline:notifications:dmrc', { payload: [{ id: 2 }], savedAt: mine.savedAt + 1000 });
  const after = await cache.notifications(async () => {
    throw new Error('offline');
  }, mine);
  same(after.data, [{ id: 2 }]);
  assert.equal(after.fromCache, true);
});

/** The journey hook over the real React Query, without React. */
function planObserver() {
  const query = require('@tanstack/react-query');
  const pending = [];
  let options;
  const load = (path, modules) => {
    const exports = {};
    vm.runInNewContext(transpile(path), {
      exports,
      require: (name) => {
        const found = Object.keys(modules).find((key) => name.endsWith(key));
        return found ? modules[found] : {};
      },
    });
    return exports;
  };
  const hooks = load('src/hooks/useDmrcQueries.ts', {
    '@tanstack/react-query': { ...query, useQuery: (value) => { options = value; return {}; } },
    queryKeys: load('src/hooks/queryKeys.ts', {}),
    DIContext: { useDI: () => ({ dmrcService: { planJourneyWithLocalCache: () => new Promise((resolve) => pending.push(resolve)) } }) },
    withFields: { withFields: (result, fields) => ({ ...result, ...fields }) },
  });
  const client = new query.QueryClient();
  const optionsFor = (from, to, strategy) => {
    hooks.useJourneyPlanCachedQuery(from, to, strategy);
    return options;
  };
  const observer = new query.QueryObserver(client, optionsFor('WHTM', 'KGWA', 'least-distance'));
  const stop = observer.subscribe(() => {});
  return {
    show: (...trip) => observer.setOptions(optionsFor(...trip)),
    result: () => observer.getCurrentResult(),
    async answer(plan) {
      pending.shift()(plan);
      await new Promise((resolve) => setTimeout(resolve, 5));
    },
    close() {
      stop();
      client.clear();
    },
  };
}

test("another trip's saved fare never stays on screen under this trip's stations", async () => {
  const plan = planObserver();
  try {
    await plan.answer({ data: { fare: 77 }, savedAt: 1, fromCache: true });
    assert.equal(plan.result().data.data.fare, 77);

    plan.show('WHTM', 'KGWA', 'minimum-interchange');
    assert.equal(plan.result().data.data.fare, 77, 'changing the strategy blanked the screen');
    assert.equal(plan.result().data.fromCache, true, 'the kept plan lost its saved-copy mark');

    plan.show('KGWA', 'WHTM', 'minimum-interchange');
    assert.equal(plan.result().data, undefined);
  } finally {
    plan.close();
  }
});

test('a saved plan keeps its note while the other strategy loads', () => {
  const screen = fs.readFileSync('src/screens/JourneyResultsScreen.tsx', 'utf8');
  assert.match(screen, /\{savedAt !== null \? <OfflineNote/);
});
