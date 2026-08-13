import {
  Action,
  ActionType,
  LoopConfig,
  Modifier,
} from '../models/types';
import type { Message } from '../models/messages';
import * as macroManager from '../services/macroManager';
import * as storageService from '../services/storageService';
import { validate, SUPPORTED_KEYS, VALID_MODIFIERS } from '../services/actionValidator';
import { appendAction, removeAction, reorderAction } from '../utils/actionChain';
import { icon, ACTION_TYPE_ICONS } from '../popup/lucideIcons';
import { isFaviconUrl, getFaviconForUrl, getActiveFavicon, DEFAULT_ICON } from '../popup/faviconService';

console.log('[editor] Script loaded');

// --- Constants ---
const ACTION_LABELS: Record<string, string> = {
  MOVE_CURSOR: 'Move Cursor',
  LEFT_CLICK: 'Left Click',
  RIGHT_CLICK: 'Right Click',
  DOUBLE_CLICK: 'Double Click',
  SCROLL_UP: 'Scroll Up',
  SCROLL_DOWN: 'Scroll Down',
  WAIT: 'Wait',
  TYPE_TEXT: 'Type Text',
  PRESS_KEY: 'Press Key',
};

// --- State ---
let actions: Action[] = [];
let editingMacroId: string | null = null;
let currentFavicon: string = DEFAULT_ICON;
let dragFromIndex: number | null = null;
let pendingSelectIndex: number | null = null;

// --- DOM References ---
function getEl<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

// --- Default Action Factories ---
function createDefaultAction(type: ActionType): Action {
  const base = { id: crypto.randomUUID(), position: 0 };
  switch (type) {
    case ActionType.MOVE_CURSOR:
      return { ...base, type: ActionType.MOVE_CURSOR, x: 0, y: 0 };
    case ActionType.LEFT_CLICK:
      return { ...base, type: ActionType.LEFT_CLICK, x: 0, y: 0 };
    case ActionType.RIGHT_CLICK:
      return { ...base, type: ActionType.RIGHT_CLICK, x: 0, y: 0 };
    case ActionType.DOUBLE_CLICK:
      return { ...base, type: ActionType.DOUBLE_CLICK, x: 0, y: 0 };
    case ActionType.SCROLL_UP:
      return { ...base, type: ActionType.SCROLL_UP, amount: 300 };
    case ActionType.SCROLL_DOWN:
      return { ...base, type: ActionType.SCROLL_DOWN, amount: 300 };
    case ActionType.WAIT:
      return { ...base, type: ActionType.WAIT, mode: 'fixed', fixedTimeMs: 1000 };
    case ActionType.TYPE_TEXT:
      return { ...base, type: ActionType.TYPE_TEXT, text: '' };
    case ActionType.PRESS_KEY:
      return { ...base, type: ActionType.PRESS_KEY, key: 'Enter', modifiers: [] };
  }
}

// --- Parameter Summary ---
function getParamSummary(action: Action): string {
  switch (action.type) {
    case ActionType.MOVE_CURSOR:
    case ActionType.LEFT_CLICK:
    case ActionType.RIGHT_CLICK:
    case ActionType.DOUBLE_CLICK:
      return `x: ${action.x}, y: ${action.y}`;
    case ActionType.SCROLL_UP:
    case ActionType.SCROLL_DOWN:
      return `${action.amount}px`;
    case ActionType.WAIT:
      if (action.mode === 'fixed') return `${action.fixedTimeMs ?? 0}ms`;
      return `${action.randomMinSec ?? 0}s - ${action.randomMaxSec ?? 0}s`;
    case ActionType.TYPE_TEXT:
      return action.text.length > 20 ? action.text.slice(0, 20) + '…' : action.text || '(empty)';
    case ActionType.PRESS_KEY: {
      const mods = action.modifiers.length > 0 ? action.modifiers.join('+') + '+' : '';
      return mods + action.key;
    }
  }
}

