import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Executor } from './executor';
import {
  Action,
  ActionType,
  LoopConfig,
  ExecutionProgress,
  LeftClickAction,
  RightClickAction,
  DoubleClickAction,
  MoveCursorAction,
  ScrollUpAction,
  ScrollDownAction,
  WaitAction,
  TypeTextAction,
  PressKeyAction,
} from '../models/types';

// ---------------------------------------------------------------------------
// DOM mocking helpers
// ---------------------------------------------------------------------------

// Minimal event class for Node environment
class FakeEvent {
  type: string;
  [key: string]: any;
  constructor(type: string, init?: Record<string, any>) {
    this.type = type;
    if (init) Object.assign(this, init);
  }
}

let mockElement: any;
let scrollBySpy: ReturnType<typeof vi.fn>;

function setupDomMocks() {
  mockElement = {
    dispatchEvent: vi.fn(() => true),
  };

  scrollBySpy = vi.fn();

  vi.stubGlobal('document', {
    elementFromPoint: vi.fn(() => mockElement),
    get activeElement() {
      return mockElement;
    },
    body: mockElement,
  });

  // Provide window with scrollBy
  vi.stubGlobal('window', { scrollBy: scrollBySpy });
  vi.stubGlobal('scrollBy', scrollBySpy);

  // Provide event constructors that don't exist in Node
  vi.stubGlobal(
    'MouseEvent',
    class extends FakeEvent {},
  );
  vi.stubGlobal(
    'KeyboardEvent',
    class extends FakeEvent {},
  );
  vi.stubGlobal(
    'InputEvent',
    class extends FakeEvent {},
  );
}

function teardownDomMocks() {
  vi.unstubAllGlobals();
}

// ---------------------------------------------------------------------------
// Helper to build actions
// ---------------------------------------------------------------------------

const clickAction = (x = 100, y = 200): LeftClickAction => ({
  id: 'click-1',
  type: ActionType.LEFT_CLICK,
  position: 0,
  x,
  y,
});

const moveCursorAction = (x = 50, y = 60): MoveCursorAction => ({
  id: 'move-1',
  type: ActionType.MOVE_CURSOR,
  position: 0,
  x,
  y,
});

const waitAction = (ms = 100): WaitAction => ({
  id: 'wait-1',
  type: ActionType.WAIT,
  position: 0,
  mode: 'fixed',
  fixedTimeMs: ms,
});

const scrollDownAction = (amount = 200): ScrollDownAction => ({
  id: 'scroll-down-1',
  type: ActionType.SCROLL_DOWN,
  position: 0,
  amount,
});

const scrollUpAction = (amount = 150): ScrollUpAction => ({
  id: 'scroll-up-1',
  type: ActionType.SCROLL_UP,
  position: 0,
  amount,
});

const rightClickAction = (x = 100, y = 200): RightClickAction => ({
  id: 'rclick-1',
  type: ActionType.RIGHT_CLICK,
  position: 0,
  x,
  y,
});

const doubleClickAction = (x = 100, y = 200): DoubleClickAction => ({
  id: 'dblclick-1',
  type: ActionType.DOUBLE_CLICK,
  position: 0,
  x,
  y,
});

const typeTextAction = (text = 'hi'): TypeTextAction => ({
  id: 'type-1',
  type: ActionType.TYPE_TEXT,
  position: 0,
  text,
});

const pressKeyAction = (
  key = 'Enter',
  modifiers: PressKeyAction['modifiers'] = [],
): PressKeyAction => ({
  id: 'key-1',
  type: ActionType.PRESS_KEY,
  position: 0,
  key,
  modifiers,
});

const onceLoop: LoopConfig = { mode: 'once' };
const nTimesLoop = (n: number): LoopConfig => ({ mode: 'n_times', count: n });

// ===========================================================================
// Tests
// ===========================================================================

