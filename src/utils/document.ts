/**
 * CPF ou CNPJ num campo só. O tipo sai do próprio documento: até 11 dígitos é CPF; com letra ou mais de 11
 * posições é CNPJ. O CNPJ alfanumérico da Receita (desde julho de 2026) tem letras maiúsculas nas 12 primeiras
 * posições e os 2 verificadores numéricos; o cálculo usa o código ASCII menos 48 de cada posição, então o CNPJ só
 * com números segue a conta de sempre. O servidor confere de novo e decide.
 */

export type DocumentKind = 'cpf' | 'cnpj';

/** Só letras e números, em maiúsculas, até 14 posições. */
export const cleanDocument = (value: string) =>
  value
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .slice(0, 14);

/** null enquanto vazio. */
export function documentKind(value: string): DocumentKind | null {
  const doc = cleanDocument(value);
  if (!doc) return null;
  return /[A-Z]/.test(doc) || doc.length > 11 ? 'cnpj' : 'cpf';
}

function mold(value: string, pattern: string) {
  let out = '';
  let index = 0;
  for (const char of pattern) {
    if (index >= value.length) break;
    out += char === '#' ? value[index++] : char;
  }
  return out;
}

/** 52998224725 → 529.982.247-25; 12ABC34501DE35 → 12.ABC.345/01DE-35 */
export function formatDocument(value: string) {
  const doc = cleanDocument(value);
  return documentKind(doc) === 'cnpj' ? mold(doc, '##.###.###/####-##') : mold(doc, '###.###.###-##');
}

function checkDigits(doc: string, cpf: boolean) {
  const size = doc.length;
  if (doc.split('').every((char) => char === doc[0])) return false;
  for (let end = size - 2; end < size; end++) {
    let sum = 0;
    for (let i = 0; i < end; i++) {
      const weight = cpf ? end + 1 - i : ((end - 1 - i) % 8) + 2;
      sum += (doc.charCodeAt(i) - 48) * weight;
    }
    const rest = sum % 11;
    if ((rest < 2 ? 0 : 11 - rest) !== doc.charCodeAt(end) - 48) return false;
  }
  return true;
}

export const isValidCpf = (value: string) => /^[0-9]{11}$/.test(value) && checkDigits(value, true);
export const isValidCnpj = (value: string) => /^[0-9A-Z]{12}[0-9]{2}$/.test(value) && checkDigits(value, false);

export type DocumentStatus =
  | { state: 'empty' }
  /** Ainda digitando: não mostra erro. */
  | { state: 'typing'; kind: DocumentKind }
  | { state: 'valid'; kind: DocumentKind }
  /** 11 dígitos que não fecham como CPF: pode ser o começo de um CNPJ. */
  | { state: 'invalid-cpf-or-partial-cnpj' }
  | { state: 'invalid'; kind: DocumentKind };

export function documentStatus(value: string): DocumentStatus {
  const doc = cleanDocument(value);
  const kind = documentKind(doc);
  if (!kind) return { state: 'empty' };
  if (kind === 'cpf') {
    if (doc.length < 11) return { state: 'typing', kind };
    return isValidCpf(doc) ? { state: 'valid', kind } : { state: 'invalid-cpf-or-partial-cnpj' };
  }
  if (doc.length < 14) return { state: 'typing', kind };
  return isValidCnpj(doc) ? { state: 'valid', kind } : { state: 'invalid', kind };
}

/** Mensagem de erro do documento, só quando a pessoa tenta seguir. */
export function documentError(value: string) {
  const status = documentStatus(value);
  switch (status.state) {
    case 'valid':
      return '';
    case 'empty':
      return 'Informe o CPF ou o CNPJ.';
    case 'typing':
      return status.kind === 'cpf' ? 'O CPF tem 11 números.' : 'O CNPJ tem 14 posições.';
    case 'invalid-cpf-or-partial-cnpj':
      return 'CPF inválido. Se for CNPJ, continue digitando.';
    case 'invalid':
      return 'CNPJ inválido. Confira os números e as letras.';
  }
}
