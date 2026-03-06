# Design Document: UI Polish — Favicon & Lucide Icons

## Overview

This design covers the visual modernization of the Chrome Task Automator extension popup. The changes fall into three areas:

1. **Favicon Service** — Automatically capture and display real site favicons for macros, replacing the static emoji icon picker.
2. **Lucide Icon Integration** — Replace all emoji-based UI icons with SVG icons from the Lucide library for a consistent, professional look.
3. **Backward Compatibility** — Ensure legacy `siteIcon` values (emoji key strings like `"globe"`, `"shopping"`) continue to work after the update.

The popup is a Chrome Extension popup (350px wide, Manifest V3) built with vanilla TypeScript, HTML, and CSS. Vite handles bundling. No framework (React, Vue, etc.) is used — all DOM manipulation is imperative.

## Architecture

The feature introduces two new modules and modifies several existing ones:

```mermaid
graph TD
    subgraph Popup UI
        PP[popup.ts - Control Panel]
        ME[macroEditor.ts - Macro Editor]
    end

    subgraph New Modules
        FS[faviconService.ts]
        LR[lucideIcons.ts]
    end

    subgraph Existing
        MM[macroManager.ts]
        SS[storageService.ts]
        MS[macroSerializer.ts]
        TY[types.ts]
    end

    PP --> FS
    PP --> LR
    ME --> FS
    ME --> LR
    PP --> MM
    ME --> MM
    MM --> SS
    SS --> MS
    FS -.-> |chrome.tabs.query| ChromeAPI
    FS -.-> |fetch fallback| GoogleFaviconAPI
```

### Key Architectural Decisions

1. **Lucide as inline SVG strings, not npm package**: Since this is a Chrome Extension popup with no framework, we'll create a `lucideIcons.ts` module that exports a helper function and a map of icon name → SVG string. This avoids adding a heavy dependency and keeps bundle size small. The SVG strings are copied from Lucide's icon set (24x24 viewBox, stroke-based).

2. **FaviconService as a pure utility module**: `faviconService.ts` will be a stateless module with functions that take inputs and return favicon URLs. It uses `chrome.tabs.query` for the active tab's `favIconUrl` and falls back to the Google Favicon API. No class needed — just exported functions.

3. **No changes to the `Macro` data model**: The `siteIcon` field remains a `string`. It now stores either a favicon URL (starting with `"http"`) or a legacy emoji key (`"globe"`, etc.). The distinction is made at render time via a simple `startsWith("http")` check.

## Components and Interfaces

### 1. `src/popup/faviconService.ts` (New)

Responsible for obtaining favicon URLs for macro sites.

```typescript
/**
 * Gets the favicon URL for the currently active tab.
 * Returns the tab's favIconUrl if available, otherwise falls back
 * to the Google Favicon API. Returns null if no URL can be determined.
 */
export async function getActiveFavicon(): Promise<string | null>;

/**
 * Builds a favicon URL for a given domain using the Google Favicon API.
 */
export function getGoogleFaviconUrl(domain: string): string;

/**
 * Determines the best favicon URL for a given target URL.
 * Uses Google Favicon API since we can't access chrome.tabs for arbitrary URLs.
 */
export function getFaviconForUrl(targetUrl: string): string;

/**
 * Checks if a siteIcon value is a favicon URL (vs a legacy emoji key).
 */
export function isFaviconUrl(siteIcon: string): boolean;

/**
 * The Lucide "globe" icon name used as the default/fallback identifier.
 */
export const DEFAULT_ICON = 'globe';
```

### 2. `src/popup/lucideIcons.ts` (New)

Renders Lucide SVG icons inline in the DOM.

```typescript
/**
 * Map of icon names to their SVG path data.
 * Each entry contains the inner SVG elements (paths, circles, lines, etc.)
 */
export const ICONS: Record<string, string>;

/**
 * Returns an SVG string for the given icon name at the specified size.
 * Falls back to a question-mark icon if the name is not found.
 */
export function icon(name: string, size?: number): string;
```

Icons needed (mapped from current emojis):

