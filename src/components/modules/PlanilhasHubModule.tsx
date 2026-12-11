import React, { useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FolderArchive,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { OperacionalStore, PlanilhaSource } from '../../types/ssn';
import {
  generateUnifiedCodeGs,
  isAppsScriptEnvironment,
  normalizeImportedStore,
} from '../../services/appsScriptBridge';
import { sanitizeExternalUrl } from '../../utils/ssnRules';
import {
  collectAllProjectFiles,
  downloadConsolidatedTextBundle,
  downloadProjectZip,
  triggerBlobDownload,
} from '../../utils/zipExport';

interface PlanilhasHubModuleProps {
  store: OperacionalStore;
  onUpdatePlanilhas: (next: PlanilhaSource[]) => void;
  onClearSampleProcesses: () => void;
  onRestoreSampleData: () => void;
  onImportStoreJson: (imported: OperacionalStore) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type PlanSubTab = 'links' | 'gas' | 'dados';

export const PlanilhasHubModule: React.FC<PlanilhasHubModuleProps> = ({
  store,
  onUpdatePlanilhas,
  onClearSampleProcesses,
  onRestoreSampleData,
  onImportStoreJson,
  confirmDialog,
  notify,
}) => {
  const [subTab, setSubTab] = useState<PlanSubTab>('links');
  const [novoModulo, setNovoModulo] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const [novoTipo, setNovoTipo] = useState<PlanilhaSource['tipo']>('Google Sheets');
  const [novoId, setNovoId] = useState('');
  const [novoUrl, setNovoUrl] = useState('');
  const [novoAbas, setNovoAbas] = useState('');
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [selectedCodePath, setSelectedCodePath] = useState('src/App.tsx');

  const codeGsSnippet = generateUnifiedCodeGs(store.planilhas);
  const inGas = isAppsScriptEnvironment();
  const projectFiles = React.useMemo(
    () => collectAllProjectFiles(store.planilhas),
    [store.planilhas]
  );
  const activeCodeFile =
    projectFiles.find((f) => f.path === selectedCodePath) || projectFiles[0];

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoNome.trim() || !novoUrl.trim()) {
      notify('Informe nome e URL da planilha/pasta para integração.', 'warn');
      return;
    }
    const safeUrl = sanitizeExternalUrl(novoUrl);
    if (safeUrl === '#') {
      notify('Informe uma URL válida iniciada por https:// ou http://.', 'warn');
      return;
    }
    const added: PlanilhaSource = {
      id: `src-${Date.now()}`,
      modulo: novoModulo.trim() || 'App Externo SSN/ESS',
      nome: novoNome.trim(),
      tipo: novoTipo,
      resourceId: novoId.trim() || 'A_CONFIGURAR',
      url: safeUrl,
      abas: novoAbas.trim() || 'Aba principal',
      descricao: 'Base cadastrada para futura integração cruzada no ecossistema SSN.',
      statusConexao: novoId.trim() ? 'Configurado' : 'Pendente ID',
    };
    onUpdatePlanilhas([...store.planilhas, added]);
    setNovoModulo('');
    setNovoNome('');
    setNovoId('');
    setNovoUrl('');
    setNovoAbas('');
    notify('Nova planilha incorporada ao ecossistema SSN.');
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Abas de Planilhas e Bases">
          {(
            [
              ['links', `Planilhas & Pastas Drive (${store.planilhas.length})`],
              ['gas', 'Arquitetura & Code.gs Unificado'],
              ['dados', 'Gestão da Base & Backup JSON'],
            ] as [PlanSubTab, string][]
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

        <span className="text-xs font-medium text-[#46584A]">
          Execução atual:{' '}
          <strong className="text-[#1B4332]">
            {inGas ? 'Conectado ao Google Apps Script' : 'Modo Web Local (Navegador)'}
          </strong>
        </span>
      </div>

      {/* TAB 1: PLANILHAS & PASTAS DRIVE */}
      {subTab === 'links' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {store.planilhas.map((src) => (
              <div
                key={src.id}
                className="flex flex-col justify-between rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-5 space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-wide text-[#2F6B4F]">
                      {src.modulo} · {src.tipo}
                    </span>
                    <span
                      className={`font-semibold ${
                        src.statusConexao === 'Configurado' ? 'text-[#2F6B4F]' : 'text-[#8A6508]'
                      }`}
                    >
                      {src.statusConexao}
                    </span>
                  </div>
                  <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">{src.nome}</h3>
                  <p className="text-xs leading-relaxed text-[#46584A]">{src.descricao}</p>
                  <div className="text-xs text-[#173A2A]">
                    <strong>Abas / Estrutura:</strong> {src.abas}
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#ECF2E8] pt-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#46584A]">
                      ID do Recurso (Sheets / Drive)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={src.resourceId}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdatePlanilhas(
                            store.planilhas.map((p) =>
                              p.id === src.id
                                ? {
                                    ...p,
                                    resourceId: val,
                                    statusConexao: val && val !== 'AUTO_DISCOVERY_BY_NAME' ? 'Configurado' : 'Pendente ID',
                                  }
                                : p
                            )
                          );
                        }}
                        className="flex-1 rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-2.5 py-1.5 font-mono-tab text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(src.resourceId);
                            notify('ID copiado.');
                          } catch {
                            notify('Selecione e copie o ID no campo.', 'info');
                          }
                        }}
                        title="Copiar ID"
                        className="rounded-lg border border-[#D9E3D3] px-2.5 py-1.5 text-xs hover:bg-[#ECF2E8]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <a
                      href={sanitizeExternalUrl(src.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#DCEFE2] px-3 py-1.5 text-xs font-semibold text-[#173A2A] hover:bg-[#CBE5D3]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir no Google Workspace
                    </a>
                    {src.id.startsWith('src-') && !['src-dts', 'src-gedoc-docentes', 'src-gedoc-drive', 'src-patrimonio', 'src-plenarias-drive', 'src-plenarias-mae', 'src-concursos'].includes(src.id) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlanilhas(store.planilhas.filter((p) => p.id !== src.id))
                        }
                        className="rounded p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add new spreadsheet for future isolated departmental apps */}
          <form
            onSubmit={handleAddSource}
            className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4"
          >
            <div>
              <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
                Preparar Integração de Outros Aplicativos / Planilhas do Departamento
              </h3>
              <p className="text-xs text-[#46584A]">
                Cadastre planilhas de aplicativos isolados do SSN/ESS (ex.: Encargos Didáticos, Estágios,
                Afastamentos) para centralizar os links e prepará-las para o roteador Apps Script.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="text"
                value={novoModulo}
                onChange={(e) => setNovoModulo(e.target.value)}
                placeholder="Nome do módulo/app (ex.: Estágios SSN)"
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                placeholder="Título da planilha ou pasta *"
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              />
              <select
                value={novoTipo}
                onChange={(e) => setNovoTipo(e.target.value as PlanilhaSource['tipo'])}
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
              >
                <option value="Google Sheets">Google Sheets</option>
                <option value="Pasta Google Drive">Pasta Google Drive</option>
                <option value="Apps Script Bound">Apps Script Bound</option>
              </select>
              <input
                type="text"
                value={novoId}
                onChange={(e) => setNovoId(e.target.value)}
                placeholder="Spreadsheet / Folder ID"
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 font-mono-tab text-xs"
              />
              <input
                type="url"
                required
                value={novoUrl}
                onChange={(e) => setNovoUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={novoAbas}
                onChange={(e) => setNovoAbas(e.target.value)}
                placeholder="Abas principais"
                className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Plus className="h-4 w-4" />
              Adicionar Planilha ao Ecossistema
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: CODE.GS UNIFICADO */}
      {subTab === 'gas' && (
        <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
                <Code2 className="h-4 w-4 text-[#2F6B4F]" />
                Back-end Apps Script Unificado (Sem Colisões de Símbolos Globais)
              </h3>
              <p className="text-xs text-[#46584A]">
                Os 5 scripts originais definiam funções globais repetidas (doGet, getDados, fmtBR, sanitizeNome). Este
                roteador usa namespaces por módulo e LockService para evitar perda de dados simultâneos.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(codeGsSnippet);
                  notify('Código Code.gs copiado.');
                } catch {
                  notify('Selecione e copie o código abaixo.', 'info');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar Code.gs
            </button>
          </div>
          <pre className="max-h-[460px] overflow-auto rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 font-mono-tab text-xs leading-relaxed text-[#0C1A10]">
            {codeGsSnippet}
          </pre>
        </div>
      )}

      {/* TAB 3: GESTÃO DA BASE DE DADOS (LIMPAR AMOSTRA DE PROCESSOS) */}
      {subTab === 'dados' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
              <Database className="h-4 w-4" />
              Limpeza de Amostra & Produção Real
            </div>
            <h3 className="font-serif-title text-lg font-semibold text-[#0C1A10]">
              {store.isSampleData
                ? 'Base operando com amostra inicial de demonstração'
                : 'Base limpa pronta para registros reais'}
            </h3>
            <p className="text-xs leading-relaxed text-[#46584A]">
              Para iniciar o uso real após implantar no departamento ou testar relatórios zerados, remova os registros
              de amostra (DTSs, documentos salvos, plenárias, compras e certames fictícios), preservando o cadastro de
              planilhas e docentes da unidade.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmDialog(
                    'Remover Amostra de Processos',
                    'Isso limpará as DTSs, documentos GEDOC salvos, reuniões e itens patrimoniais de exemplo, mantendo sua lista de planilhas e docentes. Deseja prosseguir?',
                    true
                  );
                  if (ok) {
                    onClearSampleProcesses();
                    notify('Amostra de processos removida. Base limpa aplicada.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B03A3A] bg-[#F7E0E0] px-4 py-2 text-xs font-semibold text-[#B03A3A] hover:bg-[#F2CACA]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover Amostra de Processos
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmDialog(
                    'Restaurar Base de Demonstração',
                    'Deseja recarregar os dados de exemplo em todos os 5 módulos?'
                  );
                  if (ok) {
                    onRestoreSampleData();
                    notify('Dados de demonstração restaurados.');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-4 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Restaurar Amostra Completa
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
              <CheckCircle2 className="h-4 w-4" />
              Portabilidade & Backup JSON
            </div>
            <p className="text-xs leading-relaxed text-[#46584A]">
              Exporte todo o estado integrado (DTSs, GEDOC, Plenárias, Concursos, Patrimônio e Planilhas) em JSON para
              arquivamento ou transferência entre estações da secretaria.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={async () => {
                  try {
                    setDownloadingZip(true);
                    const res = await downloadProjectZip(store.planilhas);
                    notify(
                      `ZIP baixado com sucesso (${res.fileCount} arquivos · ${Math.round(res.byteLength / 1024)} KB).`
                    );
                  } catch (err) {
                    notify(
                      err instanceof Error ? `Falha ao gerar ZIP: ${err.message}` : 'Falha ao gerar ZIP.',
                      'err'
                    );
                  } finally {
                    setDownloadingZip(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4A017] bg-[#FBEFC9] px-4 py-2 text-xs font-semibold text-[#8A6508] hover:bg-[#F5DF95] disabled:opacity-60"
              >
                <FolderArchive className="h-3.5 w-3.5" />
                {downloadingZip ? 'Compactando arquivos…' : 'Baixar Código Completo (.zip)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const res = downloadConsolidatedTextBundle(store.planilhas);
                  notify(`Pacote de texto único baixado (${res.fileCount} arquivos).`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#ECF2E8]"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Baixar Todos os Códigos (.txt)
              </button>

              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(store, null, 2)], {
                    type: 'application/json;charset=utf-8',
                  });
                  triggerBlobDownload(
                    blob,
                    `operacional_ssn_backup_${new Date().toISOString().slice(0, 10)}.json`
                  );
                  notify('Backup JSON exportado.');
                }}
                className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
              >
                Exportar Backup Dados (.json)
              </button>

              <label className="cursor-pointer rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-4 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]">
                Restaurar Backup (.json)
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      try {
                        const rawParsed: unknown = JSON.parse(String(reader.result || '{}'));
                        if (
                          !rawParsed ||
                          typeof rawParsed !== 'object' ||
                          !Array.isArray((rawParsed as Partial<OperacionalStore>).dtsList)
                        ) {
                          throw new Error('Formato inválido');
                        }
                        const normalized = normalizeImportedStore(rawParsed);
                        onImportStoreJson(normalized);
                        notify('Backup restaurado com sucesso.');
                      } catch {
                        notify('Arquivo JSON inválido ou incompatível.', 'err');
                      }
                    };
                    reader.readAsText(file, 'utf-8');
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Full Code Explorer for External Integration */}
          <div className="lg:col-span-2 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECF2E8] pb-3">
              <div>
                <h3 className="flex items-center gap-2 font-serif-title text-lg font-semibold text-[#0C1A10]">
                  <FileCode2 className="h-4 w-4 text-[#2F6B4F]" />
                  Pacote de Integração — Todos os Códigos-Fonte ({projectFiles.length} arquivos)
                </h3>
                <p className="text-xs text-[#46584A]">
                  Selecione qualquer arquivo abaixo para inspecionar, copiar ou baixar individualmente caso deseje integrar módulos específicos em outro projeto.
                </p>
              </div>
              {activeCodeFile && (
                <div className="flex flex-wrap items-center gap-2">
                  {!activeCodeFile.isBinary && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(String(activeCodeFile.content));
                          notify(`Código de "${activeCodeFile.path}" copiado.`);
                        } catch {
                          notify('Não foi possível copiar automaticamente.', 'warn');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-3 py-1.5 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copiar arquivo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const raw = activeCodeFile.content;
                      const blob =
                        raw instanceof Uint8Array
                          ? new Blob([new Uint8Array(raw)], { type: 'image/png' })
                          : new Blob([raw], { type: 'text/plain;charset=utf-8' });
                      const baseName = activeCodeFile.path.split('/').pop() || 'arquivo.txt';
                      triggerBlobDownload(blob, baseName);
                      notify(`Arquivo "${baseName}" baixado.`);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar arquivo
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4 max-h-[380px] overflow-y-auto rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-2 space-y-1">
                {projectFiles.map((f) => {
                  const active = activeCodeFile?.path === f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedCodePath(f.path)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono-tab text-[11px] transition-colors ${
                        active
                          ? 'bg-[#1B4332] text-white font-semibold'
                          : 'text-[#1B2A1E] hover:bg-[#ECF2E8]'
                      }`}
                    >
                      <span className="truncate">{f.path}</span>
                      <span className={`shrink-0 text-[10px] ${active ? 'text-[#F5DF95]' : 'text-[#6B7A6E]'}`}>
                        {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8">
                {activeCodeFile?.isBinary ? (
                  <div className="flex h-[380px] flex-col items-center justify-center rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-6 text-center text-xs text-[#46584A]">
                    <p className="font-semibold text-[#0C1A10]">{activeCodeFile.path}</p>
                    <p className="mt-1">
                      Arquivo binário ({Math.round(activeCodeFile.sizeBytes / 1024)} KB) — incluído automaticamente no ZIP ou disponível pelo botão &quot;Baixar arquivo&quot;.
                    </p>
                  </div>
                ) : (
                  <pre className="h-[380px] overflow-auto rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 font-mono-tab text-[11px] leading-relaxed text-[#0C1A10]">
                    {String(activeCodeFile?.content || '')}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
