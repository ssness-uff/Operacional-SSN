import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  CloudUpload,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  Maximize2,
  Plus,
  Printer,
  Save,
  Settings2,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Docente,
  GedocGroup,
  GedocListaModelo,
  GedocParticipante,
  GedocSavedDoc,
  GedocTipoId,
  MembroExterno,
  PlenariaReuniao,
  PontoPlenariaItem,
  UnidadeConfig,
} from '../../types/ssn';
import { GEDOC_GUIDE, MOTIVOS_AUSENCIA_PADRAO, TIPOS_GEDOC } from '../../data/seedData';
import { callAppsScript, isAppsScriptEnvironment } from '../../services/appsScriptBridge';
import { BRASAO_DATA_URI, BRASAO_SRC, formatarNomeAssinatura, limparTituloAcademico } from '../../utils/brasao';
import {
  escapeHtml,
  formatDataBR,
  formatDataExtenso,
  parseDelimited,
  parseNomesFromPaste,
  verificarConformidadeGedoc,
} from '../../utils/ssnRules';
import { triggerBlobDownload } from '../../utils/zipExport';

export interface GedocIncomingDraft {
  nonce: number;
  tipo: GedocTipoId;
  nome?: string;
  finalidade?: string;
  orientacao?: 'retrato' | 'paisagem';
  linkedDtsId?: number;
  linkedPlenariaId?: string;
  linkedSei?: string;
  payload: Record<string, unknown>;
}

