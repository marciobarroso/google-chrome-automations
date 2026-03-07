# Implementation Plan: Floating Editor Window

## Overview

Extract the macro editor from the extension popup into a standalone floating Chrome window. The implementation proceeds incrementally: message types and build config first, then the editor page, service worker window management, popup delegation, visual selector coordination, and finally macro list sync. Each step builds on the previous and wires into the existing codebase.

## Tasks

- [x] 1. Add new message types and update build configuration
  - [x] 1.1 Add `OPEN_EDITOR` and `MACRO_SAVED` message types to `src/models/messages.ts`
    - Add `| { type: 'OPEN_EDITOR'; macroId: string | null }` and `| { type: 'MACRO_SAVED'; macroId: string }` to the `Message` union
    - _Requirements: 1.1, 1.2, 8.1_

  - [x] 1.2 Add `editor` entry point to `vite.build.config.ts`
    - Add `editor` key to the `entries` map: `{ input: path.resolve(__dirname, 'src/editor/editor.ts'), outDir: 'dist/editor', fileName: 'editor.js' }`
    - Update the error message to include `editor` in the valid entry list
    - _Requirements: 7.2_

  - [x] 1.3 Add editor build step and static file copy to `scripts/build.sh`
    - Add `BUILD_ENTRY=editor npx vite build --config vite.build.config.ts` after the content build
    - Add `cp src/editor/editor.html dist/editor/editor.html` and `cp src/editor/editor.css dist/editor/editor.css` to the static file copy section
    - _Requirements: 7.2, 7.3_

- [x] 2. Create the Editor Page (HTML, CSS, TypeScript)
  - [x] 2.1 Create `src/editor/editor.html`
    - Standalone HTML page with the macro editor UI: name input, URL input, favicon preview, action palette, action chain list, loop config, save/cancel buttons, error display area
    - Load `editor.ts` as a module script via `<script type="module" src="editor.ts"></script>`
    - Link `editor.css` stylesheet
    - _Requirements: 3.1, 3.2_

  - [x] 2.2 Create `src/editor/editor.css`
    - Extract editor-specific styles from `src/popup/popup.css` (action palette, chain items, param editors, loop config, error display)
    - Include base layout styles for the standalone page (body margin, font, background)
    - _Requirements: 3.1_

  - [x] 2.3 Create `src/editor/editor.ts`
    - Parse `macroId` from `window.location.search` URL parameters
    - If `macroId` present: load macro from storage via `storageService.getMacro()` and populate editor fields
    - If absent: initialize empty editor for new macro creation
    - Handle all editor interactions: action palette clicks, action chain management, param editing, drag-and-drop reorder
    - On "Save": validate via `actionValidator`, save via `macroManager`, send `MACRO_SAVED` message to service worker, call `window.close()`
    - On "Cancel"/"Back": call `window.close()`
    - On "Select Point": send `ACTIVATE_SELECTOR` message to service worker
    - Listen for incoming `SELECTOR_RESULT` messages and update the corresponding action's X/Y fields
    - Import and reuse existing modules: `storageService`, `macroManager`, `actionValidator`, `lucideIcons`
    - _Requirements: 3.2, 3.3, 3.4, 4.1, 4.2, 5.1, 5.5_

  - [x]* 2.4 Write unit tests for editor initialization and lifecycle in `src/editor/__tests__/editor.test.ts`
    - Test: editor initializes empty fields when no macroId param (Req 3.4)
    - Test: Cancel/Back calls `window.close()` (Req 4.2)
    - Test: OS close (no save triggered) does not persist data (Req 4.3)
    - Test: SELECTOR_RESULT with null coordinates does not update fields (Req 5.5 edge case)
    - _Requirements: 3.4, 4.2, 4.3, 5.5_

  - [x]* 2.5 Write property test for editor URL construction in `src/editor/__tests__/editorUrl.property.test.ts`
    - **Property 1: Editor URL construction preserves macroId**
    - // Feature: floating-editor-window, Property 1: Editor URL construction preserves macroId
    - Generate random strings (including special chars, empty string, UUIDs) for macroId, and null. Build URL, parse it back, verify round-trip.
    - **Validates: Requirements 1.1, 1.2**

  - [x]* 2.6 Write property test for coordinate field update in `src/editor/__tests__/coordinateUpdate.property.test.ts`
    - **Property 5: Coordinate fields update from selector result**
    - // Feature: floating-editor-window, Property 5: Coordinate fields update from selector result
    - Generate random {x, y} pairs (non-negative integers) and random coordinate-type actions (MOVE_CURSOR, LEFT_CLICK, RIGHT_CLICK, DOUBLE_CLICK). Apply the update, verify fields match.
    - **Validates: Requirements 5.5**

  - [x]* 2.7 Write property test for macro save/load round trip in `src/editor/__tests__/macroRoundTrip.property.test.ts`
    - **Property 2: Macro save/load round trip**
    - // Feature: floating-editor-window, Property 2: Macro save/load round trip
    - Generate random Macro objects with arbitrary names, URLs, action chains, loop configs. Save, load by ID, compare name, targetUrl, actions, and loopConfig.
    - **Validates: Requirements 3.3, 4.1**

