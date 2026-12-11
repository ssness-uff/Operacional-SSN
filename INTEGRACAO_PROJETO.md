# Guia de Arquitetura e Integração — Operacional SSN (`SSN/ESS/UFF`)

Este documento descreve a arquitetura, os contratos de dados, os fluxos entre módulos, a ponte com Google Apps Script e os requisitos de estilo/impressão do **Operacional SSN**, permitindo acoplar este projeto a um projeto-irmão ou absorver módulos isolados com segurança e fidelidade.

---

## 1. Visão Geral & Stack

- **Unidade**: Departamento de Serviço Social de Niterói (`SSN/ESS/UFF`) — `ssn.ess@id.uff.br`
- **Stack**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react` + `motion` + `jszip`.
- **Persistência primária**: Estado unificado `OperacionalStore` salvo em `localStorage` (`operacional_ssn_unified_v1`), com fallback automático para Google Apps Script (`window.google?.script?.run`) quando hospedado em `HtmlService`, além de importação/exportação completa em JSON.
- **Testes unitários**: `npx --yes tsx --test src/utils/ssnRules.test.ts` (Node test runner nativo).

---

## 2. Mapa de Arquivos Principais

```text
├── public/assets/aistudio/
│   ├── image_328d23ba.png            # Brasão da República oficial usado no Timbre UFF
│   └── manual-atos-oficiais_UFF_4c5222f9.pdf
├── src/
│   ├── App.tsx                       # Shell principal, rail lateral, toasts, atalho Ctrl+K e roteadores inter-módulos
│   ├── index.css                     # Tokens de tema e folhas de impressão (.a4-sheet / .a4-sheet.manual-uff)
│   ├── types/ssn.ts                  # Todos os contratos TypeScript do domínio (OperacionalStore e subtipos)
│   ├── data/seedData.ts              # createInitialStore() (amostra) e createEmptyCleanStore() (produção limpa)
│   ├── services/appsScriptBridge.ts  # Normalização segura, localStorage, callAppsScript e gerador Code.gs
│   ├── utils/
│   │   ├── ssnRules.ts               # Regras departamentais, parser de comissões, cálculos, conformidade e sanitizadores
│   │   ├── brasao.ts                 # Referência unificada ao brasão oficial e metadados de timbre
│   │   ├── zipExport.ts              # Download seguro de Blob (triggerBlobDownload) e empacotamento ZIP completo
│   │   └── ssnRules.test.ts          # Suíte de testes das regras e sanitizadores
│   ├── components/
│   │   ├── ui/                       # CommandPalette, DialogModal, ToastContainer, CopyButton, TimbreUffBrasao
│   │   └── modules/
│   │       ├── DashboardModule.tsx   # Visão Geral (KPIs Bento, gráficos SVG com dados reais, painel foco)
│   │       ├── DtsModule.tsx         # DTSs & Comissões
│   │       ├── GedocModule.tsx       # GEDOC Oficial (20 espécies documentais + preview A4 + configuração da unidade)
│   │       ├── PlenariasModule.tsx   # Plenárias SSN (pastas Drive, regras 2027+, pauta, atas, convocação, assinaturas)
│   │       ├── ConcursosModule.tsx   # Concursos & Seleções (parâmetros, fases, candidatos, barema, ocorrências, matriz)
│   │       ├── PatrimonioModule.tsx  # Patrimônio & Compras (listas isoladas, filtro por ano, copiar para ano+1)
│   │       ├── RelatoriosModule.tsx  # Relatórios & Cruzamentos (cruzamentos, carga docente, edição manual e impressão A4)
│   │       └── PlanilhasHubModule.tsx# Planilhas & Bases (hub de origens Drive/Sheets, backup JSON, exportação Code.gs)
```

---

## 3. Contrato Central de Estado (`OperacionalStore`)

Todo o aplicativo gira em torno de uma única árvore de estado definida em `src/types/ssn.ts`. Para integrar a outro sistema, basta prover ou sincronizar este objeto:

| Chave | Tipo | Descrição |
|---|---|---|
| `docentes` | `Docente[]` | Cadastro docente (nome, SIAPE, e-mail, categoria, status) |
| `externos` | `MembroExterno[]` | Membros externos, técnicos e discentes disponíveis em comissões |
| `dtsList` | `DtsRecord[]` | Determinações de Serviço (`controle`: `'ENVIADA' \| 'PUBLICADA' \| 'EM CONSTRUÇÃO'`) |
| `dtsDrafts` | `Record<string, DtsDraft>` | Rascunhos em construção de DTS |
| `gedocDocs` | `GedocSavedDoc[]` | Documentos oficiais salvos no GEDOC (com vínculos opcionais `linkedDtsId`, `linkedPlenariaId`, `linkedSei`) |
| `gedocModelos` | `GedocListaModelo[]` | Modelos reutilizáveis de participantes para listas de presença/assinatura |
| `unidade` | `UnidadeConfig` | Dados institucionais da unidade, chefia, subchefia e motivos de ausência (configuráveis dentro do GEDOC) |
| `plenarias` | `PlenariaReuniao[]` | Sessões ordinárias e extraordinárias, pontos de pauta e arquivos Drive |
| `certames` / `activeCertameId` | `Record<string, CertameState>` / `string` | Map de concursos/seleções ativos com fases, candidatos, barema, ocorrências e matriz documental |
| `patrimonio` | `PatrimonioItem[]` | Lista unificada tipada por `tipo: 'Patrimônio' \| 'Compras'` com ano, sala e conservação |
| `planilhas` | `PlanilhaSource[]` | Catálogo de IDs/URLs de Planilhas Google Sheets, Pastas do Drive e Apps Scripts |
| `relatorioOverrides` | `RelatorioOverrides` | Ajustes manuais preservados nos cruzamentos e carga docente + título/notas A4 |
| `isSampleData` | `boolean` | Indica se os dados atuais são de demonstração ou produção |

### Carregamento e Migração Segura
- Sempre importe/carregue JSON usando `normalizeImportedStore(raw)` de `src/services/appsScriptBridge.ts`.
- A função realiza:
  1. Bloqueio de chaves perigosas (`__proto__`, `constructor`, `prototype`);
  2. Migração automática de dados legados (ex.: `'Em Construção'` → `'EM CONSTRUÇÃO'`, papéis de comissão `'Titular'` → `'Membro'`, estados de conservação e salas `'Sala da Chefia'` / `'Sala 516'`);
  3. Sanitização estrita de URLs via `sanitizeExternalUrl` (somente `http:` e `https:`).

---

## 4. Integrações Inter-Módulos (Handoffs)

As comunicações entre módulos acontecem via callbacks orquestrados em `src/App.tsx` (através de `incomingGedoc: GedocIncomingDraft | null`):

1. **DTSs & Comissões → GEDOC (`openDtsInGedoc`)**
   - Envia `tipo: 'dts'` pré-preenchido (ementa, preâmbulo com interessado e parágrafos I e II sem vínculo primário com processo SEI).
   - **GEDOC → DTSs (`registerDtsFromGedoc`)**: Uma DTS criada diretamente no GEDOC pode ser registrada automaticamente na tabela de Controle de DTSs como `'EM CONSTRUÇÃO'`.

2. **Plenárias SSN → GEDOC (`openPlenariaInGedoc`)**
   - Gera **4 documentos distintos**:
     - `'pauta_plenaria'`: documento separado no formato `"Pauta da Plenária {Tipo} {numero}, dd.mm.aaaa"`;
     - `'lista_plenaria'`: estritamente lista de assinaturas com ausências/justificativas (**não** mistura pontos de pauta);
     - `'convocacao'`: texto oficial com ordem do dia;
     - `'ata'`: ata estruturada com itens e espaço de deliberação.

3. **Concursos & Seleções → GEDOC (`openConcursoInGedoc`)**
   - Gera `'dts'` (com vínculo `linkedSei`), `'ata'` (com notas calculadas por `calcularMediaFinal` e ocorrências), `'lista_presenca'` e `'lista_notas'`.

4. **Cruzamento Consolidado (`cruzarDadosDepartamento(store)`)**
   - Em `src/utils/ssnRules.ts`, cruza `dtsList`, `gedocDocs`, `plenarias` e `certames`.
   - **Regra de negócio crítica**: DTSs e Plenárias **não** exibem processo SEI nos relatórios; apenas Concursos e documentos GEDOC pertinentes mantêm coluna SEI.

---

## 5. Regras Departamentais Críticas (Não Alterar ao Integrar)

- **Comissões em DTS**: Apenas os papéis `Presidente`, `Membro` e `Suplente` (sem numeração ordinária como `1º Suplente` ou `Titular`).
- **Controle da DTS**: Valores exatos em caixa alta `'EM CONSTRUÇÃO' | 'ENVIADA' | 'PUBLICADA'`, ordenados da mais recente para a mais antiga.
- **Nomenclatura de Pastas de Plenárias (`formatarNomePastaPlenaria`)**:
  - Até 2026: `"{numero}. {Mes} - Plenária {Tipo} - {dd.mm.yyyy}"`
  - A partir de **2027**: formato invertido `"{yyyy}.{mm}.{dd} - {numero}. {Mes} - Plenária {tipo_minúsculo}"` (ex.: `2027.03.15 - 5. Julho - Plenária ordinária`).
- **Patrimônio vs. Compras**:
  - Impressões isoladas por lista (`Patrimônio` e `Compras` nunca se misturam na folha de impressão).
  - Salas válidas para patrimônio: exclusivamente `'Sala da Chefia'` e `'Sala 516'`.
  - Estados de conservação: `'' | 'Novo' | 'Em uso' | 'Precisa de reparo' | 'Inutilizado'`.
  - Filtro por ano em ambas as listas + função de copiar listagem para `ano + 1`.
- **Padrão Gráfico Oficial UFF (Manual de Atos Oficiais)**:
  - Preservar integralmente `<TimbreUffBrasao />` com `/assets/aistudio/image_328d23ba.png` e as classes CSS `.a4-sheet` e `.a4-sheet.manual-uff` definidas em `src/index.css` (incluindo `@media print`).

---

## 6. Integração com Backend Google Apps Script

O arquivo `src/services/appsScriptBridge.ts` fornece:
- `isAppsScriptEnvironment()`: detecta execução dentro de um Web App do Google Apps Script.
- `callAppsScript<T>(fnName, ...args)`: invoca funções servidoras com tratamento de Promise.
- `generateUnifiedCodeGs(planilhas)`: gera um `Code.gs` completo com namespace centralizado (`apiDispatch(action, payload)` e `LockService`) e configuração `SSN_CONFIG` escapada contra quebra de string literal.

Endpoints esperados no `apiDispatch(action, payload)`:
- `dts:listar` | `dts:salvar`
- `gedoc:docentes` | `gedoc:exportarDrive`
- `plenarias:listar` | `plenarias:gerarPauta`
- `concursos:salvarCertame` | `concursos:criarPasta`
- `patrimonio:listar` | `patrimonio:salvarLote`
- `ecossistema:links`

---

## 7. Checklist Rápido para Plugá-lo em Outro Projeto

1. **Dependências obrigatórias no projeto destino**:
   `react`, `react-dom`, `lucide-react`, `motion`, `jszip`, `@tailwindcss/vite` (ou Tailwind v4 configurado).
2. **Assets e Estilos**:
   - Copiar `public/assets/aistudio/image_328d23ba.png` (Brasão da República) mantendo o caminho `/assets/aistudio/image_328d23ba.png`.
   - Incorporar as regras de variáveis CSS (`--paper-*`, `--forest-*`, `--gold-*`) e toda a seção `@media print` / `.a4-sheet` de `src/index.css`.
3. **Núcleo de Domínio**:
   - Copiar `src/types/ssn.ts`, `src/utils/ssnRules.ts`, `src/utils/brasao.ts`, `src/utils/zipExport.ts`, `src/data/seedData.ts` e `src/services/appsScriptBridge.ts`.
4. **Acoplamento de UI**:
   - **Opção A (Projeto completo como sub-rota)**: Renderizar `<App />` isolado ou trocar o estado `activeModule` por rotas do projeto hospedeiro.
   - **Opção B (Módulos individuais)**: Importar diretamente qualquer componente em `src/components/modules/*` passando as fatias de `OperacionalStore` e callbacks (`notify`, `confirmDialog`, `promptDialog` e handoffs GEDOC).
5. **Garantia de integridade após acoplar**:
   - Rodar `npx --yes tsx --test src/utils/ssnRules.test.ts` e `tsc --noEmit` no projeto destino para validar tipos, sanitizadores e regras da UFF.
