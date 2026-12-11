import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  FileOutput,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { Docente, DtsDraft, DtsRecord, MembroExterno } from '../../types/ssn';
import {
  anoDeDts,
  avisosComissao,
  computeNextDtsNumber,
  formatDataBR,
  normalizeText,
  parseMembros,
} from '../../utils/ssnRules';
import { CopyButton } from '../ui/CopyButton';
import { TimbreUffBrasao } from '../ui/TimbreUffBrasao';

interface DtsModuleProps {
  dtsList: DtsRecord[];
  docentes: Docente[];
  externos: MembroExterno[];
  dtsDrafts: Record<string, DtsDraft>;
  onSaveDts: (record: Omit<DtsRecord, 'id'> & { id?: number }) => void;
  onDeleteDts: (id: number) => void;
  onSaveDraft: (key: string, draft: DtsDraft | null) => void;
  onAddDocente: (docente: Omit<Docente, 'id'>) => void;
  onAddExterno: (ext: MembroExterno) => void;
  onOpenInGedoc: (dts: DtsRecord) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type DtsSubTab = 'tabela' | 'editor' | 'impressao';
type DtsControle = 'ENVIADA' | 'PUBLICADA' | 'EM CONSTRUÇÃO';

export const DtsModule: React.FC<DtsModuleProps> = ({
  dtsList,
  docentes,
  externos,
  dtsDrafts,
  onSaveDts,
  onDeleteDts,
  onSaveDraft,
  onAddDocente,
  onAddExterno,
  onOpenInGedoc,
  confirmDialog,
  notify,
}) => {
  const [subTab, setSubTab] = useState<DtsSubTab>('tabela');
  const [busca, setBusca] = useState('');
  const [filtroControle, setFiltroControle] = useState<'' | DtsControle>('');
  const [editingInlineId, setEditingInlineId] = useState<number | null>(null);
  const [inlineForm, setInlineForm] = useState<Partial<DtsRecord>>({});

  // Nova / Editar DTS
  const [editingId, setEditingId] = useState<number | null>(null);
  const [modo, setModo] = useState<'interessado' | 'motivo'>('interessado');
  const [num, setNum] = useState('');
  const [dataDts, setDataDts] = useState(new Date().toISOString().slice(0, 10));
  const [dtsTexto, setDtsTexto] = useState('');
  const [assunto, setAssunto] = useState('');
  const [interessado, setInteressado] = useState('');
  const [customInteressados, setCustomInteressados] = useState<string[]>([]);
  const [showNovoInteressado, setShowNovoInteressado] = useState(false);
  const [novoInteressadoNome, setNovoInteressadoNome] = useState('');
  const [controle, setControle] = useState<DtsControle>('EM CONSTRUÇÃO');
  const [membrosRaw, setMembrosRaw] = useState('');

  // Assistente de comissão (somente Presidente, Membro e Suplente — sem numeração)
  const [selDocenteNome, setSelDocenteNome] = useState('');
  const [selPapel, setSelPapel] = useState<'Presidente' | 'Membro' | 'Suplente'>('Membro');
  const [showExternoForm, setShowExternoForm] = useState(false);
  const [extNome, setExtNome] = useState('');
  const [extSiape, setExtSiape] = useState('');
  const [extVinc, setExtVinc] = useState<'Aluno' | 'Servidor' | 'Externo'>('Aluno');
  const [extPapel, setExtPapel] = useState<'Presidente' | 'Membro' | 'Suplente'>('Membro');

  // Modal rápido "+ Novo docente" (substitui aba Docentes & Externos removida conforme original)
  const [novoDocModalOpen, setNovoDocModalOpen] = useState(false);
  const [novoDocNome, setNovoDocNome] = useState('');
  const [novoDocSiape, setNovoDocSiape] = useState('');
  const [novoDocEmail, setNovoDocEmail] = useState('');
  const [novoDocCat, setNovoDocCat] = useState<'Efetivo' | 'Substituto' | 'Visitante'>('Efetivo');

  // Impressão
  const [printMode, setPrintMode] = useState<'todas' | 'ano' | 'docente'>('todas');
  const [printAno, setPrintAno] = useState<string>('2026');
  const [printDocente, setPrintDocente] = useState<string>('');

  // Ordem mais recente para mais antiga (igual à planilha original)
  const orderedDts = useMemo(() => {
    return [...dtsList].sort((a, b) => b.id - a.id);
  }, [dtsList]);

  const anosDisponiveis = useMemo(() => {
    const s = new Set<number>();
    orderedDts.forEach((d) => {
      const a = anoDeDts(d);
      if (a) s.add(a);
    });
    return Array.from(s).sort((a, b) => b - a);
  }, [orderedDts]);

  const stats = useMemo(() => {
    const total = dtsList.length;
    const pub = dtsList.filter((d) => d.controle === 'PUBLICADA').length;
    const env = dtsList.filter((d) => d.controle === 'ENVIADA').length;
    const emConst = dtsList.filter((d) => d.controle === 'EM CONSTRUÇÃO').length;
    const memSet = new Set<string>();
    dtsList.forEach((d) => parseMembros(d.membros).forEach((m) => memSet.add(normalizeText(m.nome))));
    return { total, pub, env, emConst, envolvidos: memSet.size };
  }, [dtsList]);

  const interessadosOpcoesExtras = useMemo(() => {
    const docNorms = new Set(docentes.map((d) => normalizeText(d.nome)));
    const extraSet = new Map<string, string>();
    for (const c of customInteressados) {
      const k = normalizeText(c);
      if (k && !docNorms.has(k) && !extraSet.has(k)) extraSet.set(k, c);
    }
    if (interessado.trim()) {
      const k = normalizeText(interessado);
      if (k && !docNorms.has(k) && !extraSet.has(k)) extraSet.set(k, interessado.trim());
    }
    return Array.from(extraSet.values());
  }, [docentes, customInteressados, interessado]);

  const filteredDts = useMemo(() => {
    const q = normalizeText(busca);
    return orderedDts.filter((r) => {
      if (filtroControle && r.controle !== filtroControle) return false;
      if (!q) return true;
      return (
        normalizeText(r.dts).includes(q) ||
        normalizeText(r.assunto).includes(q) ||
        normalizeText(r.interessado).includes(q) ||
        normalizeText(r.membros).includes(q)
      );
    });
  }, [orderedDts, busca, filtroControle]);

  const draftKey = editingId ? `dts_${editingId}` : 'dts_nova';
  const hasSavedDraft = Boolean(dtsDrafts[draftKey]);

  const startNewDts = () => {
    setEditingId(null);
    const saved = dtsDrafts['dts_nova'];
    if (saved) {
      setModo(saved.modo);
      setNum(saved.num);
      setDataDts(saved.data);
      setDtsTexto(saved.dts);
      setAssunto(saved.assunto);
      setInteressado(saved.interessado);
      setMembrosRaw(saved.membros);
    } else {
      const nextNum = computeNextDtsNumber(dtsList);
      const today = new Date().toISOString().slice(0, 10);
      setModo('interessado');
      setNum(nextNum);
      setDataDts(today);
      setDtsTexto(`DTS-SSN nº ${nextNum}/${today.slice(0, 4)}, de ${formatDataBR(today)}`);
      setAssunto('');
      setInteressado('');
      setControle('EM CONSTRUÇÃO');
      setMembrosRaw('');
    }
    setShowNovoInteressado(false);
    setNovoInteressadoNome('');
    setSubTab('editor');
  };

  const startEditDts = (r: DtsRecord) => {
    setEditingId(r.id);
    const saved = dtsDrafts[`dts_${r.id}`];
    if (saved) {
      setModo(saved.modo);
      setNum(saved.num);
      setDataDts(saved.data);
      setDtsTexto(saved.dts);
      setAssunto(saved.assunto);
      setInteressado(saved.interessado);
      setMembrosRaw(saved.membros);
    } else {
      setModo('interessado');
      setNum('');
      setDataDts('');
      setDtsTexto(r.dts);
      setAssunto(r.assunto);
      setInteressado(r.interessado);
      setControle(r.controle);
      setMembrosRaw(r.membros);
    }
    setSubTab('editor');
  };

  const persistDraft = (patch: Partial<DtsDraft>) => {
    const next: DtsDraft = {
      modo,
      num,
      data: dataDts,
      dts: dtsTexto,
      assunto,
      interessado,
      membros: membrosRaw,
      ...patch,
    };
    onSaveDraft(draftKey, next);
  };

  const handleNumOrDateChange = (nextNum: string, nextDate: string) => {
    setNum(nextNum);
    setDataDts(nextDate);
    if (nextNum.trim() && nextDate) {
      const formatted = `DTS-SSN nº ${nextNum.trim().padStart(2, '0')}/${nextDate.slice(0, 4)}, de ${formatDataBR(nextDate)}`;
      setDtsTexto(formatted);
      persistDraft({ num: nextNum, data: nextDate, dts: formatted });
    } else {
      persistDraft({ num: nextNum, data: nextDate });
    }
  };

  const parsedMembers = useMemo(() => parseMembros(membrosRaw), [membrosRaw]);
  const comissaoWarnings = useMemo(() => avisosComissao(membrosRaw), [membrosRaw]);

  const appendMemberLine = (line: string) => {
    const next = membrosRaw.trim() ? `${membrosRaw.trim()}\n${line}` : line;
    setMembrosRaw(next);
    persistDraft({ membros: next });
  };

  const handleAddDocenteToComissao = () => {
    if (!selDocenteNome) return;
    const doc = docentes.find((d) => d.nome === selDocenteNome);
    if (!doc) return;
    const line = `${doc.nome} (SIAPE ${doc.siape}) – ${selPapel}`;
    appendMemberLine(line);
    setSelDocenteNome('');
  };

  const handleAddExternoToComissao = () => {
    if (!extNome.trim()) {
      notify('Informe o nome do membro não docente.', 'warn');
      return;
    }
    const siapePart = extSiape.trim() ? ` (SIAPE ${extSiape.trim()})` : '';
    const line = `${extNome.trim()} (${extVinc})${siapePart} – ${extPapel}`;
    appendMemberLine(line);
    onAddExterno({ nome: extNome.trim(), siape: extSiape.trim(), vinc: extVinc });
    setExtNome('');
    setExtSiape('');
    setShowExternoForm(false);
    notify('Membro não-docente adicionado à comissão.');
  };

  const moveMemberLine = (idx: number, dir: -1 | 1) => {
    const lines = membrosRaw.split('\n').filter((l) => l.trim());
    const target = idx + dir;
    if (target < 0 || target >= lines.length) return;
    const copy = [...lines];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    const next = copy.join('\n');
    setMembrosRaw(next);
    persistDraft({ membros: next });
  };

  const removeMemberLine = (idx: number) => {
    const lines = membrosRaw.split('\n').filter((l) => l.trim());
    lines.splice(idx, 1);
    const next = lines.join('\n');
    setMembrosRaw(next);
    persistDraft({ membros: next });
  };

  const sortPresidenteFirst = () => {
    const lines = membrosRaw.split('\n').filter((l) => l.trim());
    const pres = lines.filter((l) => normalizeText(l).includes('PRESIDENTE'));
    const rest = lines.filter((l) => !normalizeText(l).includes('PRESIDENTE'));
    const next = [...pres, ...rest].join('\n');
    setMembrosRaw(next);
    persistDraft({ membros: next });
    notify('Presidente posicionado no topo da comissão.');
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dtsTexto.trim() || !assunto.trim()) {
      notify('Preencha a identificação da DTS e o Assunto antes de salvar.', 'warn');
      return;
    }
    onSaveDts({
      id: editingId ?? undefined,
      dts: dtsTexto.trim(),
      assunto: assunto.trim(),
      interessado: interessado.trim() || '—',
      membros: membrosRaw.trim(),
      controle,
      atualizadoEm: new Date().toISOString().slice(0, 10),
    });
    onSaveDraft(draftKey, null);
    notify(editingId ? 'DTS atualizada com sucesso.' : 'Nova DTS registrada no controle.');
    setSubTab('tabela');
  };