// --- Coordinate Actions Check ---
function isCoordinateAction(type: ActionType): boolean {
  return [
    ActionType.MOVE_CURSOR,
    ActionType.LEFT_CLICK,
    ActionType.RIGHT_CLICK,
    ActionType.DOUBLE_CLICK,
  ].includes(type);
}

// --- Render Parameter Editor ---
function renderParamEditor(action: Action, index: number): string {
  const errors = validate(action);
  const errorHtml = !errors.isValid
    ? `<div class="param-error">${errors.errors.join('; ')}</div>`
    : '';

  switch (action.type) {
    case ActionType.MOVE_CURSOR:
    case ActionType.LEFT_CLICK:
    case ActionType.RIGHT_CLICK:
    case ActionType.DOUBLE_CLICK:
      return `<div class="param-editor">
        <div class="param-row">
          <span class="param-label">X</span>
          <input type="number" class="param-input" data-index="${index}" data-field="x" value="${action.x}" min="0">
          <span class="param-label">Y</span>
          <input type="number" class="param-input" data-index="${index}" data-field="y" value="${action.y}" min="0">
          <button class="btn-select-point" data-index="${index}">Select Point</button>
        </div>
        ${errorHtml}
      </div>`;

    case ActionType.SCROLL_UP:
    case ActionType.SCROLL_DOWN:
      return `<div class="param-editor">
        <div class="param-row">
          <span class="param-label">Amount</span>
          <input type="number" class="param-input" data-index="${index}" data-field="amount" value="${action.amount}" min="1">
          <span class="param-label">px</span>
        </div>
        ${errorHtml}
      </div>`;

    case ActionType.WAIT:
      return `<div class="param-editor">
        <div class="param-row">
          <span class="param-label">Mode</span>
          <select class="param-select" data-index="${index}" data-field="mode">
            <option value="fixed" ${action.mode === 'fixed' ? 'selected' : ''}>Fixed</option>
            <option value="random" ${action.mode === 'random' ? 'selected' : ''}>Random</option>
          </select>
        </div>
        ${action.mode === 'fixed' ? `
        <div class="param-row">
          <span class="param-label">Time</span>
          <input type="number" class="param-input" data-index="${index}" data-field="fixedTimeMs" value="${action.fixedTimeMs ?? 1000}" min="100" max="60000">
          <span class="param-label">ms</span>
        </div>` : `
        <div class="param-row">
          <span class="param-label">Min</span>
          <input type="number" class="param-input" data-index="${index}" data-field="randomMinSec" value="${action.randomMinSec ?? 1}" min="0" step="0.1">
          <span class="param-label">s</span>
        </div>
        <div class="param-row">
          <span class="param-label">Max</span>
          <input type="number" class="param-input" data-index="${index}" data-field="randomMaxSec" value="${action.randomMaxSec ?? 5}" min="0" step="0.1">
          <span class="param-label">s</span>
        </div>`}
        ${errorHtml}
      </div>`;

    case ActionType.TYPE_TEXT:
      return `<div class="param-editor">
        <div class="param-row">
          <span class="param-label">Text</span>
          <input type="text" class="param-input" data-index="${index}" data-field="text" value="${escapeAttr(action.text)}">
        </div>
        ${errorHtml}
      </div>`;

    case ActionType.PRESS_KEY: {
      const keyOptions = [...SUPPORTED_KEYS].map(
        (k) => `<option value="${k}" ${action.key === k ? 'selected' : ''}>${k}</option>`
      ).join('');
      const modChecks = VALID_MODIFIERS.map(
        (m: Modifier) => `<label class="modifier-label">
          <input type="checkbox" data-index="${index}" data-modifier="${m}" ${action.modifiers.includes(m) ? 'checked' : ''}> ${m}
        </label>`
      ).join('');
      return `<div class="param-editor">
        <div class="param-row">
          <span class="param-label">Key</span>
          <select class="param-select" data-index="${index}" data-field="key">${keyOptions}</select>
        </div>
        <div class="param-row">
          <span class="param-label">Mods</span>
          <div class="modifier-group">${modChecks}</div>
        </div>
        ${errorHtml}
      </div>`;
    }
  }
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// --- Render Action Chain ---
function renderActionChain(): void {
  console.log('[editor] renderActionChain, actions:', actions.length);
  const listEl = getEl<HTMLElement>('action-chain-list');

  listEl.innerHTML = '';

  if (actions.length === 0) {
    const emptyEl = document.createElement('p');
    emptyEl.className = 'chain-empty';
    emptyEl.id = 'chain-empty';
    emptyEl.textContent = 'No actions added yet. Click an action above to add it.';
    listEl.appendChild(emptyEl);
    return;
  }

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    const item = document.createElement('div');
    item.className = 'chain-item';
    item.draggable = true;
    item.dataset.index = String(i);

    item.innerHTML = `
      <span class="chain-item-icon">${icon(ACTION_TYPE_ICONS[action.type] ?? 'globe', 14)}</span>
      <div class="chain-item-info">
        <div class="chain-item-type">${ACTION_LABELS[action.type] ?? action.type}</div>
        <div class="chain-item-summary">${getParamSummary(action)}</div>
      </div>
      <button class="chain-item-remove" data-index="${i}" title="Remove">✕</button>
    `;

    listEl.appendChild(item);
  }
}

