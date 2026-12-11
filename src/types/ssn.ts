export type ModuleId =
  | 'dashboard'
  | 'dts'
  | 'gedoc'
  | 'plenarias'
  | 'concursos'
  | 'patrimonio'
  | 'relatorios'
  | 'planilhas';

export interface Docente {
  id: string;
  nome: string;
  siape: string;
  email?: string;
  categoria?: 'Efetivo' | 'Substituto' | 'Visitante' | 'Aposentado';
  status?: 'Ativo' | 'Afastado' | 'Licença';
}

export interface MembroExterno {
  nome: string;
  siape: string;
  vinc: 'Servidor' | 'Aluno' | 'Externo';
}

export interface DtsRecord {
  id: number;
  dts: string;
  assunto: string;
  interessado: string;
  membros: string;
  controle: 'ENVIADA' | 'PUBLICADA' | 'EM CONSTRUÇÃO';
  seiProcesso?: string;
  gedocId?: string;
  atualizadoEm?: string;
}

export interface DtsDraft {
  modo: 'interessado' | 'motivo';
  num: string;
  data: string;
  dts: string;
  assunto: string;
  interessado: string;
  membros: string;
}

export interface MembroParsed {
  nome: string;
  siape: string;
  vinc?: string;
  papel: string;
}

export type GedocGroup = 'com' | 'ato' | 'lista';

export type GedocTipoId =
  | 'oficio'
  | 'carta'
  | 'ata'
  | 'atestado'
  | 'autorizacao'
  | 'comunicado'
  | 'convocacao'
  | 'declaracao'
  | 'despacho'
  | 'dts'
  | 'edital'
  | 'parecer'
  | 'pauta_plenaria'
  | 'processo'
  | 'regimento'
  | 'regulamento'
  | 'relatorio'
  | 'lista_presenca'
  | 'lista_notas'
  | 'lista_plenaria';

export interface GedocParticipante {
  nome: string;
  ausente: boolean;
  motivoAusencia: string;
}

export interface PontoPlenariaItem {
  id: string;
  ordem: number;
  titulo: string;
  relator?: string;
  tipo?: 'Deliberação' | 'Informe' | 'Parecer' | 'Homologação';
}

export interface GedocSavedDoc {
  id: string;
  tipo: GedocTipoId;
  nome: string;
  finalidade: string;
  orientacao: 'retrato' | 'paisagem';
  payload: Record<string, unknown>;
  atualizadoEm: string;
  linkedDtsId?: number;
  linkedPlenariaId?: string;
  linkedSei?: string;
}

export interface GedocListaModelo {
  id: string;
  nome: string;
  itens: GedocParticipante[];
  criadoEm: string;
}

export interface UnidadeConfig {
  nome: string;
  sigla: string;
  sup: string;
  supSigla: string;
  end: string;
  cep: string;
  tel: string;
  mail: string;
  chNome: string;
  chCargo: string;
  chSiape: string;
  subNome: string;
  subCargo: string;
  subSiape: string;
  motivosAusencia: string[];
}

export interface PlenariaReuniao {
  id: string;
  ano: string;
  numero: string;
  data: string; // YYYY-MM-DD
  horario: string;
  tipo: 'Ordinária' | 'Extraordinária';
  tituloExtra: string;
  local: string;
  idPasta: string;
  urlPasta: string;
  pontosPauta: string[];
  arquivosEnviados: { nome: string; url: string; enviadoEm: string }[];
}

export type RoleConcurso = 'Chefia' | 'Secretaria' | 'Banca' | 'Fiscal';

export interface ChecklistTask {
  id: string;
  role: RoleConcurso;
  text: string;
  done: boolean;
  dueDate: string;
  date: string;
  obs: string;
}

export interface PhaseExplainer {
  objetivo: string;
  responsavel: string;
  cronograma: string;
  comoFunciona: string;
  documentos: string;
  alerta: string;
}

export interface ConcursoPhase {
  key: string;
  title: string;
  subtitle: string;
  explainer: PhaseExplainer;
  waived?: boolean;
  items: ChecklistTask[];
}

