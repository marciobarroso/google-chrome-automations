# Design Document: Chrome Task Automation

## Overview

This document describes the technical design for a Google Chrome extension that enables users to create, manage, and execute automated action chains (macros) on web pages. The extension follows Chrome's Manifest V3 architecture, using a popup UI as the Control Panel, content scripts for page interaction, and a background service worker for orchestration.

The core workflow is: user creates a macro → composes an action chain → associates it with a target URL → executes it on the matching page. Macros are persisted via `chrome.storage.sync` for cross-device availability.

### Key Design Decisions

1. **Manifest V3**: Required for new Chrome extensions. Uses service workers instead of background pages.
2. **chrome.storage.sync**: Chosen over `chrome.storage.local` to satisfy cross-device synchronization (Requirement 2). Imposes a 100KB total / 8KB per item limit.
3. **Content Script injection**: Required for Visual Selector and Executor to interact with page DOM.
4. **Message passing**: Communication between popup, background service worker, and content scripts uses `chrome.runtime.sendMessage` and `chrome.tabs.sendMessage`.
5. **TypeScript**: Chosen for type safety across the extension codebase, aligning with the project's `.test.ts` convention.

## Architecture

The extension follows Chrome's standard multi-context architecture with three execution contexts communicating via message passing.

```mermaid
graph TB
    subgraph "Chrome Extension Contexts"
        P[Popup / Control Panel]
        BG[Background Service Worker]
        CS[Content Script]
    end

    subgraph "Chrome APIs"
        SS[chrome.storage.sync]
        TA[chrome.tabs]
        SC[chrome.scripting]
    end

    P -->|chrome.runtime.sendMessage| BG
    BG -->|chrome.tabs.sendMessage| CS
    CS -->|chrome.runtime.sendMessage| BG
    BG -->|response| P
    BG --> SS
    BG --> TA
    BG --> SC
    P --> SS

    subgraph "Content Script Modules"
        EX[Executor]
        VS[Visual Selector]
    end

    CS --> EX
    CS --> VS
```

### Context Responsibilities

| Context | Responsibility |
|---------|---------------|
| **Popup (Control Panel)** | Macro list UI, filtering by domain, create/edit/delete/rename, import/export triggers, execution controls |
| **Background Service Worker** | Storage orchestration, message routing, tab URL detection, sync event handling |
| **Content Script** | Action execution on page, visual coordinate selection, DOM interaction |

### Message Flow: Macro Execution

```mermaid
sequenceDiagram
    participant P as Popup
    participant BG as Service Worker
    participant CS as Content Script

    P->>BG: EXECUTE_MACRO { macroId }
    BG->>BG: Load macro from storage
    BG->>BG: Verify active tab URL matches Target_URL
    alt URL mismatch
        BG-->>P: URL_MISMATCH { targetUrl, currentUrl }
        P->>BG: NAVIGATE_AND_EXECUTE or CANCEL
    end
    BG->>CS: START_EXECUTION { actions, loop }
    loop For each iteration
        loop For each action
            CS->>CS: Execute action
            CS-->>BG: ACTION_PROGRESS { index, total, iteration }
            BG-->>P: PROGRESS_UPDATE
        end
    end
    CS-->>BG: EXECUTION_COMPLETE
    BG-->>P: EXECUTION_COMPLETE
```


## Components and Interfaces

### 1. StorageService

Encapsulates all `chrome.storage.sync` operations. Handles serialization, deserialization, quota checking, and sync event listening.

```typescript
interface StorageService {
  getAllMacros(): Promise<Macro[]>;
  getMacro(id: string): Promise<Macro | null>;
  saveMacro(macro: Macro): Promise<void>;
  deleteMacro(id: string): Promise<void>;
  getStorageUsage(): Promise<{ used: number; total: number }>;
  onSyncChanged(callback: (changes: MacroChange[]) => void): void;
  exportMacro(macro: Macro): string; // JSON string
  importMacro(json: string): Macro; // throws on invalid
}
```