// --- Update Action Field ---
function updateActionField(index: number, field: string, value: string): void {
  const action = actions[index];
  if (!action) return;

  const numValue = Number(value);

  switch (field) {
    case 'x':
    case 'y':
      if ('x' in action) {
        (action as unknown as Record<string, unknown>)[field] = isNaN(numValue) ? 0 : Math.round(numValue);
      }
      break;
    case 'amount':
      if ('amount' in action) {
        (action as unknown as Record<string, unknown>).amount = isNaN(numValue) ? 1 : Math.round(numValue);
      }
      break;
    case 'fixedTimeMs':
      if (action.type === ActionType.WAIT) {
        action.fixedTimeMs = isNaN(numValue) ? 1000 : Math.round(numValue);
      }
      break;
    case 'randomMinSec':
      if (action.type === ActionType.WAIT) {
        action.randomMinSec = isNaN(numValue) ? 1 : numValue;
      }
      break;
    case 'randomMaxSec':
      if (action.type === ActionType.WAIT) {
        action.randomMaxSec = isNaN(numValue) ? 5 : numValue;
      }
      break;
    case 'mode':
      if (action.type === ActionType.WAIT) {
        action.mode = value as 'fixed' | 'random';
        if (value === 'fixed' && action.fixedTimeMs === undefined) {
          action.fixedTimeMs = 1000;
        }
        if (value === 'random') {
          action.randomMinSec ??= 1;
          action.randomMaxSec ??= 5;
        }
      }
      break;
    case 'text':
      if (action.type === ActionType.TYPE_TEXT) {
        action.text = value;
      }
      break;
    case 'key':
      if (action.type === ActionType.PRESS_KEY) {
        action.key = value;
      }
      break;
  }

  renderActionChain();
}

// --- Toggle Modifier ---
function toggleModifier(index: number, modifier: string, checked: boolean): void {
  const action = actions[index];
  if (!action || action.type !== ActionType.PRESS_KEY) return;

  const mod = modifier as Modifier;
  if (checked && !action.modifiers.includes(mod)) {
    action.modifiers.push(mod);
  } else if (!checked) {
    action.modifiers = action.modifiers.filter((m) => m !== mod);
  }
  renderActionChain();
}

