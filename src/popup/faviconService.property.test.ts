import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { getFaviconForUrl, isFaviconUrl } from './faviconService';

// Feature: ui-polish-favicon-lucide, Property 1: Google Favicon URL construction
/**
 * Property 1: Google Favicon URL construction
 *
 * For any valid URL with a parseable domain, getFaviconForUrl(url) should return
 * a string matching `https://www.google.com/s2/favicons?domain={extractedDomain}&sz=32`,
 * where {extractedDomain} equals the hostname extracted from the input URL.
 *
 * Validates: Requirements 1.2, 1.4
 */
describe('Property 1: Google Favicon URL construction', () => {
  it('getFaviconForUrl(url) returns Google Favicon API URL with correct domain for any valid URL', () => {
    fc.assert(
      fc.property(
        fc.webUrl(),
        (url) => {
          const expectedDomain = new URL(url).hostname;
          const result = getFaviconForUrl(url);

          expect(result).toBe(
            `https://www.google.com/s2/favicons?domain=${expectedDomain}&sz=32`,
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});

// Feature: ui-polish-favicon-lucide, Property 4: isFaviconUrl classification
/**
 * Property 4: isFaviconUrl classification
 *
 * For any string s, isFaviconUrl(s) should return true if and only if s starts
 * with "http". This means all legacy emoji keys ("globe", "shopping", "social",
 * "work", "code") return false, and all favicon URLs (starting with "http://" or
 * "https://") return true.
 *
 * Validates: Requirements 6.1, 6.2, 6.3
 */
describe('Property 4: isFaviconUrl classification', () => {
  it('isFaviconUrl(s) === s.startsWith("http") for any mix of URLs and non-URL strings', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.webUrl(),
          fc.string(),
          fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'),
        ),
        (s) => {
          expect(isFaviconUrl(s)).toBe(s.startsWith('http'));
        },
      ),
      { numRuns: 100 },
    );
  });
});
