import type {
  BaremaComprovantes,
  ConcursoCandidato,
  ConcursoParams,
  DtsRecord,
  MembroParsed,
  OperacionalStore,
  PlenariaReuniao,
  UnidadeConfig,
} from '../types/ssn';

export const MESES_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export const NOMES_MESES_CAP = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function normalizeText(s: string | null | undefined): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export function titleCasePt(s: string): string {
  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && lowerWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

export function formatDataExtenso(iso: string, local?: string, semLocal = false): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [y, m, d] = parts;
  const dia = d === 1 && semLocal === false ? '1º' : String(d).padStart(2, '0');
  const mes = MESES_PT[m - 1] || '';
  const base = `${dia} de ${mes} de ${y}`;
  if (semLocal) return base;
  return `${local || 'Niterói'}, ${base}.`;
}

export function formatDataBR(iso: string): string {
  if (!iso) return '—';
  const parts = String(iso).split('-');
  if (parts.length < 3) return iso;
  return `${parts[2].slice(0, 2)}/${parts[1]}/${parts[0]}`;
}

export function romano(n: number): string {
  const map: [number, string][] = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let rem = Math.max(0, Math.floor(n));
  let res = '';
  for (const [val, sym] of map) {
    while (rem >= val) {
      res += sym;
      rem -= val;
    }
  }
  return res;
}

export function fmtBR(n: number): string {
  return Number(n || 0).toFixed(2).replace('.', ',');
}

