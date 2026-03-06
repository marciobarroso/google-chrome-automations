# Implementation Plan: Chrome Task Automation

## Overview

Build a Chrome extension (Manifest V3) for creating, managing, and executing automated action macros on web pages. Implementation proceeds bottom-up: data models and utilities first, then business logic, then UI and integration. TypeScript throughout, with fast-check property-based tests validating correctness properties from the design.

## Tasks

- [x] 1. Project scaffolding and data models
  - [x] 1.1 Initialize project structure and configuration
    - Create `manifest.json` (Manifest V3) with permissions: `storage`, `activeTab`, `scripting`, `tabs`
    - Set up `tsconfig.json`, `package.json` with TypeScript, fast-check, and a test runner (vitest or jest)
    - Create directory structure: `src/`, `src/models/`, `src/services/`, `src/content/`, `src/popup/`, `src/background/`, `src/utils/`
    - _Requirements: 1.8, 2.1_

  - [x] 1.2 Define core data model types and enums
    - Create `src/models/types.ts` with all interfaces: `Macro`, `MacroSummary`, `Action` (union type), `BaseAction`, `ActionType` enum, all 9 action interfaces, `LoopConfig`, `Modifier` type, `ValidationResult`, `ExecutionProgress`, `ExecutionResult`
    - Create `src/models/messages.ts` with the `Message` union type for inter-context communication
    - _Requirements: 1.1, 4.1, 6.4, 7.1, 13.3_

- [x] 2. DomainMatcher and MacroSerializer utilities
  - [x] 2.1 Implement DomainMatcher
    - Create `src/utils/domainMatcher.ts` with `extractDomain(url: string): string` and `matches(macroTargetUrl: string, currentTabUrl: string): boolean`
    - Use the `URL` constructor for domain extraction
    - _Requirements: 1.4, 3.1, 3.2_

  - [x]* 2.2 Write property test: Domain extraction correctness (Property 3)
    - **Property 3: Domain extraction correctness**
    - **Validates: Requirements 1.4**
    - File: `src/utils/domainMatcher.property.test.ts`

  - [x]* 2.3 Write property test: Domain-based macro filtering (Property 4)
    - **Property 4: Domain-based macro filtering**
    - **Validates: Requirements 3.2**
    - File: `src/utils/domainMatcher.property.test.ts`

  - [x]* 2.4 Write unit tests for DomainMatcher
    - Test edge cases: localhost, IP addresses, ports, subdomains, trailing slashes
    - File: `src/utils/domainMatcher.test.ts`
    - _Requirements: 1.4, 3.2_

  - [x] 2.5 Implement MacroSerializer and Pretty Printer
    - Create `src/utils/macroSerializer.ts` with `serialize(macro: Macro): string`, `deserialize(json: string): Macro`, and `prettyPrint(macro: Macro): string`
    - `deserialize` must throw `MacroParseError` on invalid input
    - `prettyPrint` must produce valid, human-readable JSON with indentation
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [x]* 2.6 Write property test: Serialization round-trip (Property 1)
    - **Property 1: Serialization round-trip**
    - **Validates: Requirements 15.1, 15.2, 15.3**
    - File: `src/utils/macroSerializer.property.test.ts`

  - [x]* 2.7 Write property test: Pretty-print produces parseable JSON (Property 2)
    - **Property 2: Pretty-print produces parseable JSON**
    - **Validates: Requirements 15.4**
    - File: `src/utils/macroSerializer.property.test.ts`

