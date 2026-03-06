import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { validate, SUPPORTED_KEYS, VALID_MODIFIERS } from './actionValidator';
import { Action, ActionType, Modifier } from '../models/types';

/**
 * Feature: chrome-task-automation, Property 8: Action parameter validation
 *
 * For any action object, the ActionValidator SHALL accept the action if and
 * only if its parameters satisfy the type-specific rules. Conversely, for any
 * action with parameters violating these rules, the validator SHALL reject it.
 *
 * Validates: Requirements 7.2, 8.2, 9.4, 10.3, 11.4, 11.5, 12.2, 13.6
 */

const arbBase = () =>
  fc.record({
    id: fc.uuidV(4),
    position: fc.nat({ max: 100 }),
  });

// --- Valid action generators ---

const arbValidCoordAction = (type: ActionType.MOVE_CURSOR | ActionType.LEFT_CLICK | ActionType.RIGHT_CLICK | ActionType.DOUBLE_CLICK) =>
  arbBase().chain((base) =>
    fc.record({
      x: fc.nat({ max: 10000 }),
      y: fc.nat({ max: 10000 }),
    }).map((coords) => ({ ...base, type, ...coords } as Action))
  );

const arbValidScrollAction = (type: ActionType.SCROLL_UP | ActionType.SCROLL_DOWN) =>
  arbBase().chain((base) =>
    fc.integer({ min: 1, max: 10000 }).map((amount) => ({ ...base, type, amount } as Action))
  );

const arbValidWaitFixed = arbBase().chain((base) =>
  fc.integer({ min: 100, max: 60000 }).map((fixedTimeMs) => ({
    ...base,
    type: ActionType.WAIT,
    mode: 'fixed' as const,
    fixedTimeMs,
  } as Action))
);

const arbValidWaitRandom = arbBase().chain((base) =>
  fc.double({ min: 0.01, max: 100, noNaN: true }).chain((minSec) =>
    fc.double({ min: minSec + 0.01, max: 200, noNaN: true }).map((maxSec) => ({
      ...base,
      type: ActionType.WAIT,
      mode: 'random' as const,
      randomMinSec: minSec,
      randomMaxSec: maxSec,
    } as Action))
  )
);

const arbValidTypeText = arbBase().chain((base) =>
  fc.string({ minLength: 1, maxLength: 200 }).map((text) => ({
    ...base,
    type: ActionType.TYPE_TEXT,
    text,
  } as Action))
);

const supportedKeysArray = [...SUPPORTED_KEYS];

const arbValidPressKey = arbBase().chain((base) =>
  fc.record({
    key: fc.constantFrom(...supportedKeysArray),
    modifiers: fc.subarray([...VALID_MODIFIERS] as Modifier[]),
  }).map((fields) => ({
    ...base,
    type: ActionType.PRESS_KEY,
    ...fields,
  } as Action))
);

const arbValidAction: fc.Arbitrary<Action> = fc.oneof(
  arbValidCoordAction(ActionType.MOVE_CURSOR),
  arbValidCoordAction(ActionType.LEFT_CLICK),
  arbValidCoordAction(ActionType.RIGHT_CLICK),
  arbValidCoordAction(ActionType.DOUBLE_CLICK),
  arbValidScrollAction(ActionType.SCROLL_UP),
  arbValidScrollAction(ActionType.SCROLL_DOWN),
  arbValidWaitFixed,
  arbValidWaitRandom,
  arbValidTypeText,
  arbValidPressKey,
);

// --- Invalid action generators ---

const arbInvalidCoordAction = (type: ActionType.MOVE_CURSOR | ActionType.LEFT_CLICK | ActionType.RIGHT_CLICK | ActionType.DOUBLE_CLICK) =>
  arbBase().chain((base) =>
    fc.oneof(
      // negative x
      fc.record({ x: fc.integer({ min: -10000, max: -1 }), y: fc.nat({ max: 10000 }) }),
      // negative y
      fc.record({ x: fc.nat({ max: 10000 }), y: fc.integer({ min: -10000, max: -1 }) }),
      // float x
      fc.record({
        x: fc.double({ min: 0.01, max: 10000, noNaN: true }).filter((n) => !Number.isInteger(n)),
        y: fc.nat({ max: 10000 }),
      }),
      // float y
      fc.record({
        x: fc.nat({ max: 10000 }),
        y: fc.double({ min: 0.01, max: 10000, noNaN: true }).filter((n) => !Number.isInteger(n)),
      }),
    ).map((coords) => ({ ...base, type, ...coords } as Action))
  );

