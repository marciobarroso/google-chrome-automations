/**
 * Favicon utility module for obtaining and managing site favicons.
 * Stateless — all functions are pure utilities (except getActiveFavicon which uses chrome.tabs).
 */

/** The Lucide "globe" icon name used as the default/fallback identifier. */
export const DEFAULT_ICON = 'globe';

/**
 * Checks if a siteIcon value is a favicon URL (vs a legacy emoji key).
 * Returns true if the value starts with "http".
 */
export function isFaviconUrl(siteIcon: string): boolean {
  return siteIcon.startsWith('http');
}

/**
 * Builds a favicon URL for a given domain using the Google Favicon API.
 */
export function getGoogleFaviconUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
}

/**
 * Determines the best favicon URL for a given target URL.
 * Extracts the domain via new URL() and returns the Google Favicon API URL.
 * Returns DEFAULT_ICON on invalid URL.
 */
export function getFaviconForUrl(targetUrl: string): string {
  try {
    const { hostname } = new URL(targetUrl);
    return getGoogleFaviconUrl(hostname);
  } catch {
    return DEFAULT_ICON;
  }
}

/**
 * Gets the favicon URL for the currently active tab.
 * Returns the tab's favIconUrl if available, otherwise falls back
 * to the Google Favicon API using the tab's URL domain.
 * Returns null if no URL can be determined.
 */
export async function getActiveFavicon(): Promise<string | null> {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab) return null;

    if (tab.favIconUrl) {
      return tab.favIconUrl;
    }

    if (tab.url) {
      try {
        const { hostname } = new URL(tab.url);
        return getGoogleFaviconUrl(hostname);
      } catch {
        return null;
      }
    }

    return null;
  } catch {
    return null;
  }
}
