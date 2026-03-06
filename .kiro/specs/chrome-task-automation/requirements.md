# Requirements Document

## Introduction

A Google Chrome extension that allows users to create, edit, save, and execute automated action chains (macros) on any web page. Actions include cursor movement, clicks, scrolling, waiting, and other generic browser interactions. The goal is to eliminate repetitive tasks by letting users compose sequences of actions and replay them on demand.

## Glossary

- **Extension**: The Google Chrome extension for task automation
- **Macro**: An ordered sequence of actions created by the user to be executed automatically
- **Action**: A single operation within a macro (e.g., click, move cursor, scroll, wait)
- **Action_Chain**: The ordered list of actions that compose a macro
- **Control_Panel**: The extension popup interface where the user manages macros
- **Macro_Editor**: The interface where the user adds, removes, and reorders actions within a macro
- **Executor**: The component responsible for replaying macro actions on the active page
- **Visual_Selector**: A tool that allows the user to select a point on the page by clicking on it
- **Pretty_Printer**: The component that formats macro objects into readable, valid JSON
- **Site_Icon**: A user-chosen icon that visually identifies the website a macro is associated with
- **Target_URL**: The specific URL within a website where a macro is intended to start execution
- **Site_Domain**: The domain (hostname) extracted from the Target_URL, used to match macros to the current website
- **Execution_Loop**: A configuration that repeats the entire action chain a specified number of times or indefinitely

## Requirements

### Requirement 1: Macro Management

**User Story:** As a user, I want to create, edit, rename, and delete macros, so that I can organize my automations.

#### Acceptance Criteria

1. WHEN the user clicks the "New Macro" button, THE Control_Panel SHALL create a new macro with an editable default name and open the Macro_Editor
2. WHEN creating a new macro, THE Macro_Editor SHALL require the user to specify a Target_URL where the macro is intended to start execution
3. WHEN creating a new macro, THE Macro_Editor SHALL allow the user to choose a Site_Icon from a predefined icon set to visually identify the associated website
4. THE Extension SHALL extract the Site_Domain from the Target_URL and store it as part of the macro metadata
5. WHEN the user selects an existing macro and clicks "Edit", THE Control_Panel SHALL open the Macro_Editor with the macro's action chain, Target_URL, and Site_Icon loaded
6. WHEN the user clicks "Rename" on a macro, THE Control_Panel SHALL allow inline editing of the macro name
7. WHEN the user clicks "Delete" on a macro, THE Control_Panel SHALL display a confirmation dialog and, upon confirmation, permanently remove the macro
8. THE Extension SHALL persist all macros using Chrome sync storage (chrome.storage.sync) so that macros are synchronized across all devices where the user is signed in with the same Google account
9. IF the total macro data exceeds the chrome.storage.sync quota (100KB total, 8KB per item), THEN THE Extension SHALL display a descriptive warning message indicating the storage limit has been reached

### Requirement 2: Cross-Device Synchronization

**User Story:** As a user, I want my macros to be available on all my devices, so that I can use my automations regardless of which computer I am on.

#### Acceptance Criteria

1. THE Extension SHALL use chrome.storage.sync as the primary storage mechanism so that macros are automatically synchronized across all Chrome instances where the user is signed in with the same Google account
2. WHEN the user creates, edits, or deletes a macro on one device, THE Extension SHALL propagate the change to all other signed-in devices without requiring manual action
3. WHEN the Extension detects a storage change event from another device, THE Control_Panel SHALL refresh the macro list to reflect the updated data
4. IF the device is offline, THEN THE Extension SHALL store changes locally and synchronize them when connectivity is restored

### Requirement 3: Contextual Macro Filtering

**User Story:** As a user, I want to see only the macros relevant to the website I am currently browsing, so that I can quickly find and execute the right automation.

#### Acceptance Criteria

1. WHEN the user opens the Control_Panel, THE Extension SHALL detect the URL of the active browser tab
2. THE Control_Panel SHALL filter and display only the macros whose Site_Domain matches the domain of the active tab URL
3. THE Control_Panel SHALL display each macro with its Site_Icon, name, and Target_URL for easy identification
4. WHEN no macros match the current site domain, THE Control_Panel SHALL display a message indicating no macros are available for the current site and offer a button to create a new macro
5. THE Control_Panel SHALL provide a toggle to show all macros regardless of the current site, allowing the user to browse the full macro list

### Requirement 4: Action Chain Composition