const arbInvalidScrollAction = (type: ActionType.SCROLL_UP | ActionType.SCROLL_DOWN) =>
  arbBase().chain((base) =>
    fc.oneof(
      fc.constant(0),
      fc.integer({ min: -10000, max: -1 }),
      fc.double({ min: 0.01, max: 100, noNaN: true }).filter((n) => !Number.isInteger(n)),
    ).map((amount) => ({ ...base, type, amount } as Action))
  );

const arbInvalidWaitFixed = arbBase().chain((base) =>
  fc.oneof(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 60001, max: 120000 }),
    fc.double({ min: 100.1, max: 59999.9, noNaN: true }).filter((n) => !Number.isInteger(n)),
  ).map((fixedTimeMs) => ({
    ...base,
    type: ActionType.WAIT,
    mode: 'fixed' as const,
    fixedTimeMs,
  } as Action))
);

const arbInvalidWaitRandom = arbBase().chain((base) =>
  fc.oneof(
    // min >= max
    fc.double({ min: 1, max: 100, noNaN: true }).map((v) => ({
      randomMinSec: v,
      randomMaxSec: v,
    })),
    // min is negative or zero
    fc.record({
      randomMinSec: fc.double({ min: -100, max: 0, noNaN: true }),
      randomMaxSec: fc.double({ min: 1, max: 200, noNaN: true }),
    }),
    // max is negative or zero
    fc.record({
      randomMinSec: fc.double({ min: 0.01, max: 50, noNaN: true }),
      randomMaxSec: fc.double({ min: -100, max: 0, noNaN: true }),
    }),
  ).map((fields) => ({
    ...base,
    type: ActionType.WAIT,
    mode: 'random' as const,
    ...fields,
  } as Action))
);

const arbInvalidTypeText = arbBase().map((base) => ({
  ...base,
  type: ActionType.TYPE_TEXT,
  text: '',
} as Action));

const arbInvalidPressKey = arbBase().chain((base) =>
  fc.oneof(
    // invalid key
    fc.string({ minLength: 1, maxLength: 20 })
      .filter((k) => !SUPPORTED_KEYS.has(k))
      .map((key) => ({
        ...base,
        type: ActionType.PRESS_KEY,
        key,
        modifiers: [] as Modifier[],
      } as Action)),
    // invalid modifier
    fc.record({
      key: fc.constantFrom(...supportedKeysArray),
      modifiers: fc.array(
        fc.string({ minLength: 1, maxLength: 10 }).filter((m) => !(VALID_MODIFIERS as string[]).includes(m)),
        { minLength: 1, maxLength: 3 },
      ),
    }).map((fields) => ({
      ...base,
      type: ActionType.PRESS_KEY,
      key: fields.key,
      modifiers: fields.modifiers as Modifier[],
    } as Action)),
  )
);

const arbInvalidAction: fc.Arbitrary<Action> = fc.oneof(
  arbInvalidCoordAction(ActionType.MOVE_CURSOR),
  arbInvalidCoordAction(ActionType.LEFT_CLICK),
  arbInvalidCoordAction(ActionType.RIGHT_CLICK),
  arbInvalidCoordAction(ActionType.DOUBLE_CLICK),
  arbInvalidScrollAction(ActionType.SCROLL_UP),
  arbInvalidScrollAction(ActionType.SCROLL_DOWN),
  arbInvalidWaitFixed,
  arbInvalidWaitRandom,
  arbInvalidTypeText,
  arbInvalidPressKey,
);

describe('Property 8: Action parameter validation', () => {
  it('accepts any action with valid parameters', () => {
    fc.assert(
      fc.property(arbValidAction, (action) => {
        const result = validate(action);
        expect(result.isValid).toBe(true);
        expect(result.errors).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });

  it('rejects any action with invalid parameters', () => {
    fc.assert(
      fc.property(arbInvalidAction, (action) => {
        const result = validate(action);
        expect(result.isValid).toBe(false);
        expect(result.errors.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 },
    );
  });
});
