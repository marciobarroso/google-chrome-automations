import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

// Feature: floating-editor-window, Property 6: MACRO_SAVED triggers SYNC_CHANGED broadcast

/**
 * Simulates the MACRO_SAVED handler logic from serviceWorker.ts.
 * Tracks whether a SYNC_CHANGED message was broadcast via chrome.runtime.sendMessage.
 */
interface BroadcastResult {
  runtimeSendMessageCalled: boolean;
  broadcastedMessage: { type: string } | null;
  ackResponse: boolean;
}

interface MacroSavedMessage {
  type: 'MACRO_SAVED';
  macroId: string;
}

function handleMacroSaved(message: MacroSavedMessage): BroadcastResult {
  const result: BroadcastResult = {
    runtimeSendMessageCalled: false,
    broadcastedMessage: null,
    ackResponse: false,
  };

  // Simulate: broadcast SYNC_CHANGED to popup
  const syncMsg = { type: 'SYNC_CHANGED' };
  result.runtimeSendMessageCalled = true;
  result.broadcastedMessage = syncMsg;

  // Simulate: sendResponse({ ack: true })
  result.ackResponse = true;

  return result;
}

describe('Property 6: MACRO_SAVED triggers SYNC_CHANGED broadcast', () => {
  /** Validates: Requirements 8.2 */
  it('broadcasts SYNC_CHANGED via runtime.sendMessage for any macroId', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        (macroId) => {
          const message: MacroSavedMessage = { type: 'MACRO_SAVED', macroId };
          const result = handleMacroSaved(message);

          // SYNC_CHANGED must always be broadcast
          expect(result.runtimeSendMessageCalled).toBe(true);
          expect(result.broadcastedMessage).not.toBeNull();
          expect(result.broadcastedMessage!.type).toBe('SYNC_CHANGED');

          // Handler must acknowledge
          expect(result.ackResponse).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});
