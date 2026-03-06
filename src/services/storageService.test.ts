import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ActionType, Macro } from '../models/types';

// --- Chrome storage mock ---
const mockStorage: Record<string, unknown> = {};
const mockListeners: Array<(changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void> = [];

vi.stubGlobal('chrome', {
  storage: {
    sync: {
      get: vi.fn(async (keys: string | string[]) => {
        const result: Record<string, unknown> = {};
        const keyArray = Array.isArray(keys) ? keys : [keys];
        for (const k of keyArray) {
          if (k in mockStorage) result[k] = mockStorage[k];
        }
        return result;
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        Object.assign(mockStorage, items);
      }),
      remove: vi.fn(async (keys: string | string[]) => {
        const keyArray = Array.isArray(keys) ? keys : [keys];
        for (const k of keyArray) delete mockStorage[k];
      }),
      getBytesInUse: vi.fn(async () => JSON.stringify(mockStorage).length),
    },
    onChanged: {
      addListener: vi.fn((cb: (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void) => mockListeners.push(cb)),
    },
  },
});

// Mock crypto.randomUUID
let uuidCounter = 0;
vi.stubGlobal('crypto', {
  randomUUID: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`,
});

import {
  getAllMacros,
  getMacro,
  saveMacro,
  deleteMacro,
  getStorageUsage,
  onSyncChanged,
  exportMacro,
  importMacro,
} from './storageService';

function makeMacro(overrides: Partial<Macro> = {}): Macro {
  return {
    id: 'test-id-1',
    name: 'Test Macro',
    targetUrl: 'https://example.com/page',
    siteDomain: 'example.com',
    siteIcon: 'globe',
    actions: [
      {
        id: 'action-1',
        type: ActionType.LEFT_CLICK,
        position: 0,
        x: 100,
        y: 200,
      },
    ],
    loopConfig: { mode: 'once' },
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

beforeEach(() => {
  // Clear mock storage
  for (const key of Object.keys(mockStorage)) {
    delete mockStorage[key];
  }
  mockListeners.length = 0;
  uuidCounter = 0;
  vi.clearAllMocks();
});

// --- CRUD Operations (Req 1.8) ---
describe('StorageService CRUD operations', () => {
  it('getAllMacros returns empty array when no macros exist', async () => {
    const result = await getAllMacros();
    expect(result).toEqual([]);
  });

  it('saveMacro stores macro and updates index', async () => {
    const macro = makeMacro();
    await saveMacro(macro);

    expect(mockStorage['macro_test-id-1']).toBeDefined();
    expect(mockStorage['macro_index']).toEqual([
      {
        id: 'test-id-1',
        name: 'Test Macro',
        targetUrl: 'https://example.com/page',
        siteDomain: 'example.com',
        siteIcon: 'globe',
        actionCount: 1,
      },
    ]);
  });

  it('getMacro returns stored macro', async () => {
    const macro = makeMacro();
    await saveMacro(macro);

    const retrieved = await getMacro('test-id-1');
    expect(retrieved).not.toBeNull();
    expect(retrieved!.name).toBe('Test Macro');
    expect(retrieved!.actions).toEqual(macro.actions);
  });

  it('getMacro returns null for non-existent id', async () => {
    const result = await getMacro('non-existent');
    expect(result).toBeNull();
  });

  it('saveMacro updates existing macro in index', async () => {
    const macro = makeMacro();
    await saveMacro(macro);

    const updated = makeMacro({ name: 'Updated Macro' });
    await saveMacro(updated);

    const index = mockStorage['macro_index'] as Array<{ name: string }>;
    expect(index).toHaveLength(1);
    expect(index[0].name).toBe('Updated Macro');
  });

  it('deleteMacro removes macro and updates index', async () => {
    const macro = makeMacro();
    await saveMacro(macro);
    await deleteMacro('test-id-1');

    expect(mockStorage['macro_test-id-1']).toBeUndefined();
    const index = mockStorage['macro_index'] as unknown[];
    expect(index).toHaveLength(0);
  });

  it('getAllMacros returns summaries after saving multiple macros', async () => {
    await saveMacro(makeMacro({ id: 'id-1', name: 'Macro 1' }));
    await saveMacro(makeMacro({ id: 'id-2', name: 'Macro 2' }));

    const all = await getAllMacros();
    expect(all).toHaveLength(2);
    expect(all.map((s) => s.name)).toEqual(['Macro 1', 'Macro 2']);
  });
});

// --- Quota exceeded warning (Req 1.9) ---
describe('StorageService quota handling', () => {
  it('throws descriptive error when storage quota is exceeded', async () => {
    vi.mocked(chrome.storage.sync.set).mockRejectedValueOnce(
      new Error('QUOTA_BYTES quota exceeded'),
    );

    const macro = makeMacro();
    await expect(saveMacro(macro)).rejects.toThrow('Storage quota exceeded');
  });

  it('does not throw when storage operation succeeds', async () => {
    const macro = makeMacro();
    await expect(saveMacro(macro)).resolves.toBeUndefined();
  });

  it('getStorageUsage returns used and total bytes', async () => {
    const usage = await getStorageUsage();
    expect(usage).toHaveProperty('used');
    expect(usage).toHaveProperty('total');
    expect(usage.total).toBe(102400);
  });
});

// --- Sync event handling (Req 2.3) ---
describe('StorageService sync events', () => {
  it('onSyncChanged invokes callback for macro changes', () => {
    const callback = vi.fn();
    onSyncChanged(callback);

    expect(mockListeners).toHaveLength(1);

    // Simulate a sync change event
    mockListeners[0](
      {
        macro_abc123: {
          oldValue: undefined,
          newValue: { id: 'abc123', name: 'New' },
        },
      },
      'sync',
    );

    expect(callback).toHaveBeenCalledWith([{ id: 'abc123', type: 'created' }]);
  });

  it('onSyncChanged detects updated macros', () => {
    const callback = vi.fn();
    onSyncChanged(callback);

    mockListeners[0](
      {
        macro_abc123: {
          oldValue: { id: 'abc123', name: 'Old' },
          newValue: { id: 'abc123', name: 'New' },
        },
      },
      'sync',
    );

    expect(callback).toHaveBeenCalledWith([{ id: 'abc123', type: 'updated' }]);
  });

  it('onSyncChanged detects deleted macros', () => {
    const callback = vi.fn();
    onSyncChanged(callback);

    mockListeners[0](
      {
        macro_abc123: {
          oldValue: { id: 'abc123', name: 'Old' },
          newValue: undefined,
        },
      },
      'sync',
    );

    expect(callback).toHaveBeenCalledWith([{ id: 'abc123', type: 'deleted' }]);
  });

  it('onSyncChanged ignores non-sync area changes', () => {
    const callback = vi.fn();
    onSyncChanged(callback);

    mockListeners[0](
      {
        macro_abc123: {
          oldValue: undefined,
          newValue: { id: 'abc123' },
        },
      },
      'local',
    );

    expect(callback).not.toHaveBeenCalled();
  });

  it('onSyncChanged ignores macro_index key changes', () => {
    const callback = vi.fn();
    onSyncChanged(callback);

    mockListeners[0](
      {
        macro_index: {
          oldValue: [],
          newValue: [{ id: 'abc123' }],
        },
      },
      'sync',
    );

    expect(callback).not.toHaveBeenCalled();
  });
});

// --- Import with invalid JSON and invalid structure (Req 14.4) ---
describe('StorageService import validation', () => {
  it('importMacro throws on invalid JSON', () => {
    expect(() => importMacro('not valid json{')).toThrow('Invalid JSON');
  });

  it('importMacro throws on non-object JSON', () => {
    expect(() => importMacro('"just a string"')).toThrow('expected a JSON object');
  });

  it('importMacro throws on missing version field', () => {
    expect(() => importMacro(JSON.stringify({ macro: {} }))).toThrow('missing or invalid "version"');
  });

  it('importMacro throws on unsupported version', () => {
    expect(() =>
      importMacro(JSON.stringify({ version: 99, macro: {} })),
    ).toThrow('Unsupported import version');
  });

  it('importMacro throws on missing macro field', () => {
    expect(() =>
      importMacro(JSON.stringify({ version: 1 })),
    ).toThrow('missing or invalid "macro"');
  });

  it('importMacro throws on missing macro name', () => {
    expect(() =>
      importMacro(
        JSON.stringify({
          version: 1,
          macro: { targetUrl: 'https://example.com', actions: [], loopConfig: { mode: 'once' } },
        }),
      ),
    ).toThrow('non-empty "name"');
  });

  it('importMacro throws on missing actions array', () => {
    expect(() =>
      importMacro(
        JSON.stringify({
          version: 1,
          macro: { name: 'Test', targetUrl: 'https://example.com', loopConfig: { mode: 'once' } },
        }),
      ),
    ).toThrow('"actions" array');
  });

  it('importMacro throws on invalid targetUrl', () => {
    expect(() =>
      importMacro(
        JSON.stringify({
          version: 1,
          macro: {
            name: 'Test',
            targetUrl: 'not-a-url',
            actions: [],
            loopConfig: { mode: 'once' },
          },
        }),
      ),
    ).toThrow('not a valid URL');
  });

  it('importMacro succeeds with valid export data', () => {
    const macro = makeMacro();
    const json = exportMacro(macro);
    const imported = importMacro(json);

    expect(imported.name).toBe('Test Macro');
    expect(imported.targetUrl).toBe('https://example.com/page');
    expect(imported.siteDomain).toBe('example.com');
    expect(imported.id).toBeDefined();
    expect(imported.id).not.toBe(macro.id);
  });
});