export function parseBR(str: string | number): number {
  if (typeof str === 'number') return Number.isFinite(str) ? str : 0;
  const parsed = parseFloat(String(str || '0').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function escapeHtml(str: string | null | undefined): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeExternalUrl(url: string | null | undefined): string {
  const raw = String(url ?? '').trim();
  if (!raw) return '#';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function computeNextDtsNumber(dtsList: Pick<DtsRecord, 'dts'>[]): string {
  let maxNum = dtsList.length;
  for (const item of dtsList) {
    const m = String(item.dts || '').match(/n[ºo°]\s*(\d+)/i);
    if (m) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return String(maxNum + 1).padStart(2, '0');
}

/* ==================== DTS & COMISSÕES PARSING ==================== */

function papelNorm(t: string | undefined): string | null {
  if (!t) return null;
  const up = t.toUpperCase();
  if (up.includes('PRESIDENTE')) return 'Presidente';
  if (up.includes('SUPLENTE')) return 'Suplente';
  if (up.includes('TITULAR') || up.includes('MEMBRO')) return 'Membro';
  return null;
}

const ND_REGEX =
  /^\s*([^()]+?)\s*\((Aluno|Servidor|Externo)\)\s*(?:\(SIAPE[.:\s-]*([0-9][0-9-]*)\))?\s*(?:[-–—]\s*(.+?))?\s*$/i;

export function parseMembros(raw: string): MembroParsed[] {
  if (!raw || !raw.trim()) return [];
  const nd: MembroParsed[] = [];
  const remainingLines = raw.split('\n').filter((line) => {
    const m = line.match(ND_REGEX);
    if (!m) return true;
    const vincRaw = m[2];
    nd.push({
      nome: m[1].trim(),
      siape: (m[3] || '').trim(),
      vinc: vincRaw.charAt(0).toUpperCase() + vincRaw.slice(1).toLowerCase(),
      papel: papelNorm(m[4]) || 'Membro',
    });
    return false;
  });

  const cleanRaw = remainingLines.join('\n');
  const secRe = /(TITULARES|SUPLENTES)\s*:/gi;
  const markers: { i: number; l: string; e: number }[] = [];
  let s: RegExpExecArray | null;
  while ((s = secRe.exec(cleanRaw))) {
    markers.push({ i: s.index, l: s[1].toUpperCase(), e: secRe.lastIndex });
  }

  const segments: { l: string | null; t: string }[] = [];
  if (markers.length > 0) {
    if (markers[0].i > 0) {
      segments.push({ l: null, t: cleanRaw.slice(0, markers[0].i) });
    }
    markers.forEach((m, k) => {
      segments.push({
        l: m.l === 'TITULARES' ? 'Membro' : 'Suplente',
        t: cleanRaw.slice(m.e, k + 1 < markers.length ? markers[k + 1].i : cleanRaw.length),
      });
    });
  } else {
    segments.push({ l: null, t: cleanRaw });
  }

  const memRe =
    /(?:(PRESIDENTE|MEMBROS?|SUPLENTES?(?:\s+EXTERNOS?)?|TITULAR(?:ES)?)\s*:\s*)?([^()]{2,90}?)(?:\s*\(([^()]{3,24})\))?\s*\(SIAPE[.:\s-]*([0-9][0-9-]*)\)\s*(?:[-–—]?\s*(\d*\s*[ªº]?\s*(?:PRESIDENTE|SUPLENTES?(?:\s+EXTERNOS?)?|MEMBROS?|TITULAR(?:ES)?))(?!\s*:)\.?)?/gi;

  const out: MembroParsed[] = [];
  for (const seg of segments) {
    memRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = memRe.exec(seg.t))) {
      const nome = m[2]
        .replace(/^[\s\-–—]+/, '')
        .replace(/^(?:Presidente|Titulares?|Membros?|\d*\s*[ªº]?\s*Suplentes?(?:\s+Externos?)?)\s*[\s\-–—,:]+/i, '')
        .replace(/^[\d]+[.)]\s*/, '')
        .replace(/^[,;:]\s*/, '')
        .replace(/^\b[eE]\b\s+/, '')
        .replace(/[,;]\s*$/, '')
        .trim();
      if (nome.length < 3) continue;
      out.push({
        nome: titleCasePt(nome),
        siape: m[4].trim(),
        papel: papelNorm(m[1]) || papelNorm(m[3]) || papelNorm(m[5]) || seg.l || 'Membro',
      });
    }
  }
  return out.concat(nd);
}

export function avisosComissao(txt: string): string[] {
  const items = parseMembros(txt);
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  for (const m of items) {
    const k = normalizeText(m.nome);
    counts[k] = (counts[k] || 0) + 1;
  }
  Object.keys(counts)
    .filter((k) => counts[k] > 1)
    .forEach((k) => warnings.push(`Nome repetido na comissão: ${titleCasePt(k)}`));
  const presCount = items.filter((m) => m.papel === 'Presidente').length;
  if (presCount > 1) {
    warnings.push(`Há ${presCount} presidentes definidos na comissão.`);
  }
  return warnings;
}

export function anoDeDts(r: Pick<DtsRecord, 'dts'>): number | null {
  const m = String(r.dts).match(/(?:19|20)\d{2}/g);
  return m ? Number(m[m.length - 1]) : null;
}

/* ==================== GEDOC LIST PARSERS & COMPLIANCE ==================== */

export function parseNomesFromPaste(text: string): string[] {
  return String(text || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .map((s) => s.replace(/^\s*\d+\s*[.):\-]\s*/, ''))
    .map((s) => s.replace(/^\s*[-*•·]\s*/, ''))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

export function parseDelimited(text: string): string[] {
  const lines = String(text || '').split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let parts: string[];
    if (line.includes('\t')) parts = line.split('\t');
    else if (line.includes(';')) parts = line.split(';');
    else if (line.includes(',')) parts = line.split(',');
    else parts = [line];

    let cand = '';
    for (const p of parts) {
      const t = p
        .trim()
        .replace(/^"|"$/g, '')
        .replace(/^\s*\d+\s*[.):\-]\s*/, '')
        .replace(/^\s*[-*•·]\s*/, '')
        .trim();
      if (t.length >= 3 && /[A-Za-zÀ-ÿ]/.test(t)) {
        cand = t;
        break;
      }
    }
    if (cand) out.push(cand.toUpperCase());
  }
  return out;
}

const PROIBIDAS_REDACAO: [string, string][] = [
  ['vossa excelência', 'Tratamento vedado (IN 26/2022)'],
  ['excelentíssimo', 'Tratamento vedado'],
  ['vossa senhoria', 'Tratamento vedado'],
  ['v.sª', 'Tratamento vedado'],
  ['ilustríssimo', 'Tratamento vedado'],
  ['digníssimo', 'Tratamento vedado'],
  ['venho por meio desta', 'Expressão em desuso'],
  ['tenho a honra', 'Expressão em desuso'],
  ['solicito gentilmente', 'Expressão em desuso'],
  ['revogam-se as disposições em contrário', 'Cláusula genérica vedada'],
];

const VERBOS_ASSUNTO =
  /\b(solicita|solicito|encaminha|encaminho|informa|informo|comunica|comunico|requer|pede|peço|envia|envio|autoriza|convoca|convida|aprova|apresenta|solicitar|encaminhar|informar|comunicar|requerer|enviar)\b/i;

