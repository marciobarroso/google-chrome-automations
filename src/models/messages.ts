// Message types for inter-context communication (popup ↔ background ↔ content script)

import type { Action, ExecutionProgress, ExecutionResult, LoopConfig } from './types';

export type Message =
  | { type: 'EXECUTE_MACRO'; macroId: string }
  | { type: 'STOP_EXECUTION' }
  | { type: 'START_EXECUTION'; actions: Action[]; loopConfig: LoopConfig }
  | { type: 'ACTION_PROGRESS'; progress: ExecutionProgress }
  | { type: 'EXECUTION_COMPLETE'; result: ExecutionResult }
  | { type: 'URL_MISMATCH'; targetUrl: string; currentUrl: string }
  | { type: 'NAVIGATE_AND_EXECUTE'; macroId: string }
  | { type: 'ACTIVATE_SELECTOR' }
  | { type: 'SELECTOR_RESULT'; coordinates: { x: number; y: number } | null }
  | { type: 'SYNC_CHANGED' }
  | { type: 'OPEN_EDITOR'; macroId: string | null }
  | { type: 'MACRO_SAVED'; macroId: string };
