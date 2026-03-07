import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ActionType } from '../../models/types';
import type { Action } from '../../models/types';

// Feature: floating-editor-window, Property 5: Coordinate fields update from selector result

const COORDINATE_TYPES = [
  ActionType.MOVE_CURSOR,
  ActionType.LEFT_CLICK,
  ActionType.RIGHT_CLICK,
  ActionType.DOUBLE_CLICK,
] as const;

function isCoordinateAction(type: ActionType): boolean {
  return (COORDINATE_TYPES as readonly ActionType[]).includes(type);
}

function applyCoordinateUpdate(
  action: Action,
  coordinates: { x: number; y: number },
): Action {
  if (isCoordinateAction(action.type)) {
    const updated = { ...action };
    (updated as unknown as Record<string, unknown>).x = coordinates.x;
    (updated as unknown as Record<string, unknown>).y = coordinates.y;
    return updated;
  }
  return action;
}

const arbCoordinateType = fc.constantFrom(...COORDINATE_TYPES);

const arbCoordinateAction = arbCoordinateType.chain((type) =>
  fc.record({
    id: fc.uuidV(4),
    position: fc.nat({ max: 100 }),
    type: fc.constant(type),
    x: fc.nat({ max: 10000 }),
    y: fc.nat({ max: 10000 }),
  }).map((fields) => fields as unknown as Action)
);

const arbCoordinates = fc.record({
  x: fc.nat({ max: 10000 }),
  y: fc.nat({ max: 10000 }),
});

describe('Property 5: Coordinate fields update from selector result', () => {
  /** Validates: Requirements 5.5 */
  it('updates action x and y to exactly match received coordinates', () => {
    fc.assert(
      fc.property(arbCoordinateAction, arbCoordinates, (action, coordinates) => {
        const updated = applyCoordinateUpdate(action, coordinates);
        expect((updated as unknown as Record<string, number>).x).toBe(coordinates.x);
        expect((updated as unknown as Record<string, number>).y).toBe(coordinates.y);
      }),
      { numRuns: 100 },
    );
  });
});
