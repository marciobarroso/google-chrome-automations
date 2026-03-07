# Design Document: Floating Editor Window

## Overview

This feature extracts the macro editor from the extension popup into a standalone floating window created via `chrome.windows.create()`. The popup retains the macro list (Control Panel), while the editor lives in a dedicated `editor.html` page loaded in a `"popup"`-type Chrome window. The service worker acts as the central message router between the floating editor, the popup, and content scripts.

### Key Design Decisions

1. **Separate HTML entry point** — `editor.html` is a fully independent page with its own script and styles, built as a fourth Vite entry point. This avoids shared-chunk issues required by Chrome MV3.
2. **Service worker as window manager** — The service worker tracks the floating window ID and routes messages (especially `SELECTOR_RESULT`) to the correct recipient. This is necessary because `chrome.runtime.sendMessage` broadcasts to all extension contexts.
3. **Reuse existing modules** — The editor page imports the same `storageService`, `macroManager`, `actionValidator`, and `lucideIcons` modules. The macro editor logic from `macroEditor.ts` is refactored into the new `editor.ts` with adaptations for standalone operation (URL params, `window.close()`).
4. **Single-window enforcement** — The service worker stores the floating window ID and focuses it if a second open request arrives, preventing duplicate editors.

## Architecture

```mermaid
graph TD
    subgraph "Extension Popup"
        CP[Control Panel<br/>popup.html / popup.ts]
    end

    subgraph "Floating Window"
        EP[Editor Page<br/>editor.html / editor.ts]
    end

    subgraph "Background"
        SW[Service Worker<br/>serviceWorker.ts]
    end

    subgraph "Target Page"
        CS[Content Script<br/>index.ts]
        VS[Visual Selector<br/>visualSelector.ts]
    end

    CP -- "OPEN_EDITOR {macroId?}" --> SW
    SW -- "chrome.windows.create()" --> EP
    EP -- "ACTIVATE_SELECTOR" --> SW
    SW -- "inject + ACTIVATE_SELECTOR" --> CS
    CS -- "SELECTOR_RESULT {x,y}" --> SW
    SW -- "chrome.tabs.sendMessage(editorTabId)" --> EP
    EP -- "MACRO_SAVED {macroId}" --> SW
    SW -- "SYNC_CHANGED" --> CP
    EP -- "window.close()" --> EP
```

### Message Flow: Visual Selector Coordination

```mermaid
sequenceDiagram
    participant Editor as Floating Editor
    participant SW as Service Worker
    participant CS as Content Script

    Editor->>SW: ACTIVATE_SELECTOR
    SW->>CS: inject + ACTIVATE_SELECTOR
    Note over CS: User clicks point on page
    CS->>SW: SELECTOR_RESULT {x, y}
    SW->>Editor: SELECTOR_RESULT {x, y} (via tabs.sendMessage)
    Note over Editor: Updates action X/Y fields
```

### Message Flow: Open Editor

```mermaid
sequenceDiagram
    participant Popup as Control Panel
    participant SW as Service Worker
    participant Editor as Floating Editor

    Popup->>SW: OPEN_EDITOR {macroId?}
    alt No existing window
        SW->>Editor: chrome.windows.create(editor.html?macroId=...)
    else Window already open
        SW->>Editor: chrome.windows.update(windowId, {focused: true})
    end
```

## Components and Interfaces

### New Files

#### `src/editor/editor.html`
Standalone HTML page for the macro editor. Contains the same editor UI structure as the current inline editor in `popup.html` (name input, URL input, favicon preview, action palette, action chain list, loop config, save/cancel buttons, error display). Loads `editor.ts` as a module script.

#### `src/editor/editor.ts`
Main script for the floating editor page. Responsibilities:
- Parse `macroId` from `window.location.search` URL parameters
- If `macroId` is present: load macro from storage via `storageService.getMacro()` and populate fields
- If absent: initialize empty editor for new macro creation
- Handle all editor interactions (action palette, action chain, param editing, drag-and-drop reorder)
- On "Select Point" click: send `ACTIVATE_SELECTOR` message to service worker
- Listen for `SELECTOR_RESULT` messages from service worker and update coordinate fields
- On "Save": validate, save via `macroManager`, send `MACRO_SAVED` to service worker, call `window.close()`
- On "Cancel"/"Back": call `window.close()`

#### `src/editor/editor.css`
Styles for the editor page. Largely extracted from `popup.css` — only the editor-specific styles (action palette, chain items, param editors, loop config, error display).

### Modified Files

#### `src/models/messages.ts`
Add new message types to the `Message` union:

```typescript
| { type: 'OPEN_EDITOR'; macroId: string | null }
| { type: 'MACRO_SAVED'; macroId: string }
```

