import test from 'node:test';
import assert from 'node:assert/strict';
import {
  avisosComissao,
  calcularMediaFinal,
  calcularProximoNumeroPlenaria,
  computeNextDtsNumber,
  cruzarDadosDepartamento,
  escapeHtml,
  formatarNomePastaPlenaria,
  parseDelimited,
  parseMembros,
  parseNomesFromPaste,
  romano,
  sanitizeExternalUrl,
  validarBaremaCandidato,
  verificarConformidadeGedoc,
} from './ssnRules';
import { createInitialStore } from '../data/seedData';
import { generateUnifiedCodeGs, normalizeImportedStore } from '../services/appsScriptBridge';

test('parseMembros handles docentes, roles, and non-docentes', () => {
  const raw = [
    'ANA LÚCIA PEREIRA (SIAPE 1234567) – Presidente',
    'BEATRIZ MORAES (SIAPE 2345678) – Suplente',
    'MARIA DA SILVA SANTOS (Aluno) – Suplente',
  ].join('\n');

  const parsed = parseMembros(raw);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].papel, 'Presidente');
  assert.equal(parsed[0].siape, '1234567');
  assert.equal(parsed[2].vinc, 'Aluno');
  assert.equal(parsed[2].papel, 'Suplente');

  const multi = [
    'Ana Lúcia Pereira (SIAPE 1234567) – Presidente',
    'Beatriz Moraes Carvalho (SIAPE 2345678) – Titular',
    'Carlos Eduardo Vasconcelos (SIAPE 3456789) – Membro',
    'Denise Souza Ribeiro (SIAPE 4567890) – 1ª Suplente',
  ].join('\n');
  const parsedMulti = parseMembros(multi);
  assert.equal(parsedMulti.length, 4);
  assert.equal(parsedMulti[1].nome, 'Beatriz Moraes Carvalho');
  assert.equal(parsedMulti[1].papel, 'Membro');
  assert.equal(parsedMulti[2].nome, 'Carlos Eduardo Vasconcelos');
  assert.equal(parsedMulti[2].papel, 'Membro');
  assert.equal(parsedMulti[3].papel, 'Suplente');
});

test('avisosComissao flags duplicate members and multiple presidents', () => {
  const raw = [
    'ANA LÚCIA PEREIRA (SIAPE 1234567) – Presidente',
    'ANA LÚCIA PEREIRA (SIAPE 1234567)',
    'BEATRIZ MORAES (SIAPE 2345678) – Presidente',
  ].join('\n');

  const warns = avisosComissao(raw);
  assert.equal(warns.length, 2);
  assert.ok(warns[0].includes('Nome repetido'));
  assert.ok(warns[1].includes('2 presidentes'));
});

test('parseNomesFromPaste and parseDelimited clean numbering and delimiters', () => {
  const paste = parseNomesFromPaste('1. Ana Maria\n2) Carlos Silva\n- Denise Souza');
  assert.deepEqual(paste, ['Ana Maria', 'Carlos Silva', 'Denise Souza']);

  const csv = parseDelimited('1; João Pedro; SIAPE 123\n2\tMaria Clara\tAtiva');
  assert.deepEqual(csv, ['JOÃO PEDRO', 'MARIA CLARA']);
});

test('calcularMediaFinal and validarBaremaCandidato enforce weights and ceilings', () => {
  const { media, habilitado } = calcularMediaFinal(
    { esc: 8.5, did: 8.0, tit: 7.0 },
    { pesoEscrita: 4, pesoDidatica: 3, pesoTitulos: 3 }
  );
  assert.equal(Number(media.toFixed(2)), 7.9);
  assert.equal(habilitado, true);

  const baremaOk = validarBaremaCandidato(
    { tit: 18 },
    { g1: 3, g2: 2, g3: 1, g4: 1 },
    { pesoTitG1: 4, pesoTitG2: 3, pesoTitG3: 2, pesoTitG4: 1 }
  );
  assert.equal(baremaOk.maxPermitido, 21);
  assert.equal(baremaOk.excedeu, false);

  const baremaExcedido = validarBaremaCandidato(
    { tit: 25 },
    { g1: 3, g2: 2, g3: 1, g4: 1 },
    { pesoTitG1: 4, pesoTitG2: 3, pesoTitG3: 2, pesoTitG4: 1 }
  );
  assert.equal(baremaExcedido.excedeu, true);
});

