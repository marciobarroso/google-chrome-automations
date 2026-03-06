# Implementation Plan: UI Polish — Favicon & Lucide Icons

## Overview

Replace all emoji-based UI icons with Lucide SVG icons, add automatic favicon capture for macros, remove the static icon picker, and refine the popup's visual design. Implementation proceeds bottom-up: new utility modules first, then UI integration, then cleanup and wiring.

## Tasks

- [x] 1. Create the Lucide icon renderer module
  - [x] 1.1 Create `src/popup/lucideIcons.ts` with the `ICONS` map and `icon()` function
    - Define the `ICONS` record mapping icon names to SVG inner content for all required icons: `zap`, `play`, `pencil`, `download`, `trash-2`, `plus`, `upload`, `arrow-left`, `save`, `mouse-pointer`, `pointer`, `mouse-pointer-click`, `arrow-up`, `arrow-down`, `clock`, `keyboard`, `type`, `globe`
    - Implement `icon(name: string, size?: number): string` that returns a complete inline SVG string with the given size (default 16)
    - Return a fallback icon (question-mark or empty) for unknown icon names
    - _Requirements: 3.1_

  - [x]* 1.2 Write unit tests for `lucideIcons.ts`
    - Create `src/popup/lucideIcons.test.ts`
    - Test that `icon("play")` returns an SVG string containing play icon paths
    - Test that `icon("unknown-icon")` returns a fallback SVG
    - Test that all 18 required icon names are present in the ICONS map
    - Verify macro card action icons map to correct Lucide names (play, pencil, download, trash-2)
    - Verify action palette icons map to correct Lucide names (mouse-pointer, pointer, mouse-pointer-click, arrow-up, arrow-down, clock, keyboard, type)
    - Verify header icon is `zap`, navigation icons are `plus`, `upload`, `arrow-left`, `save`
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6_

  - [x]* 1.3 Write property test: Lucide icon() returns valid SVG (Property 2)
    - Create `src/popup/lucideIcons.property.test.ts`
    - **Property 2: Lucide icon() returns valid SVG**
    - For each icon name in the ICONS map and random positive integer sizes, verify the output starts with `<svg`, contains `width="{size}"` and `height="{size}"`, and ends with `</svg>`
    - Use `fast-check` with `{ numRuns: 100 }`
    - **Validates: Requirements 3.1**

  - [x]* 1.4 Write property test: Action icon mapping consistency (Property 3)
    - Add to `src/popup/lucideIcons.property.test.ts`
    - **Property 3: Action icon mapping consistency**
    - For all ActionType enum values, verify the icon name used for Action_Chain_Items is identical to the icon name used for the corresponding Action_Palette button
    - Use `fast-check` with `{ numRuns: 100 }`
    - **Validates: Requirements 3.4**

- [x] 2. Create the favicon service module
  - [x] 2.1 Create `src/popup/faviconService.ts` with favicon utility functions
    - Implement `isFaviconUrl(siteIcon: string): boolean` — returns `true` if value starts with `"http"`
    - Implement `getGoogleFaviconUrl(domain: string): string` — returns `https://www.google.com/s2/favicons?domain={domain}&sz=32`
    - Implement `getFaviconForUrl(targetUrl: string): string` — extracts domain from URL and returns Google Favicon API URL; returns `DEFAULT_ICON` on invalid URL
    - Implement `getActiveFavicon(): Promise<string | null>` — uses `chrome.tabs.query` for active tab's `favIconUrl`, falls back to Google Favicon API, returns `null` if no URL determinable
    - Export `DEFAULT_ICON = 'globe'`
    - _Requirements: 1.1, 1.2, 1.3, 6.3_

  - [x]* 2.2 Write unit tests for `faviconService.ts`
    - Create `src/popup/faviconService.test.ts`
    - Test `getGoogleFaviconUrl("example.com")` returns expected URL
    - Test `getFaviconForUrl("https://example.com/path")` returns Google Favicon URL for `example.com`
    - Test `isFaviconUrl("https://example.com/favicon.ico")` returns `true`
    - Test `isFaviconUrl("globe")` returns `false`
    - Test `isFaviconUrl("")` returns `false`
    - Test `getFaviconForUrl` with invalid URL returns `DEFAULT_ICON`
    - _Requirements: 1.2, 6.1, 6.2, 6.3_

  - [x]* 2.3 Write property test: Google Favicon URL construction (Property 1)
    - Create `src/popup/faviconService.property.test.ts`
    - **Property 1: Google Favicon URL construction**
    - Generate random valid URLs with parseable domains, verify `getFaviconForUrl(url)` returns a string matching `https://www.google.com/s2/favicons?domain={extractedDomain}&sz=32`
    - Use `fast-check` with `{ numRuns: 100 }`
    - **Validates: Requirements 1.2, 1.4**

  - [x]* 2.4 Write property test: isFaviconUrl classification (Property 4)
    - Add to `src/popup/faviconService.property.test.ts`
    - **Property 4: isFaviconUrl classification**
    - Generate random strings (both `http`-prefixed and non-prefixed), verify `isFaviconUrl(s) === s.startsWith("http")`
    - Use `fast-check` with `{ numRuns: 100 }`
    - **Validates: Requirements 6.1, 6.2, 6.3**