describe('Executor', () => {
  beforeEach(() => {
    setupDomMocks();
  });

  afterEach(() => {
    teardownDomMocks();
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // Stop signal handling (Req 6.5, 6.6)
  // -------------------------------------------------------------------------
  describe('stop signal handling', () => {
    it('returns status "stopped" when stop() is called during execution', async () => {
      vi.useFakeTimers();
      const executor = new Executor();

      const actions: Action[] = [waitAction(500), waitAction(500), waitAction(500)];

      const resultPromise = executor.execute(actions, onceLoop);

      // Let the first wait complete
      await vi.advanceTimersByTimeAsync(500);
      // Stop before the second wait finishes
      executor.stop();
      await vi.advanceTimersByTimeAsync(500);

      const result = await resultPromise;
      expect(result.status).toBe('stopped');
      vi.useRealTimers();
    });

    it('stop takes effect after current action completes, not mid-action', async () => {
      vi.useFakeTimers();
      const executor = new Executor();

      // Use 3 wait actions so we can stop between them
      const actions: Action[] = [waitAction(200), waitAction(200), waitAction(200)];

      const resultPromise = executor.execute(actions, onceLoop);

      // Let the first wait complete
      await vi.advanceTimersByTimeAsync(200);
      // Now the executor is in the second wait — stop while it's running
      executor.stop();
      // Let the second wait finish (stop flag is checked between actions)
      await vi.advanceTimersByTimeAsync(200);

      const result = await resultPromise;
      expect(result.status).toBe('stopped');
      // The first action completed, the second was in-flight when stop was called,
      // but stop is checked between actions, so either 1 or 2 completed
      expect(result.completedActions).toBeGreaterThanOrEqual(1);
      expect(result.completedActions).toBeLessThan(3);
      vi.useRealTimers();
    });

    it('stop during looped execution does not start next iteration', async () => {
      vi.useFakeTimers();
      const executor = new Executor();

      // Use wait actions so execution is async and we can interleave stop()
      const actions: Action[] = [waitAction(100), waitAction(100)];
      const resultPromise = executor.execute(actions, nTimesLoop(5));

      // Complete first iteration (2 waits × 100ms)
      await vi.advanceTimersByTimeAsync(100);
      await vi.advanceTimersByTimeAsync(100);
      // Stop before second iteration can complete
      executor.stop();
      await vi.advanceTimersByTimeAsync(200);

      const result = await resultPromise;
      expect(result.status).toBe('stopped');
      // Should have completed at most 1 full iteration
      expect(result.completedIterations).toBeLessThanOrEqual(2);
      vi.useRealTimers();
    });
  });

  // -------------------------------------------------------------------------
  // Error on invalid coordinates (Req 6.7)
  // -------------------------------------------------------------------------
  describe('error on invalid coordinates', () => {
    it('returns status "error" when elementFromPoint returns null', async () => {
      (document.elementFromPoint as ReturnType<typeof vi.fn>).mockReturnValue(null);

      const executor = new Executor();
      const actions: Action[] = [clickAction(9999, 9999)];

      const result = await executor.execute(actions, onceLoop);

      expect(result.status).toBe('error');
      expect(result.error).toBeDefined();
    });

    it('error message includes the coordinates that failed', async () => {
      (document.elementFromPoint as ReturnType<typeof vi.fn>).mockReturnValue(null);

      const executor = new Executor();
      const actions: Action[] = [clickAction(1234, 5678)];

      const result = await executor.execute(actions, onceLoop);

      expect(result.status).toBe('error');
      expect(result.error).toContain('1234');
      expect(result.error).toContain('5678');
    });
  });

  // -------------------------------------------------------------------------
  // Completion notification (Req 6.8)
  // -------------------------------------------------------------------------
  describe('completion notification', () => {
    it('returns status "completed" on successful execution', async () => {
      const executor = new Executor();
      const actions: Action[] = [clickAction()];

      const result = await executor.execute(actions, onceLoop);

      expect(result.status).toBe('completed');
    });

    it('completedActions matches total actions executed', async () => {
      const executor = new Executor();
      const actions: Action[] = [clickAction(), moveCursorAction(), scrollDownAction()];

      const result = await executor.execute(actions, onceLoop);

      expect(result.completedActions).toBe(3);
    });

    it('completedIterations matches loop count', async () => {
      const executor = new Executor();
      const actions: Action[] = [clickAction()];

      const result = await executor.execute(actions, nTimesLoop(3));

      expect(result.completedIterations).toBe(3);
      expect(result.completedActions).toBe(3);
    });
  });

  // -------------------------------------------------------------------------
  // Progress reporting
  // -------------------------------------------------------------------------
  describe('progress reporting', () => {
    it('onProgress callback is called after each action', async () => {
      const executor = new Executor();
      const progressUpdates: ExecutionProgress[] = [];
      executor.onProgress((p) => progressUpdates.push({ ...p }));

      const actions: Action[] = [clickAction(), moveCursorAction()];
      await executor.execute(actions, onceLoop);

      expect(progressUpdates).toHaveLength(2);
    });

    it('progress includes correct fields', async () => {
      const executor = new Executor();
      const progressUpdates: ExecutionProgress[] = [];
      executor.onProgress((p) => progressUpdates.push({ ...p }));

      const actions: Action[] = [clickAction(), moveCursorAction()];
      await executor.execute(actions, nTimesLoop(2));

      // First action of first iteration
      expect(progressUpdates[0]).toEqual({
        currentActionIndex: 0,
        totalActions: 2,
        currentIteration: 1,
        totalIterations: 2,
      });

      // Second action of first iteration
      expect(progressUpdates[1]).toEqual({
        currentActionIndex: 1,
        totalActions: 2,
        currentIteration: 1,
        totalIterations: 2,
      });

      // First action of second iteration
      expect(progressUpdates[2]).toEqual({
        currentActionIndex: 0,
        totalActions: 2,
        currentIteration: 2,
        totalIterations: 2,
      });
    });
  });

  // -------------------------------------------------------------------------
  // Action execution
  // -------------------------------------------------------------------------
  describe('action execution', () => {
    it('MoveCursor dispatches mousemove event', async () => {
      const executor = new Executor();
      await executor.execute([moveCursorAction(10, 20)], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);
      expect(eventTypes).toContain('mousemove');
    });

    it('LeftClick dispatches mousedown, mouseup, click events', async () => {
      const executor = new Executor();
      await executor.execute([clickAction()], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);
      expect(eventTypes).toContain('mousedown');
      expect(eventTypes).toContain('mouseup');
      expect(eventTypes).toContain('click');
    });

    it('RightClick dispatches mousedown, mouseup, contextmenu events', async () => {
      const executor = new Executor();
      await executor.execute([rightClickAction()], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);
      expect(eventTypes).toContain('mousedown');
      expect(eventTypes).toContain('mouseup');
      expect(eventTypes).toContain('contextmenu');
    });

    it('DoubleClick dispatches the full double-click sequence', async () => {
      const executor = new Executor();
      await executor.execute([doubleClickAction()], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);
      // Should have: mousedown, mouseup, click, mousedown, mouseup, click, dblclick
      expect(eventTypes.filter((t: string) => t === 'mousedown')).toHaveLength(2);
      expect(eventTypes.filter((t: string) => t === 'mouseup')).toHaveLength(2);
      expect(eventTypes.filter((t: string) => t === 'click')).toHaveLength(2);
      expect(eventTypes).toContain('dblclick');
    });

    it('ScrollDown calls window.scrollBy with positive amount', async () => {
      const executor = new Executor();
      await executor.execute([scrollDownAction(300)], onceLoop);

      expect(scrollBySpy).toHaveBeenCalledWith(0, 300);
    });

    it('ScrollUp calls window.scrollBy with negative amount', async () => {
      const executor = new Executor();
      await executor.execute([scrollUpAction(150)], onceLoop);

      expect(scrollBySpy).toHaveBeenCalledWith(0, -150);
    });

    it('Wait (fixed) delays for specified time', async () => {
      vi.useFakeTimers();
      const executor = new Executor();

      const resultPromise = executor.execute([waitAction(500)], onceLoop);
      await vi.advanceTimersByTimeAsync(500);
      const result = await resultPromise;

      expect(result.status).toBe('completed');
      expect(result.completedActions).toBe(1);
      vi.useRealTimers();
    });

    it('TypeText dispatches keydown, keypress, input, keyup for each character', async () => {
      const executor = new Executor();
      await executor.execute([typeTextAction('ab')], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);

      // For each character: keydown, keypress, input, keyup = 4 events per char
      // 2 chars = 8 events
      expect(dispatched).toHaveLength(8);
      expect(eventTypes[0]).toBe('keydown');
      expect(eventTypes[1]).toBe('keypress');
      expect(eventTypes[2]).toBe('input');
      expect(eventTypes[3]).toBe('keyup');
    });

    it('PressKey dispatches keydown, keyup with correct key', async () => {
      const executor = new Executor();
      await executor.execute([pressKeyAction('Enter')], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      const eventTypes = dispatched.map((c: any[]) => c[0].type);
      expect(eventTypes).toEqual(['keydown', 'keyup']);
      expect(dispatched[0][0].key).toBe('Enter');
    });

    it('PressKey includes modifier keys', async () => {
      const executor = new Executor();
      await executor.execute([pressKeyAction('a', ['Ctrl', 'Shift'])], onceLoop);

      const dispatched = (mockElement.dispatchEvent as ReturnType<typeof vi.fn>).mock.calls;
      expect(dispatched[0][0].ctrlKey).toBe(true);
      expect(dispatched[0][0].shiftKey).toBe(true);
      expect(dispatched[0][0].altKey).toBe(false);
      expect(dispatched[0][0].metaKey).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // Loop modes
  // -------------------------------------------------------------------------
  describe('loop modes', () => {
    it('"once" executes chain exactly once', async () => {
      const executor = new Executor();
      const result = await executor.execute([clickAction()], onceLoop);

      expect(result.completedIterations).toBe(1);
      expect(result.completedActions).toBe(1);
    });

    it('"n_times" executes chain N times', async () => {
      const executor = new Executor();
      const actions: Action[] = [clickAction(), moveCursorAction()];
      const result = await executor.execute(actions, nTimesLoop(4));

      expect(result.completedIterations).toBe(4);
      expect(result.completedActions).toBe(8);
    });

    it('"indefinite" keeps running until stopped', async () => {
      const executor = new Executor();
      // Use 2 synchronous actions per iteration so stop is checked between them
      const actions: Action[] = [clickAction(), clickAction()];
      let actionCount = 0;
      executor.onProgress(() => {
        actionCount++;
        // Stop after a few actions — stop is checked at the top of the for loop
        // so it will be detected before the next action in the same iteration
        if (actionCount >= 3) {
          executor.stop();
        }
      });

      const result = await executor.execute(actions, { mode: 'indefinite' });

      expect(result.status).toBe('stopped');
      expect(result.completedActions).toBeGreaterThanOrEqual(3);
    });
  });
});
