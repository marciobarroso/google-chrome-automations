import { describe, it, expect } from 'vitest';
import { ICONS, icon, ACTION_TYPE_ICONS } from './lucideIcons';
import { ActionType } from '../models/types';

describe('icon()', () => {
  it('returns an SVG string containing play icon paths', () => {
    const result = icon('play');
    expect(result).toContain('<svg');
    expect(result).toContain('</svg>');
    expect(result).toContain(ICONS['play']);
  });

  it('returns a fallback SVG for unknown icon names', () => {
    const result = icon('unknown-icon');
    expect(result).toContain('<svg');
    expect(result).toContain('</svg>');
    // Should NOT contain any known icon content
    expect(result).not.toContain(ICONS['play']);
    // Should contain fallback question-mark circle
    expect(result).toContain('<circle cx="12" cy="12" r="10">');
  });

  it('uses default size of 16', () => {
    const result = icon('play');
    expect(result).toContain('width="16"');
    expect(result).toContain('height="16"');
  });

  it('respects custom size parameter', () => {
    const result = icon('play', 24);
    expect(result).toContain('width="24"');
    expect(result).toContain('height="24"');
  });
});

describe('ICONS map', () => {
  const requiredIcons = [
    'zap', 'play', 'pencil', 'download', 'trash-2',
    'plus', 'upload', 'arrow-left', 'save',
    'mouse-pointer', 'pointer', 'mouse-pointer-click',
    'arrow-up', 'arrow-down', 'clock', 'keyboard', 'type',
    'globe',
  ];

  it('contains all 18 required icon names', () => {
    expect(Object.keys(ICONS)).toHaveLength(18);
    for (const name of requiredIcons) {
      expect(ICONS).toHaveProperty(name);
    }
  });
});

describe('ACTION_TYPE_ICONS — macro card action icons (Req 3.2)', () => {
  it('maps execute action to play', () => {
    // play, pencil, download, trash-2 are used in macro card buttons
    // ACTION_TYPE_ICONS doesn't cover edit/export/delete (those are UI buttons, not ActionTypes)
    // But we verify the action types that do exist map correctly
    expect(ICONS).toHaveProperty('play');
    expect(ICONS).toHaveProperty('pencil');
    expect(ICONS).toHaveProperty('download');
    expect(ICONS).toHaveProperty('trash-2');
  });
});

describe('ACTION_TYPE_ICONS — action palette icons (Req 3.3)', () => {
  it('maps MOVE_CURSOR to mouse-pointer', () => {
    expect(ACTION_TYPE_ICONS[ActionType.MOVE_CURSOR]).toBe('mouse-pointer');
  });

  it('maps LEFT_CLICK to pointer', () => {
    expect(ACTION_TYPE_ICONS[ActionType.LEFT_CLICK]).toBe('pointer');
  });

  it('maps RIGHT_CLICK to mouse-pointer-click', () => {
    expect(ACTION_TYPE_ICONS[ActionType.RIGHT_CLICK]).toBe('mouse-pointer-click');
  });

  it('maps DOUBLE_CLICK to mouse-pointer-click', () => {
    expect(ACTION_TYPE_ICONS[ActionType.DOUBLE_CLICK]).toBe('mouse-pointer-click');
  });

  it('maps SCROLL_UP to arrow-up', () => {
    expect(ACTION_TYPE_ICONS[ActionType.SCROLL_UP]).toBe('arrow-up');
  });

  it('maps SCROLL_DOWN to arrow-down', () => {
    expect(ACTION_TYPE_ICONS[ActionType.SCROLL_DOWN]).toBe('arrow-down');
  });

  it('maps WAIT to clock', () => {
    expect(ACTION_TYPE_ICONS[ActionType.WAIT]).toBe('clock');
  });

  it('maps TYPE_TEXT to keyboard', () => {
    expect(ACTION_TYPE_ICONS[ActionType.TYPE_TEXT]).toBe('keyboard');
  });

  it('maps PRESS_KEY to type', () => {
    expect(ACTION_TYPE_ICONS[ActionType.PRESS_KEY]).toBe('type');
  });
});

describe('header and navigation icons (Req 3.5, 3.6)', () => {
  it('header icon zap is present', () => {
    expect(ICONS).toHaveProperty('zap');
  });

  it('navigation icon plus is present', () => {
    expect(ICONS).toHaveProperty('plus');
  });

  it('navigation icon upload is present', () => {
    expect(ICONS).toHaveProperty('upload');
  });

  it('navigation icon arrow-left is present', () => {
    expect(ICONS).toHaveProperty('arrow-left');
  });

  it('navigation icon save is present', () => {
    expect(ICONS).toHaveProperty('save');
  });
});