**Quota strategy**: Each macro is stored as a separate key (`macro_{id}`) to stay within the 8KB per-item limit. A `macro_index` key stores the list of macro IDs and lightweight metadata (name, domain, icon) for fast listing without loading full macro data.

### 2. MacroManager

Business logic layer for macro CRUD operations. Validates inputs, delegates to StorageService.

```typescript
interface MacroManager {
  createMacro(name: string, targetUrl: string, siteIcon: string): Promise<Macro>;
  updateMacro(id: string, updates: Partial<MacroEditable>): Promise<Macro>;
  renameMacro(id: string, newName: string): Promise<void>;
  deleteMacro(id: string): Promise<void>;
  getMacrosForDomain(domain: string): Promise<MacroSummary[]>;
  getAllMacros(): Promise<MacroSummary[]>;
  duplicateMacro(id: string): Promise<Macro>;
}
```

### 3. ActionValidator

Validates action parameters before saving. Each action type has specific validation rules.

```typescript
interface ActionValidator {
  validate(action: Action): ValidationResult;
  validateChain(actions: Action[]): ValidationResult[];
}

interface ValidationResult {
  isValid: boolean;
  errors: string[];
}
```

**Validation rules per action type:**

| Action Type | Validation Rules |
|-------------|-----------------|
| Move Cursor | x, y: non-negative integers |
| Left/Right/Double Click | x, y: non-negative integers |
| Scroll Up/Down | amount: positive integer > 0 |
| Wait (Fixed) | time: integer between 100 and 60000 ms |
| Wait (Random) | min, max: positive numbers; min < max |
| Type Text | text: at least 1 character |
| Press Key | key: must be from supported key set; modifiers: valid modifier array |

### 4. Executor

Runs inside the content script. Executes actions sequentially, reports progress, handles errors and stop signals.

```typescript
interface Executor {
  execute(actions: Action[], loopConfig: LoopConfig): Promise<ExecutionResult>;
  stop(): void;
  onProgress(callback: (progress: ExecutionProgress) => void): void;
}

interface ExecutionProgress {
  currentActionIndex: number;
  totalActions: number;
  currentIteration: number;
  totalIterations: number | null; // null = indefinite
}

interface ExecutionResult {
  status: 'completed' | 'stopped' | 'error';
  completedActions: number;
  completedIterations: number;
  error?: string;
}
```

### 5. VisualSelector

Injected into the content script. Activates crosshair mode, tracks cursor position, captures coordinates on click.

```typescript
interface VisualSelector {
  activate(): Promise<{ x: number; y: number } | null>; // null if cancelled
  deactivate(): void;
}
```

### 6. MacroSerializer (Pretty Printer)

Handles conversion between Macro objects and JSON strings. Used for storage, import/export.

```typescript
interface MacroSerializer {
  serialize(macro: Macro): string;
  deserialize(json: string): Macro; // throws MacroParseError on invalid input
  prettyPrint(macro: Macro): string; // human-readable formatted JSON
}
```

### 7. DomainMatcher

Extracts domain from URLs and performs matching for contextual filtering.

```typescript
interface DomainMatcher {
  extractDomain(url: string): string;
  matches(macroTargetUrl: string, currentTabUrl: string): boolean;
}
```

### Message Protocol

All inter-context communication uses typed messages:

```typescript
type Message =
  | { type: 'EXECUTE_MACRO'; macroId: string }
  | { type: 'STOP_EXECUTION' }
  | { type: 'START_EXECUTION'; actions: Action[]; loopConfig: LoopConfig }
  | { type: 'ACTION_PROGRESS'; progress: ExecutionProgress }
  | { type: 'EXECUTION_COMPLETE'; result: ExecutionResult }
  | { type: 'URL_MISMATCH'; targetUrl: string; currentUrl: string }
  | { type: 'NAVIGATE_AND_EXECUTE'; macroId: string }
  | { type: 'ACTIVATE_SELECTOR' }
  | { type: 'SELECTOR_RESULT'; coordinates: { x: number; y: number } | null }
  | { type: 'SYNC_CHANGED' };
```

## Data Models

