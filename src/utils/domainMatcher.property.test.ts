import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { extractDomain, matches } from './domainMatcher';
import { MacroSummary } from '../models/types';

/**
 * Feature: chrome-task-automation, Property 3: Domain extraction correctness
 *
 * For any valid URL string, extractDomain(url) SHALL return the hostname
 * portion of the URL. Specifically, for any URL constructed as
 * protocol + "://" + hostname + path, extracting the domain SHALL yield
 * exactly hostname.
 *
 * Validates: Requirements 1.4
 */
describe('Property 3: Domain extraction correctness', () => {
  it('extractDomain returns the hostname for any valid URL', () => {
    const arbProtocol = fc.constantFrom('http', 'https');
    const arbHostname = fc.domain();
    const arbPath = fc.webPath();

    fc.assert(
      fc.property(arbProtocol, arbHostname, arbPath, (protocol, hostname, path) => {
        const url = `${protocol}://${hostname}${path}`;
        const result = extractDomain(url);
        expect(result).toBe(hostname);
      }),
      { numRuns: 100 },
    );
  });
});

/**
 * Feature: chrome-task-automation, Property 4: Domain-based macro filtering
 *
 * For any list of macros and any current tab URL, filtering macros by domain
 * SHALL return only macros whose siteDomain matches the domain extracted from
 * the current tab URL. No macro with a non-matching domain SHALL appear in
 * the result, and no macro with a matching domain SHALL be excluded.
 *
 * Validates: Requirements 3.2
 */
describe('Property 4: Domain-based macro filtering', () => {
  it('filtering by domain returns exactly the macros whose siteDomain matches the current URL domain', () => {
    const arbProtocol = fc.constantFrom('http', 'https');
    const arbDomain = fc.domain();
    const arbPath = fc.webPath();

    const arbMacroSummary = fc.record({
      id: fc.uuidV(4),
      name: fc.string({ minLength: 1, maxLength: 30 }),
      targetUrl: fc.tuple(arbProtocol, arbDomain, arbPath).map(
        ([proto, host, path]) => `${proto}://${host}${path}`,
      ),
      siteIcon: fc.constantFrom('globe', 'shopping', 'social', 'work', 'code'),
      actionCount: fc.nat({ max: 50 }),
    }).map((rec) => ({
      ...rec,
      siteDomain: new URL(rec.targetUrl).hostname,
    })) as fc.Arbitrary<MacroSummary>;

    const arbCurrentUrl = fc.tuple(arbProtocol, arbDomain, arbPath).map(
      ([proto, host, path]) => `${proto}://${host}${path}`,
    );

    fc.assert(
      fc.property(
        fc.array(arbMacroSummary, { minLength: 0, maxLength: 20 }),
        arbCurrentUrl,
        (macros, currentUrl) => {
          const currentDomain = extractDomain(currentUrl);

          // Filter using the matches function (same logic the app uses)
          const filtered = macros.filter((m) => matches(m.targetUrl, currentUrl));

          // Every returned macro must have a matching domain
          for (const macro of filtered) {
            expect(macro.siteDomain).toBe(currentDomain);
          }

          // Every macro with a matching domain must be in the result
          const expected = macros.filter((m) => m.siteDomain === currentDomain);
          expect(filtered).toHaveLength(expected.length);
        },
      ),
      { numRuns: 100 },
    );
  });
});