**User Story:** As a user, I want to compose a sequence of actions by adding and configuring blocks, so that I can define exactly what the automation should do.

#### Acceptance Criteria

1. THE Macro_Editor SHALL display a list of available action types: move cursor, left click, right click, double click, scroll up, scroll down, wait, type text, and press key
2. WHEN the user adds an action to the chain, THE Macro_Editor SHALL insert the action at the end of the list with its default parameters
3. WHEN the user drags an action in the list, THE Macro_Editor SHALL reorder the action chain according to the new position
4. WHEN the user clicks on an action in the chain, THE Macro_Editor SHALL display the configurable parameters for that action (x/y coordinates, wait time in milliseconds, text to type, scroll amount in pixels)
5. WHEN the user clicks "Remove" on an action, THE Macro_Editor SHALL remove the action from the chain and reindex the remaining actions
6. THE Macro_Editor SHALL display each action with a representative icon, the action type, and a summary of configured parameters

### Requirement 5: Visual Coordinate Selection

**User Story:** As a user, I want to select points on the page by clicking on them, so that I do not need to type coordinates manually.

#### Acceptance Criteria

1. WHEN the user clicks the "Select Point" button on a cursor or click action, THE Visual_Selector SHALL activate a selection mode on the page with a crosshair cursor
2. WHILE the selection mode is active, THE Visual_Selector SHALL display the current x/y coordinates of the cursor in real time in a tooltip near the cursor
3. WHEN the user clicks on a point on the page during selection mode, THE Visual_Selector SHALL capture the x/y coordinates of the point and populate the corresponding action fields
4. WHEN the user presses the Escape key during selection mode, THE Visual_Selector SHALL cancel the selection and return to the Macro_Editor without changing the parameters

### Requirement 6: Macro Execution

**User Story:** As a user, I want to execute a macro on the current page, so that the actions are replayed automatically.

#### Acceptance Criteria

1. WHEN the user clicks "Execute" on a macro, THE Executor SHALL verify that the active tab URL matches the macro's Target_URL before starting execution
2. IF the active tab URL does not match the macro's Target_URL, THEN THE Executor SHALL display a warning message and offer the option to navigate to the Target_URL or cancel execution
3. WHEN the URL matches or the user confirms navigation, THE Executor SHALL replay each action in the chain sequentially on the active browser tab
4. WHILE a macro is executing, THE Control_Panel SHALL display a visual progress indicator showing the current action and the total number of actions
5. WHILE a macro is executing, THE Control_Panel SHALL display a "Stop" button to interrupt execution
6. WHEN the user clicks "Stop" during execution, THE Executor SHALL interrupt execution immediately after the current action completes
7. IF an action fails during execution (e.g., coordinates outside the viewport), THEN THE Executor SHALL log the error, stop execution, and display a descriptive message in the Control_Panel
8. WHEN execution of all actions completes successfully, THE Control_Panel SHALL display a completion notification

### Requirement 7: Execution Loop

**User Story:** As a user, I want to configure a macro to repeat its action chain multiple times or indefinitely, so that I can automate repetitive workflows without manually re-executing.

#### Acceptance Criteria

1. THE Macro_Editor SHALL allow the user to configure an Execution_Loop for each macro with the options: "Run once" (default), "Run N times", or "Run indefinitely"
2. WHEN "Run N times" is selected, THE Macro_Editor SHALL display an input field for the number of repetitions and validate that the value is a positive integer between 1 and 1000
3. WHEN "Run indefinitely" is selected, THE Macro_Editor SHALL display a warning that the macro will repeat until manually stopped
4. WHEN a macro with a loop is executed, THE Executor SHALL repeat the entire action chain according to the configured loop setting
5. WHILE a looped macro is executing, THE Control_Panel SHALL display the current loop iteration number alongside the action progress indicator
6. WHEN the user clicks "Stop" during a looped execution, THE Executor SHALL stop after the current action completes without starting the next iteration

### Requirement 8: Move Cursor Action

**User Story:** As a user, I want to move the cursor to a specific position on the page, so that subsequent actions occur at the correct location.

#### Acceptance Criteria

1. WHEN the "Move Cursor" action is executed, THE Executor SHALL position the cursor at the specified x/y coordinates on the page
2. THE Macro_Editor SHALL validate that the x and y coordinates are non-negative integers before saving the action

### Requirement 9: Click Actions

**User Story:** As a user, I want to perform automated clicks at specific positions, so that I can interact with page elements.

#### Acceptance Criteria