export interface ConcursoParams {
  certameId: string;
  certameLabel: string;
  dept: string;
  area: string;
  edital: string;
  sei: string;
  datas: string;
  local: string;
  tipoCertame: 'substituto' | 'efetivo';
  salaEscrita: string;
  salaDidatica: string;
  salaBanca: string;
  emailSSN: string;
  emailCPD: string;
  pesoEscrita: number;
  pesoDidatica: number;
  pesoTitulos: number;
  pesoTitG1: number;
  pesoTitG2: number;
  pesoTitG3: number;
  pesoTitG4: number;
  parametersConfirmed: boolean;
}

export interface ConcursoCandidato {
  name: string;
  presence: 'Presente' | 'Ausente';
  esc: number;
  did: number;
  tit: number;
}

export interface BaremaComprovantes {
  g1: number;
  g2: number;
  g3: number;
  g4: number;
}

export interface ConcursoOcorrencia {
  data: string;
  etapa: string;
  cand: string;
  text: string;
  prov: string;
}

export interface DocumentoMatrizStatus {
  nome: string;
  produzido: boolean;
  conferido: boolean;
  assinado: boolean;
  digitalizado: boolean;
  sei: boolean;
  caixa: boolean;
}

export interface CertameState {
  params: ConcursoParams;
  phases: ConcursoPhase[];
  candidates: ConcursoCandidato[];
  barema: BaremaComprovantes[];
  occurrences: ConcursoOcorrencia[];
  noOccurrences: boolean;
  matrizDocs: DocumentoMatrizStatus[];
}

export type SalaPatrimonio = 'Sala da Chefia' | 'Sala 516';
export type EstadoConservacaoPatrimonio = '' | 'Novo' | 'Em uso' | 'Precisa de reparo' | 'Inutilizado';

export interface PatrimonioItem {
  id: number;
  tipo: 'Patrimônio' | 'Compras';
  quantidade: number;
  descricao: string;
  tombamento?: string;
  local?: SalaPatrimonio | string;
  estado_conservacao?: EstadoConservacaoPatrimonio;
  ano?: string;
  qtd_recebida?: number;
  status_entrega?: '' | 'Pendente' | 'Parcial' | 'Completo';
  observacao: string;
  alterado?: boolean;
}

export interface PlanilhaSource {
  id: string;
  modulo: string;
  nome: string;
  tipo: 'Google Sheets' | 'Pasta Google Drive' | 'Apps Script Bound';
  resourceId: string;
  url: string;
  abas: string;
  descricao: string;
  statusConexao: 'Configurado' | 'Pendente ID';
}

export interface AuditFinding {
  id: string;
  categoria: 'Segurança' | 'Lógica & Bug' | 'UX & Design' | 'Arquitetura Apps Script';
  severidade: 'Alta' | 'Média' | 'Melhoria';
  origem: string;
  problema: string;
  correcaoAplicada: string;
}

export interface RelatorioProcessoOverride {
  referencia?: string;
  assunto?: string;
  status?: string;
  integracao?: string;
}

export interface RelatorioDocenteOverride {
  totalComissoes?: number;
  comoPresidente?: number;
  comoTitularOuMembro?: number;
  comoSuplente?: number;
  listasGedoc?: number;
}

export interface RelatorioOverrides {
  processos: Record<string, RelatorioProcessoOverride>;
  docentes: Record<string, RelatorioDocenteOverride>;
  customTitulo?: string;
  customNotas?: string;
}

export interface OperacionalStore {
  docentes: Docente[];
  externos: MembroExterno[];
  dtsList: DtsRecord[];
  dtsDrafts: Record<string, DtsDraft>;
  gedocDocs: GedocSavedDoc[];
  gedocModelos: GedocListaModelo[];
  unidade: UnidadeConfig;
  plenarias: PlenariaReuniao[];
  certames: Record<string, CertameState>;
  activeCertameId: string;
  patrimonio: PatrimonioItem[];
  planilhas: PlanilhaSource[];
  relatorioOverrides?: RelatorioOverrides;
  isSampleData: boolean;
}
