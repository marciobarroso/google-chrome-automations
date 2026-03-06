import { describe, it, expect } from 'vitest';
import { appendAction, reorderAction, removeAction, reindex } from './actionChain';
import { Action, ActionType } from '../models/types';

function makeAction(position: number, id?: string): Action {
  return {
    id: id ?? `action-${position}`,
    type: ActionType.LEFT_CLICK,
    position,
    x: 10,
    y: 20,
  };
}

describe('reindex', () => {
  it('sets positions sequentially from 0', () => {
    const chain: Action[] = [makeAction(5, 'a'), makeAction(9, 'b'), makeAction(2, 'c')];
    const result = reindex(chain);
    expect(result.map((a) => a.position)).toEqual([0, 1, 2]);
  });

  it('returns a new array without mutating the original', () => {
    const chain: Action[] = [makeAction(3, 'a')];
    const result = reindex(chain);
    expect(result).not.toBe(chain);
    expect(chain[0].position).toBe(3);
  });

  it('handles empty chain', () => {
    expect(reindex([])).toEqual([]);
  });
});

describe('appendAction', () => {
  it('appends action to empty chain at position 0', () => {
    const action = makeAction(99, 'new');
    const result = appendAction([], action);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('new');
    expect(result[0].position).toBe(0);
  });

  it('appends action to end and reindexes', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    const newAction = makeAction(99, 'c');
    const result = appendAction(chain, newAction);
    expect(result).toHaveLength(3);
    expect(result[2].id).toBe('c');
    expect(result[2].position).toBe(2);
    expect(result.map((a) => a.position)).toEqual([0, 1, 2]);
  });

  it('preserves order of existing actions', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    const result = appendAction(chain, makeAction(0, 'c'));
    expect(result.map((a) => a.id)).toEqual(['a', 'b', 'c']);
  });

  it('does not mutate the original chain', () => {
    const chain: Action[] = [makeAction(0, 'a')];
    appendAction(chain, makeAction(0, 'b'));
    expect(chain).toHaveLength(1);
  });
});

describe('reorderAction', () => {
  it('moves action forward and reindexes', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b'), makeAction(2, 'c')];
    const result = reorderAction(chain, 0, 2);
    expect(result.map((a) => a.id)).toEqual(['b', 'c', 'a']);
    expect(result.map((a) => a.position)).toEqual([0, 1, 2]);
  });

  it('moves action backward and reindexes', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b'), makeAction(2, 'c')];
    const result = reorderAction(chain, 2, 0);
    expect(result.map((a) => a.id)).toEqual(['c', 'a', 'b']);
    expect(result.map((a) => a.position)).toEqual([0, 1, 2]);
  });

  it('no-op when fromIndex equals toIndex', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    const result = reorderAction(chain, 1, 1);
    expect(result.map((a) => a.id)).toEqual(['a', 'b']);
    expect(result.map((a) => a.position)).toEqual([0, 1]);
  });

  it('does not mutate the original chain', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    reorderAction(chain, 0, 1);
    expect(chain.map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('removeAction', () => {
  it('removes action at index and reindexes', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b'), makeAction(2, 'c')];
    const result = removeAction(chain, 1);
    expect(result).toHaveLength(2);
    expect(result.map((a) => a.id)).toEqual(['a', 'c']);
    expect(result.map((a) => a.position)).toEqual([0, 1]);
  });

  it('removes first action', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    const result = removeAction(chain, 0);
    expect(result.map((a) => a.id)).toEqual(['b']);
    expect(result[0].position).toBe(0);
  });

  it('removes last action', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    const result = removeAction(chain, 1);
    expect(result.map((a) => a.id)).toEqual(['a']);
    expect(result[0].position).toBe(0);
  });

  it('removes only action leaving empty chain', () => {
    const chain: Action[] = [makeAction(0, 'a')];
    const result = removeAction(chain, 0);
    expect(result).toHaveLength(0);
  });

  it('does not mutate the original chain', () => {
    const chain: Action[] = [makeAction(0, 'a'), makeAction(1, 'b')];
    removeAction(chain, 0);
    expect(chain).toHaveLength(2);
  });
});