// --- Validate All Actions ---
function validateAll(): string[] {
  const allErrors: string[] = [];
  const nameInput = getEl<HTMLInputElement>('editor-name');
  const urlInput = getEl<HTMLInputElement>('editor-url');

  if (!nameInput.value.trim()) allErrors.push('Macro name is required');
  if (!urlInput.value.trim()) allErrors.push('Target URL is required');

  for (let i = 0; i < actions.length; i++) {
    const result = validate(actions[i]);
    if (!result.isValid) {
      allErrors.push(`Action ${i + 1} (${ACTION_LABELS[actions[i].type]}): ${result.errors.join(', ')}`);
    }
  }

  const loopMode = getSelectedLoopMode();
  if (loopMode === 'n_times') {
    const count = Number(getEl<HTMLInputElement>('loop-count').value);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      allErrors.push('Loop count must be an integer between 1 and 1000');
    }
  }

  return allErrors;
}

function getSelectedLoopMode(): string {
  const radios = document.querySelectorAll<HTMLInputElement>('input[name="loop-mode"]');
  for (const radio of radios) {
    if (radio.checked) return radio.value;
  }
  return 'once';
}

function getLoopConfig(): LoopConfig {
  const mode = getSelectedLoopMode() as LoopConfig['mode'];
  if (mode === 'n_times') {
    return { mode, count: Number(getEl<HTMLInputElement>('loop-count').value) };
  }
  return { mode };
}

// --- Show/Hide Errors ---
function showErrors(errors: string[]): void {
  const errEl = getEl<HTMLElement>('editor-errors');
  errEl.innerHTML = errors.map((e) => `<div>• ${e}</div>`).join('');
  errEl.removeAttribute('hidden');
}

function hideErrors(): void {
  getEl<HTMLElement>('editor-errors').setAttribute('hidden', '');
}

// --- Update Favicon Preview ---
function updateFaviconPreview(): void {
  const img = getEl<HTMLImageElement>('favicon-preview');
  const fallback = getEl<HTMLElement>('favicon-fallback');

  if (isFaviconUrl(currentFavicon)) {
    img.src = currentFavicon;
    img.removeAttribute('hidden');
    img.onerror = () => {
      img.setAttribute('hidden', '');
      fallback.innerHTML = icon('globe', 24);
    };
    fallback.innerHTML = '';
  } else {
    img.setAttribute('hidden', '');
    fallback.innerHTML = icon('globe', 24);
  }
}

// --- Toast Helper ---
function showToast(message: string, type: 'success' | 'error'): void {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => toast.remove(), 3000);
}

// --- Select Point via Visual Selector ---
function selectPoint(index: number): void {
  pendingSelectIndex = index;
  chrome.runtime.sendMessage({ type: 'ACTIVATE_SELECTOR' } as Message);
}

// --- Save Macro ---
async function saveMacro(): Promise<boolean> {
  hideErrors();
  const errors = validateAll();
  if (errors.length > 0) {
    showErrors(errors);
    return false;
  }

  const name = getEl<HTMLInputElement>('editor-name').value.trim();
  const targetUrl = getEl<HTMLInputElement>('editor-url').value.trim();
  const loopConfig = getLoopConfig();

  try {
    if (editingMacroId) {
      await macroManager.updateMacro(editingMacroId, {
        name,
        targetUrl,
        siteIcon: currentFavicon,
        actions,
        loopConfig,
      });
    } else {
      const macro = await macroManager.createMacro(name, targetUrl, currentFavicon);
      editingMacroId = macro.id;
      if (actions.length > 0 || loopConfig.mode !== 'once') {
        await macroManager.updateMacro(macro.id, { actions, loopConfig });
      }
    }
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Save failed';
    showErrors([msg]);
    return false;
  }
}

// --- Set Loop UI ---
function setLoopUI(config: LoopConfig): void {
  const radios = document.querySelectorAll<HTMLInputElement>('input[name="loop-mode"]');
  for (const radio of radios) {
    radio.checked = radio.value === config.mode;
  }
  const countInput = getEl<HTMLInputElement>('loop-count');
  countInput.disabled = config.mode !== 'n_times';
  if (config.mode === 'n_times' && config.count) {
    countInput.value = String(config.count);
  }
  const warning = getEl<HTMLElement>('loop-warning');
  if (config.mode === 'indefinite') {
    warning.removeAttribute('hidden');
  } else {
    warning.setAttribute('hidden', '');
  }
}

