/**
 * Extracts the hostname (domain) from a URL string.
 * Uses the URL constructor for reliable parsing.
 */
export function extractDomain(url: string): string {
  return new URL(url).hostname;
}

/**
 * Checks whether the macro's target URL and the current tab URL
 * share the same domain (hostname).
 */
export function matches(macroTargetUrl: string, currentTabUrl: string): boolean {
  return extractDomain(macroTargetUrl) === extractDomain(currentTabUrl);
}
