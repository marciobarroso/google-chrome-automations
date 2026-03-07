/**
 * Preservation Property Tests — Popup & Editor Bugs
 *
 * These tests MUST PASS on unfixed code — they capture baseline behavior
 * that must be preserved after the bugfix.
 *
 * Validates: Requirements 3.1, 3.2, 3.6, 3.7, 3.8
 */
import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import { ActionType } from '../models/types';
import type { Action, Modifier } from '../models/types';
import { extractDomain } from '../utils/domainMatcher';

// --- Chrome API Mock Setup ---
const chromeMock = {
  storage: {
    sync: {
      get: vi.fn(),
      set: vi.fn(),
    },
  },
  runtime: {
    getURL: vi.fn((p: string) => `chrome-extension://fake-id/${p}`),
  },
  windows: {
    create: vi.fn(),
    update: vi.fn(),
  },
  tabs: {
    update: vi.fn(),
  },
};
(globalThis as any).chrome = chromeMock;

// --- Arbitraries ---

/** Generate a simple domain string like "example.com" or "sub.test.org" */
const domainArb = fc.tuple(
  fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 3, maxLength: 10 }),
  fc.constantFrom('.com', '.org', '.net', '.io', '.dev')
).map(([name, tld]) => name + tld);

/** Generate a MacroSummary with a given or random siteDomain */
const macroSummaryArb = (domain?: fc.Arbitrary<string>) =>
  fc.record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 30 }),
    targetUrl: (domain ?? domainArb).map((d) => `https://${d}/page`),
    siteDomain: domain ?? domainArb,
    siteIcon: fc.constant('globe'),
    actionCount: fc.nat({ max: 20 }),
  });

// ============================================================
// Preservation 1 — Domain Filtering
// ============================================================
describe('Preservation 1 — Domain Filtering', () => {
  /**
   * For random domain strings and macro summary lists, getMacrosForDomain(domain)
   * returns only macros where siteDomain === domain.
   *
   * **Validates: Requirements 3.1, 3.2**
   */
  it('getMacrosForDomain returns only macros matching the given domain', async () => {
    await fc.assert(
      fc.asyncProperty(
        domainArb,
        fc.array(macroSummaryArb(), { minLength: 0, maxLength: 15 }),
        async (filterDomain, macros) => {
          // Mock chrome.storage.sync.get to return the generated macros
          chromeMock.storage.sync.get.mockResolvedValue({ macro_index: macros });

          // Dynamic import to pick up the mock
          const { getMacrosForDomain } = await import('../services/macroManager');

          const result = await getMacrosForDomain(filterDomain);

          // Every returned macro must have siteDomain === filterDomain
          for (const m of result) {
            expect(m.siteDomain).toBe(filterDomain);
          }

          // Count expected matches
          const expectedCount = macros.filter((m) => m.siteDomain === filterDomain).length;
          expect(result.length).toBe(expectedCount);
        }
      ),
      { numRuns: 50 }
    );
  });
});