- [x] 3. ActionValidator
  - [x] 3.1 Implement ActionValidator
    - Create `src/services/actionValidator.ts` with `validate(action: Action): ValidationResult` and `validateChain(actions: Action[]): ValidationResult[]`
    - Implement per-action-type validation rules as defined in the design (coordinates, scroll amount, wait bounds, text length, key set, loop count)
    - Define the supported key set constant (Enter, Escape, Tab, Backspace, Delete, Arrow keys, Home, End, PageUp, PageDown, F1-F12)
    - _Requirements: 7.2, 8.2, 9.4, 10.3, 11.4, 11.5, 12.2, 13.6_

  - [x]* 3.2 Write property test: Action parameter validation (Property 8)
    - **Property 8: Action parameter validation**
    - **Validates: Requirements 7.2, 8.2, 9.4, 10.3, 11.4, 11.5, 12.2, 13.6**
    - File: `src/services/actionValidator.property.test.ts`
    - Use `fc.oneof` to generate both valid and invalid actions for all 9 types

  - [x]* 3.3 Write unit tests for ActionValidator
    - Test specific invalid inputs: negative coordinates, zero scroll, empty text, missing key, out-of-range wait times
    - File: `src/services/actionValidator.test.ts`
    - _Requirements: 8.2, 9.4, 10.3, 11.4, 11.5, 12.2, 13.6_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Action chain operations
  - [x] 5.1 Implement action chain helpers
    - Create `src/utils/actionChain.ts` with functions: `appendAction(chain, action)`, `reorderAction(chain, fromIndex, toIndex)`, `removeAction(chain, index)`
    - Each function must reindex `position` fields sequentially from 0
    - _Requirements: 4.2, 4.3, 4.5_

  - [x]* 5.2 Write property test: Action chain append (Property 5)
    - **Property 5: Action chain append**
    - **Validates: Requirements 4.2**
    - File: `src/utils/actionChain.property.test.ts`

  - [x]* 5.3 Write property test: Action chain reorder preserves elements (Property 6)
    - **Property 6: Action chain reorder preserves elements**
    - **Validates: Requirements 4.3**
    - File: `src/utils/actionChain.property.test.ts`

  - [x]* 5.4 Write property test: Action chain removal and reindexing (Property 7)
    - **Property 7: Action chain removal and reindexing**
    - **Validates: Requirements 4.5**
    - File: `src/utils/actionChain.property.test.ts`

- [x] 6. StorageService
  - [x] 6.1 Implement StorageService
    - Create `src/services/storageService.ts` implementing the `StorageService` interface
    - Use split key strategy: `macro_index` for `MacroSummary[]`, `macro_{id}` for full `Macro` objects
    - Implement `getAllMacros`, `getMacro`, `saveMacro`, `deleteMacro`, `getStorageUsage`
    - Implement `onSyncChanged` to listen to `chrome.storage.onChanged` events and invoke callback
    - Implement `exportMacro` (delegates to MacroSerializer) and `importMacro` (validates, generates new id/timestamps)
    - Handle quota exceeded errors with descriptive messages
    - _Requirements: 1.8, 1.9, 2.1, 2.2, 2.3, 2.4, 14.1, 14.3, 14.4_

  - [x]* 6.2 Write property test: Import/export round-trip (Property 10)
    - **Property 10: Import/export round-trip**
    - **Validates: Requirements 14.1, 14.3**
    - File: `src/services/importExport.property.test.ts`
    - Verify that name, targetUrl, siteDomain, siteIcon, actions, and loopConfig are preserved; id/createdAt/updatedAt may differ

  - [x]* 6.3 Write unit tests for StorageService
    - Test CRUD operations with mocked `chrome.storage.sync`
    - Test quota exceeded warning (Req 1.9)
    - Test sync event handling
    - Test import with invalid JSON and invalid structure (Req 14.4)
    - File: `src/services/storageService.test.ts`
    - _Requirements: 1.8, 1.9, 2.3, 14.4_

- [x] 7. MacroManager
  - [x] 7.1 Implement MacroManager
    - Create `src/services/macroManager.ts` implementing the `MacroManager` interface
    - `createMacro`: generate UUID, extract domain via DomainMatcher, set timestamps, default loopConfig to `once`, save via StorageService
    - `updateMacro`: load, merge updates, validate actions via ActionValidator, update timestamp, save
    - `renameMacro`, `deleteMacro`, `duplicateMacro`: delegate to StorageService with appropriate logic
    - `getMacrosForDomain`: load index, filter using DomainMatcher
    - `getAllMacros`: return full index
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 3.2, 3.5_

  - [x]* 7.2 Write unit tests for MacroManager
    - Test create with defaults, rename, delete, duplicate, domain filtering
    - File: `src/services/macroManager.test.ts`
    - _Requirements: 1.1, 1.6, 1.7, 3.2_

