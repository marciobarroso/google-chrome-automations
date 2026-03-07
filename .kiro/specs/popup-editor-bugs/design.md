# Popup & Editor Bugs — Bugfix Design

## Overview

This design addresses five interrelated bugs in the Chrome Task Automation extension's popup and floating editor. The bugs fall into two categories: (1) popup macro list issues caused by leftover HTML, stale editor window URLs, and non-HTTP domain filtering, and (2) editor UX issues where inline parameter editors clutter the action chain list. The fix strategy is to remove dead HTML, update the service worker's `OPEN_EDITOR` handler to navigate the existing editor tab, make domain extraction gracefully handle non-HTTP URLs, and replace the inline param editor with a modal dialog.

## Glossary

- **Bug_Condition (C)**: The set of conditions that trigger each bug — duplicate IDs in popup HTML, stale editor window on re-edit, empty domain on non-HTTP tabs, and inline param editor expansion
- **Property (P)**: The desired correct behavior — clean HTML, updated editor URL, graceful domain fallback, and modal-based action configuration
- **Preservation**: Existing behaviors that must remain unchanged — domain filtering on HTTP tabs, macro CRUD, execution, drag-drop reordering, visual selector, storage sync
- **`extractDomain(url)`**: Function in `src/utils/domainMatcher.ts` that parses a URL hostname via `new URL(url).hostname`; throws on non-HTTP URLs like `chrome://extensions`
- **`handleMessage(OPEN_EDITOR)`**: Case in `src/background/serviceWorker.ts` that opens or focuses the floating editor window
- **`expandedActionIndex`**: Module-level state in `src/editor/editor.ts` tracking which action chain item has its inline param editor expanded
- **`renderActionChain()`**: Function in `src/editor/editor.ts` that renders the action chain list, conditionally appending inline param editors

## Bug Details

### Fault Condition

The bugs manifest across four distinct conditions:

1. **Duplicate IDs**: The popup HTML contains a leftover `editor-view` div (lines 82–170 of `popup.html`) with element IDs identical to those in `editor.html` (`editor-name`, `editor-url`, `action-palette`, `action-chain-list`, `editor-errors`, `loop-count`, `loop-warning`). When `popup.ts` calls `document.getElementById()`, it may resolve to the wrong element.

2. **Stale Editor Window**: When `OPEN_EDITOR` is handled and `editorWindowId !== null`, the handler calls `chrome.windows.update(editorWindowId, { focused: true })` without updating the editor tab's URL to the new `macroId`. The user sees the previously-loaded macro.

3. **Non-HTTP Domain Filtering**: `extractDomain()` throws on non-HTTP URLs. The `init()` function catches this and sets `currentDomain = ''`. Then `loadMacros()` checks `if (currentDomain)` — empty string is falsy, so it falls through to `filteredMacros = allMacros`. However, `renderMacroList()` uses `showAllCheckbox.checked ? allMacros : filteredMacros`. Since `filteredMacros` equals `allMacros` when domain is empty, this actually works — but the empty state message says "No macros for this site" which is misleading on non-HTTP tabs. The real issue is that `getMacrosForDomain('')` would return nothing if called, and the UX should clearly indicate the user is on a non-HTTP tab.

4. **Inline Param Editor**: Clicking a chain item sets `expandedActionIndex` and re-renders the chain with the param editor HTML appended inside the chain item div, pushing other items around and cluttering the list.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type UserInteraction
  OUTPUT: boolean

  // Bug 1: Duplicate IDs
  IF input.context = "popup_load" THEN
    RETURN popupHTML_contains_editorViewDiv()
  END IF

  // Bug 2: Stale editor window
  IF input.context = "open_editor" THEN
    RETURN editorWindowAlreadyOpen
           AND input.requestedMacroId ≠ currentEditorMacroId
  END IF

  // Bug 3: Non-HTTP tab
  IF input.context = "popup_load" THEN
    RETURN NOT input.tabUrl.startsWith("http://")
           AND NOT input.tabUrl.startsWith("https://")
  END IF

  // Bug 4 & 5: Inline param editor
  IF input.context = "action_config" THEN
    RETURN configUIType = "inline"
  END IF

  RETURN false
