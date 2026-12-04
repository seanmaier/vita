import { expect, test } from 'vitest';
import { normalizeCompanyName } from './companyName.ts';

test('legal forms, case and punctuation do not tell companies apart', () => {
  expect(normalizeCompanyName('Nordlicht Software GmbH')).toBe('nordlicht software');
  expect(normalizeCompanyName('nordlicht  software')).toBe('nordlicht software');
  expect(normalizeCompanyName('Hafenkran Digital GmbH & Co. KG')).toBe('hafenkran digital');
  expect(normalizeCompanyName('S.A.P. SE')).toBe('sap');
  expect(normalizeCompanyName('Förderverein e.V.')).toBe('forderverein');
  expect(normalizeCompanyName('Straßenbau AG')).toBe('strassenbau');
});

test('a name made only of legal forms keeps them', () => {
  expect(normalizeCompanyName('AG')).toBe('ag');
  expect(normalizeCompanyName('  ')).toBe('');
});
