import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ActionType, Macro, MacroSummary } from '../models/types';

// Mock crypto.randomUUID
let uuidCounter = 0;
vi.stubGlobal('crypto', {
  randomUUID: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`,
});

// Mock storageService
vi.mock('./storageService', () => ({
  getAllMacros: vi.fn(),
  getMacro: vi.fn(),
  saveMacro: vi.fn(),
  deleteMacro: vi.fn(),
}));

// Mock domainMatcher
vi.mock('../utils/domainMatcher', () => ({
  extractDomain: vi.fn((url: string) => new URL(url).hostname),
}));

// Mock actionValidator
vi.mock('./actionValidator', () => ({
  validateChain: vi.fn(() => []),
}));

import * as storageService from './storageService';
import {
  createMacro,
  renameMacro,
  deleteMacro,
  duplicateMacro,
  getMacrosForDomain,
  getAllMacros,
} from './macroManager';

function makeMacro(overrides: Partial<Macro> = {}): Macro {
  return {
    id: 'existing-id',
    name: 'Existing Macro',
    targetUrl: 'https://example.com/page',
    siteDomain: 'example.com',
    siteIcon: 'globe',
    actions: [],
    loopConfig: { mode: 'once' },
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

beforeEach(() => {
  uuidCounter = 0;
  vi.clearAllMocks();
  vi.mocked(storageService.saveMacro).mockResolvedValue(undefined);
  vi.mocked(storageService.deleteMacro).mockResolvedValue(undefined);
});

// --- Create with defaults (Req 1.1) ---
describe('MacroManager.createMacro', () => {
  it('creates a macro with correct defaults', async () => {
    const macro = await createMacro('My Macro', 'https://example.com/page', 'globe');

    expect(macro.name).toBe('My Macro');
    expect(macro.targetUrl).toBe('https://example.com/page');
    expect(macro.siteDomain).toBe('example.com');
    expect(macro.siteIcon).toBe('globe');
    expect(macro.actions).toEqual([]);
    expect(macro.loopConfig).toEqual({ mode: 'once' });
    expect(macro.id).toBeDefined();
    expect(macro.createdAt).toBeGreaterThan(0);
    expect(macro.updatedAt).toBeGreaterThan(0);
  });

  it('saves the created macro via storageService', async () => {
    await createMacro('Test', 'https://test.com', 'code');
    expect(storageService.saveMacro).toHaveBeenCalledTimes(1);
  });

  it('extracts domain from targetUrl', async () => {
    const macro = await createMacro('Test', 'https://sub.domain.org/path', 'work');
    expect(macro.siteDomain).toBe('sub.domain.org');
  });
});

// --- Rename (Req 1.6) ---
describe('MacroManager.renameMacro', () => {
  it('renames an existing macro', async () => {
    vi.mocked(storageService.getMacro).mockResolvedValue(makeMacro());

    await renameMacro('existing-id', 'New Name');

    expect(storageService.saveMacro).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New Name' }),
    );
  });

  it('throws when macro not found', async () => {
    vi.mocked(storageService.getMacro).mockResolvedValue(null);

    await expect(renameMacro('missing', 'Name')).rejects.toThrow('Macro not found');
  });

  it('updates the updatedAt timestamp', async () => {
    vi.mocked(storageService.getMacro).mockResolvedValue(makeMacro({ updatedAt: 1000 }));

    await renameMacro('existing-id', 'New Name');

    const savedMacro = vi.mocked(storageService.saveMacro).mock.calls[0][0];
    expect(savedMacro.updatedAt).toBeGreaterThan(1000);
  });
});

// --- Delete (Req 1.7) ---
describe('MacroManager.deleteMacro', () => {
  it('delegates to storageService.deleteMacro', async () => {
    await deleteMacro('some-id');
    expect(storageService.deleteMacro).toHaveBeenCalledWith('some-id');
  });
});

// --- Duplicate ---
describe('MacroManager.duplicateMacro', () => {
  it('creates a copy with new id and "(copy)" suffix', async () => {
    vi.mocked(storageService.getMacro).mockResolvedValue(
      makeMacro({
        name: 'Original',
        actions: [
          { id: 'a1', type: ActionType.LEFT_CLICK, position: 0, x: 10, y: 20 },
        ],
      }),
    );

    const dup = await duplicateMacro('existing-id');

    expect(dup.name).toBe('Original (copy)');
    expect(dup.id).not.toBe('existing-id');
    expect(dup.actions).toEqual([
      { id: 'a1', type: ActionType.LEFT_CLICK, position: 0, x: 10, y: 20 },
    ]);
    expect(storageService.saveMacro).toHaveBeenCalledTimes(1);
  });

  it('throws when macro not found', async () => {
    vi.mocked(storageService.getMacro).mockResolvedValue(null);
    await expect(duplicateMacro('missing')).rejects.toThrow('Macro not found');
  });
});

// --- Domain filtering (Req 3.2) ---
describe('MacroManager.getMacrosForDomain', () => {
  it('returns only macros matching the given domain', async () => {
    const summaries: MacroSummary[] = [
      { id: '1', name: 'A', targetUrl: 'https://example.com', siteDomain: 'example.com', siteIcon: 'globe', actionCount: 1 },
      { id: '2', name: 'B', targetUrl: 'https://other.com', siteDomain: 'other.com', siteIcon: 'work', actionCount: 2 },
      { id: '3', name: 'C', targetUrl: 'https://example.com/path', siteDomain: 'example.com', siteIcon: 'code', actionCount: 3 },
    ];
    vi.mocked(storageService.getAllMacros).mockResolvedValue(summaries);

    const result = await getMacrosForDomain('example.com');

    expect(result).toHaveLength(2);
    expect(result.map((s) => s.id)).toEqual(['1', '3']);
  });

  it('returns empty array when no macros match', async () => {
    const summaries: MacroSummary[] = [
      { id: '1', name: 'A', targetUrl: 'https://other.com', siteDomain: 'other.com', siteIcon: 'globe', actionCount: 1 },
    ];
    vi.mocked(storageService.getAllMacros).mockResolvedValue(summaries);

    const result = await getMacrosForDomain('example.com');
    expect(result).toEqual([]);
  });
});

// --- getAllMacros ---
describe('MacroManager.getAllMacros', () => {
  it('delegates to storageService.getAllMacros', async () => {
    const summaries: MacroSummary[] = [
      { id: '1', name: 'A', targetUrl: 'https://example.com', siteDomain: 'example.com', siteIcon: 'globe', actionCount: 1 },
    ];
    vi.mocked(storageService.getAllMacros).mockResolvedValue(summaries);

    const result = await getAllMacros();
    expect(result).toEqual(summaries);
  });
});