- [x] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Content script: Executor
  - [x] 9.1 Implement Executor
    - Create `src/content/executor.ts` implementing the `Executor` interface
    - Execute actions sequentially using `dispatchEvent` for mouse/keyboard simulation
    - Implement each action type: MoveCursor (mousemove), LeftClick (click), RightClick (contextmenu), DoubleClick (dblclick), ScrollUp/Down (window.scrollBy), Wait (setTimeout with fixed/random), TypeText (character-by-character input events), PressKey (keydown/keyup with modifiers)
    - Implement loop execution: `once`, `n_times`, `indefinite`
    - Implement `stop()` via a flag checked between actions
    - Report progress via `onProgress` callback after each action
    - Handle errors: catch failures, stop execution, return descriptive `ExecutionResult`
    - _Requirements: 6.1, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 7.4, 7.5, 7.6, 8.1, 9.1, 9.2, 9.3, 10.1, 10.2, 11.1, 11.2, 12.1, 13.4, 13.5_

  - [x]* 9.2 Write property test: Random wait duration within bounds (Property 9)
    - **Property 9: Random wait duration within bounds**
    - **Validates: Requirements 11.2**
    - File: `src/content/executor.property.test.ts`
    - Extract the random duration generator as a pure function for testability

  - [x]* 9.3 Write property test: Loop execution count (Property 11)
    - **Property 11: Loop execution count**
    - **Validates: Requirements 7.4**
    - File: `src/content/executor.property.test.ts`
    - Use small N values (1-20) for test speed; mock action execution to count invocations

  - [x]* 9.4 Write property test: URL match verification before execution (Property 12)
    - **Property 12: URL match verification before execution**
    - **Validates: Requirements 6.1**
    - File: `src/content/executor.property.test.ts`
    - Generate matching and non-matching URL pairs, verify executor allows/blocks accordingly

  - [x]* 9.5 Write unit tests for Executor
    - Test stop signal handling, error on invalid coordinates, completion notification
    - File: `src/content/executor.test.ts`
    - _Requirements: 6.5, 6.6, 6.7, 6.8_

- [x] 10. Content script: VisualSelector
  - [x] 10.1 Implement VisualSelector
    - Create `src/content/visualSelector.ts` implementing the `VisualSelector` interface
    - `activate()`: add crosshair cursor overlay, track mousemove for real-time coordinate tooltip, resolve promise with `{x, y}` on click
    - `deactivate()`: remove overlay and event listeners
    - Handle Escape key to cancel (resolve with `null`)
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [x]* 10.2 Write unit tests for VisualSelector
    - Test coordinate capture on click, Escape cancellation
    - File: `src/content/visualSelector.test.ts`
    - _Requirements: 5.3, 5.4_

- [x] 11. Content script entry point and message handler
  - [x] 11.1 Create content script entry point
    - Create `src/content/index.ts` as the content script entry point
    - Listen for messages from the background service worker via `chrome.runtime.onMessage`
    - Handle `START_EXECUTION`: instantiate Executor, run actions, send progress and completion messages back
    - Handle `STOP_EXECUTION`: call `executor.stop()`
    - Handle `ACTIVATE_SELECTOR`: instantiate VisualSelector, send `SELECTOR_RESULT` back
    - _Requirements: 6.3, 6.6, 5.1_

- [x] 12. Background service worker
  - [x] 12.1 Implement background service worker
    - Create `src/background/serviceWorker.ts`
    - Listen for messages from popup via `chrome.runtime.onMessage`
    - Handle `EXECUTE_MACRO`: load macro from StorageService, get active tab URL via `chrome.tabs.query`, verify URL match, inject content script via `chrome.scripting.executeScript`, send `START_EXECUTION` to content script
    - Handle `URL_MISMATCH` flow: respond to popup, handle `NAVIGATE_AND_EXECUTE` by navigating tab then executing
    - Handle `STOP_EXECUTION`: forward to content script
    - Handle `ACTIVATE_SELECTOR`: inject content script, forward message, relay `SELECTOR_RESULT` back to popup
    - Forward `ACTION_PROGRESS` and `EXECUTION_COMPLETE` from content script to popup
    - Listen to `chrome.storage.onChanged` and broadcast `SYNC_CHANGED` to popup
    - _Requirements: 2.2, 2.3, 6.1, 6.2, 6.3_