#### `src/background/serviceWorker.ts`
New responsibilities:
- **Window tracking**: Store `editorWindowId: number | null` and `editorTabId: number | null`
- **`OPEN_EDITOR` handler**: 
  - If `editorWindowId` exists and window is still open → focus it via `chrome.windows.update(editorWindowId, { focused: true })`
  - Otherwise → `chrome.windows.create({ url: chrome.runtime.getURL('editor/editor.html?macroId=...'), type: 'popup', width: 420, height: 620 })`
  - Store the returned `windowId` and `tabs[0].id`
- **`SELECTOR_RESULT` routing**: When received from content script, forward to `editorTabId` via `chrome.tabs.sendMessage()` instead of broadcasting via `chrome.runtime.sendMessage()`
- **`MACRO_SAVED` handler**: Broadcast `SYNC_CHANGED` to popup
- **`chrome.windows.onRemoved` listener**: When `editorWindowId` is closed, reset tracking state to `null`
- **`ACTIVATE_SELECTOR` from editor**: Same logic as current, but the sender is now the editor tab

#### `src/popup/popup.ts`
Changes to `handleEdit` and `newMacroBtn` click handler:
- Instead of calling `openEditor()` directly, send `OPEN_EDITOR` message to service worker
- Remove import of `openEditor` and `initEditorEvents` from `macroEditor.ts`
- Remove `initEditorEvents()` call from `init()`
- The inline editor view HTML can remain in `popup.html` but will no longer be shown (Requirement 2.3)

#### `vite.build.config.ts`
Add `editor` entry to the `entries` map:

```typescript
editor: {
  input: path.resolve(__dirname, 'src/editor/editor.ts'),
  outDir: 'dist/editor',
  fileName: 'editor.js',
},
```

#### `scripts/build.sh`
Add editor build step and static file copy:

```bash
BUILD_ENTRY=editor npx vite build --config vite.build.config.ts
cp src/editor/editor.html dist/editor/editor.html
cp src/editor/editor.css dist/editor/editor.css
```

#### `manifest.json`
No changes required. The editor page is an extension page loaded via `chrome.runtime.getURL()`, which is accessible by default. No `web_accessible_resources` entry needed since it's only accessed internally.

## Data Models

### New Message Types

```typescript
// Added to src/models/messages.ts Message union
| { type: 'OPEN_EDITOR'; macroId: string | null }
| { type: 'MACRO_SAVED'; macroId: string }
```

### Service Worker State

```typescript
// Tracked in serviceWorker.ts module scope
let editorWindowId: number | null = null;
let editorTabId: number | null = null;
```

### Editor URL Parameter Schema

The editor page receives its configuration via URL search parameters:

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `macroId` | string (UUID) | No | ID of macro to edit. Absent for new macro creation. |

Example URLs:
- New macro: `chrome-extension://<id>/editor/editor.html`
- Edit macro: `chrome-extension://<id>/editor/editor.html?macroId=abc-123`

### Existing Models (Unchanged)

The `Macro`, `Action`, `LoopConfig`, `MacroSummary`, and `ValidationResult` types in `src/models/types.ts` remain unchanged. The editor page operates on the same data structures.


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Editor URL construction preserves macroId

*For any* optional macroId (string or null), the URL constructed by the OPEN_EDITOR handler should contain `macroId=<value>` as a query parameter if and only if macroId is non-null, and when present, parsing the URL's search params should return the exact same macroId string.

**Validates: Requirements 1.1, 1.2**

### Property 2: Macro save/load round trip

*For any* valid macro (with valid name, targetUrl, actions, and loopConfig), saving it via the editor's save flow and then loading it by ID from storage should produce a macro whose name, targetUrl, actions, and loopConfig are equal to the original values.

**Validates: Requirements 3.3, 4.1**

### Property 3: Single window enforcement

*For any* sequence of OPEN_EDITOR messages, if the service worker already tracks an open editor window (editorWindowId is non-null and the window exists), the handler should focus the existing window and not create a new one — the tracked editorWindowId should remain unchanged.

**Validates: Requirements 4.4**

### Property 4: SELECTOR_RESULT routing to editor tab

*For any* SELECTOR_RESULT message with coordinates `{x, y}` received by the service worker while an editor tab is tracked (editorTabId is non-null), the service worker should forward the message to that specific tab via `chrome.tabs.sendMessage(editorTabId, ...)` and not broadcast it via `chrome.runtime.sendMessage()`.

**Validates: Requirements 5.4, 6.2**

### Property 5: Coordinate fields update from selector result

*For any* coordinate pair `{x, y}` where x and y are non-negative integers, and any action of a coordinate type (MOVE_CURSOR, LEFT_CLICK, RIGHT_CLICK, DOUBLE_CLICK), when the editor receives a SELECTOR_RESULT with those coordinates for that action, the action's x and y fields should be updated to exactly match the received coordinates.

**Validates: Requirements 5.5**

### Property 6: MACRO_SAVED triggers SYNC_CHANGED broadcast

*For any* MACRO_SAVED message with a macroId received by the service worker, the service worker should broadcast a SYNC_CHANGED message (via `chrome.runtime.sendMessage`).

**Validates: Requirements 8.2**

## Error Handling

### Service Worker Errors

