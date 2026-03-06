import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VisualSelector } from './visualSelector';

// ---------------------------------------------------------------------------
// DOM mocking helpers
// ---------------------------------------------------------------------------

type EventHandler = (e: any) => void;

interface MockElement {
  style: Record<string, string>;
  textContent: string;
  parentNode: { removeChild: ReturnType<typeof vi.fn> } | null;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  _listeners: Record<string, EventHandler[]>;
  dispatchMockEvent: (type: string, init?: Record<string, any>) => void;
}

function createMockElement(): MockElement {
  const listeners: Record<string, EventHandler[]> = {};
  return {
    style: {},
    textContent: '',
    parentNode: null,
    addEventListener: vi.fn((type: string, handler: EventHandler) => {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(handler);
    }),
    removeEventListener: vi.fn((type: string, handler: EventHandler) => {
      if (listeners[type]) {
        listeners[type] = listeners[type].filter((h) => h !== handler);
      }
    }),
    _listeners: listeners,
    dispatchMockEvent(type: string, init?: Record<string, any>) {
      const event = { type, preventDefault: vi.fn(), stopPropagation: vi.fn(), ...init };
      (listeners[type] || []).forEach((h) => h(event));
    },
  };
}

let createdElements: MockElement[];
let appendedChildren: MockElement[];
let removedChildren: MockElement[];
let documentListeners: Record<string, EventHandler[]>;

function setupDomMocks() {
  createdElements = [];
  appendedChildren = [];
  removedChildren = [];
  documentListeners = {};

  vi.stubGlobal('document', {
    createElement: vi.fn(() => {
      const el = createMockElement();
      createdElements.push(el);
      return el;
    }),
    body: {
      appendChild: vi.fn((child: MockElement) => {
        child.parentNode = {
          removeChild: vi.fn((c: MockElement) => {
            removedChildren.push(c);
            c.parentNode = null;
            return c;
          }),
        };
        appendedChildren.push(child);
        return child;
      }),
      removeChild: vi.fn((child: MockElement) => {
        removedChildren.push(child);
        child.parentNode = null;
        return child;
      }),
    },
    addEventListener: vi.fn((type: string, handler: EventHandler) => {
      if (!documentListeners[type]) documentListeners[type] = [];
      documentListeners[type].push(handler);
    }),
    removeEventListener: vi.fn((type: string, handler: EventHandler) => {
      if (documentListeners[type]) {
        documentListeners[type] = documentListeners[type].filter((h) => h !== handler);
      }
    }),
  });
}

