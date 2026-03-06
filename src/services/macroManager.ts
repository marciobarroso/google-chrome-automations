import { Macro, MacroSummary, Action, LoopConfig } from '../models/types';
import * as storageService from './storageService';
import { validateChain } from './actionValidator';
import { extractDomain } from '../utils/domainMatcher';

export interface MacroEditable {
  name: string;
  targetUrl: string;
  siteIcon: string;
  actions: Action[];
  loopConfig: LoopConfig;
}

export async function createMacro(
  name: string,
  targetUrl: string,
  siteIcon: string
): Promise<Macro> {
  const now = Date.now();
  const macro: Macro = {
    id: crypto.randomUUID(),
    name,
    targetUrl,
    siteDomain: extractDomain(targetUrl),
    siteIcon,
    actions: [],
    loopConfig: { mode: 'once' },
    createdAt: now,
    updatedAt: now,
  };

  await storageService.saveMacro(macro);
  return macro;
}

export async function updateMacro(
  id: string,
  updates: Partial<MacroEditable>
): Promise<Macro> {
  const macro = await storageService.getMacro(id);
  if (!macro) {
    throw new Error(`Macro not found: ${id}`);
  }

  const updated: Macro = { ...macro, ...updates, updatedAt: Date.now() };

  if (updates.targetUrl) {
    updated.siteDomain = extractDomain(updates.targetUrl);
  }

  if (updates.actions) {
    const results = validateChain(updates.actions);
    const invalid = results.filter((r) => !r.isValid);
    if (invalid.length > 0) {
      const allErrors = invalid.flatMap((r) => r.errors);
      throw new Error(`Invalid actions: ${allErrors.join('; ')}`);
    }
  }

  await storageService.saveMacro(updated);
  return updated;
}

export async function renameMacro(id: string, newName: string): Promise<void> {
  const macro = await storageService.getMacro(id);
  if (!macro) {
    throw new Error(`Macro not found: ${id}`);
  }

  macro.name = newName;
  macro.updatedAt = Date.now();
  await storageService.saveMacro(macro);
}

export async function deleteMacro(id: string): Promise<void> {
  await storageService.deleteMacro(id);
}

export async function duplicateMacro(id: string): Promise<Macro> {
  const macro = await storageService.getMacro(id);
  if (!macro) {
    throw new Error(`Macro not found: ${id}`);
  }

  const now = Date.now();
  const duplicate: Macro = {
    ...macro,
    id: crypto.randomUUID(),
    name: `${macro.name} (copy)`,
    createdAt: now,
    updatedAt: now,
  };

  await storageService.saveMacro(duplicate);
  return duplicate;
}

export async function getMacrosForDomain(
  domain: string
): Promise<MacroSummary[]> {
  const all = await storageService.getAllMacros();
  return all.filter((summary) => summary.siteDomain === domain);
}

export async function getAllMacros(): Promise<MacroSummary[]> {
  return storageService.getAllMacros();
}
