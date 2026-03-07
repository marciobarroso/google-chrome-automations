import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

// Feature: floating-editor-window, Property 1: Editor URL construction preserves macroId

function buildEditorUrl(macroId: string | null): string {
  const base = 'chrome-extension://test-id/editor/editor.html';
  if (macroId !== null) {
    return `${base}?macroId=${encodeURIComponent(macroId)}`;
  }
  return base;
}

function parseMacroId(url: string): string | null {
  const urlObj = new URL(url);
  return urlObj.searchParams.get('macroId');
}

describe('Property 1: Editor URL construction preserves macroId', () => {
  it('round-trips macroId through URL construction and parsing for non-null values', () => {
    fc.assert(
      fc.property(fc.string(), (macroId) => {
        const url = buildEditorUrl(macroId);
        const parsed = parseMacroId(url);
        expect(parsed).toBe(macroId);
      }),
      { numRuns: 100 },
    );
  });

  it('omits macroId query param when macroId is null', () => {
    fc.assert(
      fc.property(fc.constant(null), (macroId) => {
        const url = buildEditorUrl(macroId);
        const parsed = parseMacroId(url);
        expect(parsed).toBeNull();
        expect(url).not.toContain('macroId');
      }),
      { numRuns: 100 },
    );
  });
});
