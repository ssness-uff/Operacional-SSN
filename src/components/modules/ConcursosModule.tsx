import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileOutput,
  FileText,
  Filter,
  FolderPlus,
  Gauge,
  GraduationCap,
  Layers,
  ListChecks,
  Monitor,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  Users2,
} from 'lucide-react';
import type {
  BaremaComprovantes,
  CertameState,
  ConcursoCandidato,
  ConcursoOcorrencia,
  ConcursoParams,
  DocumentoMatrizStatus,
  RoleConcurso,
} from '../../types/ssn';
import {
  buildDefaultConcursoPhases,
  buildMatrizDocsInitial,
  createDefaultConcursoParams,
} from '../../data/seedData';
import { callAppsScript, isAppsScriptEnvironment } from '../../services/appsScriptBridge';
import { calcularMediaFinal, fmtBR, parseBR, sanitizeExternalUrl, validarBaremaCandidato } from '../../utils/ssnRules';
import { triggerBlobDownload } from '../../utils/zipExport';
import { CopyButton } from '../ui/CopyButton';
import { TimbreUffBrasao } from '../ui/TimbreUffBrasao';

interface ConcursosModuleProps {
  certames: Record<string, CertameState>;
  activeCertameId: string;
  onSelectCertame: (id: string) => void;
  onUpdateCertame: (id: string, next: CertameState) => void;
  onDeleteCertame: (id: string) => void;
  onOpenInGedoc: (
    certameId: string,
    tipo: 'dts' | 'lista_presenca' | 'lista_notas' | 'ata'
  ) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  promptDialog: (title: string, message: string, defaultVal?: string) => Promise<string | null>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type ConcSectionId =
  | 'dashboard'
  | 'papeis'
  | 'precertame'
  | 'dia0'
  | 'dia1'
  | 'recursos'
  | 'titulos'
  | 'didatica'
  | 'resultado'
  | 'encerramento'
  | 'cpdsei'
  | 'documentos'
  | 'candidatos'
  | 'ocorrencias'
  | 'consolidados';

const CHANGELOG_ITEMS = [
  {
    versao: 'v3.2.0 · 2026-11-08',
    texto:
      'Confirmação de parâmetros, avisos de sequência, identificação padronizada de papéis, impressão seletiva, prazo e data de conclusão por tarefa e registro de ausência de recursos.',
  },
  {
    versao: 'v3.1.0 · 2026-05-06',
    texto:
      'Geração de Ata em PDF/GEDOC, backup JSON, validação cruzada do Barema, multi-certame e modo offline-first.',
  },
  {
    versao: 'v3.0.0 · 2026-05-01',
    texto:
      'Refinamento dos checklists por fase, separação das Caixas-Arquivo, pesos internos dos Grupos de Títulos e tipos de certame (Substituto/Efetivo).',
  },
  {
    versao: 'v2.0.0',
    texto: 'Dashboard inicial com 8 fases, integração Drive e Sheets e filtro por papel.',
  },
];

const SHORTCUTS: { key: ConcSectionId; label: string; short: string }[] = [
  { key: 'precertame', label: '1. Fase Pré-Certame', short: '1. Pré-Certame' },
  { key: 'dia0', label: '2. Logística - Dia 0', short: '2. Logística - Dia 0' },
  { key: 'dia1', label: '3. Prova Escrita & Desidentificação', short: '3. Prova Escrita' },
  { key: 'recursos', label: '4. Vista e Recursos', short: '4. Recursos' },
  { key: 'titulos', label: '5. Títulos & Barema', short: '5. Títulos' },
  { key: 'didatica', label: '6. Prova Didática', short: '6. Didática' },
  { key: 'resultado', label: '7. Resultado & Desempate', short: '7. Resultado' },
  { key: 'encerramento', label: '8. Encerramento & Custódia', short: '8. Encerramento' },
];

export const ConcursosModule: React.FC<ConcursosModuleProps> = ({
  certames,
  activeCertameId,
  onSelectCertame,
  onUpdateCertame,
  onDeleteCertame,
  onOpenInGedoc,
  confirmDialog,
  promptDialog,
  notify,
}) => {
  const [activeSection, setActiveSection] = useState<ConcSectionId>('dashboard');
  const [roleFilter, setRoleFilter] = useState<'Todos' | RoleConcurso>('Todos');
  const [globalSearch, setGlobalSearch] = useState('');
  const [expandedExplainers, setExpandedExplainers] = useState<Record<string, boolean>>({});
  const [showOnlyPendingConsolidado, setShowOnlyPendingConsolidado] = useState(false);

  // Modals (in-app, never window.alert/open)
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'all' | 'section' | 'role'>('section');
  const [printModuleKey, setPrintModuleKey] = useState<ConcSectionId>('dashboard');
  const [printRoleKey, setPrintRoleKey] = useState<RoleConcurso>('Chefia');
  const [activePrintFilter, setActivePrintFilter] = useState<
    | { mode: 'all' }
    | { mode: 'section'; key: ConcSectionId }
    | { mode: 'role'; role: RoleConcurso }
    | null
  >(null);

  const [driveModal, setDriveModal] = useState<{ nome: string; url: string } | null>(null);
  const [creatingDrive, setCreatingDrive] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);

  // Forms
  const [newCandName, setNewCandName] = useState('');
  const [occData, setOccData] = useState(new Date().toISOString().slice(0, 10));
  const [occEtapa, setOccEtapa] = useState('Prova Escrita');
  const [occCand, setOccCand] = useState('');
  const [occText, setOccText] = useState('');
  const [occProv, setOccProv] = useState('');

  const certame = certames[activeCertameId] || Object.values(certames)[0];

  const interpolate = (text: string, params: ConcursoParams): string => {
    const membrosCount = params.tipoCertame === 'efetivo' ? '5 membros' : '3 membros';
    return text
      .replace(/\{sei\}/g, params.sei || '—')
      .replace(/\{edital\}/g, params.edital || '—')
      .replace(/\{salaEscrita\}/g, params.salaEscrita || '—')
      .replace(/\{salaDidatica\}/g, params.salaDidatica || '—')
      .replace(/\{salaBanca\}/g, params.salaBanca || '—')
      .replace(/\{membrosBanca\}/g, membrosCount)
      .replace(/\{pesoEscrita\}/g, String(params.pesoEscrita))
      .replace(/\{pesoDidatica\}/g, String(params.pesoDidatica))
      .replace(/\{pesoTitulos\}/g, String(params.pesoTitulos))
      .replace(/\{pesoTitG1\}/g, String(params.pesoTitG1))
      .replace(/\{pesoTitG2\}/g, String(params.pesoTitG2))
      .replace(/\{pesoTitG3\}/g, String(params.pesoTitG3))
      .replace(/\{pesoTitG4\}/g, String(params.pesoTitG4));
  };

  const progress = useMemo(() => {
    if (!certame) return { total: 0, done: 0, pct: 0, docsOk: 0, docsTotal: 0 };
    const activeItems = certame.phases.flatMap((p) => (p.waived ? [] : p.items));
    const done = activeItems.filter((i) => i.done).length;
    const docsOk = certame.matrizDocs.filter((d) => d.produzido).length;
    return {
      total: activeItems.length,
      done,
      pct: activeItems.length ? Math.round((done / activeItems.length) * 100) : 0,
      docsOk,
      docsTotal: certame.matrizDocs.length,
    };
  }, [certame]);

  const searchQ = globalSearch.trim().toLowerCase();

  if (!certame) {
    return (
      <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-8 text-center">
        <p className="text-sm text-[#46584A]">Nenhum certame ativo no momento.</p>
        <button
          type="button"
          onClick={() => {
            const id = `cert-${Date.now()}`;
            onUpdateCertame(id, {
              params: createDefaultConcursoParams({
                certameId: id,
                certameLabel: 'Novo Certame SSN',
                parametersConfirmed: false,
              }),
              phases: buildDefaultConcursoPhases(),
              candidates: [],
              barema: [],
              occurrences: [],
              noOccurrences: false,
              matrizDocs: buildMatrizDocsInitial(),
            });
            onSelectCertame(id);
          }}
          className="mt-4 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white"
        >
          Criar Primeiro Certame
        </button>
      </div>
    );
  }

  const updateParams = (patch: Partial<ConcursoParams>) => {
    onUpdateCertame(certame.params.certameId, {
      ...certame,
      params: { ...certame.params, ...patch },
    });
  };