END FUNCTION
```

### Examples

- **Duplicate IDs**: User opens popup → `document.getElementById('editor-name')` resolves to the hidden `editor-view` copy instead of the intended element → popup behavior is unpredictable
- **Stale Editor**: User edits Macro A → editor opens for Macro A → user closes popup, reopens, clicks edit on Macro B → editor window focuses but still shows Macro A
- **Non-HTTP Tab**: User is on `chrome://extensions` → popup opens → `extractDomain()` throws → `currentDomain = ''` → empty state shows "No macros for this site" even though macros exist
- **Inline Editor**: User clicks "Left Click" action in chain → param editor expands inline with X/Y inputs and Select Point button → chain list items shift, making it hard to see the full chain
- **New Action**: User clicks "Move" in palette → new action added at bottom with inline editor auto-expanded → chain scrolls and layout is disrupted

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Domain filtering on HTTP/HTTPS tabs with "Show All" unchecked must continue to show only domain-matched macros (Req 3.1)
- "Show All" toggle must continue to display all macros regardless of domain (Req 3.2)
- Macro execution, stop, and progress display must work identically (Req 3.3)
- Delete confirmation dialog and deletion must work identically (Req 3.4)
- Export as JSON must work identically (Req 3.5)
- "New Macro" button must continue to open the editor (Req 3.6)
- Action validation and macro persistence to Chrome sync storage must work identically (Req 3.7)
- Drag-and-drop reordering of action chain items must work identically (Req 3.8)
- Visual selector ("Select Point") must continue to work via content script (Req 3.9)
- Save → `MACRO_SAVED` → `SYNC_CHANGED` broadcast must work identically (Req 3.10)

**Scope:**
All inputs that do NOT involve the four bug conditions should be completely unaffected by this fix. This includes:
- Normal HTTP/HTTPS tab popup usage
- First-time editor window opening (no existing window)
- Mouse interactions with action chain items (remove, drag-drop)
- All message types other than `OPEN_EDITOR`

## Hypothesized Root Cause

Based on the bug description and code analysis, the root causes are:

1. **Leftover HTML**: `popup.html` contains a full `editor-view` div (lines 82–170) that duplicates every element ID from `editor.html`. This was likely left over from an earlier design where the editor was embedded in the popup. Since the editor now runs in a separate floating window (`editor.html`), this entire div is dead code.

2. **Missing URL Update in OPEN_EDITOR**: In `serviceWorker.ts` lines 139–148, when `editorWindowId !== null`, the handler only calls `chrome.windows.update(editorWindowId, { focused: true })`. It never updates the editor tab's URL via `chrome.tabs.update(editorTabId, { url: editorUrl })`. The `editorUrl` is correctly computed with the new `macroId` but never applied to the existing tab.

3. **Non-HTTP Domain Handling**: `extractDomain()` uses `new URL(url).hostname` which works for `chrome://` URLs (returns empty string for some, or the scheme-specific host). The `init()` catch block sets `currentDomain = ''`. The `loadMacros()` function actually handles this correctly by falling through to `filteredMacros = allMacros`, but the empty state message "No macros for this site" is misleading. The fix should update the empty state message and ensure the behavior is intentional rather than accidental.

4. **Inline Param Editor Architecture**: `renderActionChain()` conditionally appends `renderParamEditor()` HTML inside each chain item when `expandedActionIndex === i`. This is a deliberate design choice that needs to be replaced with a modal dialog pattern. The `expandedActionIndex` state variable, the expansion logic in `renderActionChain()`, and the click-to-expand handler in `init()` all need to be refactored.

## Correctness Properties

Property 1: Fault Condition — No Duplicate Element IDs in Popup HTML

_For any_ popup HTML load, the document SHALL NOT contain the `editor-view` div, ensuring all element IDs are unique and `document.getElementById()` calls in `popup.ts` resolve unambiguously.

**Validates: Requirements 2.1**

Property 2: Fault Condition — Editor Window Updates to Correct Macro

_For any_ `OPEN_EDITOR` message where an editor window is already open and the requested `macroId` differs from the currently displayed macro, the service worker SHALL update the existing editor tab's URL to include the new `macroId`, so the editor loads the correct macro.

**Validates: Requirements 2.2**