- [x] 3. Checkpoint - Verify editor page builds and tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement service worker window management
  - [x] 4.1 Add floating window tracking state to `src/background/serviceWorker.ts`
    - Add module-scope variables: `let editorWindowId: number | null = null` and `let editorTabId: number | null = null`
    - Add `chrome.windows.onRemoved` listener that resets both to `null` when `editorWindowId` matches
    - _Requirements: 6.1_

  - [x] 4.2 Add `OPEN_EDITOR` message handler to `src/background/serviceWorker.ts`
    - If `editorWindowId` is non-null and window still exists: focus via `chrome.windows.update(editorWindowId, { focused: true })`
    - If focus fails (window was closed between check and focus): clear tracking state, create new window
    - Otherwise: create window via `chrome.windows.create({ url: chrome.runtime.getURL('editor/editor.html?macroId=...'), type: 'popup', width: 420, height: 620 })`
    - Store returned `windowId` and `tabs[0].id` in tracking state
    - If macroId is null, omit the query parameter from the URL
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 4.4_

  - [x] 4.3 Update `SELECTOR_RESULT` routing in `src/background/serviceWorker.ts`
    - When `editorTabId` is non-null: forward `SELECTOR_RESULT` to editor tab via `chrome.tabs.sendMessage(editorTabId, message)` instead of broadcasting
    - When `editorTabId` is null: discard the result silently (no error)
    - Keep existing broadcast for `ACTION_PROGRESS` and `EXECUTION_COMPLETE`
    - _Requirements: 5.4, 6.2, 6.4_

  - [x] 4.4 Add `MACRO_SAVED` handler to `src/background/serviceWorker.ts`
    - On receiving `MACRO_SAVED`: broadcast `SYNC_CHANGED` message via `chrome.runtime.sendMessage()`
    - _Requirements: 8.2_

  - [x]* 4.5 Write unit tests for service worker window management in `src/background/__tests__/serviceWorker.test.ts`
    - Test: OPEN_EDITOR with null macroId creates window with correct URL (no query param) (Req 1.1)
    - Test: OPEN_EDITOR with macroId creates window with macroId in URL (Req 1.2)
    - Test: Window dimensions are 420×620 (Req 1.3)
    - Test: SELECTOR_RESULT discarded when editorTabId is null (Req 6.4)
    - Test: MACRO_SAVED from editor triggers SYNC_CHANGED (Req 8.2)
    - _Requirements: 1.1, 1.2, 1.3, 6.4, 8.2_

  - [x]* 4.6 Write property test for single window enforcement in `src/background/__tests__/windowManager.property.test.ts`
    - **Property 3: Single window enforcement**
    - // Feature: floating-editor-window, Property 3: Single window enforcement
    - Generate random sequences of OPEN_EDITOR messages (varying macroId values). With a mock tracking state, verify only one window is ever created and editorWindowId remains unchanged.
    - **Validates: Requirements 4.4**

  - [x]* 4.7 Write property test for SELECTOR_RESULT routing in `src/background/__tests__/selectorRouting.property.test.ts`
    - **Property 4: SELECTOR_RESULT routing to editor tab**
    - // Feature: floating-editor-window, Property 4: SELECTOR_RESULT routing to editor tab
    - Generate random coordinate pairs and random editorTabId values. Verify the message is sent to the correct tab via `chrome.tabs.sendMessage(editorTabId, ...)` and not broadcast.
    - **Validates: Requirements 5.4, 6.2**

  - [x]* 4.8 Write property test for MACRO_SAVED → SYNC_CHANGED in `src/background/__tests__/syncBroadcast.property.test.ts`
    - **Property 6: MACRO_SAVED triggers SYNC_CHANGED broadcast**
    - // Feature: floating-editor-window, Property 6: MACRO_SAVED triggers SYNC_CHANGED broadcast
    - Generate random macroId strings. Send MACRO_SAVED, verify SYNC_CHANGED is broadcast via `chrome.runtime.sendMessage`.
    - **Validates: Requirements 8.2**

- [x] 5. Checkpoint - Verify service worker changes and tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Update popup to delegate editor opening and handle sync
  - [x] 6.1 Modify `src/popup/popup.ts` to send `OPEN_EDITOR` message instead of opening inline editor
    - Update `handleEdit(macroId)` to send `{ type: 'OPEN_EDITOR', macroId }` via `chrome.runtime.sendMessage()`
    - Update "New Macro" button click handler to send `{ type: 'OPEN_EDITOR', macroId: null }` via `chrome.runtime.sendMessage()`
    - Remove import of `openEditor` and `initEditorEvents` from `macroEditor.ts` (if present)
    - Remove `initEditorEvents()` call from `init()` (if present)
    - The inline editor view in `popup.html` will no longer be shown
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 6.2 Add `SYNC_CHANGED` listener in `src/popup/popup.ts`
    - Listen for `SYNC_CHANGED` messages via `chrome.runtime.onMessage`
    - On receiving `SYNC_CHANGED`: call `loadMacros()` to reload and re-render the macro list
    - _Requirements: 8.3_

  - [x]* 6.3 Write unit test for popup SYNC_CHANGED handler in `src/popup/__tests__/popup.test.ts`
    - Test: Popup SYNC_CHANGED handler reloads macro list (Req 8.3)
    - _Requirements: 8.3_

- [x] 7. Final checkpoint - Ensure all tests pass and build succeeds
  - Ensure all tests pass (`npm test`), build succeeds (`npm run build`), and lint passes (`npm run lint`)
  - Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The editor page reuses existing modules (storageService, macroManager, actionValidator, lucideIcons) to avoid duplication
