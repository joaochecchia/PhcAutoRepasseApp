/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanDocument, documentError, documentKind, documentStatus, formatDocument, isValidCnpj, isValidCpf } from './document.ts';

test('o tipo sai do documento: até 11 dígitos é CPF; letra ou mais de 11 é CNPJ', () => {
  assert.equal(documentKind(''), null);
  assert.equal(documentKind('529.982'), 'cpf');
  assert.equal(documentKind('52998224725'), 'cpf');
  assert.equal(documentKind('112223330001'), 'cnpj');
  assert.equal(documentKind('12A'), 'cnpj');
});

test('limpa pontuação, sobe as letras e corta em 14', () => {
  assert.equal(cleanDocument('12.abc.345/01de-35xyz'), '12ABC34501DE35');
});

test('máscara acompanha o tipo', () => {
  assert.equal(formatDocument('52998224725'), '529.982.247-25');
  assert.equal(formatDocument('5299822'), '529.982.2');
  assert.equal(formatDocument('11222333000181'), '11.222.333/0001-81');
  assert.equal(formatDocument('12abc34501de35'), '12.ABC.345/01DE-35');
});

test('CPF e CNPJ (inclusive o alfanumérico da Receita) conferem os verificadores', () => {
  assert.equal(isValidCpf('52998224725'), true);
  assert.equal(isValidCpf('52998224724'), false);
  assert.equal(isValidCpf('11111111111'), false);
  assert.equal(isValidCnpj('11222333000181'), true);
  assert.equal(isValidCnpj('12ABC34501DE35'), true);
  assert.equal(isValidCnpj('12ABC34501DE36'), false);
  assert.equal(isValidCnpj('12ABC34501DEA5'), false);
});

test('11 dígitos que não fecham como CPF não acusam erro de CNPJ', () => {
  assert.deepEqual(documentStatus('11222333000'), { state: 'invalid-cpf-or-partial-cnpj' });
  assert.equal(documentError('11222333000'), 'CPF inválido. Se for CNPJ, continue digitando.');
  assert.deepEqual(documentStatus('112223330001'), { state: 'typing', kind: 'cnpj' });
  assert.deepEqual(documentStatus('52998224725'), { state: 'valid', kind: 'cpf' });
  assert.equal(documentError(''), 'Informe o CPF ou o CNPJ.');
});
