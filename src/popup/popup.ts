import { MacroSummary, ExecutionProgress } from '../models/types';
import type { Message } from '../models/messages';
import * as macroManager from '../services/macroManager';
import * as storageService from '../services/storageService';
import { extractDomain } from '../utils/domainMatcher';
import { icon } from './lucideIcons';
import { isFaviconUrl } from './faviconService';

console.log('[popup] Script loaded');

// --- DOM Element References ---
const macroListEl = document.getElementById('macro-list') as HTMLElement;
const emptyStateEl = document.getElementById('empty-state') as HTMLElement;
const showAllCheckbox = document.getElementById('show-all-checkbox') as HTMLInputElement;
const newMacroBtn = document.getElementById('new-macro-btn') as HTMLButtonElement;
const importBtn = document.getElementById('import-btn') as HTMLButtonElement;
const importFileInput = document.getElementById('import-file-input') as HTMLInputElement;
const progressArea = document.getElementById('progress-area') as HTMLElement;
const progressText = document.getElementById('progress-text') as HTMLElement;
const progressBarFill = document.getElementById('progress-bar-fill') as HTMLElement;
const progressDetail = document.getElementById('progress-detail') as HTMLElement;
const stopBtn = document.getElementById('stop-btn') as HTMLButtonElement;
const confirmDialog = document.getElementById('confirm-dialog') as HTMLElement;
const dialogMessage = document.getElementById('dialog-message') as HTMLElement;
const dialogCancelBtn = document.getElementById('dialog-cancel-btn') as HTMLButtonElement;
const dialogConfirmBtn = document.getElementById('dialog-confirm-btn') as HTMLButtonElement;
const urlMismatchDialog = document.getElementById('url-mismatch-dialog') as HTMLElement;
const mismatchDetail = document.getElementById('mismatch-detail') as HTMLElement;
const mismatchCancelBtn = document.getElementById('mismatch-cancel-btn') as HTMLButtonElement;
const mismatchNavigateBtn = document.getElementById('mismatch-navigate-btn') as HTMLButtonElement;

// --- State ---
let currentTabUrl = '';
let currentDomain = '';
let allMacros: MacroSummary[] = [];
let filteredMacros: MacroSummary[] = [];
let executingMacroId: string | null = null;
let pendingDeleteId: string | null = null;
let pendingMismatchMacroId: string | null = null;

// --- Toast Helper ---
function showToast(message: string, type: 'success' | 'error'): void {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2000);
}

// --- Site Icon Rendering ---
function renderSiteIcon(siteIcon: string): string {
  if (isFaviconUrl(siteIcon)) {
    return `<img src="${escapeHtml(siteIcon)}" width="24" height="24" alt="" style="border-radius:4px" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex'"><span class="lucide-icon" style="display:none">${icon('globe', 24)}</span>`;
  }
  return `<span class="lucide-icon">${icon('globe', 24)}</span>`;
}

// --- Rendering ---
function renderMacroCard(macro: MacroSummary): HTMLElement {
  const card = document.createElement('div');
  card.className = 'macro-card';
  card.dataset.macroId = macro.id;

  card.innerHTML = `
    <div class="macro-card-icon">${renderSiteIcon(macro.siteIcon)}</div>
    <div class="macro-card-info">
      <div class="macro-card-name">${escapeHtml(macro.name)}</div>
      <div class="macro-card-url">${escapeHtml(macro.targetUrl)}</div>
    </div>
    <div class="macro-card-actions">
      <button class="btn-execute" data-action="execute" title="Execute">${icon('play', 16)}</button>
      <button data-action="edit" title="Edit">${icon('pencil', 16)}</button>
      <button data-action="export" title="Export">${icon('download', 16)}</button>
      <button data-action="delete" class="btn-delete" title="Delete">${icon('trash-2', 16)}</button>
    </div>
  `;

  return card;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function renderMacroList(): void {
  console.log('[popup] renderMacroList, count:', showAllCheckbox.checked ? allMacros.length : filteredMacros.length);
  const macros = showAllCheckbox.checked ? allMacros : filteredMacros;
  macroListEl.innerHTML = '';

  if (macros.length === 0) {
    macroListEl.setAttribute('hidden', '');
    emptyStateEl.removeAttribute('hidden');
    const emptyMsg = document.getElementById('empty-state-message');
    if (emptyMsg) {
      if (currentDomain && !showAllCheckbox.checked) {
        emptyMsg.textContent = 'No macros for this site.';
      } else {
        emptyMsg.textContent = 'No macros yet. Create one!';
      }
    }
  } else {
    macroListEl.removeAttribute('hidden');
    emptyStateEl.setAttribute('hidden', '');
    for (const macro of macros) {
      macroListEl.appendChild(renderMacroCard(macro));
    }
  }
}

async function loadMacros(): Promise<void> {
  allMacros = await macroManager.getAllMacros();
  if (currentDomain) {
    filteredMacros = await macroManager.getMacrosForDomain(currentDomain);
  } else {
    filteredMacros = allMacros;
  }
  renderMacroList();
}

// --- Active Tab URL ---
async function getActiveTabUrl(): Promise<string> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.url ?? '';
}

