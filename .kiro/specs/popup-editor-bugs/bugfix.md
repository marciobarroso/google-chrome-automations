# Bugfix Requirements Document

## Introduction

Two bugs were reported after usability testing of the Chrome Task Automation extension:

1. **Popup macro list broken**: After creating a macro in the floating editor window, reopening the popup fails to let users edit or execute macros. The root causes are: (a) the popup HTML contains a leftover `editor-view` div with duplicate element IDs that can interfere with DOM queries, (b) the service worker's `OPEN_EDITOR` handler reuses an existing editor window without updating its URL to the new `macroId`, so clicking "edit" on a different macro just focuses the stale editor, and (c) domain filtering via strict equality on `siteDomain` combined with the "Show All" toggle defaulting to off can hide macros when domains don't match exactly (e.g., non-HTTP tabs like `chrome://extensions`).

2. **Editor action configuration UX is poor**: Clicking an action in the chain expands an inline parameter editor inside the chain item, which clutters the list and makes configuration awkward. Users want a modal/popup dialog for action configuration instead, keeping the chain list clean with just action type and summary.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the popup HTML contains the leftover `editor-view` div with duplicate element IDs (e.g., `editor-name`, `editor-url`, `action-palette`, `action-chain-list`, `editor-errors`, `loop-count`, `loop-warning`) THEN the system has ambiguous DOM element references that can cause unexpected behavior in the popup

1.2 WHEN the user clicks "edit" on a macro in the popup and an editor window is already open for a different macro THEN the system focuses the existing editor window without updating its URL to include the new `macroId`, so the user sees the previously-loaded macro instead of the one they clicked

1.3 WHEN the user is on a non-HTTP tab (e.g., `chrome://extensions`, `about:blank`) and macros exist for real domains THEN the system sets `currentDomain` to empty string (due to `extractDomain()` throwing), and with "Show All" unchecked the filtered list shows no macros, making them appear missing

1.4 WHEN the user clicks on an action chain item in the editor THEN the system expands an inline parameter editor within the chain item, cluttering the action chain list and making configuration difficult

1.5 WHEN the user adds a new action from the palette in the editor THEN the system auto-expands the inline parameter editor on the new chain item, pushing other items around and disrupting the chain view

### Expected Behavior (Correct)

2.1 WHEN the popup HTML is loaded THEN the system SHALL NOT contain the leftover `editor-view` div, eliminating all duplicate element IDs so that DOM queries in `popup.ts` are unambiguous

2.2 WHEN the user clicks "edit" on a macro in the popup and an editor window is already open THEN the system SHALL update the existing editor window's URL to include the correct `macroId` (or close and reopen it) so the user sees the macro they selected

2.3 WHEN the user is on a non-HTTP tab and macros exist THEN the system SHALL gracefully handle the domain extraction failure and still display macros (e.g., by falling back to showing all macros or displaying a helpful empty state that doesn't hide existing macros)

2.4 WHEN the user clicks on an action chain item in the editor THEN the system SHALL open a modal/popup dialog for configuring that action's parameters, keeping the chain list clean with only action type and parameter summary visible

2.5 WHEN the user adds a new action from the palette in the editor THEN the system SHALL open a modal/popup dialog for configuring the new action's parameters instead of expanding inline within the chain list

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the user is on a normal HTTP/HTTPS tab and macros exist for that domain THEN the system SHALL CONTINUE TO filter and display only domain-matched macros when "Show All" is unchecked

3.2 WHEN the user toggles "Show All" to checked THEN the system SHALL CONTINUE TO display all macros regardless of domain

3.3 WHEN the user clicks "execute" on a macro in the popup THEN the system SHALL CONTINUE TO send the `EXECUTE_MACRO` message to the service worker and show execution progress

3.4 WHEN the user clicks "delete" on a macro in the popup THEN the system SHALL CONTINUE TO show a confirmation dialog and delete the macro upon confirmation

3.5 WHEN the user clicks "export" on a macro in the popup THEN the system SHALL CONTINUE TO download the macro as a JSON file

3.6 WHEN the user clicks "New Macro" in the popup THEN the system SHALL CONTINUE TO open the editor window for creating a new macro

3.7 WHEN the user configures action parameters in the editor modal and saves THEN the system SHALL CONTINUE TO validate all actions and persist the macro to Chrome sync storage

3.8 WHEN the user drags and drops action chain items in the editor THEN the system SHALL CONTINUE TO reorder actions correctly

3.9 WHEN the user clicks "Select Point" for a coordinate action THEN the system SHALL CONTINUE TO activate the visual selector and receive coordinates back from the content script

3.10 WHEN the user saves a macro in the editor THEN the system SHALL CONTINUE TO send `MACRO_SAVED` to the service worker, which broadcasts `SYNC_CHANGED` to refresh the popup's macro list

---

## Bug Condition Analysis

### Bug Condition Functions

```pascal
FUNCTION isBugCondition_DuplicateIDs(X)
  INPUT: X of type PopupHTMLState
  OUTPUT: boolean
  
  RETURN X.popupHTML contains element IDs that also exist in the editor-view div
END FUNCTION

FUNCTION isBugCondition_StaleEditor(X)
  INPUT: X of type EditRequest
  OUTPUT: boolean
  
  RETURN X.editorWindowAlreadyOpen = true AND X.requestedMacroId ≠ X.currentEditorMacroId
END FUNCTION

FUNCTION isBugCondition_NonHTTPTab(X)
  INPUT: X of type TabContext
  OUTPUT: boolean
  
  RETURN X.currentTabUrl does NOT start with "http://" or "https://"
END FUNCTION

FUNCTION isBugCondition_InlineEditor(X)
  INPUT: X of type ActionConfigRequest
  OUTPUT: boolean
  
  RETURN X.configUIType = "inline" (always true in current implementation)
END FUNCTION
```

### Property Specifications

```pascal
// Property: Fix Checking - Duplicate IDs Removed
FOR ALL X WHERE isBugCondition_DuplicateIDs(X) DO
  result ← loadPopupHTML'(X)
  ASSERT result.duplicateElementIDs = EMPTY_SET
END FOR

// Property: Fix Checking - Editor Window Updates MacroId
FOR ALL X WHERE isBugCondition_StaleEditor(X) DO
  result ← handleOpenEditor'(X)
  ASSERT result.editorDisplayedMacroId = X.requestedMacroId
END FOR

// Property: Fix Checking - Non-HTTP Tab Shows Macros
FOR ALL X WHERE isBugCondition_NonHTTPTab(X) DO
  result ← loadMacros'(X)
  ASSERT result.displayedMacros.length > 0 OR result.showsHelpfulEmptyState = true
END FOR

// Property: Fix Checking - Modal Action Configuration
FOR ALL X WHERE isBugCondition_InlineEditor(X) DO
  result ← configureAction'(X)
  ASSERT result.configUIType = "modal" AND result.chainListItemsClean = true
END FOR
```

### Preservation Goal

```pascal
// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition_DuplicateIDs(X)
           AND NOT isBugCondition_StaleEditor(X)
           AND NOT isBugCondition_NonHTTPTab(X) DO
  ASSERT F(X) = F'(X)
  // Normal HTTP tab, fresh editor window, no duplicate IDs:
  // domain filtering, macro CRUD, execution, import/export, drag-drop,
  // visual selector, and storage sync all behave identically
END FOR
```