interface GedocModuleProps {
  docentes: Docente[];
  externos: MembroExterno[];
  unidade: UnidadeConfig;
  gedocDocs: GedocSavedDoc[];
  gedocModelos: GedocListaModelo[];
  plenarias: PlenariaReuniao[];
  incomingDraft: GedocIncomingDraft | null;
  onConsumeIncomingDraft: () => void;
  onSaveDoc: (doc: GedocSavedDoc) => void;
  onDeleteDoc: (id: string) => void;
  onSaveModelo: (modelo: GedocListaModelo) => void;
  onDeleteModelo: (id: string) => void;
  onUpdateUnidade: (next: UnidadeConfig) => void;
  onUpdateDocentes: (next: Docente[]) => void;
  onUpdateExternos: (next: MembroExterno[]) => void;
  onRegisterDtsFromGedoc: (payload: {
    gedocId: string;
    dtsTexto: string;
    assunto: string;
    interessado: string;
    membros: string;
  }) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  promptDialog: (title: string, message: string, defaultVal?: string) => Promise<string | null>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type GedocSubTab = 'config' | 'catalogo' | 'editor' | 'salvos' | 'guia';

function createDefaultPayload(tipo: GedocTipoId, docsCount: number, uni: UnidadeConfig): Record<string, unknown> {
  const hoje = new Date().toISOString().slice(0, 10);
  const ano = new Date().getFullYear();
  const base: Record<string, unknown> = {
    numero: docsCount + 1,
    ano,
    local: 'Niterói',
    dataDoc: hoje,
    classif: 'Público',
    signatario: 'chefe',
    sigCustomNome: '',
    sigCustomCargo: '',
    sigCustomSiape: '',
  };

  if (tipo === 'oficio') {
    return {
      ...base,
      modalidade: 'oficio',
      alcance: 'interno',
      destTratamento: 'Senhor',
      destCargo: 'Diretor da Escola de Serviço Social',
      destNome: '',
      destOrgao: 'ESS/UFF',
      assunto: 'Encaminhamento de deliberação departamental',
      vocativo: 'Senhor Diretor,',
      texto: 'Encaminhamos para ciência e providências cabíveis a deliberação aprovada em reunião departamental do SSN.',
      fecho: 'Atenciosamente',
      anexos: '',
    };
  }
  if (tipo === 'carta') {
    return {
      ...base,
      destTratamento: 'Senhora',
      destCargo: 'Professora Convidada',
      destNome: '',
      destOrgao: '',
      vocativo: 'Senhora Professora,',
      texto: 'Convidamos a participar de banca examinadora no âmbito do Departamento de Serviço Social de Niterói.',
      fecho: 'Atenciosamente',
    };
  }
  if (tipo === 'dts') {
    return {
      ...base,
      siglaDTS: 'SSN',
      ementa: 'Designa comissão ou banca examinadora no âmbito do Departamento de Serviço Social de Niterói.',
      preambulo: 'no uso de suas atribuições legais e estatutárias,',
      paragrafos: [
        'I – Designar os docentes abaixo relacionados para comporem a referida comissão.',
        'II – Estabelecer que a comissão apresentará os resultados à Chefia Departamental.',
      ],
      vigencia: 'publicacao',
    };
  }
  if (tipo === 'convocacao') {
    return {
      ...base,
      numeroReuniao: '1',
      tipoReuniao: 'Ordinária',
      horaInicio: '14:00',
      localDetalhe: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      texto:
        'A Chefia do Departamento de Serviço Social de Niterói convoca os docentes e representantes discentes para a Reunião Plenária Departamental, cuja pauta consta de documento específico anexo.',
    };
  }
  if (tipo === 'pauta_plenaria') {
    const dtBr = formatDataBR(hoje).replace(/\//g, '.');
    return {
      ...base,
      titulo: `Pauta da Plenária Ordinária ${docsCount + 1}, ${dtBr}`,
      subtitulo: `${uni.nome} — ${uni.sigla}/${uni.supSigla}/UFF`,
      tipoPlenaria: 'Ordinária',
      horaInicio: '14:00',
      localDetalhe: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      pontosPlenaria: [
        { id: 'pt-def-1', ordem: 1, titulo: 'Aprovação da ata da reunião anterior', tipo: 'Deliberação', relator: 'Chefia SSN' },
        { id: 'pt-def-2', ordem: 2, titulo: 'Informes da Chefia e Coordenações', tipo: 'Informe', relator: 'Chefia SSN' },
      ],
      obs: 'Solicitações de inclusão ou inversão de pauta devem ser registradas no início da sessão.',
    };
  }
  if (tipo === 'ata') {
    return {
      ...base,
      numeroReuniao: 1,
      tipoReuniao: 'Ordinária',
      grupoReunido: uni.nome,
      horaReuniao: '14:00',
      horaEncerramento: '16:00',
      localReuniao: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      presidente: limparTituloAcademico(uni.chNome),
      participantes: [],
      ausentes: '',
      pauta: ['Aprovação da ata da reunião anterior', 'Informes da Chefia'],
      decisoes: ['Aprovada por unanimidade a ata da sessão anterior.'],
      secretario: 'Secretaria Administrativa SSN',
    };
  }
  if (tipo === 'parecer') {
    return {
      ...base,
      interessado: '',
      assunto: 'Análise de processo administrativo/acadêmico',
      referencia: 'Processo SEI nº 23069.',
      sumario: 'Trata-se de solicitação encaminhada ao Departamento de Serviço Social de Niterói para manifestação.',
      analise: 'À luz das normas regimentais da UFF e do projeto pedagógico do curso, verifica-se conformidade dos requisitos apresentados.',
      conclusao: 'Diante do exposto, manifesta-se favoravelmente ao pleito.',
      recomendacao: 'À Plenária Departamental para homologação.',
    };
  }
  if (tipo === 'despacho') {
    return {
      ...base,
      processoRef: '23069.',
      itens: [
        'Trata o presente expediente de instrução processual no âmbito do SSN/ESS.',
        'Encaminhe-se à instância competente para ciência e prosseguimento.',
      ],
    };
  }
  if (tipo === 'lista_presenca') {
    return {
      ...base,
      titulo: 'LISTA DE ASSINATURA',
      subtitulo: 'Reunião / Atividade Departamental — SSN',
      horaInicio: '14:00',
      horaFim: '16:00',
      localDetalhe: 'Campus do Gragoatá, Bloco E — Niterói/RJ',
      modo: 'preenchida',
      participantes: [],
      linhasVazias: 12,
      tamanhoAssinatura: 'grande',
      duasColunas: 'nao',
      mostrarMotivo: 'sim',
      sig1Nome: limparTituloAcademico(uni.chNome),
      sig1Cargo: uni.chCargo,
      sig1Siape: uni.chSiape,
      obs: '',
    };
  }
  if (tipo === 'lista_notas') {
    return {
      ...base,
      titulo: 'LISTA DE NOTAS E RESULTADOS',
      subtitulo: 'Concurso / Seleção Simplificada — Banca Examinadora SSN',
      horaInicio: '09:00',
      localDetalhe: 'Bloco E — Campus do Gragoatá, Niterói/RJ',
      colunas_notas: ['Prova Escrita', 'Prova Didática', 'Títulos', 'Nota Final'],
      participantes: [
        { nome: 'Candidata Mariana Ferreira de Souza', ausente: false, motivoAusencia: '' },
        { nome: 'Candidato Lucas Prado Vasconcelos', ausente: false, motivoAusencia: '' },
      ],
      linhasVazias: 6,
      tamanhoAssinatura: 'grande',
      sig1Nome: limparTituloAcademico(uni.chNome),
      sig1Cargo: 'Presidente da Banca',
      sig1Siape: uni.chSiape,
      obs: 'Notas lançadas conforme barema e critérios do edital.',
    };
  }
  if (tipo === 'lista_plenaria') {
    return {
      ...base,
      titulo: 'LISTA DE ASSINATURA EM PLENÁRIA',
      subtitulo: 'Reunião Plenária Departamental — SSN/UFF',
      horaInicio: '14:00',
      horaFim: '16:30',
      localDetalhe: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      modo: 'preenchida',
      mostrarMotivo: 'sim',
      tamanhoFonte: '10',
      tamanhoAssinatura: 'grande',
      duasColunas: 'nao',
      participantes: [],
      linhasVazias: 14,
      sig1Nome: limparTituloAcademico(uni.chNome),
      sig1Cargo: uni.chCargo,
      sig1Siape: uni.chSiape,
      obs: 'A ausência justificada previamente dispensa a assinatura presencial.',
    };
  }
  if (tipo === 'relatorio') {
    return {
      ...base,
      titulo: 'RELATÓRIO DE ATIVIDADES',
      periodo: `Exercício ${ano}`,
      responsavel: limparTituloAcademico(uni.chNome),
      intro: 'Apresenta-se o consolidado das ações administrativas e acadêmicas desenvolvidas.',
      desenv: 'Detalhamento das entregas e deliberações ocorridas no período.',
      conclusao: 'Recomenda-se a continuidade do planejamento integrado.',
    };
  }
  if (tipo === 'edital') {
    return {
      ...base,
      ementa: 'Dispõe sobre abertura de procedimento interno no âmbito do SSN/ESS/UFF.',
      preambulo: 'A Chefia do Departamento de Serviço Social de Niterói torna público o presente Edital:',
      artigos: ['Art. 1º Ficam estabelecidas as normas e prazos descritos neste instrumento.'],
    };
  }
  if (tipo === 'regimento' || tipo === 'regulamento') {
    return {
      ...base,
      titulo: tipo === 'regimento' ? 'REGIMENTO INTERNO' : 'REGULAMENTO',
      ementa: 'Normatiza procedimentos e competências internas.',
      preambulo: 'A Plenária Departamental do SSN resolve aprovar:',
      dispositivos: [
        'CAPÍTULO I — DAS DISPOSIÇÕES PRELIMINARES',
        'Art. 1º Este instrumento disciplina o funcionamento da comissão/atividade.',
      ],
    };
  }
  return {
    ...base,
    titulo: TIPOS_GEDOC.find((t) => t.id === tipo)?.nome.toUpperCase() || 'DOCUMENTO',
    texto: 'Texto oficial em conformidade com a IN GAR/RET/UFF nº 26/2022 e o Manual de Atos Oficiais da UFF.',
    assunto: 'Assunto oficial do documento',
    numeroProcesso: '23069.______/2026-__',
    interessado: '',
    origem: `${uni.sigla}/${uni.supSigla}/UFF`,
    sigilo: 'Público',
  };
}

export const GedocModule: React.FC<GedocModuleProps> = ({
  docentes,
  externos,
  unidade,
  gedocDocs,
  gedocModelos,
  plenarias,
  incomingDraft,
  onConsumeIncomingDraft,
  onSaveDoc,
  onDeleteDoc,
  onSaveModelo,
  onDeleteModelo,
  onUpdateUnidade,
  onUpdateDocentes,
  onUpdateExternos,
  onRegisterDtsFromGedoc,
  confirmDialog,
  promptDialog,
  notify,
}) => {
  const [subTab, setSubTab] = useState<GedocSubTab>('editor');
  const [grupoFiltro, setGrupoFiltro] = useState<'all' | GedocGroup>('all');
  const [docId, setDocId] = useState<string | null>(gedocDocs[0]?.id || null);
  const [tipo, setTipo] = useState<GedocTipoId>(gedocDocs[0]?.tipo || 'dts');
  const [nomeDoc, setNomeDoc] = useState<string>(gedocDocs[0]?.nome || 'Novo Documento GEDOC');
  const [finalidadeDoc, setFinalidadeDoc] = useState<string>(gedocDocs[0]?.finalidade || '');
  const [orientacao, setOrientacao] = useState<'retrato' | 'paisagem'>(
    gedocDocs[0]?.orientacao || 'retrato'
  );
  const [payload, setPayload] = useState<Record<string, unknown>>(
    gedocDocs[0]?.payload || createDefaultPayload('dts', gedocDocs.length, unidade)
  );
  const [linkedDtsId, setLinkedDtsId] = useState<number | undefined>(gedocDocs[0]?.linkedDtsId);
  const [linkedPlenariaId, setLinkedPlenariaId] = useState<string | undefined>(
    gedocDocs[0]?.linkedPlenariaId
  );
  const [linkedSei, setLinkedSei] = useState<string>(gedocDocs[0]?.linkedSei || '');
  const [savingDrive, setSavingDrive] = useState(false);

  // Configuração da Unidade & Cadastro Docente/Externo (movido para dentro do GEDOC)
  const [uniDraft, setUniDraft] = useState<UnidadeConfig>(unidade);
  const [newDocNome, setNewDocNome] = useState('');
  const [newDocSiape, setNewDocSiape] = useState('');
  const [newDocEmail, setNewDocEmail] = useState('');
  const [newDocCat, setNewDocCat] = useState<'Efetivo' | 'Substituto' | 'Visitante'>('Efetivo');
  const [newExtNome, setNewExtNome] = useState('');
  const [newExtSiape, setNewExtSiape] = useState('');
  const [newExtVinc, setNewExtVinc] = useState<'Aluno' | 'Servidor' | 'Externo'>('Externo');

  useEffect(() => {
    setUniDraft(unidade);
  }, [unidade]);

  // Fit-to-frame & zoom state
  const previewWrapRef = useRef<HTMLDivElement>(null);
  const [fitToFrame, setFitToFrame] = useState<boolean>(true);
  const [manualZoom, setManualZoom] = useState<number>(0.78);
  const [autoZoom, setAutoZoom] = useState<number>(0.75);

  // List & Pauta helpers
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteRaw, setPasteRaw] = useState('');
  const [newColName, setNewColName] = useState('');
  const [newPontoTitulo, setNewPontoTitulo] = useState('');
  const [newPontoRelator, setNewPontoRelator] = useState('Chefia SSN');
  const [newPontoTipo, setNewPontoTipo] = useState<PontoPlenariaItem['tipo']>('Deliberação');
  const [selectedPlenariaImportId, setSelectedPlenariaImportId] = useState<string>(
    plenarias[0]?.id || ''
  );

  // Consume incoming handoff draft from DTS / Plenárias / Concursos
  useEffect(() => {
    if (!incomingDraft) return;
    setDocId(null);
    setTipo(incomingDraft.tipo);
    setNomeDoc(
      incomingDraft.nome ||
        `${TIPOS_GEDOC.find((t) => t.id === incomingDraft.tipo)?.nome || 'Documento'} — SSN`
    );
    setFinalidadeDoc(incomingDraft.finalidade || 'Gerado por integração departamental');
    setOrientacao(incomingDraft.orientacao || 'retrato');
    setLinkedDtsId(incomingDraft.linkedDtsId);
    setLinkedPlenariaId(incomingDraft.linkedPlenariaId);
    setLinkedSei(incomingDraft.linkedSei || '');
    setPayload({
      ...createDefaultPayload(incomingDraft.tipo, gedocDocs.length, unidade),
      ...incomingDraft.payload,
    });
    setSubTab('editor');
    onConsumeIncomingDraft();
  }, [incomingDraft, gedocDocs.length, unidade, onConsumeIncomingDraft]);

  // Fit-to-frame ResizeObserver
  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const sheetPxWidth = orientacao === 'paisagem' ? 1122 : 794;
    const computeScale = () => {
      const avail = Math.max(300, el.clientWidth - 40);
      const scale = Math.min(1.0, Math.max(0.45, avail / sheetPxWidth));
      setAutoZoom(Number(scale.toFixed(2)));
    };
    computeScale();
    const ro = new ResizeObserver(computeScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [orientacao, subTab]);

  const effectiveZoom = fitToFrame ? autoZoom : manualZoom;

  const setField = (key: string, value: unknown) => {
    setPayload((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectTipo = (nextTipo: GedocTipoId) => {
    setDocId(null);
    setTipo(nextTipo);
    setLinkedDtsId(undefined);
    setLinkedPlenariaId(undefined);
    const meta = TIPOS_GEDOC.find((t) => t.id === nextTipo);
    setNomeDoc(`${meta?.nome || 'Documento'} — ${new Date().toLocaleDateString('pt-BR')}`);
    setFinalidadeDoc(meta?.desc || '');
    setPayload(createDefaultPayload(nextTipo, gedocDocs.length, unidade));
    setSubTab('editor');
  };

  const handleOpenSaved = (doc: GedocSavedDoc) => {
    setDocId(doc.id);
    setTipo(doc.tipo);
    setNomeDoc(doc.nome);
    setFinalidadeDoc(doc.finalidade);
    setOrientacao(doc.orientacao);
    setLinkedDtsId(doc.linkedDtsId);
    setLinkedPlenariaId(doc.linkedPlenariaId);
    setLinkedSei(doc.linkedSei || '');
    setPayload(doc.payload || {});
    setSubTab('editor');
  };

  const compliance = useMemo(
    () => verificarConformidadeGedoc(tipo, payload, unidade),
    [tipo, payload, unidade]
  );

  const participantes = (Array.isArray(payload.participantes)
    ? payload.participantes
    : []) as GedocParticipante[];

  const pontosPlenaria = (Array.isArray(payload.pontosPlenaria)
    ? payload.pontosPlenaria
    : []) as PontoPlenariaItem[];

  const colunasNotas = (Array.isArray(payload.colunas_notas)
    ? payload.colunas_notas
    : ['Prova Escrita', 'Prova Didática', 'Títulos', 'Nota Final']) as string[];

  const updateParticipantes = (next: GedocParticipante[]) => {
    setPayload((prev) => ({
      ...prev,
      participantes: next,
      modo: next.length > 0 ? 'preenchida' : prev.modo,
    }));
  };

  const loadDocentesCadastro = () => {
    const items: GedocParticipante[] = docentes.map((d) => ({
      nome: d.nome,
      ausente: d.status !== 'Ativo',
      motivoAusencia:
        d.status === 'Afastado'
          ? 'Afastamento para capacitação / pós-doutorado'
          : d.status === 'Licença'
            ? 'Licença médica / tratamento de saúde'
            : '',
    }));
    updateParticipantes(items);
    notify(`${items.length} docente(s) carregados do Cadastro Unificado SSN.`);
  };

  const handleImportPaste = () => {
    const names = pasteRaw.includes(';') || pasteRaw.includes('\t')
      ? parseDelimited(pasteRaw)
      : parseNomesFromPaste(pasteRaw);
    if (names.length === 0) {
      notify('Nenhum nome válido reconhecido no texto colado.', 'warn');
      return;
    }
    const existingKeys = new Set(participantes.map((p) => p.nome.toUpperCase()));
    const additions: GedocParticipante[] = names
      .filter((n) => !existingKeys.has(n.toUpperCase()))
      .map((n) => ({ nome: n, ausente: false, motivoAusencia: '' }));
    updateParticipantes([...participantes, ...additions]);
    setPasteRaw('');
    setPasteBoxOpen(false);
    notify(`${additions.length} nome(s) adicionados à lista.`);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const names = parseDelimited(content);
      if (names.length === 0) {
        notify('Não foram encontrados nomes legíveis no arquivo CSV/TXT.', 'warn');
        return;
      }
      updateParticipantes(names.map((n) => ({ nome: n, ausente: false, motivoAusencia: '' })));
      notify(`${names.length} nome(s) importados de "${file.name}".`);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const moveParticipante = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= participantes.length) return;
    const copy = [...participantes];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    updateParticipantes(copy);
  };

  const addPontoPlenaria = () => {
    if (!newPontoTitulo.trim()) {
      notify('Descreva o ponto de pauta antes de adicionar.', 'warn');
      return;
    }
    const next: PontoPlenariaItem[] = [
      ...pontosPlenaria,
      {
        id: `pt-${Date.now()}`,
        ordem: pontosPlenaria.length + 1,
        titulo: newPontoTitulo.trim(),
        relator: newPontoRelator.trim() || undefined,
        tipo: newPontoTipo,
      },
    ];
    setField('pontosPlenaria', next);
    setNewPontoTitulo('');
    notify('Ponto adicionado à Pauta da Plenária.');
  };

  const movePonto = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pontosPlenaria.length) return;
    const copy = [...pontosPlenaria];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setField(
      'pontosPlenaria',
      copy.map((p, i) => ({ ...p, ordem: i + 1 }))
    );
  };

  const importPontosFromPlenaria = () => {
    const target = plenarias.find((p) => p.id === selectedPlenariaImportId) || plenarias[0];
    if (!target) {
      notify('Nenhuma reunião cadastrada no Preparador de Plenárias.', 'warn');
      return;
    }
    const imported: PontoPlenariaItem[] = target.pontosPauta.map((titulo, i) => ({
      id: `pt-imp-${target.id}-${i}`,
      ordem: i + 1,
      titulo,
      tipo: 'Deliberação',
      relator: 'Plenária SSN',
    }));
    const dtPontuada = formatDataBR(target.data).replace(/\//g, '.');
    setField('pontosPlenaria', imported);
    setField('titulo', `Pauta da Plenária ${target.tipo} ${target.numero}, ${dtPontuada}`);
    setField('numero', target.numero);
    setField('tipoPlenaria', target.tipo);
    setField('dataDoc', target.data);
    setField('horaInicio', target.horario);
    setField('localDetalhe', target.local);
    setLinkedPlenariaId(target.id);
    notify(`${imported.length} ponto(s) importados da Plenária Nº ${target.numero}.`);
  };

  const handleSaveCurrent = () => {
    const id = docId || `gedoc-${Date.now()}`;
    const saved: GedocSavedDoc = {
      id,
      tipo,
      nome: nomeDoc.trim() || TIPOS_GEDOC.find((t) => t.id === tipo)?.nome || 'Documento',
      finalidade: finalidadeDoc.trim() || 'Documento oficial SSN',
      orientacao,
      payload,
      atualizadoEm: new Date().toISOString(),
      linkedDtsId,
      linkedPlenariaId,
      linkedSei: linkedSei.trim() || undefined,
    };
    onSaveDoc(saved);
    setDocId(id);
    notify('Documento salvo no acervo GEDOC.');
    return id;
  };

  const buildStandaloneHtmlDoc = () => {
    const sheetEl = document.getElementById('gedoc-a4-sheet');
    const rawHtml = sheetEl ? sheetEl.innerHTML : '';
    const bodyHtml = rawHtml.split(BRASAO_SRC).join(BRASAO_DATA_URI);
    const safeTitle = escapeHtml(nomeDoc || 'Documento Oficial SSN');
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${safeTitle}</title><style>
      @page { size: A4 ${orientacao === 'paisagem' ? 'landscape' : 'portrait'}; margin: 20mm 15mm 20mm 30mm; }
      body { font-family: Calibri, Roboto, Arial, sans-serif; font-size: 12pt; line-height: 1.45; color: #111; margin: 0; background: #fff; }
      .brasao-uff { display:block; width: 22mm; max-width: 22mm; height: auto; object-fit: contain; margin: 0 auto 3mm auto; }
      .uff-ementa { margin-left: 90mm; text-align: justify; font-size: 11.5pt; }
      .uff-indent { text-indent: 25mm; text-align: justify; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #333; padding: 2mm 2.5mm; font-size: 10pt; }
      th { background: #efefef; text-transform: uppercase; font-size: 8.5pt; }
      .ata-line { display: grid; grid-template-columns: 7mm 1fr; gap: 2mm; align-items: baseline; }
      .ata-line-num { font-size: 8.5pt; color: #555; text-align: right; }
    </style></head><body>${bodyHtml}</body></html>`;
  };

  const handleSaveToDrive = async () => {
    handleSaveCurrent();
    const safeName = `${(nomeDoc || tipo).replace(/[^\wÀ-ÿ-]+/g, '_')}_${new Date().toISOString().slice(0, 10)}.html`;
    const html = buildStandaloneHtmlDoc();
    if (isAppsScriptEnvironment()) {
      try {
        setSavingDrive(true);
        await callAppsScript('apiDispatch', 'gedoc:exportarDrive', { nomeArquivo: safeName, html });
        notify(`Documento salvo na pasta GEDOC do Google Drive (${safeName}).`);
        return;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Falha ao enviar para o Drive.', 'err');
      } finally {
        setSavingDrive(false);
      }
    }
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, safeName);
    notify(
      'Minuta HTML oficial gerada e baixada pronta para a pasta GEDOC no Drive (1HUBL85oFy42xMG6bPIOtekTgBevlgtde).'
    );
  };

  const handleSyncToDtsControle = async () => {
    const ok = await confirmDialog(
      'Conferência da Chefia',
      'Deseja registrar ou atualizar esta minuta diretamente na tabela de Controle de DTSs & Comissões?'
    );
    if (!ok) return;
    const currentId = handleSaveCurrent();
    const numStr = String(payload.numero || '01').padStart(2, '0');
    const dtIso = String(payload.dataDoc || new Date().toISOString().slice(0, 10));
    const sigla = String(payload.siglaDTS || 'SSN');
    const dtsTexto = `DTS-${sigla} nº ${numStr}/${dtIso.slice(0, 4)}, de ${formatDataBR(dtIso)}`;
    const dispositivos = Array.isArray(payload.paragrafos) ? (payload.paragrafos as string[]).join('\n') : '';
    onRegisterDtsFromGedoc({
      gedocId: currentId,
      dtsTexto,
      assunto: String(payload.ementa || nomeDoc),
      interessado: 'Gerado pelo GEDOC SSN',
      membros: dispositivos,
    });
  };

  const exportCsvLista = () => {
    const isNotas = tipo === 'lista_notas';
    const headers = isNotas
      ? ['#', 'Candidato(a)', ...colunasNotas, 'Ausente', 'Motivo da Ausência']
      : ['#', 'Nome', 'Ausente', 'Motivo da Ausência', 'Assinatura'];
    const rows = participantes.map((p, idx) =>
      isNotas
        ? [idx + 1, p.nome, ...colunasNotas.map(() => ''), p.ausente ? 'SIM' : 'NÃO', p.motivoAusencia]
        : [idx + 1, p.nome, p.ausente ? 'SIM' : 'NÃO', p.motivoAusencia, '']
    );
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, `${tipo}_${new Date().toISOString().slice(0, 10)}.csv`);
    notify('Planilha CSV exportada com sucesso.');
  };

  const signatarioResolvido = useMemo(() => {
    const key = String(payload.signatario || 'chefe');
    if (key === 'subchefe') {
      return {
        nome: formatarNomeAssinatura(unidade.subNome),
        cargo: unidade.subCargo,
        siape: unidade.subSiape,
      };
    }
    if (key === 'outro') {
      return {
        nome: formatarNomeAssinatura(String(payload.sigCustomNome || 'Signatário(a)')),
        cargo: String(payload.sigCustomCargo || 'Cargo institucional'),
        siape: String(payload.sigCustomSiape || ''),
      };
    }
    return {
      nome: formatarNomeAssinatura(unidade.chNome),
      cargo: unidade.chCargo,
      siape: unidade.chSiape,
    };
  }, [payload, unidade]);

  const isLista = tipo === 'lista_presenca' || tipo === 'lista_notas' || tipo === 'lista_plenaria';
  const showPontosEditor = tipo === 'pauta_plenaria';
  const showUnitHierarchy = tipo !== 'dts' && tipo !== 'processo';
  const showUnitAddress = ['oficio', 'carta'].includes(tipo);

  // Linha a linha para Ata (Seção 5.2 Manual UFF)
  const ataParagraphs = useMemo(() => {
    if (tipo !== 'ata') return [];
    const dataExt = formatDataExtenso(String(payload.dataDoc || ''), undefined, true);
    const abertura = `Aos ${dataExt}, às ${String(payload.horaReuniao || '14:00')}, na ${String(
      payload.localReuniao || 'Sala 516 / Bloco E — Campus do Gragoatá'
    )}, reuniu-se em sessão ${String(payload.tipoReuniao || 'Ordinária')} o ${String(
      payload.grupoReunido || unidade.nome
    )}, sob a presidência de ${limparTituloAcademico(String(payload.presidente || unidade.chNome))}.`;
    const pautaList = Array.isArray(payload.pauta) ? (payload.pauta as string[]).filter(Boolean) : [];
    const decList = Array.isArray(payload.decisoes) ? (payload.decisoes as string[]).filter(Boolean) : [];
    const fechamento = `Nada mais havendo a tratar, foi encerrada a reunião às ${String(
      payload.horaEncerramento || '16:00'
    )}, lavrando-se a presente ata que, lida e aprovada, segue assinada.`;
    return [
      abertura,
      pautaList.length > 0 ? `Pauta da sessão: ${pautaList.join('; ')}.` : '',
      ...decList,
      fechamento,
    ].filter(Boolean);
  }, [tipo, payload, unidade]);

  return (
    <div className="space-y-5">
      {/* Top Sub-tabs — Botão Configuração da Unidade à ESQUERDA de Espécies Documentais */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Abas do GEDOC">
          {(
            [
              ['config', 'Configuração da Unidade'],
              ['catalogo', `Espécies Documentais (${TIPOS_GEDOC.length})`],
              ['editor', 'Editor & Prévia A4'],
              ['salvos', `Documentos Salvos (${gedocDocs.length})`],
              ['guia', 'Guia Manual UFF'],
            ] as [GedocSubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                subTab === id
                  ? 'bg-[#1B4332] text-white'
                  : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E] hover:bg-[#ECF2E8]'
              }`}
            >
              {id === 'config' && <Settings2 className="h-3.5 w-3.5" />}
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#46584A]">
          <span className="font-semibold text-[#1B4332]">
            {TIPOS_GEDOC.find((t) => t.id === tipo)?.nome}
          </span>
          <span>·</span>
          <span className="font-mono-tab">Conformidade {compliance.pct}%</span>
        </div>
      </div>

      {/* TAB 0: CONFIGURAÇÃO DA UNIDADE & CADASTRO DE DOCENTES/EXTERNOS */}
      {subTab === 'config' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateUnidade(uniDraft);
              notify('Configuração da Unidade e signatários atualizados.');
            }}
            className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2E8] pb-3">
              <div>
                <h3 className="font-serif-title text-xl font-semibold text-[#0C1A10]">
                  Configuração da Unidade &amp; Signatários Institucionais
                </h3>
                <p className="text-xs text-[#46584A]">
                  Alimenta automaticamente o timbre oficial, rodapés e assinaturas do GEDOC (sem títulos acadêmicos na assinatura).
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
              >
                <Save className="h-4 w-4" />
                Salvar Unidade
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Unidade / Departamento</label>
                <input
                  type="text"
                  value={uniDraft.nome}
                  onChange={(e) => setUniDraft((p) => ({ ...p, nome: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Sigla</label>
                <input
                  type="text"
                  value={uniDraft.sigla}
                  onChange={(e) => setUniDraft((p) => ({ ...p, sigla: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Sigla Superior</label>
                <input
                  type="text"
                  value={uniDraft.supSigla}
                  onChange={(e) => setUniDraft((p) => ({ ...p, supSigla: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Órgão Superior (Unidade)</label>
                <input
                  type="text"
                  value={uniDraft.sup}
                  onChange={(e) => setUniDraft((p) => ({ ...p, sup: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">E-mail Institucional</label>
                <input
                  type="email"
                  value={uniDraft.mail}
                  onChange={(e) => setUniDraft((p) => ({ ...p, mail: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Telefone</label>
                <input
                  type="text"
                  value={uniDraft.tel}
                  onChange={(e) => setUniDraft((p) => ({ ...p, tel: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Endereço</label>
                <input
                  type="text"
                  value={uniDraft.end}
                  onChange={(e) => setUniDraft((p) => ({ ...p, end: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">CEP / Cidade</label>
                <input
                  type="text"
                  value={uniDraft.cep}
                  onChange={(e) => setUniDraft((p) => ({ ...p, cep: e.target.value }))}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#ECF2E8] pt-4 md:grid-cols-2">
              <div className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                  Chefia do Departamento
                </div>
                <input
                  type="text"
                  value={uniDraft.chNome}
                  onChange={(e) => setUniDraft((p) => ({ ...p, chNome: e.target.value }))}
                  placeholder="Nome completo"
                  className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-sm"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={uniDraft.chCargo}
                    onChange={(e) => setUniDraft((p) => ({ ...p, chCargo: e.target.value }))}
                    placeholder="Cargo"
                    className="col-span-2 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={uniDraft.chSiape}
                    onChange={(e) => setUniDraft((p) => ({ ...p, chSiape: e.target.value }))}
                    placeholder="SIAPE"
                    className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 font-mono-tab text-xs"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                  Subchefia do Departamento
                </div>
                <input
                  type="text"
                  value={uniDraft.subNome}
                  onChange={(e) => setUniDraft((p) => ({ ...p, subNome: e.target.value }))}
                  placeholder="Nome completo"
                  className="w-full rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-sm"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={uniDraft.subCargo}
                    onChange={(e) => setUniDraft((p) => ({ ...p, subCargo: e.target.value }))}
                    placeholder="Cargo"
                    className="col-span-2 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={uniDraft.subSiape}
                    onChange={(e) => setUniDraft((p) => ({ ...p, subSiape: e.target.value }))}
                    placeholder="SIAPE"
                    className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-3 py-1.5 font-mono-tab text-xs"
                  />
                </div>
              </div>
            </div>
          </form>

          {/* Cadastro Unificado de Docentes & Membros Externos */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-8 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                  Cadastro Docente Unificado ({docentes.length})
                </h4>
              </div>
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-3 sm:grid-cols-12">
                <input
                  type="text"
                  value={newDocNome}
                  onChange={(e) => setNewDocNome(e.target.value)}
                  placeholder="Nome completo do docente"
                  className="sm:col-span-4 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newDocSiape}
                  onChange={(e) => setNewDocSiape(e.target.value)}
                  placeholder="SIAPE"
                  className="sm:col-span-2 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 font-mono-tab text-xs"
                />
                <input
                  type="email"
                  value={newDocEmail}
                  onChange={(e) => setNewDocEmail(e.target.value)}
                  placeholder="E-mail @id.uff.br"
                  className="sm:col-span-3 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                />
                <select
                  value={newDocCat}
                  onChange={(e) => setNewDocCat(e.target.value as 'Efetivo' | 'Substituto' | 'Visitante')}
                  className="sm:col-span-2 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1.5 text-xs"
                >
                  <option value="Efetivo">Efetivo</option>
                  <option value="Substituto">Substituto</option>
                  <option value="Visitante">Visitante</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newDocNome.trim() || !newDocSiape.trim()) {
                      notify('Informe nome e SIAPE.', 'warn');
                      return;
                    }
                    onUpdateDocentes([
                      ...docentes,
                      {
                        id: `doc-${Date.now()}`,
                        nome: newDocNome.trim(),
                        siape: newDocSiape.trim(),
                        email: newDocEmail.trim() || undefined,
                        categoria: newDocCat,
                        status: 'Ativo',
                      },
                    ]);
                    setNewDocNome('');
                    setNewDocSiape('');
                    setNewDocEmail('');
                    notify('Docente incorporado.');
                  }}
                  className="sm:col-span-1 flex items-center justify-center rounded bg-[#1B4332] py-1.5 text-white hover:bg-[#2F6B4F]"
                  title="Adicionar docente"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D9E3D3] text-[11px] font-semibold uppercase tracking-wider text-[#46584A]">
                      <th className="py-2">Nome</th>
                      <th className="py-2">SIAPE</th>
                      <th className="py-2">E-mail</th>
                      <th className="py-2">Situação</th>
                      <th className="py-2 text-right">Excluir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECF2E8]">
                    {docentes.map((d) => (
                      <tr key={d.id} className="hover:bg-[#F5F8F3]">
                        <td className="py-2 font-medium text-[#0C1A10]">{d.nome}</td>
                        <td className="py-2 font-mono-tab text-[#46584A]">{d.siape}</td>
                        <td className="py-2 text-[#46584A]">{d.email || '—'}</td>
                        <td className="py-2">
                          <select
                            value={d.status || 'Ativo'}
                            onChange={(e) =>
                              onUpdateDocentes(
                                docentes.map((item) =>
                                  item.id === d.id
                                    ? { ...item, status: e.target.value as Docente['status'] }
                                    : item
                                )
                              )
                            }
                            className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-0.5 text-[11px]"
                          >
                            <option value="Ativo">Ativo</option>
                            <option value="Afastado">Afastado</option>
                            <option value="Licença">Licença</option>
                          </select>
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await confirmDialog('Remover docente', `Remover ${d.nome} da base?`, true);
                              if (ok) onUpdateDocentes(docentes.filter((x) => x.id !== d.id));
                            }}
                            className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3">
              <h4 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Membros Externos &amp; Técnicos ({externos.length})
              </h4>
              <div className="space-y-2 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-3">
                <input
                  type="text"
                  value={newExtNome}
                  onChange={(e) => setNewExtNome(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newExtSiape}
                    onChange={(e) => setNewExtSiape(e.target.value)}
                    placeholder="SIAPE / Matrícula"
                    className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={newExtVinc}
                    onChange={(e) => setNewExtVinc(e.target.value as 'Aluno' | 'Servidor' | 'Externo')}
                    className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1.5 text-xs"
                  >
                    <option value="Externo">Externo</option>
                    <option value="Servidor">Servidor</option>
                    <option value="Aluno">Aluno</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!newExtNome.trim()) return;
                    onUpdateExternos([
                      ...externos,
                      { nome: newExtNome.trim(), siape: newExtSiape.trim(), vinc: newExtVinc },
                    ]);
                    setNewExtNome('');
                    setNewExtSiape('');
                    notify('Membro externo cadastrado.');
                  }}
                  className="w-full rounded bg-[#1B4332] py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                >
                  + Adicionar Externo
                </button>
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {externos.map((ex, idx) => (
                  <div
                    key={`${ex.nome}-${idx}`}
                    className="flex items-center justify-between rounded border border-[#ECF2E8] bg-[#F5F8F3] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-medium text-[#0C1A10]">{ex.nome}</div>
                      <div className="text-[11px] text-[#46584A]">
                        {ex.vinc} {ex.siape ? `· ${ex.siape}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpdateExternos(externos.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: CATÁLOGO */}
      {subTab === 'catalogo' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4">
            <div>
              <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Gerador Oficial — Manual de Atos Oficiais da UFF (IN 26/2022)
              </h3>
              <p className="text-xs text-[#46584A]">
                Escolha uma espécie documental para abrir no editor A4 sem estilizações decorativas.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', `Todas (${TIPOS_GEDOC.length})`],
                  ['com', 'Comunicação (2)'],
                  ['ato', 'Atos & Plenárias (15)'],
                  ['lista', 'Listas (3)'],
                ] as ['all' | GedocGroup, string][]
              ).map(([g, label]) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGrupoFiltro(g)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    grupoFiltro === g
                      ? 'bg-[#2F6B4F] text-white'
                      : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E] hover:bg-[#ECF2E8]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {TIPOS_GEDOC.filter((t) => grupoFiltro === 'all' || t.grupo === grupoFiltro).map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 transition-colors hover:border-[#2F6B4F]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#46584A]">
                    <span className="font-mono-tab font-semibold text-[#2F6B4F]">Ref. {t.ref}</span>
                    <span>{t.publicacao}</span>
                  </div>
                  <h4 className="mt-2 font-serif-title text-lg font-semibold text-[#0C1A10]">{t.nome}</h4>
                  <p className="mt-1 text-sm text-[#46584A]">{t.desc}</p>
                </div>
                <div className="mt-4 border-t border-[#ECF2E8] pt-3">
                  <button
                    type="button"
                    onClick={() => handleSelectTipo(t.id)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#ECF2E8] px-3 py-2 text-xs font-semibold text-[#173A2A] transition-colors hover:bg-[#1B4332] hover:text-white"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    Criar {t.nome}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: EDITOR & PRÉVIA A4 */}
      {subTab === 'editor' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* LEFT FORM COLUMN */}
          <div className="no-print space-y-4 xl:col-span-5">
            <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECF2E8] pb-3">
                <div className="flex-1 min-w-[200px]">
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Espécie Documental</label>
                  <select
                    value={tipo}
                    onChange={(e) => handleSelectTipo(e.target.value as GedocTipoId)}
                    className="w-full rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-3 py-2 text-sm font-semibold text-[#0C1A10]"
                  >
                    {TIPOS_GEDOC.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.ref} · {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-end gap-1.5 pt-4">
                  <button
                    type="button"
                    onClick={handleSaveCurrent}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Salvar
                  </button>
                  <button
                    type="button"
                    disabled={savingDrive}
                    onClick={handleSaveToDrive}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2F6B4F] bg-[#DCEFE2] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#1B4332] hover:text-white disabled:opacity-60"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    Salvar no Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir
                  </button>
                </div>
              </div>

              {/* Identification & Access Classification */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                    Nome no Acervo GEDOC
                  </label>
                  <input
                    type="text"
                    value={nomeDoc}
                    onChange={(e) => setNomeDoc(e.target.value)}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                  />
                </div>
                {tipo !== 'dts' && tipo !== 'lista_plenaria' && tipo !== 'pauta_plenaria' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Processo SEI vinculado</label>
                    <input
                      type="text"
                      value={linkedSei}
                      onChange={(e) => setLinkedSei(e.target.value)}
                      placeholder="23069.______/2026-__"
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 font-mono-tab text-xs"
                    />
                  </div>
                )}
                <div className={tipo === 'dts' || tipo === 'lista_plenaria' || tipo === 'pauta_plenaria' ? 'sm:col-span-2' : ''}>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Classificação Documental</label>
                  <select
                    value={String(payload.classif || 'Público')}
                    onChange={(e) => setField('classif', e.target.value)}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                  >
                    <option value="Público">Público</option>
                    <option value="Público com informações pessoais anonimizadas">
                      Público (anonimizado LGPD)
                    </option>
                    <option value="Restrito – informação pessoal">Restrito – informação pessoal</option>
                    <option value="Sigiloso">Sigiloso</option>
                  </select>
                </div>
              </div>

              {/* DTS -> Controle de DTSs Synchronization Banner (com confirmação da Chefia) */}
              {tipo === 'dts' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B9C7B2] bg-[#DCEFE2] px-3.5 py-2.5 text-xs text-[#173A2A]">
                  <div className="flex items-center gap-2 font-medium">
                    <Link2 className="h-4 w-4 shrink-0" />
                    <span>Enviar esta DTS ao Controle de DTSs após conferência</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncToDtsControle}
                    className="rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                  >
                    Registrar no Controle de DTSs
                  </button>
                </div>
              )}

              {/* Common Number/Date/Local */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Número</label>
                  <input
                    type="number"
                    value={String(payload.numero || 1)}
                    onChange={(e) => setField('numero', Number(e.target.value))}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Data</label>
                  <input
                    type="date"
                    value={String(payload.dataDoc || '')}
                    onChange={(e) => setField('dataDoc', e.target.value)}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Local</label>
                  <input
                    type="text"
                    value={String(payload.local || 'Niterói')}
                    onChange={(e) => setField('local', e.target.value)}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              {/* Type-specific Fields for Lists & Pauta */}
              {(isLista || tipo === 'pauta_plenaria' || tipo === 'convocacao') && (
                <div className="space-y-3 border-t border-[#ECF2E8] pt-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Título do Documento</label>
                    <input
                      type="text"
                      value={String(payload.titulo || '')}
                      onChange={(e) => setField('titulo', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Subtítulo / Sessão</label>
                    <input
                      type="text"
                      value={String(payload.subtitulo || '')}
                      onChange={(e) => setField('subtitulo', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">Horário Início</label>
                      <input
                        type="time"
                        value={String(payload.horaInicio || '14:00')}
                        onChange={(e) => setField('horaInicio', e.target.value)}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                      />
                    </div>
                    {isLista && (
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                          Linhas adicionais em branco
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={Number(payload.linhasVazias ?? 6)}
                          onChange={(e) => setField('linhasVazias', Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                        />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Local da Sessão</label>
                    <input
                      type="text"
                      value={String(payload.localDetalhe || '')}
                      onChange={(e) => setField('localDetalhe', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                    />
                  </div>
                  {isLista && tipo !== 'lista_notas' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                          Exibir motivo de ausência
                        </label>
                        <select
                          value={String(payload.mostrarMotivo || 'sim')}
                          onChange={(e) => setField('mostrarMotivo', e.target.value)}
                          className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                        >
                          <option value="sim">Sim (coluna dedicada)</option>
                          <option value="nao">Não</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Layout</label>
                        <select
                          value={String(payload.duasColunas || 'nao')}
                          onChange={(e) => setField('duasColunas', e.target.value)}
                          className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                        >
                          <option value="nao">1 coluna padrão</option>
                          <option value="sim">2 colunas paralelas</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* EDITOR DE PONTOS DA PLENÁRIA (EXCLUSIVO PARA PAUTA DA PLENÁRIA) */}
              {showPontosEditor && (
                <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-serif-title text-sm font-semibold text-[#1B4332]">
                      Pontos da Pauta ({pontosPlenaria.length})
                    </h4>
                    {plenarias.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Selecionar reunião para importar pauta"
                          value={selectedPlenariaImportId}
                          onChange={(e) => setSelectedPlenariaImportId(e.target.value)}
                          className="rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-xs"
                        >
                          {plenarias.map((p) => (
                            <option key={p.id} value={p.id}>
                              Plenária {p.numero} ({formatDataBR(p.data)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={importPontosFromPlenaria}
                          className="inline-flex items-center gap-1 rounded bg-[#1B4332] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          Importar Pauta
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newPontoTitulo}
                      onChange={(e) => setNewPontoTitulo(e.target.value)}
                      placeholder="Título do ponto de pauta"
                      className="sm:col-span-6 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={newPontoTipo}
                      onChange={(e) => setNewPontoTipo(e.target.value as PontoPlenariaItem['tipo'])}
                      className="sm:col-span-3 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1.5 text-xs"
                    >
                      <option value="Deliberação">Deliberação</option>
                      <option value="Informe">Informe</option>
                      <option value="Parecer">Parecer</option>
                      <option value="Homologação">Homologação</option>
                    </select>
                    <input
                      type="text"
                      value={newPontoRelator}
                      onChange={(e) => setNewPontoRelator(e.target.value)}
                      placeholder="Relator"
                      className="sm:col-span-2 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addPontoPlenaria}
                      aria-label="Adicionar ponto da plenária"
                      className="sm:col-span-1 flex items-center justify-center rounded-lg bg-[#2F6B4F] py-1.5 text-white hover:bg-[#1B4332]"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {pontosPlenaria.map((pt, idx) => (
                      <div
                        key={pt.id}
                        className="flex items-start gap-2 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-2 text-xs"
                      >
                        <span className="mt-1 font-mono-tab font-semibold text-[#1B4332]">{idx + 1}.</span>
                        <div className="flex-1 space-y-1">
                          <input
                            type="text"
                            value={pt.titulo}
                            onChange={(e) => {
                              const next = pontosPlenaria.map((item, i) =>
                                i === idx ? { ...item, titulo: e.target.value } : item
                              );
                              setField('pontosPlenaria', next);
                            }}
                            className="w-full rounded border border-[#ECF2E8] px-2 py-1 text-xs font-medium text-[#0C1A10]"
                          />
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={pt.tipo || 'Deliberação'}
                              onChange={(e) => {
                                const next = pontosPlenaria.map((item, i) =>
                                  i === idx
                                    ? { ...item, tipo: e.target.value as PontoPlenariaItem['tipo'] }
                                    : item
                                );
                                setField('pontosPlenaria', next);
                              }}
                              className="rounded border border-[#ECF2E8] px-1.5 py-0.5 text-[11px]"
                            >
                              <option value="Deliberação">Deliberação</option>
                              <option value="Informe">Informe</option>
                              <option value="Parecer">Parecer</option>
                              <option value="Homologação">Homologação</option>
                            </select>
                            <input
                              type="text"
                              value={pt.relator || ''}
                              onChange={(e) => {
                                const next = pontosPlenaria.map((item, i) =>
                                  i === idx ? { ...item, relator: e.target.value } : item
                                );
                                setField('pontosPlenaria', next);
                              }}
                              placeholder="Relatoria"
                              className="rounded border border-[#ECF2E8] px-2 py-0.5 text-[11px]"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button type="button" onClick={() => movePonto(idx, -1)} className="rounded p-1 hover:bg-[#ECF2E8]">
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button type="button" onClick={() => movePonto(idx, 1)} className="rounded p-1 hover:bg-[#ECF2E8]">
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setField(
                                'pontosPlenaria',
                                pontosPlenaria.filter((_, i) => i !== idx).map((item, i) => ({ ...item, ordem: i + 1 }))
                              )
                            }
                            className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* COLUNAS DE AVALIAÇÃO — LISTA DE NOTAS */}
              {tipo === 'lista_notas' && (
                <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-serif-title text-sm font-semibold text-[#1B4332]">
                      Colunas de Avaliação ({colunasNotas.length})
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {colunasNotas.map((col, idx) => (
                      <div
                        key={`${col}-${idx}`}
                        className="flex items-center gap-1 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-xs"
                      >
                        <input
                          type="text"
                          value={col}
                          onChange={(e) => {
                            const next = [...colunasNotas];
                            next[idx] = e.target.value;
                            setField('colunas_notas', next);
                          }}
                          className="w-28 bg-transparent text-xs font-medium outline-none"
                        />
                        {colunasNotas.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setField('colunas_notas', colunasNotas.filter((_, i) => i !== idx))}
                            className="text-[#B03A3A]"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newColName}
                      onChange={(e) => setNewColName(e.target.value)}
                      placeholder="Nova coluna (ex.: Arguição)"
                      className="flex-1 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newColName.trim()) return;
                        setField('colunas_notas', [...colunasNotas, newColName.trim()]);
                        setNewColName('');
                      }}
                      className="rounded-lg bg-[#2F6B4F] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      + Coluna
                    </button>
                  </div>
                </div>
              )}

              {/* PARTICIPANTES / CANDIDATOS */}
              {(isLista || tipo === 'ata' || tipo === 'edital') && (
                <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-serif-title text-sm font-semibold text-[#1B4332]">
                      {tipo === 'lista_notas'
                        ? `Candidatos (${participantes.length}) — Ausência & Motivo Editável`
                        : `Participantes / Docentes (${participantes.length})`}
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={loadDocentesCadastro}
                        className="rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-[11px] font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                      >
                        Carregar Cadastro SSN
                      </button>
                      <button
                        type="button"
                        onClick={() => setPasteBoxOpen((v) => !v)}
                        className="rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium hover:bg-[#ECF2E8]"
                      >
                        Colar lista
                      </button>
                      <label className="cursor-pointer rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium hover:bg-[#ECF2E8]">
                        CSV/TXT
                        <input type="file" accept=".csv,.txt" onChange={handleFileImport} className="hidden" />
                      </label>
                      {isLista && (
                        <button
                          type="button"
                          onClick={exportCsvLista}
                          className="inline-flex items-center gap-1 rounded border border-[#B9C7B2] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium hover:bg-[#ECF2E8]"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          CSV
                        </button>
                      )}
                    </div>
                  </div>

                  {pasteBoxOpen && (
                    <div className="space-y-2 rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-2.5">
                      <textarea
                        rows={3}
                        value={pasteRaw}
                        onChange={(e) => setPasteRaw(e.target.value)}
                        placeholder="Cole 1 nome por linha ou separado por ; / Tab"
                        className="w-full rounded border border-[#D9E3D3] p-2 text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setPasteBoxOpen(false)} className="rounded border border-[#D9E3D3] px-2.5 py-1 text-xs">
                          Cancelar
                        </button>
                        <button type="button" onClick={handleImportPaste} className="rounded bg-[#1B4332] px-3 py-1 text-xs font-semibold text-white">
                          Importar Nomes
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateParticipantes([
                          ...participantes,
                          {
                            nome: tipo === 'lista_notas' ? `Candidato(a) ${participantes.length + 1}` : 'Novo Participante',
                            ausente: false,
                            motivoAusencia: '',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Adicionar linha
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const modelName = await promptDialog(
                          'Salvar Modelo de Lista',
                          'Informe um nome para reutilizar esta lista:'
                        );
                        if (!modelName) return;
                        onSaveModelo({
                          id: `mod-${Date.now()}`,
                          nome: modelName,
                          criadoEm: new Date().toISOString().slice(0, 10),
                          itens: participantes,
                        });
                        notify(`Modelo "${modelName}" salvo.`);
                      }}
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#46584A] hover:bg-[#ECF2E8]"
                    >
                      Salvar modelo
                    </button>
                    {gedocModelos.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const m = gedocModelos.find((x) => x.id === e.target.value);
                          if (m) {
                            updateParticipantes(m.itens.map((it) => ({ ...it })));
                            notify(`Modelo "${m.nome}" aplicado.`);
                          }
                        }}
                        className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-xs text-[#1B2A1E]"
                      >
                        <option value="">Aplicar modelo salvo…</option>
                        {gedocModelos.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nome} ({m.itens.length})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {participantes.map((p, idx) => (
                      <div
                        key={`${p.nome}-${idx}`}
                        className={`rounded-lg border p-2.5 text-xs ${
                          p.ausente ? 'border-[#E6CE8A] bg-[#FBEFC9]/55' : 'border-[#D9E3D3] bg-[#FFFFFF]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tab text-[11px] text-[#6B7A6E]">{idx + 1}.</span>
                          <input
                            type="text"
                            value={p.nome}
                            onChange={(e) => {
                              const next = participantes.map((item, i) =>
                                i === idx ? { ...item, nome: e.target.value } : item
                              );
                              updateParticipantes(next);
                            }}
                            className="flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-medium text-[#0C1A10] focus:border-[#B9C7B2] focus:bg-[#FFFFFF]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = participantes.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      ausente: !item.ausente,
                                      motivoAusencia: !item.ausente
                                        ? item.motivoAusencia ||
                                          (tipo === 'lista_notas'
                                            ? 'Ausente na chamada / etapa'
                                            : 'Justificativa prévia registrada à Chefia')
                                        : '',
                                    }
                                  : item
                              );
                              updateParticipantes(next);
                            }}
                            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold ${
                              p.ausente
                                ? 'bg-[#8A6508] text-white'
                                : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#46584A] hover:bg-[#ECF2E8]'
                            }`}
                          >
                            {p.ausente ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                            {p.ausente ? 'Ausente' : 'Presente'}
                          </button>
                          <button type="button" onClick={() => moveParticipante(idx, -1)} className="rounded p-1 hover:bg-[#ECF2E8]">
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button type="button" onClick={() => moveParticipante(idx, 1)} className="rounded p-1 hover:bg-[#ECF2E8]">
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateParticipantes(participantes.filter((_, i) => i !== idx))}
                            className="rounded p-1 text-[#B03A3A] hover:bg-[#F7E0E0]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>

                        {(p.ausente || Boolean(p.motivoAusencia)) && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#E6CE8A]/60 pt-2">
                            <input
                              type="text"
                              value={p.motivoAusencia}
                              onChange={(e) => {
                                const next = participantes.map((item, i) =>
                                  i === idx ? { ...item, motivoAusencia: e.target.value } : item
                                );
                                updateParticipantes(next);
                              }}
                              placeholder="Descreva o motivo da ausência…"
                              className="min-w-[180px] flex-1 rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-xs text-[#0C1A10]"
                            />
                            <select
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                const next = participantes.map((item, i) =>
                                  i === idx ? { ...item, ausente: true, motivoAusencia: e.target.value } : item
                                );
                                updateParticipantes(next);
                              }}
                              className="rounded border border-[#D9E3D3] bg-[#FFFFFF] px-2 py-1 text-[11px] text-[#46584A]"
                            >
                              <option value="">Motivos padrão…</option>
                              {(tipo === 'lista_notas'
                                ? [
                                    'Ausente na chamada da prova',
                                    'Eliminado em etapa anterior',
                                    'Desistência formal protocolada',
                                    'Comparecimento fora do horário',
                                  ]
                                : MOTIVOS_AUSENCIA_PADRAO
                              ).map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Prose / DTS / Convocação / Ata body editors */}
              {['oficio', 'carta', 'atestado', 'autorizacao', 'comunicado', 'convocacao', 'declaracao'].includes(tipo) && (
                <div className="space-y-3 border-t border-[#ECF2E8] pt-3">
                  {(tipo === 'oficio' || tipo === 'carta') && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#46584A]">Cargo Destinatário</label>
                          <input
                            type="text"
                            value={String(payload.destCargo || '')}
                            onChange={(e) => setField('destCargo', e.target.value)}
                            className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#46584A]">Órgão / Setor</label>
                          <input
                            type="text"
                            value={String(payload.destOrgao || '')}
                            onChange={(e) => setField('destOrgao', e.target.value)}
                            className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                          />
                        </div>
                      </div>
                      {tipo === 'oficio' && (
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                            Assunto (frase nominal sem verbo)
                          </label>
                          <input
                            type="text"
                            value={String(payload.assunto || '')}
                            onChange={(e) => setField('assunto', e.target.value)}
                            className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                          />
                        </div>
                      )}
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-[#46584A]">Vocativo</label>
                        <input
                          type="text"
                          value={String(payload.vocativo || '')}
                          onChange={(e) => setField('vocativo', e.target.value)}
                          className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Texto Oficial</label>
                    <textarea
                      rows={5}
                      value={String(payload.texto || '')}
                      onChange={(e) => setField('texto', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {tipo === 'dts' && (
                <div className="space-y-3 border-t border-[#ECF2E8] pt-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Ementa (recuo automático a 9cm)</label>
                    <textarea
                      rows={2}
                      value={String(payload.ementa || '')}
                      onChange={(e) => setField('ementa', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Preâmbulo Complementar</label>
                    <input
                      type="text"
                      value={String(payload.preambulo || '')}
                      onChange={(e) => setField('preambulo', e.target.value)}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                      Dispositivos (1 parágrafo por linha, algarismos romanos)
                    </label>
                    <textarea
                      rows={5}
                      value={Array.isArray(payload.paragrafos) ? (payload.paragrafos as string[]).join('\n') : ''}
                      onChange={(e) => setField('paragrafos', e.target.value.split('\n'))}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>
              )}

              {tipo === 'ata' && (
                <div className="space-y-3 border-t border-[#ECF2E8] pt-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">Nº Reunião</label>
                      <input
                        type="text"
                        value={String(payload.numeroReuniao || '1')}
                        onChange={(e) => setField('numeroReuniao', e.target.value)}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#46584A]">Tipo</label>
                      <select
                        value={String(payload.tipoReuniao || 'Ordinária')}
                        onChange={(e) => setField('tipoReuniao', e.target.value)}
                        className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-sm"
                      >
                        <option value="Ordinária">Ordinária</option>
                        <option value="Extraordinária">Extraordinária</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">Pontos de Pauta (1 por linha)</label>
                    <textarea
                      rows={3}
                      value={Array.isArray(payload.pauta) ? (payload.pauta as string[]).join('\n') : ''}
                      onChange={(e) => setField('pauta', e.target.value.split('\n'))}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                      Deliberações / Narrativa (pretérito perfeito, 1 por linha)
                    </label>
                    <textarea
                      rows={4}
                      value={Array.isArray(payload.decisoes) ? (payload.decisoes as string[]).join('\n') : ''}
                      onChange={(e) => setField('decisoes', e.target.value.split('\n'))}
                      className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {(tipo === 'parecer' || tipo === 'relatorio' || tipo === 'despacho' || tipo === 'edital' || tipo === 'regimento' || tipo === 'regulamento' || tipo === 'processo') && (
                <div className="space-y-2.5 border-t border-[#ECF2E8] pt-3">
                  {tipo === 'parecer' && (
                    <>
                      <textarea rows={2} value={String(payload.sumario || '')} onChange={(e) => setField('sumario', e.target.value)} placeholder="I – Sumário" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea rows={3} value={String(payload.analise || '')} onChange={(e) => setField('analise', e.target.value)} placeholder="II – Análise" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea rows={2} value={String(payload.conclusao || '')} onChange={(e) => setField('conclusao', e.target.value)} placeholder="III – Conclusão" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea rows={2} value={String(payload.recomendacao || '')} onChange={(e) => setField('recomendacao', e.target.value)} placeholder="IV – Recomendação" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                    </>
                  )}
                  {tipo === 'relatorio' && (
                    <>
                      <textarea rows={2} value={String(payload.intro || '')} onChange={(e) => setField('intro', e.target.value)} placeholder="Introdução" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea rows={4} value={String(payload.desenv || '')} onChange={(e) => setField('desenv', e.target.value)} placeholder="Desenvolvimento" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea rows={2} value={String(payload.conclusao || '')} onChange={(e) => setField('conclusao', e.target.value)} placeholder="Conclusão" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                    </>
                  )}
                  {tipo === 'despacho' && (
                    <textarea
                      rows={4}
                      value={Array.isArray(payload.itens) ? (payload.itens as string[]).join('\n') : ''}
                      onChange={(e) => setField('itens', e.target.value.split('\n'))}
                      placeholder="Itens do despacho (1 por linha)"
                      className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs"
                    />
                  )}
                  {(tipo === 'edital' || tipo === 'regimento' || tipo === 'regulamento') && (
                    <>
                      <textarea rows={2} value={String(payload.ementa || '')} onChange={(e) => setField('ementa', e.target.value)} placeholder="Ementa" className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs" />
                      <textarea
                        rows={4}
                        value={
                          Array.isArray(payload.artigos || payload.dispositivos)
                            ? ((payload.artigos || payload.dispositivos) as string[]).join('\n')
                            : ''
                        }
                        onChange={(e) =>
                          setField(tipo === 'edital' ? 'artigos' : 'dispositivos', e.target.value.split('\n'))
                        }
                        placeholder="Artigos / dispositivos (1 por linha)"
                        className="w-full rounded-lg border border-[#D9E3D3] p-2 text-xs"
                      />
                    </>
                  )}
                  {tipo === 'processo' && (
                    <>
                      <input type="text" value={String(payload.numeroProcesso || '')} onChange={(e) => setField('numeroProcesso', e.target.value)} placeholder="Nº Processo SEI" className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs" />
                      <input type="text" value={String(payload.interessado || '')} onChange={(e) => setField('interessado', e.target.value)} placeholder="Interessado" className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs" />
                      <input type="text" value={String(payload.assunto || '')} onChange={(e) => setField('assunto', e.target.value)} placeholder="Assunto" className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs" />
                    </>
                  )}
                </div>
              )}

              {/* Signatário + Observações */}
              <div className="grid grid-cols-1 gap-3 border-t border-[#ECF2E8] pt-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Signatário</label>
                  <select
                    value={String(payload.signatario || 'chefe')}
                    onChange={(e) => {
                      const val = e.target.value;
                      setField('signatario', val);
                      if (val === 'chefe') {
                        setField('sig1Nome', limparTituloAcademico(unidade.chNome));
                        setField('sig1Cargo', unidade.chCargo);
                        setField('sig1Siape', unidade.chSiape);
                      } else if (val === 'subchefe') {
                        setField('sig1Nome', limparTituloAcademico(unidade.subNome));
                        setField('sig1Cargo', unidade.subCargo);
                        setField('sig1Siape', unidade.subSiape);
                      }
                    }}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                  >
                    <option value="chefe">Chefe ({limparTituloAcademico(unidade.chNome)})</option>
                    <option value="subchefe">Subchefe ({limparTituloAcademico(unidade.subNome)})</option>
                    <option value="outro">Outro responsável</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#46584A]">Observações no rodapé</label>
                  <input
                    type="text"
                    value={String(payload.obs || '')}
                    onChange={(e) => setField('obs', e.target.value)}
                    className="w-full rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {String(payload.signatario || '') === 'outro' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    value={String(payload.sigCustomNome || '')}
                    onChange={(e) => setField('sigCustomNome', e.target.value)}
                    placeholder="Nome do signatário"
                    className="rounded-lg border border-[#D9E3D3] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={String(payload.sigCustomCargo || '')}
                    onChange={(e) => setField('sigCustomCargo', e.target.value)}
                    placeholder="Cargo / Função"
                    className="rounded-lg border border-[#D9E3D3] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={String(payload.sigCustomSiape || '')}
                    onChange={(e) => setField('sigCustomSiape', e.target.value)}
                    placeholder="SIAPE"
                    className="rounded-lg border border-[#D9E3D3] px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {/* Compliance Strip */}
              <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#1B4332]">Conferência Manual UFF / IN 26/2022</span>
                  <span className="font-mono-tab text-[#2F6B4F]">{compliance.pct}% conforme</span>
                </div>
                <div className="space-y-1 text-xs">
                  {compliance.checks.map((c, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      {c.status === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2F6B4F]" />
                      ) : (
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            c.status === 'err' ? 'text-[#B03A3A]' : 'text-[#8A6508]'
                          }`}
                        />
                      )}
                      <span
                        className={
                          c.status === 'err'
                            ? 'font-medium text-[#B03A3A]'
                            : c.status === 'warn'
                              ? 'text-[#8A6508]'
                              : 'text-[#46584A]'
                        }
                      >
                        {c.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT A4 PREVIEW COLUMN — MANUAL DE ATOS OFICIAIS UFF (BRASÃO NO TOPO, SEM ESTILIZAÇÃO) */}
          <div className="xl:col-span-7 flex flex-col">
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#46584A]">
                <span className="font-semibold text-[#1B4332]">Prévia Oficial (Manual UFF)</span>
                <span>·</span>
                <span className="font-mono-tab">{Math.round(effectiveZoom * 100)}%</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setOrientacao((o) => (o === 'retrato' ? 'paisagem' : 'retrato'))}
                  className="rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  {orientacao === 'retrato' ? 'A4 Retrato' : 'A4 Paisagem'}
                </button>
                <button
                  type="button"
                  onClick={() => setFitToFrame(true)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    fitToFrame
                      ? 'bg-[#1B4332] text-white'
                      : 'border border-[#D9E3D3] bg-[#F5F8F3] text-[#1B2A1E]'
                  }`}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Ajustar ao quadro
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFitToFrame(false);
                    setManualZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))));
                  }}
                  aria-label="Reduzir zoom"
                  className="rounded-lg border border-[#D9E3D3] p-1.5 text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFitToFrame(false);
                    setManualZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))));
                  }}
                  aria-label="Aumentar zoom"
                  className="rounded-lg border border-[#D9E3D3] p-1.5 text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const htmlDoc = buildStandaloneHtmlDoc();
                    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
                    triggerBlobDownload(blob, `${tipo}_${new Date().toISOString().slice(0, 10)}.html`);
                    notify('Arquivo HTML oficial baixado.');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1.5 text-xs font-medium text-[#1B2A1E] hover:bg-[#ECF2E8]"
                >
                  <Download className="h-3.5 w-3.5" />
                  HTML
                </button>
              </div>
            </div>

            <div
              ref={previewWrapRef}
              className="flex-1 overflow-auto rounded-xl border border-[#D9E3D3] bg-[#ECF2E8] p-5"
            >
              <div
                className="gedoc-scale-wrap mx-auto origin-top transition-transform duration-150"
                style={{
                  width: orientacao === 'paisagem' ? '297mm' : '210mm',
                  transform: `scale(${effectiveZoom})`,
                  transformOrigin: 'top left',
                  marginBottom: `${Math.round((effectiveZoom - 1) * (orientacao === 'paisagem' ? 794 : 1122))}px`,
                }}
              >
                <div
                  id="gedoc-a4-sheet"
                  className={`a4-sheet manual-uff ${orientacao === 'paisagem' ? 'landscape' : ''}`}
                >
                  {/* Classificação Documental no canto superior direito */}
                  <div className="mb-2 text-right text-[9.5pt] text-[#111111]">
                    Classificação Documental: {String(payload.classif || 'Público')}
                  </div>

                  {/* Timbre Institucional com Brasão da República — Manual de Atos UFF Seção 3.5 & 4.1.1 */}
                  <div className="pb-4 text-center text-[#111111]">
                    <img
                      src={BRASAO_SRC}
                      onError={(e) => {
                        if (e.currentTarget.src !== BRASAO_DATA_URI) {
                          e.currentTarget.src = BRASAO_DATA_URI;
                        }
                      }}
                      alt="Brasão de Armas da República Federativa do Brasil"
                      className="brasao-uff"
                    />
                    <div className="text-[11pt] font-bold uppercase tracking-normal">
                      MINISTÉRIO DA EDUCAÇÃO
                    </div>
                    <div className="text-[11pt] font-bold uppercase tracking-normal">
                      UNIVERSIDADE FEDERAL FLUMINENSE
                    </div>
                    {showUnitHierarchy && (
                      <>
                        <div className="text-[10.5pt] uppercase">
                          {unidade.sup}
                        </div>
                        <div className="text-[10.5pt] uppercase">
                          {unidade.nome} ({unidade.sigla})
                        </div>
                        {showUnitAddress && (
                          <div className="mt-0.5 text-[9pt] text-[#222222]">
                            {unidade.end} · CEP {unidade.cep} · Tel. {unidade.tel} · {unidade.mail}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* BODY RENDERED BY DOCUMENT TYPE */}
                  {isLista ? (
                    <div className="mt-2 space-y-3 text-[11pt]">
                      <div className="text-center">
                        <div className="text-[12pt] font-bold uppercase">
                          {String(payload.titulo || 'LISTA OFICIAL')}
                        </div>
                        {Boolean(payload.subtitulo) && (
                          <div className="mt-0.5 text-[11pt]">{String(payload.subtitulo)}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap justify-between gap-2 border border-[#333333] px-3 py-1.5 text-[9.5pt]">
                        <span>
                          <strong>Data:</strong> {formatDataBR(String(payload.dataDoc || ''))}
                          {payload.horaInicio ? ` às ${String(payload.horaInicio)}` : ''}
                        </span>
                        <span>
                          <strong>Local:</strong> {String(payload.localDetalhe || payload.local || 'Niterói/RJ')}
                        </span>
                      </div>

                      {tipo === 'lista_notas' ? (
                        <table className="a4-table">
                          <thead>
                            <tr>
                              <th style={{ width: '6%' }}>Nº</th>
                              <th style={{ width: '28%' }}>Candidato(a)</th>
                              {colunasNotas.map((col, i) => (
                                <th key={i}>{col}</th>
                              ))}
                              <th style={{ width: '22%' }}>Situação / Motivo Ausência</th>
                            </tr>
                          </thead>
                          <tbody>
                            {participantes.map((p, idx) => (
                              <tr key={`${p.nome}-${idx}`}>
                                <td className="text-center">{idx + 1}</td>
                                <td>{p.nome}</td>
                                {colunasNotas.map((_, ci) => (
                                  <td
                                    key={ci}
                                    className={`text-center ${p.ausente ? 'sig-ausente' : ''} ${
                                      ci === colunasNotas.length - 1 ? 'font-bold' : ''
                                    }`}
                                  >
                                    {p.ausente ? '—' : ''}
                                  </td>
                                ))}
                                <td className="text-[8.5pt]">
                                  {p.ausente ? `AUSENTE${p.motivoAusencia ? `: ${p.motivoAusencia}` : ''}` : 'Avaliado(a)'}
                                </td>
                              </tr>
                            ))}
                            {Array.from({ length: Number(payload.linhasVazias || 0) }).map((_, i) => (
                              <tr key={`empty-${i}`}>
                                <td className="text-center">{participantes.length + i + 1}</td>
                                <td>&nbsp;</td>
                                {colunasNotas.map((_, ci) => (
                                  <td key={ci}>&nbsp;</td>
                                ))}
                                <td>&nbsp;</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <table className="a4-table">
                          <thead>
                            <tr>
                              <th style={{ width: '7%' }}>Nº</th>
                              <th style={{ width: payload.mostrarMotivo === 'sim' ? '34%' : '45%' }}>
                                {tipo === 'lista_plenaria' ? 'Docente SSN' : 'Participante'}
                              </th>
                              {payload.mostrarMotivo === 'sim' && (
                                <th style={{ width: '25%' }}>Motivo da Ausência Prévia</th>
                              )}
                              <th>Assinatura</th>
                            </tr>
                          </thead>
                          <tbody>
                            {participantes.map((p, idx) => (
                              <tr key={`${p.nome}-${idx}`}>
                                <td className="text-center">{idx + 1}</td>
                                <td>{p.nome}</td>
                                {payload.mostrarMotivo === 'sim' && (
                                  <td className="text-[9pt]">
                                    {p.ausente ? p.motivoAusencia || 'Ausência justificada' : '—'}
                                  </td>
                                )}
                                <td
                                  className={p.ausente ? 'sig-ausente text-center text-[8.5pt] font-semibold' : ''}
                                  style={{
                                    height:
                                      payload.tamanhoAssinatura === 'xl'
                                        ? '18mm'
                                        : payload.tamanhoAssinatura === 'normal'
                                          ? '11mm'
                                          : '14mm',
                                  }}
                                >
                                  {p.ausente ? 'AUSENTE JUSTIFICADO' : ''}
                                </td>
                              </tr>
                            ))}
                            {Array.from({ length: Number(payload.linhasVazias || 0) }).map((_, i) => (
                              <tr key={`empty-${i}`}>
                                <td className="text-center">{participantes.length + i + 1}</td>
                                <td>&nbsp;</td>
                                {payload.mostrarMotivo === 'sim' && <td>&nbsp;</td>}
                                <td style={{ height: '12mm' }}>&nbsp;</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      {Boolean(payload.obs) && (
                        <p className="text-[9.5pt]">Observação: {String(payload.obs)}</p>
                      )}
                    </div>
                  ) : tipo === 'pauta_plenaria' ? (
                    <div className="mt-2 space-y-4 text-[12pt]">
                      <div className="text-center font-bold">
                        {String(payload.titulo || 'Pauta da Plenária')}
                      </div>
                      <div className="border-b border-t border-[#333333] py-2 text-[10.5pt]">
                        <div>
                          <strong>Data e horário:</strong> {formatDataBR(String(payload.dataDoc || ''))} às{' '}
                          {String(payload.horaInicio || '14:00')}
                        </div>
                        <div>
                          <strong>Local:</strong> {String(payload.localDetalhe || 'Sala 516 / Bloco E')}
                        </div>
                      </div>
                      <div>
                        <div className="mb-2 font-bold">ORDEM DO DIA</div>
                        <table className="a4-table">
                          <thead>
                            <tr>
                              <th style={{ width: '8%' }}>Item</th>
                              <th>Ponto de Pauta</th>
                              <th style={{ width: '18%' }}>Natureza</th>
                              <th style={{ width: '20%' }}>Relatoria</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pontosPlenaria.map((pt, i) => (
                              <tr key={pt.id || i}>
                                <td className="text-center">{i + 1}</td>
                                <td>{pt.titulo}</td>
                                <td className="text-center">{pt.tipo || 'Deliberação'}</td>
                                <td>{pt.relator || 'Chefia SSN'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {Boolean(payload.obs) && <p className="text-[10.5pt]">{String(payload.obs)}</p>}
                      <div className="text-right text-[11pt]">
                        {formatDataExtenso(String(payload.dataDoc || ''), String(payload.local || 'Niterói'))}
                      </div>
                    </div>
                  ) : tipo === 'dts' ? (
                    /* MANUAL DE ATOS OFICIAIS UFF — SEÇÃO 5.13: DETERMINAÇÃO DE SERVIÇO */
                    <div className="mt-3 space-y-4 text-[12pt] text-[#111111]">
                      <div className="text-center uppercase">
                        DETERMINAÇÃO DE SERVIÇO {String(payload.siglaDTS || 'SSN')} Nº{' '}
                        {Number(payload.numero || 1)}, DE{' '}
                        {formatDataExtenso(String(payload.dataDoc || ''), undefined, true).toUpperCase()}
                      </div>

                      {Boolean(payload.ementa) && (
                        <div className="uff-ementa">{String(payload.ementa)}</div>
                      )}

                      <p className="uff-indent">
                        <strong>
                          O CHEFE DO {unidade.nome.toUpperCase()} DA UNIVERSIDADE FEDERAL FLUMINENSE
                        </strong>
                        , {String(payload.preambulo || 'no uso de suas atribuições legais e estatutárias,')}
                      </p>

                      <p className="uff-indent">
                        <strong>RESOLVE:</strong>
                      </p>

                      {(Array.isArray(payload.paragrafos) ? (payload.paragrafos as string[]) : []).map((p, idx) => (
                        <p key={idx} className="uff-indent">
                          {p}
                        </p>
                      ))}

                      <p className="uff-indent">
                        Esta Determinação de Serviço entra em vigor na data de sua{' '}
                        {payload.vigencia === 'assinatura' ? 'assinatura.' : 'publicação.'}
                      </p>
                    </div>
                  ) : tipo === 'ata' ? (
                    /* MANUAL DE ATOS OFICIAIS UFF — SEÇÃO 5.2: ATA COM LINHAS NUMERADAS */
                    <div className="mt-2 space-y-3 text-[12pt] text-[#111111]">
                      <div className="text-center font-bold uppercase">
                        ATA DA {String(payload.numeroReuniao || '1')}ª REUNIÃO{' '}
                        {String(payload.tipoReuniao || 'ORDINÁRIA').toUpperCase()} DO{' '}
                        {String(payload.grupoReunido || unidade.nome).toUpperCase()}
                      </div>
                      <div className="space-y-2">
                        {ataParagraphs.map((line, i) => (
                          <div key={i} className="ata-line">
                            <span className="ata-line-num">{i + 1}</span>
                            <p className="text-justify">{line}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : tipo === 'convocacao' ? (
                    /* MANUAL DE ATOS OFICIAIS UFF — SEÇÃO 5.9: CONVOCAÇÃO */
                    <div className="mt-3 space-y-4 text-[12pt] text-[#111111]">
                      <div className="text-center font-bold uppercase">CONVOCAÇÃO</div>
                      <p className="uff-indent">{String(payload.texto || '')}</p>
                      <div className="pl-[25mm] text-[11pt]">
                        <div>
                          <strong>Data e horário:</strong> {formatDataBR(String(payload.dataDoc || ''))} às{' '}
                          {String(payload.horaInicio || '14:00')}
                        </div>
                        <div>
                          <strong>Local:</strong> {String(payload.localDetalhe || 'Sala 516 / Bloco E')}
                        </div>
                      </div>
                      <div className="text-right">
                        {formatDataExtenso(String(payload.dataDoc || ''), String(payload.local || 'Niterói'))}
                      </div>
                    </div>
                  ) : (
                    /* DEMAIS ESPÉCIES (Ofício 3.8.1, Carta, Despacho, Parecer, Edital etc.) */
                    <div className="mt-2 space-y-4 text-[12pt] text-[#111111]">
                      <div className="uppercase">
                        {`${TIPOS_GEDOC.find((t) => t.id === tipo)?.nome.toUpperCase()} Nº ${Number(
                          payload.numero || 1
                        )}/${String(payload.ano || new Date().getFullYear())}/${unidade.sigla}/${unidade.supSigla}/UFF`}
                      </div>

                      <div className="text-right">
                        {formatDataExtenso(String(payload.dataDoc || ''), String(payload.local || 'Niterói'))}
                      </div>

                      {Boolean(payload.ementa) && <div className="uff-ementa">{String(payload.ementa)}</div>}

                      {tipo === 'oficio' && (
                        <div className="space-y-1">
                          <div>
                            Ao {String(payload.destTratamento || 'Senhor')}{' '}
                            {String(payload.destCargo || '')}
                          </div>
                          {Boolean(payload.destOrgao) && <div>{String(payload.destOrgao)}</div>}
                          {Boolean(payload.assunto) && (
                            <div className="pt-2">
                              <strong>Assunto: {String(payload.assunto)}</strong>
                            </div>
                          )}
                          {Boolean(payload.vocativo) && <div className="uff-indent pt-3">{String(payload.vocativo)}</div>}
                        </div>
                      )}

                      <div className="space-y-3">
                        {String(
                          payload.texto ||
                            [payload.sumario, payload.analise, payload.conclusao, payload.recomendacao]
                              .filter(Boolean)
                              .join('\n\n') ||
                            [payload.intro, payload.desenv, payload.conclusao]
                              .filter(Boolean)
                              .join('\n\n') ||
                            (Array.isArray(payload.itens) ? (payload.itens as string[]).join('\n\n') : '') ||
                            (Array.isArray(payload.artigos || payload.dispositivos)
                              ? ((payload.artigos || payload.dispositivos) as string[]).join('\n\n')
                              : '') ||
                            payload.assunto ||
                            ''
                        )
                          .split('\n\n')
                          .map((p, idx) => (
                            <p key={idx} className="uff-indent">
                              {p}
                            </p>
                          ))}
                      </div>

                      {Boolean(payload.fecho) && <p className="uff-indent pt-2">{String(payload.fecho)},</p>}
                    </div>
                  )}

                  {/* Signature Footer — Manual de Atos UFF Seção 3.4: SEM traço acima do nome e SEM título acadêmico */}
                  <div className="mt-14 flex flex-col items-center text-center text-[11pt] text-[#111111]">
                    <div>
                      {formatarNomeAssinatura(String(payload.sig1Nome || signatarioResolvido.nome))}
                    </div>
                    <div className="text-[10.5pt]">
                      {String(payload.sig1Cargo || signatarioResolvido.cargo)}
                    </div>
                    {(payload.sig1Siape || signatarioResolvido.siape) && (
                      <div className="text-[10pt]">
                        SIAPE {String(payload.sig1Siape || signatarioResolvido.siape)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DOCUMENTOS SALVOS & MODELOS */}
      {subTab === 'salvos' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3">
            <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
              Documentos Salvos no GEDOC ({gedocDocs.length})
            </h3>
            <div className="space-y-2.5">
              {gedocDocs.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F5F8F3] p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#1B4332]">
                      <span>{TIPOS_GEDOC.find((t) => t.id === d.tipo)?.nome || d.tipo}</span>
                      <span>·</span>
                      <span className="truncate text-[#0C1A10]">{d.nome}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#46584A]">{d.finalidade}</p>
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[#6B7A6E]">
                      <span>Atualizado em {new Date(d.atualizadoEm).toLocaleDateString('pt-BR')}</span>
                      {d.linkedDtsId && <span>· Vinculado à DTS #{d.linkedDtsId}</span>}
                      {d.linkedSei && <span>· SEI {d.linkedSei}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenSaved(d)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDialog('Excluir Documento', `Remover "${d.nome}" do acervo GEDOC?`, true);
                        if (ok) {
                          onDeleteDoc(d.id);
                          notify('Documento removido.');
                        }
                      }}
                      className="rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {gedocDocs.length === 0 && (
                <div className="rounded-lg border border-dashed border-[#D9E3D3] p-8 text-center text-sm text-[#6B7A6E]">
                  Nenhum documento salvo ainda.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3">
            <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
              Modelos de Listas ({gedocModelos.length})
            </h3>
            <p className="text-xs text-[#46584A]">
              Relação nominal reutilizável para listas de plenária, presença e bancas.
            </p>
            <div className="space-y-2">
              {gedocModelos.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[#F5F8F3] p-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#0C1A10]">{m.nome}</div>
                    <div className="text-[11px] text-[#6B7A6E]">{m.itens.length} nome(s)</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDialog('Remover modelo', `Excluir o modelo "${m.nome}"?`, true);
                      if (ok) onDeleteModelo(m.id);
                    }}
                    className="rounded p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GUIA MANUAL UFF */}
      {subTab === 'guia' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
              <BookOpen className="h-4 w-4" />
              Regras Fundamentais — Manual de Atos Oficiais da UFF (IN 26/2022)
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['Brasão & Timbre', 'Brasão da República no topo acima de MINISTÉRIO DA EDUCAÇÃO / UFF, sem faixas coloridas.'],
                ['Sem Traço & Sem Títulos', 'Não se usa traço acima da assinatura nem Prof./Dr. junto ao nome (Seção 3.4).'],
                ['DTS (Seção 5.13)', 'Epígrafe sem zero à esquerda, ementa recuada a 9cm sem rótulo, autoridade em negrito e RESOLVE:.'],
                ['Pauta x Lista de Assinatura', 'A Pauta da Plenária é documento separado da Lista de Assinatura em Plenária.'],
              ].map(([tit, desc]) => (
                <div key={tit} className="rounded-lg border border-[#ECF2E8] bg-[#F5F8F3] p-3">
                  <div className="text-xs font-semibold text-[#1B4332]">{tit}</div>
                  <p className="mt-1 text-xs text-[#46584A]">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {TIPOS_GEDOC.map((t) => {
              const g = GEDOC_GUIDE[t.id];
              return (
                <div key={t.id} className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#2F6B4F]" />
                      <h4 className="font-serif-title font-semibold text-[#0C1A10]">
                        {t.ref} · {t.nome}
                      </h4>
                    </div>
                    <span className="text-[11px] font-medium text-[#46584A]">{g.sig}</span>
                  </div>
                  <p className="text-xs text-[#46584A]">{g.def}</p>
                  <div className="text-[11px] text-[#173A2A]">
                    <strong>Estrutura:</strong> {g.estr.join(' · ')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
