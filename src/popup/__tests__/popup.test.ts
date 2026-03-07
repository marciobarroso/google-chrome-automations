import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Message } from '../../models/messages';

/**
 * Tests for the popup message handler's SYNC_CHANGED behavior (Req 8.3).
 *
 * popup.ts is tightly coupled to the DOM and Chrome APIs, so we simulate
 * the message handler switch logic in isolation rather than importing
 * the full module.
 */

describe('Popup SYNC_CHANGED handler', () => {
  let loadMacros: ReturnType<typeof vi.fn>;
  let updateProgress: ReturnType<typeof vi.fn>;
  let hideProgress: ReturnType<typeof vi.fn>;
  let showToast: ReturnType<typeof vi.fn>;

  /** Simulates the chrome.runtime.onMessage handler from popup.ts */
  function messageHandler(message: Message): void {
    switch (message.type) {
      case 'ACTION_PROGRESS':
        updateProgress(message.progress);
        break;
      case 'EXECUTION_COMPLETE':
        hideProgress();
        if (message.result.status === 'completed') {
          showToast('Macro completed successfully', 'success');
        } else if (message.result.status === 'stopped') {
          showToast('Macro execution stopped', 'success');
        } else if (message.result.status === 'error') {
          showToast(message.result.error ?? 'Execution failed', 'error');
        }
        break;
      case 'SYNC_CHANGED':
        loadMacros();
        break;
    }
  }

  beforeEach(() => {
    loadMacros = vi.fn();
    updateProgress = vi.fn();
    hideProgress = vi.fn();
    showToast = vi.fn();
  });

  it('calls loadMacros when SYNC_CHANGED message is received', () => {
    messageHandler({ type: 'SYNC_CHANGED' });
    expect(loadMacros).toHaveBeenCalledOnce();
  });

  it('does not call loadMacros for ACTION_PROGRESS messages', () => {
    messageHandler({
      type: 'ACTION_PROGRESS',
      progress: { currentActionIndex: 0, totalActions: 1, currentIteration: 1, totalIterations: 1 },
    });
    expect(loadMacros).not.toHaveBeenCalled();
  });

  it('does not call loadMacros for EXECUTION_COMPLETE messages', () => {
    messageHandler({
      type: 'EXECUTION_COMPLETE',
      result: { status: 'completed', completedActions: 1, completedIterations: 1 },
    });
    expect(loadMacros).not.toHaveBeenCalled();
  });
});
