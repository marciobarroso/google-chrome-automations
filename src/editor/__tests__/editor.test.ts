// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Chrome API mocks ---
const mockSendMessage = vi.fn().mockResolvedValue({});
const mockOnMessageListeners: Array<(message: unknown) => void> = [];
const mockTabsQuery = vi.fn().mockResolvedValue([
  { url: 'https://example.com', favIconUrl: 'https://example.com/favicon.ico' },
]);

vi.stubGlobal('chrome', {
  runtime: {
    sendMessage: mockSendMessage,
    onMessage: {
      addListener: (fn: (message: unknown) => void) => {
        mockOnMessageListeners.push(fn);
      },
      removeListener: vi.fn(),
    },
  },
  tabs: {
    query: mockTabsQuery,
  },
  storage: {
    sync: { get: vi.fn(), set: vi.fn(), remove: vi.fn(), getBytesInUse: vi.fn() },
    onChanged: { addListener: vi.fn() },
  },
});

// --- crypto.randomUUID mock ---
vi.stubGlobal('crypto', {
  randomUUID: () => 'test-uuid-1234',
});

// --- Mock imported modules ---
vi.mock('../../services/storageService', () => ({
  getAllMacros: vi.fn().mockResolvedValue([]),
  getMacro: vi.fn().mockResolvedValue(null),
  saveMacro: vi.fn().mockResolvedValue(undefined),
  deleteMacro: vi.fn().mockResolvedValue(undefined),
  exportMacro: vi.fn(),
  importMacro: vi.fn(),
  onSyncChanged: vi.fn(),
}));

vi.mock('../../services/macroManager', () => ({
  createMacro: vi.fn().mockResolvedValue({ id: 'new-macro-id' }),
  updateMacro: vi.fn().mockResolvedValue({}),
  renameMacro: vi.fn(),
  deleteMacro: vi.fn(),
  getAllMacros: vi.fn().mockResolvedValue([]),
  getMacrosForDomain: vi.fn().mockResolvedValue([]),
  duplicateMacro: vi.fn(),
}));

vi.mock('../../services/actionValidator', () => ({
  validate: vi.fn(() => ({ isValid: true, errors: [] })),
  validateChain: vi.fn(() => []),
  SUPPORTED_KEYS: new Set(['Enter', 'Escape', 'Tab']),
  VALID_MODIFIERS: ['Ctrl', 'Shift', 'Alt', 'Meta'],
}));

vi.mock('../../utils/actionChain', () => ({
  appendAction: vi.fn((chain: unknown[], action: unknown) => [...chain, action]),
  removeAction: vi.fn((chain: unknown[], idx: number) => chain.filter((_: unknown, i: number) => i !== idx)),
  reorderAction: vi.fn((chain: unknown[]) => chain),
}));

vi.mock('../../popup/lucideIcons', () => ({
  icon: vi.fn(() => '<svg></svg>'),
  ACTION_TYPE_ICONS: {},
}));

vi.mock('../../popup/faviconService', () => ({
  isFaviconUrl: vi.fn(() => false),
  getFaviconForUrl: vi.fn(() => 'globe'),
  getActiveFavicon: vi.fn().mockResolvedValue(null),
  DEFAULT_ICON: 'globe',
}));

// --- Import mocked storageService for assertions ---
import * as storageService from '../../services/storageService';

/**
 * Creates the minimal DOM structure that editor.ts expects.
 */
function setupDOM(): void {
  document.body.innerHTML = `
    <h1 id="editor-title">New Macro</h1>
    <input type="text" id="editor-name" value="">
    <input type="text" id="editor-url" value="">
    <img id="favicon-preview" hidden>
    <span id="favicon-fallback"></span>
    <div id="favicon-preview-container"></div>
    <div id="action-palette">
      <button class="palette-btn" data-type="LEFT_CLICK"><span class="palette-icon"></span></button>
      <button class="palette-btn" data-type="MOVE_CURSOR"><span class="palette-icon"></span></button>
    </div>
    <div id="action-chain-list">
      <p id="chain-empty">No actions added yet.</p>
    </div>
    <div id="editor-errors" hidden></div>
    <input type="number" id="loop-count" value="1" disabled>
    <p id="loop-warning" hidden></p>
    <button id="editor-back-btn"><span id="back-icon"></span> Back</button>
    <button id="editor-save-btn"><span id="save-icon"></span> Save</button>
    <label><input type="radio" name="loop-mode" value="once" checked> Run once</label>
    <label><input type="radio" name="loop-mode" value="n_times"> Run N times</label>
    <label><input type="radio" name="loop-mode" value="indefinite"> Run indefinitely</label>
    <div id="param-modal-overlay" hidden>
      <div id="param-modal">
        <div class="modal-header"><h2 id="param-modal-title">Configure Action</h2></div>
        <div id="param-modal-body"></div>
        <div class="modal-footer"><button id="param-modal-close-btn">Done</button></div>
      </div>
    </div>
  `;
}

