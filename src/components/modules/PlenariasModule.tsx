import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Copy,
  FileCheck2,
  FileText,
  FolderTree,
  Mail,
  Send,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { Docente, PlenariaReuniao } from '../../types/ssn';
import {
  calcularProximoNumeroPlenaria,
  formatDataBR,
  formatDataExtenso,
  formatarNomePastaPlenaria,
  sanitizeExternalUrl,
} from '../../utils/ssnRules';
import { CopyButton } from '../ui/CopyButton';

interface PlenariasModuleProps {
  plenarias: PlenariaReuniao[];
  docentes: Docente[];
  onSavePlenaria: (reuniao: PlenariaReuniao) => void;
  onDeletePlenaria: (id: string) => void;
  onOpenInGedoc: (
    plenaria: PlenariaReuniao,
    tipo: 'pauta_plenaria' | 'convocacao' | 'lista_plenaria' | 'ata'
  ) => void;
  confirmDialog: (title: string, message: string, danger?: boolean) => Promise<boolean>;
  notify: (text: string, tone?: 'ok' | 'warn' | 'err' | 'info') => void;
}

type PlenSubTab = 'nova' | 'reunioes' | 'comunicacao';

export const PlenariasModule: React.FC<PlenariasModuleProps> = ({
  plenarias,
  docentes,
  onSavePlenaria,
  onDeletePlenaria,
  onOpenInGedoc,
  confirmDialog,
  notify,
}) => {
  const [subTab, setSubTab] = useState<PlenSubTab>('nova');

  // Nova Reunião state
  const [dataReuniao, setDataReuniao] = useState('2026-06-09');
  const [horario, setHorario] = useState('14:00');
  const [tipo, setTipo] = useState<'Ordinária' | 'Extraordinária'>('Ordinária');
  const [tituloExtra, setTituloExtra] = useState('');
  const [local, setLocal] = useState('Sala 516 / Bloco E — Campus do Gragoatá');
  const [manualNumero, setManualNumero] = useState(false);
  const [numeroCustom, setNumeroCustom] = useState('');
  const [pontosRaw, setPontosRaw] = useState(
    'Aprovação da ata anterior\nHomologação de pareceres e comissões\nInformes da Chefia e Coordenações'
  );

  // Selected meeting for Communication & Drive
  const [selectedId, setSelectedId] = useState<string>(plenarias[0]?.id || '');
  const [etapaCom, setEtapaCom] = useState<'1a_chamada' | '2a_chamada' | 'pauta_final'>('2a_chamada');
  const [novoArquivoNome, setNovoArquivoNome] = useState('');

  const selectedReuniao = useMemo(
    () => plenarias.find((p) => p.id === selectedId) || plenarias[0] || null,
    [plenarias, selectedId]
  );

  const numeroSugerido = useMemo(
    () => calcularProximoNumeroPlenaria(plenarias, tipo, dataReuniao),
    [plenarias, tipo, dataReuniao]
  );
  const numeroFinal = manualNumero && numeroCustom.trim() ? numeroCustom.trim() : numeroSugerido;
  const pastaNomePreview = useMemo(
    () => formatarNomePastaPlenaria(numeroFinal, tipo, dataReuniao),
    [numeroFinal, tipo, dataReuniao]
  );
  const dataPontuada = formatDataBR(dataReuniao).replace(/\//g, '.');
  const is2027Plus = Number((dataReuniao || '2026').slice(0, 4)) >= 2027;

  const handleCreatePlenaria = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dataReuniao) {
      notify('Informe a data da reunião plenária.', 'warn');
      return;
    }
    const ano = dataReuniao.split('-')[0] || '2026';
    const pontosPauta = pontosRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const nova: PlenariaReuniao = {
      id: `plen-${Date.now()}`,
      ano,
      numero: numeroFinal,
      data: dataReuniao,
      horario: horario || '14:00',
      tipo,
      tituloExtra: tipo === 'Extraordinária' ? tituloExtra.trim() : '',
      local: local.trim() || 'Sala 516 / Bloco E',
      idPasta: '1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
      urlPasta: 'https://drive.google.com/drive/folders/1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB',
      pontosPauta,
      arquivosEnviados: [],
    };
    onSavePlenaria(nova);
    setSelectedId(nova.id);
    setSubTab('reunioes');
    notify(`Plenária ${nova.tipo} Nº ${nova.numero} estruturada com sucesso.`);
  };

  const emailPreview = useMemo(() => {
    if (!selectedReuniao) return { assunto: '', corpo: '' };
    const dataExt = formatDataExtenso(selectedReuniao.data, undefined, true);
    const pautaText = selectedReuniao.pontosPauta
      .map((pt, i) => `  ${i + 1}. ${pt}`)
      .join('\n');

    if (etapaCom === '1a_chamada') {
      return {
        assunto: `[SSN/UFF] 1ª Chamada — Solicitação de Pontos de Pauta (${selectedReuniao.numero}ª Plenária ${selectedReuniao.tipo})`,
        corpo: `Prezadas(os) Docentes do SSN,\n\nSolicitamos o envio de pontos de pauta e pareceres até 48h antes da ${selectedReuniao.numero}ª Reunião Plenária ${selectedReuniao.tipo}, agendada para ${dataExt}, às ${selectedReuniao.horario}, na ${selectedReuniao.local}.\n\nPontos pré-agendados:\n${pautaText || '  (A definir)'}\n\nAtenciosamente,\nChefia do SSN/ESS/UFF`,
      };
    }
    if (etapaCom === '2a_chamada') {
      return {
        assunto: `[SSN/UFF] Convocação Oficial — ${selectedReuniao.numero}ª Reunião Plenária ${selectedReuniao.tipo} (${formatDataBR(selectedReuniao.data)})`,
        corpo: `Prezadas(os) Docentes e Representantes Discentes,\n\nFicam convocadas(os) para a ${selectedReuniao.numero}ª Reunião Plenária ${selectedReuniao.tipo} do Departamento de Serviço Social de Niterói (SSN).\n\n• Data: ${dataExt}\n• Horário: ${selectedReuniao.horario}\n• Local: ${selectedReuniao.local}\n\nORDEM DO DIA PRELIMINAR:\n${pautaText || '  1. Informes da Chefia'}\n\nSolicitamos que eventuais justificativas de ausência prévia sejam informadas à secretaria (ssn.ess@id.uff.br) para registro na Lista de Assinatura.\n\nAtenciosamente,\nChefia do SSN/ESS/UFF`,
      };
    }
    return {
      assunto: `PAUTA FINAL CONSOLIDADA — ${selectedReuniao.numero}ª Plenária ${selectedReuniao.tipo} (${formatDataBR(selectedReuniao.data)})`,
      corpo: `UNIVERSIDADE FEDERAL FLUMINENSE · ESCOLA DE SERVIÇO SOCIAL · SSN\nPAUTA FINAL DA ${selectedReuniao.numero}ª REUNIÃO PLENÁRIA ${selectedReuniao.tipo.toUpperCase()}\nData: ${dataExt} · Horário: ${selectedReuniao.horario} · Local: ${selectedReuniao.local}\n\nINFORMES E ORDEM DO DIA:\n${pautaText}`,
    };
  }, [selectedReuniao, etapaCom]);

  const destinatariosDocentes = useMemo(
    () => docentes.filter((d) => d.email).map((d) => d.email).join(', '),
    [docentes]
  );

  return (
    <div className="space-y-5">
      {/* Top Sub-tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Abas de Plenárias">
          {(
            [
              ['nova', 'Nova Reunião & Pastas'],
              ['reunioes', `Reuniões & Acervo (${plenarias.length})`],
              ['comunicacao', 'Comunicação & Pauta'],
            ] as [PlenSubTab, string][]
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
        <div className="flex items-center gap-1.5 text-xs text-[#46584A]">
          <span>Raiz Drive:</span>
          <span className="font-mono-tab">1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB</span>
          <CopyButton value="1QI5wzFxa69O_T2Lkor8FaMQcGd3gmiSB" title="Copiar ID da pasta raiz no Drive" />
        </div>
      </div>

      {/* TAB 1: NOVA REUNIÃO & ÁRVORE DE PASTAS */}
      {subTab === 'nova' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCreatePlenaria}
            className="lg:col-span-7 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4"
          >
            <h3 className="font-serif-title text-xl font-semibold text-[#0C1A10]">
              Estruturar Nova Reunião Plenária
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Data *</label>
                <input
                  type="date"
                  required
                  value={dataReuniao}
                  onChange={(e) => setDataReuniao(e.target.value)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Horário</label>
                <input
                  type="time"
                  value={horario}
                  onChange={(e) => setHorario(e.target.value)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Tipo de Sessão</label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as 'Ordinária' | 'Extraordinária')}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-medium"
                >
                  <option value="Ordinária">Ordinária (N)</option>
                  <option value="Extraordinária">Extraordinária (N.k)</option>
                </select>
              </div>
            </div>

            {tipo === 'Extraordinária' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                  Motivo / Pauta específica da Extraordinária
                </label>
                <input
                  type="text"
                  value={tituloExtra}
                  onChange={(e) => setTituloExtra(e.target.value)}
                  placeholder="Ex.: Homologação de Banca Examinadora — Edital 042/2026"
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#46584A]">Numeração da Reunião</label>
                  <label className="flex items-center gap-1.5 text-xs text-[#2F6B4F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manualNumero}
                      onChange={(e) => setManualNumero(e.target.checked)}
                    />
                    Edição manual
                  </label>
                </div>
                <input
                  type="text"
                  disabled={!manualNumero}
                  value={manualNumero ? numeroCustom : numeroSugerido}
                  onChange={(e) => setNumeroCustom(e.target.value)}
                  placeholder={numeroSugerido}
                  className="w-full rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] px-3 py-2 font-mono-tab text-sm font-semibold disabled:opacity-80"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Local</label>
                <input
                  type="text"
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                  className="w-full rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#46584A]">
                Pontos iniciais da pauta (1 por linha)
              </label>
              <textarea
                rows={4}
                value={pontosRaw}
                onChange={(e) => setPontosRaw(e.target.value)}
                className="w-full rounded-lg border border-[#D9E3D3] p-3 text-sm"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#2F6B4F]"
              >
                <CalendarPlus className="h-4 w-4" />
                Criar Estrutura da Plenária
              </button>
            </div>
          </form>

          {/* Preview da Hierarquia Drive */}
          <div className="lg:col-span-5 rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2F6B4F]">
                <FolderTree className="h-4 w-4" />
                Prévia Automática de Pastas e Documentos
              </div>
              {is2027Plus && (
                <span className="font-mono-tab text-[11px] font-semibold text-[#173A2A]">
                  Padrão 2027+ (aaaa.mm.dd)
                </span>
              )}
            </div>
            <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 text-xs font-mono-tab space-y-2 text-[#1B2A1E]">
              <div className="font-semibold text-[#1B4332]">📁 Plenárias SSN / {dataReuniao.slice(0, 4) || '2026'}</div>
              <div className="flex items-center justify-between gap-2 pl-4 font-semibold text-[#0C1A10]">
                <span className="truncate">📂 {pastaNomePreview}</span>
                <CopyButton value={pastaNomePreview} title="Copiar nome oficial da pasta" />
              </div>
              <div className="pl-8 text-[#46584A]">
                📄 Pauta da Plenária {tipo} {numeroFinal}, {dataPontuada}
              </div>
              <div className="pl-8 text-[#46584A]">
                📄 Convocacao_{numeroFinal}_{dataPontuada}_Plenaria_{tipo}
              </div>
              <div className="pl-8 text-[#46584A]">
                📄 Lista_Assinatura_{numeroFinal}_{dataPontuada}_Plenaria_{tipo}
              </div>
              <div className="pl-8 text-[#46584A]">
                📄 Ata_Minuta_{numeroFinal}_{dataPontuada}_Plenaria_{tipo}
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#46584A]">
              Regra institucional: a <strong>Pauta da Plenária</strong> é gerada em documento oficial separado da{' '}
              <strong>Lista de Assinatura em Plenária</strong>. A partir de 2027, as pastas no Drive adotam o prefixo
              cronológico invertido (<span className="font-mono-tab">aaaa.mm.dd</span>).
            </p>
          </div>
        </div>
      )}

      {/* TAB 2: REUNIÕES & ACERVO */}
      {subTab === 'reunioes' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2.5">
            {plenarias.map((p) => {
              const active = selectedReuniao?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-[#1B4332] bg-[#DCEFE2]/45'
                      : 'border-[#D9E3D3] bg-[#FFFFFF] hover:border-[#2F6B4F]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#2F6B4F]">
                        Plenária {p.tipo} · Nº {p.numero}
                      </div>
                      <div className="mt-0.5 font-serif-title text-base font-semibold text-[#0C1A10]">
                        {formatDataBR(p.data)} às {p.horario}
                      </div>
                      <div className="text-xs text-[#46584A]">
                        {p.local} · {p.pontosPauta.length} ponto(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const ok = await confirmDialog(
                          'Remover Plenária',
                          `Excluir a Plenária Nº ${p.numero} (${formatDataBR(p.data)}) do histórico?`,
                          true
                        );
                        if (ok) {
                          onDeletePlenaria(p.id);
                          if (selectedId === p.id) {
                            const next = plenarias.find((item) => item.id !== p.id);
                            setSelectedId(next?.id || '');
                          }
                          notify('Reunião removida.');
                        }
                      }}
                      className="rounded p-1.5 text-[#B03A3A] hover:bg-[#F7E0E0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {plenarias.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#D9E3D3] bg-[#FFFFFF] p-8 text-center text-sm text-[#6B7A6E]">
                <p>Nenhuma reunião plenária cadastrada na base atual.</p>
                <button
                  type="button"
                  onClick={() => setSubTab('nova')}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Estruturar Primeira Reunião
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            {selectedReuniao ? (
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECF2E8] pb-4">
                  <div>
                    <div className="font-mono-tab text-xs font-semibold text-[#2F6B4F]">
                      {formatarNomePastaPlenaria(selectedReuniao.numero, selectedReuniao.tipo, selectedReuniao.data)}
                    </div>
                    <h3 className="mt-1 font-serif-title text-xl font-semibold text-[#0C1A10]">
                      {selectedReuniao.numero}ª Reunião Plenária {selectedReuniao.tipo}
                    </h3>
                  </div>
                </div>

                {/* 4 Integrações separadas com o GEDOC Oficial */}
                <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#1B4332]">
                    Pré-editar Documentos Oficiais no GEDOC (Manual UFF)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenInGedoc(selectedReuniao, 'pauta_plenaria')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Pauta da Plenária (GEDOC)
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInGedoc(selectedReuniao, 'convocacao')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Convocação (GEDOC)
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInGedoc(selectedReuniao, 'lista_plenaria')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Lista de Assinatura (GEDOC)
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInGedoc(selectedReuniao, 'ata')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                    >
                      Ata (GEDOC)
                    </button>
                  </div>
                </div>

                {/* Pontos de Pauta Editor inline na reunião */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#46584A]">
                    Pontos da Pauta desta Sessão (editável — 1 por linha)
                  </label>
                  <textarea
                    rows={5}
                    value={selectedReuniao.pontosPauta.join('\n')}
                    onChange={(e) => {
                      const updated = {
                        ...selectedReuniao,
                        pontosPauta: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                      };
                      onSavePlenaria(updated);
                    }}
                    className="w-full rounded-lg border border-[#D9E3D3] bg-[#F5F8F3] p-3 text-sm"
                  />
                </div>

                {/* Documentos vinculados / Drive upload */}
                <div className="space-y-2 border-t border-[#ECF2E8] pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#46584A]">
                      Anexos e Documentos na Pasta ({selectedReuniao.arquivosEnviados.length})
                    </span>
                    <a
                      href={sanitizeExternalUrl(selectedReuniao.urlPasta)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#2F6B4F] hover:underline"
                    >
                      Abrir pasta no Drive
                    </a>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={novoArquivoNome}
                      onChange={(e) => setNovoArquivoNome(e.target.value)}
                      placeholder="Registrar anexo enviado (ex.: Parecer_Estagio_2026.pdf)"
                      className="flex-1 rounded-lg border border-[#D9E3D3] px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!novoArquivoNome.trim()) return;
                        onSavePlenaria({
                          ...selectedReuniao,
                          arquivosEnviados: [
                            ...selectedReuniao.arquivosEnviados,
                            {
                              nome: novoArquivoNome.trim(),
                              url: selectedReuniao.urlPasta,
                              enviadoEm: new Date().toISOString().slice(0, 10),
                            },
                          ],
                        });
                        setNovoArquivoNome('');
                        notify('Arquivo registrado no índice da reunião.');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2F6B4F] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      Registrar
                    </button>
                  </div>
                  {selectedReuniao.arquivosEnviados.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {selectedReuniao.arquivosEnviados.map((arq, i) => (
                        <div
                          key={`${arq.nome}-${i}`}
                          className="flex items-center justify-between rounded-lg bg-[#F5F8F3] px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-[#0C1A10]">{arq.nome}</span>
                          <span className="text-[#6B7A6E]">{formatDataBR(arq.enviadoEm)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-8 text-center text-sm text-[#6B7A6E]">
                Selecione uma reunião ao lado.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: COMUNICAÇÃO & PAUTA */}
      {subTab === 'comunicacao' && (
        <div className="rounded-xl border border-[#D9E3D3] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#ECF2E8] pb-4">
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Reunião</label>
                <select
                  value={selectedReuniao?.id || ''}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm"
                >
                  {plenarias.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.numero}ª {p.tipo} · {formatDataBR(p.data)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#46584A]">Etapa da Comunicação</label>
                <select
                  value={etapaCom}
                  onChange={(e) =>
                    setEtapaCom(e.target.value as '1a_chamada' | '2a_chamada' | 'pauta_final')
                  }
                  className="rounded-lg border border-[#D9E3D3] px-3 py-2 text-sm font-medium"
                >
                  <option value="1a_chamada">1ª Chamada — Solicitação de Pauta</option>
                  <option value="2a_chamada">2ª Chamada — Convocação + Pauta Preliminar</option>
                  <option value="pauta_final">Pauta Final Consolidada</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${emailPreview.assunto}\n\n${emailPreview.corpo}`);
                    notify('Texto da convocação/pauta copiado para a área de transferência.');
                  } catch {
                    notify('Copie manualmente o texto no quadro abaixo.', 'info');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#F5F8F3] px-3.5 py-2 text-xs font-semibold text-[#1B2A1E] hover:bg-[#ECF2E8]"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar Mensagem
              </button>
              {selectedReuniao && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenInGedoc(selectedReuniao, 'convocacao')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#B9C7B2] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#173A2A] hover:bg-[#DCEFE2]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Abrir Convocação no GEDOC
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInGedoc(selectedReuniao, 'pauta_plenaria')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2F6B4F]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Gerar Documento de Pauta no GEDOC
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#D9E3D3] bg-[#F5F8F3] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs text-[#46584A]">
              <Mail className="h-3.5 w-3.5 text-[#2F6B4F]" />
              <span>
                <strong>Destinatários ({docentes.filter((d) => d.email).length}):</strong>{' '}
                {destinatariosDocentes || 'Nenhum e-mail docente cadastrado'}
              </span>
            </div>
            <div className="text-xs font-semibold text-[#0C1A10]">
              Assunto: {emailPreview.assunto}
            </div>
            <pre className="whitespace-pre-wrap rounded-lg border border-[#D9E3D3] bg-[#FFFFFF] p-4 font-sans text-sm leading-relaxed text-[#1B2A1E]">
              {emailPreview.corpo}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
