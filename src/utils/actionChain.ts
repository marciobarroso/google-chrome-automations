import { Action } from '../models/types';

/**
 * Reindexes the position fields of all actions sequentially from 0.
 */
export function reindex(chain: Action[]): Action[] {
  return chain.map((action, index) => ({ ...action, position: index }));
}

/**
 * Appends an action to the end of the chain and reindexes all positions.
 */
export function appendAction(chain: Action[], action: Action): Action[] {
  return reindex([...chain, action]);
}

/**
 * Moves an action from fromIndex to toIndex and reindexes all positions.
 * Returns a new array — the original is not mutated.
 */
export function reorderAction(chain: Action[], fromIndex: number, toIndex: number): Action[] {
  const result = [...chain];
  const [moved] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, moved);
  return reindex(result);
}

/**
 * Removes the action at the given index and reindexes all positions.
 */
export function removeAction(chain: Action[], index: number): Action[] {
  const result = [...chain];
  result.splice(index, 1);
  return reindex(result);
}
