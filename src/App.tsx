import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import {
  CalendarDays,
  Database,
  Download,
  FileText,
  GitCompare,
  GraduationCap,
  LayoutDashboard,
  Menu,
  Package,
  ScrollText,
  Search,
  X,
} from 'lucide-react';
import type {
  DtsRecord,
  ModuleId,
  OperacionalStore,
  PlenariaReuniao,
  PontoPlenariaItem,
} from './types/ssn';
import { createEmptyCleanStore, createInitialStore } from './data/seedData';
import { loadOperacionalStore, saveOperacionalStore } from './services/appsScriptBridge';
import { CommandPalette } from './components/ui/CommandPalette';
import { DialogModal, type DialogRequest } from './components/ui/DialogModal';
import { ToastContainer, type ToastMessage } from './components/ui/ToastContainer';
import { DashboardModule } from './components/modules/DashboardModule';
import { DtsModule } from './components/modules/DtsModule';
import { GedocModule, type GedocIncomingDraft } from './components/modules/GedocModule';
import { PlenariasModule } from './components/modules/PlenariasModule';
import { ConcursosModule } from './components/modules/ConcursosModule';
import { PatrimonioModule } from './components/modules/PatrimonioModule';
import { RelatoriosModule } from './components/modules/RelatoriosModule';
import { PlanilhasHubModule } from './components/modules/PlanilhasHubModule';
import { fmtBR, formatDataBR, calcularMediaFinal } from './utils/ssnRules';
import { downloadProjectZip } from './utils/zipExport';

const NAV_ITEMS: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'dts', label: 'DTSs & Comissões', icon: ScrollText },
  { id: 'gedoc', label: 'GEDOC Oficial', icon: FileText },
  { id: 'plenarias', label: 'Plenárias SSN', icon: CalendarDays },
  { id: 'concursos', label: 'Concursos & Seleções', icon: GraduationCap },
  { id: 'patrimonio', label: 'Patrimônio & Compras', icon: Package },
  { id: 'relatorios', label: 'Relatórios & Cruzamentos', icon: GitCompare },
  { id: 'planilhas', label: 'Planilhas & Bases', icon: Database },
];

