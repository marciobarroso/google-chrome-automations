// Core data model types and enums for Chrome Task Automation

export enum ActionType {
  MOVE_CURSOR = 'MOVE_CURSOR',
  LEFT_CLICK = 'LEFT_CLICK',
  RIGHT_CLICK = 'RIGHT_CLICK',
  DOUBLE_CLICK = 'DOUBLE_CLICK',
  SCROLL_UP = 'SCROLL_UP',
  SCROLL_DOWN = 'SCROLL_DOWN',
  WAIT = 'WAIT',
  TYPE_TEXT = 'TYPE_TEXT',
  PRESS_KEY = 'PRESS_KEY',
}

export interface BaseAction {
  id: string;
  type: ActionType;
  position: number;
}

export interface MoveCursorAction extends BaseAction {
  type: ActionType.MOVE_CURSOR;
  x: number;
  y: number;
}

export interface LeftClickAction extends BaseAction {
  type: ActionType.LEFT_CLICK;
  x: number;
  y: number;
}

export interface RightClickAction extends BaseAction {
  type: ActionType.RIGHT_CLICK;
  x: number;
  y: number;
}

export interface DoubleClickAction extends BaseAction {
  type: ActionType.DOUBLE_CLICK;
  x: number;
  y: number;
}

export interface ScrollUpAction extends BaseAction {
  type: ActionType.SCROLL_UP;
  amount: number;
}

export interface ScrollDownAction extends BaseAction {
  type: ActionType.SCROLL_DOWN;
  amount: number;
}

export interface WaitAction extends BaseAction {
  type: ActionType.WAIT;
  mode: 'fixed' | 'random';
  fixedTimeMs?: number;
  randomMinSec?: number;
  randomMaxSec?: number;
}

export interface TypeTextAction extends BaseAction {
  type: ActionType.TYPE_TEXT;
  text: string;
}

export type Modifier = 'Ctrl' | 'Shift' | 'Alt' | 'Meta';

export interface PressKeyAction extends BaseAction {
  type: ActionType.PRESS_KEY;
  key: string;
  modifiers: Modifier[];
}

export type Action =
  | MoveCursorAction
  | LeftClickAction
  | RightClickAction
  | DoubleClickAction
  | ScrollUpAction
  | ScrollDownAction
  | WaitAction
  | TypeTextAction
  | PressKeyAction;

export interface LoopConfig {
  mode: 'once' | 'n_times' | 'indefinite';
  count?: number;
}

export interface Macro {
  id: string;
  name: string;
  targetUrl: string;
  siteDomain: string;
  siteIcon: string;
  actions: Action[];
  loopConfig: LoopConfig;
  createdAt: number;
  updatedAt: number;
}

export interface MacroSummary {
  id: string;
  name: string;
  targetUrl: string;
  siteDomain: string;
  siteIcon: string;
  actionCount: number;
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface ExecutionProgress {
  currentActionIndex: number;
  totalActions: number;
  currentIteration: number;
  totalIterations: number | null;
}

export interface ExecutionResult {
  status: 'completed' | 'stopped' | 'error';
  completedActions: number;
  completedIterations: number;
  error?: string;
}

export interface MacroChange {
  id: string;
  type: 'created' | 'updated' | 'deleted';
}