  const handlePreEditInGedocFromForm = () => {
    if (!dtsTexto.trim() && !assunto.trim()) {
      notify('Informe ao menos o número ou o assunto da DTS antes de abrir no GEDOC.', 'warn');
      return;
    }
    onOpenInGedoc({
      id: editingId ?? 0,
      dts: dtsTexto.trim() || `DTS-SSN nº ${num || '01'}/${new Date().getFullYear()}, de ${formatDataBR(dataDts)}`,
      assunto: assunto.trim() || 'Designação de comissão departamental',
      interessado: interessado.trim() || 'Departamento de Serviço Social de Niterói',
      membros: membrosRaw.trim(),
      controle,
    });
  };

  const printRows = useMemo(() => {
    if (printMode === 'todas') return orderedDts;
    if (printMode === 'ano') {
      return orderedDts.filter((r) => String(anoDeDts(r)) === printAno);
    }
    if (printMode === 'docente' && printDocente) {
      const target = normalizeText(printDocente);
      return orderedDts.filter((r) => parseMembros(r.membros).some((m) => normalizeText(m.nome) === target));
    }
    return orderedDts;
  }, [orderedDts, printMode, printAno, printDocente]);

  const roleTone = (papel: string) => {
    if (papel === 'Presidente') return 'bg-[#FBEFC9] text-[#8A6508]';
    if (papel === 'Membro') return 'bg-[#DCEFE2] text-[#173A2A]';
    return 'bg-[#ECF2E8] text-[#46584A]';
  };

