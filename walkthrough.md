# Security Summary

**Reviewed Files**: 14 (`src/App.tsx`, `src/utils/ssnRules.ts`, `src/utils/zipExport.ts`, `src/services/appsScriptBridge.ts`, `src/data/seedData.ts`, and all 8 feature modules + UI modal components)
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unsafe External Link Hrefs | `src/components/modules/PlanilhasHubModule.tsx`, `src/components/modules/PlenariasModule.tsx`, `src/components/modules/ConcursosModule.tsx` | 75/211, 484, 2178 | User-supplied or imported external URLs (`planilhas[].url`, `plenarias[].urlPasta`, `driveModal.url`) were bound directly to `<a href=...>` without protocol filtering, allowing `javascript:` or `data:` links if imported or pasted. | Medium | Fixed | Added `sanitizeExternalUrl` in `src/utils/ssnRules.ts` (strictly allows `http:` and `https:`, falling back to `#`) and applied it at input, import normalization, and anchor rendering. |
| HTML Document Title Injection | `src/components/modules/GedocModule.tsx` | 625 | Exported standalone HTML documents interpolated `nomeDoc` directly inside `<title>${nomeDoc}</title>`. | Medium | Fixed | Added `escapeHtml` in `src/utils/ssnRules.ts` and escaped `<title>${safeTitle}</title>` inside `buildStandaloneHtmlDoc`. |
| Code Generation String Injection | `src/services/appsScriptBridge.ts` | 183–192 | `generateUnifiedCodeGs` interpolated `resourceId` values directly into single-quoted JavaScript literals in `SSN_CONFIG`, allowing quotes or newlines to break out of the string. | Medium | Fixed | Added `escapeGasSingleQuoted` to escape backslashes, single quotes, and line breaks when embedding `resourceId` values into `Code.gs`. |
| Unvalidated JSON Backup Import | `src/services/appsScriptBridge.ts`, `src/components/modules/PlanilhasHubModule.tsx` | 21–132, 486 | Importing a JSON backup accepted arbitrary parsed JSON structures and raw keys (`__proto__`/`constructor`/`prototype`) and skipped URL sanitization. | Medium | Fixed | Added `normalizeImportedStore` with `sanitizePlainRecord` to validate top-level collections, block prototype-pollution keys, sanitize stored URLs, and normalize legacy entries before applying state. |
| Premature Blob URL Revocation | `src/components/modules/GedocModule.tsx`, `src/components/modules/ConcursosModule.tsx`, `src/components/modules/RelatoriosModule.tsx`, `src/components/modules/PlanilhasHubModule.tsx` | 657/698/2237, 344, 178, 455/541 | Manual `URL.revokeObjectURL(url)` calls ran synchronously immediately after `a.click()`, risking cancelled or broken downloads in slower browsers. | Low | Fixed | Standardized all file exports on `triggerBlobDownload` from `src/utils/zipExport.ts`, which defers cleanup with a 1500ms timeout. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Raw HTML Rendering | All `src/` | Zero instances of `dangerouslySetInnerHTML`, `eval`, or `new Function`; React escapes all rendered JSX text by default, and standalone HTML exports use `escapeHtml`. |
| Browser Dialogs & Popups | `src/components/`, `src/App.tsx` | Zero calls to `window.alert`, `window.confirm`, `window.prompt`, or `window.open`; confirmations and Drive links use in-app modal dialogs (`DialogModal`) and explicit `rel="noopener noreferrer"` links. |
| Dependency Vulnerabilities | `package.json`, `bun.lock` | `bun audit` checked 271 packages with 0 known vulnerabilities found. |
| Numeric Input Bounds | `src/components/modules/PatrimonioModule.tsx`, `src/components/modules/RelatoriosModule.tsx` | Quantity and manual-override numeric inputs clamp negative and `NaN` values (`Math.max(0, ...)` / `Math.max(1, ...)`). |
| DTS Numbering & State Integrity | `src/utils/ssnRules.ts`, `src/components/modules/DtsModule.tsx`, `src/components/modules/PlenariasModule.tsx` | `computeNextDtsNumber` derives the next number from `max + 1` rather than list length to prevent duplicate numbers after deletions; deleting the active Plenária safely resets `selectedId`. |

## PoC Verification

### Unsafe External Link Injection (`javascript:` / `data:` URLs)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Protocol in Anchor Links |
| Impact | Medium |
| Affected File | `src/components/modules/PlanilhasHubModule.tsx:75,211` (`PlenariasModule.tsx:484`, `ConcursosModule.tsx:2178`) |
| Test Scenario | Submitting `javascript:alert(1)` or `data:text/html,<b>x</b>` as a source URL or importing it via JSON backup |

