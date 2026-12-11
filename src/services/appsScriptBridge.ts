import type { OperacionalStore, RelatorioOverrides } from '../types/ssn';
import { createInitialStore } from '../data/seedData';
import { sanitizeExternalUrl } from '../utils/ssnRules';

const STORAGE_KEY = 'operacional_ssn_unified_v1';
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizePlainRecord<T extends Record<string, unknown>>(obj: unknown): T {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return {} as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!FORBIDDEN_KEYS.has(k)) {
      clean[k] = v;
    }
  }
  return clean as T;
}

export function normalizeImportedStore(raw: unknown): OperacionalStore {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Estrutura de armazenamento inválida.');
  }
  const parsed = raw as Partial<OperacionalStore>;
  const seed = createInitialStore();

  const mapEstado = (val?: string): 'Novo' | 'Em uso' | 'Precisa de reparo' | 'Inutilizado' | '' => {
    if (val === 'Normal') return 'Em uso';
    if (val === 'Atenção') return 'Precisa de reparo';
    if (val === 'Quebrado') return 'Inutilizado';
    if (val === 'Novo' || val === 'Em uso' || val === 'Precisa de reparo' || val === 'Inutilizado' || val === '') {
      return val;
    }
    return 'Em uso';
  };

  const mapSala = (val?: string): 'Sala da Chefia' | 'Sala 516' => {
    if (val && val.toLowerCase().includes('chefia')) return 'Sala da Chefia';
    return 'Sala 516';
  };

  const patrimonioMigrated = Array.isArray(parsed.patrimonio)
    ? parsed.patrimonio
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          ...item,
          ano: item.ano || '2026',
          local: item.tipo === 'Patrimônio' ? mapSala(item.local) : item.local,
          estado_conservacao: item.tipo === 'Patrimônio' ? mapEstado(item.estado_conservacao) : item.estado_conservacao,
        }))
    : seed.patrimonio;

  const dtsMigrated = Array.isArray(parsed.dtsList)
    ? parsed.dtsList
        .filter((d) => d && typeof d === 'object')
        .map((d) => ({
          ...d,
          controle:
            (d.controle as string) === 'Em Construção' ? ('EM CONSTRUÇÃO' as const) : d.controle,
          membros: String(d.membros || '')
            .replace(/–\s*Titular/gi, '– Membro')
            .replace(/–\s*\d+\s*[ªº]\s*Suplente/gi, '– Suplente'),
        }))
    : seed.dtsList;

  const certamesClean = sanitizePlainRecord<OperacionalStore['certames']>(parsed.certames);
  const hasCertames = Object.keys(certamesClean).length > 0;
  const normalizedCertames = hasCertames ? certamesClean : seed.certames;

  const plenariasClean = Array.isArray(parsed.plenarias)
    ? parsed.plenarias
        .filter((p) => p && typeof p === 'object')
        .map((p) => ({
          ...p,
          urlPasta: sanitizeExternalUrl(p.urlPasta),
          arquivosEnviados: Array.isArray(p.arquivosEnviados)
            ? p.arquivosEnviados.map((a) => ({ ...a, url: sanitizeExternalUrl(a.url) }))
            : [],
        }))
    : seed.plenarias;

  const planilhasClean =
    Array.isArray(parsed.planilhas) && parsed.planilhas.length > 0
      ? parsed.planilhas
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({
            ...s,
            url: sanitizeExternalUrl(s.url),
          }))
      : seed.planilhas;

  const rawOverrides = sanitizePlainRecord<Partial<NonNullable<OperacionalStore['relatorioOverrides']>>>(
    parsed.relatorioOverrides
  );
  const normalizedOverrides: RelatorioOverrides = {
    processos: sanitizePlainRecord<RelatorioOverrides['processos']>(rawOverrides.processos),
    docentes: sanitizePlainRecord<RelatorioOverrides['docentes']>(rawOverrides.docentes),
    customTitulo: typeof rawOverrides.customTitulo === 'string' ? rawOverrides.customTitulo : '',
    customNotas: typeof rawOverrides.customNotas === 'string' ? rawOverrides.customNotas : '',
  };

  return {
    docentes: Array.isArray(parsed.docentes) ? parsed.docentes : seed.docentes,
    externos: Array.isArray(parsed.externos) ? parsed.externos : seed.externos,
    dtsList: dtsMigrated,
    dtsDrafts: sanitizePlainRecord(parsed.dtsDrafts),
    gedocDocs: Array.isArray(parsed.gedocDocs) ? parsed.gedocDocs : seed.gedocDocs,
    gedocModelos: Array.isArray(parsed.gedocModelos) ? parsed.gedocModelos : seed.gedocModelos,
    unidade:
      parsed.unidade && typeof parsed.unidade === 'object' && !Array.isArray(parsed.unidade)
        ? { ...seed.unidade, ...sanitizePlainRecord(parsed.unidade) }
        : seed.unidade,
    plenarias: plenariasClean,
    certames: normalizedCertames,
    activeCertameId:
      typeof parsed.activeCertameId === 'string' &&
      Object.prototype.hasOwnProperty.call(normalizedCertames, parsed.activeCertameId)
        ? parsed.activeCertameId
        : Object.keys(normalizedCertames)[0] || seed.activeCertameId,
    patrimonio: patrimonioMigrated,
    planilhas: planilhasClean,
    relatorioOverrides: normalizedOverrides,
    isSampleData: typeof parsed.isSampleData === 'boolean' ? parsed.isSampleData : seed.isSampleData,
  };
}