Property 3: Fault Condition — Non-HTTP Tabs Show All Macros

_For any_ popup load on a non-HTTP tab (e.g., `chrome://`, `about:blank`), the system SHALL display all macros (equivalent to "Show All" behavior) and show an appropriate empty state message if no macros exist, rather than showing "No macros for this site."

**Validates: Requirements 2.3**

Property 4: Fault Condition — Modal Action Configuration

_For any_ action chain item click or new action addition in the editor, the system SHALL open a modal dialog for parameter configuration instead of expanding an inline editor within the chain item, keeping the chain list clean with only action type and parameter summary visible.

**Validates: Requirements 2.4, 2.5**

Property 5: Preservation — Existing Popup and Editor Functionality

_For any_ input where none of the bug conditions hold (normal HTTP tab, fresh editor window, no duplicate IDs, non-config interactions), the fixed code SHALL produce exactly the same behavior as the original code, preserving domain filtering, macro CRUD, execution, drag-drop, visual selector, and storage sync.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10**


## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct:

**File**: `src/popup/popup.html`

**Change**: Remove leftover `editor-view` div

**Specific Changes**:
1. **Delete the entire `editor-view` div** (lines 82–170): Remove the `<div id="editor-view" hidden>` block and all its children. This eliminates duplicate IDs (`editor-name`, `editor-url`, `action-palette`, `action-chain-list`, `editor-errors`, `loop-count`, `loop-warning`, `editor-back-btn`, `editor-save-btn`, `editor-title`, etc.).

---

**File**: `src/background/serviceWorker.ts`

**Function**: `handleMessage` — `OPEN_EDITOR` case

**Specific Changes**:
2. **Update editor tab URL when window exists**: After focusing the existing editor window, also call `chrome.tabs.update(editorTabId!, { url: editorUrl })` to navigate the editor tab to the correct macro. This ensures the editor reloads with the new `macroId` query parameter.

```typescript
// Current (buggy):
chrome.windows.update(editorWindowId, { focused: true }).then(() => {
  sendResponse({ ack: true });
})

// Fixed:
chrome.windows.update(editorWindowId, { focused: true }).then(() => {
  if (editorTabId !== null) {
    return chrome.tabs.update(editorTabId, { url: editorUrl });
  }
}).then(() => {
  sendResponse({ ack: true });
})
```

---

**File**: `src/popup/popup.ts`

**Function**: `init` and `renderMacroList`

**Specific Changes**:
3. **Improve non-HTTP tab handling**: When `currentDomain` is empty (non-HTTP tab), update the empty state message to something like "No macros yet. Create one!" instead of "No macros for this site." The filtering logic already falls through to showing all macros, which is correct behavior.

---

**File**: `src/editor/editor.ts`

**Functions**: `renderActionChain`, `init`, and new `openParamModal` / `closeParamModal`

**Specific Changes**:
4. **Remove inline expansion from `renderActionChain()`**: Remove the `expandedActionIndex` check and the `renderParamEditor()` call from within the chain item rendering loop. Chain items should only show the icon, type label, param summary, and remove button.

5. **Add modal dialog for action configuration**: Create a modal overlay (similar to the confirm dialog pattern in `popup.html`) that contains the param editor HTML. When a chain item is clicked, open this modal with the action's param editor. When the modal is closed (save/cancel), update the action and re-render the chain.

6. **Add modal HTML to `editor.html`**: Add a dialog overlay div with a container for dynamically-injected param editor content.

7. **Add modal styles to `editor.css`**: Style the modal overlay, dialog container, header, body, and footer with save/close buttons.

8. **Update palette click handler**: When a new action is added from the palette, immediately open the modal for the new action instead of setting `expandedActionIndex`.

9. **Remove `expandedActionIndex` state**: This variable is no longer needed since expansion is replaced by the modal.

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bugs on unfixed code, then verify the fixes work correctly and preserve existing behavior.

### Exploratory Fault Condition Checking

**Goal**: Surface counterexamples that demonstrate the bugs BEFORE implementing the fix. Confirm or refute the root cause analysis. If we refute, we will need to re-hypothesize.

**Test Plan**: Write tests that verify each bug condition produces incorrect behavior on the unfixed code.