### Macro

```typescript
interface Macro {
  id: string;                  // UUID v4
  name: string;                // User-defined name
  targetUrl: string;           // Full URL where macro starts
  siteDomain: string;          // Extracted hostname from targetUrl
  siteIcon: string;            // Icon identifier from predefined set
  actions: Action[];           // Ordered action chain
  loopConfig: LoopConfig;      // Execution loop settings
  createdAt: number;           // Unix timestamp ms
  updatedAt: number;           // Unix timestamp ms
}

interface MacroSummary {
  id: string;
  name: string;
  targetUrl: string;
  siteDomain: string;
  siteIcon: string;
  actionCount: number;
}
```

### Actions

```typescript
type Action =
  | MoveCursorAction
  | LeftClickAction
  | RightClickAction
  | DoubleClickAction
  | ScrollUpAction
  | ScrollDownAction
  | WaitAction
  | TypeTextAction
  | PressKeyAction;

interface BaseAction {
  id: string;           // UUID v4
  type: ActionType;
  position: number;     // 0-based index in chain
}

enum ActionType {
  MOVE_CURSOR = 'MOVE_CURSOR',
  LEFT_CLICK = 'LEFT_CLICK',
  RIGHT_CLICK = 'RIGHT_CLICK',
  DOUBLE_CLICK = 'DOUBLE_CLICK',
  SCROLL_UP = 'SCROLL_UP',
  SCROLL_DOWN = 'SCROLL_DOWN',
  WAIT = 'WAIT',
  TYPE_TEXT = 'TYPE_TEXT',
  PRESS_KEY = 'PRESS_KEY',
}

interface MoveCursorAction extends BaseAction {
  type: ActionType.MOVE_CURSOR;
  x: number;  // non-negative integer
  y: number;  // non-negative integer
}

interface LeftClickAction extends BaseAction {
  type: ActionType.LEFT_CLICK;
  x: number;
  y: number;
}

interface RightClickAction extends BaseAction {
  type: ActionType.RIGHT_CLICK;
  x: number;
  y: number;
}

interface DoubleClickAction extends BaseAction {
  type: ActionType.DOUBLE_CLICK;
  x: number;
  y: number;
}

interface ScrollUpAction extends BaseAction {
  type: ActionType.SCROLL_UP;
  amount: number;  // positive integer > 0, in pixels
}

interface ScrollDownAction extends BaseAction {
  type: ActionType.SCROLL_DOWN;
  amount: number;  // positive integer > 0, in pixels
}

interface WaitAction extends BaseAction {
  type: ActionType.WAIT;
  mode: 'fixed' | 'random';
  fixedTimeMs?: number;     // 100-60000, used when mode='fixed'
  randomMinSec?: number;    // positive, used when mode='random'
  randomMaxSec?: number;    // positive, min < max, used when mode='random'
}

interface TypeTextAction extends BaseAction {
  type: ActionType.TYPE_TEXT;
  text: string;  // at least 1 character
}

interface PressKeyAction extends BaseAction {
  type: ActionType.PRESS_KEY;
  key: string;           // Key identifier from supported key set
  modifiers: Modifier[]; // Optional modifier keys held during press
}

type Modifier = 'Ctrl' | 'Shift' | 'Alt' | 'Meta';
```

### Loop Configuration

```typescript
interface LoopConfig {
  mode: 'once' | 'n_times' | 'indefinite';
  count?: number;  // 1-1000, used when mode='n_times'
}
```

### Storage Schema

Macros are stored in `chrome.storage.sync` using the following key structure:

| Key | Value | Size Constraint |
|-----|-------|----------------|
| `macro_index` | `MacroSummary[]` | Must fit in 8KB |
| `macro_{id}` | `Macro` (full object) | Must fit in 8KB per item |

This split strategy allows the popup to load the macro list quickly from `macro_index` without fetching all full macro objects. Full macro data is loaded on demand when editing or executing.

### Import/Export JSON Schema

The exported JSON file follows this structure:

