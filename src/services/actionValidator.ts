import {
  Action,
  ActionType,
  ValidationResult,
  Modifier,
} from '../models/types';

const SUPPORTED_KEYS = new Set([
  'Enter',
  'Escape',
  'Tab',
  'Backspace',
  'Delete',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6',
  'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
]);

const VALID_MODIFIERS: Modifier[] = ['Ctrl', 'Shift', 'Alt', 'Meta'];

function isNonNegativeInteger(n: number): boolean {
  return Number.isInteger(n) && n >= 0;
}

function isPositiveInteger(n: number): boolean {
  return Number.isInteger(n) && n > 0;
}

function validateCoordinates(x: number, y: number): string[] {
  const errors: string[] = [];
  if (!isNonNegativeInteger(x)) {
    errors.push('x must be a non-negative integer');
  }
  if (!isNonNegativeInteger(y)) {
    errors.push('y must be a non-negative integer');
  }
  return errors;
}

export function validate(action: Action): ValidationResult {
  const errors: string[] = [];

  switch (action.type) {
    case ActionType.MOVE_CURSOR:
    case ActionType.LEFT_CLICK:
    case ActionType.RIGHT_CLICK:
    case ActionType.DOUBLE_CLICK:
      errors.push(...validateCoordinates(action.x, action.y));
      break;

    case ActionType.SCROLL_UP:
    case ActionType.SCROLL_DOWN:
      if (!isPositiveInteger(action.amount)) {
        errors.push('amount must be a positive integer greater than 0');
      }
      break;

    case ActionType.WAIT:
      if (action.mode === 'fixed') {
        if (
          action.fixedTimeMs === undefined ||
          !Number.isInteger(action.fixedTimeMs) ||
          action.fixedTimeMs < 100 ||
          action.fixedTimeMs > 60000
        ) {
          errors.push('fixedTimeMs must be an integer between 100 and 60000');
        }
      } else if (action.mode === 'random') {
        const min = action.randomMinSec;
        const max = action.randomMaxSec;
        if (min === undefined || typeof min !== 'number' || min <= 0) {
          errors.push('randomMinSec must be a positive number');
        }
        if (max === undefined || typeof max !== 'number' || max <= 0) {
          errors.push('randomMaxSec must be a positive number');
        }
        if (
          min !== undefined &&
          max !== undefined &&
          typeof min === 'number' &&
          typeof max === 'number' &&
          min > 0 &&
          max > 0 &&
          min >= max
        ) {
          errors.push('randomMinSec must be less than randomMaxSec');
        }
      }
      break;

    case ActionType.TYPE_TEXT:
      if (!action.text || action.text.length < 1) {
        errors.push('text must contain at least 1 character');
      }
      break;

    case ActionType.PRESS_KEY:
      if (!SUPPORTED_KEYS.has(action.key)) {
        errors.push(
          `key must be one of the supported keys: ${[...SUPPORTED_KEYS].join(', ')}`
        );
      }
      if (!Array.isArray(action.modifiers)) {
        errors.push('modifiers must be an array');
      } else if (
        action.modifiers.some((m) => !VALID_MODIFIERS.includes(m))
      ) {
        errors.push(
          `modifiers must only contain valid values: ${VALID_MODIFIERS.join(', ')}`
        );
      }
      break;
  }

  return { isValid: errors.length === 0, errors };
}

export function validateChain(actions: Action[]): ValidationResult[] {
  return actions.map(validate);
}

export { SUPPORTED_KEYS, VALID_MODIFIERS };
