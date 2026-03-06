import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { serialize, deserialize, prettyPrint } from './macroSerializer';
import { ActionType, Macro, Action, LoopConfig, Modifier } from '../models/types';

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
  siteIcon: fc.oneof(
    fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'),
    fc.webUrl().map(u => `https://www.google.com/s2/favicons?domain=${new URL(u).hostname}&sz=32`),
  ),
  actions: fc.array(arbAction, { minLength: 0, maxLength: 20 }),
  loopConfig: arbLoopConfig,
  createdAt: fc.nat(),
  updatedAt: fc.nat(),
}).map((rec) => ({
  ...rec,
  siteDomain: new URL(rec.targetUrl).hostname,
}));

/**
 * Feature: chrome-task-automation, Property 1: Serialization round-trip
 *
 * For any valid Macro object, serializing it to JSON and then deserializing
 * the resulting JSON back into a Macro object SHALL produce an object
 * equivalent to the original. That is, deserialize(serialize(macro)) is
 * deeply equal to macro for all valid macros.
 *
 * Validates: Requirements 15.1, 15.2, 15.3
 */
describe('Property 1: Serialization round-trip', () => {
  it('deserialize(serialize(macro)) is deeply equal to macro for all valid macros', () => {
    fc.assert(
      fc.property(arbMacro, (macro) => {
        const json = serialize(macro);
        const restored = deserialize(json);
        expect(restored).toEqual(macro);
      }),
      { numRuns: 100 },
    );
  });
});

/**
 * Feature: chrome-task-automation, Property 2: Pretty-print produces parseable JSON
 *
 * For any valid Macro object, the output of prettyPrint(macro) SHALL be valid
 * JSON that can be parsed by JSON.parse without error, and the parsed result
 * SHALL contain all fields of the original macro.
 *
 * Validates: Requirements 15.4
 */
describe('Property 2: Pretty-print produces parseable JSON', () => {
  it('prettyPrint(macro) produces valid JSON containing all fields of the original macro', () => {
    fc.assert(
      fc.property(arbMacro, (macro) => {
        const pretty = prettyPrint(macro);

        // Must be valid JSON
        const parsed = JSON.parse(pretty);

        // Parsed result must contain all fields of the original macro
        expect(parsed.id).toBe(macro.id);
        expect(parsed.name).toBe(macro.name);
        expect(parsed.targetUrl).toBe(macro.targetUrl);
        expect(parsed.siteDomain).toBe(macro.siteDomain);
        expect(parsed.siteIcon).toBe(macro.siteIcon);
        expect(parsed.actions).toEqual(macro.actions);
        expect(parsed.loopConfig).toEqual(macro.loopConfig);
        expect(parsed.createdAt).toBe(macro.createdAt);
        expect(parsed.updatedAt).toBe(macro.updatedAt);
      }),
      { numRuns: 100 },
    );
  });
});


// Feature: ui-polish-favicon-lucide, Property 5: Serialization round-trip preserves siteIcon with favicon URLs
/**
 * Property 5: Serialization round-trip preserves siteIcon with favicon URLs
 *
 * For any valid Macro object where siteIcon is either a legacy key or a favicon
 * URL string, deserialize(serialize(macro)).siteIcon should be strictly equal
 * to the original macro.siteIcon.
 *
 * Validates: Requirements 6.4
 */
describe('Property 5: Serialization round-trip preserves siteIcon with favicon URLs', () => {
  it('deserialize(serialize(macro)).siteIcon === macro.siteIcon for both legacy keys and favicon URLs', () => {
    fc.assert(
      fc.property(arbMacro, (macro) => {
        const json = serialize(macro);
        const restored = deserialize(json);
        expect(restored.siteIcon).toBe(macro.siteIcon);
      }),
      { numRuns: 100 },
    );
  });
});