```json
{
  "version": 1,
  "exportedAt": "2025-01-15T10:30:00.000Z",
  "macro": {
    "name": "Example Macro",
    "targetUrl": "https://example.com/page",
    "siteDomain": "example.com",
    "siteIcon": "globe",
    "actions": [
      { "type": "LEFT_CLICK", "x": 100, "y": 200, "position": 0 },
      { "type": "WAIT", "mode": "fixed", "fixedTimeMs": 1000, "position": 1 }
    ],
    "loopConfig": { "mode": "once" }
  }
}
```

On import, the extension generates a new `id`, `createdAt`, and `updatedAt` for the macro. The `version` field enables future schema migrations.


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Serialization round-trip

*For any* valid Macro object, serializing it to JSON and then deserializing the resulting JSON back into a Macro object SHALL produce an object equivalent to the original. That is, `deserialize(serialize(macro))` is deeply equal to `macro` for all valid macros.

**Validates: Requirements 15.1, 15.2, 15.3**

### Property 2: Pretty-print produces parseable JSON

*For any* valid Macro object, the output of `prettyPrint(macro)` SHALL be valid JSON that can be parsed by `JSON.parse` without error, and the parsed result SHALL contain all fields of the original macro.

**Validates: Requirements 15.4**

### Property 3: Domain extraction correctness

*For any* valid URL string, `extractDomain(url)` SHALL return the hostname portion of the URL. Specifically, for any URL constructed as `protocol + "://" + hostname + path`, extracting the domain SHALL yield exactly `hostname`.

**Validates: Requirements 1.4**

### Property 4: Domain-based macro filtering

*For any* list of macros and any current tab URL, filtering macros by domain SHALL return only macros whose `siteDomain` matches the domain extracted from the current tab URL. No macro with a non-matching domain SHALL appear in the result, and no macro with a matching domain SHALL be excluded.

**Validates: Requirements 3.2**

### Property 5: Action chain append

*For any* action chain of length N and any new valid action, adding the action to the chain SHALL result in a chain of length N+1 where the new action is at position N (0-indexed) and all previous actions retain their original order and positions.

**Validates: Requirements 4.2**

### Property 6: Action chain reorder preserves elements

*For any* action chain and any valid reorder operation (moving action from index `i` to index `j`), the resulting chain SHALL contain exactly the same set of actions as the original, and the `position` field of each action SHALL be reindexed sequentially from 0.

**Validates: Requirements 4.3**

### Property 7: Action chain removal and reindexing

*For any* action chain of length N and any valid index `i` (0 ≤ i < N), removing the action at index `i` SHALL result in a chain of length N-1 where all remaining actions have their `position` fields reindexed sequentially from 0, preserving relative order.

**Validates: Requirements 4.5**

### Property 8: Action parameter validation

*For any* action object, the ActionValidator SHALL accept the action if and only if its parameters satisfy the type-specific rules:
- Move Cursor / Click actions: x and y are non-negative integers
- Scroll actions: amount is a positive integer > 0
- Wait (Fixed): time is an integer between 100 and 60000
- Wait (Random): min and max are positive numbers with min < max
- Type Text: text has at least 1 character
- Press Key: key is from the supported key set
- Loop count (N times): count is a positive integer between 1 and 1000

Conversely, *for any* action with parameters violating these rules, the validator SHALL reject it.

**Validates: Requirements 7.2, 8.2, 9.4, 10.3, 11.4, 11.5, 12.2, 13.6**

### Property 9: Random wait duration within bounds

*For any* Wait action configured with random mode and valid min/max values, the generated wait duration SHALL be greater than or equal to `min` and less than or equal to `max`.

**Validates: Requirements 11.2**

### Property 10: Import/export round-trip

*For any* valid Macro object, exporting it to JSON and then importing the resulting JSON SHALL produce a macro with equivalent `name`, `targetUrl`, `siteDomain`, `siteIcon`, `actions`, and `loopConfig`. The `id`, `createdAt`, and `updatedAt` fields may differ since import generates new values for these.

**Validates: Requirements 14.1, 14.3**

### Property 11: Loop execution count

