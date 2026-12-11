import React, { useMemo } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckSquare,
  Database,
  FileCheck2,
  FileText,
  GitCompare,
  GraduationCap,
  Package,
  Printer,
  ScrollText,
} from 'lucide-react';
import type { DtsRecord, ModuleId, OperacionalStore, PlenariaReuniao } from '../../types/ssn';
import { TIPOS_GEDOC } from '../../data/seedData';
import { cruzarDadosDepartamento, formatDataBR } from '../../utils/ssnRules';
import { CopyButton } from '../ui/CopyButton';

interface DashboardModuleProps {
  store: OperacionalStore;
  onNavigate: (module: ModuleId) => void;
  onOpenDtsInGedoc: (dts: DtsRecord) => void;
  onOpenPlenariaInGedoc: (
    plenaria: PlenariaReuniao,
    tipoDoc: 'pauta_plenaria' | 'convocacao' | 'lista_plenaria' | 'ata'
  ) => void;
  onOpenConcursoInGedoc: (
    certameId: string,
    tipo: 'dts' | 'lista_presenca' | 'lista_notas' | 'ata'
  ) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  store,
  onNavigate,
  onOpenDtsInGedoc,
  onOpenPlenariaInGedoc,
  onOpenConcursoInGedoc,
}) => {
  const { docentesCarga, processosRelacionados, resumo } = useMemo(
    () => cruzarDadosDepartamento(store),
    [store]
  );

  const activeCertame = store.certames[store.activeCertameId] || Object.values(store.certames)[0];
  const certameTasks = activeCertame
    ? activeCertame.phases.flatMap((ph) => (ph.waived ? [] : ph.items))
    : [];
  const certameDone = certameTasks.filter((t) => t.done).length;
  const certamePct = certameTasks.length ? Math.round((certameDone / certameTasks.length) * 100) : 0;

  const proximaPlenaria = useMemo(
    () => [...store.plenarias].sort((a, b) => b.data.localeCompare(a.data))[0],
    [store.plenarias]
  );

  const ultimaDtsPendente =
    store.dtsList.find((d) => d.controle === 'ENVIADA' || d.controle === 'EM CONSTRUÇÃO') ||
    store.dtsList[0];

  // Live SVG chart data (100% derived from real store state)
  const topDocentes = useMemo(() => docentesCarga.slice(0, 6), [docentesCarga]);
  const maxComissoes = useMemo(
    () => Math.max(1, ...topDocentes.map((d) => d.totalComissoes)),
    [topDocentes]
  );

  const dtsStatusCounts = useMemo(() => {
    const publicadas = store.dtsList.filter((d) => d.controle === 'PUBLICADA').length;
    const enviadas = store.dtsList.filter((d) => d.controle === 'ENVIADA').length;
    const emConstrucao = store.dtsList.filter((d) => d.controle === 'EM CONSTRUÇÃO').length;
    const total = publicadas + enviadas + emConstrucao;
    return { publicadas, enviadas, emConstrucao, total };
  }, [store.dtsList]);

  // SVG Donut geometry for DTS breakdown
  const ringRadius = 40;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringSegments = useMemo(() => {
    const t = dtsStatusCounts.total || 1;
    const lenPub = (dtsStatusCounts.publicadas / t) * ringCirc;
    const lenEnv = (dtsStatusCounts.enviadas / t) * ringCirc;
    const lenConst = (dtsStatusCounts.emConstrucao / t) * ringCirc;
    return {
      lenPub,
      lenEnv,
      lenConst,
      offEnv: -lenPub,
      offConst: -(lenPub + lenEnv),
    };
  }, [dtsStatusCounts, ringCirc]);

  // Small SVG ring geometry for Certame focus card
  const certRadius = 26;
  const certCirc = 2 * Math.PI * certRadius;
  const certDash = (certamePct / 100) * certCirc;

  return (
    <div className="space-y-6">
      {/* Row 1: Bento Overview Welcome Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-6 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2F6B4F]">
            {store.unidade.sigla}/{store.unidade.supSigla}/UFF · Gestão Operacional Unificada
          </p>
          <h2 className="mt-1 font-serif-title text-2xl font-semibold text-[#0C1A10]">
            Painel Integrado de Gestão Operacional
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#46584A]">
            Centralize Determinações de Serviço, documentos oficiais Manual UFF / IN 26/2022,
            Plenárias departamentais, Concursos docentes e Inventário patrimonial em fluxos
            interdependentes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('relatorios')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#B9C7B2] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
          >
            <GitCompare className="h-4 w-4 text-[#2F6B4F]" />
            Cruzamento de Processos
          </button>
          <button
            type="button"
            onClick={() => onNavigate('planilhas')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
          >
            <Database className="h-4 w-4" />
            Planilhas & Bases ({store.planilhas.length})
          </button>
        </div>
      </div>

      {/* Row 2: 5-Card Bento KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => onNavigate('dts')}
          className="ssn-hover-card flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
              DTSs & Comissões
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF3EE] text-[#1B4332]">
              <ScrollText className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono-tab text-3xl font-semibold text-[#0C1A10]">{resumo.totalDts}</div>
            <p className="mt-1 text-xs text-[#6B7A6E]">
              {resumo.dtsPendentesPublicacao > 0
                ? `${resumo.dtsPendentesPublicacao} aguardando publicação`
                : 'Todas publicadas no BS'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('gedoc')}
          className="ssn-hover-card flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
              GEDOC Oficial
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF3EE] text-[#1B4332]">
              <FileText className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono-tab text-3xl font-semibold text-[#0C1A10]">{resumo.totalGedoc}</div>
            <p className="mt-1 text-xs text-[#6B7A6E]">
              {TIPOS_GEDOC.length} espécies · Manual UFF
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('plenarias')}
          className="ssn-hover-card flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
              Plenárias SSN
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF3EE] text-[#1B4332]">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono-tab text-3xl font-semibold text-[#0C1A10]">
              {resumo.totalPlenarias}
            </div>
            <p className="mt-1 text-xs text-[#6B7A6E]">
              {proximaPlenaria
                ? `Sessão: ${formatDataBR(proximaPlenaria.data)}`
                : 'Nenhuma reunião registrada'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('concursos')}
          className="ssn-hover-card flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
              Concursos & Seleções
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FBF1D4] text-[#8A6508]">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono-tab text-3xl font-semibold text-[#0C1A10]">{certamePct}%</div>
            <p className="mt-1 text-xs text-[#6B7A6E]">
              {resumo.totalCertames} certame(s) · {certameDone}/{certameTasks.length} etapas
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('patrimonio')}
          className="ssn-hover-card flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
              Patrimônio & Compras
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF3EE] text-[#1B4332]">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3">
            <div className="font-mono-tab text-3xl font-semibold text-[#0C1A10]">
              {store.patrimonio.length}
            </div>
            <p className="mt-1 text-xs text-[#6B7A6E]">
              {resumo.bensAtencaoOuQuebrado} reparo/inut. · {resumo.comprasPendentes} compras
              pendentes
            </p>
          </div>
        </button>
      </div>

      {/* Row 3: Mockup-Inspired Analytics & Dark Forest Focus Panel (100% Real Store Data) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* SVG Bar Chart: Carga Real de Comissões por Docente */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Comissões por Docente
              </h3>
              <p className="text-xs text-[#6B7A6E]">
                Top {topDocentes.length} participações ativas · destaque para presidências
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="shrink-0 whitespace-nowrap rounded-lg border border-[#D7E2D4] bg-[#F4F7F4] px-2.5 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#DCEFE2]"
            >
              Detalhar
            </button>
          </div>

          {topDocentes.some((d) => d.totalComissoes > 0) ? (
            <div className="mt-4">
              <svg
                viewBox="0 0 380 175"
                className="h-44 w-full select-none"
                role="img"
                aria-label="Gráfico de barras de comissões por docente"
              >
                <defs>
                  <pattern
                    id="ssn-bar-hatch"
                    width="6"
                    height="6"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="6" height="6" fill="#2F6B4F" fillOpacity="0.72" />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#1B4332" strokeWidth="1.5" strokeOpacity="0.25" />
                  </pattern>
                </defs>

                {[30, 65, 100, 135].map((yLine) => (
                  <line
                    key={yLine}
                    x1="12"
                    y1={yLine}
                    x2="368"
                    y2={yLine}
                    stroke="#E4ECE1"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                ))}

                {topDocentes.map((doc, idx) => {
                  const slotW = 58;
                  const x = 18 + idx * slotW;
                  const barW = 34;
                  const maxH = 102;
                  const h = Math.max(8, Math.round((doc.totalComissoes / maxComissoes) * maxH));
                  const y = 135 - h;
                  const isTop = idx === 0 && doc.totalComissoes > 0;
                  const shortLabel = doc.nome.split(' ')[0].slice(0, 8);

                  return (
                    <g key={doc.siape || doc.nome}>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={h}
                        rx="8"
                        fill={isTop ? '#1B4332' : 'url(#ssn-bar-hatch)'}
                      />
                      {doc.comoPresidente > 0 && (
                        <circle
                          cx={x + barW / 2}
                          cy={Math.max(12, y - 8)}
                          r="3.5"
                          fill="#D4A017"
                        />
                      )}
                      <text
                        x={x + barW / 2}
                        y={y + 15 <= 128 ? y + 15 : y - 4}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={y + 15 <= 128 ? '#FFFFFF' : '#0C1A10'}
                      >
                        {doc.totalComissoes}
                      </text>
                      <text
                        x={x + barW / 2}
                        y="156"
                        textAnchor="middle"
                        fontSize="10"
                        fill="#46584A"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="mt-1 flex items-center justify-between text-[11px] text-[#6B7A6E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#1B4332]" />
                  Maior carga
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#D4A017]" />
                  Com presidência
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex h-44 items-center justify-center rounded-xl bg-[#F4F7F4] p-4 text-center text-xs text-[#6B7A6E]">
              Cadastre DTSs com membros para visualizar a distribuição docente.
            </div>
          )}
        </div>

        {/* SVG Donut Card: Situação das Determinações de Serviço */}
        <div className="lg:col-span-3 flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div>
            <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
              Situação das DTSs
            </h3>
            <p className="text-xs text-[#6B7A6E]">Status editorial e Boletim de Serviço</p>
          </div>

          <div className="my-3 flex items-center justify-center">
            <svg viewBox="0 0 110 110" className="h-32 w-32" role="img" aria-label="Distribuição de status das DTSs">
              <circle
                cx="55"
                cy="55"
                r={ringRadius}
                fill="none"
                stroke="#ECF2E8"
                strokeWidth="14"
              />
              {dtsStatusCounts.total > 0 && (
                <g transform="rotate(-90 55 55)">
                  {ringSegments.lenPub > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={ringRadius}
                      fill="none"
                      stroke="#2F6B4F"
                      strokeWidth="14"
                      strokeDasharray={`${ringSegments.lenPub} ${ringCirc}`}
                      strokeDashoffset={0}
                    />
                  )}
                  {ringSegments.lenEnv > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={ringRadius}
                      fill="none"
                      stroke="#D4A017"
                      strokeWidth="14"
                      strokeDasharray={`${ringSegments.lenEnv} ${ringCirc}`}
                      strokeDashoffset={ringSegments.offEnv}
                    />
                  )}
                  {ringSegments.lenConst > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={ringRadius}
                      fill="none"
                      stroke="#8AB398"
                      strokeWidth="14"
                      strokeDasharray={`${ringSegments.lenConst} ${ringCirc}`}
                      strokeDashoffset={ringSegments.offConst}
                    />
                  )}
                </g>
              )}
              <text
                x="55"
                y="53"
                textAnchor="middle"
                fontSize="20"
                fontWeight="700"
                fill="#0C1A10"
              >
                {dtsStatusCounts.total}
              </text>
              <text x="55" y="67" textAnchor="middle" fontSize="8.5" fill="#6B7A6E">
                ATOS
              </text>
            </svg>
          </div>

          <div className="space-y-1.5 border-t border-[#ECF2E8] pt-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#1B2A1E]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#2F6B4F]" />
                Publicadas
              </span>
              <span className="font-mono-tab font-semibold text-[#0C1A10]">
                {dtsStatusCounts.publicadas}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#1B2A1E]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D4A017]" />
                Enviadas
              </span>
              <span className="font-mono-tab font-semibold text-[#0C1A10]">
                {dtsStatusCounts.enviadas}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[#1B2A1E]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#8AB398]" />
                Em construção
              </span>
              <span className="font-mono-tab font-semibold text-[#0C1A10]">
                {dtsStatusCounts.emConstrucao}
              </span>
            </div>
          </div>
        </div>

        {/* Dark Forest Focus Panel: Certame Ativo + Próxima Plenária */}
        <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl bg-[#1B4332] p-5 text-[#F4F7F4]">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F5DF95]">
                  Foco do Departamento
                </div>
                <h3 className="mt-1 truncate font-serif-title text-lg font-semibold text-white">
                  {activeCertame ? activeCertame.params.edital : 'Nenhum certame ativo'}
                </h3>
                <p className="truncate text-xs text-[#DCEFE2]/80">
                  {activeCertame ? activeCertame.params.area : 'Cadastre ou selecione um concurso'}
                </p>
              </div>
              {activeCertame && (
                <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0" role="img" aria-label={`Progresso do certame ${certamePct}%`}>
                  <circle cx="32" cy="32" r={certRadius} fill="none" stroke="#153527" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r={certRadius}
                    fill="none"
                    stroke="#D4A017"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${certDash} ${certCirc}`}
                    transform="rotate(-90 32 32)"
                  />
                  <text
                    x="32"
                    y="36"
                    textAnchor="middle"
                    fontSize="12"
                    fontWeight="700"
                    fill="#FFFFFF"
                  >
                    {certamePct}%
                  </text>
                </svg>
              )}
            </div>

            <div className="rounded-xl bg-[#153527] p-3.5 text-xs">
              <div className="flex items-center justify-between text-[#DCEFE2]/80">
                <span>Próxima / Última Plenária</span>
                <span className="font-mono-tab font-semibold text-[#F5DF95]">
                  {proximaPlenaria ? formatDataBR(proximaPlenaria.data) : '—'}
                </span>
              </div>
              <div className="mt-1 font-medium text-white">
                {proximaPlenaria
                  ? `${proximaPlenaria.numero}ª Reunião ${proximaPlenaria.tipo} · ${proximaPlenaria.pontosPauta.length} ponto(s)`
                  : 'Nenhuma plenária registrada'}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#FFFFFF]/10 pt-4">
            {activeCertame && (
              <button
                type="button"
                onClick={() => onOpenConcursoInGedoc(activeCertame.params.certameId, 'lista_notas')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D4A017] px-3 py-1.5 text-xs font-bold text-[#173A2A] hover:bg-[#C19010]"
              >
                Lista de Notas
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            {proximaPlenaria && (
              <button
                type="button"
                onClick={() => onOpenPlenariaInGedoc(proximaPlenaria, 'pauta_plenaria')}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#DCEFE2]/25 bg-[#153527] px-3 py-1.5 text-xs font-semibold text-[#F4F7F4] hover:bg-[#2F6B4F]"
              >
                Pauta Nº {proximaPlenaria.numero}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 4: Interdependent Workflows Strip */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Fluxo 1: DTS -> GEDOC */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
              <FileCheck2 className="h-4 w-4" />
              Integração DTSs ↔ GEDOC
            </div>
            <h3 className="mt-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
              Pré-edição e Publicação sem Retrabalho
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#46584A]">
              Converta uma DTS em minuta oficial do Manual UFF para salvar no Drive ou registre
              uma nova DTS criada no GEDOC direto na fila de publicações.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ECF2E8] pt-3.5">
            {ultimaDtsPendente ? (
              <button
                type="button"
                onClick={() => onOpenDtsInGedoc(ultimaDtsPendente)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DCEFE2] px-3 py-1.5 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
              >
                Abrir {ultimaDtsPendente.dts.split(',')[0]} no GEDOC
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onNavigate('dts')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
            >
              Gerenciar DTSs
            </button>
          </div>
        </div>

        {/* Fluxo 2: Plenárias -> GEDOC */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
              <Building2 className="h-4 w-4" />
              Integração Plenárias ↔ GEDOC
            </div>
            <h3 className="mt-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
              Pauta, Convocação, Lista e Ata Conectadas
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#46584A]">
              Gere a Pauta da Plenária como documento separado, convoque o colegiado, emita a
              Lista de Assinatura apenas com docentes ou redija a Ata oficial.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ECF2E8] pt-3.5">
            {proximaPlenaria ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenPlenariaInGedoc(proximaPlenaria, 'pauta_plenaria')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DCEFE2] px-3 py-1.5 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
                >
                  Pauta Nº {proximaPlenaria.numero}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlenariaInGedoc(proximaPlenaria, 'lista_plenaria')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
                >
                  Lista Assinatura
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPlenariaInGedoc(proximaPlenaria, 'ata')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
                >
                  Ata
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('plenarias')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
              >
                Abrir Preparador de Plenárias
              </button>
            )}
          </div>
        </div>

        {/* Fluxo 3: Concursos -> GEDOC */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
              <CheckSquare className="h-4 w-4" />
              Integração Concursos ↔ GEDOC
            </div>
            <h3 className="mt-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
              Listas de Notas, Presença, Ata e DTS de Banca
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#46584A]">
              Puxe candidatos do certame ativo para a Lista de Notas, gere a Lista de Presença, a
              DTS da Banca Examinadora ou a Ata Final no GEDOC.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ECF2E8] pt-3.5">
            {activeCertame ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenConcursoInGedoc(activeCertame.params.certameId, 'lista_notas')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DCEFE2] px-3 py-1.5 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
                >
                  Lista de Notas
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenConcursoInGedoc(activeCertame.params.certameId, 'dts')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
                >
                  DTS da Banca
                </button>
                <button
                  type="button"
                  onClick={() => onOpenConcursoInGedoc(activeCertame.params.certameId, 'ata')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D7E2D4] px-3 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#F4F7F4]"
                >
                  Ata Final
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Row 5: Bottom Split (Tabela Docentes + Rastreabilidade Sem Card-in-Card) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Distribuição de Comissões por Docente
              </h3>
              <p className="text-xs text-[#6B7A6E]">
                Cruzamento automático entre DTSs registradas e listas de presença no GEDOC.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-[#2F6B4F] hover:underline"
            >
              Ver relatório completo
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D7E2D4] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                  <th className="py-2 pr-3">Docente</th>
                  <th className="py-2 px-2 text-right">Comissões</th>
                  <th className="py-2 px-2 text-right">Presid.</th>
                  <th className="py-2 pl-2 text-right">Pendentes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF2E8]">
                {docentesCarga.slice(0, 6).map((row) => (
                  <tr key={row.siape || row.nome} className="hover:bg-[#F4F7F4]">
                    <td className="py-2.5 pr-3 font-medium text-[#0C1A10]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{row.nome}</span>
                        {row.siape && (
                          <span className="inline-flex items-center gap-1 font-mono-tab text-[11px] text-[#6B7A6E]">
                            SIAPE {row.siape}
                            <CopyButton value={row.siape} title={`Copiar SIAPE de ${row.nome}`} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tab font-semibold text-[#1B4332]">
                      {row.totalComissoes}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tab text-[#46584A]">
                      {row.comoPresidente}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono-tab text-[#8A6508]">
                      {row.dtsEnviadas}
                    </td>
                  </tr>
                ))}
                {docentesCarga.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-[#6B7A6E]">
                      Nenhum docente cadastrado na base atual.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Rastreabilidade de Processos e Atos
              </h3>
              <p className="text-xs text-[#6B7A6E]">
                Panorama unificado dos fluxos ativos entre DTSs, Concursos, Plenárias e GEDOC.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('relatorios')}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#2F6B4F] hover:underline"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir A4
            </button>
          </div>
          <div className="divide-y divide-[#ECF2E8]">
            {processosRelacionados.slice(0, 5).map((p) => (
              <div
                key={p.idKey}
                className="flex flex-col justify-between gap-2 py-2.5 first:pt-1 last:pb-1 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                    <span>{p.origem}</span>
                    <span className="text-[#B9C7B2]">·</span>
                    <span className="truncate text-[#0C1A10]">{p.referencia}</span>
                  </div>
                  <p className="truncate text-xs text-[#46584A]">{p.assunto}</p>
                </div>
                <div className="shrink-0 text-right">
                  <span className="text-xs font-medium text-[#173A2A]">{p.status}</span>
                  {p.sei && (
                    <div className="mt-0.5 flex items-center justify-end gap-1 font-mono-tab text-[11px] text-[#6B7A6E]">
                      <span>SEI: {p.sei}</span>
                      <CopyButton value={p.sei} title="Copiar número SEI" />
                    </div>
                  )}
                </div>
              </div>
            ))}
            {processosRelacionados.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#D7E2D4] p-6 text-center text-xs text-[#6B7A6E]">
                <p>Base de processos limpa. Inicie cadastrando uma nova DTS ou documento oficial.</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('dts')}
                    className="rounded-xl bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                  >
                    + Nova DTS
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('gedoc')}
                    className="rounded-xl border border-[#D7E2D4] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                  >
                    Abrir GEDOC Oficial
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
