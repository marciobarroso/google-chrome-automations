import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import { generateRandomDuration, Executor } from './executor';
import { ActionType, WaitAction, LoopConfig } from '../models/types';

/**
 * Feature: chrome-task-automation, Property 9: Random wait duration within bounds
 *
 * For any Wait action configured with random mode and valid min/max values,
 * the generated wait duration SHALL be greater than or equal to `min` and
 * less than or equal to `max`.
 *
 * **Validates: Requirements 11.2**
 */
describe('Property 9: Random wait duration within bounds', () => {
  it('generated duration is within [min*1000, max*1000] for any valid min < max', () => {
    fc.assert(
      fc.property(
        fc
          .tuple(
            fc.double({ min: 0.01, max: 100, noNaN: true }),
            fc.double({ min: 0.01, max: 100, noNaN: true }),
          )
          .filter(([a, b]) => a !== b)
          .map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]),
        ([minSec, maxSec]) => {
          const durationMs = generateRandomDuration(minSec, maxSec);
          const lowerBound = minSec * 1000;
          const upperBound = maxSec * 1000;

          expect(durationMs).toBeGreaterThanOrEqual(lowerBound);
          expect(durationMs).toBeLessThanOrEqual(upperBound);
        },
      ),
      { numRuns: 100 },
    );
  });
});

/**
 * Feature: chrome-task-automation, Property 11: Loop execution count
 *
 * For any action chain and a loop configuration of mode `n_times` with count `N`,
 * the Executor SHALL execute the complete action chain exactly `N` times,
 * resulting in `N * actions.length` total action executions.
 *
 * **Validates: Requirements 7.4**
 */
describe('Property 11: Loop execution count', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('executes N * actions.length total actions for n_times loop with count N', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 5 }),
        fc.integer({ min: 1, max: 20 }),
        async (actionCount, loopCount) => {
          const actions: WaitAction[] = Array.from({ length: actionCount }, (_, i) => ({
            id: `wait-${i}`,
            type: ActionType.WAIT as const,
            position: i,
            mode: 'fixed' as const,
            fixedTimeMs: 100,
          }));

          const loopConfig: LoopConfig = { mode: 'n_times', count: loopCount };

          const executor = new Executor();

          const resultPromise = executor.execute(actions, loopConfig);

          // Advance fake timers one step at a time for each wait action
          const totalWaits = loopCount * actionCount;
          for (let i = 0; i < totalWaits; i++) {
            await vi.advanceTimersByTimeAsync(100);
          }

          const result = await resultPromise;

          expect(result.status).toBe('completed');
          expect(result.completedActions).toBe(loopCount * actionCount);
          expect(result.completedIterations).toBe(loopCount);
        },
      ),
      { numRuns: 100 },
    );
  });
});

import { matches } from '../utils/domainMatcher';

/**
 * Feature: chrome-task-automation, Property 12: URL match verification before execution
 *
 * For any macro with a `targetUrl` and any active tab URL, the Executor SHALL allow
 * execution without warning if and only if the active tab URL matches the macro's
 * `targetUrl`. A mismatch SHALL trigger the warning flow.
 *
 * **Validates: Requirements 6.1**
 */
describe('Property 12: URL match verification before execution', () => {
  it('matches() returns true for same hostname and false for different hostnames', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          // Matching pair: same hostname, possibly different protocol/path
          fc.record({
            hostname: fc.domain(),
            protocol1: fc.constantFrom('http', 'https'),
            protocol2: fc.constantFrom('http', 'https'),
            path1: fc.webPath(),
            path2: fc.webPath(),
          }).map(({ hostname, protocol1, protocol2, path1, path2 }) => ({
            macroUrl: `${protocol1}://${hostname}${path1}`,
            tabUrl: `${protocol2}://${hostname}${path2}`,
            shouldMatch: true,
          })),
          // Non-matching pair: different hostnames
          fc.record({
            hostname1: fc.domain(),
            hostname2: fc.domain(),
            protocol1: fc.constantFrom('http', 'https'),
            protocol2: fc.constantFrom('http', 'https'),
            path1: fc.webPath(),
            path2: fc.webPath(),
          })
            .filter(({ hostname1, hostname2 }) => hostname1 !== hostname2)
            .map(({ hostname1, hostname2, protocol1, protocol2, path1, path2 }) => ({
              macroUrl: `${protocol1}://${hostname1}${path1}`,
              tabUrl: `${protocol2}://${hostname2}${path2}`,
              shouldMatch: false,
            })),
        ),
        ({ macroUrl, tabUrl, shouldMatch }) => {
          const result = matches(macroUrl, tabUrl);
          expect(result).toBe(shouldMatch);
        },
      ),
      { numRuns: 100 },
    );
  });
});
