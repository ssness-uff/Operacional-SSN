import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CalendarDays,
  CornerDownLeft,
  Database,
  Download,
  FileText,
  GitCompare,
  GraduationCap,
  LayoutDashboard,
  Package,
  ScrollText,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import type { DtsRecord, ModuleId, OperacionalStore, PlenariaReuniao } from '../../types/ssn';
import { TIPOS_GEDOC } from '../../data/seedData';
import { formatDataBR, normalizeText } from '../../utils/ssnRules';

interface CommandItem {
  id: string;
  grupo: string;
  titulo: string;
  subtitulo: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
  onExecute: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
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
  onDownloadZip: () => void;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  store,
  onNavigate,
  onOpenDtsInGedoc,
  onOpenPlenariaInGedoc,
  onOpenConcursoInGedoc,
  onDownloadZip,
  notify,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      // Módulos
      {
        id: 'nav-dashboard',
        grupo: 'Módulos',
        titulo: 'Visão Geral',
        subtitulo: 'Painel integrado e fluxos entre módulos',
        keywords: 'inicio dashboard painel visao geral',
        icon: LayoutDashboard,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-dts',
        grupo: 'Módulos',
        titulo: 'DTSs & Comissões',
        subtitulo: `${store.dtsList.length} determinação(ões) de serviço registradas`,
        keywords: 'dts comissoes portaria determinacao servico',
        icon: ScrollText,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('dts'),
      },
      {
        id: 'nav-gedoc',
        grupo: 'Módulos',
        titulo: 'GEDOC Oficial',
        subtitulo: `${TIPOS_GEDOC.length} espécies Manual UFF · ${store.gedocDocs.length} salvos`,
        keywords: 'gedoc oficio despacho ata declaracao edital parecer',
        icon: FileText,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('gedoc'),
      },
      {
        id: 'nav-plenarias',
        grupo: 'Módulos',
        titulo: 'Plenárias SSN',
        subtitulo: `${store.plenarias.length} reunião(ões) · Pautas e pastas Drive`,
        keywords: 'plenaria reuniao pauta convocacao ata assinatura',
        icon: CalendarDays,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('plenarias'),
      },
      {
        id: 'nav-concursos',
        grupo: 'Módulos',
        titulo: 'Concursos & Seleções',
        subtitulo: `${Object.keys(store.certames).length} certame(s) · Barema e checklist`,
        keywords: 'concurso selecao simplificada edital banca candidato barema',
        icon: GraduationCap,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('concursos'),
      },
      {
        id: 'nav-patrimonio',
        grupo: 'Módulos',
        titulo: 'Patrimônio & Compras',
        subtitulo: `${store.patrimonio.length} item(ns) no inventário e compras`,
        keywords: 'patrimonio bens compras tombamento sala 516 chefia',
        icon: Package,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('patrimonio'),
      },
      {
        id: 'nav-relatorios',
        grupo: 'Módulos',
        titulo: 'Relatórios & Cruzamentos',
        subtitulo: 'Rastreabilidade cruzada, carga docente e impressão A4',
        keywords: 'relatorio cruzamento carga docente auditoria csv imprimir',
        icon: GitCompare,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('relatorios'),
      },
      {
        id: 'nav-planilhas',
        grupo: 'Módulos',
        titulo: 'Planilhas & Bases',
        subtitulo: 'Google Sheets, Drive, Code.gs, Backup JSON e códigos',
        keywords: 'planilha sheets drive code.gs apps script backup zip json',
        icon: Database,
        hint: 'Ir para módulo',
        onExecute: () => onNavigate('planilhas'),
      },
      // Ação rápida ZIP
      {
        id: 'act-zip',
        grupo: 'Ações Rápidas',
        titulo: 'Baixar Código Completo (.zip)',
        subtitulo: 'Gerar pacote completo dos códigos-fonte e Code.gs em memória',
        keywords: 'baixar download zip codigo fonte exportar integracao',
        icon: Download,
        hint: 'Exportar .zip',
        onExecute: () => onDownloadZip(),
      },
    ];

    // DTSs
    store.dtsList.slice(0, 20).forEach((d) => {
      items.push({
        id: `dts-${d.id}`,
        grupo: 'DTSs & Comissões',
        titulo: d.dts,
        subtitulo: `${d.assunto} · ${d.controle}`,
        keywords: `${d.dts} ${d.assunto} ${d.interessado} ${d.membros} ${d.controle}`,
        icon: ScrollText,
        hint: 'Pré-editar no GEDOC',
        onExecute: () => onOpenDtsInGedoc(d),
      });
    });

    // Plenárias
    store.plenarias.slice(0, 10).forEach((p) => {
      items.push({
        id: `plen-${p.id}`,
        grupo: 'Plenárias SSN',
        titulo: `${p.numero}ª Reunião Plenária ${p.tipo} (${formatDataBR(p.data)})`,
        subtitulo: `${p.local} · ${p.pontosPauta.length} ponto(s) de pauta`,
        keywords: `plenaria ${p.numero} ${p.tipo} ${p.data} ${p.pontosPauta.join(' ')}`,
        icon: CalendarDays,
        hint: 'Gerar Pauta no GEDOC',
        onExecute: () => onOpenPlenariaInGedoc(p, 'pauta_plenaria'),
      });
    });

    // Concursos
    Object.values(store.certames).forEach((cert) => {
      items.push({
        id: `conc-${cert.params.certameId}`,
        grupo: 'Concursos & Seleções',
        titulo: `${cert.params.edital} · ${cert.params.certameLabel}`,
        subtitulo: `SEI ${cert.params.sei} · ${cert.candidates.length} candidato(s)`,
        keywords: `${cert.params.edital} ${cert.params.sei} ${cert.params.area} ${cert.params.certameLabel}`,
        icon: GraduationCap,
        hint: 'Lista de Notas (GEDOC)',
        onExecute: () => onOpenConcursoInGedoc(cert.params.certameId, 'lista_notas'),
      });
    });

    // Docentes
    store.docentes.forEach((doc) => {
      items.push({
        id: `doc-${doc.id}`,
        grupo: 'Docentes SSN',
        titulo: doc.nome,
        subtitulo: `SIAPE ${doc.siape}${doc.email ? ` · ${doc.email}` : ''}${doc.status ? ` · ${doc.status}` : ''}`,
        keywords: `${doc.nome} ${doc.siape} ${doc.email || ''} ${doc.categoria || ''}`,
        icon: UserCheck,
        hint: 'Copiar SIAPE',
        onExecute: async () => {
          try {
            await navigator.clipboard.writeText(doc.siape);
            notify(`SIAPE ${doc.siape} (${doc.nome}) copiado.`);
          } catch {
            notify(`${doc.nome} — SIAPE ${doc.siape}`, 'info');
          }
        },
      });
    });

    // Documentos salvos GEDOC
    store.gedocDocs.slice(0, 12).forEach((g) => {
      items.push({
        id: `gedoc-${g.id}`,
        grupo: 'Documentos GEDOC Salvos',
        titulo: g.nome,
        subtitulo: `${g.tipo.toUpperCase()} · ${g.finalidade}`,
        keywords: `${g.nome} ${g.tipo} ${g.finalidade} ${g.linkedSei || ''}`,
        icon: FileText,
        hint: 'Abrir GEDOC',
        onExecute: () => onNavigate('gedoc'),
      });
    });

    return items;
  }, [store, onNavigate, onOpenDtsInGedoc, onOpenPlenariaInGedoc, onOpenConcursoInGedoc, onDownloadZip, notify]);

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return allItems.slice(0, 14);
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = normalizeText(`${item.grupo} ${item.titulo} ${item.subtitulo} ${item.keywords}`);
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 18);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onExecute();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-cmd-idx="${activeIndex}"]`);
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          className="no-print fixed inset-0 z-50 flex items-start justify-center bg-[#0C1A10]/45 px-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Busca rápida Operacional SSN"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#D7E2D4] bg-[#FFFFFF] shadow-lg"
          >
            {/* Input Bar */}
            <div className="flex items-center gap-2.5 border-b border-[#D9E3D3] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[#2F6B4F]" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ir para módulo, buscar DTS, docente (SIAPE), plenária ou concurso…"
                className="min-w-0 flex-1 bg-transparent text-sm text-[#0C1A10] placeholder-[#6B7A6E] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar busca"
                className="rounded-md border border-[#D9E3D3] bg-[#F5F8F3] px-1.5 py-0.5 font-mono-tab text-[10px] font-semibold text-[#46584A] hover:bg-[#ECF2E8]"
              >
                ESC
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="rounded p-1 text-[#6B7A6E] hover:bg-[#ECF2E8] hover:text-[#0C1A10]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Results */}
            <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-[#1B2A1E]">
                    Nenhum resultado para &ldquo;{query}&rdquo;
                  </p>
                  <p className="mt-1 text-xs text-[#6B7A6E]">
                    Tente buscar pelo número da DTS, nome/SIAPE de docente, edital ou nome do módulo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="mt-3 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#ECF2E8]"
                  >
                    Limpar busca
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {filtered.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-cmd-idx={idx}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          item.onExecute();
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left ${
                          active ? 'bg-[#DCEFE2]/75 text-[#0C1A10]' : 'text-[#1B2A1E] hover:bg-[#F5F8F3]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                              active
                                ? 'border-[#2F6B4F] bg-[#1B4332] text-[#F5DF95]'
                                : 'border-[#D9E3D3] bg-[#F5F8F3] text-[#2F6B4F]'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-semibold">{item.titulo}</span>
                              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[#6B7A6E]">
                                {item.grupo}
                              </span>
                            </div>
                            <p className="truncate text-xs text-[#46584A]">{item.subtitulo}</p>
                          </div>
                        </div>
                        {item.hint && (
                          <span className="hidden shrink-0 items-center gap-1 text-[11px] font-medium text-[#2F6B4F] sm:inline-flex">
                            {item.hint}
                            <ArrowRight className="h-3 w-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer hints */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECF2E8] bg-[#F5F8F3] px-4 py-2 text-[11px] text-[#6B7A6E]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-1 font-mono-tab text-[10px]">
                    ↑↓
                  </kbd>
                  Navegar
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="inline-flex items-center rounded border border-[#D9E3D3] bg-[#FFFFFF] px-1 font-mono-tab text-[10px]">
                    <CornerDownLeft className="h-2.5 w-2.5" />
                  </kbd>
                  Executar
                </span>
              </div>
              <span className="tabular-nums">{filtered.length} item(ns) exibido(s)</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
