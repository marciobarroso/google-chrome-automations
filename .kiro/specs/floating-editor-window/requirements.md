# Requirements Document

## Introduction

The Chrome Extension popup closes when the user clicks outside of it (standard Chrome behavior). This makes it impossible to use the macro editor while simultaneously interacting with the target page — a critical workflow for selecting coordinates via the visual selector. This feature extracts the macro editor into a separate floating window using `chrome.windows.create()` with type `"popup"`, so the editor remains open while the user interacts with the target page. The control panel (macro list) stays in the regular extension popup.

## Glossary

- **Floating_Editor_Window**: A standalone Chrome window of type `"popup"` created via `chrome.windows.create()` that hosts the macro editor UI. It persists independently of the extension popup.
- **Control_Panel**: The main extension popup view that displays the macro list, import/export actions, and execution controls. Accessed via the browser action icon.
- **Service_Worker**: The background script (`serviceWorker.ts`) that routes messages between the popup, floating editor window, and content scripts.
- **Visual_Selector**: The content script overlay (`visualSelector.ts`) injected into the target page that allows the user to click a point and capture its coordinates.
- **Editor_Page**: A dedicated HTML page (`editor.html`) loaded inside the Floating_Editor_Window, containing the macro editor UI.
- **Target_Page**: The web page the user is automating with macros.

## Requirements

### Requirement 1: Open Editor in Floating Window

**User Story:** As a user, I want the macro editor to open in a separate floating window, so that I can keep editing while interacting with the target page.

#### Acceptance Criteria

1. WHEN the user clicks "New Macro" in the Control_Panel, THE Service_Worker SHALL create a Floating_Editor_Window using `chrome.windows.create()` with type `"popup"` and load the Editor_Page.
2. WHEN the user clicks "Edit" on an existing macro in the Control_Panel, THE Service_Worker SHALL create a Floating_Editor_Window using `chrome.windows.create()` with type `"popup"` and load the Editor_Page with the macro ID passed as a URL parameter.
3. THE Floating_Editor_Window SHALL open with a width of 420 pixels and a height of 620 pixels.
4. WHEN the Floating_Editor_Window is created, THE Service_Worker SHALL position the Floating_Editor_Window at a visible location on the user's screen.

### Requirement 2: Control Panel Remains in Popup

**User Story:** As a user, I want the macro list to stay in the regular popup, so that I have quick access to run and manage macros from the browser action.

#### Acceptance Criteria

1. THE Control_Panel SHALL remain in the extension popup (`popup.html`) and display the macro list, execution controls, and import/export actions.
2. WHEN the user clicks "New Macro" or "Edit", THE Control_Panel SHALL delegate window creation to the Service_Worker and remain on the macro list view.
3. THE Control_Panel SHALL NOT display the inline editor view after the Floating_Editor_Window feature is active.

### Requirement 3: Dedicated Editor HTML Page

**User Story:** As a developer, I want the editor UI in a standalone HTML page, so that it can be loaded independently inside the floating window.

#### Acceptance Criteria

1. THE Editor_Page SHALL be a standalone HTML file (`editor.html`) that contains the macro editor UI (name, URL, action palette, action chain, loop configuration).
2. THE Editor_Page SHALL load its own script (`editor.ts`) that initializes the editor and handles all editor interactions.
3. WHEN the Editor_Page is loaded with a macro ID URL parameter, THE Editor_Page SHALL load the existing macro data from storage and populate the editor fields.
4. WHEN the Editor_Page is loaded without a macro ID URL parameter, THE Editor_Page SHALL initialize an empty editor for creating a new macro.

### Requirement 4: Floating Window Lifecycle

**User Story:** As a user, I want the floating editor window to close when I save or cancel, so that I have a clean workflow.

#### Acceptance Criteria

1. WHEN the user clicks "Save" in the Floating_Editor_Window and validation succeeds, THE Editor_Page SHALL save the macro to storage and close the Floating_Editor_Window using `window.close()`.
2. WHEN the user clicks "Cancel" or "Back" in the Floating_Editor_Window, THE Editor_Page SHALL close the Floating_Editor_Window using `window.close()`.
3. IF the user closes the Floating_Editor_Window via the OS window controls (X button), THEN THE Editor_Page SHALL treat the close as a cancellation without saving.
4. WHEN a Floating_Editor_Window is already open and the user requests to open another editor, THE Service_Worker SHALL focus the existing Floating_Editor_Window instead of creating a duplicate.

### Requirement 5: Visual Selector Coordination

**User Story:** As a user, I want to select coordinates on the target page from the floating editor, so that I can pick click positions while the editor stays open.

#### Acceptance Criteria

1. WHEN the user clicks "Select Point" in the Floating_Editor_Window, THE Editor_Page SHALL send an `ACTIVATE_SELECTOR` message to the Service_Worker.
2. WHEN the Service_Worker receives an `ACTIVATE_SELECTOR` message from the Floating_Editor_Window, THE Service_Worker SHALL inject the Visual_Selector into the active Target_Page tab.
3. WHEN the user selects a coordinate on the Target_Page, THE Visual_Selector SHALL send a `SELECTOR_RESULT` message containing the coordinates to the Service_Worker.
4. WHEN the Service_Worker receives a `SELECTOR_RESULT` message, THE Service_Worker SHALL forward the coordinates to the Floating_Editor_Window.
5. WHEN the Floating_Editor_Window receives coordinates from the Service_Worker, THE Editor_Page SHALL update the corresponding action's X and Y fields with the received coordinates.

### Requirement 6: Message Routing for Floating Window

**User Story:** As a developer, I want the service worker to correctly route messages to and from the floating editor window, so that all communication flows work reliably.

#### Acceptance Criteria

1. THE Service_Worker SHALL distinguish messages originating from the Floating_Editor_Window versus the Control_Panel popup by tracking the floating window's tab ID or window ID.
2. WHEN the Service_Worker receives a `SELECTOR_RESULT` from a content script, THE Service_Worker SHALL forward the result to the Floating_Editor_Window tab (not the popup).
3. WHEN the Floating_Editor_Window sends a save or load request, THE Service_Worker SHALL process the storage operation and respond to the Floating_Editor_Window.
4. IF the Floating_Editor_Window is closed when a `SELECTOR_RESULT` arrives, THEN THE Service_Worker SHALL discard the result without error.

### Requirement 7: Manifest and Build Configuration

**User Story:** As a developer, I want the editor page included in the extension build, so that it can be loaded in the floating window.

#### Acceptance Criteria

1. THE Editor_Page (`editor.html`) SHALL be listed as a valid extension resource accessible via `chrome.runtime.getURL()`.
2. THE build configuration (Vite) SHALL include the Editor_Page as an additional entry point so that `editor.html`, `editor.js`, and `editor.css` are output to the `dist/` directory.
3. WHEN the extension is built, THE build system SHALL produce a functional Editor_Page bundle that operates independently of `popup.html`.

### Requirement 8: Macro List Refresh After Floating Editor Save

**User Story:** As a user, I want the macro list in the popup to reflect changes made in the floating editor, so that I see up-to-date data.

#### Acceptance Criteria

1. WHEN a macro is saved in the Floating_Editor_Window, THE Editor_Page SHALL notify the Service_Worker that a macro has been created or updated.
2. WHEN the Service_Worker receives a macro change notification, THE Service_Worker SHALL broadcast a `SYNC_CHANGED` message to the Control_Panel popup.
3. WHEN the Control_Panel receives a `SYNC_CHANGED` message, THE Control_Panel SHALL reload and re-render the macro list.