#### How It Was Fixed
Created `sanitizeExternalUrl(url)` in `src/utils/ssnRules.ts:125`, which trims and parses the input with `new URL(...)` and permits only `http:` and `https:` schemes, returning `'#'` for any other scheme or malformed string.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` enters `handleAddSource` (`PlanilhasHubModule.tsx:75`) or backup import (`appsScriptBridge.ts:89`) | Passed to `sanitizeExternalUrl` |
| 2 | `new URL('javascript:alert(1)')` resolves `parsed.protocol === 'javascript:'`, which fails the `http:`/`https:` allowlist at `src/utils/ssnRules.ts:129` | Function returns `'#'` |
| 3 | Anchor element renders `href={sanitizeExternalUrl(src.url)}` (`PlanilhasHubModule.tsx:211`) | **Handled Safely** (verified in unit test `src/utils/ssnRules.test.ts:175-180`) |

#### Conclusion
**Fix Verified** - Unsafe URL schemes are rejected at input, backup normalization, and render time.

---

### Exported HTML `<title>` Markup Injection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unescaped HTML Interpolation in File Export |
| Impact | Medium |
| Affected File | `src/components/modules/GedocModule.tsx:625` |
| Test Scenario | Exporting a document whose title (`nomeDoc`) contains `<title>A&B "X"</title>` or `</title><script>alert(1)</script>` |

#### How It Was Fixed
Added `escapeHtml(str)` in `src/utils/ssnRules.ts:116` and applied it to `nomeDoc` before interpolating into `<title>${safeTitle}</title>` inside `buildStandaloneHtmlDoc`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `nomeDoc` containing `<` and `"` is passed into `buildStandaloneHtmlDoc` (`GedocModule.tsx:625`) | Sent to `escapeHtml` |
| 2 | `escapeHtml` (`src/utils/ssnRules.ts:117-122`) converts `&`, `<`, `>`, `"`, and `'` into HTML entities | Angle brackets and quotes neutralized |
| 3 | `<title>${safeTitle}</title>` is written into the exported `.html` Blob | **Handled Safely** (verified in unit test `src/utils/ssnRules.test.ts:174`) |

#### Conclusion
**Fix Verified** - Special characters in document titles cannot break out of the `<title>` element in exported HTML files.

---

### Google Apps Script (`Code.gs`) Config Literal Escape

#### Summary
| Field | Value |
|---|---|
| Issue Type | String Literal Breakout in Generated Script |
| Impact | Medium |
| Affected File | `src/services/appsScriptBridge.ts:183-192` |
| Test Scenario | A configured `resourceId` containing `abc'\nalert(1)//` passed into `generateUnifiedCodeGs` |

#### How It Was Fixed
Added `escapeGasSingleQuoted` (`src/services/appsScriptBridge.ts:183`) to escape `\`, `'`, and strip CR/LF characters before injecting `resourceId` values into `SSN_CONFIG`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Source record with `resourceId: "abc'\nalert(1)//"` reaches `rid()` in `generateUnifiedCodeGs` (`appsScriptBridge.ts:192`) | Passed to `escapeGasSingleQuoted` |
| 2 | Backslashes and `'` are escaped (`\'`) and `\r`/`\n` line breaks are stripped (`appsScriptBridge.ts:184-187`) | Produces `"abc\\'alert(1)//"` |
| 3 | Generated `SSN_CONFIG` keeps the value strictly inside the single-quoted literal | **Handled Safely** (verified in unit test `src/utils/ssnRules.test.ts:207-222`) |

#### Conclusion
**Fix Verified** - Malformed `resourceId` strings remain confined inside `SSN_CONFIG` string literals in generated `Code.gs`.

---

### JSON Backup Schema Validation & Prototype Pollution Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated JSON Deserialization |
| Impact | Medium |
| Affected File | `src/services/appsScriptBridge.ts:21-132`, `src/components/modules/PlanilhasHubModule.tsx:486` |
| Test Scenario | Importing a JSON backup object with missing required collections, `__proto__` keys, and a `javascript:` URL in `planilhas[0].url` |

#### How It Was Fixed
Exported `normalizeImportedStore` (`src/services/appsScriptBridge.ts:21`) with `sanitizePlainRecord` to reject non-object payloads, strip `__proto__`/`constructor`/`prototype` keys, preserve default arrays/metadata for missing collections, and pass all stored links through `sanitizeExternalUrl`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Uploaded JSON is parsed and passed to `normalizeImportedStore(rawParsed)` (`PlanilhasHubModule.tsx:486`) | Enters store normalizer |
| 2 | `sanitizePlainRecord` strips polluted property keys and verifies plain object structure (`appsScriptBridge.ts:21-95`) | Unsafe keys dropped; missing collections filled from initial seed |
| 3 | Each `planilhas[].url` and `plenarias[].urlPasta` passes through `sanitizeExternalUrl` (`appsScriptBridge.ts:76-89`) | **Handled Safely** (`javascript:alert(1)` becomes `'#'`, verified in `src/utils/ssnRules.test.ts:187-205`) |

#### Conclusion
**Fix Verified** - Imported backups cannot pollute object prototypes, corrupt store shape, or inject unsafe links.
