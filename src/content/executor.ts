import {
  Action,
  ActionType,
  ExecutionProgress,
  ExecutionResult,
  LoopConfig,
  WaitAction,
  TypeTextAction,
  PressKeyAction,
  Modifier,
} from '../models/types.js';

/**
 * Generates a random duration in milliseconds between minSec and maxSec (in seconds).
 * Exported as a pure function for testability (Property 9).
 */
export function generateRandomDuration(minSec: number, maxSec: number): number {
  return (minSec + Math.random() * (maxSec - minSec)) * 1000;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getElementAtPoint(x: number, y: number): Element {
  const el = document.elementFromPoint(x, y);
  if (!el) {
    throw new Error(`No element found at coordinates (${x}, ${y})`);
  }
  return el;
}

function getActiveElementOrDocument(): Element {
  return document.activeElement ?? document.body;
}

function buildModifierInit(modifiers: Modifier[]): {
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
} {
  return {
    ctrlKey: modifiers.includes('Ctrl'),
    shiftKey: modifiers.includes('Shift'),
    altKey: modifiers.includes('Alt'),
    metaKey: modifiers.includes('Meta'),
  };
}

export class Executor {
  private _stopped = false;
  private _progressCallback: ((progress: ExecutionProgress) => void) | null = null;

  onProgress(callback: (progress: ExecutionProgress) => void): void {
    this._progressCallback = callback;
  }

  stop(): void {
    this._stopped = true;
  }

  async execute(actions: Action[], loopConfig: LoopConfig): Promise<ExecutionResult> {
    this._stopped = false;
    let completedActions = 0;
    let completedIterations = 0;

    const totalIterations = this.getTotalIterations(loopConfig);
    const totalActions = actions.length;

    try {
      let iteration = 0;
      while (this.shouldContinueLoop(loopConfig, iteration)) {
        for (let i = 0; i < actions.length; i++) {
          if (this._stopped) {
            return {
              status: 'stopped',
              completedActions,
              completedIterations,
            };
          }

          await this.executeAction(actions[i]);
          completedActions++;

          this.reportProgress({
            currentActionIndex: i,
            totalActions,
            currentIteration: iteration + 1,
            totalIterations,
          });
        }

        iteration++;
        completedIterations = iteration;
      }

      return {
        status: 'completed',
        completedActions,
        completedIterations,
      };
    } catch (err) {
      return {
        status: 'error',
        completedActions,
        completedIterations,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private getTotalIterations(loopConfig: LoopConfig): number | null {
    switch (loopConfig.mode) {
      case 'once':
        return 1;
      case 'n_times':
        return loopConfig.count ?? 1;
      case 'indefinite':
        return null;
    }
  }

  private shouldContinueLoop(loopConfig: LoopConfig, currentIteration: number): boolean {
    if (this._stopped) return false;
    switch (loopConfig.mode) {
      case 'once':
        return currentIteration < 1;
      case 'n_times':
        return currentIteration < (loopConfig.count ?? 1);
      case 'indefinite':
        return true;
    }
  }

  private reportProgress(progress: ExecutionProgress): void {
    if (this._progressCallback) {
      this._progressCallback(progress);
    }
  }

  private async executeAction(action: Action): Promise<void> {
    switch (action.type) {
      case ActionType.MOVE_CURSOR:
        this.executeMoveCursor(action.x, action.y);
        break;
      case ActionType.LEFT_CLICK:
        this.executeLeftClick(action.x, action.y);
        break;
      case ActionType.RIGHT_CLICK:
        this.executeRightClick(action.x, action.y);
        break;
      case ActionType.DOUBLE_CLICK:
        this.executeDoubleClick(action.x, action.y);
        break;
      case ActionType.SCROLL_UP:
        this.executeScrollUp(action.amount);
        break;
      case ActionType.SCROLL_DOWN:
        this.executeScrollDown(action.amount);
        break;
      case ActionType.WAIT:
        await this.executeWait(action);
        break;
      case ActionType.TYPE_TEXT:
        await this.executeTypeText(action);
        break;
      case ActionType.PRESS_KEY:
        this.executePressKey(action);
        break;
    }
  }

  private executeMoveCursor(x: number, y: number): void {
    const target = getElementAtPoint(x, y);
    target.dispatchEvent(
      new MouseEvent('mousemove', {
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      })
    );
  }

  private executeLeftClick(x: number, y: number): void {
    const target = getElementAtPoint(x, y);
    const opts: MouseEventInit = {
      clientX: x,
      clientY: y,
      button: 0,
      bubbles: true,
      cancelable: true,
    };
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('click', opts));
  }

  private executeRightClick(x: number, y: number): void {
    const target = getElementAtPoint(x, y);
    const opts: MouseEventInit = {
      clientX: x,
      clientY: y,
      button: 2,
      bubbles: true,
      cancelable: true,
    };
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('contextmenu', opts));
  }

  private executeDoubleClick(x: number, y: number): void {
    const target = getElementAtPoint(x, y);
    const opts: MouseEventInit = {
      clientX: x,
      clientY: y,
      button: 0,
      bubbles: true,
      cancelable: true,
    };
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('click', opts));
    target.dispatchEvent(new MouseEvent('mousedown', opts));
    target.dispatchEvent(new MouseEvent('mouseup', opts));
    target.dispatchEvent(new MouseEvent('click', opts));
    target.dispatchEvent(new MouseEvent('dblclick', opts));
  }

  private executeScrollUp(amount: number): void {
    window.scrollBy(0, -amount);
  }

  private executeScrollDown(amount: number): void {
    window.scrollBy(0, amount);
  }

  private async executeWait(action: WaitAction): Promise<void> {
    if (action.mode === 'fixed') {
      await delay(action.fixedTimeMs ?? 0);
    } else {
      const min = action.randomMinSec ?? 0;
      const max = action.randomMaxSec ?? 0;
      const durationMs = generateRandomDuration(min, max);
      await delay(durationMs);
    }
  }

  private async executeTypeText(action: TypeTextAction): Promise<void> {
    const target = getActiveElementOrDocument();
    for (const char of action.text) {
      if (this._stopped) return;

      const keyOpts: KeyboardEventInit = {
        key: char,
        bubbles: true,
        cancelable: true,
      };
      target.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
      target.dispatchEvent(new KeyboardEvent('keypress', keyOpts));
      target.dispatchEvent(
        new InputEvent('input', {
          data: char,
          inputType: 'insertText',
          bubbles: true,
          cancelable: true,
        })
      );
      target.dispatchEvent(new KeyboardEvent('keyup', keyOpts));
    }
  }

  private executePressKey(action: PressKeyAction): void {
    const target = getActiveElementOrDocument();
    const modInit = buildModifierInit(action.modifiers);
    const keyOpts: KeyboardEventInit = {
      key: action.key,
      bubbles: true,
      cancelable: true,
      ...modInit,
    };
    target.dispatchEvent(new KeyboardEvent('keydown', keyOpts));
    target.dispatchEvent(new KeyboardEvent('keyup', keyOpts));
  }
}