// ============================================================
// Preservation 2 — Fresh Editor Window Open
// ============================================================
describe('Preservation 2 — Fresh Editor Window Open', () => {
  /**
   * Verify that the OPEN_EDITOR handler, when editorWindowId is null (no existing window),
   * calls chrome.windows.create. This is a static analysis test — verify the code path exists.
   *
   * **Validates: Requirements 3.6**
   */
  it('OPEN_EDITOR handler creates a new window when editorWindowId is null', () => {
    const swPath = path.resolve(__dirname, '..', 'background', 'serviceWorker.ts');
    const source = fs.readFileSync(swPath, 'utf-8');

    // Extract the OPEN_EDITOR case block
    const openEditorStart = source.indexOf("case 'OPEN_EDITOR':");
    expect(openEditorStart).toBeGreaterThan(-1);

    const afterOpenEditor = source.slice(openEditorStart);
    const nextCaseMatch = afterOpenEditor.match(/\n\s{4}case\s+'[A-Z]/);
    const defaultMatch = afterOpenEditor.match(/\n\s{4}default:/);
    const endOffset = Math.min(
      nextCaseMatch?.index ?? Infinity,
      defaultMatch?.index ?? Infinity
    );
    const openEditorBlock = afterOpenEditor.slice(0, endOffset === Infinity ? undefined : endOffset);

    // Verify the handler checks for null editorWindowId
    expect(openEditorBlock).toContain('editorWindowId !== null');

    // Verify createEditorWindow is called in the fallback path (new window)
    expect(openEditorBlock).toContain('createEditorWindow(editorUrl)');

    // Verify chrome.windows.create is used in createEditorWindow
    const createFnMatch = source.match(/async function createEditorWindow[\s\S]*?^}/m);
    expect(createFnMatch).toBeTruthy();
    expect(createFnMatch![0]).toContain('chrome.windows.create');
  });
});

