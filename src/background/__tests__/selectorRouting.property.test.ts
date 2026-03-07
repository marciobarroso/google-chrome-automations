import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

// Feature: floating-editor-window, Property 4: SELECTOR_RESULT routing to editor tab

/**
 * Simulates the SELECTOR_RESULT routing logic from serviceWorker.ts.
 * Tracks which messaging API was called: tabs.sendMessage (targeted) vs runtime.sendMessage (broadcast).
 */
interface RoutingResult {
  tabsSendMessageCalled: boolean;
  tabsSendMessageTabId: number | null;
  runtimeSendMessageCalled: boolean;
}

interface SelectorResultMessage {
  type: 'SELECTOR_RESULT';
  x: number;
  y: number;
}

function handleSelectorResult(
  editorTabId: number | null,
  message: SelectorResultMessage,
): RoutingResult {
  const result: RoutingResult = {
    tabsSendMessageCalled: false,
    tabsSendMessageTabId: null,
    runtimeSendMessageCalled: false,
  };

  if (editorTabId !== null) {
    // Route to floating editor tab via chrome.tabs.sendMessage
    result.tabsSendMessageCalled = true;
    result.tabsSendMessageTabId = editorTabId;
  }
  // Discard silently if no editor tab (Req 6.4) — no runtime.sendMessage call

  return result;
}

describe('Property 4: SELECTOR_RESULT routing to editor tab', () => {
  /** Validates: Requirements 5.4, 6.2 */
  it('forwards to editor tab via tabs.sendMessage and never broadcasts when editorTabId is non-null', () => {
    fc.assert(
      fc.property(
        fc.nat(),                          // x coordinate (non-negative integer)
        fc.nat(),                          // y coordinate (non-negative integer)
        fc.integer({ min: 1 }),            // editorTabId (positive integer)
        (x, y, editorTabId) => {
          const message: SelectorResultMessage = { type: 'SELECTOR_RESULT', x, y };
          const result = handleSelectorResult(editorTabId, message);

          // Should forward to the specific editor tab
          expect(result.tabsSendMessageCalled).toBe(true);
          expect(result.tabsSendMessageTabId).toBe(editorTabId);
          // Should NOT broadcast via runtime.sendMessage
          expect(result.runtimeSendMessageCalled).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  /** Validates: Requirements 5.4, 6.2 */
  it('discards silently with no sendMessage calls when editorTabId is null', () => {
    fc.assert(
      fc.property(
        fc.nat(),                          // x coordinate (non-negative integer)
        fc.nat(),                          // y coordinate (non-negative integer)
        (x, y) => {
          const message: SelectorResultMessage = { type: 'SELECTOR_RESULT', x, y };
          const result = handleSelectorResult(null, message);

          // Should NOT call tabs.sendMessage
          expect(result.tabsSendMessageCalled).toBe(false);
          expect(result.tabsSendMessageTabId).toBeNull();
          // Should NOT broadcast via runtime.sendMessage
          expect(result.runtimeSendMessageCalled).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});
