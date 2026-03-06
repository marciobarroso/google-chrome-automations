import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { appendAction, reorderAction, removeAction } from './actionChain';
import { ActionType, Action, Modifier } from '../models/types';

// --- Arbitraries (reuse arbAction pattern from macroSerializer tests) ---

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

/** Generate a chain of actions with correct sequential positions */
function arbChain(minLength: number, maxLength: number): fc.Arbitrary<Action[]> {
  return fc.array(arbAction, { minLength, maxLength }).map((actions) =>
    actions.map((a, i) => ({ ...a, position: i })),
  );
}

/**
 * Feature: chrome-task-automation, Property 5: Action chain append
 *
 * For any action chain of length N and any new valid action, adding the action
 * to the chain SHALL result in a chain of length N+1 where the new action is
 * at position N (0-indexed) and all previous actions retain their original
 * order and positions.
 *
 * **Validates: Requirements 4.2**
 */
describe('Property 5: Action chain append', () => {
  it('appending an action produces a chain of length N+1 with the new action at position N', () => {
    fc.assert(
      fc.property(arbChain(0, 50), arbAction, (chain, newAction) => {
        const N = chain.length;
        const result = appendAction(chain, newAction);

        // Length is N+1
        expect(result).toHaveLength(N + 1);

        // New action is at position N (last element)
        expect(result[N].id).toBe(newAction.id);
        expect(result[N].position).toBe(N);

        // All previous actions retain their original order and ids
        for (let k = 0; k < N; k++) {
          expect(result[k].id).toBe(chain[k].id);
          expect(result[k].position).toBe(k);
        }
      }),
      { numRuns: 100 },
    );
  });
});

/**
 * Feature: chrome-task-automation, Property 6: Action chain reorder preserves elements
 *
 * For any action chain and any valid reorder operation (moving action from
 * index i to index j), the resulting chain SHALL contain exactly the same set
 * of actions as the original, and the position field of each action SHALL be
 * reindexed sequentially from 0.
 *
 * **Validates: Requirements 4.3**
 */
describe('Property 6: Action chain reorder preserves elements', () => {
  it('reordering preserves the same set of actions and reindexes positions from 0', () => {
    fc.assert(
      fc.property(
        arbChain(1, 20).chain((chain) => {
          const len = chain.length;
          return fc.tuple(
            fc.constant(chain),
            fc.integer({ min: 0, max: len - 1 }),
            fc.integer({ min: 0, max: len - 1 }),
          );
        }),
        ([chain, fromIndex, toIndex]) => {
          const result = reorderAction(chain, fromIndex, toIndex);

          // Same length
          expect(result).toHaveLength(chain.length);

          // Same set of action ids (sorted for comparison)
          const originalIds = chain.map((a) => a.id).sort();
          const resultIds = result.map((a) => a.id).sort();
          expect(resultIds).toEqual(originalIds);

          // Positions are reindexed sequentially from 0
          for (let k = 0; k < result.length; k++) {
            expect(result[k].position).toBe(k);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

/**
 * Feature: chrome-task-automation, Property 7: Action chain removal and reindexing
 *
 * For any action chain of length N and any valid index i (0 ≤ i < N),
 * removing the action at index i SHALL result in a chain of length N-1 where
 * all remaining actions have their position fields reindexed sequentially
 * from 0, preserving relative order.
 *
 * **Validates: Requirements 4.5**
 */
describe('Property 7: Action chain removal and reindexing', () => {
  it('removing an action at index i produces a chain of length N-1 with reindexed positions preserving order', () => {
    fc.assert(
      fc.property(
        arbChain(1, 20).chain((chain) => {
          return fc.tuple(
            fc.constant(chain),
            fc.integer({ min: 0, max: chain.length - 1 }),
          );
        }),
        ([chain, removeIndex]) => {
          const N = chain.length;
          const removedId = chain[removeIndex].id;
          const result = removeAction(chain, removeIndex);

          // Length is N-1
          expect(result).toHaveLength(N - 1);

          // Removed action is not in the result
          expect(result.every((a) => a.id !== removedId)).toBe(true);

          // Positions are reindexed sequentially from 0
          for (let k = 0; k < result.length; k++) {
            expect(result[k].position).toBe(k);
          }

          // Relative order is preserved: remaining ids match original order minus removed
          const expectedIds = chain.filter((_, i) => i !== removeIndex).map((a) => a.id);
          const resultIds = result.map((a) => a.id);
          expect(resultIds).toEqual(expectedIds);
        },
      ),
      { numRuns: 100 },
    );
  });
});
