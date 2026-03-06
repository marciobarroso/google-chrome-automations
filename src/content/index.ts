/**
 * Content script entry point.
 * Listens for messages from the background service worker and delegates
 * to the Executor (macro playback) and VisualSelector (coordinate picking).
 * Requirements: 6.3, 6.6, 5.1
 */

import { Executor } from './executor.js';
import { VisualSelector } from './visualSelector.js';
import type { Message } from '../models/messages.js';

let executor: Executor | null = null;

function handleMessage(
  message: Message,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void
): boolean | undefined {
  switch (message.type) {
    case 'START_EXECUTION': {
      executor = new Executor();

      executor.onProgress((progress) => {
        chrome.runtime.sendMessage({ type: 'ACTION_PROGRESS', progress });
      });

      executor.execute(message.actions, message.loopConfig).then((result) => {
        chrome.runtime.sendMessage({ type: 'EXECUTION_COMPLETE', result });
      });

      sendResponse({ ack: true });
      return undefined;
    }

    case 'STOP_EXECUTION': {
      if (executor) {
        executor.stop();
      }
      sendResponse({ ack: true });
      return undefined;
    }

    case 'ACTIVATE_SELECTOR': {
      const selector = new VisualSelector();
      selector.activate().then((coordinates) => {
        chrome.runtime.sendMessage({ type: 'SELECTOR_RESULT', coordinates });
      });

      sendResponse({ ack: true });
      return undefined;
    }

    default:
      return undefined;
  }
}

chrome.runtime.onMessage.addListener(handleMessage);
