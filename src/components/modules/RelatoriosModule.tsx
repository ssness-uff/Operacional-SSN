import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  HelpCircle,
  Lightbulb,
  Printer,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { OperacionalStore, RelatorioOverrides } from '../../types/ssn';
import {
  AUDIT_FINDINGS,
  EVOLUTION_QUESTIONS,
  EVOLUTION_SUGGESTIONS,
} from '../../data/seedData';
import { cruzarDadosDepartamento } from '../../utils/ssnRules';
import { triggerBlobDownload } from '../../utils/zipExport';
import { CopyButton } from '../ui/CopyButton';
import { TimbreUffBrasao } from '../ui/TimbreUffBrasao';

interface RelatoriosModuleProps {
  store: OperacionalStore;
  onUpdateOverrides: (next: RelatorioOverrides) => void;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type RelSubTab = 'processos' | 'docentes' | 'impressao' | 'auditoria';

const DEFAULT_OVERRIDES: RelatorioOverrides = {
  processos: {},
  docentes: {},
  customTitulo: '',
  customNotas: '',
};

export const RelatoriosModule: React.FC<RelatoriosModuleProps> = ({
  store,
  onUpdateOverrides,
  notify,
}) => {
  const [subTab, setSubTab] = useState<RelSubTab>('processos');
  const [origemFiltro, setOrigemFiltro] = useState<
    'Todas' | 'DTS' | 'Concurso' | 'Plenária' | 'GEDOC'
  >('Todas');
  const [anoFiltro, setAnoFiltro] = useState<string>('Todos');
  const [mesFiltro, setMesFiltro] = useState<string>('Todos');
  const [editMode, setEditMode] = useState<boolean>(false);

  const overrides: RelatorioOverrides = store.relatorioOverrides || DEFAULT_OVERRIDES;

  const { docentesCarga, processosRelacionados, resumo } = useMemo(
    () => cruzarDadosDepartamento(store),
    [store]
  );

  // Merge inline manual edits saved in relatorioOverrides without mutating source modules
  const mergedProcessos = useMemo(
    () =>
      processosRelacionados.map((p) => {
        const ov = overrides.processos[p.idKey];
        if (!ov) return p;
        return {
          ...p,
          referencia: ov.referencia !== undefined ? ov.referencia : p.referencia,
          assunto: ov.assunto !== undefined ? ov.assunto : p.assunto,
          status: ov.status !== undefined ? ov.status : p.status,
          integracao: ov.integracao !== undefined ? ov.integracao : p.integracao,
        };
      }),
    [processosRelacionados, overrides.processos]
  );

  const mergedDocentes = useMemo(
    () =>
      docentesCarga.map((d) => {
        const key = d.siape || d.nome;
        const ov = overrides.docentes[key];
        if (!ov) return d;
        return {
          ...d,
          totalComissoes:
            ov.totalComissoes !== undefined ? ov.totalComissoes : d.totalComissoes,
          comoPresidente:
            ov.comoPresidente !== undefined ? ov.comoPresidente : d.comoPresidente,
          comoTitularOuMembro:
            ov.comoTitularOuMembro !== undefined
              ? ov.comoTitularOuMembro
              : d.comoTitularOuMembro,
          comoSuplente: ov.comoSuplente !== undefined ? ov.comoSuplente : d.comoSuplente,
          listasGedoc: ov.listasGedoc !== undefined ? ov.listasGedoc : d.listasGedoc,
        };
      }),
    [docentesCarga, overrides.docentes]
  );

  const anosDisponiveis = useMemo(() => {
    const s = new Set<string>();
    mergedProcessos.forEach((p) => {
      if (p.dataIso && p.dataIso.length >= 4) s.add(p.dataIso.slice(0, 4));
    });
    return Array.from(s).sort().reverse();
  }, [mergedProcessos]);

  const filteredProcessos = useMemo(
    () =>
      mergedProcessos.filter((p) => {
        if (origemFiltro !== 'Todas' && p.origem !== origemFiltro) return false;
        if (anoFiltro !== 'Todos' && (!p.dataIso || !p.dataIso.startsWith(anoFiltro))) return false;
        if (mesFiltro !== 'Todos' && (!p.dataIso || p.dataIso.slice(5, 7) !== mesFiltro))
          return false;
        return true;
      }),
    [mergedProcessos, origemFiltro, anoFiltro, mesFiltro]
  );

  // Esconder coluna SEI quando filtrado exclusivamente em DTS ou Plenária
  const showSeiColumn = origemFiltro !== 'DTS' && origemFiltro !== 'Plenária';

  const setProcessoOverride = (
    idKey: string,
    field: 'referencia' | 'assunto' | 'status' | 'integracao',
    val: string
  ) => {
    onUpdateOverrides({
      ...overrides,
      processos: {
        ...overrides.processos,
        [idKey]: {
          ...(overrides.processos[idKey] || {}),
          [field]: val,
        },
      },
    });
  };

  const setDocenteOverride = (
    docKey: string,
    field:
      | 'totalComissoes'
      | 'comoPresidente'
      | 'comoTitularOuMembro'
      | 'comoSuplente'
      | 'listasGedoc',
    val: number
  ) => {
    onUpdateOverrides({
      ...overrides,
      docentes: {
        ...overrides.docentes,
        [docKey]: {
          ...(overrides.docentes[docKey] || {}),
          [field]: val,
        },
      },
    });
  };

  const hasAnyOverride =
    Object.keys(overrides.processos).length > 0 ||
    Object.keys(overrides.docentes).length > 0 ||
    Boolean(overrides.customTitulo || overrides.customNotas);

  const exportCruzamentoCsv = () => {
    const header = showSeiColumn
      ? ['Origem', 'Referencia', 'Assunto', 'Processo SEI', 'Situacao', 'Integracao']
      : ['Origem', 'Referencia', 'Assunto', 'Situacao', 'Integracao'];
    const rows = filteredProcessos.map((p) =>
      showSeiColumn
        ? [p.origem, p.referencia, p.assunto, p.sei || '', p.status, p.integracao]
        : [p.origem, p.referencia, p.assunto, p.status, p.integracao]
    );
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `cruzamento_ssn_${new Date().toISOString().slice(0, 10)}.csv`);
    notify('Relatório cruzado exportado em CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Abas de Relatórios">
          {(
            [
              ['processos', 'Cruzamento de Processos'],
              ['docentes', 'Carga Docente & Comissões'],
              ['impressao', 'Relatório Oficial A4'],
              ['auditoria', 'Auditoria, Melhorias & Evolução'],
            ] as [RelSubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              onClick={() => setSubTab(id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                subTab === id
                  ? 'bg-[#1B4332] text-white'
                  : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E] hover:bg-[#ECF2E8]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(subTab === 'processos' || subTab === 'docentes' || subTab === 'impressao') && (
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                editMode
                  ? 'bg-[#FBEFC9] text-[#8A6508] border border-[#E6CE8A]'
                  : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E] hover:bg-[#ECF2E8]'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editMode ? 'Edição Manual Ativa' : 'Modo Edição Manual'}
            </button>
          )}
          {hasAnyOverride && (
            <button
              type="button"
              onClick={() => {
                onUpdateOverrides(DEFAULT_OVERRIDES);
                notify('Ajustes manuais do relatório restaurados para os dados originais.');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#B03A3A] hover:bg-[#F7E0E0]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar originais
            </button>
          )}
          <button
            type="button"
            onClick={exportCruzamentoCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir A4
          </button>
        </div>
      </div>

      {/* TAB 1: CRUZAMENTO DE PROCESSOS */}
      {subTab === 'processos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(['Todas', 'DTS', 'Concurso', 'Plenária', 'GEDOC'] as const).map((orig) => (
                <button
                  key={orig}
                  type="button"
                  onClick={() => setOrigemFiltro(orig)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    origemFiltro === orig
                      ? 'bg-[#2F6B4F] text-white'
                      : 'border border-[#D9E3D3] bg-[#FFFFFF] text-[#1B2A1E] hover:bg-[#ECF2E8]'
                  }`}
                >
                  {orig}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por ano"
                value={anoFiltro}
                onChange={(e) => setAnoFiltro(e.target.value)}
                className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="Todos">Todos os Anos</option>
                {anosDisponiveis.map((a) => (
                  <option key={a} value={a}>
                    Ano {a}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar por mês"
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
                className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="Todos">Todos os Meses</option>
                {[
                  ['01', 'Jan'],
                  ['02', 'Fev'],
                  ['03', 'Mar'],
                  ['04', 'Abr'],
                  ['05', 'Mai'],
                  ['06', 'Jun'],
                  ['07', 'Jul'],
                  ['08', 'Ago'],
                  ['09', 'Set'],
                  ['10', 'Out'],
                  ['11', 'Nov'],
                  ['12', 'Dez'],
                ].map(([m, nome]) => (
                  <option key={m} value={m}>
                    {nome}
                  </option>
                ))}
              </select>
              <span className="font-mono-tab text-xs text-[#46584A]">
                {filteredProcessos.length} registro(s)
              </span>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#D9E3D3] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                    <th className="px-4 py-3">Origem</th>
                    <th className="px-4 py-3">Referência / Ato</th>
                    <th className="px-4 py-3">Assunto / Objeto</th>
                    {showSeiColumn && <th className="px-4 py-3">Processo SEI</th>}
                    <th className="px-4 py-3">Situação</th>
                    <th className="px-4 py-3">Interdependência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF2E8]">
                  {filteredProcessos.map((p) => (
                    <tr key={p.idKey} className="hover:bg-[#F5F8F3]">
                      <td className="px-4 py-3 font-semibold text-[#1B4332]">{p.origem}</td>
                      <td className="px-4 py-3 font-medium text-[#0C1A10]">
                        {editMode ? (
                          <input
                            type="text"
                            value={p.referencia}
                            onChange={(e) => setProcessoOverride(p.idKey, 'referencia', e.target.value)}
                            className="w-full rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                          />
                        ) : (
                          p.referencia
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#46584A]">
                        {editMode ? (
                          <input
                            type="text"
                            value={p.assunto}
                            onChange={(e) => setProcessoOverride(p.idKey, 'assunto', e.target.value)}
                            className="w-full rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                          />
                        ) : (
                          p.assunto
                        )}
                      </td>
                      {showSeiColumn && (
                        <td className="px-4 py-3 font-mono-tab text-xs text-[#173A2A]">
                          {p.sei ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span>{p.sei}</span>
                              <CopyButton value={p.sei} title="Copiar número SEI" />
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs font-medium text-[#1B2A1E]">
                        {editMode ? (
                          <input
                            type="text"
                            value={p.status}
                            onChange={(e) => setProcessoOverride(p.idKey, 'status', e.target.value)}
                            className="w-full rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                          />
                        ) : (
                          p.status
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#2F6B4F]">
                        {editMode ? (
                          <input
                            type="text"
                            value={p.integracao}
                            onChange={(e) => setProcessoOverride(p.idKey, 'integracao', e.target.value)}
                            className="w-full rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                          />
                        ) : (
                          p.integracao
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredProcessos.length === 0 && (
                    <tr>
                      <td
                        colSpan={showSeiColumn ? 6 : 5}
                        className="px-4 py-10 text-center text-sm text-[#6B7A6E]"
                      >
                        <p>Nenhum processo encontrado para o filtro selecionado.</p>
                        {(origemFiltro !== 'Todas' || anoFiltro !== 'Todos' || mesFiltro !== 'Todos') && (
                          <button
                            type="button"
                            onClick={() => {
                              setOrigemFiltro('Todas');
                              setAnoFiltro('Todos');
                              setMesFiltro('Todos');
                            }}
                            className="mt-3 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
                          >
                            Restaurar filtros
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CARGA DOCENTE */}
      {subTab === 'docentes' && (
        <div className="overflow-hidden rounded-xl border border-[#D9E3D3] bg-[#FFFFFF]">
          <div className="border-b border-[#D9E3D3] px-5 py-4">
            <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
              Participação Docente em Comissões, Bancas e Listas GEDOC
            </h3>
            <p className="text-xs text-[#46584A]">
              Cruzamento automático entre a base de DTSs, papéis exercidos (Presidente, Membro,
              Suplente) e documentos gerados. Ative o Modo Edição Manual para ajustes no relatório.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                  <th className="px-4 py-3">Docente</th>
                  <th className="px-4 py-3">SIAPE</th>
                  <th className="px-4 py-3 text-right">Comissões</th>
                  <th className="px-4 py-3 text-right">Presidente</th>
                  <th className="px-4 py-3 text-right">Membro</th>
                  <th className="px-4 py-3 text-right">Suplente</th>
                  <th className="px-4 py-3 text-right">Listas GEDOC</th>
                  <th className="px-4 py-3">DTSs Envolvidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECF2E8]">
                {mergedDocentes.map((d) => {
                  const key = d.siape || d.nome;
                  return (
                    <tr key={key} className="hover:bg-[#F5F8F3]">
                      <td className="px-4 py-2.5 font-medium text-[#0C1A10]">{d.nome}</td>
                      <td className="px-4 py-2.5 font-mono-tab text-xs text-[#46584A]">{d.siape}</td>
                      <td className="px-4 py-2.5 text-right font-mono-tab font-semibold text-[#1B4332]">
                        {editMode ? (
                          <input
                            type="number"
                            min={0}
                            value={d.totalComissoes}
                            onChange={(e) =>
                              setDocenteOverride(
                                key,
                                'totalComissoes',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-14 rounded border border-[#D9E3D3] px-1 py-0.5 text-right text-xs"
                          />
                        ) : (
                          d.totalComissoes
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tab">
                        {editMode ? (
                          <input
                            type="number"
                            min={0}
                            value={d.comoPresidente}
                            onChange={(e) =>
                              setDocenteOverride(
                                key,
                                'comoPresidente',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-14 rounded border border-[#D9E3D3] px-1 py-0.5 text-right text-xs"
                          />
                        ) : (
                          d.comoPresidente
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tab">
                        {editMode ? (
                          <input
                            type="number"
                            min={0}
                            value={d.comoTitularOuMembro}
                            onChange={(e) =>
                              setDocenteOverride(
                                key,
                                'comoTitularOuMembro',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-14 rounded border border-[#D9E3D3] px-1 py-0.5 text-right text-xs"
                          />
                        ) : (
                          d.comoTitularOuMembro
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tab">
                        {editMode ? (
                          <input
                            type="number"
                            min={0}
                            value={d.comoSuplente}
                            onChange={(e) =>
                              setDocenteOverride(
                                key,
                                'comoSuplente',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-14 rounded border border-[#D9E3D3] px-1 py-0.5 text-right text-xs"
                          />
                        ) : (
                          d.comoSuplente
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-tab">
                        {editMode ? (
                          <input
                            type="number"
                            min={0}
                            value={d.listasGedoc}
                            onChange={(e) =>
                              setDocenteOverride(
                                key,
                                'listasGedoc',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-14 rounded border border-[#D9E3D3] px-1 py-0.5 text-right text-xs"
                          />
                        ) : (
                          d.listasGedoc
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[#46584A]">
                        {d.dtsRefs.length > 0
                          ? d.dtsRefs.map((r) => r.split(',')[0]).join(' · ')
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: RELATÓRIO OFICIAL A4 */}
      {subTab === 'impressao' && (
        <div className="space-y-4">
          {editMode && (
            <div className="no-print mx-auto max-w-[210mm] rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Título personalizado do Relatório
                </label>
                <input
                  type="text"
                  value={overrides.customTitulo || ''}
                  onChange={(e) =>
                    onUpdateOverrides({ ...overrides, customTitulo: e.target.value })
                  }
                  placeholder="Relatório Gerencial Cruzado — Operacional SSN"
                  className="w-full rounded border border-[#D9E3D3] px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Nota / Observação complementar no rodapé
                </label>
                <input
                  type="text"
                  value={overrides.customNotas || ''}
                  onChange={(e) =>
                    onUpdateOverrides({ ...overrides, customNotas: e.target.value })
                  }
                  placeholder="Observações gerenciais adicionais..."
                  className="w-full rounded border border-[#D9E3D3] px-3 py-1.5 text-xs"
                />
              </div>
            </div>
          )}

          <div className="a4-sheet mx-auto">
            <TimbreUffBrasao />
            <div className="border-b-2 border-[#0C1A10] pb-3 text-center">
              <h1 className="font-serif-title text-xl font-bold text-[#0C1A10]">
                {overrides.customTitulo || 'Relatório Gerencial Cruzado — Operacional SSN'}
              </h1>
              <div className="mt-0.5 text-xs text-[#46584A]">
                Emitido em {new Date().toLocaleDateString('pt-BR')} · Base: {resumo.totalDts}{' '}
                DTS(s), {resumo.totalGedoc} doc(s) GEDOC, {resumo.totalPlenarias} plenária(s),{' '}
                {resumo.totalCertames} certame(s)
              </div>
            </div>

            <h2 className="mt-4 font-serif-title text-sm font-bold uppercase text-[#0C1A10]">
              1. Quadro Consolidado de Processos e Atos
            </h2>
            <table className="a4-table mt-2">
              <thead>
                <tr>
                  <th style={{ width: '12%' }}>Origem</th>
                  <th style={{ width: '25%' }}>Referência</th>
                  <th style={{ width: showSeiColumn ? '29%' : '45%' }}>Assunto</th>
                  {showSeiColumn && <th style={{ width: '16%' }}>SEI</th>}
                  <th style={{ width: '18%' }}>Situação</th>
                </tr>
              </thead>
              <tbody>
                {filteredProcessos.map((p) => (
                  <tr key={p.idKey}>
                    <td className="font-semibold">{p.origem}</td>
                    <td>{p.referencia}</td>
                    <td>{p.assunto}</td>
                    {showSeiColumn && (
                      <td className="font-mono-tab text-[8.5pt]">{p.sei || '—'}</td>
                    )}
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={showSeiColumn ? 4 : 3}>TOTAL DE PROCESSOS E ATOS RELACIONADOS</td>
                  <td className="text-right">{filteredProcessos.length}</td>
                </tr>
              </tfoot>
            </table>

            <h2 className="mt-5 font-serif-title text-sm font-bold uppercase text-[#0C1A10]">
              2. Distribuição de Encargos em Comissões por Docente
            </h2>
            <table className="a4-table mt-2">
              <thead>
                <tr>
                  <th>Docente</th>
                  <th style={{ width: '14%' }}>SIAPE</th>
                  <th style={{ width: '13%' }}>Comissões</th>
                  <th style={{ width: '13%' }}>Presidência</th>
                  <th style={{ width: '13%' }}>Pendentes</th>
                </tr>
              </thead>
              <tbody>
                {mergedDocentes.map((d) => (
                  <tr key={d.siape || d.nome}>
                    <td>{d.nome}</td>
                    <td className="text-center font-mono-tab">{d.siape}</td>
                    <td className="text-center font-bold">{d.totalComissoes}</td>
                    <td className="text-center">{d.comoPresidente}</td>
                    <td className="text-center">{d.dtsEnviadas}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={2}>TOTAL DE DESIGNAÇÕES ATIVAS NO QUADRO DOCENTE</td>
                  <td className="text-center">
                    {mergedDocentes.reduce((acc, r) => acc + r.totalComissoes, 0)}
                  </td>
                  <td className="text-center">
                    {mergedDocentes.reduce((acc, r) => acc + r.comoPresidente, 0)}
                  </td>
                  <td className="text-center">
                    {mergedDocentes.reduce((acc, r) => acc + r.dtsEnviadas, 0)}
                  </td>
                </tr>
              </tfoot>
            </table>

            {overrides.customNotas && (
              <div className="mt-4 border-t border-[#D9E3D3] pt-2 text-xs text-[#1B2A1E]">
                <strong>Observações complementares:</strong> {overrides.customNotas}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUDITORIA, SUGESTÕES E PERGUNTAS EVOLUTIVAS */}
      {subTab === 'auditoria' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
              <ShieldAlert className="h-4 w-4" />
              Auditoria Técnica, Anti-Artificiosidade & Bugs Corrigidos
            </div>
            <div className="space-y-3">
              {AUDIT_FINDINGS.map((f) => (
                <div
                  key={f.id}
                  className="rounded-xl bg-[#F5F8F3] p-4 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#1B4332]">{f.categoria}</span>
                    <span className="text-[#B9C7B2]">·</span>
                    <span className="font-medium text-[#8A6508]">Severidade {f.severidade}</span>
                    <span className="text-[#B9C7B2]">·</span>
                    <span className="text-[#46584A]">{f.origem}</span>
                  </div>
                  <p className="text-sm font-medium text-[#0C1A10]">{f.problema}</p>
                  <p className="flex items-start gap-1.5 text-xs text-[#2F6B4F]">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{f.correcaoAplicada}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
                <Lightbulb className="h-4 w-4" />
                Sugestões de Melhoria (Planilhas, Fluxos e Apps Script)
              </div>
              <div className="space-y-3">
                {EVOLUTION_SUGGESTIONS.map((s) => (
                  <div
                    key={s.titulo}
                    className="border-b border-[#ECF2E8] pb-3 last:border-none last:pb-0"
                  >
                    <h4 className="text-sm font-semibold text-[#0C1A10]">{s.titulo}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#46584A]">{s.detalhe}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                <HelpCircle className="h-4 w-4" />
                Perguntas Estratégicas para Evolução do Ecossistema SSN
              </div>
              <p className="text-xs text-[#46584A]">
                Sim — é totalmente viável integrar outros aplicativos departamentais que hoje
                funcionam isolados: basta registrá-los na aba <strong>Planilhas & Bases</strong> e
                conectar suas funções sob um prefixo próprio no roteador{' '}
                <code className="font-mono-tab">apiDispatch()</code> do Google Apps Script.
              </p>
              <ul className="space-y-2.5 pt-1">
                {EVOLUTION_QUESTIONS.map((q) => (
                  <li
                    key={q}
                    className="rounded-lg bg-[#F5F8F3] p-3 text-xs leading-relaxed text-[#1B2A1E]"
                  >
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