// --- Confirmation Dialog ---
function showConfirmDialog(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    dialogMessage.textContent = message;
    confirmDialog.removeAttribute('hidden');

    const onCancel = (): void => {
      cleanup();
      resolve(false);
    };
    const onConfirm = (): void => {
      cleanup();
      resolve(true);
    };
    const cleanup = (): void => {
      confirmDialog.setAttribute('hidden', '');
      dialogCancelBtn.removeEventListener('click', onCancel);
      dialogConfirmBtn.removeEventListener('click', onConfirm);
    };

    dialogCancelBtn.addEventListener('click', onCancel);
    dialogConfirmBtn.addEventListener('click', onConfirm);
  });
}

// --- URL Mismatch Dialog ---
function showMismatchDialog(targetUrl: string, currentUrl: string, macroId: string): void {
  mismatchDetail.textContent = `Target: ${targetUrl}\nCurrent: ${currentUrl}`;
  pendingMismatchMacroId = macroId;
  urlMismatchDialog.removeAttribute('hidden');
}

function hideMismatchDialog(): void {
  urlMismatchDialog.setAttribute('hidden', '');
  pendingMismatchMacroId = null;
}

// --- Progress UI ---
function showProgress(): void {
  progressArea.removeAttribute('hidden');
}

function hideProgress(): void {
  progressArea.setAttribute('hidden', '');
  progressBarFill.style.width = '0%';
  progressText.textContent = '';
  progressDetail.textContent = '';
  executingMacroId = null;
}

function updateProgress(progress: ExecutionProgress): void {
  const { currentActionIndex, totalActions, currentIteration, totalIterations } = progress;
  const percent = totalActions > 0 ? Math.round(((currentActionIndex + 1) / totalActions) * 100) : 0;
  progressBarFill.style.width = `${percent}%`;
  progressText.textContent = `Running... Action ${currentActionIndex + 1}/${totalActions}`;

  if (totalIterations === null) {
    progressDetail.textContent = `Iteration ${currentIteration} (indefinite)`;
  } else if (totalIterations > 1) {
    progressDetail.textContent = `Iteration ${currentIteration}/${totalIterations}`;
  } else {
    progressDetail.textContent = '';
  }
}

// --- Macro Card Actions ---
async function handleExecute(macroId: string): Promise<void> {
  console.log('[popup] handleExecute:', macroId);
  const macro = allMacros.find(m => m.id === macroId);
  const macroName = macro?.name ?? 'this macro';
  const confirmed = await showConfirmDialog(`Execute automation "${macroName}"?`);
  if (!confirmed) return;

  executingMacroId = macroId;
  showProgress();
  progressText.textContent = 'Starting...';

  const response = await chrome.runtime.sendMessage({ type: 'EXECUTE_MACRO', macroId } as Message);

  if (response?.type === 'URL_MISMATCH') {
    hideProgress();
    showMismatchDialog(response.targetUrl, response.currentUrl, macroId);
  }
}

async function handleEdit(macroId: string): Promise<void> {
  console.log('[popup] handleEdit:', macroId);
  chrome.runtime.sendMessage({ type: 'OPEN_EDITOR', macroId } as Message);
}