  const handleCreateNewCertame = async () => {
    const label = await promptDialog(
      'Novo Certame',
      'Nome do novo certame (ex: "Edital 87/2026 - Serviço Social"):',
      'Seleção Simplificada SSN 2026'
    );
    if (!label) return;
    const id = `cert-${Date.now()}`;
    onUpdateCertame(id, {
      params: createDefaultConcursoParams({
        certameId: id,
        certameLabel: label,
        parametersConfirmed: false,
      }),
      phases: buildDefaultConcursoPhases(),
      candidates: [],
      barema: [],
      occurrences: [],
      noOccurrences: false,
      matrizDocs: buildMatrizDocsInitial(),
    });
    onSelectCertame(id);
    setActiveSection('dashboard');
    notify(`Certame "${label}" criado.`);
  };

  const handleDuplicateCertame = () => {
    const id = `cert-${Date.now()}`;
    const clone: CertameState = JSON.parse(JSON.stringify(certame));
    clone.params.certameId = id;
    clone.params.certameLabel = `${certame.params.certameLabel} (cópia)`;
    clone.phases = clone.phases.map((ph) => ({
      ...ph,
      waived: false,
      items: ph.items.map((it) => ({ ...it, done: false, date: '', obs: '' })),
    }));
    clone.candidates = [];
    clone.barema = [];
    clone.occurrences = [];
    clone.noOccurrences = false;
    clone.matrizDocs = buildMatrizDocsInitial().map((d) => ({
      ...d,
      produzido: false,
      conferido: false,
      assinado: false,
      digitalizado: false,
      sei: false,
      caixa: false,
    }));
    onUpdateCertame(id, clone);
    onSelectCertame(id);
    notify('Certame duplicado com checklists limpos.');
  };

  const handleCriarPastaDrive = async () => {
    if (!certame.params.edital.trim() || !certame.params.area.trim()) {
      notify('Preencha o Número do Edital e a Área de Conhecimento.', 'warn');
      return;
    }
    setCreatingDrive(true);
    const defaultFolderName = `${certame.params.edital} - ${certame.params.area}${certame.params.sei ? ` (SEI ${certame.params.sei})` : ''}`;
    if (isAppsScriptEnvironment()) {
      try {
        const res = await callAppsScript<{
          sucesso?: boolean;
          nome?: string;
          url?: string;
        }>('apiDispatch', 'concursos:criarPasta', {
          edital: certame.params.edital,
          area: certame.params.area,
          sei: certame.params.sei,
        });
        setDriveModal({
          nome: res?.nome || defaultFolderName,
          url: res?.url || 'https://drive.google.com/drive/',
        });
        notify('Estrutura de pastas do certame criada no Google Drive.');
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Falha ao criar pasta no Drive.',
          'err'
        );
      } finally {
        setCreatingDrive(false);
      }
      return;
    }

