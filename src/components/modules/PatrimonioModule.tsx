import React, { useMemo, useState } from 'react';
import {
  Copy,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  EstadoConservacaoPatrimonio,
  PatrimonioItem,
  SalaPatrimonio,
} from '../../types/ssn';
import { TimbreUffBrasao } from '../ui/TimbreUffBrasao';

interface PatrimonioModuleProps {
  items: PatrimonioItem[];
  onBatchSave: (updatedItems: PatrimonioItem[]) => void;
  onAddItem: (item: Omit<PatrimonioItem, 'id'>) => void;
  onDeleteItem: (id: number) => void;
  onSendAlertsToPlenaria: (pendenciasTexto: string[]) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  promptDialog: (title: string, message: string, defaultVal?: string) => Promise<string | null>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type PatSubTab =
  | 'patrimonio'
  | 'compras'
  | 'novo'
  | 'impressao_patrimonio'
  | 'impressao_compras';

const SALAS_PERMITIDAS: SalaPatrimonio[] = ['Sala da Chefia', 'Sala 516'];
const ESTADOS_CONSERVACAO: Exclude<EstadoConservacaoPatrimonio, ''>[] = [
  'Novo',
  'Em uso',
  'Precisa de reparo',
  'Inutilizado',
];

export const PatrimonioModule: React.FC<PatrimonioModuleProps> = ({
  items,
  onBatchSave,
  onAddItem,
  onDeleteItem,
  onSendAlertsToPlenaria,
  confirmDialog,
  promptDialog,
  notify,
}) => {
  const [subTab, setSubTab] = useState<PatSubTab>('patrimonio');
  const [busca, setBusca] = useState('');
  const [salaFiltro, setSalaFiltro] = useState<'Todas' | SalaPatrimonio>('Todas');
  const [anoPatrimonioFiltro, setAnoPatrimonioFiltro] = useState('2026');
  const [anoComprasFiltro, setAnoComprasFiltro] = useState('2026');
  const [anosExtra, setAnosExtra] = useState<string[]>(['2025', '2026', '2027']);

  // Local pending edits before batch save
  const [draftEdits, setDraftEdits] = useState<Record<number, Partial<PatrimonioItem>>>({});

  // Novo item form
  const [novoTipo, setNovoTipo] = useState<'Patrimônio' | 'Compras'>('Patrimônio');
  const [novoDesc, setNovoDesc] = useState('');
  const [novoQtd, setNovoQtd] = useState(1);
  const [novoTomb, setNovoTomb] = useState('');
  const [novoLocal, setNovoLocal] = useState<SalaPatrimonio>('Sala 516');
  const [novoEstado, setNovoEstado] =
    useState<Exclude<EstadoConservacaoPatrimonio, ''>>('Em uso');
  const [novoAno, setNovoAno] = useState('2026');
  const [novoObs, setNovoObs] = useState('');

  const mergedItems = useMemo(
    () =>
      items.map((it) =>
        draftEdits[it.id] ? { ...it, ...draftEdits[it.id], alterado: true } : it
      ),
    [items, draftEdits]
  );

  const dirtyCount = Object.keys(draftEdits).length;

  const anosDisponiveis = useMemo(() => {
    const s = new Set<string>(anosExtra);
    mergedItems.forEach((i) => {
      if (i.ano) s.add(String(i.ano));
    });
    return Array.from(s).sort().reverse();
  }, [mergedItems, anosExtra]);

  const patrimonioList = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return mergedItems.filter((i) => {
      if (i.tipo !== 'Patrimônio') return false;
      if (salaFiltro !== 'Todas' && i.local !== salaFiltro) return false;
      if (anoPatrimonioFiltro !== 'Todos' && String(i.ano || '2026') !== anoPatrimonioFiltro)
        return false;
      if (!q) return true;
      return (
        i.descricao.toLowerCase().includes(q) ||
        (i.tombamento || '').toLowerCase().includes(q) ||
        (i.observacao || '').toLowerCase().includes(q)
      );
    });
  }, [mergedItems, salaFiltro, anoPatrimonioFiltro, busca]);

  const comprasList = useMemo(() => {
    const q = busca.toLowerCase().trim();
    return mergedItems.filter((i) => {
      if (i.tipo !== 'Compras') return false;
      if (anoComprasFiltro !== 'Todos' && String(i.ano || '2026') !== anoComprasFiltro)
        return false;
      if (!q) return true;
      return (
        i.descricao.toLowerCase().includes(q) ||
        (i.observacao || '').toLowerCase().includes(q)
      );
    });
  }, [mergedItems, anoComprasFiltro, busca]);

  const alertasManutencao = useMemo(
    () =>
      mergedItems.filter(
        (i) =>
          (i.tipo === 'Patrimônio' &&
            (i.estado_conservacao === 'Precisa de reparo' ||
              i.estado_conservacao === 'Inutilizado')) ||
          (i.tipo === 'Compras' && i.status_entrega !== 'Completo')
      ),
    [mergedItems]
  );

  const stageEdit = (id: number, patch: Partial<PatrimonioItem>) => {
    setDraftEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), ...patch },
    }));
  };

  const commitBatchSave = () => {
    if (dirtyCount === 0) return;
    const updated = mergedItems.map((it) => ({ ...it, alterado: false }));
    onBatchSave(updated);
    setDraftEdits({});
    notify(`${dirtyCount} alteração(ões) gravada(s) em lote na base patrimonial.`);
  };

  const handleCopyListToNextYear = async (tipoLista: 'Patrimônio' | 'Compras') => {
    const filtroAtual = tipoLista === 'Patrimônio' ? anoPatrimonioFiltro : anoComprasFiltro;
    const origemAno = filtroAtual === 'Todos' ? anosDisponiveis[0] || '2026' : filtroAtual;
    const destinoAno = String(Number(origemAno) + 1);

    const sourceItems = mergedItems.filter(
      (i) => i.tipo === tipoLista && String(i.ano || '2026') === origemAno
    );

    if (sourceItems.length === 0) {
      notify(`Não há itens em ${tipoLista} no exercício ${origemAno} para copiar.`, 'warn');
      return;
    }

    const ok = await confirmDialog(
      `Copiar ${tipoLista} para ${destinoAno}`,
      `Deseja copiar os ${sourceItems.length} item(ns) de ${tipoLista} do ano ${origemAno} para o exercício ${destinoAno}?`
    );
    if (!ok) return;

    const existingTargetKeys = new Set(
      mergedItems
        .filter((i) => i.tipo === tipoLista && String(i.ano) === destinoAno)
        .map((i) => `${i.descricao.toLowerCase()}::${i.tombamento || ''}::${i.local || ''}`)
    );

    let maxId = mergedItems.reduce((mx, i) => Math.max(mx, i.id), 0);
    const cloned: PatrimonioItem[] = [];

    for (const src of sourceItems) {
      const key = `${src.descricao.toLowerCase()}::${src.tombamento || ''}::${src.local || ''}`;
      if (existingTargetKeys.has(key)) continue;
      maxId += 1;
      if (tipoLista === 'Compras') {
        cloned.push({
          ...src,
          id: maxId,
          ano: destinoAno,
          qtd_recebida: 0,
          status_entrega: 'Pendente',
          alterado: false,
        });
      } else {
        cloned.push({
          ...src,
          id: maxId,
          ano: destinoAno,
          alterado: false,
        });
      }
    }

    if (cloned.length === 0) {
      notify(`Todos os itens de ${origemAno} já existem em ${destinoAno}.`, 'info');
      return;
    }

    onBatchSave([...mergedItems.map((i) => ({ ...i, alterado: false })), ...cloned]);
    setDraftEdits({});
    setAnosExtra((prev) => (prev.includes(destinoAno) ? prev : [...prev, destinoAno]));
    if (tipoLista === 'Patrimônio') setAnoPatrimonioFiltro(destinoAno);
    else setAnoComprasFiltro(destinoAno);

    notify(`${cloned.length} item(ns) de ${tipoLista} copiado(s) para ${destinoAno}.`);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoDesc.trim()) {
      notify('Informe a descrição do item.', 'warn');
      return;
    }
    if (novoTipo === 'Patrimônio') {
      onAddItem({
        tipo: 'Patrimônio',
        quantidade: novoQtd,
        descricao: novoDesc.trim(),
        tombamento: novoTomb.trim() || 'S/N',
        local: novoLocal,
        estado_conservacao: novoEstado,
        ano: novoAno,
        observacao: novoObs.trim(),
      });
      setAnoPatrimonioFiltro(novoAno);
      setSubTab('patrimonio');
    } else {
      onAddItem({
        tipo: 'Compras',
        quantidade: novoQtd,
        descricao: novoDesc.trim(),
        ano: novoAno,
        qtd_recebida: 0,
        status_entrega: 'Pendente',
        observacao: novoObs.trim(),
      });
      setAnoComprasFiltro(novoAno);
      setSubTab('compras');
    }
    setNovoDesc('');
    setNovoTomb('');
    setNovoObs('');
    notify('Item cadastrado com sucesso.');
  };

  const proximoAnoPatrimonio =
    anoPatrimonioFiltro === 'Todos'
      ? String(Number(anosDisponiveis[0] || '2026') + 1)
      : String(Number(anoPatrimonioFiltro) + 1);

  const proximoAnoCompras =
    anoComprasFiltro === 'Todos'
      ? String(Number(anosDisponiveis[0] || '2026') + 1)
      : String(Number(anoComprasFiltro) + 1);

  return (
    <div className="space-y-5">
      {/* Top Sub-tabs + Batch Save Indicator */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Abas de Patrimônio">
          {(
            [
              ['patrimonio', 'Bens Patrimoniais'],
              ['compras', 'Lista de Compras'],
              ['novo', '+ Novo Item'],
              ['impressao_patrimonio', 'Imprimir Bens Patrimoniais'],
              ['impressao_compras', 'Imprimir Lista de Compras'],
            ] as [PatSubTab, string][]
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
          {alertasManutencao.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const lines = alertasManutencao.map((a) =>
                  a.tipo === 'Patrimônio'
                    ? `[Patrimônio - ${a.estado_conservacao}] ${a.descricao} (${a.local || 'SSN'})`
                    : `[Compra ${a.status_entrega}] ${a.descricao} (${a.qtd_recebida || 0}/${a.quantidade})`
                );
                onSendAlertsToPlenaria(lines);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6CE8A] bg-[#FBEFC9] px-3 py-1.5 text-xs font-semibold text-[#8A6508] hover:bg-[#F5DF95]"
            >
              <Send className="h-3.5 w-3.5" />
              Levar {alertasManutencao.length} alerta(s) p/ Plenária
            </button>
          )}
          {dirtyCount > 0 && (
            <button
              type="button"
              onClick={commitBatchSave}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Save className="h-3.5 w-3.5" />
              Salvar Lote ({dirtyCount})
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: BENS PATRIMONIAIS */}
      {subTab === 'patrimonio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7A6E]" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar descrição, tombamento ou observação…"
                className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <select
              aria-label="Filtrar bens por sala"
              value={salaFiltro}
              onChange={(e) => setSalaFiltro(e.target.value as 'Todas' | SalaPatrimonio)}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm font-medium"
            >
              <option value="Todas">Todas as Salas</option>
              {SALAS_PERMITIDAS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar bens por ano"
              value={anoPatrimonioFiltro}
              onChange={(e) => setAnoPatrimonioFiltro(e.target.value)}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm font-medium"
            >
              <option value="Todos">Todos os Anos</option>
              {anosDisponiveis.map((a) => (
                <option key={a} value={a}>
                  Exercício {a}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                const novo = await promptDialog(
                  'Adicionar Ano',
                  'Informe o ano para o inventário patrimonial:',
                  '2027'
                );
                if (novo && /^\d{4}$/.test(novo.trim())) {
                  setAnosExtra((prev) => (prev.includes(novo.trim()) ? prev : [...prev, novo.trim()]));
                  setAnoPatrimonioFiltro(novo.trim());
                }
              }}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
            >
              + Ano
            </button>

            <button
              type="button"
              onClick={() => handleCopyListToNextYear('Patrimônio')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DCEFE2] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar listagem para {proximoAnoPatrimonio}
            </button>

            <button
              type="button"
              onClick={() => setSubTab('impressao_patrimonio')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Bens
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#D9E3D3] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                    <th className="px-3 py-3">Ano</th>
                    <th className="px-3 py-3">Qtd</th>
                    <th className="px-4 py-3">Descrição do Bem</th>
                    <th className="px-4 py-3">Tombamento</th>
                    <th className="px-4 py-3">Sala</th>
                    <th className="px-4 py-3">Conservação</th>
                    <th className="px-4 py-3">Observação</th>
                    <th className="px-3 py-3 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF2E8]">
                  {patrimonioList.map((item) => (
                    <tr
                      key={item.id}
                      className={item.alterado ? 'bg-[#FBEFC9]/35' : 'hover:bg-[#F5F8F3]'}
                    >
                      <td className="px-3 py-2.5 font-mono-tab text-xs">{item.ano || '2026'}</td>
                      <td className="px-3 py-2.5 font-mono-tab">{item.quantidade}</td>
                      <td className="px-4 py-2.5 font-medium text-[#0C1A10]">{item.descricao}</td>
                      <td className="px-4 py-2.5 font-mono-tab text-xs text-[#46584A]">
                        {item.tombamento || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          aria-label={`Sala de ${item.descricao}`}
                          value={
                            item.local === 'Sala da Chefia' ? 'Sala da Chefia' : 'Sala 516'
                          }
                          onChange={(e) =>
                            stageEdit(item.id, { local: e.target.value as SalaPatrimonio })
                          }
                          className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-xs font-medium"
                        >
                          {SALAS_PERMITIDAS.map((sala) => (
                            <option key={sala} value={sala}>
                              {sala}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          aria-label={`Conservação de ${item.descricao}`}
                          value={item.estado_conservacao || 'Em uso'}
                          onChange={(e) =>
                            stageEdit(item.id, {
                              estado_conservacao: e.target.value as EstadoConservacaoPatrimonio,
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            item.estado_conservacao === 'Inutilizado'
                              ? 'bg-[#F7E0E0] text-[#B03A3A]'
                              : item.estado_conservacao === 'Precisa de reparo'
                                ? 'bg-[#FBEFC9] text-[#8A6508]'
                                : 'bg-[#DCEFE2] text-[#173A2A]'
                          }`}
                        >
                          {ESTADOS_CONSERVACAO.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={item.observacao}
                          onChange={(e) => stageEdit(item.id, { observacao: e.target.value })}
                          placeholder="Observação"
                          className="w-full min-w-[160px] rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmDialog(
                              'Excluir Item Patrimonial',
                              `Remover "${item.descricao}" da lista?`,
                              true
                            );
                            if (ok) {
                              onDeleteItem(item.id);
                              notify('Item removido.');
                            }
                          }}
                          className="rounded p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {patrimonioList.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#6B7A6E]">
                        <p>Nenhum bem patrimonial encontrado para o filtro selecionado.</p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          {(busca || salaFiltro !== 'Todas' || anoPatrimonioFiltro !== 'Todos') && (
                            <button
                              type="button"
                              onClick={() => {
                                setBusca('');
                                setSalaFiltro('Todas');
                                setAnoPatrimonioFiltro('Todos');
                              }}
                              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                            >
                              Exibir todos os anos e salas
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setNovoTipo('Patrimônio');
                              setSubTab('novo');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Cadastrar Bem Patrimonial
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LISTA DE COMPRAS */}
      {subTab === 'compras' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7A6E]" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar item de compra…"
                className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <select
              aria-label="Filtrar compras por ano"
              value={anoComprasFiltro}
              onChange={(e) => setAnoComprasFiltro(e.target.value)}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm font-medium"
            >
              <option value="Todos">Todos os Anos</option>
              {anosDisponiveis.map((a) => (
                <option key={a} value={a}>
                  Exercício {a}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={async () => {
                const novo = await promptDialog(
                  'Adicionar Ano',
                  'Informe o ano para o filtro de compras:',
                  '2027'
                );
                if (novo && /^\d{4}$/.test(novo.trim())) {
                  setAnosExtra((prev) => (prev.includes(novo.trim()) ? prev : [...prev, novo.trim()]));
                  setAnoComprasFiltro(novo.trim());
                }
              }}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
            >
              + Ano
            </button>

            <button
              type="button"
              onClick={() => handleCopyListToNextYear('Compras')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DCEFE2] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar listagem para {proximoAnoCompras}
            </button>

            <button
              type="button"
              onClick={() => setSubTab('impressao_compras')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir Compras
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#D9E3D3] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                    <th className="px-4 py-3">Ano</th>
                    <th className="px-4 py-3">Material / Pedido</th>
                    <th className="px-4 py-3 text-center">Qtd Pedida</th>
                    <th className="px-4 py-3 text-center">Qtd Recebida</th>
                    <th className="px-4 py-3">Status Entrega</th>
                    <th className="px-4 py-3">Observação</th>
                    <th className="px-3 py-3 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF2E8]">
                  {comprasList.map((item) => (
                    <tr
                      key={item.id}
                      className={item.alterado ? 'bg-[#FBEFC9]/35' : 'hover:bg-[#F5F8F3]'}
                    >
                      <td className="px-4 py-2.5 font-mono-tab text-xs">{item.ano || '2026'}</td>
                      <td className="px-4 py-2.5 font-medium text-[#0C1A10]">{item.descricao}</td>
                      <td className="px-4 py-2.5 text-center font-mono-tab">{item.quantidade}</td>
                      <td className="px-4 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          value={item.qtd_recebida ?? 0}
                          onChange={(e) => {
                            const rec = Math.max(0, Number(e.target.value) || 0);
                            const nextStatus =
                              rec >= item.quantidade
                                ? 'Completo'
                                : rec > 0
                                  ? 'Parcial'
                                  : 'Pendente';
                            stageEdit(item.id, {
                              qtd_recebida: rec,
                              status_entrega: nextStatus,
                            });
                          }}
                          className="w-20 rounded border border-[#D9E3D3] px-2 py-1 text-center font-mono-tab text-xs"
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <select
                          value={item.status_entrega || 'Pendente'}
                          onChange={(e) =>
                            stageEdit(item.id, {
                              status_entrega: e.target.value as
                                | 'Pendente'
                                | 'Parcial'
                                | 'Completo',
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            item.status_entrega === 'Completo'
                              ? 'bg-[#DCEFE2] text-[#173A2A]'
                              : item.status_entrega === 'Parcial'
                                ? 'bg-[#FBEFC9] text-[#8A6508]'
                                : 'bg-[#F7E0E0] text-[#B03A3A]'
                          }`}
                        >
                          <option value="Pendente">Pendente</option>
                          <option value="Parcial">Parcial</option>
                          <option value="Completo">Completo</option>
                        </select>
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          value={item.observacao}
                          onChange={(e) => stageEdit(item.id, { observacao: e.target.value })}
                          className="w-full min-w-[160px] rounded border border-[#D9E3D3] px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await confirmDialog(
                              'Excluir Pedido de Compra',
                              `Remover "${item.descricao}" da lista?`,
                              true
                            );
                            if (ok) onDeleteItem(item.id);
                          }}
                          className="rounded p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {comprasList.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#6B7A6E]">
                        <p>Nenhum pedido de compra encontrado para este exercício.</p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          {(busca || anoComprasFiltro !== 'Todos') && (
                            <button
                              type="button"
                              onClick={() => {
                                setBusca('');
                                setAnoComprasFiltro('Todos');
                              }}
                              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                            >
                              Exibir todos os exercícios
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setNovoTipo('Compras');
                              setSubTab('novo');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Solicitar Nova Compra
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NOVO ITEM */}
      {subTab === 'novo' && (
        <form
          onSubmit={handleAdd}
          className="max-w-2xl rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4"
        >
          <h3 className="font-serif-title text-xl font-semibold text-[#0C1A10]">
            Cadastrar Novo Bem ou Solicitação de Compra
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Tipo</label>
              <select
                value={novoTipo}
                onChange={(e) => setNovoTipo(e.target.value as 'Patrimônio' | 'Compras')}
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-medium"
              >
                <option value="Patrimônio">Patrimônio</option>
                <option value="Compras">Compras</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Quantidade</label>
              <input
                type="number"
                min={1}
                value={novoQtd}
                onChange={(e) => setNovoQtd(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-mono-tab"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Exercício / Ano</label>
              <input
                type="text"
                value={novoAno}
                onChange={(e) => setNovoAno(e.target.value)}
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-mono-tab"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#46584A]">Descrição *</label>
            <input
              type="text"
              required
              value={novoDesc}
              onChange={(e) => setNovoDesc(e.target.value)}
              placeholder="Ex.: Mesa em L com gaveteiro / Toner HP CF258A"
              className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
            />
          </div>

          {novoTipo === 'Patrimônio' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Sala</label>
                <select
                  value={novoLocal}
                  onChange={(e) => setNovoLocal(e.target.value as SalaPatrimonio)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                >
                  {SALAS_PERMITIDAS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Estado de Conservação
                </label>
                <select
                  value={novoEstado}
                  onChange={(e) =>
                    setNovoEstado(
                      e.target.value as Exclude<EstadoConservacaoPatrimonio, ''>
                    )
                  }
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                >
                  {ESTADOS_CONSERVACAO.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Nº Tombamento UFF
                </label>
                <input
                  type="text"
                  value={novoTomb}
                  onChange={(e) => setNovoTomb(e.target.value)}
                  placeholder="UFF-000000"
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-mono-tab"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#46584A]">Observações</label>
            <input
              type="text"
              value={novoObs}
              onChange={(e) => setNovoObs(e.target.value)}
              className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
          >
            <Plus className="h-4 w-4" />
            Adicionar Registro
          </button>
        </form>
      )}

      {/* TAB 4: IMPRESSÃO ISOLADA — BENS PATRIMONIAIS */}
      {subTab === 'impressao_patrimonio' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#46584A]">
              <span>Impressão isolada da relação de Bens Patrimoniais ({patrimonioList.length} itens):</span>
              <select
                value={salaFiltro}
                onChange={(e) => setSalaFiltro(e.target.value as 'Todas' | SalaPatrimonio)}
                className="rounded border border-[#D9E3D3] px-2 py-1 text-xs"
              >
                <option value="Todas">Todas as Salas</option>
                {SALAS_PERMITIDAS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                value={anoPatrimonioFiltro}
                onChange={(e) => setAnoPatrimonioFiltro(e.target.value)}
                className="rounded border border-[#D9E3D3] px-2 py-1 text-xs"
              >
                <option value="Todos">Todos os Anos</option>
                {anosDisponiveis.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Printer className="h-4 w-4" />
              Imprimir Bens Patrimoniais
            </button>
          </div>

          <div className="a4-sheet landscape mx-auto">
            <TimbreUffBrasao compact />
            <div className="border-b-2 border-[#0C1A10] pb-2 text-center">
              <h2 className="text-lg font-bold text-[#0C1A10]">
                Inventário de Bens Patrimoniais —{' '}
                {salaFiltro === 'Todas' ? 'Todas as Salas' : salaFiltro} (
                {anoPatrimonioFiltro === 'Todos' ? 'Todos os Anos' : `Exercício ${anoPatrimonioFiltro}`})
              </h2>
            </div>
            <table className="a4-table mt-3">
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Ano</th>
                  <th style={{ width: '7%' }}>Qtd</th>
                  <th style={{ width: '31%' }}>Descrição do Bem</th>
                  <th style={{ width: '13%' }}>Tombamento</th>
                  <th style={{ width: '14%' }}>Sala</th>
                  <th style={{ width: '14%' }}>Conservação</th>
                  <th>Observações</th>
                </tr>
              </thead>
              <tbody>
                {patrimonioList.map((it) => (
                  <tr key={it.id}>
                    <td className="text-center">{it.ano || '2026'}</td>
                    <td className="text-center">{it.quantidade}</td>
                    <td className="font-medium">{it.descricao}</td>
                    <td className="font-mono-tab text-[8.5pt]">{it.tombamento || '—'}</td>
                    <td>{it.local}</td>
                    <td className="text-center">{it.estado_conservacao || '—'}</td>
                    <td>{it.observacao || '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={6}>TOTAL DE BENS PATRIMONIAIS LISTADOS</td>
                  <td className="text-right">{patrimonioList.length} item(ns)</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: IMPRESSÃO ISOLADA — LISTA DE COMPRAS */}
      {subTab === 'impressao_compras' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#46584A]">
              <span>Impressão isolada da Lista de Compras ({comprasList.length} itens):</span>
              <select
                value={anoComprasFiltro}
                onChange={(e) => setAnoComprasFiltro(e.target.value)}
                className="rounded border border-[#D9E3D3] px-2 py-1 text-xs"
              >
                <option value="Todos">Todos os Anos</option>
                {anosDisponiveis.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Printer className="h-4 w-4" />
              Imprimir Lista de Compras
            </button>
          </div>

          <div className="a4-sheet landscape mx-auto">
            <TimbreUffBrasao compact />
            <div className="border-b-2 border-[#0C1A10] pb-2 text-center">
              <h2 className="text-lg font-bold text-[#0C1A10]">
                Lista de Compras e Suprimentos —{' '}
                {anoComprasFiltro === 'Todos' ? 'Todos os Anos' : `Exercício ${anoComprasFiltro}`}
              </h2>
            </div>
            <table className="a4-table mt-3">
              <thead>
                <tr>
                  <th style={{ width: '9%' }}>Ano</th>
                  <th style={{ width: '34%' }}>Material / Item Solicitado</th>
                  <th style={{ width: '10%' }}>Qtd Pedida</th>
                  <th style={{ width: '11%' }}>Qtd Recebida</th>
                  <th style={{ width: '14%' }}>Status</th>
                  <th>Observações</th>
                </tr>
              </thead>
              <tbody>
                {comprasList.map((it) => (
                  <tr key={it.id}>
                    <td className="text-center">{it.ano || '2026'}</td>
                    <td className="font-medium">{it.descricao}</td>
                    <td className="text-center">{it.quantidade}</td>
                    <td className="text-center">{it.qtd_recebida ?? 0}</td>
                    <td className="text-center">{it.status_entrega || 'Pendente'}</td>
                    <td>{it.observacao || '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={5}>TOTAL DE ITENS NA LISTA DE COMPRAS</td>
                  <td className="text-right">{comprasList.length} item(ns)</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