- [x] 3. Checkpoint — Verify new modules
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Update popup CSS with Lucide and favicon styles
  - [x] 4.1 Modify `src/popup/popup.css` to add Lucide icon and favicon styles
    - Remove `.icon-picker` and `.icon-option` styles
    - Add `.favicon-preview` styles: 24x24px, border-radius 4px, neutral background
    - Add `.lucide-icon` base styles for inline SVG sizing and color inheritance
    - Update `.palette-btn` to flexbox column layout with icon above text and 4px gap
    - Add icon color transitions: `var(--color-text-secondary)` default → `var(--color-text)` on hover
    - Add `.chain-item-icon` color override to `var(--color-primary)`
    - _Requirements: 2.3, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [x] 5. Update popup HTML structure
  - [x] 5.1 Modify `src/popup/popup.html` to support Lucide icons and favicon preview
    - Remove the `#icon-picker` div with emoji buttons
    - Add a favicon preview element (read-only `<img>` + fallback container) in the macro editor metadata section
    - Replace emoji text in palette buttons with empty containers for JS-injected icons
    - Update `← Back` button markup to use icon placeholder
    - Update `+ New Macro` and `Import` button markup to use icon + text pattern
    - _Requirements: 3.5, 3.6, 4.1, 4.2_

- [x] 6. Integrate Lucide icons and favicons into popup.ts (Control Panel)
  - [x] 6.1 Modify `src/popup/popup.ts` to use Lucide icons and favicon rendering
    - Import `lucideIcons` and `faviconService`
    - Replace `ICON_MAP` / `getIconEmoji()` with favicon/Lucide rendering logic
    - Update `renderMacroCard()`: render favicon `<img>` (24x24, border-radius 4px) with `onerror` fallback to Lucide globe for URL values; render Lucide globe directly for legacy `siteIcon` values
    - Replace emoji strings in macro card action buttons (execute, edit, export, delete) with `icon()` calls using `play`, `pencil`, `download`, `trash-2` at 16px
    - Replace header emoji "⚡" with `icon("zap", 18)`
    - Replace `+ New Macro` and `Import` button emojis with `icon("plus", 18)` and `icon("upload", 18)`
    - Update `newMacroBtn` click handler to call `getActiveFavicon()` and store result in macro's `siteIcon`
    - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 3.2, 3.5, 3.6, 6.1, 6.2_

- [x] 7. Integrate Lucide icons and favicons into macroEditor.ts (Macro Editor)
  - [x] 7.1 Modify `src/popup/macroEditor.ts` to use Lucide icons and auto-favicon
    - Import `lucideIcons` and `faviconService`
    - Remove Icon Picker event handling, `selectedIcon` state, and `updateIconSelection()` logic
    - Add read-only favicon preview rendering in metadata section: show `<img>` for URL values, Lucide globe for legacy/missing values
    - Replace `ACTION_ICONS` emoji map with Lucide icon names, render via `icon()` calls
    - Replace palette button emojis with Lucide icons (icon above label, 4px gap) at 16px
    - Replace action chain item emojis with corresponding Lucide icons using `var(--color-primary)`
    - Replace `← Back` button emoji with `icon("arrow-left", 18)`
    - Replace `Save` button emoji with `icon("save", 18)`
    - On target URL change: call `getFaviconForUrl()` to update favicon preview automatically
    - On save: use the auto-resolved favicon URL instead of `selectedIcon`
    - _Requirements: 1.4, 3.3, 3.4, 3.6, 4.1, 4.2, 4.3, 4.4, 5.4, 5.5_

- [x] 8. Checkpoint — Verify full UI integration
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Extend serialization property test for favicon URLs
  - [x]* 9.1 Extend `src/utils/macroSerializer.property.test.ts` with favicon URL round-trip (Property 5)
    - **Property 5: Serialization round-trip preserves siteIcon with favicon URLs**
    - Extend the existing `arbMacro` arbitrary to include favicon URL strings in `siteIcon` (e.g., `fc.oneof(fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'), fc.webUrl().map(u => u + '/favicon.ico'))`)
    - Verify `deserialize(serialize(macro)).siteIcon` is strictly equal to the original `macro.siteIcon`
    - Use `fast-check` with `{ numRuns: 100 }`
    - **Validates: Requirements 6.4**

- [x] 10. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The implementation language is TypeScript, matching the existing codebase
- Test runner is vitest with fast-check for property-based tests