*For any* action chain and a loop configuration of mode `n_times` with count `N`, the Executor SHALL execute the complete action chain exactly `N` times, resulting in `N * actions.length` total action executions.

**Validates: Requirements 7.4**

### Property 12: URL match verification before execution

*For any* macro with a `targetUrl` and any active tab URL, the Executor SHALL allow execution without warning if and only if the active tab URL matches the macro's `targetUrl`. A mismatch SHALL trigger the warning flow.

**Validates: Requirements 6.1**

## Error Handling

### Storage Errors

| Error Condition | Handling Strategy |
|----------------|-------------------|
| `chrome.storage.sync` quota exceeded (100KB total) | Display warning message in Control_Panel with current usage stats. Prevent save operation. (Req 1.9) |
| Single item exceeds 8KB limit | Display error indicating the macro is too large. Suggest reducing action count. |
| Storage write failure | Retry once, then display error message. Keep local state consistent. |
| Storage read failure | Display error message. Show cached data if available. |

### Execution Errors

| Error Condition | Handling Strategy |
|----------------|-------------------|
| Coordinates outside viewport | Log error with action index and coordinates. Stop execution. Display descriptive message. (Req 6.7) |
| Target element not found for typing/key press | Log error. Stop execution. Display message indicating no focused element. |
| URL mismatch at execution start | Display warning with current vs target URL. Offer navigation or cancellation. (Req 6.2) |
| Tab closed during execution | Detect via `chrome.tabs.onRemoved`. Stop execution. Clean up state. |
| Content script injection failure | Display error indicating the page cannot be automated (e.g., chrome:// pages). |

### Import/Export Errors

| Error Condition | Handling Strategy |
|----------------|-------------------|
| Invalid JSON syntax in import file | Display parse error message. Do not add any macro. (Req 14.4) |
| Valid JSON but invalid macro structure | Display validation error listing missing/invalid fields. Do not add any macro. (Req 14.4) |
| Missing required fields in import | Display specific field-level error messages. |
| Unsupported version in import file | Display message about incompatible version. |

### Validation Errors

All validation errors are surfaced inline in the Macro_Editor next to the relevant input field. The save/update operation is blocked until all validation errors are resolved. The `ActionValidator.validate()` method returns a `ValidationResult` with specific error messages per field.

### General Error Handling Principles

1. **Fail fast**: Validate at boundaries (user input, import, storage read) before processing.
2. **No silent failures**: Every error produces a user-visible message.
3. **State consistency**: Failed operations do not leave partial state. Use optimistic updates with rollback on failure.
4. **Graceful degradation**: If sync storage is unavailable, fall back to local storage with a notification.

## Testing Strategy

### Dual Testing Approach

This project uses both unit tests and property-based tests for comprehensive coverage:

- **Unit tests**: Verify specific examples, edge cases, integration points, and error conditions
- **Property-based tests**: Verify universal properties across randomly generated inputs

Both are complementary. Unit tests catch concrete bugs and verify specific scenarios. Property tests verify general correctness across the entire input space.

### Property-Based Testing Configuration

- **Library**: [fast-check](https://github.com/dubzzz/fast-check) — the standard property-based testing library for TypeScript/JavaScript
- **Test runner**: Jest or Vitest (aligned with project toolchain)
- **Minimum iterations**: 100 per property test
- **File naming**: `*.property.test.ts` per project conventions
- **Tag format**: Each property test must include a comment referencing the design property:
  ```
  // Feature: chrome-task-automation, Property {number}: {property_text}
  ```
- Each correctness property MUST be implemented by a SINGLE property-based test

### Test Organization

| Test Type | File Pattern | Focus |
|-----------|-------------|-------|
| Unit tests | `*.test.ts` | Specific examples, edge cases, error conditions |
| Property tests | `*.property.test.ts` | Universal properties from Correctness Properties section |
| Integration tests | `*.integration.test.ts` | Chrome API interactions, message passing between contexts |

### Property Test Plan

| Property | Test File | Generator Strategy |
|----------|-----------|-------------------|
| P1: Serialization round-trip | `macroSerializer.property.test.ts` | Generate random Macro objects with random action chains of varying lengths and types |
| P2: Pretty-print valid JSON | `macroSerializer.property.test.ts` | Same generator as P1 |
| P3: Domain extraction | `domainMatcher.property.test.ts` | Generate random valid URLs with various protocols, hostnames, paths, and query strings |
| P4: Domain-based filtering | `domainMatcher.property.test.ts` | Generate random macro lists with mixed domains and random current URLs |
| P5: Action chain append | `actionChain.property.test.ts` | Generate random action chains (0-50 actions) and random new actions |
| P6: Action chain reorder | `actionChain.property.test.ts` | Generate random chains and random valid (i, j) index pairs |
| P7: Action chain removal | `actionChain.property.test.ts` | Generate random chains (length ≥ 1) and random valid removal indices |
| P8: Action parameter validation | `actionValidator.property.test.ts` | Generate both valid and invalid action parameters for each action type. Use `fc.oneof` to cover all action types. |
| P9: Random wait bounds | `executor.property.test.ts` | Generate random min/max pairs where min < max, verify generated duration is within bounds |
| P10: Import/export round-trip | `importExport.property.test.ts` | Generate random Macro objects, export then import, compare relevant fields |
| P11: Loop execution count | `executor.property.test.ts` | Generate random action chains and random N (1-20 for test speed), verify total action count |
| P12: URL match verification | `executor.property.test.ts` | Generate random URL pairs (matching and non-matching), verify executor behavior |

### Unit Test Plan

| Area | Test File | Key Scenarios |
|------|-----------|---------------|
| StorageService | `storageService.test.ts` | CRUD operations, quota exceeded warning (edge case from Req 1.9), sync event handling |
| MacroManager | `macroManager.test.ts` | Create with defaults, rename, delete with confirmation, duplicate |
| ActionValidator | `actionValidator.test.ts` | Specific invalid inputs: negative coordinates, zero scroll, empty text, missing key |
| Executor | `executor.test.ts` | Stop signal handling, error on invalid coordinates, completion notification |
| VisualSelector | `visualSelector.test.ts` | Coordinate capture on click, Escape cancellation |
| Import/Export | `importExport.test.ts` | Invalid JSON rejection (Req 14.4), missing fields, unsupported version |
| DomainMatcher | `domainMatcher.test.ts` | Edge cases: localhost, IP addresses, ports, subdomains |

### Generator Design (fast-check)

Key custom generators needed for property tests:

```typescript
// Arbitrary valid URL
const arbUrl = fc.record({
  protocol: fc.constantFrom('http', 'https'),
  hostname: fc.domain(),
  path: fc.webPath(),
}).map(({ protocol, hostname, path }) => `${protocol}://${hostname}${path}`);

// Arbitrary valid Action
const arbAction = fc.oneof(
  fc.record({ type: fc.constant('MOVE_CURSOR'), x: fc.nat(), y: fc.nat() }),
  fc.record({ type: fc.constant('LEFT_CLICK'), x: fc.nat(), y: fc.nat() }),
  fc.record({ type: fc.constant('SCROLL_DOWN'), amount: fc.integer({ min: 1 }) }),
  fc.record({ type: fc.constant('WAIT'), mode: fc.constant('fixed'), fixedTimeMs: fc.integer({ min: 100, max: 60000 }) }),
  fc.record({ type: fc.constant('TYPE_TEXT'), text: fc.string({ minLength: 1 }) }),
  // ... other action types
);

// Arbitrary valid Macro
const arbMacro = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1 }),
  targetUrl: arbUrl,
  siteIcon: fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'),
  actions: fc.array(arbAction, { minLength: 0, maxLength: 20 }),
  loopConfig: fc.oneof(
    fc.constant({ mode: 'once' as const }),
    fc.record({ mode: fc.constant('n_times' as const), count: fc.integer({ min: 1, max: 1000 }) }),
    fc.constant({ mode: 'indefinite' as const }),
  ),
});
```