**Test Cases**:
1. **Duplicate ID Test**: Parse `popup.html`, assert that element IDs appearing in the `editor-view` div also appear elsewhere in the document (will fail on unfixed code — IDs are duplicated)
2. **Stale Editor Test**: Mock `chrome.windows.update` and `chrome.tabs.update`, send `OPEN_EDITOR` with a different `macroId` while `editorWindowId` is set, assert `chrome.tabs.update` is called with the new URL (will fail on unfixed code — tabs.update is never called)
3. **Non-HTTP Domain Test**: Call `extractDomain('chrome://extensions')` and verify it throws or returns empty, then verify `loadMacros` behavior when `currentDomain` is empty (will confirm the fallback path)
4. **Inline Editor Test**: Simulate clicking a chain item, assert that a modal opens instead of inline expansion (will fail on unfixed code — inline editor expands)

**Expected Counterexamples**:
- `popup.html` contains 10+ duplicate element IDs between `control-panel-view` and `editor-view`
- `OPEN_EDITOR` handler never calls `chrome.tabs.update` when window exists
- `renderActionChain` appends param editor HTML inside chain items

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed function produces the expected behavior.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := fixedFunction(input)
  ASSERT expectedBehavior(result)
END FOR
```

Specifically:
- For duplicate IDs: Assert `popup.html` has zero duplicate element IDs
- For stale editor: Assert `chrome.tabs.update` is called with correct URL containing new `macroId`
- For non-HTTP tabs: Assert all macros are displayed and empty state message is appropriate
- For modal config: Assert clicking chain item opens modal, chain list remains clean

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed function produces the same result as the original function.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalFunction(input) = fixedFunction(input)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:
- It generates many test cases automatically across the input domain
- It catches edge cases that manual unit tests might miss
- It provides strong guarantees that behavior is unchanged for all non-buggy inputs

**Test Plan**: Observe behavior on UNFIXED code first for normal HTTP tab usage, fresh editor opens, and non-config chain interactions, then write property-based tests capturing that behavior.

**Test Cases**:
1. **Domain Filtering Preservation**: Verify that on HTTP/HTTPS tabs, `loadMacros` with a valid domain still filters correctly — generate random domain/macro combinations and assert filtering matches original behavior
2. **Editor Open Preservation**: Verify that `OPEN_EDITOR` with no existing window still creates a new window with correct URL
3. **Action Chain Rendering Preservation**: Verify that chain items still display correct type labels and param summaries for all action types
4. **Drag-Drop Preservation**: Verify that reordering actions via drag-drop still works correctly after modal refactor
5. **Macro Save Preservation**: Verify that saving a macro from the modal still validates, persists, and broadcasts `MACRO_SAVED`

### Unit Tests

- Test `popup.html` has no duplicate element IDs
- Test `OPEN_EDITOR` handler updates editor tab URL when window exists
- Test `OPEN_EDITOR` handler creates new window when no window exists
- Test `extractDomain` behavior on various URL schemes
- Test `loadMacros` shows all macros when `currentDomain` is empty
- Test `renderActionChain` does not include inline param editors
- Test modal open/close lifecycle for each action type
- Test `getParamSummary` returns correct summaries for all action types

### Property-Based Tests

- Generate random `ActionType` values and verify `getParamSummary` produces a non-empty string for each — preservation of summary display
- Generate random macro lists with random domains and verify `renderMacroList` filtering matches expected behavior for both "Show All" on/off — preservation of domain filtering
- Generate random `OPEN_EDITOR` messages with varying `editorWindowId` states and verify the handler always results in an editor showing the correct `macroId` — fix checking for stale editor
- Generate random action chains and verify `renderActionChain` produces exactly one chain item per action with no inline param editors — fix checking for modal refactor

### Integration Tests

- Test full flow: create macro in editor modal → save → popup refreshes and shows new macro
- Test full flow: edit macro A → close popup → edit macro B with editor still open → editor shows macro B
- Test full flow: open popup on `chrome://extensions` tab → all macros visible → switch to HTTP tab → domain filtering applies
- Test full flow: add action from palette → modal opens → configure params → save → chain shows summary
- Test full flow: click chain item → modal opens → edit params → close → chain updates with new summary