async function handleExport(macroId: string): Promise<void> {
  console.log('[popup] handleExport:', macroId);
  try {
    const macro = await storageService.getMacro(macroId);
    if (!macro) {
      showToast('Macro not found', 'error');
      return;
    }
    const json = storageService.exportMacro(macro);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${macro.name.replace(/[^a-z0-9]/gi, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Macro exported', 'success');
  } catch {
    showToast('Export failed', 'error');
  }
}

async function handleDelete(macroId: string): Promise<void> {
  console.log('[popup] handleDelete:', macroId);
  pendingDeleteId = macroId;
  const macro = allMacros.find(m => m.id === macroId);
  const macroName = macro?.name ?? 'this macro';
  const confirmed = await showConfirmDialog(`Delete automation "${macroName}"? This action is irreversible.`);
  if (confirmed && pendingDeleteId) {
    try {
      await macroManager.deleteMacro(pendingDeleteId);
      showToast('Macro deleted', 'success');
      await loadMacros();
    } catch {
      showToast('Delete failed', 'error');
    }
  }
  pendingDeleteId = null;
}

async function handleRename(macroId: string, cardEl: HTMLElement): Promise<void> {
  const nameEl = cardEl.querySelector('.macro-card-name') as HTMLElement;
  if (!nameEl) return;

  const currentName = nameEl.textContent ?? '';
  const newName = prompt('Rename macro:', currentName);
  if (newName && newName !== currentName) {
    try {
      await macroManager.renameMacro(macroId, newName);
      nameEl.textContent = newName;
      showToast('Macro renamed', 'success');
    } catch {
      showToast('Rename failed', 'error');
    }
  }
}

// --- Import ---
async function handleImport(file: File): Promise<void> {
  try {
    const text = await file.text();
    const macro = storageService.importMacro(text);
    await storageService.saveMacro(macro);
    showToast('Macro imported', 'success');
    await loadMacros();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Import failed';
    showToast(message, 'error');
  }
}

// --- Event Delegation for Macro Cards ---
macroListEl.addEventListener('click', (e) => {
  console.log('[popup] macroList click event, target:', (e.target as HTMLElement).tagName, (e.target as HTMLElement).className);
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  const button = target.closest<HTMLButtonElement>('button[data-action]');
  if (!button) return;

  const card = button.closest<HTMLElement>('.macro-card');
  if (!card) return;

  const macroId = card.dataset.macroId;
  if (!macroId) return;

  const action = button.dataset.action;
  console.log('[popup] Action button clicked:', action, 'macroId:', macroId);
  switch (action) {
    case 'execute':
      handleExecute(macroId);
      break;
    case 'edit':
      handleEdit(macroId);
      break;
    case 'export':
      handleExport(macroId);
      break;
    case 'delete':
      handleDelete(macroId);
      break;
  }
});

// Double-click on macro name to rename
macroListEl.addEventListener('dblclick', (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.classList.contains('macro-card-name')) return;

  const card = target.closest<HTMLElement>('.macro-card');
  if (!card) return;

  const macroId = card.dataset.macroId;
  if (!macroId) return;

  handleRename(macroId, card);
});

// --- Show All Toggle ---
showAllCheckbox.addEventListener('change', () => {
  renderMacroList();
});

// --- New Macro Button ---
newMacroBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_EDITOR', macroId: null } as Message);
});

// --- Import Button ---
importBtn.addEventListener('click', () => {
  importFileInput.click();
});

importFileInput.addEventListener('change', () => {
  const file = importFileInput.files?.[0];
  if (file) {
    handleImport(file);
    importFileInput.value = '';
  }
});

// --- Stop Button ---
stopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'STOP_EXECUTION' } as Message);
  hideProgress();
  showToast('Execution stopped', 'success');
});

// --- URL Mismatch Dialog Buttons ---
mismatchCancelBtn.addEventListener('click', () => {
  hideMismatchDialog();
});

mismatchNavigateBtn.addEventListener('click', () => {
  if (pendingMismatchMacroId) {
    chrome.runtime.sendMessage({
      type: 'NAVIGATE_AND_EXECUTE',
      macroId: pendingMismatchMacroId,
    } as Message);
    hideMismatchDialog();
    showProgress();
    progressText.textContent = 'Navigating...';
  }
});

// --- Listen for Messages from Background ---
chrome.runtime.onMessage.addListener((message: Message) => {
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
});

// --- Initialization ---
async function init(): Promise<void> {
  console.log('[popup] init() called');

  // Inject Lucide icons into static HTML elements
  const headerIcon = document.getElementById('header-icon');
  if (headerIcon) headerIcon.innerHTML = icon('zap', 18);

  const newMacroIcon = document.getElementById('new-macro-icon');
  if (newMacroIcon) newMacroIcon.innerHTML = icon('plus', 18);

  const importIcon = document.getElementById('import-icon');
  if (importIcon) importIcon.innerHTML = icon('upload', 18);

  currentTabUrl = await getActiveTabUrl();
  try {
    currentDomain = extractDomain(currentTabUrl);
  } catch {
    currentDomain = '';
  }
  console.log('[popup] currentTabUrl:', currentTabUrl, 'currentDomain:', currentDomain);
  await loadMacros();
  console.log('[popup] Macros loaded:', allMacros.length, 'total,', filteredMacros.length, 'filtered');
}

init();