| Scenario | Handling |
|----------|----------|
| `chrome.windows.create()` fails | Log error, do not update tracking state. Popup receives no response (timeout). |
| Editor window closed externally while SELECTOR_RESULT arrives | `editorTabId` is null (cleared by `onRemoved` listener). Discard the result silently — no error thrown. (Req 6.4) |
| `chrome.tabs.sendMessage()` to editor tab fails | Catch the error silently. The editor may have been closed between the check and the send. |
| `chrome.windows.update()` fails when focusing existing window | Window may have been closed between check and focus. Clear tracking state, create a new window instead. |

### Editor Page Errors

| Scenario | Handling |
|----------|----------|
| `macroId` URL param references a non-existent macro | Show error message in editor UI, disable save button. User can close the window. |
| Validation fails on save | Display validation errors in the editor error area (same as current inline editor behavior). Do not close the window. |
| `storageService.saveMacro()` throws quota error | Display the quota error message in the editor error area. Do not close the window. |
| `window.close()` fails (some browsers restrict it) | Fallback: show a message asking the user to close the window manually. |

### Popup Errors

| Scenario | Handling |
|----------|----------|
| `chrome.runtime.sendMessage({ type: 'OPEN_EDITOR' })` fails | Show toast error "Could not open editor". |
| SYNC_CHANGED arrives but `loadMacros()` fails | Existing error handling in popup — silent failure, stale list shown. |

## Testing Strategy

### Dual Testing Approach

This feature requires both unit tests and property-based tests:

- **Unit tests**: Verify specific examples, edge cases, integration points, and error conditions
- **Property tests**: Verify universal properties across randomly generated inputs using `fast-check`

### Property-Based Testing Configuration

- **Library**: `fast-check` (already in the project's test dependencies)
- **Runner**: `vitest` (already configured)
- **Minimum iterations**: 100 per property test
- **Tag format**: Each property test must include a comment: `// Feature: floating-editor-window, Property N: <property text>`
- **Each correctness property must be implemented by a single property-based test**

### Unit Tests

| Test | File | What it verifies |
|------|------|-----------------|
| OPEN_EDITOR with null macroId creates window with correct URL (no query param) | `serviceWorker.test.ts` | Req 1.1 |
| OPEN_EDITOR with macroId creates window with macroId in URL | `serviceWorker.test.ts` | Req 1.2 |
| Window dimensions are 420×620 | `serviceWorker.test.ts` | Req 1.3 |
| Editor initializes empty fields when no macroId param | `editor.test.ts` | Req 3.4 |
| Cancel/Back calls window.close() | `editor.test.ts` | Req 4.2 |
| OS close (no save triggered) does not persist data | `editor.test.ts` | Req 4.3 |
| SELECTOR_RESULT discarded when editorTabId is null | `serviceWorker.test.ts` | Req 6.4 (edge case) |
| SELECTOR_RESULT with null coordinates does not update fields | `editor.test.ts` | Req 5.5 (edge case) |
| MACRO_SAVED from editor triggers SYNC_CHANGED | `serviceWorker.test.ts` | Req 8.2 |
| Popup SYNC_CHANGED handler reloads macro list | `popup.test.ts` | Req 8.3 |

### Property-Based Tests

| Property | Test File | Generator Strategy |
|----------|-----------|-------------------|
| P1: Editor URL construction | `editorUrl.property.test.ts` | Generate random strings (including special chars, empty string, UUIDs) for macroId, and null. Build URL, parse it back, verify round-trip. |
| P2: Macro save/load round trip | `macroRoundTrip.property.test.ts` | Generate random Macro objects with arbitrary names, URLs, action chains, loop configs. Save, load by ID, compare. |
| P3: Single window enforcement | `windowManager.property.test.ts` | Generate random sequences of OPEN_EDITOR messages (varying macroId values). With a mock tracking state, verify only one window is ever created. |
| P4: SELECTOR_RESULT routing | `selectorRouting.property.test.ts` | Generate random coordinate pairs and random editorTabId values. Verify the message is sent to the correct tab. |
| P5: Coordinate field update | `coordinateUpdate.property.test.ts` | Generate random {x, y} pairs (non-negative integers) and random coordinate-type actions. Apply the update, verify fields match. |
| P6: MACRO_SAVED → SYNC_CHANGED | `syncBroadcast.property.test.ts` | Generate random macroId strings. Send MACRO_SAVED, verify SYNC_CHANGED is broadcast. |

### Test File Organization

```
src/
├── editor/
│   └── __tests__/
│       ├── editor.test.ts
│       ├── editorUrl.property.test.ts
│       ├── coordinateUpdate.property.test.ts
│       └── macroRoundTrip.property.test.ts
├── background/
│   └── __tests__/
│       ├── serviceWorker.test.ts
│       ├── windowManager.property.test.ts
│       ├── selectorRouting.property.test.ts
│       └── syncBroadcast.property.test.ts
└── popup/
    └── __tests__/
        └── popup.test.ts
```