export default function App() {
  const [store, setStore] = useState<OperacionalStore>(() => loadOperacionalStore());
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [incomingGedoc, setIncomingGedoc] = useState<GedocIncomingDraft | null>(null);
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const toastTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    saveOperacionalStore(store);
  }, [store]);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = useCallback((text: string, tone: 'ok' | 'warn' | 'err' | 'info' = 'ok') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(timer);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
    toastTimersRef.current.add(timer);
  }, []);

  const confirmDialog = useCallback((title: string, message: string, danger = false) => {
    return new Promise<boolean>((resolve) => {
      setDialog({
        id: `dlg-${Date.now()}`,
        mode: 'confirm',
        title,
        message,
        danger,
        onResolve: (res) => resolve(Boolean(res)),
      });
    });
  }, []);

  const promptDialog = useCallback((title: string, message: string, defaultVal = '') => {
    return new Promise<string | null>((resolve) => {
      setDialog({
        id: `dlg-${Date.now()}`,
        mode: 'prompt',
        title,
        message,
        defaultValue: defaultVal,
        onResolve: (res) => resolve(typeof res === 'string' && res ? res : null),
      });
    });
  }, []);

  // Cross-module Handoff: DTS -> GEDOC (sem SEI, conforme manual e planilha original)
  const openDtsInGedoc = useCallback(
    (dts: DtsRecord) => {
      const m = dts.dts.match(/n[ºo°]\s*(\d+)/i);
      const numero = m ? Number(m[1]) : store.gedocDocs.length + 1;
      const lines = dts.membros
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const paragrafos = [
        `I – Designar para comporem a comissão referente a "${dts.assunto}": ${lines.join('; ') || 'membros a definir'}.`,
        'II – Esta Determinação de Serviço entra em vigor na data de sua publicação no Boletim de Serviço da UFF.',
      ];
      setIncomingGedoc({
        nonce: Date.now(),
        tipo: 'dts',
        nome: `${dts.dts.split(',')[0]} — ${dts.assunto}`,
        finalidade: dts.assunto,
        linkedDtsId: dts.id,
        payload: {
          siglaDTS: 'SSN',
          numero,
          ementa: `Designa comissão para ${dts.assunto}.`,
          preambulo: dts.interessado
            ? `considerando o constante no expediente "${dts.interessado}", no uso de suas atribuições legais,`
            : 'no uso de suas atribuições legais e estatutárias,',
          paragrafos,
        },
      });
      setActiveModule('gedoc');
      notify(`DTS "${dts.dts.split(',')[0]}" carregada no Editor GEDOC para pré-edição e Drive.`);
    },
    [store.gedocDocs.length, notify]
  );

  // Cross-module Handoff: GEDOC DTS -> Controle de DTSs (sem vínculo primário SEI)
  const registerDtsFromGedoc = useCallback(
    (info: {
      gedocId: string;
      dtsTexto: string;
      assunto: string;
      interessado: string;
      membros: string;
    }) => {
      setStore((prev) => {
        const nextId = prev.dtsList.reduce((mx, d) => Math.max(mx, d.id), 0) + 1;
        const newRecord: DtsRecord = {
          id: nextId,
          dts: info.dtsTexto,
          assunto: info.assunto,
          interessado: info.interessado,
          membros: info.membros,
          controle: 'EM CONSTRUÇÃO',
          gedocId: info.gedocId,
          atualizadoEm: new Date().toISOString().slice(0, 10),
        };
        return {
          ...prev,
          dtsList: [newRecord, ...prev.dtsList],
          gedocDocs: prev.gedocDocs.map((g) =>
            g.id === info.gedocId ? { ...g, linkedDtsId: nextId } : g
          ),
        };
      });
      notify('DTS registrada na tabela de Controle de DTSs e Comissões!');
    },
    [notify]
  );

  // Cross-module Handoff: Plenária -> GEDOC (Pauta, Convocação, Lista de Assinatura ou Ata — pauta separada da lista!)
  const openPlenariaInGedoc = useCallback(
    (
      plenaria: PlenariaReuniao,
      tipoDoc: 'pauta_plenaria' | 'convocacao' | 'lista_plenaria' | 'ata'
    ) => {
      const dataPontosBR = formatDataBR(plenaria.data).replace(/\//g, '.');
      const tituloPauta = `Pauta da Plenária ${plenaria.tipo} ${plenaria.numero}, ${dataPontosBR}`;

      const pontosEstruturados: PontoPlenariaItem[] = plenaria.pontosPauta.map((titulo, i) => ({
        id: `pt-plen-${plenaria.id}-${i}`,
        ordem: i + 1,
        titulo,
        tipo: 'Deliberação',
        relator: 'Plenária SSN',
      }));

      const participantes = store.docentes.map((d) => ({
        nome: d.nome,
        ausente: d.status !== 'Ativo',
        motivoAusencia:
          d.status === 'Afastado'
            ? 'Afastamento para capacitação / pós-doutorado'
            : d.status === 'Licença'
              ? 'Licença médica / tratamento de saúde'
              : '',
      }));

      let payload: Record<string, unknown>;
      let nomeDoc: string;

      if (tipoDoc === 'pauta_plenaria') {
        nomeDoc = tituloPauta;
        payload = {
          titulo: tituloPauta,
          subtitulo: `Departamento de Serviço Social de Niterói — SSN/ESS/UFF`,
          numero: plenaria.numero,
          tipoPlenaria: plenaria.tipo,
          dataDoc: plenaria.data,
          horaInicio: plenaria.horario,
          localDetalhe: plenaria.local,
          pontosPlenaria: pontosEstruturados,
        };
      } else if (tipoDoc === 'convocacao') {
        nomeDoc = `Convocação — ${plenaria.numero}ª Plenária ${plenaria.tipo}`;
        const pautaEnumerada = plenaria.pontosPauta
          .map((pt, i) => `${i + 1}. ${pt}`)
          .join('\n');
        payload = {
          numero: Number(String(plenaria.numero).split('.')[0]) || 1,
          ano: Number(plenaria.ano) || new Date().getFullYear(),
          dataDoc: plenaria.data,
          subtitulo: `${plenaria.numero}ª Reunião Plenária ${plenaria.tipo} do Departamento de Serviço Social de Niterói`,
          convocados: 'Todos os docentes membros da Plenária Departamental do SSN',
          dataSessao: formatDataBR(plenaria.data),
          horaSessao: plenaria.horario,
          localSessao: plenaria.local,
          texto: `Ficam convocados(as) os(as) membros da Plenária Departamental para a ${plenaria.numero}ª Reunião Plenária ${plenaria.tipo}, a realizar-se em ${formatDataBR(plenaria.data)}, às ${plenaria.horario}, no(a) ${plenaria.local}, com a seguinte ordem do dia:\n${pautaEnumerada || '1. Expediente e comunicações.'}`,
        };
      } else if (tipoDoc === 'ata') {
        nomeDoc = `Ata — ${plenaria.numero}ª Plenária ${plenaria.tipo}`;
        payload = {
          numeroReuniao: plenaria.numero,
          tipoReuniao: plenaria.tipo,
          dataDoc: plenaria.data,
          horaReuniao: plenaria.horario,
          localReuniao: plenaria.local,
          pauta: plenaria.pontosPauta,
          decisoes: plenaria.pontosPauta.map((pt) => `${pt}: [registrar deliberação]`),
        };
      } else {
        // lista_plenaria — documento estritamente de assinaturas, SEM pontos de pauta
        nomeDoc = `Lista de Assinatura — ${plenaria.numero}ª Plenária ${plenaria.tipo}`;
        payload = {
          titulo: 'LISTA DE ASSINATURA EM PLENÁRIA',
          subtitulo: `${plenaria.numero}ª Reunião Plenária ${plenaria.tipo} — ${formatDataBR(plenaria.data)}`,
          numero: Number(String(plenaria.numero).split('.')[0]) || 1,
          ano: Number(plenaria.ano) || new Date().getFullYear(),
          dataDoc: plenaria.data,
          horaInicio: plenaria.horario,
          localDetalhe: plenaria.local,
          modo: 'preenchida',
          mostrarMotivo: 'sim',
          participantes,
        };
      }

      setIncomingGedoc({
        nonce: Date.now(),
        tipo: tipoDoc,
        nome: nomeDoc,
        finalidade: `Sessão de ${formatDataBR(plenaria.data)}`,
        linkedPlenariaId: plenaria.id,
        payload,
      });
      setActiveModule('gedoc');
      notify(`"${nomeDoc}" carregado no Editor GEDOC.`);
    },
    [store.docentes, notify]
  );

  // Cross-module Handoff: Concurso -> GEDOC
  const openConcursoInGedoc = useCallback(
    (certameId: string, tipoDoc: 'dts' | 'lista_presenca' | 'lista_notas' | 'ata') => {
      const cert = store.certames[certameId] || Object.values(store.certames)[0];
      if (!cert) return;

      if (tipoDoc === 'dts') {
        setIncomingGedoc({
          nonce: Date.now(),
          tipo: 'dts',
          nome: `DTS Banca Examinadora — ${cert.params.edital}`,
          finalidade: `Designação de banca para ${cert.params.area}`,
          linkedSei: cert.params.sei,
          payload: {
            siglaDTS: 'SSN',
            ementa: `Designa a Banca Examinadora do processo ${cert.params.edital} (${cert.params.area}).`,
            preambulo: `considerando o Processo SEI ${cert.params.sei}, no uso de suas atribuições legais,`,
            paragrafos: [
              `I – Designar a Banca Examinadora (${cert.params.tipoCertame === 'efetivo' ? '5 membros' : '3 membros'}) para atuar nas provas previstas para ${cert.params.datas} no ${cert.params.local}.`,
              'II – Esta Determinação de Serviço entra em vigor na data de sua publicação no BS/UFF.',
            ],
          },
        });
      } else if (tipoDoc === 'ata') {
        const resumoCands = cert.candidates.map((c) => {
          if (c.presence === 'Ausente') return `${c.name}: Ausente`;
          const { media, habilitado } = calcularMediaFinal(c, cert.params);
          return `${c.name} — Escrita: ${fmtBR(c.esc)}, Didática: ${fmtBR(c.did)}, Títulos: ${fmtBR(c.tit)}, Média Final: ${fmtBR(media)} (${habilitado ? 'Habilitado' : 'Não Habilitado'})`;
        });
        const occLines = cert.noOccurrences
          ? ['Não houve qualquer ocorrência registrada neste certame.']
          : cert.occurrences.map(
              (o) => `[${o.data} · ${o.etapa}] ${o.cand}: ${o.text}${o.prov ? ` (Providência: ${o.prov})` : ''}`
            );
        setIncomingGedoc({
          nonce: Date.now(),
          tipo: 'ata',
          nome: `Ata Final — ${cert.params.edital}`,
          finalidade: `${cert.params.certameLabel} · SEI ${cert.params.sei}`,
          linkedSei: cert.params.sei,
          payload: {
            numeroReuniao: cert.params.edital,
            tipoReuniao: 'Banca Examinadora',
            localReuniao: cert.params.local,
            abertura: `Aos termos do ${cert.params.edital}, Processo SEI ${cert.params.sei}, reuniu-se a Banca Examinadora da área "${cert.params.area}" (${cert.params.datas}) para consolidação dos trabalhos e resultados finais.`,
            pauta: [
              'Conferência das provas escrita, didática e análise de títulos (Barema)',
              'Apuração das médias finais ponderadas e classificação',
              'Registro de ocorrências e encaminhamento à homologação',
            ],
            decisoes: [...resumoCands, ...occLines],
            encerramento:
              'Nada mais havendo a tratar, lavrou-se a presente Ata Final assinada pela Banca Examinadora e pela Secretaria do Certame.',
          },
        });
      } else {
        const participantes = cert.candidates.map((c) => ({
          nome: c.name,
          ausente: c.presence === 'Ausente',
          motivoAusencia: c.presence === 'Ausente' ? 'Ausente na chamada oficial' : '',
        }));
        setIncomingGedoc({
          nonce: Date.now(),
          tipo: tipoDoc,
          nome: `${tipoDoc === 'lista_notas' ? 'Lista de Notas' : 'Lista de Presença'} — ${cert.params.edital}`,
          finalidade: cert.params.area,
          linkedSei: cert.params.sei,
          payload: {
            titulo: tipoDoc === 'lista_notas' ? 'LISTA DE NOTAS E RESULTADOS' : 'LISTA DE ASSINATURA',
            subtitulo: `${cert.params.certameLabel} · ${cert.params.edital}`,
            localDetalhe: `${cert.params.salaEscrita} / ${cert.params.local}`,
            modo: 'preenchida',
            participantes,
            colunas_notas: ['Prova Escrita', 'Prova Didática', 'Títulos', 'Média Final'],
          },
        });
      }
      setActiveModule('gedoc');
      notify(`Dados do certame "${cert.params.edital}" carregados no GEDOC.`);
    },
    [store.certames, notify]
  );

  // Cross-module Handoff: Patrimônio Alerts -> Plenárias
  const sendAlertsToPlenaria = useCallback(
    (pendenciasTexto: string[]) => {
      setStore((prev) => {
        if (prev.plenarias.length === 0) return prev;
        const sorted = [...prev.plenarias].sort((a, b) => b.data.localeCompare(a.data));
        const target = sorted[0];
        const merged = Array.from(new Set([...target.pontosPauta, ...pendenciasTexto]));
        return {
          ...prev,
          plenarias: prev.plenarias.map((p) =>
            p.id === target.id ? { ...p, pontosPauta: merged } : p
          ),
        };
      });
      setActiveModule('plenarias');
      notify(`${pendenciasTexto.length} alerta(s) patrimoniais adicionados à pauta da plenária.`);
    },
    [notify]
  );

  const currentNavMeta = useMemo(
    () => NAV_ITEMS.find((n) => n.id === activeModule) || NAV_ITEMS[0],
    [activeModule]
  );

  const handleDownloadZip = useCallback(async () => {
    if (downloadingZip) return;
    try {
      setDownloadingZip(true);
      const res = await downloadProjectZip(store.planilhas);
      notify(`ZIP gerado e baixado (${res.fileCount} arquivos · ${Math.round(res.byteLength / 1024)} KB).`);
    } catch (err) {
      notify(
        err instanceof Error ? `Erro ao gerar ZIP: ${err.message}` : 'Erro ao gerar arquivo ZIP.',
        'err'
      );
    } finally {
      setDownloadingZip(false);
    }
  }, [downloadingZip, store.planilhas, notify]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#E9EFEA] text-[#1B2A1E] sm:p-3 lg:p-4">
        {/* Framed Institutional Workspace (Inspired by Forest Rail + Airy Canvas) */}
        <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[1520px] flex-col overflow-hidden bg-[#F4F7F4] sm:rounded-[24px] sm:border sm:border-[#D3DFD0] sm:shadow-[0_10px_32px_rgba(27,67,50,0.06)] lg:flex-row">
          {/* Left Deep-Forest Navigation Rail */}
          <aside
            className={`no-print ${
              mobileMenuOpen
                ? 'fixed inset-y-3 left-3 z-40 flex w-64 rounded-2xl shadow-lg'
                : 'hidden'
            } flex-col justify-between bg-[#1B4332] text-[#F4F7F4] lg:static lg:flex lg:w-64 lg:shrink-0`}
          >
            <div className="flex h-full flex-col justify-between p-4 lg:pr-0">
              <div>
                {/* Crest & Title */}
                <div className="flex items-center justify-between gap-2 pb-6 lg:pr-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4A017]/80 bg-[#153527] font-serif-title text-sm font-bold tracking-tight text-[#FBEFC9]">
                      SSN
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-serif-title text-base font-semibold text-white">
                        Operacional SSN
                      </div>
                      <div className="truncate text-[11px] text-[#DCEFE2]/75">
                        {store.unidade.sigla}/{store.unidade.supSigla}/UFF
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Fechar menu"
                    className="rounded-lg p-1.5 text-[#DCEFE2] hover:bg-[#153527] lg:hidden"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Nav Rail Items — Active item bridges cleanly into #F4F7F4 workspace */}
                <nav aria-label="Navegação Principal dos Módulos" className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeModule === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveModule(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`relative flex w-full items-center gap-3 whitespace-nowrap px-3.5 py-2.5 text-left text-sm font-medium ${
                          active
                            ? 'text-[#1B4332] font-semibold'
                            : 'rounded-xl text-[#DCEFE2]/85 hover:bg-[#153527] hover:text-white lg:mr-3'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="ssn-active-nav"
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute inset-0 rounded-xl bg-[#F4F7F4] lg:rounded-r-none"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 shrink-0 ${
                            active ? 'text-[#B3860F]' : 'text-[#DCEFE2]/80'
                          }`}
                        />
                        <span className="relative z-10 truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Sidebar Footer Institutional Context */}
              <div className="mt-6 space-y-2.5 lg:pr-4">
                <div className="rounded-xl bg-[#153527] px-3.5 py-3 text-[11px] leading-relaxed text-[#DCEFE2]/80">
                  <div className="font-semibold text-[#FBEFC9]">
                    {store.unidade.sigla}/{store.unidade.supSigla}/UFF
                  </div>
                  <div className="truncate">{store.unidade.mail}</div>
                  {!store.isSampleData && (
                    <div className="mt-1 font-semibold text-[#9CE0B4]">Base Limpa Ativa</div>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* Right Workspace Column: Clean Top Bar + Module Canvas */}
          <div className="flex min-w-0 flex-1 flex-col bg-[#F4F7F4]">
            <header className="no-print sticky top-0 z-30 border-b border-[#DCE5D8] bg-[#FFFFFF]/95 px-4 py-3 sm:px-6">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    aria-label="Abrir menu lateral"
                    className="shrink-0 rounded-xl border border-[#D7E2D4] bg-[#F4F7F4] p-2 text-[#1B4332] lg:hidden"
                  >
                    <Menu className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h1 className="truncate font-serif-title text-lg font-semibold leading-tight text-[#0C1A10] sm:text-xl">
                      {currentNavMeta.label}
                    </h1>
                    <p className="truncate text-xs text-[#6B7A6E]">
                      Departamento de Serviço Social de Niterói · ESS/UFF
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCommandOpen(true)}
                    aria-label="Abrir busca rápida (Ctrl+K)"
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#D7E2D4] bg-[#F4F7F4] px-3 py-2 text-xs font-medium text-[#1B2A1E] hover:border-[#2F6B4F] hover:bg-[#ECF2E8]"
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#2F6B4F]" />
                    <span className="hidden sm:inline">Buscar atos, docentes…</span>
                    <kbd className="hidden rounded border border-[#D7E2D4] bg-[#FFFFFF] px-1.5 py-0.5 font-mono-tab text-[10px] font-semibold text-[#1B4332] md:inline">
                      Ctrl K
                    </kbd>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingZip}
                    onClick={handleDownloadZip}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D4A017] px-3.5 py-2 text-xs font-bold text-[#173A2A] hover:bg-[#C19010] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    {downloadingZip ? 'Gerando ZIP…' : 'Baixar ZIP'}
                  </button>
                </div>
              </div>
            </header>

            <main className="min-w-0 flex-1 p-4 sm:p-6">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0.72, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeModule === 'dashboard' && (
                <DashboardModule
                  store={store}
                  onNavigate={setActiveModule}
                  onOpenDtsInGedoc={openDtsInGedoc}
                  onOpenPlenariaInGedoc={openPlenariaInGedoc}
                  onOpenConcursoInGedoc={openConcursoInGedoc}
                />
              )}

          {activeModule === 'dts' && (
            <DtsModule
              dtsList={store.dtsList}
              docentes={store.docentes}
              externos={store.externos}
              dtsDrafts={store.dtsDrafts}
              onSaveDts={(rec) =>
                setStore((prev) => {
                  if (rec.id) {
                    return {
                      ...prev,
                      dtsList: prev.dtsList.map((d) => (d.id === rec.id ? { ...d, ...rec, id: d.id } : d)),
                    };
                  }
                  const nextId = prev.dtsList.reduce((mx, d) => Math.max(mx, d.id), 0) + 1;
                  return { ...prev, dtsList: [{ ...rec, id: nextId }, ...prev.dtsList] };
                })
              }
              onDeleteDts={(id) =>
                setStore((prev) => ({
                  ...prev,
                  dtsList: prev.dtsList.filter((d) => d.id !== id),
                }))
              }
              onSaveDraft={(key, draft) =>
                setStore((prev) => {
                  const nextDrafts = { ...prev.dtsDrafts };
                  if (draft === null) delete nextDrafts[key];
                  else nextDrafts[key] = draft;
                  return { ...prev, dtsDrafts: nextDrafts };
                })
              }
              onAddDocente={(doc) =>
                setStore((prev) => ({
                  ...prev,
                  docentes: [...prev.docentes, { ...doc, id: `doc-${Date.now()}` }],
                }))
              }
              onAddExterno={(ext) =>
                setStore((prev) => ({
                  ...prev,
                  externos: prev.externos.some((e) => e.nome.toLowerCase() === ext.nome.toLowerCase())
                    ? prev.externos
                    : [...prev.externos, ext],
                }))
              }
              onOpenInGedoc={openDtsInGedoc}
              confirmDialog={confirmDialog}
              notify={notify}
            />
          )}

          {activeModule === 'gedoc' && (
            <GedocModule
              docentes={store.docentes}
              externos={store.externos}
              unidade={store.unidade}
              gedocDocs={store.gedocDocs}
              gedocModelos={store.gedocModelos}
              plenarias={store.plenarias}
              incomingDraft={incomingGedoc}
              onConsumeIncomingDraft={() => setIncomingGedoc(null)}
              onSaveDoc={(doc) =>
                setStore((prev) => {
                  const exists = prev.gedocDocs.some((d) => d.id === doc.id);
                  return {
                    ...prev,
                    gedocDocs: exists
                      ? prev.gedocDocs.map((d) => (d.id === doc.id ? doc : d))
                      : [doc, ...prev.gedocDocs],
                  };
                })
              }
              onDeleteDoc={(id) =>
                setStore((prev) => ({
                  ...prev,
                  gedocDocs: prev.gedocDocs.filter((d) => d.id !== id),
                }))
              }
              onSaveModelo={(modelo) =>
                setStore((prev) => ({
                  ...prev,
                  gedocModelos: [modelo, ...prev.gedocModelos],
                }))
              }
              onDeleteModelo={(id) =>
                setStore((prev) => ({
                  ...prev,
                  gedocModelos: prev.gedocModelos.filter((m) => m.id !== id),
                }))
              }
              onUpdateUnidade={(nextUni) =>
                setStore((prev) => ({ ...prev, unidade: nextUni }))
              }
              onUpdateDocentes={(nextDocs) =>
                setStore((prev) => ({ ...prev, docentes: nextDocs }))
              }
              onUpdateExternos={(nextExt) =>
                setStore((prev) => ({ ...prev, externos: nextExt }))
              }
              onRegisterDtsFromGedoc={registerDtsFromGedoc}
              confirmDialog={confirmDialog}
              promptDialog={promptDialog}
              notify={notify}
            />
          )}

          {activeModule === 'plenarias' && (
            <PlenariasModule
              plenarias={store.plenarias}
              docentes={store.docentes}
              onSavePlenaria={(reuniao) =>
                setStore((prev) => {
                  const exists = prev.plenarias.some((p) => p.id === reuniao.id);
                  return {
                    ...prev,
                    plenarias: exists
                      ? prev.plenarias.map((p) => (p.id === reuniao.id ? reuniao : p))
                      : [reuniao, ...prev.plenarias],
                  };
                })
              }
              onDeletePlenaria={(id) =>
                setStore((prev) => ({
                  ...prev,
                  plenarias: prev.plenarias.filter((p) => p.id !== id),
                }))
              }
              onOpenInGedoc={openPlenariaInGedoc}
              confirmDialog={confirmDialog}
              notify={notify}
            />
          )}

          {activeModule === 'concursos' && (
            <ConcursosModule
              certames={store.certames}
              activeCertameId={store.activeCertameId}
              onSelectCertame={(id) => setStore((prev) => ({ ...prev, activeCertameId: id }))}
              onUpdateCertame={(id, next) =>
                setStore((prev) => ({
                  ...prev,
                  certames: { ...prev.certames, [id]: next },
                }))
              }
              onDeleteCertame={(id) =>
                setStore((prev) => {
                  const copy = { ...prev.certames };
                  delete copy[id];
                  const nextActive = Object.keys(copy)[0] || '';
                  return { ...prev, certames: copy, activeCertameId: nextActive };
                })
              }
              onOpenInGedoc={openConcursoInGedoc}
              confirmDialog={confirmDialog}
              promptDialog={promptDialog}
              notify={notify}
            />
          )}

          {activeModule === 'patrimonio' && (
            <PatrimonioModule
              items={store.patrimonio}
              onBatchSave={(updated) => setStore((prev) => ({ ...prev, patrimonio: updated }))}
              onAddItem={(item) =>
                setStore((prev) => {
                  const nextId = prev.patrimonio.reduce((mx, i) => Math.max(mx, i.id), 0) + 1;
                  return { ...prev, patrimonio: [...prev.patrimonio, { ...item, id: nextId }] };
                })
              }
              onDeleteItem={(id) =>
                setStore((prev) => ({
                  ...prev,
                  patrimonio: prev.patrimonio.filter((i) => i.id !== id),
                }))
              }
              onSendAlertsToPlenaria={sendAlertsToPlenaria}
              confirmDialog={confirmDialog}
              promptDialog={promptDialog}
              notify={notify}
            />
          )}

          {activeModule === 'relatorios' && (
            <RelatoriosModule
              store={store}
              onUpdateOverrides={(nextOverrides) =>
                setStore((prev) => ({ ...prev, relatorioOverrides: nextOverrides }))
              }
              notify={notify}
            />
          )}

          {activeModule === 'planilhas' && (
            <PlanilhasHubModule
              store={store}
              onUpdatePlanilhas={(next) => setStore((prev) => ({ ...prev, planilhas: next }))}
              onClearSampleProcesses={() => setStore((prev) => createEmptyCleanStore(prev))}
              onRestoreSampleData={() => setStore(createInitialStore())}
              onImportStoreJson={(imported) => setStore(imported)}
              confirmDialog={confirmDialog}
              notify={notify}
            />
          )}
              </motion.div>
            </main>
          </div>
        </div>

        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          store={store}
          onNavigate={setActiveModule}
          onOpenDtsInGedoc={openDtsInGedoc}
          onOpenPlenariaInGedoc={openPlenariaInGedoc}
          onOpenConcursoInGedoc={openConcursoInGedoc}
          onDownloadZip={handleDownloadZip}
          notify={notify}
        />
        <DialogModal dialog={dialog} onClose={() => setDialog(null)} />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </div>
    </MotionConfig>
  );
}
