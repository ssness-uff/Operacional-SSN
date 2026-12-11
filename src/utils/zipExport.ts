import JSZip from 'jszip';
import type { PlanilhaSource } from '../types/ssn';
import { generateUnifiedCodeGs } from '../services/appsScriptBridge';
import { BRASAO_DATA_URI } from './brasao';

import indexHtmlRaw from '../../index.html?raw';
import packageJsonRaw from '../../package.json?raw';
import tsconfigRaw from '../../tsconfig.json?raw';
import viteConfigRaw from '../../vite.config.ts?raw';
import metadataRaw from '../../metadata.json?raw';

const srcModulesRaw = import.meta.glob('/src/**/*.{ts,tsx,css}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface ProjectCodeFile {
  path: string;
  content: string | Uint8Array;
  isBinary?: boolean;
  sizeBytes: number;
}

const ENV_EXAMPLE_CONTENT = `# GEMINI_API_KEY: Required for Gemini AI API calls.
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: The URL where this applet is hosted.
APP_URL="MY_APP_URL"
`;

const GITIGNORE_CONTENT = `node_modules/
build/
dist/
coverage/
.DS_Store
*.log
.env*
!.env.example
`;

function decodeDataUriToBytes(dataUri: string): Uint8Array {
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildIntegrationReadme(fileCount: number): string {
  return `# Operacional SSN — Código-Fonte Completo (${fileCount} arquivos)

## Como executar localmente
1. Extraia este arquivo ZIP mantendo a estrutura de pastas.
2. Instale as dependências:
   npm install
3. Execute em desenvolvimento:
   npm run dev
4. Para gerar build de produção:
   npm run build

## Estrutura principal para integração em outro projeto
- src/types/ssn.ts                 -> Interfaces e contratos de dados dos 5 módulos
- src/data/seedData.ts             -> Dados iniciais, parâmetros de concursos e modelos GEDOC
- src/utils/ssnRules.ts            -> Regras de negócio, cálculos de média/Barema, validações e cruzamentos
- src/utils/brasao.ts              -> Asset base64/referência do Brasão das Armas e helpers de assinatura
- src/services/appsScriptBridge.ts -> Persistência local + ponte google.script.run + gerador do Code.gs
- src/components/modules/          -> Módulos independentes em React (DTS, GEDOC, Plenárias, Concursos, Patrimônio, Relatórios)
- google-apps-script/Code.gs       -> Roteador Apps Script unificado pronto para Google Workspace
`;
}

export function collectAllProjectFiles(planilhas: PlanilhaSource[]): ProjectCodeFile[] {
  const files: ProjectCodeFile[] = [
    { path: 'package.json', content: packageJsonRaw, sizeBytes: packageJsonRaw.length },
    { path: 'index.html', content: indexHtmlRaw, sizeBytes: indexHtmlRaw.length },
    { path: 'tsconfig.json', content: tsconfigRaw, sizeBytes: tsconfigRaw.length },
    { path: 'vite.config.ts', content: viteConfigRaw, sizeBytes: viteConfigRaw.length },
    { path: 'metadata.json', content: metadataRaw, sizeBytes: metadataRaw.length },
    { path: '.env.example', content: ENV_EXAMPLE_CONTENT, sizeBytes: ENV_EXAMPLE_CONTENT.length },
    { path: '.gitignore', content: GITIGNORE_CONTENT, sizeBytes: GITIGNORE_CONTENT.length },
  ];

  const sortedSrcPaths = Object.keys(srcModulesRaw).sort();
  for (const rawPath of sortedSrcPaths) {
    const cleanPath = rawPath.replace(/^\/+/, '');
    const code = srcModulesRaw[rawPath];
    if (typeof code === 'string') {
      files.push({
        path: cleanPath,
        content: code,
        sizeBytes: code.length,
      });
    }
  }

  const codeGs = generateUnifiedCodeGs(planilhas);
  files.push({
    path: 'google-apps-script/Code.gs',
    content: codeGs,
    sizeBytes: codeGs.length,
  });

  const brasaoBytes = decodeDataUriToBytes(BRASAO_DATA_URI);
  files.push({
    path: 'public/assets/aistudio/image_328d23ba.png',
    content: brasaoBytes,
    isBinary: true,
    sizeBytes: brasaoBytes.byteLength,
  });

  const readme = buildIntegrationReadme(files.length + 1);
  files.unshift({
    path: 'README_INTEGRACAO.md',
    content: readme,
    sizeBytes: readme.length,
  });

  return files;
}

export async function generateProjectZipBlob(planilhas: PlanilhaSource[]): Promise<{
  blob: Blob;
  fileCount: number;
  filename: string;
}> {
  const zip = new JSZip();
  const root = zip.folder('operacional-ssn');
  const files = collectAllProjectFiles(planilhas);

  for (const file of files) {
    if (root) {
      root.file(file.path, file.content);
    } else {
      zip.file(`operacional-ssn/${file.path}`, file.content);
    }
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const filename = `operacional-ssn-codigos-${new Date().toISOString().slice(0, 10)}.zip`;
  return { blob, fileCount: files.length, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function downloadProjectZip(planilhas: PlanilhaSource[]): Promise<{
  fileCount: number;
  filename: string;
  byteLength: number;
}> {
  const { blob, fileCount, filename } = await generateProjectZipBlob(planilhas);
  triggerBlobDownload(blob, filename);
  return { fileCount, filename, byteLength: blob.size };
}

export function downloadConsolidatedTextBundle(planilhas: PlanilhaSource[]): {
  fileCount: number;
  filename: string;
} {
  const files = collectAllProjectFiles(planilhas).filter((f) => !f.isBinary);
  const body = files
    .map(
      (f) =>
        `${'='.repeat(80)}\nARQUIVO: ${f.path}\n${'='.repeat(80)}\n${String(f.content)}\n`
    )
    .join('\n');
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
  const filename = `operacional-ssn-todos-codigos-${new Date().toISOString().slice(0, 10)}.txt`;
  triggerBlobDownload(blob, filename);
  return { fileCount: files.length, filename };
}
