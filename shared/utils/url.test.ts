import { expect, test } from 'vitest';
import { normalizeUrl, sameUrl } from '#shared/utils/url.ts';

test('normalizeUrl ignores scheme, www, trailing slash and query/fragment', () => {
  expect(normalizeUrl('https://www.example.com/jobs/42/')).toBe('example.com/jobs/42');
  expect(normalizeUrl('http://example.com/jobs/42?utm_source=mail#apply')).toBe('example.com/jobs/42');
});

test('normalizeUrl falls back to a trimmed lowercase string for an unparsable value', () => {
  expect(normalizeUrl('  Not A URL  ')).toBe('not a url');
});

test('sameUrl matches postings reached through different tracking links, not unrelated or missing ones', () => {
  expect(sameUrl('https://example.com/jobs/42?ref=linkedin', 'https://www.example.com/jobs/42/')).toBe(true);
  expect(sameUrl('https://example.com/jobs/42', 'https://example.com/jobs/43')).toBe(false);
  expect(sameUrl(undefined, 'https://example.com/jobs/42')).toBe(false);
});
