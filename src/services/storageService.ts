import { Macro, MacroSummary, MacroChange } from '../models/types';
import { serialize, deserialize } from '../utils/macroSerializer';
import { extractDomain } from '../utils/domainMatcher';

const MACRO_INDEX_KEY = 'macro_index';
const SYNC_STORAGE_TOTAL = 102400; // 100KB
const EXPORT_VERSION = 1;

interface ExportSchema {
  version: number;
  exportedAt: string;
  macro: {
    name: string;
    targetUrl: string;
    siteDomain: string;
    siteIcon: string;
    actions: Macro['actions'];
    loopConfig: Macro['loopConfig'];
  };
}

function macroKey(id: string): string {
  return `macro_${id}`;
}

function toSummary(macro: Macro): MacroSummary {
  return {
    id: macro.id,
    name: macro.name,
    targetUrl: macro.targetUrl,
    siteDomain: macro.siteDomain,
    siteIcon: macro.siteIcon,
    actionCount: macro.actions.length,
  };
}

export async function getAllMacros(): Promise<MacroSummary[]> {
  const result = await chrome.storage.sync.get(MACRO_INDEX_KEY);
  return (result[MACRO_INDEX_KEY] as MacroSummary[] | undefined) ?? [];
}

export async function getMacro(id: string): Promise<Macro | null> {
  const key = macroKey(id);
  const result = await chrome.storage.sync.get(key);
  const raw = result[key];
  if (!raw) return null;
  return deserialize(serialize(raw as Macro));
}

export async function saveMacro(macro: Macro): Promise<void> {
  const key = macroKey(macro.id);
  const index = await getAllMacros();
  const existingIdx = index.findIndex((s) => s.id === macro.id);
  const summary = toSummary(macro);

  if (existingIdx >= 0) {
    index[existingIdx] = summary;
  } else {
    index.push(summary);
  }

  try {
    await chrome.storage.sync.set({
      [key]: JSON.parse(serialize(macro)),
      [MACRO_INDEX_KEY]: index,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('QUOTA_BYTES') || message.includes('quota')) {
      throw new Error(
        `Storage quota exceeded. Chrome sync storage is limited to ${SYNC_STORAGE_TOTAL} bytes total and 8192 bytes per item. Try reducing the number of actions or deleting unused macros.`
      );
    }
    throw error;
  }
}

export async function deleteMacro(id: string): Promise<void> {
  const key = macroKey(id);
  const index = await getAllMacros();
  const updatedIndex = index.filter((s) => s.id !== id);

  await chrome.storage.sync.remove(key);
  await chrome.storage.sync.set({ [MACRO_INDEX_KEY]: updatedIndex });
}

export async function getStorageUsage(): Promise<{ used: number; total: number }> {
  const used = await chrome.storage.sync.getBytesInUse(null);
  return { used, total: SYNC_STORAGE_TOTAL };
}

export function onSyncChanged(callback: (changes: MacroChange[]) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;

    const macroChanges: MacroChange[] = [];

    for (const key of Object.keys(changes)) {
      if (key === MACRO_INDEX_KEY) continue;
      if (!key.startsWith('macro_')) continue;

      const id = key.replace('macro_', '');
      const change = changes[key];

      if (!change.oldValue && change.newValue) {
        macroChanges.push({ id, type: 'created' });
      } else if (change.oldValue && !change.newValue) {
        macroChanges.push({ id, type: 'deleted' });
      } else if (change.oldValue && change.newValue) {
        macroChanges.push({ id, type: 'updated' });
      }
    }

    if (macroChanges.length > 0) {
      callback(macroChanges);
    }
  });
}

export function exportMacro(macro: Macro): string {
  const exportData: ExportSchema = {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    macro: {
      name: macro.name,
      targetUrl: macro.targetUrl,
      siteDomain: macro.siteDomain,
      siteIcon: macro.siteIcon,
      actions: macro.actions,
      loopConfig: macro.loopConfig,
    },
  };
  return JSON.stringify(exportData, null, 2);
}

export function importMacro(json: string): Macro {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('Invalid JSON: unable to parse import data');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Invalid import format: expected a JSON object');
  }

  const data = parsed as Record<string, unknown>;

  if (typeof data.version !== 'number') {
    throw new Error('Invalid import format: missing or invalid "version" field');
  }

  if (data.version !== EXPORT_VERSION) {
    throw new Error(
      `Unsupported import version: ${data.version}. Expected version ${EXPORT_VERSION}.`
    );
  }

  if (typeof data.macro !== 'object' || data.macro === null || Array.isArray(data.macro)) {
    throw new Error('Invalid import format: missing or invalid "macro" field');
  }

  const macroData = data.macro as Record<string, unknown>;

  if (typeof macroData.name !== 'string' || macroData.name.length === 0) {
    throw new Error('Invalid import format: macro must have a non-empty "name"');
  }

  if (typeof macroData.targetUrl !== 'string' || macroData.targetUrl.length === 0) {
    throw new Error('Invalid import format: macro must have a non-empty "targetUrl"');
  }

  if (!Array.isArray(macroData.actions)) {
    throw new Error('Invalid import format: macro must have an "actions" array');
  }

  if (typeof macroData.loopConfig !== 'object' || macroData.loopConfig === null) {
    throw new Error('Invalid import format: macro must have a "loopConfig" object');
  }

  const now = Date.now();
  let siteDomain: string;
  try {
    siteDomain = extractDomain(macroData.targetUrl);
  } catch {
    throw new Error('Invalid import format: "targetUrl" is not a valid URL');
  }

  return {
    id: crypto.randomUUID(),
    name: macroData.name,
    targetUrl: macroData.targetUrl,
    siteDomain,
    siteIcon: typeof macroData.siteIcon === 'string' ? macroData.siteIcon : 'globe',
    actions: macroData.actions as Macro['actions'],
    loopConfig: macroData.loopConfig as Macro['loopConfig'],
    createdAt: now,
    updatedAt: now,
  };
}
