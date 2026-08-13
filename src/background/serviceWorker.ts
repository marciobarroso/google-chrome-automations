/**
 * Background service worker for Chrome Task Automation.
 * Routes messages between popup and content scripts, manages macro execution flow.
 * Requirements: 2.2, 2.3, 6.1, 6.2, 6.3
 */

import type { Message } from '../models/messages.js';
import { getMacro, onSyncChanged } from '../services/storageService.js';
import { matches } from '../utils/domainMatcher.js';

console.log('[sw] Service worker loaded');

/** Track the active tab ID for forwarding messages to the content script. */
let activeTabId: number | null = null;

/** Track the floating editor window and its tab for message routing. */
let editorWindowId: number | null = null;
let editorTabId: number | null = null;

/**
 * Get the active tab in the current window.
 */
async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error('No active tab found');
  }
  return tab;
}

/**
 * Inject the content script into the specified tab.
 */
async function injectContentScript(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content/index.js'],
  });
}

/**
 * Send a message to the content script in the specified tab.
 */
async function sendToContentScript(tabId: number, message: Message): Promise<void> {
  await chrome.tabs.sendMessage(tabId, message);
}

/**
 * Execute a macro: load it, verify URL match, inject content script, start execution.
 */
async function executeMacro(macroId: string): Promise<Message> {
  const macro = await getMacro(macroId);
  if (!macro) {
    return { type: 'EXECUTION_COMPLETE', result: { status: 'error', completedActions: 0, completedIterations: 0, error: `Macro not found: ${macroId}` } };
  }

  const tab = await getActiveTab();
  const tabId = tab.id!;
  const currentUrl = tab.url ?? '';

  // Verify URL match (Req 6.1)
  if (currentUrl && !matches(macro.targetUrl, currentUrl)) {
    activeTabId = tabId;
    return { type: 'URL_MISMATCH', targetUrl: macro.targetUrl, currentUrl };
  }

  // URL matches — inject and execute
  activeTabId = tabId;
  await injectContentScript(tabId);
  await sendToContentScript(tabId, {
    type: 'START_EXECUTION',
    actions: macro.actions,
    loopConfig: macro.loopConfig,
  });

  return { type: 'START_EXECUTION', actions: macro.actions, loopConfig: macro.loopConfig };
}

/**
 * Navigate to the macro's target URL, wait for load, then inject and execute.
 */
async function navigateAndExecute(macroId: string): Promise<void> {
  const macro = await getMacro(macroId);
  if (!macro) return;

  const tab = await getActiveTab();
  const tabId = tab.id!;
  activeTabId = tabId;

  await chrome.tabs.update(tabId, { url: macro.targetUrl });

  // Wait for the page to finish loading before injecting
  return new Promise<void>((resolve) => {
    const onUpdated = (updatedTabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(onUpdated);

        injectContentScript(tabId)
          .then(() =>
            sendToContentScript(tabId, {
              type: 'START_EXECUTION',
              actions: macro.actions,
              loopConfig: macro.loopConfig,
            })
          )
          .then(() => resolve());
      }
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
  });
}

/**
 * Create a floating editor window and track its ID.
 */
async function createEditorWindow(url: string): Promise<void> {
  const win = await chrome.windows.create({
    url,
    type: 'popup',
    width: 420,
    height: 620,
  });
  if (win.id !== undefined) {
    editorWindowId = win.id;
    editorTabId = win.tabs?.[0]?.id ?? null;
  }
}

/**
 * Main message handler for messages from popup and content scripts.
 */
function handleMessage(
  message: Message,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void
): boolean | undefined {
  console.log('[sw] handleMessage:', message.type);
  switch (message.type) {
    case 'EXECUTE_MACRO': {
      console.log('[sw] EXECUTE_MACRO, macroId:', message.macroId);
      executeMacro(message.macroId).then((response) => {
        sendResponse(response);
      });
      return true; // async response
    }

    case 'NAVIGATE_AND_EXECUTE': {
      navigateAndExecute(message.macroId).then(() => {
        sendResponse({ ack: true });
      });
      return true; // async response
    }

    case 'STOP_EXECUTION': {
      if (activeTabId !== null) {
        sendToContentScript(activeTabId, { type: 'STOP_EXECUTION' }).then(() => {
          sendResponse({ ack: true });
        });
        return true;
      }
      sendResponse({ ack: true });
      return undefined;
    }

    case 'OPEN_EDITOR': {
      const macroId = message.macroId;
      console.log('[sw] OPEN_EDITOR, macroId:', message.macroId, 'editorWindowId:', editorWindowId);

      // Build editor URL
      const editorUrl = macroId !== null
        ? chrome.runtime.getURL(`editor/editor.html?macroId=${encodeURIComponent(macroId)}`)
        : chrome.runtime.getURL('editor/editor.html');

      // If window already exists, try to focus it
      if (editorWindowId !== null) {
        chrome.windows.update(editorWindowId, { focused: true }).then(() => {
          if (editorTabId !== null) {
            return chrome.tabs.update(editorTabId, { url: editorUrl });
          }
        }).then(() => {
          sendResponse({ ack: true });
        }).catch(() => {
          // Window was closed between check and focus — create new one
          editorWindowId = null;
          editorTabId = null;
          createEditorWindow(editorUrl).then(() => sendResponse({ ack: true }));
        });
        return true;
      }

      // Create new window
      createEditorWindow(editorUrl).then(() => sendResponse({ ack: true }));
      return true;
    }

    case 'ACTIVATE_SELECTOR': {
      getActiveTab().then(async (tab) => {
        const tabId = tab.id!;
        activeTabId = tabId;
        await injectContentScript(tabId);
        await sendToContentScript(tabId, { type: 'ACTIVATE_SELECTOR' });
        sendResponse({ ack: true });
      });
      return true; // async response
    }

    // Forward content script messages to popup
    case 'ACTION_PROGRESS':
    case 'EXECUTION_COMPLETE': {
      chrome.runtime.sendMessage(message).catch(() => {
        // Popup may be closed; ignore errors
      });
      sendResponse({ ack: true });
      return undefined;
    }

    case 'SELECTOR_RESULT': {
      // Route to floating editor tab if open
      if (editorTabId !== null) {
        chrome.tabs.sendMessage(editorTabId, message).catch(() => {
          // Editor may have been closed
        });
      }
      // Discard silently if no editor tab (Req 6.4)
      sendResponse({ ack: true });
      return undefined;
    }

    case 'MACRO_SAVED': {
      console.log('[sw] MACRO_SAVED, macroId:', message.macroId);
      // Broadcast SYNC_CHANGED to popup
      const syncMsg: Message = { type: 'SYNC_CHANGED' };
      chrome.runtime.sendMessage(syncMsg).catch(() => {
        // Popup may be closed
      });
      sendResponse({ ack: true });
      return undefined;
    }

    default:
      return undefined;
  }
}

// Register the message listener
chrome.runtime.onMessage.addListener(handleMessage);

// Listen for sync storage changes and broadcast to popup (Req 2.2, 2.3)
onSyncChanged(() => {
  const syncMessage: Message = { type: 'SYNC_CHANGED' };
  chrome.runtime.sendMessage(syncMessage).catch(() => {
    // Popup may be closed; ignore errors
  });
});

// Reset editor tracking state when the floating editor window is closed (Req 6.1)
chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === editorWindowId) {
    editorWindowId = null;
    editorTabId = null;
  }
});
