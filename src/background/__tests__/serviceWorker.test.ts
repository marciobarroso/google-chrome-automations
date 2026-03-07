import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Chrome API mocks and listener capture ---
// Everything must be set up inside vi.hoisted() so it runs before the service worker import.
const {
  mockWindowsCreate,
  mockWindowsUpdate,
  mockRuntimeGetURL,
  mockRuntimeSendMessage,
  mockTabsSendMessage,
  handlers,
} = vi.hoisted(() => {
  const mockWindowsCreate = vi.fn();
  const mockWindowsUpdate = vi.fn();
  const mockRuntimeGetURL = vi.fn((path: string) => `chrome-extension://test-id/${path}`);
  const mockRuntimeSendMessage = vi.fn().mockResolvedValue({});
  const mockTabsSendMessage = vi.fn().mockResolvedValue({});

  // Mutable container for captured listeners (avoids TDZ issues)
  const handlers: {
    message: Function | null;
    windowRemoved: Function | null;
  } = { message: null, windowRemoved: null };

  (globalThis as Record<string, unknown>).chrome = {
    runtime: {
      onMessage: {
        addListener: (fn: Function) => { handlers.message = fn; },
      },
      sendMessage: mockRuntimeSendMessage,
      getURL: mockRuntimeGetURL,
    },
    windows: {
      create: mockWindowsCreate,
      update: mockWindowsUpdate,
      onRemoved: {
        addListener: (fn: Function) => { handlers.windowRemoved = fn; },
      },
    },
    tabs: {
      query: vi.fn(),
      sendMessage: mockTabsSendMessage,
      update: vi.fn(),
      onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    scripting: {
      executeScript: vi.fn().mockResolvedValue([]),
    },
    storage: {
      sync: { get: vi.fn(), set: vi.fn(), remove: vi.fn(), getBytesInUse: vi.fn() },
      onChanged: { addListener: vi.fn() },
    },
  };

  return {
    mockWindowsCreate,
    mockWindowsUpdate,
    mockRuntimeGetURL,
    mockRuntimeSendMessage,
    mockTabsSendMessage,
    handlers,
  };
});

// Mock storageService
vi.mock('../../services/storageService.js', () => ({
  getMacro: vi.fn(),
  onSyncChanged: vi.fn(),
}));

// Mock domainMatcher
vi.mock('../../utils/domainMatcher.js', () => ({
  matches: vi.fn(() => true),
}));

// Import the service worker — triggers listener registration
import '../serviceWorker';

/**
 * Helper to invoke the captured message handler and collect the async response.
 */
function sendMessage(message: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    (handlers.message as Function)(message, {}, resolve);
  });
}

function simulateWindowRemoved(windowId: number): void {
  (handlers.windowRemoved as Function)(windowId);
}

describe('Service Worker - Floating Editor Window', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * Helper: open an editor window so tracking state is set, then return ids.
   */
  async function openEditorWindow(macroId: string | null = null, windowId = 100, tabId = 200) {
    simulateWindowRemoved(windowId);
    mockWindowsCreate.mockResolvedValue({ id: windowId, tabs: [{ id: tabId }] });
    await sendMessage({ type: 'OPEN_EDITOR', macroId });
    return { windowId, tabId };
  }

  // --- Req 1.1: OPEN_EDITOR with null macroId ---
  it('OPEN_EDITOR with null macroId creates window without query param', async () => {
    mockWindowsCreate.mockResolvedValue({ id: 100, tabs: [{ id: 200 }] });

    await sendMessage({ type: 'OPEN_EDITOR', macroId: null });

    expect(mockWindowsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'chrome-extension://test-id/editor/editor.html',
        type: 'popup',
      }),
    );

    simulateWindowRemoved(100);
  });

  // --- Req 1.2: OPEN_EDITOR with macroId ---
  it('OPEN_EDITOR with macroId creates window with macroId in URL', async () => {
    mockWindowsCreate.mockResolvedValue({ id: 101, tabs: [{ id: 201 }] });

    await sendMessage({ type: 'OPEN_EDITOR', macroId: 'abc-123' });

    expect(mockWindowsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'chrome-extension://test-id/editor/editor.html?macroId=abc-123',
      }),
    );

    simulateWindowRemoved(101);
  });

  // --- Req 1.3: Window dimensions ---
  it('creates editor window with 420x620 dimensions', async () => {
    mockWindowsCreate.mockResolvedValue({ id: 102, tabs: [{ id: 202 }] });

    await sendMessage({ type: 'OPEN_EDITOR', macroId: null });

    expect(mockWindowsCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        width: 420,
        height: 620,
      }),
    );

    simulateWindowRemoved(102);
  });

  // --- Req 6.4: SELECTOR_RESULT discarded when no editor tab ---
  it('discards SELECTOR_RESULT when no editor tab is tracked', async () => {
    await sendMessage({ type: 'SELECTOR_RESULT', coordinates: { x: 10, y: 20 } });

    expect(mockTabsSendMessage).not.toHaveBeenCalled();
  });

  // --- Req 8.2: MACRO_SAVED triggers SYNC_CHANGED ---
  it('broadcasts SYNC_CHANGED when MACRO_SAVED is received', async () => {
    await sendMessage({ type: 'MACRO_SAVED', macroId: 'test-id' });

    expect(mockRuntimeSendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'SYNC_CHANGED' }),
    );
  });

  // --- Additional: SELECTOR_RESULT forwarded when editor tab is tracked ---
  it('forwards SELECTOR_RESULT to editor tab when tracked', async () => {
    const { windowId } = await openEditorWindow(null, 103, 203);

    vi.clearAllMocks();
    await sendMessage({ type: 'SELECTOR_RESULT', coordinates: { x: 50, y: 75 } });

    expect(mockTabsSendMessage).toHaveBeenCalledWith(
      203,
      expect.objectContaining({ type: 'SELECTOR_RESULT', coordinates: { x: 50, y: 75 } }),
    );

    simulateWindowRemoved(windowId);
  });

  // --- Additional: window.onRemoved clears tracking state ---
  it('clears editor tracking when window is removed', async () => {
    const { windowId } = await openEditorWindow(null, 104, 204);

    simulateWindowRemoved(windowId);

    vi.clearAllMocks();
    await sendMessage({ type: 'SELECTOR_RESULT', coordinates: { x: 1, y: 2 } });
    expect(mockTabsSendMessage).not.toHaveBeenCalled();
  });
});