export interface ComplianceCheck {
  status: 'ok' | 'warn' | 'err';
  text: string;
}

export function verificarConformidadeGedoc(
  tipo: string,
  d: Record<string, unknown>,
  uni: UnidadeConfig
): { checks: ComplianceCheck[]; pct: number; errs: number; warns: number } {
  const checks: ComplianceCheck[] = [];
  const ok = (text: string) => checks.push({ status: 'ok', text });
  const warn = (text: string) => checks.push({ status: 'warn', text });
  const err = (text: string) => checks.push({ status: 'err', text });

  const isLista = tipo.startsWith('lista_');
  const allText = isLista
    ? JSON.stringify({ subtitulo: d.subtitulo || '', classif: d.classif || '', obs: d.obs || '' }).toLowerCase()
    : JSON.stringify(d).toLowerCase();

  const principalMap: Record<string, string> = {
    oficio: String(d.texto || ''),
    carta: String(d.texto || ''),
    declaracao: String(d.texto || ''),
    atestado: String(d.texto || ''),
    autorizacao: String(d.texto || ''),
    comunicado: String(d.texto || ''),
    convocacao: String(d.texto || d.subtitulo || ''),
    dts: Array.isArray(d.paragrafos) ? d.paragrafos.join(' ') : '',
    edital: Array.isArray(d.artigos) ? d.artigos.join(' ') : '',
    parecer: [d.sumario, d.analise, d.conclusao, d.recomendacao].join(' '),
    pauta_plenaria: Array.isArray(d.pontosPlenaria)
      ? d.pontosPlenaria.map((p: { titulo?: string }) => p?.titulo || '').join(' ')
      : String(d.titulo || ''),
    relatorio: [d.intro, d.desenv, d.conclusao].join(' '),
    despacho: Array.isArray(d.itens) ? d.itens.join(' ') : '',
    ata: Array.isArray(d.decisoes) ? d.decisoes.join(' ') : String(d.abertura || ''),
    processo: String(d.assunto || ''),
    regimento: Array.isArray(d.dispositivos) ? JSON.stringify(d.dispositivos) : '',
    regulamento: Array.isArray(d.dispositivos) ? JSON.stringify(d.dispositivos) : '',
    lista_presenca: String(d.subtitulo || ''),
    lista_notas: String(d.subtitulo || ''),
    lista_plenaria: String(d.subtitulo || ''),
  };

  const mainContent = (principalMap[tipo] || '').trim();
  if (mainContent) ok('Conteúdo principal preenchido.');
  else err('Conteúdo principal vazio.');

  if (isLista) {
    if (String(d.sig1Nome || '').trim()) ok('Responsável pela lista identificado.');
    else warn('Preencha o responsável pela assinatura no rodapé.');
  } else if (tipo !== 'processo') {
    const sigKey = String(d.signatario || 'chefe');
    const hasSig =
      sigKey === 'outro'
        ? Boolean(String(d.sigCustomNome || '').trim() && String(d.sigCustomCargo || '').trim())
        : Boolean(uni.chNome || uni.subNome);
    if (hasSig) ok('Signatário institucional identificado.');
    else err('Selecione ou informe o signatário.');
  }

  const viol = PROIBIDAS_REDACAO.filter(([term]) => allText.includes(term));
  if (viol.length > 0) {
    viol.forEach(([, msg]) => warn(`Expressão: ${msg}.`));
  } else {
    ok('Nenhuma expressão vedada pela IN 26/2022.');
  }

  if (tipo === 'oficio') {
    const assunto = String(d.assunto || '').trim();
    if (!assunto) err('Informe o Assunto do ofício.');
    else if (VERBOS_ASSUNTO.test(assunto)) warn('Assunto contém verbo (prefira frase nominal).');
    else ok('Assunto nominal adequado.');

    if (/^prezad/i.test(String(d.vocativo || '').trim())) {
      warn('Vocativo: evite "Prezado(a)" em ofícios.');
    } else {
      ok('Vocativo conforme padrão oficial.');
    }
  }

  if (tipo === 'lista_notas') {
    const cols = Array.isArray(d.colunas_notas)
      ? d.colunas_notas.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    if (cols.length >= 2) ok(`${cols.length} colunas de avaliação configuradas.`);
    else err('Defina ao menos 2 colunas de avaliação.');

    const parts = Array.isArray(d.participantes) ? d.participantes : [];
    const aus = parts.filter((p: { ausente?: boolean }) => p?.ausente);
    const semMotivo = aus.filter((p: { motivoAusencia?: string }) => !String(p.motivoAusencia || '').trim());
    if (semMotivo.length > 0) {
      warn(`${semMotivo.length} candidato(s) ausente(s) sem motivo preenchido.`);
    }
  }

  if (tipo === 'lista_plenaria') {
    const parts = Array.isArray(d.participantes) ? d.participantes : [];
    if (parts.length > 0) ok(`Lista com ${parts.length} docente(s).`);
    else warn('Adicione ou importe docentes para a plenária.');

    const aus = parts.filter((p: { ausente?: boolean }) => p?.ausente);
    const semMotivo = aus.filter((p: { motivoAusencia?: string }) => !String(p.motivoAusencia || '').trim());
    if (aus.length > 0 && semMotivo.length > 0) {
      warn(`${semMotivo.length} ausência(s) sem justificativa detalhada.`);
    } else {
      ok(aus.length > 0 ? `${aus.length} ausência(s) justificada(s).` : 'Nenhuma ausência prévia marcada.');
    }
  }

  if (tipo === 'pauta_plenaria') {
    const pontos = Array.isArray(d.pontosPlenaria) ? d.pontosPlenaria.filter(Boolean) : [];
    if (pontos.length > 0) ok(`${pontos.length} ponto(s) de pauta ordenados.`);
    else err('Inclua ao menos 1 ponto de pauta.');
  }

  if (String(d.classif || '').trim()) ok('Classificação documental informada.');
  else warn('Classificação documental não informada.');

  const errs = checks.filter((x) => x.status === 'err').length;
  const warns = checks.filter((x) => x.status === 'warn').length;
  const good = checks.filter((x) => x.status === 'ok').length;
  const pct = checks.length ? Math.round((good / checks.length) * 100) : 0;

  return { checks, pct, errs, warns };
}

