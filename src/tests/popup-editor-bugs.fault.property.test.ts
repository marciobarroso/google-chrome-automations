/**
 * Bug Condition Exploration Tests — Popup & Editor Bugs
 *
 * These tests encode the EXPECTED (correct) behavior.
 * On UNFIXED code they MUST FAIL — failure confirms the bugs exist.
 * DO NOT fix the code or tests when they fail.
 *
 * Validates: Requirements 1.1, 1.2, 1.3
 */
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('Bug Condition Exploration — Popup & Editor Bugs', () => {
  /**
   * Test 1 — Leftover editor-view div
   * Parse popup.html and assert it does NOT contain the leftover editor-view div.
   * The editor now runs in a separate editor.html window, so this div is dead code
   * that introduces IDs (editor-name, editor-url, action-palette, action-chain-list,
   * editor-errors, loop-count, loop-warning) which can interfere with DOM queries
   * if popup.ts ever references them.
   * On unfixed code this FAILS because the editor-view div is still present.
   *
   * **Validates: Requirements 1.1**
   */
  it('popup.html should not contain the leftover editor-view div', () => {
    const popupHtmlPath = path.resolve(__dirname, '..', 'popup', 'popup.html');
    const html = fs.readFileSync(popupHtmlPath, 'utf-8');

    // The editor-view div should not exist in popup.html — it's dead code
    const hasEditorView = /id=["']editor-view["']/.test(html);

    expect(
      hasEditorView,
      'popup.html should not contain the leftover editor-view div — the editor runs in a separate editor.html window'
    ).toBe(false);
  });

  /**
   * Test 2 — Stale Editor Window
   * Read serviceWorker.ts source and assert that the OPEN_EDITOR handler,
   * when editorWindowId is not null, calls chrome.tabs.update to navigate
   * the editor tab to the new URL.
   * On unfixed code this FAILS because the handler only calls chrome.windows.update
   * (focus) without calling chrome.tabs.update.
   *
   * **Validates: Requirements 1.2**
   */
  it('OPEN_EDITOR handler should call chrome.tabs.update when editor window exists', () => {
    const swPath = path.resolve(__dirname, '..', 'background', 'serviceWorker.ts');
    const source = fs.readFileSync(swPath, 'utf-8');

    // Extract the OPEN_EDITOR case block from the source
    const openEditorStart = source.indexOf("case 'OPEN_EDITOR':");
    expect(openEditorStart, 'OPEN_EDITOR case not found in serviceWorker.ts').toBeGreaterThan(-1);

    // Find the end of the OPEN_EDITOR case (next top-level case or default)
    const afterOpenEditor = source.slice(openEditorStart);
    const nextCaseMatch = afterOpenEditor.match(/\n\s{4}case\s+'[A-Z]/);
    const defaultMatch = afterOpenEditor.match(/\n\s{4}default:/);
    const endOffset = Math.min(
      nextCaseMatch?.index ?? Infinity,
      defaultMatch?.index ?? Infinity
    );
    const openEditorBlock = afterOpenEditor.slice(0, endOffset === Infinity ? undefined : endOffset);

    // Within the "editorWindowId !== null" branch, assert chrome.tabs.update is called
    const windowExistsBranch = openEditorBlock.includes('editorWindowId !== null');
    expect(windowExistsBranch, 'OPEN_EDITOR should check editorWindowId !== null').toBe(true);

    const callsTabsUpdate = openEditorBlock.includes('chrome.tabs.update');
    expect(
      callsTabsUpdate,
      'OPEN_EDITOR handler should call chrome.tabs.update to navigate the editor tab when window already exists'
    ).toBe(true);
  });

  /**
   * Test 3 — Non-HTTP Tab Empty State
   * Read popup.html and check the empty state message text.
   * Assert it does NOT contain "No macros for this site" (which is misleading on non-HTTP tabs).
   * On unfixed code this FAILS because the message says "No macros for this site. Create one?"
   *
   * **Validates: Requirements 1.3**
   */
  it('empty state message should not say "No macros for this site"', () => {
    const popupHtmlPath = path.resolve(__dirname, '..', 'popup', 'popup.html');
    const html = fs.readFileSync(popupHtmlPath, 'utf-8');

    // Extract the empty-state message content
    const emptyStateMatch = html.match(/<div[^>]*id=["']empty-state["'][^>]*>[\s\S]*?<\/div>/);
    expect(emptyStateMatch, 'empty-state div not found in popup.html').toBeTruthy();

    const emptyStateHtml = emptyStateMatch![0];

    expect(
      emptyStateHtml,
      'Empty state message should not contain "No macros for this site" — it is misleading on non-HTTP tabs'
    ).not.toContain('No macros for this site');
  });
});