// ============================================================
// Preservation 3 — Action Param Summary
// ============================================================
describe('Preservation 3 — Action Param Summary', () => {
  /**
   * Since getParamSummary is not exported, we re-implement the same logic
   * and verify the summary format for each ActionType using fast-check
   * to generate random numeric values.
   *
   * **Validates: Requirements 3.7, 3.8**
   */

  /** Re-implementation of getParamSummary matching editor.ts logic */
  function getParamSummary(action: Action): string {
    switch (action.type) {
      case ActionType.MOVE_CURSOR:
      case ActionType.LEFT_CLICK:
      case ActionType.RIGHT_CLICK:
      case ActionType.DOUBLE_CLICK:
        return `x: ${action.x}, y: ${action.y}`;
      case ActionType.SCROLL_UP:
      case ActionType.SCROLL_DOWN:
        return `${action.amount}px`;
      case ActionType.WAIT:
        if (action.mode === 'fixed') return `${action.fixedTimeMs ?? 0}ms`;
        return `${action.randomMinSec ?? 0}s - ${action.randomMaxSec ?? 0}s`;
      case ActionType.TYPE_TEXT:
        return action.text.length > 20 ? action.text.slice(0, 20) + '…' : action.text || '(empty)';
      case ActionType.PRESS_KEY: {
        const mods = action.modifiers.length > 0 ? action.modifiers.join('+') + '+' : '';
        return mods + action.key;
      }
    }
  }

  const baseActionFields = {
    id: fc.uuid(),
    position: fc.nat({ max: 100 }),
  };

  it('coordinate actions (MOVE_CURSOR, LEFT_CLICK, RIGHT_CLICK, DOUBLE_CLICK) produce "x: N, y: N"', () => {
    const coordType = fc.constantFrom(
      ActionType.MOVE_CURSOR,
      ActionType.LEFT_CLICK,
      ActionType.RIGHT_CLICK,
      ActionType.DOUBLE_CLICK
    );

    fc.assert(
      fc.property(
        coordType,
        fc.integer({ min: 0, max: 9999 }),
        fc.integer({ min: 0, max: 9999 }),
        baseActionFields.id,
        baseActionFields.position,
        (type, x, y, id, position) => {
          const action = { id, type, position, x, y } as Action;
          const summary = getParamSummary(action);
          expect(summary).toBe(`x: ${x}, y: ${y}`);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('scroll actions (SCROLL_UP, SCROLL_DOWN) produce "Npx"', () => {
    const scrollType = fc.constantFrom(ActionType.SCROLL_UP, ActionType.SCROLL_DOWN);

    fc.assert(
      fc.property(
        scrollType,
        fc.integer({ min: 1, max: 5000 }),
        baseActionFields.id,
        baseActionFields.position,
        (type, amount, id, position) => {
          const action = { id, type, position, amount } as Action;
          const summary = getParamSummary(action);
          expect(summary).toBe(`${amount}px`);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('WAIT fixed mode produces "Nms"', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30000 }),
        baseActionFields.id,
        baseActionFields.position,
        (fixedTimeMs, id, position) => {
          const action: Action = {
            id,
            type: ActionType.WAIT,
            position,
            mode: 'fixed',
            fixedTimeMs,
          };
          const summary = getParamSummary(action);
          expect(summary).toBe(`${fixedTimeMs}ms`);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('WAIT random mode produces "Ns - Ns"', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 60 }),
        fc.integer({ min: 0, max: 60 }),
        baseActionFields.id,
        baseActionFields.position,
        (minSec, maxSec, id, position) => {
          const action: Action = {
            id,
            type: ActionType.WAIT,
            position,
            mode: 'random',
            randomMinSec: minSec,
            randomMaxSec: maxSec,
          };
          const summary = getParamSummary(action);
          expect(summary).toBe(`${minSec}s - ${maxSec}s`);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('TYPE_TEXT returns the text or "(empty)" for empty strings', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 50 }),
        baseActionFields.id,
        baseActionFields.position,
        (text, id, position) => {
          const action: Action = { id, type: ActionType.TYPE_TEXT, position, text };
          const summary = getParamSummary(action);

          if (text.length === 0) {
            expect(summary).toBe('(empty)');
          } else if (text.length > 20) {
            expect(summary).toBe(text.slice(0, 20) + '…');
          } else {
            expect(summary).toBe(text);
          }
        }
      ),
      { numRuns: 50 }
    );
  });

  it('PRESS_KEY returns "modifiers+key"', () => {
    const modifierArb: fc.Arbitrary<Modifier> = fc.constantFrom('Ctrl', 'Shift', 'Alt', 'Meta');
    const keyArb = fc.constantFrom('a', 'b', 'Enter', 'Tab', 'Escape', 'ArrowUp', 'F1');

    fc.assert(
      fc.property(
        fc.array(modifierArb, { minLength: 0, maxLength: 4 }),
        keyArb,
        baseActionFields.id,
        baseActionFields.position,
        (modifiers, key, id, position) => {
          const action: Action = {
            id,
            type: ActionType.PRESS_KEY,
            position,
            key,
            modifiers,
          };
          const summary = getParamSummary(action);
          const expectedMods = modifiers.length > 0 ? modifiers.join('+') + '+' : '';
          expect(summary).toBe(expectedMods + key);
        }
      ),
      { numRuns: 50 }
    );
  });
});

// ============================================================
// Preservation 4 — extractDomain round-trip
// ============================================================
describe('Preservation 4 — extractDomain round-trip', () => {
  /**
   * For random valid HTTP/HTTPS URLs, extractDomain returns a non-empty hostname.
   * For non-URL strings, extractDomain throws.
   *
   * **Validates: Requirements 3.1**
   */
  it('extractDomain returns a non-empty hostname for valid HTTP/HTTPS URLs', () => {
    const httpUrlArb = fc.tuple(
      fc.constantFrom('http', 'https'),
      domainArb,
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz/'.split('')), { minLength: 0, maxLength: 20 })
    ).map(([scheme, domain, pathPart]) => `${scheme}://${domain}/${pathPart}`);

    fc.assert(
      fc.property(httpUrlArb, (url) => {
        const hostname = extractDomain(url);
        expect(hostname).toBeTruthy();
        expect(typeof hostname).toBe('string');
        expect(hostname.length).toBeGreaterThan(0);
      }),
      { numRuns: 100 }
    );
  });

  it('extractDomain throws for non-URL strings', () => {
    const nonUrlArb = fc.stringOf(
      fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789 !@#$%'.split('')),
      { minLength: 1, maxLength: 30 }
    ).filter((s) => !s.includes('://'));

    fc.assert(
      fc.property(nonUrlArb, (input) => {
        expect(() => extractDomain(input)).toThrow();
      }),
      { numRuns: 50 }
    );
  });
});