1. WHEN the "Left Click" action is executed, THE Executor SHALL simulate a left mouse button click at the specified x/y coordinates
2. WHEN the "Right Click" action is executed, THE Executor SHALL simulate a right mouse button click at the specified x/y coordinates
3. WHEN the "Double Click" action is executed, THE Executor SHALL simulate two rapid left button clicks at the specified x/y coordinates
4. THE Macro_Editor SHALL validate that the x and y coordinates for each click action are non-negative integers

### Requirement 10: Scroll Actions

**User Story:** As a user, I want to perform automated scrolling on the page, so that I can access content that is not visible.

#### Acceptance Criteria

1. WHEN the "Scroll Down" action is executed, THE Executor SHALL scroll the page down by the specified number of pixels
2. WHEN the "Scroll Up" action is executed, THE Executor SHALL scroll the page up by the specified number of pixels
3. THE Macro_Editor SHALL validate that the scroll amount is a positive integer greater than zero

### Requirement 11: Wait Action

**User Story:** As a user, I want to insert pauses between actions with fixed or random durations, so that I can wait for page loads and make the automation behave more naturally.

#### Acceptance Criteria

1. WHEN the "Wait" action is configured with a fixed time, THE Executor SHALL pause the chain execution for the specified time in milliseconds
2. WHEN the "Wait" action is configured with a random time range, THE Executor SHALL pause the chain execution for a random duration between the specified minimum and maximum values in seconds
3. THE Macro_Editor SHALL allow the user to choose between "Fixed" and "Random" wait modes for each wait action
4. WHEN "Fixed" mode is selected, THE Macro_Editor SHALL display a single input field for the wait time in milliseconds and validate that the value is an integer between 100 and 60000
5. WHEN "Random" mode is selected, THE Macro_Editor SHALL display two input fields (minimum and maximum) in seconds and validate that both are positive numbers and the minimum is less than the maximum

### Requirement 12: Type Text Action

**User Story:** As a user, I want to type text automatically into input fields, so that I can fill out forms.

#### Acceptance Criteria

1. WHEN the "Type Text" action is executed, THE Executor SHALL simulate character-by-character typing of the specified text into the currently focused element
2. THE Macro_Editor SHALL validate that the text field of the action contains at least 1 character

### Requirement 13: Press Key Action

**User Story:** As a user, I want to simulate keyboard key presses, so that I can interact with the page using keys like Enter, Escape, Tab, and function keys.

#### Acceptance Criteria

1. THE Macro_Editor SHALL include a "Press Key" action type in the list of available actions
2. WHEN the user adds a "Press Key" action, THE Macro_Editor SHALL display a dropdown or searchable list of supported keys including: Enter, Escape, Tab, Backspace, Delete, Arrow keys (Up, Down, Left, Right), Home, End, Page Up, Page Down, and function keys (F1 through F12)
3. THE Macro_Editor SHALL allow the user to configure optional modifier keys (Ctrl, Shift, Alt, Meta) to be held during the key press
4. WHEN the "Press Key" action is executed, THE Executor SHALL simulate a keydown and keyup event for the selected key on the currently focused element
5. WHEN modifier keys are configured, THE Executor SHALL simulate holding the modifier keys during the key press event
6. THE Macro_Editor SHALL validate that a key is selected before saving the action

### Requirement 14: Macro Import and Export

**User Story:** As a user, I want to export and import macros in JSON format, so that I can share automations and create backups.

#### Acceptance Criteria

1. WHEN the user clicks "Export" on a macro, THE Extension SHALL generate a JSON file containing the complete macro definition and initiate a download
2. WHEN the user clicks "Import" in the Control_Panel, THE Extension SHALL open a file picker limited to .json files
3. WHEN a valid JSON file is selected for import, THE Extension SHALL validate the file structure and add the macro to the macro list
4. IF the imported JSON file has an invalid structure, THEN THE Extension SHALL display a descriptive error message without adding any macro

### Requirement 15: Macro Serialization and Deserialization

**User Story:** As a developer, I want macros to be serialized and deserialized reliably, so that data is not corrupted.

#### Acceptance Criteria

1. THE Extension SHALL serialize each macro into JSON format containing: name, ordered list of actions, and for each action: type, parameters, and position in the chain
2. THE Extension SHALL deserialize macro JSON back into the original macro object preserving all fields
3. FOR ALL valid macros, serializing then deserializing SHALL produce an object equivalent to the original (round-trip property)
4. THE Pretty_Printer SHALL format macro objects into valid, human-readable JSON
