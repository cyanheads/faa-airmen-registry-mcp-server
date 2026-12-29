/**
 * @fileoverview Comparison keys for synthetic person and city spellings.
 * @module tests/services/airmen/identity-keys.test
 */
import { describe, expect, it } from 'vitest';
import { foldCity, foldName } from '../../../src/services/airmen/importer.js';

describe('identity comparison keys', () => {
  it.each([
    ['García', 'GARCIA'],
    ['Jose\u0301', 'JOSE'],
    ['ø ł đ ð æ œ þ', 'O L D D AE OE TH'],
    ['ÄÖÜ', 'AOU'],
    ['AE OE UE', 'AE OE UE'],
    ['Smith, Jr.', 'SMITH JR'],
    ['Smith,Jr.', 'SMITH JR'],
    ["O'Bríen,  Jʼr. ", 'OBRIEN JR'],
    ['A/B-C 李 9 %_ *', 'A/B-C 李 9 %_ *'],
    ['‐‑‒–—―−', '-------'],
    ['. , \u0301', ''],
  ])('folds the name %s', (value, expected) => {
    expect(foldName(value)).toBe(expected);
  });

  it.each([
    ['St. Louis', 'SAINTLOUIS'],
    ['St.Louis', 'SAINTLOUIS'],
    ['St-Louis', 'SAINTLOUIS'],
    ['St–Louis', 'SAINTLOUIS'],
    ['St Louis', 'SAINTLOUIS'],
    ['Ste. Geneviève', 'SAINTEGENEVIEVE'],
    ['Ft. Worth', 'FORTWORTH'],
    ['Mt. Juliet', 'MOUNTJULIET'],
    ['MT JULIET', 'MOUNTJULIET'],
    ["O'Fallon", 'OFALLON'],
    ['O FALLON', 'OFALLON'],
    ['Lee’s Summit', 'LEESSUMMIT'],
    ['Winston-Salem', 'WINSTONSALEM'],
    ['St', 'ST'],
    ['ST -- ?', 'ST'],
    ['StLouis', 'STLOUIS'],
    ['East St Louis', 'EASTSTLOUIS'],
    ['St. 9', 'SAINT9'],
    ['St. ? 李', 'SAINT李'],
    ['Québec-2/3', 'QUEBEC23'],
    ['---', '---'],
    ['...', '...'],
  ])('folds the whole city %s', (value, expected) => {
    expect(foldCity(value)).toBe(expected);
  });
});