- [x] 13. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Popup UI: Control Panel
  - [x] 14.1 Implement Control Panel HTML and base styles
    - Create `src/popup/popup.html` with layout: header, macro list area, "New Macro" button, "Show All" toggle, import button
    - Create `src/popup/popup.css` with styling for macro cards (icon, name, target URL), empty state message, progress indicator, confirmation dialog
    - _Requirements: 3.3, 3.4, 3.5_

  - [x] 14.2 Implement Control Panel logic
    - Create `src/popup/popup.ts`
    - On open: get active tab URL via `chrome.tabs.query`, load macros via MacroManager, filter by domain using DomainMatcher, render list
    - Implement "Show All" toggle to switch between filtered and full list
    - Implement "New Macro" button: open Macro Editor view
    - Implement "Edit", "Rename", "Delete" actions on each macro card
    - "Delete" must show confirmation dialog before proceeding
    - Implement "Execute" button: send `EXECUTE_MACRO` message to service worker
    - Handle `URL_MISMATCH` response: show warning with navigate/cancel options
    - Handle `PROGRESS_UPDATE`: show current action index, total, iteration number
    - Handle `EXECUTION_COMPLETE`: show completion notification
    - Implement "Stop" button during execution
    - Implement "Export" button: get JSON from StorageService, trigger file download
    - Implement "Import" button: open file picker for `.json`, read file, call StorageService.importMacro, handle errors
    - Listen for `SYNC_CHANGED` messages and refresh macro list
    - _Requirements: 1.1, 1.5, 1.6, 1.7, 3.1, 3.2, 3.3, 3.4, 3.5, 6.2, 6.4, 6.5, 6.6, 6.8, 14.1, 14.2, 14.3, 14.4_

- [x] 15. Popup UI: Macro Editor
  - [x] 15.1 Implement Macro Editor view
    - Create `src/popup/macroEditor.ts` (or extend popup.html with a second view)
    - Input fields for macro name, Target URL, Site Icon picker (predefined icon set)
    - Action type palette: display all 9 action types with icons
    - Action chain list: display added actions with icon, type, parameter summary
    - Add action: append to chain with default parameters
    - Remove action: remove from chain, reindex via actionChain helpers
    - Reorder actions: implement drag-and-drop reordering via actionChain helpers
    - Click on action: expand inline parameter editor with type-specific fields
    - "Select Point" button on coordinate actions: send `ACTIVATE_SELECTOR` message, populate x/y on result
    - Loop configuration: radio buttons for once/n_times/indefinite, input for count, warning for indefinite
    - Inline validation: use ActionValidator, show errors next to fields, block save until valid
    - Save: call MacroManager.updateMacro or createMacro, return to Control Panel
    - _Requirements: 1.1, 1.2, 1.3, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 5.1, 5.3, 7.1, 7.2, 7.3, 13.1, 13.2, 13.3_

- [x] 16. Build configuration and final wiring
  - [x] 16.1 Configure build pipeline
    - Set up a bundler (e.g., webpack or vite) to compile TypeScript and produce extension-ready output in a `dist/` folder
    - Configure separate entry points: `popup/popup.ts`, `background/serviceWorker.ts`, `content/index.ts`
    - Copy `manifest.json`, `popup.html`, `popup.css`, and icon assets to `dist/`
    - Add `build` and `test` scripts to `package.json`
    - _Requirements: 1.8, 2.1_

  - [x] 16.2 Wire manifest.json with built outputs
    - Update `manifest.json` to reference built files: `popup.html`, `service_worker`, content script paths
    - Declare `content_scripts` with `matches: ["<all_urls>"]` or use programmatic injection only
    - Verify all Chrome API permissions are declared
    - _Requirements: 1.8_

- [x] 17. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests use fast-check and follow the `*.property.test.ts` naming convention
- Checkpoints ensure incremental validation at logical boundaries
- The implementation proceeds bottom-up: models → utilities → services → content scripts → background → UI → build
