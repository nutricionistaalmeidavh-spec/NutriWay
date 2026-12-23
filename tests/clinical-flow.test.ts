import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageAt } from '../apps/web/src/lib/age.ts';
import { restrictionTerms } from '../apps/web/src/lib/anamnesis.ts';
import { localInstant } from '../apps/web/src/lib/instant.ts';
import { mealMoment, personTone } from '../apps/web/src/lib/tones.ts';
import { portalMessage, whatsappLink, whatsappNumber } from '../apps/web/src/lib/whatsapp.ts';

test('idade usa a data da consulta e só conta o aniversário já feito', () => {
  assert.equal(ageAt('1990-05-12', '2026-05-11T08:00')?.years, 35);
  assert.equal(ageAt('1990-05-12', '2026-05-12T08:00')?.years, 36);
  assert.deepEqual(ageAt('2024-01-31', '2024-03-01'), { years: 0, months: 1, days: 30 });
  assert.equal(ageAt(null, '2026-05-12'), null);
  assert.equal(ageAt('2027-01-01', '2026-05-12'), null);
  assert.equal(ageAt('2026-02-31', '2026-05-12'), null);
});

test('anamnese sem alergia não vira restrição', () => {
  for (const text of [
    'Nenhuma relatada nesta ficha fictícia.',
    'Nega alergias',
    'Não há',
    'Sem alergias ou restrições',
    'não possui restrições',
    '',
  ])
    assert.deepEqual(restrictionTerms(text), [], text);
});

test('termos da anamnese saem limpos e sem repetição', () => {
  assert.deepEqual(restrictionTerms('Alergia a amendoim (grave); intolerância à lactose.'), [
    'amendoim',
    'lactose',
  ]);
  assert.deepEqual(restrictionTerms('Alergias: camarão, frutos do mar e ovo'), [
    'camarão',
    'frutos do mar',
    'ovo',
  ]);
  assert.deepEqual(restrictionTerms('Sem glúten. Não come carne suína. Glúten'), ['Glúten', 'carne suína']);
  assert.deepEqual(restrictionTerms('Leite e derivados'), ['Leite']);
});

test('frase longa não vira termo de busca', () => {
  assert.deepEqual(restrictionTerms('Relata desconforto depois de refeições muito volumosas à noite'), []);
});

test('número do WhatsApp aceita formatos brasileiros e ignora os desconhecidos', () => {
  assert.equal(whatsappNumber('(16) 99999-1234'), '5516999991234');
  assert.equal(whatsappNumber('016 3333-1234'), '551633331234');
  assert.equal(whatsappNumber('+55 16 99999-1234'), '5516999991234');
  assert.equal(whatsappNumber('+351 912 345 678'), '351912345678');
  assert.equal(whatsappNumber('99999-1234'), '');
  assert.equal(whatsappNumber(null), '');
});

test('mensagem do portal leva endereço e código', () => {
  const message = portalMessage('Mariana Costa', 'https://exemplo.invalid/#/paciente', 'abc');
  assert.match(message, /^Olá, Mariana!/);
  assert.ok(message.includes('https://exemplo.invalid/#/paciente'));
  assert.equal(new URL(whatsappLink('16999991234', message)).searchParams.get('text'), message);
});

test('registro feito à noite no Brasil fica no dia certo', () => {
  const zone = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
  try {
    assert.equal(localInstant('2026-12-24T01:30:00.000Z'), '2026-12-23T22:30');
    assert.equal(localInstant('2026-12-24 01:30:00'), '2026-12-23T22:30');
    assert.equal(localInstant('2026-12-23T22:30'), '2026-12-23T22:30');
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test('cor acompanha a pessoa e o horário da refeição', () => {
  assert.equal(personTone('Mariana Costa'), personTone('Mariana Costa'));
  assert.deepEqual(['07:00', '10:00', '12:30', '16:00', '19:30', '23:00', '02:00', ''].map(mealMoment), [
    'breakfast',
    'snack',
    'lunch',
    'afternoon',
    'dinner',
    'dinner',
    'dinner',
    'unknown',
  ]);
});