test('calcularProximoNumeroPlenaria handles Ordinária, Extraordinária N.k and 2027+ inverted naming', () => {
  const reunioes = [
    {
      id: '1',
      ano: '2026',
      numero: '1',
      data: '2026-03-10',
      horario: '14:00',
      tipo: 'Ordinária' as const,
      tituloExtra: '',
      local: 'Sala 516',
      idPasta: '',
      urlPasta: '',
      pontosPauta: [],
      arquivosEnviados: [],
    },
    {
      id: '2',
      ano: '2026',
      numero: '2',
      data: '2026-04-14',
      horario: '14:00',
      tipo: 'Ordinária' as const,
      tituloExtra: '',
      local: 'Sala 516',
      idPasta: '',
      urlPasta: '',
      pontosPauta: [],
      arquivosEnviados: [],
    },
  ];

  assert.equal(calcularProximoNumeroPlenaria(reunioes, 'Ordinária', '2026-05-12'), '3');
  assert.equal(calcularProximoNumeroPlenaria(reunioes, 'Extraordinária', '2026-04-28'), '2.1');
  assert.equal(
    formatarNomePastaPlenaria('2.1', 'Extraordinária', '2026-04-28'),
    '2.1. Abril - Plenária Extraordinária - 28.04.2026'
  );
  assert.equal(
    formatarNomePastaPlenaria('5', 'Ordinária', '2027-07-15'),
    '2027.07.15 - 5. Julho - Plenária ordinária'
  );
});

test('verificarConformidadeGedoc checks required fields and absence reasons', () => {
  const store = createInitialStore();
  const res = verificarConformidadeGedoc(
    'lista_plenaria',
    {
      subtitulo: 'Reunião Ordinária',
      classif: 'Público',
      sig1Nome: 'Marco Guedes',
      participantes: [{ nome: 'DOCENTE A', ausente: true, motivoAusencia: '' }],
    },
    store.unidade
  );
  assert.equal(res.errs, 0);
  assert.ok(res.warns >= 1);
  assert.ok(res.checks.some((c) => c.text.includes('ausência(s) sem justificativa')));
});

test('cruzarDadosDepartamento aggregates docente participation and omits SEI from DTS rows', () => {
  const store = createInitialStore();
  const report = cruzarDadosDepartamento(store);
  assert.ok(report.docentesCarga.length > 0);
  assert.equal(report.resumo.totalDts, store.dtsList.length);
  const dtsRows = report.processosRelacionados.filter((p) => p.origem === 'DTS');
  assert.ok(dtsRows.every((r) => r.sei === ''));
  assert.ok(dtsRows.some((r) => r.status === 'EM CONSTRUÇÃO'));
});

test('romano converts numbers cleanly', () => {
  assert.equal(romano(1), 'I');
  assert.equal(romano(4), 'IV');
  assert.equal(romano(9), 'IX');
});

test('security and edge-case helpers sanitize URLs, escape HTML/Code.gs, compute next DTS, and normalize backup JSON', () => {
  assert.equal(escapeHtml('<title>A&B "X"</title>'), '&lt;title&gt;A&amp;B &quot;X&quot;&lt;/title&gt;');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeExternalUrl('data:text/html,<b>x</b>'), '#');
  assert.equal(
    sanitizeExternalUrl('https://docs.google.com/spreadsheets/d/abc123'),
    'https://docs.google.com/spreadsheets/d/abc123'
  );

  assert.equal(
    computeNextDtsNumber([{ dts: 'DTS-SSN nº 01/2026' }, { dts: 'DTS-SSN nº 07/2026' }]),
    '08'
  );

  const normalized = normalizeImportedStore({
    dtsList: [],
    planilhas: [
      {
        id: 'x',
        modulo: 'Teste',
        nome: 'Link ruim',
        tipo: 'Google Sheets',
        resourceId: "abc'; alert(1); //",
        url: 'javascript:alert(1)',
        abas: 'Principal',
        descricao: '',
        statusConexao: 'Configurado',
      },
    ],
  });
  assert.equal(normalized.planilhas[0].url, '#');
  assert.ok(Array.isArray(normalized.docentes));
  assert.ok(Array.isArray(normalized.plenarias));

  const codeGs = generateUnifiedCodeGs([
    {
      id: 'src-dts',
      modulo: 'DTS',
      nome: 'Teste',
      tipo: 'Google Sheets',
      resourceId: "abc'\nalert(1)//",
      url: 'https://docs.google.com',
      abas: 'A',
      descricao: '',
      statusConexao: 'Configurado',
    },
  ]);
  assert.ok(codeGs.includes("abc\\'alert(1)//"));
  assert.ok(!codeGs.includes("abc'\n"));
});
