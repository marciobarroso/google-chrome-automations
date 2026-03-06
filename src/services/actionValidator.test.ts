import { describe, it, expect } from 'vitest';
import { validate, validateChain } from './actionValidator';
import { Action, ActionType, Modifier } from '../models/types';

function makeAction(overrides: Partial<Action> & { type: ActionType }): Action {
  return { id: 'test-id', position: 0, ...overrides } as Action;
}

describe('ActionValidator - coordinate actions', () => {
  const coordTypes = [
    ActionType.MOVE_CURSOR,
    ActionType.LEFT_CLICK,
    ActionType.RIGHT_CLICK,
    ActionType.DOUBLE_CLICK,
  ] as const;

  for (const type of coordTypes) {
    describe(type, () => {
      it('accepts valid non-negative integer coordinates', () => {
        const result = validate(makeAction({ type, x: 0, y: 0 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(true);
      });

      it('rejects negative x coordinate', () => {
        const result = validate(makeAction({ type, x: -1, y: 100 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('x must be a non-negative integer');
      });

      it('rejects negative y coordinate', () => {
        const result = validate(makeAction({ type, x: 100, y: -5 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('y must be a non-negative integer');
      });

      it('rejects float x coordinate', () => {
        const result = validate(makeAction({ type, x: 1.5, y: 10 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('x must be a non-negative integer');
      });

      it('rejects float y coordinate', () => {
        const result = validate(makeAction({ type, x: 10, y: 2.7 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('y must be a non-negative integer');
      });
    });
  }
});

describe('ActionValidator - scroll actions', () => {
  for (const type of [ActionType.SCROLL_UP, ActionType.SCROLL_DOWN] as const) {
    describe(type, () => {
      it('accepts positive integer amount', () => {
        const result = validate(makeAction({ type, amount: 100 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(true);
      });

      it('rejects zero scroll amount', () => {
        const result = validate(makeAction({ type, amount: 0 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('amount must be a positive integer greater than 0');
      });

      it('rejects negative scroll amount', () => {
        const result = validate(makeAction({ type, amount: -10 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
      });

      it('rejects float scroll amount', () => {
        const result = validate(makeAction({ type, amount: 5.5 } as Partial<Action> & { type: ActionType }));
        expect(result.isValid).toBe(false);
      });
    });
  }
});

describe('ActionValidator - wait fixed', () => {
  it('accepts fixedTimeMs at lower bound (100)', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 100,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('accepts fixedTimeMs at upper bound (60000)', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 60000,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('rejects fixedTimeMs below minimum (99)', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 99,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('fixedTimeMs must be an integer between 100 and 60000');
  });

  it('rejects fixedTimeMs above maximum (60001)', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 60001,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('fixedTimeMs must be an integer between 100 and 60000');
  });

  it('rejects float fixedTimeMs', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 500.5,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
  });
});

describe('ActionValidator - wait random', () => {
  it('accepts valid min < max', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'random', randomMinSec: 1, randomMaxSec: 5,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('rejects randomMinSec >= randomMaxSec (equal)', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'random', randomMinSec: 5, randomMaxSec: 5,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('randomMinSec must be less than randomMaxSec');
  });

  it('rejects randomMinSec > randomMaxSec', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'random', randomMinSec: 10, randomMaxSec: 3,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
  });

  it('rejects randomMinSec = 0', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'random', randomMinSec: 0, randomMaxSec: 5,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('randomMinSec must be a positive number');
  });

  it('rejects negative randomMinSec', () => {
    const result = validate(makeAction({
      type: ActionType.WAIT, mode: 'random', randomMinSec: -1, randomMaxSec: 5,
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
  });
});

describe('ActionValidator - type text', () => {
  it('accepts non-empty text', () => {
    const result = validate(makeAction({
      type: ActionType.TYPE_TEXT, text: 'hello',
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('rejects empty text string', () => {
    const result = validate(makeAction({
      type: ActionType.TYPE_TEXT, text: '',
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('text must contain at least 1 character');
  });
});

describe('ActionValidator - press key', () => {
  it('accepts a supported key with no modifiers', () => {
    const result = validate(makeAction({
      type: ActionType.PRESS_KEY, key: 'Enter', modifiers: [],
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('accepts a supported key with valid modifiers', () => {
    const result = validate(makeAction({
      type: ActionType.PRESS_KEY, key: 'Tab', modifiers: ['Ctrl', 'Shift'] as Modifier[],
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(true);
  });

  it('rejects a key not in SUPPORTED_KEYS', () => {
    const result = validate(makeAction({
      type: ActionType.PRESS_KEY, key: 'InvalidKey', modifiers: [],
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors[0]).toContain('key must be one of the supported keys');
  });

  it('rejects an invalid modifier', () => {
    const result = validate(makeAction({
      type: ActionType.PRESS_KEY, key: 'Enter', modifiers: ['SuperKey' as Modifier],
    } as Partial<Action> & { type: ActionType }));
    expect(result.isValid).toBe(false);
    expect(result.errors[0]).toContain('modifiers must only contain valid values');
  });
});

describe('ActionValidator - validateChain', () => {
  it('returns results for each action in the chain', () => {
    const actions: Action[] = [
      makeAction({ type: ActionType.LEFT_CLICK, x: 10, y: 20 } as Partial<Action> & { type: ActionType }),
      makeAction({ type: ActionType.SCROLL_DOWN, amount: 0 } as Partial<Action> & { type: ActionType }),
      makeAction({ type: ActionType.TYPE_TEXT, text: 'hello' } as Partial<Action> & { type: ActionType }),
    ];
    const results = validateChain(actions);
    expect(results).toHaveLength(3);
    expect(results[0].isValid).toBe(true);
    expect(results[1].isValid).toBe(false);
    expect(results[2].isValid).toBe(true);
  });

  it('returns empty array for empty chain', () => {
    const results = validateChain([]);
    expect(results).toHaveLength(0);
  });
});