function dispatchDocumentKeydown(key: string) {
  const event = { type: 'keydown', key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  (documentListeners['keydown'] || []).forEach((h) => h(event));
}

function teardownDomMocks() {
  vi.unstubAllGlobals();
}

// Helper to get overlay and tooltip from created elements
function getOverlay(): MockElement {
  return createdElements[0]; // first createElement call = overlay
}

function getTooltip(): MockElement {
  return createdElements[1]; // second createElement call = tooltip
}

// ===========================================================================
// Tests
// ===========================================================================

describe('VisualSelector', () => {
  beforeEach(() => {
    setupDomMocks();
  });

  afterEach(() => {
    teardownDomMocks();
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // Overlay creation
  // -------------------------------------------------------------------------
  describe('overlay creation', () => {
    it('activate() creates overlay and tooltip elements in the DOM', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      expect(document.createElement).toHaveBeenCalledTimes(2);
      expect(document.body.appendChild).toHaveBeenCalledTimes(2);
      expect(appendedChildren).toHaveLength(2);

      // Clean up
      selector.deactivate();
      await promise;
    });

    it('overlay has crosshair cursor style', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();
      expect(overlay.style.cursor).toBe('crosshair');

      selector.deactivate();
      await promise;
    });

    it('tooltip is initially hidden (display: none)', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const tooltip = getTooltip();
      expect(tooltip.style.display).toBe('none');

      selector.deactivate();
      await promise;
    });
  });

  // -------------------------------------------------------------------------
  // Coordinate capture on click (Req 5.3)
  // -------------------------------------------------------------------------
  describe('coordinate capture on click', () => {
    it('activate() resolves with {x, y} when overlay is clicked', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();
      overlay.dispatchMockEvent('click', { clientX: 150, clientY: 250 });

      const result = await promise;
      expect(result).toEqual({ x: 150, y: 250 });
    });

    it('x, y values come from the MouseEvent clientX, clientY', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();
      overlay.dispatchMockEvent('click', { clientX: 42, clientY: 99 });

      const result = await promise;
      expect(result).toEqual({ x: 42, y: 99 });
    });

    it('after click, overlay and tooltip are removed from DOM', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();
      overlay.dispatchMockEvent('click', { clientX: 10, clientY: 20 });

      await promise;
      // Both overlay and tooltip should have been removed via parentNode.removeChild
      expect(removedChildren).toHaveLength(2);
    });
  });

  // -------------------------------------------------------------------------
  // Escape cancellation (Req 5.4)
  // -------------------------------------------------------------------------
  describe('Escape cancellation', () => {
    it('pressing Escape resolves the promise with null', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      dispatchDocumentKeydown('Escape');

      const result = await promise;
      expect(result).toBeNull();
    });

    it('after Escape, overlay and tooltip are removed from DOM', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      dispatchDocumentKeydown('Escape');

      await promise;
      expect(removedChildren).toHaveLength(2);
    });

    it('non-Escape keys do not cancel selection', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      dispatchDocumentKeydown('Enter');

      // Promise should still be pending — resolve via click
      const overlay = getOverlay();
      overlay.dispatchMockEvent('click', { clientX: 5, clientY: 5 });

      const result = await promise;
      expect(result).toEqual({ x: 5, y: 5 });
    });
  });

  // -------------------------------------------------------------------------
  // Mouse tracking
  // -------------------------------------------------------------------------
  describe('mouse tracking', () => {
    it('moving mouse over overlay updates tooltip position and text', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();
      const tooltip = getTooltip();

      overlay.dispatchMockEvent('mousemove', { clientX: 200, clientY: 300 });

      expect(tooltip.style.display).toBe('block');
      expect(tooltip.style.left).toBe('212px'); // clientX + 12
      expect(tooltip.style.top).toBe('312px');  // clientY + 12
      expect(tooltip.textContent).toBe('200, 300');

      selector.deactivate();
      await promise;
    });
  });

  // -------------------------------------------------------------------------
  // Deactivate
  // -------------------------------------------------------------------------
  describe('deactivate', () => {
    it('deactivate() resolves with null if selection is active', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      selector.deactivate();

      const result = await promise;
      expect(result).toBeNull();
    });

    it('deactivate() removes overlay and tooltip from DOM', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      selector.deactivate();
      await promise;

      expect(removedChildren).toHaveLength(2);
    });

    it('deactivate() cleans up event listeners', async () => {
      const selector = new VisualSelector();
      const promise = selector.activate();

      const overlay = getOverlay();

      selector.deactivate();
      await promise;

      expect(overlay.removeEventListener).toHaveBeenCalledWith('mousemove', expect.any(Function));
      expect(overlay.removeEventListener).toHaveBeenCalledWith('click', expect.any(Function));
      expect(document.removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    });
  });

  // -------------------------------------------------------------------------
  // Multiple activations
  // -------------------------------------------------------------------------
  describe('multiple activations', () => {
    it('calling activate() while already active cleans up previous state', async () => {
      const selector = new VisualSelector();
      const firstPromise = selector.activate();

      // First activation resolves with null when second activation cleans up
      const secondPromise = selector.activate();

      const firstResult = await firstPromise;
      expect(firstResult).toBeNull();

      // Second activation should work normally
      const overlay = createdElements[2]; // 3rd createElement = second overlay
      overlay.dispatchMockEvent('click', { clientX: 77, clientY: 88 });

      const secondResult = await secondPromise;
      expect(secondResult).toEqual({ x: 77, y: 88 });
    });
  });
});
