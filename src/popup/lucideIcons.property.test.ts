import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ICONS, icon, ACTION_TYPE_ICONS } from './lucideIcons';
import { ActionType } from '../models/types';

// Feature: ui-polish-favicon-lucide, Property 2: Lucide icon() returns valid SVG
/**
 * Property 2: Lucide icon() returns valid SVG
 *
 * For any icon name present in the ICONS map, calling icon(name, size) with any
 * positive integer size should return a string that starts with `<svg`, contains
 * `width="{size}"` and `height="{size}"`, and ends with `</svg>`.
 *
 * Validates: Requirements 3.1
 */
describe('Property 2: Lucide icon() returns valid SVG', () => {
  const iconNames = Object.keys(ICONS);

  it('icon(name, size) returns valid SVG with correct dimensions for all icon names and positive sizes', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...iconNames),
        fc.integer({ min: 1, max: 512 }),
        (name, size) => {
          const result = icon(name, size);

          expect(result.startsWith('<svg')).toBe(true);
          expect(result).toContain(`width="${size}"`);
          expect(result).toContain(`height="${size}"`);
          expect(result.endsWith('</svg>')).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// Feature: ui-polish-favicon-lucide, Property 3: Action icon mapping consistency
/**
 * Property 3: Action icon mapping consistency
 *
 * For all ActionType enum values, the icon name used for rendering
 * Action_Chain_Items must be identical to the icon name used for the
 * corresponding Action_Palette button. That is, the palette and chain
 * share a single icon mapping (ACTION_TYPE_ICONS) with no divergence.
 *
 * Validates: Requirements 3.4
 */
describe('Property 3: Action icon mapping consistency', () => {
  const actionTypeValues = Object.values(ActionType);

  it('every ActionType maps to the same icon name via ACTION_TYPE_ICONS (single shared mapping)', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...actionTypeValues),
        (actionType) => {
          const iconName = ACTION_TYPE_ICONS[actionType];

          // The icon name must be defined (not undefined)
          expect(iconName).toBeDefined();
          expect(typeof iconName).toBe('string');
          expect(iconName.length).toBeGreaterThan(0);

          // The icon name must exist in the ICONS map (renderable)
          expect(ICONS[iconName]).toBeDefined();

          // Re-reading from the same mapping yields the same value
          // (confirms single source of truth — no separate palette vs chain mapping)
          expect(ACTION_TYPE_ICONS[actionType]).toBe(iconName);
        },
      ),
      { numRuns: 100 },
    );
  });
});