// --- Modal Lifecycle ---
function openParamModal(index: number): void {
  console.log('[editor] openParamModal, index:', index, 'action:', actions[index]?.type);
  const action = actions[index];
  if (!action) return;

  const overlay = getEl<HTMLElement>('param-modal-overlay');
  const title = getEl<HTMLElement>('param-modal-title');
  const body = getEl<HTMLElement>('param-modal-body');

  const ACTION_LABELS_MAP: Record<string, string> = ACTION_LABELS;
  title.textContent = ACTION_LABELS_MAP[action.type] ?? 'Configure Action';
  body.innerHTML = renderParamEditor(action, index);

  overlay.removeAttribute('hidden');

  // Select all text in number inputs on focus so zeros are easily replaced
  const numberInputs = body.querySelectorAll<HTMLInputElement>('input[type="number"]');
  for (const input of numberInputs) {
    input.addEventListener('focus', () => {
      input.select();
    });
  }
}

function closeParamModal(): void {
  console.log('[editor] closeParamModal');
  const overlay = getEl<HTMLElement>('param-modal-overlay');
  overlay.setAttribute('hidden', '');
  renderActionChain();
}

// --- Initialization ---
async function init(): Promise<void> {
  console.log('[editor] init() called, location:', window.location.href);
  try {
  // Parse macroId from URL search params
  const params = new URLSearchParams(window.location.search);
  const macroId = params.get('macroId');
  console.log('[editor] macroId:', macroId);
  editingMacroId = macroId;
  hideErrors();

  const titleEl = getEl<HTMLElement>('editor-title');
  const nameInput = getEl<HTMLInputElement>('editor-name');
  const urlInput = getEl<HTMLInputElement>('editor-url');

  if (macroId) {
    titleEl.textContent = 'Edit Macro';
    const macro = await storageService.getMacro(macroId);
    if (macro) {
      nameInput.value = macro.name;
      urlInput.value = macro.targetUrl;
      currentFavicon = macro.siteIcon;
      actions = [...macro.actions];
      setLoopUI(macro.loopConfig);
    }
  } else {
    titleEl.textContent = 'New Macro';
    nameInput.value = '';
    urlInput.value = '';
    const favicon = await getActiveFavicon();
    currentFavicon = favicon ?? DEFAULT_ICON;
    actions = [];
    setLoopUI({ mode: 'once' });
  }

  updateFaviconPreview();
  renderActionChain();

  // --- Inject Lucide icons into palette buttons ---
  const paletteButtons = document.querySelectorAll<HTMLButtonElement>('.palette-btn');
  for (const btn of paletteButtons) {
    const type = btn.dataset.type as ActionType;
    const iconName = ACTION_TYPE_ICONS[type];
    const iconSpan = btn.querySelector('.palette-icon');
    if (iconSpan && iconName) {
      iconSpan.innerHTML = icon(iconName, 16);
    }
  }

  // Inject Lucide icons into editor buttons
  const backIcon = document.getElementById('back-icon');
  if (backIcon) backIcon.innerHTML = icon('arrow-left', 18);

  const saveIcon = document.getElementById('save-icon');
  if (saveIcon) saveIcon.innerHTML = icon('save', 18);

  // --- Event Listeners ---

  // Back button → close window
  getEl('editor-back-btn').addEventListener('click', () => {
    window.close();
  });

  // Save button → save macro, notify service worker, close window
  getEl('editor-save-btn').addEventListener('click', async () => {
    console.log('[editor] Save clicked');
    const ok = await saveMacro();
    if (ok) {
      chrome.runtime.sendMessage({ type: 'MACRO_SAVED', macroId: editingMacroId! } as Message);
      showToast('Macro saved!', 'success');
      window.close();
    }
  });

  // Auto-update favicon when target URL changes
  urlInput.addEventListener('change', (e) => {
    const url = (e.target as HTMLInputElement).value.trim();
    if (url) {
      const faviconUrl = getFaviconForUrl(url);
      if (isFaviconUrl(faviconUrl)) {
        currentFavicon = faviconUrl;
      } else {
        currentFavicon = DEFAULT_ICON;
      }
      updateFaviconPreview();
    }
  });

  // Action palette — add action
  getEl('action-palette').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.palette-btn');
    if (!btn || !btn.dataset.type) return;
    const type = btn.dataset.type as ActionType;
    const newAction = createDefaultAction(type);
    actions = appendAction(actions, newAction);
    console.log('[editor] Adding action:', type, 'total actions:', actions.length);
    renderActionChain();
    openParamModal(actions.length - 1);
  });

  // Action chain — click to expand, remove, select point
  const chainList = getEl('action-chain-list');

  chainList.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;

    // Remove button
    const removeBtn = target.closest<HTMLButtonElement>('.chain-item-remove');
    if (removeBtn && removeBtn.dataset.index !== undefined) {
      const idx = Number(removeBtn.dataset.index);
      actions = removeAction(actions, idx);
      renderActionChain();
      return;
    }

    // Select Point button
    const selectBtn = target.closest<HTMLButtonElement>('.btn-select-point');
    if (selectBtn && selectBtn.dataset.index !== undefined) {
      selectPoint(Number(selectBtn.dataset.index));
      return;
    }

    // Click on chain item to open param modal
    const item = target.closest<HTMLElement>('.chain-item');
    if (item && item.dataset.index !== undefined && !target.closest('.param-editor')) {
      const idx = Number(item.dataset.index);
      openParamModal(idx);
    }
  });

  // Param input changes
  chainList.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement;
    if (!target.dataset.index || !target.dataset.field) return;
    updateActionField(Number(target.dataset.index), target.dataset.field, target.value);
  });

  // Param select changes
  chainList.addEventListener('change', (e) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement;

    // Modifier checkboxes
    if (target instanceof HTMLInputElement && target.type === 'checkbox' && target.dataset.modifier) {
      toggleModifier(Number(target.dataset.index), target.dataset.modifier, target.checked);
      return;
    }

    // Select/input changes
    if (target.dataset.index && target.dataset.field) {
      updateActionField(Number(target.dataset.index), target.dataset.field, target.value);
    }
  });

  // --- Modal Event Listeners ---

  // Modal close button
  getEl('param-modal-close-btn').addEventListener('click', () => {
    closeParamModal();
  });

  // Modal overlay click (close on backdrop click)
  getEl('param-modal-overlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) {
      closeParamModal();
    }
  });

  // Modal body — param input changes
  const modalBody = getEl('param-modal-body');

  modalBody.addEventListener('input', (e) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement;
    if (!target.dataset.index || !target.dataset.field) return;
    updateActionField(Number(target.dataset.index), target.dataset.field, target.value);
    // Re-render modal content to reflect changes (e.g., wait mode switch)
    const action = actions[Number(target.dataset.index)];
    if (action) {
      const body = getEl<HTMLElement>('param-modal-body');
      body.innerHTML = renderParamEditor(action, Number(target.dataset.index));
      // Re-attach select-on-focus for number inputs
      const reRenderedInputs = body.querySelectorAll<HTMLInputElement>('input[type="number"]');
      for (const inp of reRenderedInputs) {
        inp.addEventListener('focus', () => { inp.select(); });
      }
    }
  });

  modalBody.addEventListener('change', (e) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement;
    if (target instanceof HTMLInputElement && target.type === 'checkbox' && target.dataset.modifier) {
      toggleModifier(Number(target.dataset.index), target.dataset.modifier, target.checked);
      const action = actions[Number(target.dataset.index)];
      if (action) {
        const body = getEl<HTMLElement>('param-modal-body');
        body.innerHTML = renderParamEditor(action, Number(target.dataset.index));
        // Re-attach select-on-focus for number inputs
        const reRenderedInputs = body.querySelectorAll<HTMLInputElement>('input[type="number"]');
        for (const inp of reRenderedInputs) {
          inp.addEventListener('focus', () => { inp.select(); });
        }
      }
      return;
    }
    if (target.dataset.index && target.dataset.field) {
      updateActionField(Number(target.dataset.index), target.dataset.field, target.value);
      const action = actions[Number(target.dataset.index)];
      if (action) {
        const body = getEl<HTMLElement>('param-modal-body');
        body.innerHTML = renderParamEditor(action, Number(target.dataset.index));
        // Re-attach select-on-focus for number inputs
        const reRenderedInputs = body.querySelectorAll<HTMLInputElement>('input[type="number"]');
        for (const inp of reRenderedInputs) {
          inp.addEventListener('focus', () => { inp.select(); });
        }
      }
    }
  });

  // Modal body — Select Point button clicks
  modalBody.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const selectBtn = target.closest<HTMLButtonElement>('.btn-select-point');
    if (selectBtn && selectBtn.dataset.index !== undefined) {
      selectPoint(Number(selectBtn.dataset.index));
    }
  });

  // Drag and drop
  chainList.addEventListener('dragstart', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('.chain-item');
    if (!item || item.dataset.index === undefined) return;
    dragFromIndex = Number(item.dataset.index);
    e.dataTransfer?.setData('text/plain', String(dragFromIndex));
  });

  chainList.addEventListener('dragover', (e) => {
    e.preventDefault();
    const item = (e.target as HTMLElement).closest<HTMLElement>('.chain-item');
    chainList.querySelectorAll('.chain-item').forEach((el) => el.classList.remove('drag-over'));
    if (item) item.classList.add('drag-over');
  });

  chainList.addEventListener('dragleave', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('.chain-item');
    if (item) item.classList.remove('drag-over');
  });

  chainList.addEventListener('drop', (e) => {
    e.preventDefault();
    chainList.querySelectorAll('.chain-item').forEach((el) => el.classList.remove('drag-over'));
    const item = (e.target as HTMLElement).closest<HTMLElement>('.chain-item');
    if (!item || item.dataset.index === undefined || dragFromIndex === null) return;
    const toIndex = Number(item.dataset.index);
    if (dragFromIndex !== toIndex) {
      actions = reorderAction(actions, dragFromIndex, toIndex);
      renderActionChain();
    }
    dragFromIndex = null;
  });

  // Loop config radio buttons
  const loopRadios = document.querySelectorAll<HTMLInputElement>('input[name="loop-mode"]');
  for (const radio of loopRadios) {
    radio.addEventListener('change', () => {
      const mode = radio.value;
      const countInput = getEl<HTMLInputElement>('loop-count');
      countInput.disabled = mode !== 'n_times';
      const warning = getEl<HTMLElement>('loop-warning');
      if (mode === 'indefinite') {
        warning.removeAttribute('hidden');
      } else {
        warning.setAttribute('hidden', '');
      }
    });
  }

  // --- Listen for SELECTOR_RESULT messages from service worker ---
  chrome.runtime.onMessage.addListener((message: Message) => {
    if (message.type === 'SELECTOR_RESULT' && message.coordinates && pendingSelectIndex !== null) {
      const action = actions[pendingSelectIndex];
      if (action && isCoordinateAction(action.type)) {
        (action as unknown as Record<string, unknown>).x = message.coordinates.x;
        (action as unknown as Record<string, unknown>).y = message.coordinates.y;
        renderActionChain();
      }
      pendingSelectIndex = null;
    }
  });
  } catch (err) {
    console.error('[editor] init() error:', err);
  }
}

// --- Start ---
init();