  const controleClass = (c: DtsControle) => {
    if (c === 'PUBLICADA') return 'bg-[#DCEFE2] text-[#173A2A]';
    if (c === 'EM CONSTRUÇÃO') return 'bg-[#ECF2E8] text-[#46584A] border border-[#B9C7B2]';
    return 'bg-[#FBEFC9] text-[#8A6508]';
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation Buttons */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Abas de DTSs e Comissões">
          {(
            [
              ['tabela', 'Tabela de DTSs'],
              ['editor', editingId ? 'Editar DTS' : 'Nova DTS'],
              ['impressao', 'Impressão Oficial'],
            ] as [DtsSubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              onClick={() => (id === 'editor' && subTab !== 'editor' ? startNewDts() : setSubTab(id))}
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
        <div className="flex items-center gap-2 text-xs text-[#46584A]">
          <span className="font-mono-tab font-semibold text-[#1B4332]">{stats.total} DTSs</span>
          <span>·</span>
          <span>{stats.pub} publicadas</span>
          <span>·</span>
          <span className="font-medium text-[#8A6508]">{stats.env} enviadas</span>
          <span>·</span>
          <span className="font-medium text-[#46584A]">{stats.emConst} em construção</span>
        </div>
      </div>

      {/* TAB 1: TABELA DE DTSs (MAIS RECENTE PARA MAIS ANTIGA) */}
      {subTab === 'tabela' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
              <div className="font-mono-tab text-2xl font-semibold text-[#1B4332]">{stats.total}</div>
              <div className="mt-0.5 text-xs text-[#46584A]">Total de DTSs</div>
            </div>
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
              <div className="font-mono-tab text-2xl font-semibold text-[#2F6B4F]">{stats.pub}</div>
              <div className="mt-0.5 text-xs text-[#46584A]">Publicadas em BS/UFF</div>
            </div>
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
              <div className="font-mono-tab text-2xl font-semibold text-[#8A6508]">{stats.env}</div>
              <div className="mt-0.5 text-xs text-[#46584A]">Enviadas p/ publicação</div>
            </div>
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
              <div className="font-mono-tab text-2xl font-semibold text-[#0C1A10]">{stats.emConst}</div>
              <div className="mt-0.5 text-xs text-[#46584A]">EM CONSTRUÇÃO ({stats.envolvidos} membros)</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6B7A6E]" />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por número DTS, assunto, interessado, docente ou SIAPE…"
                className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm text-[#0C1A10]"
              />
            </div>
            <select
              value={filtroControle}
              onChange={(e) => setFiltroControle(e.target.value as '' | DtsControle)}
              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1B2A1E]"
            >
              <option value="">Todas as situações</option>
              <option value="EM CONSTRUÇÃO">EM CONSTRUÇÃO</option>
              <option value="ENVIADA">ENVIADA</option>
              <option value="PUBLICADA">PUBLICADA</option>
            </select>
            <button
              type="button"
              onClick={() => setNovoDocModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              <UserPlus className="h-4 w-4 text-[#2F6B4F]" />
              + Novo docente
            </button>
            <button
              type="button"
              onClick={() => setSubTab('impressao')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={startNewDts}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Plus className="h-4 w-4" />
              Nova DTS
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#D9E3D3] bg-[#FFFFFF]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#D9E3D3] bg-[#ECF2E8] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                    <th className="w-[16%] px-4 py-3">DTS-SSN (mais recentes)</th>
                    <th className="w-[18%] px-4 py-3">Assunto</th>
                    <th className="w-[14%] px-4 py-3">Interessado / Motivo</th>
                    <th className="w-[27%] px-4 py-3">Membros da Comissão</th>
                    <th className="w-[14%] px-4 py-3">Controle</th>
                    <th className="w-[11%] px-4 py-3 text-center">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECF2E8]">
                  {filteredDts.map((r) => {
                    const isInline = editingInlineId === r.id;
                    const membros = parseMembros(r.membros);
                    const hasDraft = Boolean(dtsDrafts[`dts_${r.id}`]);

                    return (
                      <tr key={r.id} className="align-top hover:bg-[#F5F8F3]">
                        <td className="px-4 py-3">
                          {isInline ? (
                            <input
                              type="text"
                              value={inlineForm.dts ?? r.dts}
                              onChange={(e) => setInlineForm((p) => ({ ...p, dts: e.target.value }))}
                              className="w-full rounded border border-[#B9C7B2] px-2 py-1 text-xs"
                            />
                          ) : (
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="font-serif-title font-semibold text-[#1B4332]">{r.dts}</div>
                              <CopyButton value={r.dts} title="Copiar identificação da DTS" />
                            </div>
                          )}
                          {hasDraft && (
                            <div className="mt-1 text-[11px] font-semibold text-[#8A6508]">
                              · Rascunho pendente
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[#1B2A1E]">
                          {isInline ? (
                            <textarea
                              rows={2}
                              value={inlineForm.assunto ?? r.assunto}
                              onChange={(e) => setInlineForm((p) => ({ ...p, assunto: e.target.value }))}
                              className="w-full rounded border border-[#B9C7B2] px-2 py-1 text-xs"
                            />
                          ) : (
                            r.assunto
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#46584A]">
                          {isInline ? (
                            <input
                              type="text"
                              value={inlineForm.interessado ?? r.interessado}
                              onChange={(e) => setInlineForm((p) => ({ ...p, interessado: e.target.value }))}
                              className="w-full rounded border border-[#B9C7B2] px-2 py-1 text-xs"
                            />
                          ) : (
                            <div>{r.interessado}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {membros.length > 0 ? (
                              membros.map((m, idx) => (
                                <div
                                  key={`${m.nome}-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5F8F3] pb-1 last:border-none last:pb-0"
                                >
                                  <span className="min-w-0 text-xs font-medium text-[#0C1A10]">
                                    {m.nome}
                                    {m.vinc && (
                                      <span className="ml-1 text-[11px] text-[#8A6508]">({m.vinc})</span>
                                    )}
                                  </span>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {m.siape && (
                                      <span className="inline-flex items-center gap-1 font-mono-tab text-[11px] text-[#6B7A6E]">
                                        {m.siape}
                                        <CopyButton value={m.siape} title={`Copiar SIAPE de ${m.nome}`} />
                                      </span>
                                    )}
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${roleTone(m.papel)}`}
                                    >
                                      {m.papel}
                                    </span>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <span className="text-xs text-[#6B7A6E]">{r.membros || '—'}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Situação da ${r.dts}`}
                            value={r.controle}
                            onChange={(e) => {
                              const nextStatus = e.target.value as DtsControle;
                              onSaveDts({ ...r, controle: nextStatus });
                              notify(`${r.dts.split(',')[0]} marcada como ${nextStatus}.`);
                            }}
                            className={`w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold ${controleClass(r.controle)}`}
                          >
                            <option value="EM CONSTRUÇÃO">EM CONSTRUÇÃO</option>
                            <option value="ENVIADA">ENVIADA</option>
                            <option value="PUBLICADA">PUBLICADA</option>
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-center gap-1.5">
                            <div className="flex items-center justify-center gap-1">
                              {isInline ? (
                                <button
                                  type="button"
                                  title="Salvar edição rápida"
                                  onClick={() => {
                                    onSaveDts({ ...r, ...inlineForm });
                                    setEditingInlineId(null);
                                    notify('Edição rápida salva.');
                                  }}
                                  className="rounded-lg bg-[#1B4332] p-1.5 text-white hover:bg-[#2F6B4F]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  title="Editar formulário completo"
                                  onClick={() => startEditDts(r)}
                                  onDoubleClick={() => {
                                    setEditingInlineId(r.id);
                                    setInlineForm({ dts: r.dts, assunto: r.assunto, interessado: r.interessado });
                                  }}
                                  className="rounded-lg border border-[#D9E3D3] p-1.5 text-[#1B4332] hover:bg-[#ECF2E8]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Excluir DTS"
                                onClick={async () => {
                                  const ok = await confirmDialog(
                                    'Excluir DTS',
                                    `Deseja remover definitivamente "${r.dts}" do controle?`,
                                    true
                                  );
                                  if (ok) {
                                    onDeleteDts(r.id);
                                    notify('DTS removida.');
                                  }
                                }}
                                className="rounded-lg border border-[#D9E3D3] p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenInGedoc(r)}
                              title="Pré-editar DTS no padrão Manual UFF (GEDOC) e salvar no Drive"
                              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[#B9C7B2] bg-[#DCEFE2]/60 px-2 py-1 text-[11px] font-semibold text-[#173A2A] hover:bg-[#1B4332] hover:text-white"
                            >
                              <FileOutput className="h-3 w-3" />
                              Pré-editar &amp; Drive
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#6B7A6E]">
                        <p>
                          {busca || filtroControle
                            ? 'Nenhuma DTS encontrada para os filtros aplicados.'
                            : 'Nenhuma Determinação de Serviço registrada na base atual.'}
                        </p>
                        <div className="mt-3 flex flex-wrap justify-center gap-2">
                          {(busca || filtroControle) && (
                            <button
                              type="button"
                              onClick={() => {
                                setBusca('');
                                setFiltroControle('');
                              }}
                              className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                            >
                              Limpar filtros
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={startNewDts}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Cadastrar Nova DTS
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

      {/* TAB 2: NOVA / EDITAR DTS (CONFIGURAÇÃO ORIGINAL SEM SEI) */}
      {subTab === 'editor' && (
        <form onSubmit={handleSaveEditor} className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2E8] pb-4">
            <div>
              <h3 className="font-serif-title text-xl font-semibold text-[#0C1A10]">
                {editingId ? `Editar ${dtsTexto || 'DTS'}` : 'Cadastrar Nova DTS'}
              </h3>
              <p className="text-xs text-[#46584A]">
                Rascunhos são salvos automaticamente. Papéis padronizados: Presidente, Membro e Suplente.
              </p>
            </div>
            {hasSavedDraft && (
              <div className="flex items-center gap-3 rounded-lg bg-[#FBEFC9] px-3 py-1.5 text-xs text-[#8A6508]">
                <span>Rascunho automático ativo</span>
                <button
                  type="button"
                  onClick={() => {
                    onSaveDraft(draftKey, null);
                    notify('Rascunho descartado.');
                  }}
                  className="font-semibold underline"
                >
                  Descartar
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Número rápido</label>
              <input
                type="text"
                value={num}
                onChange={(e) => handleNumOrDateChange(e.target.value, dataDts)}
                placeholder="Ex.: 04"
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Data da DTS</label>
              <input
                type="date"
                value={dataDts}
                onChange={(e) => handleNumOrDateChange(num, e.target.value)}
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Identificação Oficial *</label>
              <input
                type="text"
                required
                value={dtsTexto}
                onChange={(e) => {
                  setDtsTexto(e.target.value);
                  persistDraft({ dts: e.target.value });
                }}
                placeholder="DTS-SSN nº 04/2026, de 22/05/2026"
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Assunto / Finalidade da Comissão *</label>
              <input
                type="text"
                required
                value={assunto}
                onChange={(e) => {
                  setAssunto(e.target.value);
                  persistDraft({ assunto: e.target.value });
                }}
                placeholder="Ex.: Banca Examinadora de Seleção Simplificada…"
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">Controle</label>
              <select
                value={controle}
                onChange={(e) => setControle(e.target.value as DtsControle)}
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-semibold"
              >
                <option value="EM CONSTRUÇÃO">EM CONSTRUÇÃO</option>
                <option value="ENVIADA">ENVIADA</option>
                <option value="PUBLICADA">PUBLICADA</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#46584A]">
                {modo === 'interessado' ? 'Interessado' : 'Motivo / Deliberação'}
              </label>
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    checked={modo === 'interessado'}
                    onChange={() => {
                      setModo('interessado');
                      persistDraft({ modo: 'interessado' });
                    }}
                  />
                  Interessado
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="radio"
                    checked={modo === 'motivo'}
                    onChange={() => {
                      setModo('motivo');
                      setShowNovoInteressado(false);
                      persistDraft({ modo: 'motivo' });
                    }}
                  />
                  Motivo
                </label>
              </div>
            </div>

            {modo === 'interessado' ? (
              <div className="space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    aria-label="Selecionar docente ou interessado"
                    value={showNovoInteressado ? '__NOVO__' : interessado}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__NOVO__') {
                        setShowNovoInteressado(true);
                        return;
                      }
                      setShowNovoInteressado(false);
                      setInteressado(val);
                      persistDraft({ interessado: val });
                    }}
                    className="flex-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm text-[#0C1A10]"
                  >
                    <option value="">Selecionar docente interessado do cadastro SSN…</option>
                    <optgroup label="Docentes SSN">
                      {docentes.map((d) => (
                        <option key={d.id} value={d.nome}>
                          {d.nome} (SIAPE {d.siape})
                        </option>
                      ))}
                    </optgroup>
                    {interessadosOpcoesExtras.length > 0 && (
                      <optgroup label="Outros interessados cadastrados / informados">
                        {interessadosOpcoesExtras.map((extra) => (
                          <option key={extra} value={extra}>
                            {extra}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__NOVO__">+ Adicionar interessado novo não cadastrado…</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowNovoInteressado((v) => !v)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-3 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {showNovoInteressado ? 'Cancelar novo' : '+ Interessado não cadastrado'}
                  </button>
                </div>

                {showNovoInteressado && (
                  <div className="flex flex-col gap-2 rounded-lg border border-dashed border-[#D4A017] bg-[#F5F8F3] p-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={novoInteressadoNome}
                      onChange={(e) => setNovoInteressadoNome(e.target.value)}
                      placeholder="Nome do interessado novo não cadastrado (ex.: setor, discente ou externo)…"
                      className="flex-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nomeLimpo = novoInteressadoNome.trim();
                        if (!nomeLimpo) {
                          notify('Informe o nome do novo interessado.', 'warn');
                          return;
                        }
                        setCustomInteressados((prev) =>
                          prev.some((p) => normalizeText(p) === normalizeText(nomeLimpo))
                            ? prev
                            : [...prev, nomeLimpo]
                        );
                        setInteressado(nomeLimpo);
                        persistDraft({ interessado: nomeLimpo });
                        setNovoInteressadoNome('');
                        setShowNovoInteressado(false);
                        notify(`Interessado "${nomeLimpo}" selecionado.`);
                      }}
                      className="rounded-lg bg-[#1B4332] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                    >
                      Incluir interessado
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <input
                type="text"
                value={interessado}
                onChange={(e) => {
                  setInteressado(e.target.value);
                  persistDraft({ interessado: e.target.value });
                }}
                placeholder="Ex.: Deliberação da 2ª Plenária Ordinária, Seleção Simplificada…"
                className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
            )}
          </div>

          {/* Assistente de Membros */}
          <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                Assistente de Montagem da Comissão
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowExternoForm((v) => !v)}
                  className="text-xs font-semibold text-[#2F6B4F] hover:underline"
                >
                  {showExternoForm ? 'Ocultar membro externo' : '+ Incluir não-docente (Aluno/Servidor/Externo)'}
                </button>
                <button
                  type="button"
                  onClick={sortPresidenteFirst}
                  className="rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  Presidente no topo
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <select
                value={selDocenteNome}
                onChange={(e) => setSelDocenteNome(e.target.value)}
                className="sm:col-span-6 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm"
              >
                <option value="">Selecionar docente do cadastro SSN…</option>
                {docentes.map((d) => (
                  <option key={d.id} value={d.nome}>
                    {d.nome} (SIAPE {d.siape})
                  </option>
                ))}
              </select>
              <select
                value={selPapel}
                onChange={(e) => setSelPapel(e.target.value as 'Presidente' | 'Membro' | 'Suplente')}
                className="sm:col-span-4 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-sm"
              >
                <option value="Presidente">Presidente</option>
                <option value="Membro">Membro</option>
                <option value="Suplente">Suplente</option>
              </select>
              <button
                type="button"
                onClick={handleAddDocenteToComissao}
                className="sm:col-span-2 rounded-lg bg-[#2F6B4F] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1B4332]"
              >
                Incluir
              </button>
            </div>

            {showExternoForm && (
              <div className="rounded-lg border border-dashed border-[#D4A017] bg-[#FFFFFF] p-3 space-y-2.5">
                <div className="text-xs font-medium text-[#8A6508]">
                  Adicionar discente, técnico administrativo ou avaliador externo
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={extNome}
                    onChange={(e) => setExtNome(e.target.value)}
                    placeholder="Nome completo"
                    className="sm:col-span-4 rounded border border-[#D9E3D3] px-2.5 py-1.5 text-sm"
                  />
                  <select
                    value={extVinc}
                    onChange={(e) => setExtVinc(e.target.value as 'Aluno' | 'Servidor' | 'Externo')}
                    className="sm:col-span-2 rounded border border-[#D9E3D3] px-2.5 py-1.5 text-sm"
                  >
                    <option value="Aluno">Aluno</option>
                    <option value="Servidor">Servidor</option>
                    <option value="Externo">Externo</option>
                  </select>
                  <input
                    type="text"
                    value={extSiape}
                    onChange={(e) => setExtSiape(e.target.value)}
                    placeholder="SIAPE / Matrícula"
                    className="sm:col-span-3 rounded border border-[#D9E3D3] px-2.5 py-1.5 text-sm"
                  />
                  <select
                    value={extPapel}
                    onChange={(e) => setExtPapel(e.target.value as 'Presidente' | 'Membro' | 'Suplente')}
                    className="sm:col-span-2 rounded border border-[#D9E3D3] px-2.5 py-1.5 text-sm"
                  >
                    <option value="Presidente">Presidente</option>
                    <option value="Membro">Membro</option>
                    <option value="Suplente">Suplente</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddExternoToComissao}
                    className="sm:col-span-1 rounded bg-[#1B4332] px-2 py-1.5 text-xs font-semibold text-white"
                  >
                    OK
                  </button>
                </div>
                {externos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {externos.map((ex, i) => (
                      <button
                        key={`${ex.nome}-${i}`}
                        type="button"
                        onClick={() =>
                          appendMemberLine(
                            `${ex.nome} (${ex.vinc})${ex.siape ? ` (SIAPE ${ex.siape})` : ''} – ${extPapel}`
                          )
                        }
                        className="rounded border border-[#D9E3D3] bg-[#F5F8F3] px-2 py-1 text-xs text-[#1B2A1E] hover:bg-[#ECF2E8]"
                      >
                        + {ex.nome} ({ex.vinc})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Texto estruturado de membros (1 por linha)
                </label>
                <textarea
                  rows={5}
                  value={membrosRaw}
                  onChange={(e) => {
                    setMembrosRaw(e.target.value);
                    persistDraft({ membros: e.target.value });
                  }}
                  placeholder="Ana Lúcia Pereira (SIAPE 1234567) – Presidente"
                  className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-2 text-xs leading-relaxed"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Prévia Estruturada ({parsedMembers.length} reconhecido(s))
                </label>
                <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-2.5">
                  {parsedMembers.map((m, idx) => (
                    <div
                      key={`${m.nome}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F8F3] px-2.5 py-1.5 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-[#0C1A10]">{m.nome}</span>
                        <span className="ml-1.5 text-[#6B7A6E]">· {m.papel}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveMemberLine(idx, -1)}
                          aria-label="Mover para cima"
                          className="rounded p-1 hover:bg-[#ECF2E8]"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMemberLine(idx, 1)}
                          aria-label="Mover para baixo"
                          className="rounded p-1 hover:bg-[#ECF2E8]"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeMemberLine(idx)}
                          aria-label="Remover membro"
                          className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {parsedMembers.length === 0 && (
                    <div className="py-4 text-center text-xs text-[#6B7A6E]">
                      Nenhum membro estruturado identificado ainda.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {comissaoWarnings.length > 0 && (
              <div className="rounded-lg border border-[#E6CE8A] bg-[#FBEFC9] px-3 py-2 text-xs text-[#8A6508]">
                {comissaoWarnings.map((w, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECF2E8] pt-4">
            <button
              type="button"
              onClick={handlePreEditInGedocFromForm}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2F6B4F] bg-[#DCEFE2] px-4 py-2 text-sm font-semibold text-[#173A2A] hover:bg-[#1B4332] hover:text-white"
            >
              <FileOutput className="h-4 w-4" />
              Pré-editar DTS &amp; Salvar no Drive (GEDOC)
            </button>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setSubTab('tabela')}
                className="rounded-lg border border-[#D9E3D3] px-4 py-2 text-sm font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
              >
                Voltar à tabela
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1B4332] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
              >
                {editingId ? 'Salvar Alterações' : 'Registrar DTS'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: IMPRESSÃO OFICIAL */}
      {subTab === 'impressao' && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-end justify-between gap-4 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Escopo do Relatório</label>
                <select
                  value={printMode}
                  onChange={(e) => setPrintMode(e.target.value as 'todas' | 'ano' | 'docente')}
                  className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                >
                  <option value="todas">Todas as DTSs cadastradas</option>
                  <option value="ano">Por ano específico</option>
                  <option value="docente">Por participação de docente</option>
                </select>
              </div>
              {printMode === 'ano' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Ano</label>
                  <select
                    value={printAno}
                    onChange={(e) => setPrintAno(e.target.value)}
                    className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                  >
                    {anosDisponiveis.map((a) => (
                      <option key={a} value={String(a)}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {printMode === 'docente' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Docente</label>
                  <select
                    value={printDocente}
                    onChange={(e) => setPrintDocente(e.target.value)}
                    className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                  >
                    <option value="">Selecione um docente…</option>
                    {docentes.map((d) => (
                      <option key={d.id} value={d.nome}>
                        {d.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Printer className="h-4 w-4" />
              Imprimir / Salvar PDF
            </button>
          </div>

          <div className="a4-sheet mx-auto">
            <TimbreUffBrasao />
            <div className="border-b-2 border-[#1B4332] pb-3 text-center">
              <h1 className="font-serif-title text-lg font-bold text-[#0C1A10]">
                Relatório Oficial de DTSs e Comissões
              </h1>
              <div className="mt-0.5 text-xs text-[#46584A]">
                Filtro: {printMode === 'todas' ? 'Todas' : printMode === 'ano' ? `Ano ${printAno}` : `Docente ${printDocente || '—'}`} · Emitido em {new Date().toLocaleDateString('pt-BR')} · Total: {printRows.length} ato(s)
              </div>
            </div>

            <table className="a4-table mt-4">
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>DTS-SSN</th>
                  <th style={{ width: '22%' }}>Assunto</th>
                  <th style={{ width: '16%' }}>Interessado</th>
                  <th style={{ width: '30%' }}>Membros</th>
                  <th style={{ width: '12%' }}>Controle</th>
                </tr>
              </thead>
              <tbody>
                {printRows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.dts}</td>
                    <td>{r.assunto}</td>
                    <td>{r.interessado}</td>
                    <td className="whitespace-pre-line text-[9pt]">{r.membros}</td>
                    <td className="text-center font-semibold">{r.controle}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="total-row">
                  <td colSpan={4}>TOTAL GERAL DE DETERMINAÇÕES DE SERVIÇO LISTADAS</td>
                  <td className="text-center">{printRows.length}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Modal rápido "+ Novo docente" (para gestão completa de docentes acesse GEDOC > Configuração da Unidade) */}
      <AnimatePresence>
        {novoDocModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Cadastrar Novo Docente SSN"
            onClick={(e) => {
              if (e.target === e.currentTarget) setNovoDocModalOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C1A10]/45 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-md rounded-2xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-[#ECF2E8] pb-3">
                <h3 className="flex items-center gap-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
                  <UserPlus className="h-4 w-4 text-[#2F6B4F]" />
                  Novo Docente SSN
                </h3>
              <button
                type="button"
                onClick={() => setNovoDocModalOpen(false)}
                className="rounded p-1 text-[#6B7A6E] hover:bg-[#ECF2E8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-[#46584A]">
              Para editar ou remover docentes e externos já cadastrados, utilize o botão{' '}
              <strong>Configuração da Unidade</strong> no módulo GEDOC Oficial.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!novoDocNome.trim() || !novoDocSiape.trim()) {
                  notify('Informe nome e SIAPE do docente.', 'warn');
                  return;
                }
                onAddDocente({
                  nome: novoDocNome.trim(),
                  siape: novoDocSiape.trim(),
                  email: novoDocEmail.trim() || undefined,
                  categoria: novoDocCat,
                  status: 'Ativo',
                });
                setNovoDocNome('');
                setNovoDocSiape('');
                setNovoDocEmail('');
                setNovoDocModalOpen(false);
                notify('Docente adicionado à base unificada.');
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={novoDocNome}
                  onChange={(e) => setNovoDocNome(e.target.value)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">SIAPE *</label>
                <input
                  type="text"
                  required
                  value={novoDocSiape}
                  onChange={(e) => setNovoDocSiape(e.target.value)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">E-mail institucional</label>
                <input
                  type="email"
                  value={novoDocEmail}
                  onChange={(e) => setNovoDocEmail(e.target.value)}
                  placeholder="docente@id.uff.br"
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Vínculo</label>
                <select
                  value={novoDocCat}
                  onChange={(e) => setNovoDocCat(e.target.value as 'Efetivo' | 'Substituto' | 'Visitante')}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                >
                  <option value="Efetivo">Efetivo</option>
                  <option value="Substituto">Substituto</option>
                  <option value="Visitante">Visitante</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNovoDocModalOpen(false)}
                  className="rounded-lg border border-[#D9E3D3] px-4 py-2 text-sm text-[#1B2A1E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
                >
                  Cadastrar Docente
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
