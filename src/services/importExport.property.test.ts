import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import { exportMacro, importMacro } from './storageService';
import { ActionType, Macro, Action, LoopConfig, Modifier } from '../models/types';

// Mock crypto.randomUUID for predictable test behavior
let uuidCounter = 0;
vi.stubGlobal('crypto', {
  randomUUID: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`,
});

// Mock chrome.storage.sync (importMacro doesn't use it, but module may reference it)
vi.stubGlobal('chrome', {
  storage: {
    sync: {
      get: vi.fn(async () => ({})),
      set: vi.fn(async () => {}),
      remove: vi.fn(async () => {}),
      getBytesInUse: vi.fn(async () => 0),
    },
    onChanged: { addListener: vi.fn() },
  },
});

beforeEach(() => {
  uuidCounter = 0;
});

// --- Arbitraries (reused from macroSerializer property test) ---

const arbModifiers: fc.Arbitrary<Modifier[]> = fc.subarray(
  ['Ctrl', 'Shift', 'Alt', 'Meta'] as Modifier[],
);

const SUPPORTED_KEYS = [
  'Enter', 'Escape', 'Tab', 'Backspace', 'Delete',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6',
  'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
];

const arbAction: fc.Arbitrary<Action> = fc.oneof(
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.MOVE_CURSOR),
    position: fc.nat({ max: 100 }),
    x: fc.nat({ max: 10000 }),
    y: fc.nat({ max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.LEFT_CLICK),
    position: fc.nat({ max: 100 }),
    x: fc.nat({ max: 10000 }),
    y: fc.nat({ max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.RIGHT_CLICK),
    position: fc.nat({ max: 100 }),
    x: fc.nat({ max: 10000 }),
    y: fc.nat({ max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.DOUBLE_CLICK),
    position: fc.nat({ max: 100 }),
    x: fc.nat({ max: 10000 }),
    y: fc.nat({ max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.SCROLL_UP),
    position: fc.nat({ max: 100 }),
    amount: fc.integer({ min: 1, max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.SCROLL_DOWN),
    position: fc.nat({ max: 100 }),
    amount: fc.integer({ min: 1, max: 10000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.WAIT),
    position: fc.nat({ max: 100 }),
    mode: fc.constant('fixed' as const),
    fixedTimeMs: fc.integer({ min: 100, max: 60000 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.WAIT),
    position: fc.nat({ max: 100 }),
    mode: fc.constant('random' as const),
    randomMinSec: fc.integer({ min: 1, max: 30 }),
    randomMaxSec: fc.integer({ min: 31, max: 60 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.TYPE_TEXT),
    position: fc.nat({ max: 100 }),
    text: fc.string({ minLength: 1, maxLength: 200 }),
  }),
  fc.record({
    id: fc.uuidV(4),
    type: fc.constant(ActionType.PRESS_KEY),
    position: fc.nat({ max: 100 }),
    key: fc.constantFrom(...SUPPORTED_KEYS),
    modifiers: arbModifiers,
  }),
);

const arbLoopConfig: fc.Arbitrary<LoopConfig> = fc.oneof(
  fc.constant({ mode: 'once' as const }),
  fc.record({
    mode: fc.constant('n_times' as const),
    count: fc.integer({ min: 1, max: 1000 }),
  }),
  fc.constant({ mode: 'indefinite' as const }),
);

const arbProtocol = fc.constantFrom('http', 'https');
const arbDomain = fc.domain();
const arbPath = fc.webPath();

const arbUrl = fc.tuple(arbProtocol, arbDomain, arbPath).map(
  ([proto, host, path]) => `${proto}://${host}${path}`,
);

const arbMacro: fc.Arbitrary<Macro> = fc.record({
  id: fc.uuidV(4),
  name: fc.string({ minLength: 1, maxLength: 100 }),
  targetUrl: arbUrl,
  siteDomain: fc.constant('placeholder'),
  siteIcon: fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'),
  actions: fc.array(arbAction, { minLength: 0, maxLength: 20 }),
  loopConfig: arbLoopConfig,
  createdAt: fc.nat(),
  updatedAt: fc.nat(),
}).map((rec) => ({
  ...rec,
  siteDomain: new URL(rec.targetUrl).hostname,
}));

/**
 * Feature: chrome-task-automation, Property 10: Import/export round-trip
 *
 * For any valid Macro object, exporting it to JSON and then importing the
 * resulting JSON SHALL produce a macro with equivalent name, targetUrl,
 * siteDomain, siteIcon, actions, and loopConfig. The id, createdAt, and
 * updatedAt fields may differ since import generates new values for these.
 *
 * **Validates: Requirements 14.1, 14.3**
 */
describe('Property 10: Import/export round-trip', () => {
  it('export then import preserves name, targetUrl, siteDomain, siteIcon, actions, and loopConfig', () => {
    fc.assert(
      fc.property(arbMacro, (macro) => {
        const json = exportMacro(macro);
        const imported = importMacro(json);

        expect(imported.name).toBe(macro.name);
        expect(imported.targetUrl).toBe(macro.targetUrl);
        expect(imported.siteDomain).toBe(macro.siteDomain);
        expect(imported.siteIcon).toBe(macro.siteIcon);
        expect(imported.actions).toEqual(macro.actions);
        expect(imported.loopConfig).toEqual(macro.loopConfig);

        // id, createdAt, updatedAt may differ
        expect(imported.id).toBeDefined();
        expect(imported.createdAt).toBeDefined();
        expect(imported.updatedAt).toBeDefined();
      }),
      { numRuns: 100 },
    );
  });
});
