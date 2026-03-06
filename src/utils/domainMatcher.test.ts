import { describe, it, expect } from 'vitest';
import { extractDomain, matches } from './domainMatcher';

describe('extractDomain', () => {
  it('extracts domain from a standard https URL', () => {
    expect(extractDomain('https://example.com/page')).toBe('example.com');
  });

  it('extracts domain from an http URL', () => {
    expect(extractDomain('http://example.com/page')).toBe('example.com');
  });

  it('extracts localhost', () => {
    expect(extractDomain('http://localhost:3000/app')).toBe('localhost');
  });

  it('extracts an IPv4 address', () => {
    expect(extractDomain('http://127.0.0.1:8080/api')).toBe('127.0.0.1');
  });

  it('extracts domain from URL with port', () => {
    expect(extractDomain('https://example.com:8443/secure')).toBe('example.com');
  });

  it('extracts subdomain', () => {
    expect(extractDomain('https://sub.example.com/path')).toBe('sub.example.com');
  });

  it('extracts domain from URL with trailing slash', () => {
    expect(extractDomain('https://example.com/')).toBe('example.com');
  });

  it('extracts domain from URL with query string', () => {
    expect(extractDomain('https://example.com/page?foo=bar&baz=1')).toBe('example.com');
  });

  it('extracts domain from URL with fragment', () => {
    expect(extractDomain('https://example.com/page#section')).toBe('example.com');
  });

  it('extracts domain from URL with query string and fragment', () => {
    expect(extractDomain('https://example.com/page?q=1#top')).toBe('example.com');
  });

  it('throws on invalid URL', () => {
    expect(() => extractDomain('not-a-url')).toThrow();
  });
});

describe('matches', () => {
  it('returns true for same domain with different paths', () => {
    expect(matches('https://example.com/page1', 'https://example.com/page2')).toBe(true);
  });

  it('returns true for http vs https on same domain', () => {
    expect(matches('http://example.com/a', 'https://example.com/b')).toBe(true);
  });

  it('returns false for different domains', () => {
    expect(matches('https://example.com/a', 'https://other.com/a')).toBe(false);
  });

  it('returns false when subdomain differs', () => {
    expect(matches('https://sub.example.com/a', 'https://example.com/a')).toBe(false);
  });

  it('matches localhost URLs regardless of port', () => {
    expect(matches('http://localhost:3000/app', 'http://localhost:8080/api')).toBe(true);
  });

  it('matches IP address URLs regardless of port', () => {
    expect(matches('http://127.0.0.1:3000/', 'http://127.0.0.1:9090/test')).toBe(true);
  });

  it('ignores query strings and fragments when matching', () => {
    expect(matches('https://example.com/p?a=1#x', 'https://example.com/q?b=2#y')).toBe(true);
  });
});