/* ==================== CONCURSOS & BAREMA ==================== */

export function calcularMediaFinal(
  cand: Pick<ConcursoCandidato, 'esc' | 'did' | 'tit'>,
  params: Pick<ConcursoParams, 'pesoEscrita' | 'pesoDidatica' | 'pesoTitulos'>
): { media: number; habilitado: boolean } {
  const pE = Number(params.pesoEscrita) || 4;
  const pD = Number(params.pesoDidatica) || 3;
  const pT = Number(params.pesoTitulos) || 3;
  const soma = pE + pD + pT || 1;
  const media = (Number(cand.esc || 0) * pE + Number(cand.did || 0) * pD + Number(cand.tit || 0) * pT) / soma;
  const habilitado = Number(cand.esc || 0) >= 7.0 && Number(cand.did || 0) >= 7.0;
  return { media, habilitado };
}

export function validarBaremaCandidato(
  cand: Pick<ConcursoCandidato, 'tit'>,
  barema: BaremaComprovantes,
  params: Pick<ConcursoParams, 'pesoTitG1' | 'pesoTitG2' | 'pesoTitG3' | 'pesoTitG4'>
): { maxPermitido: number; nota: number; excedeu: boolean } {
  const teto = { g1: 4, g2: 3, g3: 2, g4: 1 };
  const p1 = Number(params.pesoTitG1) || 0;
  const p2 = Number(params.pesoTitG2) || 0;
  const p3 = Number(params.pesoTitG3) || 0;
  const p4 = Number(params.pesoTitG4) || 0;
  const maxPermitido =
    Math.min(barema.g1 || 0, teto.g1) * p1 +
    Math.min(barema.g2 || 0, teto.g2) * p2 +
    Math.min(barema.g3 || 0, teto.g3) * p3 +
    Math.min(barema.g4 || 0, teto.g4) * p4;
  const nota = Number(cand.tit || 0);
  return { maxPermitido, nota, excedeu: nota > maxPermitido };
}

/* ==================== PLENÁRIAS NUMERAÇÃO ==================== */

