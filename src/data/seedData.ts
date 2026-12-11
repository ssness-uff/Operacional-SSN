import type {
  AuditFinding,
  CertameState,
  ConcursoParams,
  ConcursoPhase,
  Docente,
  DocumentoMatrizStatus,
  DtsRecord,
  GedocGroup,
  GedocSavedDoc,
  GedocTipoId,
  MembroExterno,
  OperacionalStore,
  PatrimonioItem,
  PlanilhaSource,
  PlenariaReuniao,
  UnidadeConfig,
} from '../types/ssn';

export interface GedocTipoMeta {
  id: GedocTipoId;
  ref: string;
  nome: string;
  grupo: GedocGroup;
  desc: string;
  publicacao: string;
  pubTone: 'green' | 'amber' | 'gray';
}

export const TIPOS_GEDOC: GedocTipoMeta[] = [
  { id: 'oficio', ref: '3.8.1', nome: 'Ofício', grupo: 'com', desc: 'Comunicação oficial interna e externa entre chefias e setores.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'carta', ref: '3.8.2', nome: 'Carta', grupo: 'com', desc: 'Correspondência institucional para convites, agradecimentos e solicitações.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'ata', ref: '5.2', nome: 'Ata', grupo: 'ato', desc: 'Registro fidedigno das ocorrências, pauta e deliberações em plenária.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'atestado', ref: '5.3', nome: 'Atestado', grupo: 'ato', desc: 'Comprova fato ou situação funcional em razão do cargo.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'autorizacao', ref: '5.4', nome: 'Autorização', grupo: 'ato', desc: 'Ato que permite o exercício de direito ou atividade preexistente.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'comunicado', ref: '5.5', nome: 'Comunicado', grupo: 'ato', desc: 'Cientificação oficial de caráter informativo ou eleitoral.', publicacao: 'Obrigatória p/ Comissões Eleitorais', pubTone: 'amber' },
  { id: 'convocacao', ref: '5.9', nome: 'Convocação', grupo: 'ato', desc: 'Ato convocatório oficial de reunião plenária ou sessão colegiada.', publicacao: 'Envio institucional / Mural', pubTone: 'gray' },
  { id: 'declaracao', ref: '5.11', nome: 'Declaração', grupo: 'ato', desc: 'Declaração formal emitida em razão do cargo ou atuação.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'despacho', ref: '5.12', nome: 'Despacho', grupo: 'ato', desc: 'Decisão administrativa e encaminhamento no processo SEI.', publicacao: 'Não publicável em BS', pubTone: 'gray' },
  { id: 'dts', ref: '5.13', nome: 'Determinação de Serviço (DTS)', grupo: 'ato', desc: 'Designação de comissões, bancas e atribuições internas sobre pessoal.', publicacao: 'Publicação obrigatória em BS', pubTone: 'green' },
  { id: 'edital', ref: '5.14', nome: 'Edital', grupo: 'ato', desc: 'Documento convocatório público para seleções, eleições ou chamadas.', publicacao: 'Obrigatória em BS', pubTone: 'green' },
  { id: 'parecer', ref: '5.21', nome: 'Parecer', grupo: 'ato', desc: 'Opinião técnica ou acadêmica fundamentada sobre matéria específica.', publicacao: 'Não se publica', pubTone: 'gray' },
  { id: 'pauta_plenaria', ref: 'PL-1', nome: 'Pauta da Plenária', grupo: 'ato', desc: 'Documento autônomo com ordem do dia e pontos deliberativos da reunião plenária.', publicacao: 'Ato preparatório da Plenária', pubTone: 'gray' },
  { id: 'processo', ref: '5.22', nome: 'Folha de Processo', grupo: 'ato', desc: 'Capa / folha de autuação e resumo processual.', publicacao: 'Obrigatória em BS (conforme ato)', pubTone: 'green' },
  { id: 'regimento', ref: '5.24', nome: 'Regimento', grupo: 'ato', desc: 'Estrutura orgânica, competências e normas internas de funcionamento.', publicacao: 'Obrigatória em BS', pubTone: 'green' },
  { id: 'regulamento', ref: '5.25', nome: 'Regulamento', grupo: 'ato', desc: 'Normas específicas de procedimentos ou programas departamentais.', publicacao: 'Obrigatória em BS', pubTone: 'green' },
  { id: 'relatorio', ref: '5.26', nome: 'Relatório', grupo: 'ato', desc: 'Exposição fundamentada de atividades, diagnósticos ou resultados.', publicacao: 'Não se publica em BS', pubTone: 'gray' },
  { id: 'lista_presenca', ref: 'LA-1', nome: 'Lista de Assinatura', grupo: 'lista', desc: 'Lista nominal exclusiva para assinaturas em reuniões, bancas ou sessões.', publicacao: 'Documento de conferência', pubTone: 'gray' },
  { id: 'lista_notas', ref: 'LA-2', nome: 'Lista de Notas', grupo: 'lista', desc: 'Colunas de avaliação editáveis, marcação de ausência e justificativa editável.', publicacao: 'Restrito — informação pessoal', pubTone: 'amber' },
  { id: 'lista_plenaria', ref: 'LA-3', nome: 'Lista de Assinatura em Plenária', grupo: 'lista', desc: 'Lista de frequência docente na Plenária com motivo de ausência prévio (sem pauta embutida).', publicacao: 'Documento de conferência', pubTone: 'gray' },
];

export interface GedocGuideEntry {
  def: string;
  comp: string[];
  estr: string[];
  dicas?: string[];
  sig: string;
}

export const GEDOC_GUIDE: Record<GedocTipoId, GedocGuideEntry> = {
  oficio: { def: 'Comunicação de caráter interno e externo.', comp: ['Reitor, Vice-Reitor, Pró-Reitores, Diretores, Coordenadores e Chefias.'], estr: ['Timbre institucional SSN/ESS/UFF com Brasão', 'OFÍCIO Nº XX/ANO/SSN/UFF', 'Local e data · Destinatário · Assunto · Vocativo · Texto · Fecho · Signatário'], sig: 'Conforme o assunto' },
  carta: { def: 'Correspondência pública ou particular para convites e agradecimentos.', comp: ['Dirigentes e servidores autorizados.'], estr: ['Carta nº XX/ANO/SSN · Local e data · Destinatário · Vocativo · Texto · Fecho · Signatário'], sig: 'Conforme o assunto' },
  ata: { def: 'Registro fidedigno de decisões e encaminhamentos em reunião.', comp: ['Servidor designado ou secretaria departamental.'], estr: ['Título em maiúsculas (ATA DA Nº REUNIÃO...), corpo com linhas numeradas em pretérito perfeito, encerramento e assinaturas sem traço.'], sig: 'Público (observada LGPD)' },
  atestado: { def: 'Comprova fato ou situação funcional em razão do cargo.', comp: ['Autoridades competentes.'], estr: ['Título em maiúsculas, texto iniciado por “Atestamos que”.'], sig: 'Restrito quando houver dado pessoal' },
  autorizacao: { def: 'Permite exercício de direito ou ação administrativa preexistente.', comp: ['Autoridades administrativas.'], estr: ['Título, preâmbulo resolutivo, texto iniciado por “Autorizar”.'], sig: 'Público' },
  comunicado: { def: 'Cientificação oficial de interesse colegiado.', comp: ['Autoridades dirigentes.'], estr: ['Título, texto objetivo, local e data, assinatura.'], sig: 'Público' },
  convocacao: { def: 'Ato de convocação formal de membros para sessão ordinária ou extraordinária.', comp: ['Chefia do Departamento ou Presidência de colegiado.'], estr: ['Epígrafe CONVOCAÇÃO, texto único com número da sessão, data, horário e local, data à direita e signatário sem traço.'], sig: 'Público' },
  declaracao: { def: 'Declaração oficial emitida em razão do cargo.', comp: ['Servidores autorizados.'], estr: ['Epígrafe em maiúsculas; texto corrido impessoal; local, data e signatário.'], sig: 'Restrito — informação pessoal' },
  despacho: { def: 'Decisão administrativa ou encaminhamento no processo SEI.', comp: ['Gestores e servidores.'], estr: ['SIGLA/SETOR, DD/MM/AAAA; itens numerados e encaminhamento objetivo.'], sig: 'Conforme o processo SEI' },
  dts: { def: 'Decisões internas sobre designação de bancas, comissões e encargos (Manual Seção 5.13).', comp: ['Chefias de Departamento autorizadas.'], estr: ['DETERMINAÇÃO DE SERVIÇO SSN Nº X, DE DATA; ementa recuada a 9cm sem título; preâmbulo (autoridade em negrito) + RESOLVE:; incisos em romanos; vigência.'], dicas: ['Pode ser pré-editada no GEDOC diretamente a partir do Controle de DTSs e salva no Drive.'], sig: 'Público — BS/UFF' },
  edital: { def: 'Documento convocatório normativo.', comp: ['Reitor, Pró-Reitores, Diretores, Coordenadores e Chefias delegadas.'], estr: ['EDITAL Nº XX/AAAA; ementa; artigos, incisos e alíneas.'], sig: 'Público — BS/UFF' },
  parecer: { def: 'Opinião técnica ou acadêmica fundamentada.', comp: ['Docentes ou comissões designadas.'], estr: ['PARECER Nº XX/ANO; tópicos I – Sumário, II – Análise, III – Conclusão, IV – Recomendação.'], sig: 'Conforme o processo' },
  pauta_plenaria: { def: 'Documento autônomo contendo a pauta oficial da reunião plenária (separado da lista de assinaturas).', comp: ['Chefia do Departamento e Secretaria SSN.'], estr: ['Timbre UFF + Título "Pauta da Plenária Ordinária/Extraordinária X, dd.mm.aaaa", local/horário, relação numerada de pontos e signatário.'], sig: 'Público' },
  processo: { def: 'Folha de autuação e síntese processual.', comp: ['Qualquer interessado ou setor autuador.'], estr: ['Número SEI, interessado, origem, assunto, classificação CONARQ e grau de sigilo.'], sig: 'Conforme classificação' },
  regimento: { def: 'Estrutura e competências internas dos órgãos e comissões.', comp: ['Elaboração pelas chefias/colegiados; aprovação nas instâncias competentes.'], estr: ['Títulos, Capítulos, Seções e Artigos.'], sig: 'Público — BS/UFF' },
  regulamento: { def: 'Normas operacionais de funcionamento.', comp: ['Direções, coordenações, departamentos e comissões.'], estr: ['Capítulos, Seções e Artigos.'], sig: 'Público — BS/UFF' },
  relatorio: { def: 'Exposição de atividades, entregas e evidências.', comp: ['Servidor ou comissão designada.'], estr: ['Título, período, responsável, equipe, introdução, desenvolvimento, conclusão e referências.'], sig: 'Público' },
  lista_presenca: { def: 'Lista nominal com coluna exclusiva de assinatura para sessões, bancas ou reuniões.', comp: ['Servidor, comissão ou banca.'], estr: ['Cole/importe nomes (CSV, TXT) ou carregue do Cadastro SSN.', 'Marque ausência para hachurar a linha de assinatura e informar motivo.'], dicas: ['Suporta exportação HTML/CSV e 2 colunas para listas longas.'], sig: 'Público (LGPD)' },
  lista_notas: { def: 'Lista de avaliação com colunas editáveis e gestão de ausência/motivo.', comp: ['Banca examinadora ou comissão de seleção.'], estr: ['Edite/adicione colunas de avaliação (a última coluna é destacada).', 'Marque candidatos ausentes e edite livremente o motivo da ausência (ex.: Eliminado no sorteio, Ausente na Etapa, Desistente).'], sig: 'Restrito — informação pessoal' },
  lista_plenaria: { def: 'Lista de assinatura e controle de frequência docente da plenária departamental.', comp: ['Chefia do Departamento ou secretaria do SSN.'], estr: ['Importe docentes do Cadastro SSN; a Pauta oficial é emitida em documento separado no GEDOC.', 'Marque ausências e edite justificativas individuais ou em padrão rápido.', 'Suporta ajuste automático ao quadro A4 e 2 colunas.'], sig: 'Público (LGPD)' },
};

export const MOTIVOS_AUSENCIA_PADRAO: string[] = [
  'Férias regulamentares',
  'Licença médica / tratamento de saúde',
  'Licença para capacitação / pós-doutorado',
  'Licença-maternidade / paternidade',
  'Afastamento para participação em evento acadêmico',
  'Atividade de ensino / orientação coincidente',
  'Justificativa prévia registrada à Chefia',
  'Ausente na chamada / desistência formal',
];

export const UNIDADE_INICIAL: UnidadeConfig = {
  nome: 'Departamento de Serviço Social de Niterói',
  sigla: 'SSN',
  sup: 'Escola de Serviço Social',
  supSigla: 'ESS',
  end: 'Campus do Gragoatá, Bloco E, Rua Prof. Marcos Waldemar de Freitas Reis, s/nº',
  cep: '24.210-201 – Niterói – RJ',
  tel: '(21) 2629-0000',
  mail: 'ssn.ess@id.uff.br',
  chNome: 'Prof. Dr. Marco Marques Pestana de Aguiar Guedes',
  chCargo: 'Chefe do Departamento de Serviço Social de Niterói (SSN)',
  chSiape: '1747952',
  subNome: 'Prof.ª Dr.ª Sandra Regina Vaz da Silva',
  subCargo: 'Subchefe do Departamento de Serviço Social de Niterói (SSN)',
  subSiape: '2251217',
  motivosAusencia: MOTIVOS_AUSENCIA_PADRAO,
};

export const DOCENTES_INICIAIS: Docente[] = [
  { id: 'doc-1', nome: 'Ana Lúcia Pereira', siape: '1234567', email: 'ana.lucia@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-2', nome: 'Beatriz Moraes Carvalho', siape: '2345678', email: 'beatriz.moraes@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-3', nome: 'Carlos Eduardo Vasconcelos', siape: '3456789', email: 'carlos.vasconcelos@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-4', nome: 'Denise Souza Ribeiro', siape: '4567890', email: 'denise.ribeiro@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-5', nome: 'Elena Cristina Nogueira', siape: '5678901', email: 'elena.nogueira@id.uff.br', categoria: 'Efetivo', status: 'Afastado' },
  { id: 'doc-6', nome: 'Fernanda Helena Costa', siape: '6789012', email: 'fernanda.costa@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-7', nome: 'Marco Marques Pestana de Aguiar Guedes', siape: '1747952', email: 'marco.guedes@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-8', nome: 'Sandra Regina Vaz da Silva', siape: '2251217', email: 'sandra.vaz@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
  { id: 'doc-9', nome: 'Rafael Augusto Monteiro', siape: '7890123', email: 'rafael.monteiro@id.uff.br', categoria: 'Substituto', status: 'Ativo' },
  { id: 'doc-10', nome: 'Tatiana Oliveira Mendes', siape: '8901234', email: 'tatiana.mendes@id.uff.br', categoria: 'Efetivo', status: 'Ativo' },
];

export const EXTERNOS_INICIAIS: MembroExterno[] = [
  { nome: 'Maria da Silva Santos', siape: '22104591', vinc: 'Aluno' },
  { nome: 'João Henrique Tavares', siape: '3091842', vinc: 'Servidor' },
  { nome: 'Dra. Cláudia Regina Albuquerque (UFRJ)', siape: '', vinc: 'Externo' },
];

export const DTS_INICIAIS: DtsRecord[] = [
  {
    id: 1,
    dts: 'DTS-SSN nº 01/2026, de 12/03/2026',
    assunto: 'Banca Examinadora de Seleção Simplificada — Fundamentos do Serviço Social',
    interessado: 'Seleção Simplificada — Fundamentos do Serviço Social',
    membros:
      'Ana Lúcia Pereira (SIAPE 1234567) – Presidente\nBeatriz Moraes Carvalho (SIAPE 2345678) – Membro\nCarlos Eduardo Vasconcelos (SIAPE 3456789) – Membro\nDenise Souza Ribeiro (SIAPE 4567890) – Suplente',
    controle: 'PUBLICADA',
    atualizadoEm: '2026-03-14',
  },
  {
    id: 2,
    dts: 'DTS-SSN nº 02/2026, de 02/04/2026',
    assunto: 'Comissão de Reformulação Curricular e Estágio Supervisionado',
    interessado: 'Deliberação da 2ª Plenária Ordinária',
    membros:
      'Fernanda Helena Costa (SIAPE 6789012) – Presidente\nSandra Regina Vaz da Silva (SIAPE 2251217) – Membro\nTatiana Oliveira Mendes (SIAPE 8901234) – Membro\nMaria da Silva Santos (Aluno) (SIAPE 22104591) – Membro',
    controle: 'ENVIADA',
    gedocId: 'gedoc-seed-1',
    atualizadoEm: '2026-04-03',
  },
  {
    id: 3,
    dts: 'DTS-SSN nº 03/2026, de 15/04/2026',
    assunto: 'Comissão de Inventário Patrimonial e Levantamento de Compras 2026',
    interessado: 'Secretaria Administrativa SSN',
    membros:
      'Marco Marques Pestana de Aguiar Guedes (SIAPE 1747952) – Presidente\nJoão Henrique Tavares (Servidor) (SIAPE 3091842) – Membro\nRafael Augusto Monteiro (SIAPE 7890123) – Suplente',
    controle: 'EM CONSTRUÇÃO',
    atualizadoEm: '2026-04-17',
  },
];

export const GEDOC_DOCS_INICIAIS: GedocSavedDoc[] = [
  {
    id: 'gedoc-seed-1',
    tipo: 'dts',
    nome: 'DTS SSN nº 2/2026 — Comissão de Estágio',
    finalidade: 'Designação de comissão departamental de estágio supervisionado',
    orientacao: 'retrato',
    atualizadoEm: '2026-04-03T14:20:00',
    linkedDtsId: 2,
    payload: {
      siglaDTS: 'SSN',
      numero: '2',
      classif: 'Público',
      ementa: 'Designa os membros da Comissão de Reformulação Curricular e Estágio Supervisionado do SSN.',
      preambulo: 'no uso de suas atribuições legais e estatutárias, considerando a deliberação da 2ª Plenária Ordinária de 2026,',
      paragrafos: [
        'I – Designar os docentes Fernanda Helena Costa (Presidente, SIAPE 6789012), Sandra Regina Vaz da Silva (Membro, SIAPE 2251217), Tatiana Oliveira Mendes (Membro, SIAPE 8901234) e a discente Maria da Silva Santos (Membro, matrícula 22104591) para comporem a referida Comissão.',
        'II – Estabelecer o prazo de 90 (noventa) dias para apresentação do relatório preliminar à Plenária Departamental.',
      ],
      vigencia: 'publicacao',
      signatario: 'chefe',
      local: 'Niterói',
      dataDoc: '2026-04-02',
    },
  },
  {
    id: 'gedoc-seed-2',
    tipo: 'lista_plenaria',
    nome: 'Lista de Presença — 3ª Plenária Ordinária SSN',
    finalidade: 'Registro de frequência docente na 3ª Reunião Ordinária/2026',
    orientacao: 'retrato',
    atualizadoEm: '2026-04-22T10:15:00',
    linkedPlenariaId: 'plen-3',
    payload: {
      titulo: 'LISTA DE ASSINATURA EM PLENÁRIA',
      subtitulo: '3ª Reunião Plenária Ordinária Departamental — 2026',
      numero: '3',
      ano: 2026,
      dataDoc: '2026-05-12',
      horaInicio: '14:00',
      horaFim: '16:30',
      local: 'Niterói',
      localDetalhe: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      modo: 'preenchida',
      mostrarMotivo: 'sim',
      tamanhoFonte: '10',
      tamanhoAssinatura: 'grande',
      duasColunas: 'nao',
      qtdSig: '1',
      layoutSig: 'empilhado',
      sig1Nome: 'Marco Marques Pestana de Aguiar Guedes',
      sig1Cargo: 'Chefe do Departamento de Serviço Social de Niterói (SSN)',
      sig1Siape: '1747952',
      classif: 'Público',
      participantes: [
        { nome: 'Ana Lúcia Pereira', ausente: false, motivoAusencia: '' },
        { nome: 'Beatriz Moraes Carvalho', ausente: false, motivoAusencia: '' },
        { nome: 'Carlos Eduardo Vasconcelos', ausente: false, motivoAusencia: '' },
        { nome: 'Denise Souza Ribeiro', ausente: false, motivoAusencia: '' },
        { nome: 'Elena Cristina Nogueira', ausente: true, motivoAusencia: 'Licença para capacitação / pós-doutorado' },
        { nome: 'Fernanda Helena Costa', ausente: false, motivoAusencia: '' },
        { nome: 'Marco Marques Pestana de Aguiar Guedes', ausente: false, motivoAusencia: '' },
        { nome: 'Sandra Regina Vaz da Silva', ausente: false, motivoAusencia: '' },
      ],
      obs: 'A ausência justificada previamente dispensa a assinatura presencial.',
    },
  },
  {
    id: 'gedoc-seed-3',
    tipo: 'pauta_plenaria',
    nome: 'Pauta da Plenária Ordinária 3, 12.05.2026',
    finalidade: 'Documento oficial separado com ordem do dia da 3ª Reunião Plenária Ordinária',
    orientacao: 'retrato',
    atualizadoEm: '2026-04-22T10:20:00',
    linkedPlenariaId: 'plen-3',
    payload: {
      titulo: 'Pauta da Plenária Ordinária 3, 12.05.2026',
      subtitulo: 'Departamento de Serviço Social de Niterói — SSN/ESS/UFF',
      numero: '3',
      tipoPlenaria: 'Ordinária',
      dataDoc: '2026-05-12',
      horaInicio: '14:00',
      local: 'Niterói',
      localDetalhe: 'Sala 516 / Bloco E — Campus do Gragoatá, Niterói/RJ',
      classif: 'Público',
      signatario: 'chefe',
      pontosPlenaria: [
        { id: 'pt-1', ordem: 1, titulo: 'Aprovação da Ata da 2ª Reunião Ordinária de 2026', tipo: 'Deliberação', relator: 'Chefia SSN' },
        { id: 'pt-2', ordem: 2, titulo: 'Homologação do Edital de Seleção Simplificada — Fundamentos do Serviço Social', tipo: 'Homologação', relator: 'Banca Examinadora' },
        { id: 'pt-3', ordem: 3, titulo: 'Relatório de necessidades de compras e manutenção da Sala 516', tipo: 'Informe', relator: 'Secretaria SSN' },
      ],
      obs: 'Eventuais solicitações de inclusão de ponto devem ser encaminhadas previamente à Secretaria do SSN.',
    },
  },
];

export const PLENARIAS_INICIAIS: PlenariaReuniao[] = [
  {
    id: 'plen-1',
    ano: '2026',
    numero: '1',
    data: '2026-03-10',
    horario: '14:00',
    tipo: 'Ordinária',
    tituloExtra: '',
    local: 'Sala 516 / Bloco E — Gragoatá',
    idPasta: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    urlPasta: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    pontosPauta: [
      'Aprovação do calendário de plenárias 2026',
      'Designação de banca para seleção simplificada',
      'Informes da Chefia e Coordenações',
    ],
    arquivosEnviados: [
      { nome: 'Ata_Minuta_10.03.2026_Plenaria_Ordinaria.docx', url: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB', enviadoEm: '2026-03-11' },
    ],
  },
  {
    id: 'plen-2',
    ano: '2026',
    numero: '2',
    data: '2026-04-14',
    horario: '14:00',
    tipo: 'Ordinária',
    tituloExtra: '',
    local: 'Sala 516 / Bloco E — Gragoatá',
    idPasta: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    urlPasta: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    pontosPauta: [
      'Aprovação da Ata anterior',
      'Comissão de Reformulação Curricular e Estágio Supervisionado',
      'Levantamento de compras departamentais 2026',
    ],
    arquivosEnviados: [
      { nome: 'Pauta_Oficial_14.04.2026.docx', url: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB', enviadoEm: '2026-04-13' },
    ],
  },
  {
    id: 'plen-3',
    ano: '2026',
    numero: '3',
    data: '2026-05-12',
    horario: '14:00',
    tipo: 'Ordinária',
    tituloExtra: '',
    local: 'Sala 516 / Bloco E — Gragoatá',
    idPasta: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    urlPasta: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    pontosPauta: [
      'Aprovação da Ata da 2ª Reunião Ordinária de 2026',
      'Homologação do Edital de Seleção Simplificada — Fundamentos do Serviço Social',
      'Relatório de necessidades de compras e manutenção da Sala 516',
    ],
    arquivosEnviados: [],
  },
];

export const CONCURSO_MATRIZ_DOCS: string[] = [
  'Portaria / DTS de Designação da Banca (Titulares e Suplentes)',
  'Termos de Aceite e Declarações de Não Impedimento',
  'Edital do Certame e Cronograma publicados',
  'Lista de Presença (Prova Escrita)',
  'Lista de Instalação da Banca',
  'Lista de Término de Prova e Códigos de Desidentificação',
  'Lista de Códigos de Desidentificação',
  'Listagem dos Pontos de Prova',
  'Folhas de Provas e Rascunhos',
  'Fichas de Avaliação da Banca',
  'Lista de Notas (consolidada e desidentificada)',
  'Folhas de Registro de Notas/Correção de Candidatos',
  'Provas Escritas Desidentificadas',
  'Resultado Assinado (Prova Escrita)',
  'Lista de Vista de Prova (assinaturas)',
  'Listagem de Vistas Digitalizada (Drive)',
  'Lista de Entrega de Barema',
  'Formulários do Barema e Lattes dos Habilitados',
  'Lista de Apresentação da Prova Didática',
  'Planos de Aula (3 vias por candidato)',
  'Fichas de Avaliação Didática (por examinador)',
  'Ata Final do Processo Seletivo',
  'Ata Final em PDF (assinada e arquivada)',
  'Mapas CPD Oficiais (parciais e finais)',
  'Despacho da Chefia no SEI',
  'Identificação de Caixa-Arquivo (etiquetas)',
  'Termo de Encerramento e Lacre da Caixa-Arquivo',
];

export function buildMatrizDocsInitial(): DocumentoMatrizStatus[] {
  return CONCURSO_MATRIZ_DOCS.map((nome, idx) => ({
    nome,
    produzido: idx < 6,
    conferido: idx < 4,
    assinado: idx < 3,
    digitalizado: idx < 2,
    sei: idx < 2,
    caixa: false,
  }));
}

export function createDefaultConcursoParams(overrides: Partial<ConcursoParams> = {}): ConcursoParams {
  return {
    certameId: 'cert-subst-2026',
    certameLabel: 'Seleção Simplificada — Fundamentos do Serviço Social (2026)',
    dept: 'Departamento de Serviço Social de Niterói (SSN/ESS)',
    area: 'Fundamentos do Serviço Social e Trabalho Profissional',
    edital: 'Edital nº 042/2026 — PROGEPE/UFF',
    sei: '23069.152410/2026-18',
    datas: '18 a 22 de maio de 2026',
    local: 'Bloco E — Campus do Gragoatá, Niterói/RJ',
    tipoCertame: 'substituto',
    salaEscrita: 'Sala 207, Bloco E',
    salaDidatica: 'Sala 208, Bloco E',
    salaBanca: 'Sala 209, Bloco E',
    emailSSN: 'ssn.ess@id.uff.br',
    emailCPD: 'professorsubstituto.dgld.cpd@id.uff.br',
    pesoEscrita: 4,
    pesoDidatica: 3,
    pesoTitulos: 3,
    pesoTitG1: 4,
    pesoTitG2: 3,
    pesoTitG3: 2,
    pesoTitG4: 1,
    parametersConfirmed: true,
    ...overrides,
  };
}

export function buildDefaultConcursoPhases(): ConcursoPhase[] {
  return [
    {
      key: 'precertame',
      title: '1. Fase Pré-Certame',
      subtitle: 'Instrução do Processo SEI, Portarias/DTSs e Preparação da Banca',
      explainer: {
        objetivo: 'Garantir a legalidade da constituição da Banca Examinadora e abertura regular do Processo SEI.',
        responsavel: 'Chefia do SSN',
        cronograma: 'Até 10 dias antes do início das provas presenciais.',
        comoFunciona: 'A Chefia emite a DTS/Portaria designando titulares e suplentes ({membrosBanca}), recolhe Termos de Aceite/Não Impedimento, confere pagamentos e isenções e autua o Processo SEI {sei}.',
        documentos: 'DTS/Portaria de Banca, Termos de Aceite, Declarações de Não Impedimento, Edital.',
        alerta: 'Verificar ausência estrita de parentesco ou orientação acadêmica recente entre membros da Banca e candidatos.',
      },
      items: [
        { id: 'pc1', role: 'Chefia', text: 'Elaborar e assinar Portaria/DTS de Designação da Banca Examinadora (Titulares e Suplentes)', done: true, dueDate: '2026-04-25', date: '2026-04-24', obs: 'Vinculada à DTS-SSN nº 01/2026' },
        { id: 'pc2', role: 'Chefia', text: 'Coletar Termos de Aceite e Declarações de Não Impedimento/Suspeição de todos os examinadores', done: true, dueDate: '2026-04-28', date: '2026-04-27', obs: '' },
        { id: 'pc3', role: 'Chefia', text: 'Abrir o Processo SEI {sei}, anexando o {edital} publicado e a relação oficial de inscritos', done: true, dueDate: '2026-04-30', date: '2026-04-29', obs: '' },
        { id: 'pc4', role: 'Chefia', text: 'Conferir pagamentos e isenções no PASUFF e homologar a lista de inscritos', done: false, dueDate: '2026-05-05', date: '', obs: '' },
        { id: 'pc5', role: 'Chefia', text: 'Definir e comunicar as salas: Prova Escrita ({salaEscrita}), Didática ({salaDidatica}) e Banca ({salaBanca})', done: false, dueDate: '2026-05-08', date: '', obs: '' },
      ],
    },
    {
      key: 'dia0',
      title: '2. Logística - Dia 0',
      subtitle: 'Infraestrutura Física, Impressos, Envelopes de Sigilo e Caixas-Arquivo',
      explainer: {
        objetivo: 'Preparar o ambiente presencial e todo o material físico exigido para a aplicação e sigilo das provas.',
        responsavel: 'Secretaria do Certame',
        cronograma: 'Véspera do primeiro dia de provas (Dia 0).',
        comoFunciona: 'A Secretaria reserva e sinaliza as salas, monta as duas Caixas-Arquivo (Certame e Banca) e imprime toda a documentação operacional: listas, fichas, códigos, folhas de prova, rascunhos, edital e cronograma.',
        documentos: 'Caixas-Arquivo, Listas de Presença, Fichas de Avaliação, Folhas de Prova, Identificações.',
        alerta: 'As tiras de papel para sorteio devem ter gramatura e dobras rigorosamente idênticas para evitar vícios.',
      },
      items: [
        { id: 'd01', role: 'Secretaria', text: 'Reservar e sinalizar a {salaEscrita} com cartazes informativos (Prova Escrita)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd02', role: 'Secretaria', text: 'Reservar e sinalizar a {salaDidatica} com cartazes informativos (Prova Didática)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd03', role: 'Secretaria', text: 'Preparar a {salaBanca} (reservada à Banca) com materiais de apoio e sigilo', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd04', role: 'Secretaria', text: 'Montar a Caixa-Arquivo do Certame etiquetada com o padrão institucional SSN', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd05', role: 'Secretaria', text: 'Montar a Caixa-Arquivo exclusiva da Banca (material sigiloso — provas e fichas)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd06', role: 'Secretaria', text: 'Imprimir: Lista de Presença', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd07', role: 'Secretaria', text: 'Imprimir: Lista de Instalação da Banca', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd08', role: 'Secretaria', text: 'Imprimir: Lista de Término de Prova e Códigos de Desidentificação', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd09', role: 'Secretaria', text: 'Imprimir: Lista de Códigos de Desidentificação', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd10', role: 'Secretaria', text: 'Imprimir: Listagem dos Pontos de Prova', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd11', role: 'Secretaria', text: 'Imprimir: Lista de Notas (lançamento provisório)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd12', role: 'Secretaria', text: 'Imprimir: Identificação de Caixa-Arquivo (etiquetas)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd13', role: 'Secretaria', text: 'Imprimir: Folhas de Provas e Rascunhos', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd14', role: 'Secretaria', text: 'Imprimir: Fichas de Avaliação da Banca', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd15', role: 'Secretaria', text: 'Imprimir: Listagem de Notas (consolidada)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd16', role: 'Secretaria', text: 'Imprimir: Folhas de Registro de Notas/Correção de Candidatos', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd17', role: 'Secretaria', text: 'Imprimir: Lista de Notas Desidentificadas', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd18', role: 'Secretaria', text: 'Imprimir: Identificação das Salas', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd19', role: 'Secretaria', text: 'Imprimir: {edital}', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd20', role: 'Secretaria', text: 'Imprimir: Cronograma do Certame', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd21', role: 'Secretaria', text: 'Preparar envelopes pardos e papeis idênticos com os pontos do edital para o sorteio', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'dia1',
      title: '3. Prova Escrita & Desidentificação',
      subtitle: 'Aplicação, Sigilo e Correção Cega da Prova Escrita',
      explainer: {
        objetivo: 'Garantir a lisura, imparcialidade e sigilo na aplicação e correção da prova escrita.',
        responsavel: 'Banca Examinadora, Fiscal & Secretaria',
        cronograma: 'Dia 1 (Manhã / Tarde) — local: {salaEscrita}.',
        comoFunciona: 'Chamamento e verificação de documentos, sorteio público do ponto, tempo de consulta prévia, realização da prova, desidentificação cega com códigos sorteados. A banca corrige sem identificar o candidato e após a nota ocorre a reidentificação pública.',
        documentos: 'Lista de Presença, Ata do Sorteio, Provas Desidentificadas, Fichas de Avaliação, Resultado Assinado.',
        alerta: 'Nenhum candidato pode assinar ou fazer marcas identificatórias nas folhas de resposta.',
      },
      items: [
        { id: 'd1a', role: 'Fiscal', text: 'Identificar presencialmente os candidatos com documento original com foto e colher assinaturas na Lista de Presença', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1b', role: 'Banca', text: 'Sorteio público do Ponto da Prova Escrita e concessão do tempo regulamentar de consulta', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1c', role: 'Fiscal', text: 'Proceder à desidentificação das provas em envelopes lacrados com códigos numéricos aleatórios', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1d', role: 'Banca', text: 'Correção cega das provas e preenchimento das Fichas de Avaliação por critério', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1e', role: 'Secretaria', text: 'Realizar reidentificação, consolidar os mapas e lançar o resultado no CPD', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1f', role: 'Secretaria', text: 'Produzir lista com o resultado para publicação em mural e e-mail institucional', done: false, dueDate: '', date: '', obs: '' },
        { id: 'd1g', role: 'Banca', text: 'Assinar o Resultado da Prova Escrita (Resultado Assinado) para encaminhamento e arquivo', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'recursos',
      title: '4. Vista, Reconsideração e Recursos',
      subtitle: 'Garantia do Contraditório e Ampla Defesa',
      explainer: {
        objetivo: 'Dar transparência e julgar requerimentos ou pedidos de vista/recurso formalizados por candidatos.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Prazo editalício (ex: 24h a 48h após publicação de resultados parciais).',
        comoFunciona: 'A Secretaria recebe os candidatos no horário pré-determinado para vista, confere assinaturas e digitaliza a listagem em pasta virtual (Drive). A Banca emite Parecer Técnico Fundamentado.',
        documentos: 'Formulário de Vista, Requerimento de Recurso, Parecer Fundamentado, Digitalizações no Drive.',
        alerta: 'Respeitar rigorosamente o prazo do edital. O Parecer da Banca deve ser individualizado.',
      },
      waived: false,
      items: [
        { id: 'rc1', role: 'Secretaria', text: 'Receber e registrar protocolo de pedido de vista ou recurso tempestivo no SEI/E-mail oficial', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rc2', role: 'Secretaria', text: 'Receber candidatos para vista no horário pré-determinado', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rc3', role: 'Secretaria', text: 'Listar e conferir assinatura de candidatos que pediram vista de prova', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rc4', role: 'Secretaria', text: 'Digitalizar e salvar em pasta virtual (Drive) a listagem de vistas (quando houver)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rc5', role: 'Banca', text: 'Análise técnica do mérito e emissão de Parecer Fundamentado assinado por toda a banca', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rc6', role: 'Secretaria', text: 'Notificar candidato por e-mail, anexar parecer no SEI e atualizar notas no CPD se alteradas', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'titulos',
      title: '5. Prova de Títulos & Barema',
      subtitle: 'Análise Curricular e Lattes dos Habilitados',
      explainer: {
        objetivo: 'Classificar os candidatos habilitados mediante valoração de títulos comprovados, com pesos internos dos Grupos I, II, III e IV.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Conforme cronograma após divulgação da prova escrita.',
        comoFunciona: 'Apenas aprovados na prova escrita entregam o Lattes comprovado, exclusivamente à Banca. A Banca confere, efetua glosas justificadas e calcula pontos aplicando os pesos internos dos Grupos ({pesoTitG1}, {pesoTitG2}, {pesoTitG3}, {pesoTitG4}).',
        documentos: 'Baremas preenchidos, Cópia dos Currículos Lattes comprovados, Lista de Entrega de Barema.',
        alerta: 'Títulos não comprovados ou apresentados fora da ordem do Barema devem ser expressamente glosados.',
      },
      items: [
        { id: 'pt1', role: 'Banca', text: 'Recebimento do Currículo Lattes documentado exclusivamente dos aprovados na prova escrita', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pt2', role: 'Banca', text: 'Conferência dos comprovantes via Barema e justificativa expressa de glosas (aplicando pesos internos dos Grupos I–IV)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pt3', role: 'Secretaria', text: 'Lista de Entrega de Barema — registro e arquivo das entregas dos candidatos', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pt4', role: 'Secretaria', text: 'Lançamento das notas da Prova de Títulos no CPD e publicação do resultado', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'didatica',
      title: '6. Prova Didática & Arguição',
      subtitle: 'Sessão Pública de Apresentação de Aula — {salaDidatica}',
      explainer: {
        objetivo: 'Avaliar a capacidade didático-pedagógica, domínio do tema e clareza de exposição do candidato.',
        responsavel: 'Banca Examinadora (condução) & Secretaria (lista de apresentação)',
        cronograma: 'Sorteio do ponto 24 horas antes da prova didática.',
        comoFunciona: 'Sorteia-se o ponto único com 24h de antecedência. A Secretaria cria a lista de apresentação. No dia, a Banca conduz a sessão (30–40 min + 10 min de arguição) e cada examinador atribui nota individual.',
        documentos: 'Ata de Sorteio 24h, Lista de Apresentação, Planos de Aula, Fichas de Avaliação.',
        alerta: 'A sessão é pública. Nota mínima de habilitação = 7,0.',
      },
      items: [
        { id: 'pd1', role: 'Banca', text: 'Realizar sorteio do ponto único da Prova Didática com antecedência mínima obrigatória de 24 horas', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pd2', role: 'Banca', text: 'Sorteio da ordem de apresentação e recolhimento de 3 vias do Plano de Aula de cada candidato', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pd3', role: 'Banca', text: 'Conduzir e cronometrar a sessão pública (30 a 40 min de aula + 10 min de arguição)', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pd4', role: 'Banca', text: 'Preenchimento individual das Fichas de Avaliação e lançamento do resultado no CPD', done: false, dueDate: '', date: '', obs: '' },
        { id: 'pd5', role: 'Secretaria', text: 'Criação da Lista de Apresentação da Prova Didática (ordem de apresentação)', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'resultado',
      title: '7. Resultado Final & Desempate',
      subtitle: 'Consolidação de Médias Ponderadas e Classificação',
      explainer: {
        objetivo: 'Apurar a Média Final Ponderada ({pesoEscrita}/{pesoDidatica}/{pesoTitulos}) e critérios legais de desempate.',
        responsavel: 'Banca Examinadora & Secretaria',
        cronograma: 'Após término da Prova Didática.',
        comoFunciona: 'Calcula-se a média ponderada, aplica-se desempate e lavra-se a Ata Final.',
        documentos: 'Ata Final, Mapa de Notas Final (CPD), Resultado Assinado.',
        alerta: 'Conferir a ordem dos critérios de desempate conforme o {edital}.',
      },
      items: [
        { id: 'rf1', role: 'Secretaria', text: 'Calcular médias finais ponderadas no CPD e gerar o Mapa Final do Concurso', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rf2', role: 'Banca', text: 'Aplicar critérios legais de desempate e lavrar a Ata Final do Processo Seletivo', done: false, dueDate: '', date: '', obs: '' },
        { id: 'rf3', role: 'Secretaria', text: 'Assinar a Ata Final com a Banca e publicar nos canais oficiais', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
    {
      key: 'encerramento',
      title: '8. Encerramento & Custódia',
      subtitle: 'Digitalização SEI e Arquivamento Físico',
      explainer: {
        objetivo: 'Concluir instrução do Processo SEI para homologação e lacrar acervo físico.',
        responsavel: 'Chefia do SSN & Secretaria',
        cronograma: 'Imediatamente após a divulgação do resultado final.',
        comoFunciona: 'Digitalização integral, despacho cronológico da Chefia no SEI e envio para DGLD/CPD.',
        documentos: 'Despacho da Chefia no SEI, Termo de Encerramento, Caixa-Arquivo Lacrada.',
        alerta: 'Nenhum documento físico pode ser descartado.',
      },
      items: [
        { id: 'ec1', role: 'Secretaria', text: 'Digitalizar todas as provas, listas de presença e formulários em PDF', done: false, dueDate: '', date: '', obs: '' },
        { id: 'ec2', role: 'Chefia', text: 'Organizar árvore do Processo SEI e emitir Despacho da Chefia', done: false, dueDate: '', date: '', obs: '' },
        { id: 'ec3', role: 'Chefia', text: 'Tramitar Processo SEI para a DGLD/CPD solicitando publicação da Homologação no DOU', done: false, dueDate: '', date: '', obs: '' },
        { id: 'ec4', role: 'Secretaria', text: 'Acondicionar, lacrar e etiquetar a Caixa-Arquivo na custódia física do SSN', done: false, dueDate: '', date: '', obs: '' },
      ],
    },
  ];
}

export const CERTAME_INICIAL: CertameState = {
  params: createDefaultConcursoParams(),
  phases: buildDefaultConcursoPhases(),
  candidates: [
    { name: 'Candidata Mariana Ferreira de Souza', presence: 'Presente', esc: 8.75, did: 8.5, tit: 16.0 },
    { name: 'Candidato Lucas Prado Vasconcelos', presence: 'Presente', esc: 7.5, did: 8.0, tit: 12.0 },
    { name: 'Candidata Beatriz Lima Nogueira', presence: 'Ausente', esc: 0, did: 0, tit: 0 },
  ],
  barema: [
    { g1: 3, g2: 2, g3: 1, g4: 1 },
    { g1: 2, g2: 1, g3: 1, g4: 0 },
    { g1: 0, g2: 0, g3: 0, g4: 0 },
  ],
  occurrences: [],
  noOccurrences: false,
  matrizDocs: buildMatrizDocsInitial(),
};

export const PATRIMONIO_INICIAL: PatrimonioItem[] = [
  { id: 1, tipo: 'Patrimônio', quantidade: 1, descricao: 'Computador Desktop Dell OptiPlex + Monitor 24"', tombamento: 'UFF-004812', local: 'Sala 516', estado_conservacao: 'Em uso', ano: '2026', observacao: 'Estação principal da secretaria' },
  { id: 2, tipo: 'Patrimônio', quantidade: 1, descricao: 'Impressora Multifuncional Laser HP Pro M428', tombamento: 'UFF-005190', local: 'Sala 516', estado_conservacao: 'Precisa de reparo', ano: '2026', observacao: 'Solicitado toner reserva e revisão do alimentador' },
  { id: 3, tipo: 'Patrimônio', quantidade: 2, descricao: 'Armário de Aço 2 Portas para Caixas-Arquivo', tombamento: 'UFF-002314', local: 'Sala 516', estado_conservacao: 'Em uso', ano: '2026', observacao: 'Guarda de acervos de concursos' },
  { id: 4, tipo: 'Patrimônio', quantidade: 1, descricao: 'Projetor Multimídia Epson PowerLite', tombamento: 'UFF-003940', local: 'Sala 516', estado_conservacao: 'Inutilizado', ano: '2026', observacao: 'Lâmpada queimada — chamado aberto na SINFRA' },
  { id: 5, tipo: 'Patrimônio', quantidade: 4, descricao: 'Cadeira Giratória Ergonômica com Braços', tombamento: 'UFF-006102', local: 'Sala da Chefia', estado_conservacao: 'Novo', ano: '2026', observacao: '' },
  { id: 6, tipo: 'Compras', quantidade: 10, descricao: 'Resma Papel A4 75g Alcalino (500 fls)', ano: '2026', qtd_recebida: 6, status_entrega: 'Parcial', observacao: 'Entrega complementar aguardada no almoxarifado ESS' },
  { id: 7, tipo: 'Compras', quantidade: 4, descricao: 'Cartucho de Toner Preto HP 58A', ano: '2026', qtd_recebida: 0, status_entrega: 'Pendente', observacao: 'Aprovado na 2ª Plenária Ordinária' },
  { id: 8, tipo: 'Compras', quantidade: 30, descricao: 'Caixa-Arquivo Polionda Azul Ofício', ano: '2026', qtd_recebida: 30, status_entrega: 'Completo', observacao: 'Recebida para custódia de concursos 2026' },
];

export const PLANILHAS_INICIAIS: PlanilhaSource[] = [
  {
    id: 'src-dts',
    modulo: 'DTSs & Comissões',
    nome: 'Controle de Publicações de DTSs e Comissões',
    tipo: 'Google Sheets',
    resourceId: '1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M',
    url: 'https://docs.google.com/spreadsheets/d/1yNzfSDtzsNpm_nbnROa1Fh2EGlbrzop-Pu_z78PFK0M/edit',
    abas: 'Página1 (DTSs) · Docentes · NaoDocentes',
    descricao: 'Base oficial das Determinações de Serviço, membros das comissões, status ENVIADA/PUBLICADA e cadastros auxiliares.',
    statusConexao: 'Configurado',
  },
  {
    id: 'src-gedoc-docentes',
    modulo: 'GEDOC · Documentos Oficiais',
    nome: 'Planilha de Cadastro Docente SSN (GEDOC)',
    tipo: 'Google Sheets',
    resourceId: '16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo',
    url: 'https://docs.google.com/spreadsheets/d/16X6rd6ZfNasrMYj654-me_AuUHR52jKGp1JPZjyAxqo/edit',
    abas: 'Docentes · Unidades · Templates',
    descricao: 'Alimenta o botão “Carregar do Cadastro SSN” no GEDOC para listas de presença, plenárias e bancas.',
    statusConexao: 'Configurado',
  },
  {
    id: 'src-gedoc-drive',
    modulo: 'GEDOC · Documentos Oficiais',
    nome: 'Pasta Raiz de Exportações GEDOC no Drive',
    tipo: 'Pasta Google Drive',
    resourceId: '1HUBL85oFy42xMG6bPIOtekTgBevlgtde',
    url: 'https://drive.google.com/drive/folders/1HUBL85oFy42xMG6bPIOtekTgBevlgtde',
    abas: 'Exportações DOCX / XLSX / PDF',
    descricao: 'Destino de arquivos gerados pelo GEDOC quando integrado via Apps Script (`DriveApp.getFolderById`).',
    statusConexao: 'Configurado',
  },
  {
    id: 'src-patrimonio',
    modulo: 'Gestão Patrimonial & Compras',
    nome: 'Planilha Gestão Patrimonial Integrada — SSN/UFF',
    tipo: 'Google Sheets',
    resourceId: '1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q',
    url: 'https://docs.google.com/spreadsheets/d/1DqvNgN4SHF_abwd2ETOemfVorjDrcRaC57nz5knPj_Q/edit?gid=0#gid=0',
    abas: 'Bens Patrimoniais e Pedidos de Compra (Aba 1)',
    descricao: 'Controla bens tombados por sala, estado de conservação e entregas anuais de compras.',
    statusConexao: 'Configurado',
  },
  {
    id: 'src-plenarias-drive',
    modulo: 'Preparador de Plenárias',
    nome: 'Pasta Raiz das Plenárias Departamentais',
    tipo: 'Pasta Google Drive',
    resourceId: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    url: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
    abas: 'Subpastas Anuais / Reuniões Ordinárias e Extraordinárias',
    descricao: 'Armazena atas, listas de presença e pautas geradas automaticamente por reunião.',
    statusConexao: 'Configurado',
  },
  {
    id: 'src-plenarias-mae',
    modulo: 'Preparador de Plenárias',
    nome: 'Planilha_Mae_Plenarias_SSN',
    tipo: 'Google Sheets',
    resourceId: 'AUTO_DISCOVERY_BY_NAME',
    url: 'https://docs.google.com/spreadsheets/',
    abas: 'Docentes · Calendario_Reunioes',
    descricao: 'Localizada por nome ou configurável via ID_PLANILHA_MAE no Apps Script para histórico e e-mails de convocação.',
    statusConexao: 'Pendente ID',
  },
  {
    id: 'src-concursos',
    modulo: 'Concursos & Seleções',
    nome: 'Planilha & Acervo CONCURSOS E SELEÇÕES',
    tipo: 'Apps Script Bound',
    resourceId: 'CONCURSOS E SELEÇÕES - Google Drive',
    url: 'https://drive.google.com/drive/',
    abas: 'Dados_Certame · Backups_Automaticos',
    descricao: 'Grava o JSON multi-certame por aba de certame, backups diários e gera Atas Finais em Google Docs/PDF.',
    statusConexao: 'Pendente ID',
  },
];

export const AUDIT_FINDINGS: AuditFinding[] = [
  {
    id: 'aud-1',
    categoria: 'Arquitetura Apps Script',
    severidade: 'Alta',
    origem: 'Todos os 5 arquivos .gs originais',
    problema: 'Colisão de símbolos globais (doGet, getDados, fmtBR, sanitizeNome, salvarLote) impedia juntar os 5 back-ends no mesmo projeto Apps Script.',
    correcaoAplicada: 'Definido padrão único de roteador (API_DTS_*, API_GEDOC_*, API_PLEN_*, API_CONC_*, API_PAT_*) e ponte centralizada pronta para implantação.',
  },
  {
    id: 'aud-2',
    categoria: 'Lógica & Bug',
    severidade: 'Alta',
    origem: 'Plenárias (Código.gs / Index.html)',
    problema: 'Chamada de gerarPautaDocDrive() referenciava variável indefinida "destino"; renderizarReunioes() abortava porque #meetingsContainer não existia no DOM lateral.',
    correcaoAplicada: 'Módulo de Plenárias reconstruído com seletor explícito de reunião, árvore de pastas funcional e criação segura do documento de pauta/convocação.',
  },
  {
    id: 'aud-3',
    categoria: 'Lógica & Bug',
    severidade: 'Média',
    origem: 'Concursos (Index.html)',
    problema: 'Checkboxes da Matriz de Documentos SEI (27 documentos x 6 etapas) eram renderizados sem estado persistido ou handler de salvamento.',
    correcaoAplicada: 'Matriz agora persiste cada etapa por certame, atualiza o indicador real (produzidos/total) e integra com geração de DTS/Listas no GEDOC.',
  },
  {
    id: 'aud-4',
    categoria: 'UX & Design',
    severidade: 'Média',
    origem: 'GEDOC (Index.html)',
    problema: 'Fundo escuro (#2b2f33) na área da folha A4 quebrava a identidade institucional clara e ocultava parte da folha sem ajuste automático ao quadro.',
    correcaoAplicada: 'Remodelado para quadro em papel sálvia claro (#ECF2E8), borda suave e controle automático de “Ajustar ao quadro” + zoom granular.',
  },
  {
    id: 'aud-5',
    categoria: 'Segurança',
    severidade: 'Média',
    origem: 'DTSs, GEDOC e Concursos',
    problema: 'Uso de alert()/confirm()/prompt() nativos bloqueáveis em iframes GAS/web e ausência de trava contra gravações sem confirmação.',
    correcaoAplicada: 'Todos os fluxos destrutivos e prompts migrados para diálogos modais acessíveis com tecla Escape e foco gerenciado.',
  },
  {
    id: 'aud-6',
    categoria: 'UX & Design',
    severidade: 'Melhoria',
    origem: 'Auditoria Anti-Artificiosidade (9 Passadas)',
    problema: 'Excesso de faixas laterais grossas (border-l-4), pílulas decorativas empilhadas, indicadores pulsantes sem função e múltiplas elevações de sombra.',
    correcaoAplicada: 'Hierarquia limpa com separadores tipográficos (·), moldura única (#D9E3D3), tipografia Source Serif 4 + Plus Jakarta Sans + números tabulares e totalizadores dourados em impressão A4.',
  },
];

export const EVOLUTION_SUGGESTIONS = [
  {
    titulo: 'Padronização das Planilhas-Mãe (Chave Única Institucional)',
    detalhe:
      'Incluir coluna COD_PROCESSO_SEI e ID_DOC_GEDOC na planilha de DTSs e na Planilha_Mae_Plenarias_SSN, além de unificar a aba Docentes em uma única planilha compartilhada entre DTSs, GEDOC e Plenárias (eliminando divergências de SIAPE ou e-mail entre três planilhas).',
  },
  {
    titulo: 'Validação de Numeração Sequencial com LockService no Apps Script',
    detalhe:
      'Quando dois servidores geram DTSs ou documentos GEDOC simultaneamente, envolver a obtenção do próximo número com LockService.getScriptLock() evita duplicidade de numeração anual.',
  },
  {
    titulo: 'Fluxo de Pauta → Plenária → Lista de Assinatura → Ata → DTSs',
    detalhe:
      'Ao encerrar a plenária, os pontos aprovados que criam comissões podem abrir rascunhos automáticos de DTS no Controle de DTSs e já pré-montar a Lista de Assinatura no GEDOC com docentes afastados pré-preenchidos.',
  },
  {
    titulo: 'Alertas de Conservação Patrimonial na Pauta da Plenária',
    detalhe:
      'Itens marcados como “Atenção” ou “Quebrado” no Patrimônio e compras “Pendente” podem ser inseridos com 1 clique como item de Informe/Deliberação na próxima Plenária.',
  },
  {
    titulo: 'Anonimização LGPD Automática em Listas Públicas',
    detalhe:
      'Para documentos classificados como Públicos no GEDOC ou Listas de Notas divulgadas no mural/e-mail, oferecer máscara automática de SIAPE ou CPF/matrícula parcial conforme LGPD e IN GAR/RET/UFF nº 26/2022.',
  },
];

export const EVOLUTION_QUESTIONS = [
  '1. Desejam consolidar o cadastro de Docentes e Externos em uma única aba mestre lida por DTSs, GEDOC, Plenárias e Concursos para acabar com cadastros duplicados?',
  '2. Na Lista de Notas de concursos, além do motivo de ausência, o departamento precisa registrar nota de desempate (idade / tempo de serviço) diretamente antes de exportar o Mapa CPD?',
  '3. As DTSs geradas no GEDOC devem incrementar o contador oficial na mesma planilha das DTSs já no momento da geração da minuta ou apenas após a conferência pela Chefia?',
  '4. Outros aplicativos isolados do SSN/ESS (como controle de estágios, encargos didáticos ou afastamentos) já possuem planilhas próprias que devemos cadastrar na aba “Planilhas & Bases” para leitura cruzada?',
  '5. Para impressão das Listas de Assinatura em Plenária com muitos pontos de pauta, preferem exibir os Pontos da Plenária no cabeçalho resumido da folha 1 ou como quadro anexo no verso?',
];

export function createInitialStore(): OperacionalStore {
  return {
    docentes: DOCENTES_INICIAIS,
    externos: EXTERNOS_INICIAIS,
    dtsList: DTS_INICIAIS,
    dtsDrafts: {},
    gedocDocs: GEDOC_DOCS_INICIAIS,
    gedocModelos: [
      {
        id: 'mod-docentes-ativos',
        nome: 'Docentes Efetivos + Substitutos (Padrão SSN)',
        criadoEm: '2026-03-01',
        itens: DOCENTES_INICIAIS.map((d) => ({
          nome: d.nome,
          ausente: d.status !== 'Ativo',
          motivoAusencia: d.status !== 'Ativo' ? 'Afastamento registrado no cadastro docente' : '',
        })),
      },
    ],
    unidade: UNIDADE_INICIAL,
    plenarias: PLENARIAS_INICIAIS,
    certames: {
      [CERTAME_INICIAL.params.certameId]: CERTAME_INICIAL,
    },
    activeCertameId: CERTAME_INICIAL.params.certameId,
    patrimonio: PATRIMONIO_INICIAL,
    planilhas: PLANILHAS_INICIAIS,
    relatorioOverrides: { processos: {}, docentes: {}, customTitulo: '', customNotas: '' },
    isSampleData: true,
  };
}

export function createEmptyCleanStore(existing?: OperacionalStore): OperacionalStore {
  const freshCertame: CertameState = {
    params: createDefaultConcursoParams({
      certameId: 'certame-principal',
      certameLabel: 'Novo Certame SSN',
      edital: 'Edital nº ___/2026',
      sei: '23069.______/2026-__',
      parametersConfirmed: false,
    }),
    phases: buildDefaultConcursoPhases().map((ph) => ({
      ...ph,
      waived: false,
      items: ph.items.map((it) => ({ ...it, done: false, date: '', dueDate: '', obs: '' })),
    })),
    candidates: [],
    barema: [],
    occurrences: [],
    noOccurrences: false,
    matrizDocs: CONCURSO_MATRIZ_DOCS.map((nome) => ({
      nome,
      produzido: false,
      conferido: false,
      assinado: false,
      digitalizado: false,
      sei: false,
      caixa: false,
    })),
  };

  return {
    docentes: existing?.docentes ?? DOCENTES_INICIAIS,
    externos: existing?.externos ?? [],
    dtsList: [],
    dtsDrafts: {},
    gedocDocs: [],
    gedocModelos: existing?.gedocModelos ?? [],
    unidade: existing?.unidade ?? UNIDADE_INICIAL,
    plenarias: [],
    certames: { [freshCertame.params.certameId]: freshCertame },
    activeCertameId: freshCertame.params.certameId,
    patrimonio: [],
    planilhas: existing?.planilhas ?? PLANILHAS_INICIAIS,
    relatorioOverrides: { processos: {}, docentes: {}, customTitulo: '', customNotas: '' },
    isSampleData: false,
  };
}