| Context | Current Emoji | Lucide Icon Name |
|---------|--------------|-----------------|
| Header | ⚡ | `zap` |
| Execute | ▶ | `play` |
| Edit | ✏️ | `pencil` |
| Export | 📤 | `download` |
| Delete | 🗑️ | `trash-2` |
| New Macro | + | `plus` |
| Import | Import | `upload` |
| Back | ← | `arrow-left` |
| Save | Save | `save` |
| Move Cursor | 🖱️ | `mouse-pointer` |
| Left Click | 👆 | `pointer` |
| Right Click | 👉 | `mouse-pointer-click` |
| Double Click | 👆👆 | `mouse-pointer-click` |
| Scroll Up | ⬆️ | `arrow-up` |
| Scroll Down | ⬇️ | `arrow-down` |
| Wait | ⏱️ | `clock` |
| Type Text | ⌨️ | `keyboard` |
| Press Key | 🔤 | `type` |
| Default/Globe | 🌐 | `globe` |

### 3. Modified: `src/popup/popup.ts`

Changes:
- Import `lucideIcons` and `faviconService`.
- Replace `ICON_MAP` and `getIconEmoji()` with favicon/Lucide rendering logic.
- `renderMacroCard()`: Render favicon `<img>` with `onerror` fallback to Lucide globe, or Lucide globe directly for legacy values.
- Replace emoji strings in button innerHTML with `icon()` calls.
- `newMacroBtn` click handler: Call `getActiveFavicon()` to capture favicon when creating a macro.

### 4. Modified: `src/popup/macroEditor.ts`

Changes:
- Remove `Icon Picker` event handling and `selectedIcon`/`updateIconSelection()` logic.
- Add read-only favicon preview in metadata section.
- Replace `ACTION_ICONS` emoji map with Lucide icon names, render via `icon()`.
- Replace palette button emojis with Lucide icons (icon above label, 4px gap).
- On URL change: call `getFaviconForUrl()` to update favicon preview.
- On save: use the auto-resolved favicon URL instead of `selectedIcon`.

### 5. Modified: `src/popup/popup.html`

Changes:
- Remove the `#icon-picker` div with emoji buttons.
- Add a favicon preview element (read-only `<img>` + fallback Lucide globe).
- Replace emoji text in palette buttons with empty containers (icons injected via JS).
- Replace `← Back` text with icon placeholder.
- Replace `+ New Macro` and `Import` button text with icon + text.

### 6. Modified: `src/popup/popup.css`

Changes:
- Remove `.icon-picker` and `.icon-option` styles.
- Add `.favicon-preview` styles (24x24, border-radius 4px, neutral background).
- Add `.lucide-icon` base styles (inline SVG sizing, color inheritance).
- Update `.palette-btn` to use flexbox column layout (icon above text, 4px gap).
- Add icon color transitions: `var(--color-text-secondary)` → `var(--color-text)` on hover.
- Add `.chain-item-icon` color override to `var(--color-primary)`.

## Data Models

No changes to the `Macro` interface in `src/models/types.ts`. The `siteIcon` field remains `string`:

```typescript
export interface Macro {
  id: string;
  name: string;
  targetUrl: string;
  siteDomain: string;
  siteIcon: string;       // Now stores: favicon URL ("http...") OR legacy key ("globe", etc.)
  actions: Action[];
  loopConfig: LoopConfig;
  createdAt: number;
  updatedAt: number;
}
```

### siteIcon Value Semantics

| Value Pattern | Meaning | Rendering |
|--------------|---------|-----------|
| Starts with `"http"` | Favicon URL | `<img src="...">` with onerror fallback to Lucide globe |
| `"globe"`, `"shopping"`, `"social"`, `"work"`, `"code"` | Legacy emoji key | Lucide globe icon (all legacy values map to globe) |
| Any other string | Unknown legacy | Lucide globe icon (safe fallback) |

The `isFaviconUrl()` function in `faviconService.ts` encapsulates this check: `value.startsWith('http')`.



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Google Favicon URL construction

*For any* valid URL with a parseable domain, `getFaviconForUrl(url)` should return a string matching the pattern `https://www.google.com/s2/favicons?domain={extractedDomain}&sz=32`, where `{extractedDomain}` equals the hostname extracted from the input URL.

**Validates: Requirements 1.2, 1.4**

### Property 2: Lucide icon() returns valid SVG

*For any* icon name present in the ICONS map, calling `icon(name, size)` with any positive integer size should return a string that starts with `<svg`, contains `width="{size}"` and `height="{size}"`, and ends with `</svg>`.

**Validates: Requirements 3.1**

### Property 3: Action icon mapping consistency

*For any* ActionType enum value, the icon name used for rendering Action_Chain_Items must be identical to the icon name used for the corresponding Action_Palette button. That is, the palette and chain share a single icon mapping with no divergence.