export function calcularProximoNumeroPlenaria(
  reunioes: PlenariaReuniao[],
  tipo: 'Ordinária' | 'Extraordinária',
  dataISO: string
): string {
  const ano = dataISO ? dataISO.split('-')[0] : String(new Date().getFullYear());
  const doAno = reunioes.filter((r) => String(r.ano) === ano);
  const ords = doAno.filter((r) => r.tipo === 'Ordinária');
  const maiorOrd = ords.reduce((max, r) => {
    const major = parseInt(String(r.numero).split('.')[0], 10);
    return Number.isFinite(major) ? Math.max(max, major) : max;
  }, 0);

  if (tipo === 'Ordinária') {
    return String(maiorOrd + 1);
  }

  const mes = dataISO && dataISO.includes('-') ? parseInt(dataISO.split('-')[1], 10) : null;
  const doMes = ords.filter((r) => {
    if (!r.data || !r.data.includes('-')) return false;
    return parseInt(r.data.split('-')[1], 10) === mes;
  });

  let base = doMes.reduce((max, r) => {
    const major = parseInt(String(r.numero).split('.')[0], 10);
    return Number.isFinite(major) ? Math.max(max, major) : max;
  }, 0);
  if (base === 0) base = maiorOrd || 1;

  const maiorMinor = doAno
    .filter((r) => r.tipo === 'Extraordinária')
    .reduce((max, r) => {
      const parts = String(r.numero).split('.');
      const maj = parseInt(parts[0], 10);
      const min = parseInt(parts[1] || '0', 10);
      if (maj === base && Number.isFinite(min)) return Math.max(max, min);
      return max;
    }, 0);

  return `${base}.${maiorMinor + 1}`;
}

export function formatarNomePastaPlenaria(
  numero: string,
  tipo: 'Ordinária' | 'Extraordinária',
  dataISO: string
): string {
  if (!dataISO || !dataISO.includes('-')) return '—';
  const [anoStr, mesStr, diaStr] = dataISO.split('-');
  const mesIdx = parseInt(mesStr, 10) - 1;
  const mesNome = NOMES_MESES_CAP[mesIdx] || 'Mês';
  const anoNum = Number(anoStr);
  const rotulo = tipo === 'Extraordinária' ? 'Extraordinária' : 'ordinária';
  if (anoNum >= 2027) {
    return `${anoStr}.${mesStr}.${diaStr} - ${numero}. ${mesNome} - Plenária ${rotulo}`;
  }
  return `${numero}. ${mesNome} - Plenária ${rotulo} - ${diaStr}.${mesStr}.${anoStr}`;
}

/* ==================== CRUZAMENTO DE DADOS DEPARTAMENTAL ==================== */

export interface DocenteCruzadoRow {
  nome: string;
  siape: string;
  totalComissoes: number;
  comoPresidente: number;
  comoTitularOuMembro: number;
  comoSuplente: number;
  dtsEnviadas: number;
  dtsPublicadas: number;
  listasGedoc: number;
  dtsRefs: string[];
}

export interface ProcessoCruzadoRow {
  idKey: string;
  referencia: string;
  origem: 'DTS' | 'Concurso' | 'Plenária' | 'GEDOC';
  assunto: string;
  sei: string;
  status: string;
  integracao: string;
  dataIso?: string;
}