export function loadOperacionalStore(): OperacionalStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStore();
    return normalizeImportedStore(JSON.parse(raw));
  } catch {
    return createInitialStore();
  }
}

export function saveOperacionalStore(store: OperacionalStore): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

declare global {
  interface Window {
    google?: {
      script?: {
        run?: {
          withSuccessHandler: (cb: (res: unknown) => void) => {
            withFailureHandler: (errCb: (err: Error) => void) => Record<string, (...args: unknown[]) => void>;
          };
        };
      };
    };
  }
}

export function isAppsScriptEnvironment(): boolean {
  return typeof window !== 'undefined' && Boolean(window.google?.script?.run);
}

export function callAppsScript<T = unknown>(fnName: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const runner = window.google?.script?.run;
    if (!runner) {
      reject(new Error('Ambiente local: execução operando no armazenamento do navegador.'));
      return;
    }
    const executor = runner
      .withSuccessHandler((res) => resolve(res as T))
      .withFailureHandler((err) => reject(err));
    if (typeof executor[fnName] !== 'function') {
      reject(new Error(`Função Apps Script "${fnName}" não encontrada no backend.`));
      return;
    }
    executor[fnName](...args);
  });
}

function escapeGasSingleQuoted(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\r\n\u2028\u2029]/g, '');
}

export function generateUnifiedCodeGs(planilhas: OperacionalStore['planilhas']): string {
  const findId = (id: string, fallback: string) =>
    escapeGasSingleQuoted(planilhas.find((p) => p.id === id)?.resourceId || fallback);

  return `/**
 * OPERACIONAL SSN — BACK-END UNIFICADO (GOOGLE APPS SCRIPT)
 * Integra os 5 projetos departamentais SSN/UFF sem colisão de nomes globais.
 * Pronto para acoplar novos módulos futuros via SSN_REGISTRY e roteador apiDispatch_.
 */

const SSN_CONFIG = {
  SPREADSHEET_DTS_ID: '${findId('src-dts', '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M')}',
  SPREADSHEET_DOCENTES_ID: '${findId('src-gedoc-docentes', '16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo')}',
  DRIVE_GEDOC_FOLDER_ID: '${findId('src-gedoc-drive', '1HUBL85oFy42xMG6bPIOtekTgBevlgtde')}',
  SPREADSHEET_PATRIMONIO_ID: '${findId('src-patrimonio', '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q')}',
  DRIVE_PLENARIAS_ROOT_ID: '${findId('src-plenarias-drive', '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB')}',
  PLANILHA_MAE_PLENARIAS_ID: '${findId('src-plenarias-mae', 'AUTO_DISCOVERY_BY_NAME')}',
  CONCURSOS_ROOT_NAME: '${findId('src-concursos', 'CONCURSOS E SELEÇÕES - Google Drive')}'
};

function doGet(e) {
  const moduloInicial = (e && e.parameter && e.parameter.modulo) || 'dashboard';
  const tpl = HtmlService.createTemplateFromFile('Index');
  tpl.MODULO_INICIAL = moduloInicial;
  return tpl.evaluate()
    .setTitle('Operacional SSN — Gestão Integrada SSN/UFF')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Roteador central com namespaces por módulo:
 * Evita conflitos de getDados() / salvarLote() entre módulos e permite
 * plugar aplicativos futuros do departamento adicionando apenas 1 handler.
 */
function apiDispatch(action, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const routes = {
      'dts:listar': () => API_DTS_listar_(),
      'dts:salvar': () => API_DTS_salvar_(payload),
      'gedoc:docentes': () => API_GEDOC_listarDocentes_(),
      'gedoc:exportarDrive': () => API_GEDOC_exportarDrive_(payload),
      'plenarias:listar': () => API_PLEN_listarReunioes_(),
      'plenarias:gerarPauta': () => API_PLEN_gerarPautaDoc_(payload),
      'concursos:salvarCertame': () => API_CONC_salvarCertame_(payload),
      'concursos:criarPasta': () => API_CONC_criarPastaCertame_(payload),
      'patrimonio:listar': () => API_PAT_listar_(),
      'patrimonio:salvarLote': () => API_PAT_salvarLote_(payload),
      'ecossistema:links': () => SSN_CONFIG
    };
    if (!routes[action]) throw new Error('Ação desconhecida: ' + action);
    return { ok: true, data: routes[action]() };
  } finally {
    lock.releaseLock();
  }
}

function API_GEDOC_exportarDrive_(payload) {
  const folder = DriveApp.getFolderById(SSN_CONFIG.DRIVE_GEDOC_FOLDER_ID);
  const nome = (payload && payload.nomeArquivo) || ('GEDOC_' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyyMMdd_HHmm') + '.html');
  const blob = Utilities.newBlob(payload.html || '', 'text/html', nome);
  const file = folder.createFile(blob);
  return { id: file.getId(), url: file.getUrl(), nome: file.getName() };
}`;
}
