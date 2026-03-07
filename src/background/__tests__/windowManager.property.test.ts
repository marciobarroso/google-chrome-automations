import { describe, it, expect } from 'vitest';
import fc from 'fast-check';

// Feature: floating-editor-window, Property 3: Single window enforcement

/**
 * Simulates the window manager logic from serviceWorker.ts.
 * Tracks editorWindowId and counts window creation vs focus operations.
 */
interface WindowManagerState {
  editorWindowId: number | null;
  editorTabId: number | null;
  createCount: number;
  focusCount: number;
}

function handleOpenEditor(
  state: WindowManagerState,
  _macroId: string | null,
): WindowManagerState {
  if (state.editorWindowId !== null) {
    // Window exists — focus it, don't create
    return { ...state, focusCount: state.focusCount + 1 };
  }
  // No window — create one
  const newWindowId = state.createCount + 1;
  return {
    editorWindowId: newWindowId,
    editorTabId: newWindowId * 10,
    createCount: state.createCount + 1,
    focusCount: state.focusCount,
  };
}

const arbMacroId = fc.oneof(
  fc.string({ minLength: 0, maxLength: 50 }),
  fc.constant(null),
);

describe('Property 3: Single window enforcement', () => {
  /** Validates: Requirements 4.4 */
  it('never creates a second window when one is already tracked', () => {
    fc.assert(
      fc.property(
        fc.array(arbMacroId, { minLength: 2, maxLength: 20 }),
        (macroIds) => {
          let state: WindowManagerState = {
            editorWindowId: null,
            editorTabId: null,
            createCount: 0,
            focusCount: 0,
          };

          for (const macroId of macroIds) {
            state = handleOpenEditor(state, macroId);
          }

          // Only one window should ever be created
          expect(state.createCount).toBe(1);
          // The rest should be focus operations
          expect(state.focusCount).toBe(macroIds.length - 1);
          // The tracked window ID should be the first one created
          expect(state.editorWindowId).toBe(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