export function cruzarDadosDepartamento(store: OperacionalStore): {
  docentesCarga: DocenteCruzadoRow[];
  processosRelacionados: ProcessoCruzadoRow[];
  resumo: {
    totalDts: number;
    dtsPendentesPublicacao: number;
    totalGedoc: number;
    totalPlenarias: number;
    totalCertames: number;
    bensAtencaoOuQuebrado: number;
    comprasPendentes: number;
  };
} {
  const docMap = new Map<string, DocenteCruzadoRow>();

  for (const d of store.docentes) {
    const k = normalizeText(d.nome);
    docMap.set(k, {
      nome: d.nome,
      siape: d.siape,
      totalComissoes: 0,
      comoPresidente: 0,
      comoTitularOuMembro: 0,
      comoSuplente: 0,
      dtsEnviadas: 0,
      dtsPublicadas: 0,
      listasGedoc: 0,
      dtsRefs: [],
    });
  }

  for (const dts of store.dtsList) {
    const membros = parseMembros(dts.membros);
    const isPub = normalizeText(dts.controle).includes('PUBLICADA');
    const seenInDts = new Set<string>();

    for (const m of membros) {
      const k = normalizeText(m.nome);
      if (!docMap.has(k)) continue;
      if (seenInDts.has(k)) continue;
      seenInDts.add(k);

      const entry = docMap.get(k)!;
      entry.totalComissoes += 1;
      if (m.papel === 'Presidente') entry.comoPresidente += 1;
      else if (m.papel.includes('Suplente')) entry.comoSuplente += 1;
      else entry.comoTitularOuMembro += 1;

      if (isPub) entry.dtsPublicadas += 1;
      else entry.dtsEnviadas += 1;

      entry.dtsRefs.push(dts.dts);
    }
  }

  for (const doc of store.gedocDocs) {
    const parts = Array.isArray(doc.payload?.participantes)
      ? (doc.payload.participantes as { nome?: string }[])
      : [];
    for (const p of parts) {
      const k = normalizeText(p.nome);
      if (k && docMap.has(k)) {
        docMap.get(k)!.listasGedoc += 1;
      }
    }
  }

  const docentesCarga = Array.from(docMap.values()).sort(
    (a, b) => b.totalComissoes - a.totalComissoes || a.nome.localeCompare(b.nome, 'pt-BR')
  );

  const processosRelacionados: ProcessoCruzadoRow[] = [];

  for (const d of store.dtsList) {
    const statusText =
      d.controle === 'PUBLICADA'
        ? 'Publicada'
        : d.controle === 'EM CONSTRUÇÃO'
          ? 'EM CONSTRUÇÃO'
          : 'Aguardando publicação';
    processosRelacionados.push({
      idKey: `dts-${d.id}`,
      referencia: d.dts,
      origem: 'DTS',
      assunto: d.assunto,
      sei: '',
      status: statusText,
      integracao: d.gedocId ? 'Vinculada ao GEDOC' : 'Pronta para gerar minuta no GEDOC',
      dataIso: d.atualizadoEm || '',
    });
  }

  for (const cert of Object.values(store.certames)) {
    const allTasks = cert.phases.flatMap((p) => (p.waived ? [] : p.items));
    const done = allTasks.filter((t) => t.done).length;
    processosRelacionados.push({
      idKey: `conc-${cert.params.certameId}`,
      referencia: cert.params.edital,
      origem: 'Concurso',
      assunto: cert.params.area,
      sei: cert.params.sei || '—',
      status: `${done}/${allTasks.length} tarefas (${cert.candidates.length} cand.)`,
      integracao: 'Gera DTS da Banca, Ata e Listas de Notas/Presença no GEDOC',
      dataIso: '',
    });
  }

  for (const p of store.plenarias) {
    processosRelacionados.push({
      idKey: `plen-${p.id}`,
      referencia: `Plenária ${p.tipo} Nº ${p.numero}`,
      origem: 'Plenária',
      assunto: p.tituloExtra || `${p.pontosPauta.length} ponto(s) de pauta`,
      sei: '',
      status: formatDataBR(p.data),
      integracao: 'Gera Pauta, Convocação, Lista em Plenária & Ata no GEDOC',
      dataIso: p.data,
    });
  }

  for (const g of store.gedocDocs) {
    processosRelacionados.push({
      idKey: `gedoc-${g.id}`,
      referencia: g.nome,
      origem: 'GEDOC',
      assunto: g.finalidade,
      sei: g.linkedSei || '—',
      status: `Salvo (${g.orientacao})`,
      integracao: g.linkedDtsId
        ? 'Sincronizado com Controle de DTSs'
        : g.linkedPlenariaId
          ? 'Vinculado à Plenária'
          : 'Documento avulso',
      dataIso: g.atualizadoEm ? g.atualizadoEm.slice(0, 10) : '',
    });
  }

  const dtsPendentesPublicacao = store.dtsList.filter(
    (d) => !normalizeText(d.controle).includes('PUBLICADA')
  ).length;

  const bensAtencaoOuQuebrado = store.patrimonio.filter(
    (p) =>
      p.tipo === 'Patrimônio' &&
      (p.estado_conservacao === 'Precisa de reparo' || p.estado_conservacao === 'Inutilizado')
  ).length;

  const comprasPendentes = store.patrimonio.filter(
    (p) => p.tipo === 'Compras' && p.status_entrega !== 'Completo'
  ).length;

  return {
    docentesCarga,
    processosRelacionados,
    resumo: {
      totalDts: store.dtsList.length,
      dtsPendentesPublicacao,
      totalGedoc: store.gedocDocs.length,
      totalPlenarias: store.plenarias.length,
      totalCertames: Object.keys(store.certames).length,
      bensAtencaoOuQuebrado,
      comprasPendentes,
    },
  };
}