    setCreatingDrive(false);
    setDriveModal({
      nome: defaultFolderName,
      url: 'https://drive.google.com/drive/',
    });
    notify('Prévia da estrutura de pastas pronta (execute no Apps Script para gravar no Drive).');
  };

  const handleExportBackupJson = () => {
    const payload = {
      certameId: certame.params.certameId,
      params: certame.params,
      phases: certame.phases,
      candidates: certame.candidates,
      barema: certame.barema,
      occurrences: certame.occurrences,
      noOccurrences: certame.noOccurrences,
      matrizDocs: certame.matrizDocs,
      exportedAt: new Date().toISOString(),
      appVersion: '3.2.0',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    triggerBlobDownload(
      blob,
      `Backup_Certame_SSN_${new Date().toISOString().slice(0, 10)}.json`
    );
    notify('Backup JSON do certame baixado com sucesso.');
  };

  const handleValidateBarema = () => {
    const problemas = certame.candidates.filter((cand, idx) => {
      const b = certame.barema[idx] || { g1: 0, g2: 0, g3: 0, g4: 0 };
      return validarBaremaCandidato(cand, b, certame.params).excedeu;
    });
    if (problemas.length === 0) {
      notify('Validação concluída: todas as notas de Títulos estão coerentes com os comprovantes.');
    } else {
      notify(
        `Atenção: ${problemas.length} candidato(s) possuem nota de Títulos acima do máximo permitido (${problemas.map((p) => p.name).join(', ')}).`,
        'warn'
      );
    }
  };

  const triggerDirectedPrint = (
    filter:
      | { mode: 'all' }
      | { mode: 'section'; key: ConcSectionId }
      | { mode: 'role'; role: RoleConcurso }
  ) => {
    setActivePrintFilter(filter);
    setPrintModalOpen(false);
    setTimeout(() => {
      window.print();
      setTimeout(() => setActivePrintFilter(null), 500);
    }, 120);
  };

  const getPhaseStats = (key: string) => {
    const ph = certame.phases.find((p) => p.key === key);
    if (!ph) return { done: 0, total: 0, waived: false };
    return {
      done: ph.items.filter((i) => i.done).length,
      total: ph.items.length,
      waived: Boolean(ph.waived),
    };
  };

  const phaseIndex = certame.phases.findIndex((p) => p.key === activeSection);
  const currentPhase = phaseIndex >= 0 ? certame.phases[phaseIndex] : null;

  const isPrintVisible = (sec: ConcSectionId) => {
    if (!activePrintFilter) return sec === activeSection;
    if (activePrintFilter.mode === 'all') return true;
    if (activePrintFilter.mode === 'section') return activePrintFilter.key === sec;
    if (activePrintFilter.mode === 'role') {
      return certame.phases.some(
        (ph) => ph.key === sec && ph.items.some((it) => it.role === activePrintFilter.role)
      );
    }
    return false;
  };

  const navGroups: { id: ConcSectionId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: string; complete?: boolean }[] = [
    { id: 'dashboard', label: 'Painel & Parâmetros', icon: Gauge },
    { id: 'papeis', label: 'Papéis & Atribuições', icon: Users2 },
    ...certame.phases.map((ph) => {
      const st = getPhaseStats(ph.key);
      return {
        id: ph.key as ConcSectionId,
        label: ph.title,
        icon: ListChecks,
        badge: ph.waived ? 'N/A' : `${st.done}/${st.total}`,
        complete: ph.waived || (st.total > 0 && st.done === st.total),
      };
    }),
    { id: 'cpdsei', label: 'Rotinas CPD & SEI', icon: Monitor },
    {
      id: 'documentos',
      label: 'Matriz de Documentos',
      icon: FileText,
      badge: `${progress.docsOk}/${progress.docsTotal}`,
      complete: progress.docsTotal > 0 && progress.docsOk === progress.docsTotal,
    },
    {
      id: 'candidatos',
      label: 'Calculadora & Candidatos',
      icon: Users,
      badge: String(certame.candidates.length),
    },
    {
      id: 'ocorrencias',
      label: 'Ficha de Ocorrências',
      icon: AlertTriangle,
      badge: certame.noOccurrences ? '0' : String(certame.occurrences.length),
    },
    { id: 'consolidados', label: 'Checklists Unificados', icon: ClipboardCheck },
  ];

  return (
    <div className="space-y-4">
      {/* SUBBAR & HEADER DE CONCURSOS (fiel ao original) */}
      <div className="no-print rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2E8] bg-[#1B4332] px-5 py-3.5 text-[#F5F8F3]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5F8F3]/20 bg-[#173A2A] text-[#F5DF95]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif-title text-base font-semibold text-white">
                  Checklist/Manual de Concursos e Seleções Docentes SSN
                </h2>
                <span className="rounded border border-[#D4A017]/60 bg-[#D4A017] px-2 py-0.5 font-mono-tab text-[10px] font-bold uppercase tracking-wider text-[#173A2A]">
                  {certame.params.edital}
                </span>
              </div>
              <p className="text-[11px] text-[#DCEFE2]/80">
                Manual Operacional, Instrução Normativa e Checklist Integrado — SSN/ESS/UFF
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#DCEFE2]/60" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Pesquisar tarefas, regras..."
                aria-label="Pesquisar tarefas e regras"
                className="w-52 rounded-lg border border-[#F5F8F3]/20 bg-[#173A2A] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-[#DCEFE2]/55"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPrintModuleKey(activeSection);
                setPrintModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F8F3]/20 bg-[#173A2A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F6B4F]"
            >
              <Filter className="h-3.5 w-3.5" />
              Impressão direcionada
            </button>
            <button
              type="button"
              onClick={handleExportBackupJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F8F3]/20 bg-[#173A2A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F6B4F]"
            >
              <Download className="h-3.5 w-3.5" />
              Backup
            </button>
            <button
              type="button"
              onClick={() => triggerDirectedPrint({ mode: 'section', key: activeSection })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4A017] px-3 py-1.5 text-xs font-bold text-[#173A2A] hover:bg-[#E6BE4C]"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </button>
          </div>
        </div>

        {/* Subbar metadata */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7A6E]">
                SEI
              </span>
              <span className="font-mono-tab font-semibold text-[#0C1A10]">
                {certame.params.sei}
              </span>
              {certame.params.sei && (
                <CopyButton value={certame.params.sei} title="Copiar processo SEI do certame" />
              )}
            </div>
            <div>
              <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6B7A6E]">
                Área
              </span>
              <span className="font-semibold text-[#0C1A10]">{certame.params.area}</span>
            </div>
            <div>
              <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6B7A6E]">
                Período
              </span>
              <span className="font-mono-tab font-semibold text-[#0C1A10]">
                {certame.params.datas}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Botões de integração GEDOC */}
            <button
              type="button"
              onClick={() => onOpenInGedoc(certame.params.certameId, 'dts')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#DCEFE2] px-2.5 py-1 text-[11px] font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
            >
              <FileOutput className="h-3 w-3" />
              DTS Banca (GEDOC)
            </button>
            <button
              type="button"
              onClick={() => onOpenInGedoc(certame.params.certameId, 'lista_presenca')}
              className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1 text-[11px] font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              Lista Presença (GEDOC)
            </button>
            <button
              type="button"
              onClick={() => onOpenInGedoc(certame.params.certameId, 'lista_notas')}
              className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1 text-[11px] font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              Lista Notas (GEDOC)
            </button>
            <button
              type="button"
              onClick={() => onOpenInGedoc(certame.params.certameId, 'ata')}
              className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1 text-[11px] font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              Ata Final (GEDOC)
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-[#ECF2E8]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7A6E]">
                Progresso
              </span>
              <div className="h-2 w-28 overflow-hidden rounded-md bg-[#ECF2E8]">
                <div
                  className="h-full rounded-md bg-[#1B4332] transition-all"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <span className="font-mono-tab text-xs font-bold text-[#B3860F]">
                {progress.pct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* CONTAINER COM SIDEBAR DE CONCURSOS (15 SEÇÕES) + ÁREA PRINCIPAL */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr] items-start">
        {/* Sidebar do Certame */}
        <aside className="no-print space-y-4">
          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
            <div className="border-b border-[#ECF2E8] px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-wider text-[#46584A] flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-[#2F6B4F]" />
              Filtrar por Responsável
            </div>
            <div className="grid grid-cols-2 gap-1.5 bg-[#F5F8F3] p-2.5">
              {(
                [
                  ['Todos', 'Todos', true],
                  ['Chefia', 'Chefia Depto', false],
                  ['Secretaria', 'Secretaria', false],
                  ['Banca', 'Banca Exam.', false],
                  ['Fiscal', 'Fiscal Prova', false],
                ] as [RoleConcurso | 'Todos', string, boolean][]
              ).map(([role, label, full]) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    full ? 'col-span-2' : ''
                  } ${
                    roleFilter === role
                      ? 'bg-[#1B4332] text-white'
                      : 'border border-[#D9E3D3] bg-[#FFFFFF] text-[#46584A] hover:bg-[#ECF2E8]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <nav
            aria-label="Módulos do concurso"
            className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden"
          >
            <div className="border-b border-[#ECF2E8] px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-wider text-[#46584A]">
              Módulos do Concurso
            </div>
            <ul className="divide-y divide-[#ECF2E8]">
              {navGroups.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      className={`relative flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition-colors ${
                        active
                          ? 'bg-[#DCEFE2] font-semibold text-[#173A2A]'
                          : 'text-[#1B2A1E] hover:bg-[#F5F8F3]'
                      }`}
                    >
                      {active && (
                        <span className="absolute inset-y-0 left-0 w-1 bg-[#D4A017]" />
                      )}
                      <span className="flex items-center gap-2 truncate">
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#1B4332]' : 'text-[#6B7A6E]'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono-tab text-[10px] font-semibold ${
                            item.complete
                              ? 'bg-[#D4A017] text-[#173A2A]'
                              : 'bg-[#ECF2E8] text-[#46584A]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-2.5 flex items-center justify-between text-[11px] text-[#6B7A6E]">
            <span>Manual SSN/UFF</span>
            <button
              type="button"
              onClick={() => setChangelogOpen(true)}
              className="font-mono-tab font-semibold text-[#8A6508] underline"
            >
              v3.2.0
            </button>
          </div>
        </aside>

        {/* ÁREA DE CONTEÚDO PRINCIPAL */}
        <div className="min-w-0 space-y-5">
          <div className="print-only border-b-2 border-[#0C1A10] pb-3 mb-4 text-center">
            <TimbreUffBrasao compact />
            <div className="text-sm font-bold text-[#0C1A10]">
              {certame.params.certameLabel} — {certame.params.edital}
            </div>
            <div className="text-xs text-[#46584A]">
              SEI: {certame.params.sei || '—'} · Área: {certame.params.area} · Período: {certame.params.datas}
            </div>
          </div>

          {/* 1. PAINEL & PARÂMETROS */}
          {isPrintVisible('dashboard') && (
            <section className="space-y-5">
              <div className="rounded-xl bg-[#1B4332] p-6 text-white">
                <p className="font-mono-tab text-[11px] font-semibold uppercase tracking-wider text-[#F5DF95]">
                  Guia Operacional Normativo
                </p>
                <h3 className="mt-2 font-serif-title text-xl font-semibold text-white">
                  Painel de Gestão do Processo Seletivo Docente SSN/UFF
                </h3>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#DCEFE2]/85">
                  Plataforma padronizada para coordenação, instrução documental no SEI e
                  acompanhamento do certame. Suporta múltiplos certames simultâneos.
                </p>
                <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#D4A017]/35 bg-[#173A2A] px-3.5 py-2 font-mono-tab text-[11px] text-[#FBEFC9]">
                  PREPARAR → CONFERIR → EXECUTAR → REGISTRAR → PUBLICAR → ARQUIVAR
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DCEFE2] text-[#1B4332]">
                    <ListChecks className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7A6E]">
                      Tarefas Concluídas
                    </div>
                    <div className="font-serif-title text-lg font-bold tabular-nums text-[#0C1A10]">
                      {progress.done} / {progress.total}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FBEFC9] text-[#8A6508]">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7A6E]">
                      Candidatos Inscritos
                    </div>
                    <div className="font-serif-title text-lg font-bold tabular-nums text-[#0C1A10]">
                      {certame.candidates.length}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECF2E8] text-[#2F6B4F]">
                    <FileCheck2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7A6E]">
                      Status Documental
                    </div>
                    <div className="font-serif-title text-lg font-bold tabular-nums text-[#0C1A10]">
                      {progress.docsOk} / {progress.docsTotal}
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F7E0E0] text-[#B03A3A]">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-[#6B7A6E]">
                      Ocorrências
                    </div>
                    <div className="font-serif-title text-lg font-bold tabular-nums text-[#0C1A10]">
                      {certame.noOccurrences ? 0 : certame.occurrences.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Multi-certame */}
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FBEFC9] text-[#8A6508]">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-serif-title text-sm font-semibold text-[#0C1A10]">
                        Certames em Andamento (multi-certame)
                      </h4>
                      <p className="text-[11px] text-[#6B7A6E]">
                        Crie, alterne e gerencie certames independentes — cada um com seus próprios dados
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 no-print">
                    <button
                      type="button"
                      onClick={handleCreateNewCertame}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Novo Certame
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicateCertame}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F5F8F3]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Duplicar Atual
                    </button>
                    {Object.keys(certames).length > 1 && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog(
                            'Excluir Certame',
                            `Remover permanentemente o certame "${certame.params.certameLabel}"?`,
                            true
                          );
                          if (ok) {
                            onDeleteCertame(certame.params.certameId);
                            notify('Certame removido.');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] px-2.5 py-1.5 text-xs font-medium text-[#B03A3A] hover:bg-[#F7E0E0]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {Object.values(certames).map((c) => {
                    const active = c.params.certameId === certame.params.certameId;
                    return (
                      <button
                        key={c.params.certameId}
                        type="button"
                        onClick={() => onSelectCertame(c.params.certameId)}
                        className={`rounded-lg border px-3.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-[#1B4332] bg-[#1B4332] text-white'
                            : 'border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E] hover:bg-[#ECF2E8]'
                        }`}
                      >
                        <div className="font-semibold">{c.params.certameLabel}</div>
                        <div className={`font-mono-tab text-[10px] ${active ? 'text-[#FBEFC9]' : 'text-[#6B7A6E]'}`}>
                          {c.params.edital} · SEI {c.params.sei}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Parâmetros do Certame Vigente */}
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1B4332] text-white">
                      <Sliders className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-serif-title text-sm font-semibold text-[#0C1A10]">
                        Parâmetros do Certame Vigente
                      </h4>
                      <p className="text-[11px] text-[#6B7A6E]">
                        Alterações propagam automaticamente para o manual e os checklists
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => {
                        updateParams({ parametersConfirmed: true });
                        notify('Parâmetros confirmados para este certame!');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Salvar Parâmetros
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInGedoc(certame.params.certameId, 'ata')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Gerar Ata no GEDOC
                    </button>
                    <button
                      type="button"
                      disabled={creatingDrive}
                      onClick={handleCriarPastaDrive}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4A017] px-3 py-1.5 text-xs font-bold text-[#173A2A] hover:bg-[#E6BE4C]"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      {creatingDrive ? 'Criando...' : 'Criar Pasta do Certame'}
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDirectedPrint({ mode: 'section', key: 'dashboard' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium text-[#1B2A1E]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir Painel
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Unidade / Departamento
                      </label>
                      <input
                        type="text"
                        value={certame.params.dept}
                        onChange={(e) => updateParams({ dept: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Área de Conhecimento
                      </label>
                      <input
                        type="text"
                        value={certame.params.area}
                        onChange={(e) => updateParams({ area: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Título do Certame
                      </label>
                      <input
                        type="text"
                        value={certame.params.certameLabel}
                        onChange={(e) => updateParams({ certameLabel: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Número do Edital
                      </label>
                      <input
                        type="text"
                        value={certame.params.edital}
                        onChange={(e) => updateParams({ edital: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Processo SEI nº
                      </label>
                      <input
                        type="text"
                        value={certame.params.sei}
                        onChange={(e) => updateParams({ sei: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Período de Realização
                      </label>
                      <input
                        type="text"
                        value={certame.params.datas}
                        onChange={(e) => updateParams({ datas: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Local Geral das Provas
                      </label>
                      <input
                        type="text"
                        value={certame.params.local}
                        onChange={(e) => updateParams({ local: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Tipo de Certame
                      </label>
                      <select
                        value={certame.params.tipoCertame}
                        onChange={(e) =>
                          updateParams({
                            tipoCertame: e.target.value as 'substituto' | 'efetivo',
                          })
                        }
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      >
                        <option value="substituto">
                          Seleção Simplificada — Docente Substituto (Banca: 3 membros)
                        </option>
                        <option value="efetivo">
                          Concurso Público — Professor Efetivo (Banca: 5 membros)
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Sala — Prova Escrita
                      </label>
                      <input
                        type="text"
                        value={certame.params.salaEscrita}
                        onChange={(e) => updateParams({ salaEscrita: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Sala — Prova Didática
                      </label>
                      <input
                        type="text"
                        value={certame.params.salaDidatica}
                        onChange={(e) => updateParams({ salaDidatica: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Sala Reservada para a Banca
                      </label>
                      <input
                        type="text"
                        value={certame.params.salaBanca}
                        onChange={(e) => updateParams({ salaBanca: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        E-mail do SSN
                      </label>
                      <input
                        type="email"
                        value={certame.params.emailSSN}
                        onChange={(e) => updateParams({ emailSSN: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        E-mail DGLD / CPD
                      </label>
                      <input
                        type="email"
                        value={certame.params.emailCPD}
                        onChange={(e) => updateParams({ emailCPD: e.target.value })}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-sm"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                        Pesos das Etapas (Escrita / Didática / Títulos)
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          step="0.5"
                          aria-label="Peso Prova Escrita"
                          value={certame.params.pesoEscrita}
                          onChange={(e) => updateParams({ pesoEscrita: Number(e.target.value) })}
                          className="rounded-lg border border-[#D9E3D3] px-2 py-2 text-center font-mono-tab text-sm font-bold"
                        />
                        <input
                          type="number"
                          step="0.5"
                          aria-label="Peso Prova Didática"
                          value={certame.params.pesoDidatica}
                          onChange={(e) => updateParams({ pesoDidatica: Number(e.target.value) })}
                          className="rounded-lg border border-[#D9E3D3] px-2 py-2 text-center font-mono-tab text-sm font-bold"
                        />
                        <input
                          type="number"
                          step="0.5"
                          aria-label="Peso Prova de Títulos"
                          value={certame.params.pesoTitulos}
                          onChange={(e) => updateParams({ pesoTitulos: Number(e.target.value) })}
                          className="rounded-lg border border-[#D9E3D3] px-2 py-2 text-center font-mono-tab text-sm font-bold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Pesos Internos Barema */}
                  <div className="border-t border-dashed border-[#B9C7B2] pt-4">
                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#8A6508]">
                      Pesos Internos da Prova de Títulos (Grupos do Barema)
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Grupo I</label>
                        <input
                          type="number"
                          step="0.5"
                          value={certame.params.pesoTitG1}
                          onChange={(e) => updateParams({ pesoTitG1: Number(e.target.value) })}
                          className="w-full rounded-lg border border-[#D9E3D3] px-2 py-1.5 text-center font-mono-tab text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Grupo II</label>
                        <input
                          type="number"
                          step="0.5"
                          value={certame.params.pesoTitG2}
                          onChange={(e) => updateParams({ pesoTitG2: Number(e.target.value) })}
                          className="w-full rounded-lg border border-[#D9E3D3] px-2 py-1.5 text-center font-mono-tab text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Grupo III</label>
                        <input
                          type="number"
                          step="0.5"
                          value={certame.params.pesoTitG3}
                          onChange={(e) => updateParams({ pesoTitG3: Number(e.target.value) })}
                          className="w-full rounded-lg border border-[#D9E3D3] px-2 py-1.5 text-center font-mono-tab text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Grupo IV</label>
                        <input
                          type="number"
                          step="0.5"
                          value={certame.params.pesoTitG4}
                          onChange={(e) => updateParams({ pesoTitG4: Number(e.target.value) })}
                          className="w-full rounded-lg border border-[#D9E3D3] px-2 py-1.5 text-center font-mono-tab text-sm font-bold"
                        />
                      </div>
                    </div>
                  </div>

                  <div
                    className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                      certame.params.parametersConfirmed
                        ? 'border-[#B9C7B2] bg-[#DCEFE2] text-[#173A2A]'
                        : 'border-[#E6CE8A] bg-[#FBEFC9] text-[#8A6508]'
                    }`}
                  >
                    {certame.params.parametersConfirmed
                      ? 'Parâmetros confirmados para este certame.'
                      : 'Parâmetros ainda não confirmados. Confira edital, datas, salas e pesos acima e clique em "Salvar Parâmetros".'}
                  </div>
                </div>
              </div>

              {/* Atalhos Rápidos */}
              <div className="no-print rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3">
                <h4 className="font-serif-title text-sm font-semibold text-[#0C1A10]">
                  Atalhos Rápidos por Fase Cronológica
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
                  {SHORTCUTS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setActiveSection(s.key)}
                      className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2 py-3 text-center text-[11px] font-semibold text-[#1B2A1E] transition-colors hover:border-[#D4A017] hover:bg-[#FFFFFF]"
                    >
                      {s.short}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 2. PAPÉIS & ATRIBUIÇÕES */}
          {isPrintVisible('papeis') && (
            <section className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                <div>
                  <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                    Matriz de Papéis e Responsabilidades Normativas
                  </h3>
                  <p className="text-xs text-[#6B7A6E]">
                    Atribuições individuais conforme regramento da UFF
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDirectedPrint({ mode: 'section', key: 'papeis' })}
                  className="no-print inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir esta seção
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 space-y-2">
                  <h4 className="font-serif-title text-sm font-semibold text-[#1B4332]">
                    Chefia do Departamento (SSN)
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#46584A] list-disc pl-4">
                    <li>Emissão de Portarias de designação da Banca Examinadora.</li>
                    <li>Aprovação do cronograma, abertura do Processo SEI e conferência de pagamentos/isenções no PASUFF.</li>
                    <li>Análise preliminar de impedimentos ou suspeições dos membros.</li>
                    <li>Organização final da árvore do Processo SEI e Despacho de encaminhamento à DGLD/Progepe.</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 space-y-2">
                  <h4 className="font-serif-title text-sm font-semibold text-[#355A7A]">
                    Secretaria do Certame
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#46584A] list-disc pl-4">
                    <li>Preparação de toda a logística do Dia 0 (impressos, caixas-arquivo, salas).</li>
                    <li>Operação do sistema CPD (lançamento e conferência de notas).</li>
                    <li>Digitalização integral do acervo em PDF para o SEI e o Drive.</li>
                    <li>Intermediação de vistas de prova, publicação de resultados e organização da Caixa-Arquivo final.</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 space-y-2">
                  <h4 className="font-serif-title text-sm font-semibold text-[#8A6508]">
                    Fiscal de Prova
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#46584A] list-disc pl-4">
                    <li>Controle rígido de horários, acessos à sala de prova e uso de sanitários.</li>
                    <li>Identificação presencial dos candidatos mediante documento original com foto.</li>
                    <li>Apoio e fiscalização do procedimento de desidentificação das provas escritas.</li>
                    <li>Lavratura e assinatura da Ficha de Ocorrências em caso de incidentes.</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 space-y-2">
                  <h4 className="font-serif-title text-sm font-semibold text-[#6B4F8A]">
                    Banca Examinadora
                  </h4>
                  <ul className="space-y-1.5 text-xs text-[#46584A] list-disc pl-4">
                    <li><strong>3 membros</strong> — Seleção Simplificada (Docente Substituto).</li>
                    <li><strong>5 membros</strong> — Concurso Público (Professor Efetivo do Magistério Superior).</li>
                    <li>Elaboração das questões, correção cega e aplicação do Barema.</li>
                    <li>Condução da Prova Didática e julgamento técnico de recursos.</li>
                  </ul>
                </div>
              </div>
            </section>
          )}

          {/* 3–10. FASES INDIVIDUAIS (1 a 8) */}
          {certame.phases.map((phase, pIdx) => {
            if (!isPrintVisible(phase.key as ConcSectionId)) return null;
            const visibleItems = phase.items.filter((it) => {
              const roleOk =
                activePrintFilter?.mode === 'role'
                  ? it.role === activePrintFilter.role
                  : roleFilter === 'Todos' || it.role === roleFilter;
              if (!roleOk) return false;
              if (!searchQ) return true;
              const txt = interpolate(it.text, certame.params).toLowerCase();
              return txt.includes(searchQ) || it.role.toLowerCase().includes(searchQ);
            });
            const doneCount = phase.items.filter((i) => i.done).length;
            const prevIncomplete =
              pIdx > 0 &&
              certame.phases
                .slice(0, pIdx)
                .some((prev) => !prev.waived && prev.items.some((x) => !x.done));
            const explainerOpen = expandedExplainers[phase.key] ?? true;

            return (
              <section
                key={phase.key}
                className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                  <div>
                    <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                      {interpolate(phase.title, certame.params)}
                    </h3>
                    <p className="text-xs text-[#46584A]">
                      {interpolate(phase.subtitle, certame.params)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    {phase.key === 'recursos' && (
                      <label className="flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1B2A1E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(phase.waived)}
                          onChange={(e) => {
                            const nextPhases = certame.phases.map((ph, idx) =>
                              idx === pIdx ? { ...ph, waived: e.target.checked } : ph
                            );
                            onUpdateCertame(certame.params.certameId, { ...certame, phases: nextPhases });
                          }}
                        />
                        Sem interposição de recurso (dispensar)
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedExplainers((prev) => ({ ...prev, [phase.key]: !explainerOpen }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#46584A]"
                    >
                      {explainerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      Manual da Fase
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDirectedPrint({ mode: 'section', key: phase.key as ConcSectionId })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1B2A1E]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir fase
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  {/* Readiness banner */}
                  <div
                    className={`rounded-lg border px-3.5 py-2 text-xs font-medium ${
                      phase.waived || doneCount === phase.items.length
                        ? 'border-[#B9C7B2] bg-[#DCEFE2] text-[#173A2A]'
                        : !certame.params.parametersConfirmed || prevIncomplete
                          ? 'border-[#E6CE8A] bg-[#FBEFC9] text-[#8A6508]'
                          : 'border-[#D9E3D3] bg-[#F5F8F3] text-[#46584A]'
                    }`}
                  >
                    {phase.waived
                      ? 'Fase dispensada: registrado que não houve pedido de vista ou recurso neste certame.'
                      : doneCount === phase.items.length
                        ? `Etapa concluída (${doneCount}/${phase.items.length} tarefas executadas).`
                        : !certame.params.parametersConfirmed
                          ? 'Aviso de sequência: confirme os parâmetros do certame em Painel & Parâmetros.'
                          : prevIncomplete
                            ? `Há tarefas pendentes em etapas anteriores (${doneCount}/${phase.items.length} nesta fase).`
                            : `Progresso da fase: ${doneCount}/${phase.items.length} tarefas concluídas.`}
                  </div>

                  {/* Explainer */}
                  {!phase.waived && explainerOpen && (
                    <div className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-3 text-xs text-[#1B2A1E]">
                      <div className="grid grid-cols-1 gap-3 border-b border-dashed border-[#B9C7B2] pb-3 md:grid-cols-3">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A6508]">
                            Objetivo
                          </div>
                          <p className="mt-0.5">{interpolate(phase.explainer.objetivo, certame.params)}</p>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A6508]">
                            Responsável
                          </div>
                          <p className="mt-0.5">{interpolate(phase.explainer.responsavel, certame.params)}</p>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#8A6508]">
                            Cronograma
                          </div>
                          <p className="mt-0.5">{interpolate(phase.explainer.cronograma, certame.params)}</p>
                        </div>
                      </div>
                      <div>
                        <strong>Como funciona:</strong> {interpolate(phase.explainer.comoFunciona, certame.params)}
                      </div>
                      <div>
                        <strong>Documentos:</strong> {interpolate(phase.explainer.documentos, certame.params)}
                      </div>
                      <div className="rounded-lg border border-[#E6CE8A] bg-[#FBEFC9] px-3 py-2 text-[#6C4A0F]">
                        <strong>Alerta normativo:</strong> {interpolate(phase.explainer.alerta, certame.params)}
                      </div>
                    </div>
                  )}

                  {/* Checklist Items */}
                  {!phase.waived && (
                    <div className="space-y-2">
                      {visibleItems.map((it) => (
                        <div
                          key={it.id}
                          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${
                            it.done
                              ? 'border-[#B9C7B2] bg-[#DCEFE2]/45'
                              : 'border-[#D9E3D3] bg-[#FFFFFF]'
                          }`}
                        >
                          <label className="flex flex-1 min-w-[260px] cursor-pointer items-start gap-2.5 text-sm">
                            <input
                              type="checkbox"
                              checked={it.done}
                              onChange={(e) => {
                                const nextPhases = certame.phases.map((ph, idx) =>
                                  idx === pIdx
                                    ? {
                                        ...ph,
                                        items: ph.items.map((item) =>
                                          item.id === it.id
                                            ? {
                                                ...item,
                                                done: e.target.checked,
                                                date: e.target.checked
                                                  ? item.date || new Date().toISOString().slice(0, 10)
                                                  : '',
                                              }
                                            : item
                                        ),
                                      }
                                    : ph
                                );
                                onUpdateCertame(certame.params.certameId, { ...certame, phases: nextPhases });
                              }}
                              className="mt-1"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-[#ECF2E8] px-1.5 py-0.5 font-mono-tab text-[10px] font-bold uppercase tracking-wider text-[#1B4332]">
                                {it.role}
                              </span>
                              <span className={it.done ? 'line-through text-[#6B7A6E]' : 'text-[#0C1A10]'}>
                                {interpolate(it.text, certame.params)}
                              </span>
                            </div>
                          </label>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6B7A6E]">
                            <label className="inline-flex items-center gap-1">
                              Prazo:
                              <input
                                type="date"
                                value={it.dueDate}
                                onChange={(e) => {
                                  const nextPhases = certame.phases.map((ph, idx) =>
                                    idx === pIdx
                                      ? {
                                          ...ph,
                                          items: ph.items.map((item) =>
                                            item.id === it.id ? { ...item, dueDate: e.target.value } : item
                                          ),
                                        }
                                      : ph
                                  );
                                  onUpdateCertame(certame.params.certameId, { ...certame, phases: nextPhases });
                                }}
                                className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-1.5 py-1 text-xs text-[#0C1A10]"
                              />
                            </label>
                            <label className="inline-flex items-center gap-1">
                              Concl.:
                              <input
                                type="date"
                                value={it.date}
                                onChange={(e) => {
                                  const nextPhases = certame.phases.map((ph, idx) =>
                                    idx === pIdx
                                      ? {
                                          ...ph,
                                          items: ph.items.map((item) =>
                                            item.id === it.id ? { ...item, date: e.target.value } : item
                                          ),
                                        }
                                      : ph
                                  );
                                  onUpdateCertame(certame.params.certameId, { ...certame, phases: nextPhases });
                                }}
                                className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-1.5 py-1 text-xs text-[#0C1A10]"
                              />
                            </label>
                            <input
                              type="text"
                              value={it.obs}
                              onChange={(e) => {
                                const nextPhases = certame.phases.map((ph, idx) =>
                                  idx === pIdx
                                    ? {
                                        ...ph,
                                        items: ph.items.map((item) =>
                                          item.id === it.id ? { ...item, obs: e.target.value } : item
                                        ),
                                      }
                                    : ph
                                );
                                onUpdateCertame(certame.params.certameId, { ...certame, phases: nextPhases });
                              }}
                              placeholder="Observação"
                              className="w-36 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0C1A10]"
                            />
                          </div>
                        </div>
                      ))}
                      {visibleItems.length === 0 && (
                        <p className="py-6 text-center text-xs text-[#6B7A6E]">
                          Nenhuma tarefa nesta fase para o filtro selecionado.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </section>
            );
          })}

          {/* 11. ROTINAS CPD & SEI */}
          {isPrintVisible('cpdsei') && (
            <section className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                <div>
                  <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                    Rotinas do Sistema CPD & Instrução do Processo SEI
                  </h3>
                  <p className="text-xs text-[#6B7A6E]">
                    Procedimentos operacionais padronizados por etapa
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[10.5px] font-bold uppercase text-[#46584A]">
                      <th className="p-3">Sistema</th>
                      <th className="p-3">Etapa / Ação</th>
                      <th className="p-3">Procedimento Operacional</th>
                      <th className="p-3">Responsável</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF2E8]">
                    <tr>
                      <td className="p-3 font-semibold text-[#1B4332]">CPD</td>
                      <td className="p-3 font-semibold">Inscrições & Deferimento</td>
                      <td className="p-3 text-[#46584A]">Conferir pagamentos e isenções no PASUFF e homologar inscritos.</td>
                      <td className="p-3 font-semibold text-[#1B4332]">Chefia</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#1B4332]">CPD</td>
                      <td className="p-3 font-semibold">Lançamento de Notas</td>
                      <td className="p-3 text-[#46584A]">Digitar notas da Prova Escrita, Didática e Currículo gerando o Mapa Final.</td>
                      <td className="p-3 font-semibold text-[#2F6B4F]">Secretaria</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#355A7A]">SEI</td>
                      <td className="p-3 font-semibold">Abertura e Estrutura</td>
                      <td className="p-3 text-[#46584A]">Abrir processo tipo "Pessoal: Processo Seletivo Simplificado" anexando o Edital ({certame.params.edital}).</td>
                      <td className="p-3 font-semibold text-[#1B4332]">Chefia</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-[#355A7A]">SEI</td>
                      <td className="p-3 font-semibold">Cronologia e Despacho</td>
                      <td className="p-3 text-[#46584A]">Anexar atas, portarias e mapas em ordem estrita e despachar para a DGLD ({certame.params.emailCPD}).</td>
                      <td className="p-3 font-semibold text-[#1B4332]">Chefia</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 12. MATRIZ DE DOCUMENTOS (27 linhas persistidas) */}
          {isPrintVisible('documentos') && (
            <section className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                <div>
                  <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                    Matriz de Controle e Rastreabilidade Documental ({progress.docsOk}/{progress.docsTotal})
                  </h3>
                  <p className="text-xs text-[#6B7A6E]">
                    Acompanhamento do ciclo de vida de cada um dos 27 documentos institucionais do certame
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDirectedPrint({ mode: 'section', key: 'documentos' })}
                  className="no-print inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir Matriz
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[10.5px] font-bold uppercase text-[#46584A]">
                      <th className="p-2.5">Documento / Formulário</th>
                      <th className="p-2.5 text-center">Produzido</th>
                      <th className="p-2.5 text-center">Conferido</th>
                      <th className="p-2.5 text-center">Assinado</th>
                      <th className="p-2.5 text-center">Digitalizado</th>
                      <th className="p-2.5 text-center">SEI</th>
                      <th className="p-2.5 text-center">Caixa-Arquivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF2E8]">
                    {certame.matrizDocs.map((doc, idx) => {
                      const toggleCol = (col: keyof Omit<DocumentoMatrizStatus, 'nome'>) => {
                        const next = certame.matrizDocs.map((d, i) =>
                          i === idx ? { ...d, [col]: !d[col] } : d
                        );
                        onUpdateCertame(certame.params.certameId, { ...certame, matrizDocs: next });
                      };
                      return (
                        <tr key={doc.nome} className="hover:bg-[#F5F8F3]">
                          <td className="p-2.5 font-medium text-[#0C1A10]">{doc.nome}</td>
                          {(['produzido', 'conferido', 'assinado', 'digitalizado', 'sei', 'caixa'] as const).map(
                            (col) => (
                              <td key={col} className="p-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={doc[col]}
                                  onChange={() => toggleCol(col)}
                                />
                              </td>
                            )
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 13. CALCULADORA & CANDIDATOS + VALIDAÇÃO BAREMA */}
          {isPrintVisible('candidatos') && (
            <section className="space-y-5">
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                  <div>
                    <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                      Mapa de Candidatos e Calculadora Média Final
                    </h3>
                    <p className="text-xs text-[#6B7A6E]">
                      Média ponderada — Escrita ({certame.params.pesoEscrita}) · Didática ({certame.params.pesoDidatica}) · Títulos ({certame.params.pesoTitulos}) (habilitação ≥ 7,00)
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    <input
                      type="text"
                      value={newCandName}
                      onChange={(e) => setNewCandName(e.target.value)}
                      placeholder="Nome completo do(a) candidato(a)"
                      className="w-56 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nome = newCandName.trim() || `Candidato(a) ${certame.candidates.length + 1}`;
                        onUpdateCertame(certame.params.certameId, {
                          ...certame,
                          candidates: [
                            ...certame.candidates,
                            { name: nome, presence: 'Presente', esc: 0, did: 0, tit: 0 },
                          ],
                          barema: [...certame.barema, { g1: 0, g2: 0, g3: 0, g4: 0 }],
                        });
                        setNewCandName('');
                        notify('Candidato adicionado.');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Adicionar Candidato
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[10.5px] font-bold uppercase text-[#46584A]">
                        <th className="p-2.5">Nome do Candidato</th>
                        <th className="p-2.5 text-center">Presença</th>
                        <th className="p-2.5 text-center">Escrita</th>
                        <th className="p-2.5 text-center">Didática</th>
                        <th className="p-2.5 text-center">Títulos</th>
                        <th className="p-2.5 text-center">Média Final</th>
                        <th className="p-2.5 text-center">Situação</th>
                        <th className="p-2.5 text-center no-print">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2E8]">
                      {certame.candidates.map((cand, idx) => {
                        const { media, habilitado } = calcularMediaFinal(cand, certame.params);
                        const updateCand = (patch: Partial<ConcursoCandidato>) => {
                          const next = certame.candidates.map((c, i) => (i === idx ? { ...c, ...patch } : c));
                          onUpdateCertame(certame.params.certameId, { ...certame, candidates: next });
                        };
                        return (
                          <tr key={idx} className="hover:bg-[#F5F8F3]">
                            <td className="p-2.5">
                              <input
                                type="text"
                                value={cand.name}
                                onChange={(e) => updateCand({ name: e.target.value })}
                                className="w-full min-w-[180px] rounded border border-transparent bg-transparent px-1.5 py-1 font-medium text-[#0C1A10] focus:border-[#D9E3D3] focus:bg-[#FFFFFF]"
                              />
                            </td>
                            <td className="p-2.5 text-center">
                              <select
                                value={cand.presence}
                                onChange={(e) =>
                                  updateCand({ presence: e.target.value as 'Presente' | 'Ausente' })
                                }
                                className="rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                              >
                                <option value="Presente">Presente</option>
                                <option value="Ausente">Ausente</option>
                              </select>
                            </td>
                            <td className="p-2.5 text-center">
                              <input
                                type="number"
                                step="0.25"
                                min={0}
                                max={10}
                                value={cand.esc}
                                onChange={(e) => updateCand({ esc: parseBR(e.target.value) })}
                                className="w-16 rounded border border-[#D9E3D3] px-1.5 py-1 text-center font-mono-tab"
                              />
                            </td>
                            <td className="p-2.5 text-center">
                              <input
                                type="number"
                                step="0.25"
                                min={0}
                                max={10}
                                value={cand.did}
                                onChange={(e) => updateCand({ did: parseBR(e.target.value) })}
                                className="w-16 rounded border border-[#D9E3D3] px-1.5 py-1 text-center font-mono-tab"
                              />
                            </td>
                            <td className="p-2.5 text-center">
                              <input
                                type="number"
                                step="0.5"
                                min={0}
                                value={cand.tit}
                                onChange={(e) => updateCand({ tit: parseBR(e.target.value) })}
                                className="w-16 rounded border border-[#D9E3D3] px-1.5 py-1 text-center font-mono-tab"
                              />
                            </td>
                            <td className="p-2.5 text-center bg-[#FBEFC9]/60 font-mono-tab font-bold text-[#173A2A]">
                              {cand.presence === 'Ausente' ? '—' : fmtBR(media)}
                            </td>
                            <td className="p-2.5 text-center">
                              {cand.presence === 'Ausente' ? (
                                <span className="rounded bg-[#FBEFC9] px-2 py-0.5 text-[11px] font-semibold text-[#8A6508]">
                                  Ausente
                                </span>
                              ) : habilitado ? (
                                <span className="rounded bg-[#DCEFE2] px-2 py-0.5 text-[11px] font-semibold text-[#173A2A]">
                                  Habilitado
                                </span>
                              ) : (
                                <span className="rounded bg-[#F7E0E0] px-2 py-0.5 text-[11px] font-semibold text-[#B03A3A]">
                                  Não Habilitado
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-center no-print">
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirmDialog(
                                    'Remover Candidato',
                                    `Remover "${cand.name}" deste certame?`,
                                    true
                                  );
                                  if (!ok) return;
                                  onUpdateCertame(certame.params.certameId, {
                                    ...certame,
                                    candidates: certame.candidates.filter((_, i) => i !== idx),
                                    barema: certame.barema.filter((_, i) => i !== idx),
                                  });
                                }}
                                className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {certame.candidates.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-xs text-[#6B7A6E]">
                            Nenhum candidato cadastrado. Clique em "Adicionar Candidato".
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Validação Cruzada do Barema */}
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                  <div>
                    <h4 className="font-serif-title text-sm font-semibold text-[#0C1A10]">
                      Validação Cruzada do Barema — Comprovantes por Grupo
                    </h4>
                    <p className="text-xs text-[#6B7A6E]">
                      Marque quantos comprovantes cada candidato apresentou em cada Grupo (I–IV)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleValidateBarema}
                    className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Validar Barema
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[10.5px] font-bold uppercase text-[#46584A]">
                        <th className="p-2.5">Candidato</th>
                        <th className="p-2.5 text-center">Compr. Gr. I</th>
                        <th className="p-2.5 text-center">Compr. Gr. II</th>
                        <th className="p-2.5 text-center">Compr. Gr. III</th>
                        <th className="p-2.5 text-center">Compr. Gr. IV</th>
                        <th className="p-2.5 text-center">Nota Máx. Permitida</th>
                        <th className="p-2.5 text-center">Nota Lançada</th>
                        <th className="p-2.5 text-center">Alerta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECF2E8]">
                      {certame.candidates.map((cand, idx) => {
                        const b = certame.barema[idx] || { g1: 0, g2: 0, g3: 0, g4: 0 };
                        const check = validarBaremaCandidato(cand, b, certame.params);
                        const updateBar = (patch: Partial<BaremaComprovantes>) => {
                          const next = certame.candidates.map((_, i) =>
                            i === idx ? { ...b, ...patch } : certame.barema[i] || { g1: 0, g2: 0, g3: 0, g4: 0 }
                          );
                          onUpdateCertame(certame.params.certameId, { ...certame, barema: next });
                        };
                        return (
                          <tr key={idx} className="hover:bg-[#F5F8F3]">
                            <td className="p-2.5 font-semibold text-[#0C1A10]">{cand.name}</td>
                            {(['g1', 'g2', 'g3', 'g4'] as const).map((gk) => (
                              <td key={gk} className="p-2.5 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  value={b[gk]}
                                  onChange={(e) => updateBar({ [gk]: parseInt(e.target.value, 10) || 0 })}
                                  className="w-14 rounded border border-[#D9E3D3] px-1.5 py-1 text-center font-mono-tab"
                                />
                              </td>
                            ))}
                            <td className="p-2.5 text-center font-mono-tab font-bold">
                              {fmtBR(check.maxPermitido)}
                            </td>
                            <td className="p-2.5 text-center font-mono-tab">{fmtBR(check.nota)}</td>
                            <td className="p-2.5 text-center">
                              <span
                                className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                                  check.excedeu
                                    ? 'bg-[#F7E0E0] text-[#B03A3A]'
                                    : 'bg-[#DCEFE2] text-[#173A2A]'
                                }`}
                              >
                                {check.excedeu ? 'Nota acima do permitido' : 'OK'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {certame.candidates.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-6 text-center text-xs text-[#6B7A6E]">
                            Cadastre candidatos na tabela acima.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* 14. FICHA DE OCORRÊNCIAS */}
          {isPrintVisible('ocorrencias') && (
            <section className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] pb-3">
                <div>
                  <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                    Ficha e Registro de Ocorrências
                  </h3>
                  <p className="text-xs text-[#6B7A6E]">
                    Registro cronológico de incidentes e providências adotadas
                  </p>
                </div>
                <label className="flex items-center gap-2 rounded-lg border border-[#E6CE8A] bg-[#FBEFC9] px-3 py-1.5 text-xs font-semibold text-[#173A2A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={certame.noOccurrences}
                    onChange={(e) =>
                      onUpdateCertame(certame.params.certameId, {
                        ...certame,
                        noOccurrences: e.target.checked,
                      })
                    }
                  />
                  Declarar expressamente: "Não houve qualquer ocorrência registrada neste certame"
                </label>
              </div>

              {certame.noOccurrences ? (
                <div className="rounded-lg border border-[#B9C7B2] bg-[#DCEFE2] p-4 text-sm text-[#173A2A]">
                  <strong>Declaração ativa:</strong> Não houve qualquer ocorrência registrada neste certame.
                </div>
              ) : (
                <>
                  <div className="no-print grid grid-cols-1 gap-3 rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 md:grid-cols-4">
                    <input
                      type="date"
                      value={occData}
                      onChange={(e) => setOccData(e.target.value)}
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                    />
                    <select
                      value={occEtapa}
                      onChange={(e) => setOccEtapa(e.target.value)}
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                    >
                      <option>Prova Escrita</option>
                      <option>Prova Didática</option>
                      <option>Prova de Títulos</option>
                      <option>Geral / Outra</option>
                    </select>
                    <input
                      type="text"
                      value={occCand}
                      onChange={(e) => setOccCand(e.target.value)}
                      placeholder="Candidato / Envolvido"
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={occProv}
                      onChange={(e) => setOccProv(e.target.value)}
                      placeholder="Providência adotada"
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={occText}
                      onChange={(e) => setOccText(e.target.value)}
                      placeholder="Descrição objetiva do fato..."
                      className="md:col-span-3 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!occText.trim()) {
                          notify('Descreva a ocorrência antes de registrar.', 'warn');
                          return;
                        }
                        const nextOcc: ConcursoOcorrencia = {
                          data: occData,
                          etapa: occEtapa,
                          cand: occCand.trim() || 'Geral',
                          text: occText.trim(),
                          prov: occProv.trim(),
                        };
                        onUpdateCertame(certame.params.certameId, {
                          ...certame,
                          occurrences: [nextOcc, ...certame.occurrences],
                        });
                        setOccText('');
                        setOccProv('');
                        setOccCand('');
                        notify('Ocorrência registrada.');
                      }}
                      className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white"
                    >
                      + Registrar Ocorrência na Ata
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {certame.occurrences.map((occ, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-[#E6CE8A] bg-[#FBEFC9]/55 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="text-[#8A6508]">
                            Ocorrência #{i + 1} · {occ.etapa} — Envolvido: {occ.cand}
                          </strong>
                          <span className="font-mono-tab text-[#6B7A6E]">{occ.data}</span>
                        </div>
                        <p className="mt-1 text-[#0C1A10]">{occ.text}</p>
                        {occ.prov && (
                          <p className="mt-1 text-[#46584A]">
                            <strong>Providência:</strong> {occ.prov}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmDialog('Remover Ocorrência', 'Remover este registro?', true);
                            if (!ok) return;
                            onUpdateCertame(certame.params.certameId, {
                              ...certame,
                              occurrences: certame.occurrences.filter((_, idx) => idx !== i),
                            });
                          }}
                          className="no-print mt-2 text-[11px] font-semibold text-[#B03A3A] hover:underline"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                    {certame.occurrences.length === 0 && (
                      <p className="py-4 text-center text-xs text-[#6B7A6E]">
                        Nenhuma ocorrência registrada até o momento.
                      </p>
                    )}
                  </div>
                </>
              )}
            </section>
          )}

          {/* 15. CHECKLISTS UNIFICADOS */}
          {isPrintVisible('consolidados') && (
            <section className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3.5">
                <div>
                  <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                    Visão Global de Checklists Consolidados
                  </h3>
                  <p className="text-xs text-[#6B7A6E]">
                    Todas as etapas do certame em uma única leitura
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print">
                  <label className="flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showOnlyPendingConsolidado}
                      onChange={(e) => setShowOnlyPendingConsolidado(e.target.checked)}
                    />
                    Mostrar apenas pendentes
                  </label>
                  <button
                    type="button"
                    onClick={() => triggerDirectedPrint({ mode: 'section', key: 'consolidados' })}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir Consolidado
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[#ECF2E8] p-5">
                {certame.phases.map((ph, pIdx) => {
                  const list = ph.items.filter(
                    (it) =>
                      (roleFilter === 'Todos' || it.role === roleFilter) &&
                      (!showOnlyPendingConsolidado || !it.done)
                  );
                  return (
                    <div key={ph.key} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <h4 className="font-serif-title text-sm font-semibold text-[#173A2A]">
                        {interpolate(ph.title, certame.params)}
                      </h4>
                      {ph.waived ? (
                        <p className="rounded border border-[#B9C7B2] bg-[#DCEFE2] px-3 py-1.5 text-xs text-[#173A2A]">
                          Registrado: não houve pedidos de vista ou recurso neste certame.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {list.map((it) => (
                            <li key={it.id} className="flex items-start gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={it.done}
                                onChange={(e) => {
                                  const nextPhases = certame.phases.map((p2, idx2) =>
                                    idx2 === pIdx
                                      ? {
                                          ...p2,
                                          items: p2.items.map((x) =>
                                            x.id === it.id
                                              ? {
                                                  ...x,
                                                  done: e.target.checked,
                                                  date: e.target.checked
                                                    ? x.date || new Date().toISOString().slice(0, 10)
                                                    : '',
                                                }
                                              : x
                                          ),
                                        }
                                      : p2
                                  );
                                  onUpdateCertame(certame.params.certameId, {
                                    ...certame,
                                    phases: nextPhases,
                                  });
                                }}
                                className="mt-0.5"
                              />
                              <span className="font-bold uppercase text-[#6B7A6E]">[{it.role}]</span>
                              <span className={it.done ? 'line-through text-[#6B7A6E]' : 'text-[#0C1A10]'}>
                                {interpolate(it.text, certame.params)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* MODAL DRIVE */}
      <AnimatePresence>
        {driveModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDriveModal(null);
            }}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A10]/45 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D9E3D3] bg-[#FFFFFF] shadow-lg"
            >
              <div className="border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-4">
                <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                  Estrutura de Pastas Preparada
                </h3>
                <p className="text-xs text-[#6B7A6E]">Repositório Google Drive — CONCURSOS E SELEÇÕES</p>
              </div>
              <div className="space-y-3 p-5 text-xs text-[#1B2A1E]">
                <p>
                  A estrutura completa de pastas do certame (8 módulos + Documentos + Vistas + Atas em
                  PDF + Backups) está vinculada a:
                </p>
                <div className="space-y-1 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-3 font-mono-tab">
                  <div>
                    <strong>Pasta:</strong> {driveModal.nome}
                  </div>
                  <div className="truncate text-[#2F6B4F]">{driveModal.url}</div>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setDriveModal(null)}
                  className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium"
                >
                  Fechar
                </button>
                <a
                  href={sanitizeExternalUrl(driveModal.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir no Drive
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL IMPRESSÃO DIRECIONADA */}
      <AnimatePresence>
        {printModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPrintModalOpen(false);
            }}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A10]/45 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D9E3D3] bg-[#FFFFFF] shadow-lg"
            >
              <div className="border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-4">
                <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                  Impressão Direcionada
                </h3>
                <p className="text-xs text-[#6B7A6E]">Escolha um recorte específico do manual</p>
              </div>
              <div className="space-y-3 p-5 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#46584A]">Modo de impressão</label>
                  <select
                    value={printMode}
                    onChange={(e) => setPrintMode(e.target.value as 'all' | 'section' | 'role')}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-xs"
                  >
                    <option value="all">Manual completo (todas as seções)</option>
                    <option value="section">Apenas uma aba ou seção</option>
                    <option value="role">Apenas tarefas de um responsável</option>
                  </select>
                </div>
                {printMode === 'section' && (
                  <div>
                    <label className="mb-1 block font-semibold text-[#46584A]">Aba ou seção</label>
                    <select
                      value={printModuleKey}
                      onChange={(e) => setPrintModuleKey(e.target.value as ConcSectionId)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-xs"
                    >
                      {navGroups.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {printMode === 'role' && (
                  <div>
                    <label className="mb-1 block font-semibold text-[#46584A]">Responsável</label>
                    <select
                      value={printRoleKey}
                      onChange={(e) => setPrintRoleKey(e.target.value as RoleConcurso)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-xs"
                    >
                      <option value="Chefia">Chefia do Departamento</option>
                      <option value="Secretaria">Secretaria do Certame</option>
                      <option value="Banca">Banca Examinadora</option>
                      <option value="Fiscal">Fiscal de Prova</option>
                    </select>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(false)}
                  className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (printMode === 'all') triggerDirectedPrint({ mode: 'all' });
                    else if (printMode === 'section')
                      triggerDirectedPrint({ mode: 'section', key: printModuleKey });
                    else triggerDirectedPrint({ mode: 'role', role: printRoleKey });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir agora
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL CHANGELOG */}
      <AnimatePresence>
        {changelogOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setChangelogOpen(false);
            }}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A10]/45 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#D9E3D3] bg-[#FFFFFF] shadow-lg"
            >
              <div className="border-b border-[#ECF2E8] bg-[#F5F8F3] px-5 py-4">
                <h3 className="font-serif-title text-base font-semibold text-[#0C1A10]">
                  Histórico de Versões — Concursos SSN
                </h3>
              </div>
              <ul className="space-y-3 divide-y divide-[#ECF2E8] p-5 text-xs">
                {CHANGELOG_ITEMS.map((c) => (
                  <li key={c.versao} className="pt-2.5 first:pt-0">
                    <div className="font-mono-tab font-bold text-[#173A2A]">{c.versao}</div>
                    <p className="mt-0.5 text-[#46584A]">{c.texto}</p>
                  </li>
                ))}
              </ul>
              <div className="flex justify-end border-t border-[#ECF2E8] bg-[#F5F8F3] px-5 py-3">
                <button
                  type="button"
                  onClick={() => setChangelogOpen(false)}
                  className="rounded-lg bg-[#1B4332] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
