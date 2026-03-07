import { describe, it, expect, vi, beforeEach } from 'vitest';
import fc from 'fast-check';
import { ActionType, Macro, Action, LoopConfig, Modifier } from '../../models/types';

// Feature: floating-editor-window, Property 2: Macro save/load round trip

// In-memory storage mock
let store: Record<string, unknown> = {};

vi.stubGlobal('chrome', {
  storage: {
    sync: {
      get: vi.fn((keys: string | string[]) => {
        const result: Record<string, unknown> = {};
        const keyArr = Array.isArray(keys) ? keys : [keys];
        for (const k of keyArr) {
          if (store[k] !== undefined) result[k] = store[k];
        }
        return Promise.resolve(result);
      }),
      set: vi.fn((items: Record<string, unknown>) => {
        Object.assign(store, items);
        return Promise.resolve();
      }),
      remove: vi.fn((key: string) => {
        delete store[key];
        return Promise.resolve();
      }),
      getBytesInUse: vi.fn(() => Promise.resolve(0)),
    },
    onChanged: { addListener: vi.fn() },
  },
});

vi.stubGlobal('crypto', {
  randomUUID: () => fc.sample(fc.uuidV(4), 1)[0],
});

import { saveMacro, getMacro } from '../../services/storageService';

// --- Arbitraries ---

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
    type: fc.constant(ActionType.SCROLL_UP),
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

const arbMacro: fc.Arbitrary<Macro> = fc.record({
  id: fc.uuidV(4),
  name: fc.string({ minLength: 1, maxLength: 100 }),
  targetUrl: fc.tuple(
    fc.constantFrom('http', 'https'),
    fc.domain(),
    fc.webPath(),
  ).map(([proto, host, path]) => `${proto}://${host}${path}`),
  siteDomain: fc.domain(),
  siteIcon: fc.constantFrom('globe', 'https://www.google.com/s2/favicons?domain=example.com&sz=32'),
  actions: fc.array(arbAction, { minLength: 0, maxLength: 5 }),
  loopConfig: arbLoopConfig,
  createdAt: fc.nat(),
  updatedAt: fc.nat(),
});

describe('Property 2: Macro save/load round trip', () => {
  beforeEach(() => {
    store = {};
  });

  /** Validates: Requirements 3.3, 4.1 */
  it('saving and loading a macro preserves name, targetUrl, actions, and loopConfig', async () => {
    await fc.assert(
      fc.asyncProperty(arbMacro, async (macro) => {
        store = {};
        await saveMacro(macro);
        const loaded = await getMacro(macro.id);

        expect(loaded).not.toBeNull();
        expect(loaded!.name).toBe(macro.name);
        expect(loaded!.targetUrl).toBe(macro.targetUrl);
        expect(loaded!.actions).toEqual(macro.actions);
        expect(loaded!.loopConfig).toEqual(macro.loopConfig);
      }),
      { numRuns: 100 },
    );
  });
});