**Validates: Requirements 3.4**

### Property 4: isFaviconUrl classification

*For any* string `s`, `isFaviconUrl(s)` should return `true` if and only if `s` starts with `"http"`. This means all legacy emoji keys (`"globe"`, `"shopping"`, `"social"`, `"work"`, `"code"`) return `false`, and all favicon URLs (starting with `"http://"` or `"https://"`) return `true`.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 5: Serialization round-trip preserves siteIcon with favicon URLs

*For any* valid Macro object where `siteIcon` is either a legacy key or a favicon URL string, `deserialize(serialize(macro)).siteIcon` should be strictly equal to the original `macro.siteIcon`.

**Validates: Requirements 6.4**

## Error Handling

| Scenario | Handling |
|----------|----------|
| `chrome.tabs.query` returns no active tab or no `favIconUrl` | Fall back to Google Favicon API using the domain from the target URL |
| Google Favicon API URL constructed but image fails to load at render time | `<img onerror>` handler replaces with Lucide globe SVG |
| `isFaviconUrl` receives empty string or undefined-like value | Returns `false` (safe fallback to Lucide globe) |
| `icon()` called with unknown icon name | Returns a fallback icon (question mark or empty SVG) to avoid breaking the UI |
| `extractDomain()` throws on invalid URL during favicon resolution | Catch and return `DEFAULT_ICON` ("globe") — macro still saves with a safe default |
| Legacy `siteIcon` value not in known set | Treated as non-URL, renders Lucide globe (same as any legacy key) |

## Testing Strategy

### Unit Tests

Unit tests cover specific examples, edge cases, and integration points:

- `faviconService.test.ts`:
  - `getGoogleFaviconUrl("example.com")` returns the expected URL string
  - `getFaviconForUrl("https://example.com/path")` returns Google Favicon URL for `example.com`
  - `isFaviconUrl("https://example.com/favicon.ico")` returns `true`
  - `isFaviconUrl("globe")` returns `false`
  - `isFaviconUrl("")` returns `false`
  - `getFaviconForUrl` with invalid URL returns default icon

- `lucideIcons.test.ts`:
  - `icon("play")` returns an SVG string containing the play icon paths
  - `icon("unknown-icon")` returns a fallback SVG
  - All required icon names (`zap`, `play`, `pencil`, `download`, `trash-2`, `plus`, `upload`, `arrow-left`, `save`, `mouse-pointer`, `pointer`, `mouse-pointer-click`, `arrow-up`, `arrow-down`, `clock`, `keyboard`, `type`, `globe`) are present in the ICONS map
  - Verify macro card action icons map to correct Lucide names (Req 3.2)
  - Verify action palette icons map to correct Lucide names (Req 3.3)
  - Verify header icon is `zap` (Req 3.5)
  - Verify navigation button icons (Req 3.6)

### Property-Based Tests

Property-based tests use `fast-check` (already in devDependencies) with minimum 100 iterations per property.

- `faviconService.property.test.ts`:
  - **Feature: ui-polish-favicon-lucide, Property 1: Google Favicon URL construction** — Generate random valid URLs, verify `getFaviconForUrl` output matches expected pattern with correct domain.
  - **Feature: ui-polish-favicon-lucide, Property 4: isFaviconUrl classification** — Generate random strings (both `http`-prefixed and non-prefixed), verify `isFaviconUrl(s) === s.startsWith("http")`.

- `lucideIcons.property.test.ts`:
  - **Feature: ui-polish-favicon-lucide, Property 2: Lucide icon() returns valid SVG** — For each icon name in the ICONS map and random positive sizes, verify the output is a well-formed SVG string with correct dimensions.
  - **Feature: ui-polish-favicon-lucide, Property 3: Action icon mapping consistency** — For all ActionType values, verify the palette and chain item icon mappings are identical.

- `macroSerializer.property.test.ts` (extend existing):
  - **Feature: ui-polish-favicon-lucide, Property 5: Serialization round-trip preserves siteIcon with favicon URLs** — Extend the existing `arbMacro` arbitrary to include favicon URL strings in `siteIcon` (in addition to legacy keys), verify round-trip preserves the value.

### Test Configuration

- Runner: `vitest` (already configured)
- PBT library: `fast-check` (already installed, `^3.23.0`)
- Minimum iterations: 100 per property test (`{ numRuns: 100 }`)
- Each property test tagged with: `Feature: ui-polish-favicon-lucide, Property {N}: {title}`
