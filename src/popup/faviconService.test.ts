import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DEFAULT_ICON,
  isFaviconUrl,
  getGoogleFaviconUrl,
  getFaviconForUrl,
  getActiveFavicon,
} from './faviconService';

describe('getGoogleFaviconUrl', () => {
  it('returns expected Google Favicon API URL for a domain', () => {
    expect(getGoogleFaviconUrl('example.com')).toBe(
      'https://www.google.com/s2/favicons?domain=example.com&sz=32'
    );
  });
});

describe('getFaviconForUrl', () => {
  it('returns Google Favicon URL for a valid URL', () => {
    expect(getFaviconForUrl('https://example.com/path')).toBe(
      'https://www.google.com/s2/favicons?domain=example.com&sz=32'
    );
  });

  it('returns DEFAULT_ICON for an invalid URL', () => {
    expect(getFaviconForUrl('not-a-url')).toBe(DEFAULT_ICON);
  });
});

describe('isFaviconUrl', () => {
  it('returns true for a URL starting with https', () => {
    expect(isFaviconUrl('https://example.com/favicon.ico')).toBe(true);
  });

  it('returns false for a legacy icon key', () => {
    expect(isFaviconUrl('globe')).toBe(false);
  });

  it('returns false for an empty string', () => {
    expect(isFaviconUrl('')).toBe(false);
  });
});

describe('getActiveFavicon', () => {
  beforeEach(() => {
    // Reset chrome.tabs.query mock before each test
    globalThis.chrome = {
      tabs: {
        query: vi.fn(),
      },
    } as unknown as typeof chrome;
  });

  it('returns favIconUrl from the active tab when available', async () => {
    vi.mocked(chrome.tabs.query).mockResolvedValue([
      { favIconUrl: 'https://example.com/favicon.ico', url: 'https://example.com' } as chrome.tabs.Tab,
    ]);

    const result = await getActiveFavicon();
    expect(result).toBe('https://example.com/favicon.ico');
  });

  it('falls back to Google Favicon API when favIconUrl is missing', async () => {
    vi.mocked(chrome.tabs.query).mockResolvedValue([
      { url: 'https://example.com/page' } as chrome.tabs.Tab,
    ]);

    const result = await getActiveFavicon();
    expect(result).toBe('https://www.google.com/s2/favicons?domain=example.com&sz=32');
  });

  it('returns null when no active tab is found', async () => {
    vi.mocked(chrome.tabs.query).mockResolvedValue([]);

    const result = await getActiveFavicon();
    expect(result).toBeNull();
  });

  it('returns null when chrome.tabs.query throws', async () => {
    vi.mocked(chrome.tabs.query).mockRejectedValue(new Error('API error'));

    const result = await getActiveFavicon();
    expect(result).toBeNull();
  });
});