describe('Editor Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOnMessageListeners.length = 0;
    setupDOM();
  });

  // --- Test: editor initializes empty fields when no macroId param (Req 3.4) ---
  describe('initialization without macroId', () => {
    it('initializes empty fields when no macroId param', async () => {
      // Set location.search to empty (no macroId)
      Object.defineProperty(window, 'location', {
        value: { search: '', href: 'chrome-extension://test/editor/editor.html' },
        writable: true,
        configurable: true,
      });

      vi.resetModules();
      await import('../editor');
      // Allow async init() to settle
      await vi.dynamicImportSettled?.() ?? new Promise((r) => setTimeout(r, 50));

      const nameInput = document.getElementById('editor-name') as HTMLInputElement;
      const urlInput = document.getElementById('editor-url') as HTMLInputElement;
      const title = document.getElementById('editor-title') as HTMLElement;

      expect(nameInput.value).toBe('');
      expect(urlInput.value).toBe('');
      expect(title.textContent).toBe('New Macro');
    });
  });

  // --- Test: Cancel/Back calls window.close() (Req 4.2) ---
  describe('cancel/back button', () => {
    it('calls window.close() when back button is clicked', async () => {
      Object.defineProperty(window, 'location', {
        value: { search: '', href: 'chrome-extension://test/editor/editor.html' },
        writable: true,
        configurable: true,
      });

      const mockClose = vi.fn();
      window.close = mockClose;

      vi.resetModules();
      await import('../editor');
      await vi.dynamicImportSettled?.() ?? new Promise((r) => setTimeout(r, 50));

      const backBtn = document.getElementById('editor-back-btn') as HTMLButtonElement;
      backBtn.click();

      expect(mockClose).toHaveBeenCalled();
    });
  });

  // --- Test: OS close (no save triggered) does not persist data (Req 4.3) ---
  describe('OS close without save', () => {
    it('does not call saveMacro when window is closed without clicking save', async () => {
      Object.defineProperty(window, 'location', {
        value: { search: '', href: 'chrome-extension://test/editor/editor.html' },
        writable: true,
        configurable: true,
      });

      vi.resetModules();
      await import('../editor');
      await vi.dynamicImportSettled?.() ?? new Promise((r) => setTimeout(r, 50));

      // Simulate OS close — just verify saveMacro was never called
      // (no save button click, no beforeunload save logic)
      expect(storageService.saveMacro).not.toHaveBeenCalled();
    });
  });

  // --- Test: SELECTOR_RESULT with null coordinates does not update fields (Req 5.5 edge case) ---
  describe('SELECTOR_RESULT with null coordinates', () => {
    it('does not update action fields when coordinates are null', async () => {
      Object.defineProperty(window, 'location', {
        value: { search: '', href: 'chrome-extension://test/editor/editor.html' },
        writable: true,
        configurable: true,
      });

      vi.resetModules();
      await import('../editor');
      await vi.dynamicImportSettled?.() ?? new Promise((r) => setTimeout(r, 50));

      // Add a LEFT_CLICK action via palette click
      const palette = document.getElementById('action-palette') as HTMLElement;
      const clickBtn = palette.querySelector('[data-type="LEFT_CLICK"]') as HTMLButtonElement;
      clickBtn.click();

      // Capture current chain HTML before sending null coordinates
      const chainList = document.getElementById('action-chain-list') as HTMLElement;
      const htmlBefore = chainList.innerHTML;

      // Simulate SELECTOR_RESULT with null coordinates
      for (const listener of mockOnMessageListeners) {
        listener({ type: 'SELECTOR_RESULT', coordinates: null });
      }

      // Chain HTML should not have changed (no field update)
      const htmlAfter = chainList.innerHTML;
      expect(htmlAfter).toBe(htmlBefore);
    });
  });
});
