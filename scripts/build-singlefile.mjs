/**
 * Zero-dependency single-file ES module bundler for HAKUJU: Blade of Drifting Petals.
 * Bundles index.html + src/ui/styles.css + static import graph from src/engine/game.js
 * into a standalone file://-ready dist/hakuju-blade.html.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ENTRY_HTML = path.join(ROOT, 'index.html');
const ENTRY_CSS = path.join(ROOT, 'src', 'ui', 'styles.css');
const ENTRY_JS = path.join(ROOT, 'src', 'engine', 'game.js');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT_HTML = path.join(OUT_DIR, 'hakuju-blade.html');
const DOCS_DIR = path.join(ROOT, 'docs');
const DOCS_HTML = path.join(DOCS_DIR, 'index.html');

function toModuleKey(absPath) {
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

function isIdentChar(ch) {
  return /[A-Za-z0-9_$]/.test(ch);
}

/**
 * Finds top-level statements (at braceDepth === 0) skipping strings, comments,
 * and template literals cleanly so import/export inside strings are never touched.
 */
function scanTopLevelKeywords(source) {
  const hits = [];
  const len = source.length;
  let i = 0;
  let braceDepth = 0;
  const templateBraceStack = [];

  const isStartOfStatement = (pos) => {
    let k = pos - 1;
    while (k >= 0 && (source[k] === ' ' || source[k] === '\t' || source[k] === '\r')) k -= 1;
    if (k < 0) return true;
    const prev = source[k];
    if (prev === '\n' || prev === ';' || prev === '}') return true;
    // Also handle right after block comment */
    if (prev === '/' && k > 0 && source[k - 1] === '*') return true;
    return false;
  };

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i += 1;
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    // Single / double quoted strings
    if (ch === '\'' || ch === '"') {
      const quote = ch;
      i += 1;
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Template literal start
    if (ch === '`') {
      i += 1;
      while (i < len) {
        if (source[i] === '\\') {
          i += 2;
          continue;
        }
        if (source[i] === '`') {
          i += 1;
          break;
        }
        if (source[i] === '$' && source[i + 1] === '{') {
          templateBraceStack.push(braceDepth);
          braceDepth += 1;
          i += 2;
          break;
        }
        i += 1;
      }
      continue;
    }

    // Closing brace: check if returning into template literal
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (templateBraceStack.length > 0 && braceDepth === templateBraceStack[templateBraceStack.length - 1]) {
        templateBraceStack.pop();
        i += 1;
        while (i < len) {
          if (source[i] === '\\') {
            i += 2;
            continue;
          }
          if (source[i] === '`') {
            i += 1;
            break;
          }
          if (source[i] === '$' && source[i + 1] === '{') {
            templateBraceStack.push(braceDepth);
            braceDepth += 1;
            i += 2;
            break;
          }
          i += 1;
        }
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }

    // Approximate regex literal skipping so slashes inside regex don't fool comment detector
    if (ch === '/' && next !== '/' && next !== '*') {
      let prevIdx = i - 1;
      while (prevIdx >= 0 && /\s/.test(source[prevIdx])) prevIdx -= 1;
      const prevChar = prevIdx >= 0 ? source[prevIdx] : '';
      const canStartRegex = prevIdx < 0 || '(=,[!&|?:;{}~^+-*%<>'.includes(prevChar);
      if (canStartRegex) {
        let j = i + 1;
        let inClass = false;
        let closed = false;
        while (j < len && source[j] !== '\n') {
          if (source[j] === '\\') {
            j += 2;
            continue;
          }
          if (source[j] === '[') inClass = true;
          else if (source[j] === ']') inClass = false;
          else if (source[j] === '/' && !inClass) {
            closed = true;
            j += 1;
            while (j < len && /[a-z]/i.test(source[j])) j += 1;
            break;
          }
          j += 1;
        }
        if (closed) {
          i = j;
          continue;
        }
      }
    }

    if (braceDepth === 0 && isStartOfStatement(i)) {
      if (source.startsWith('import', i) && !isIdentChar(source[i + 6] || '') && (i === 0 || !isIdentChar(source[i - 1]))) {
        // Distinguish static import from dynamic import()
        let k = i + 6;
        while (k < len && /\s/.test(source[k])) k += 1;
        if (source[k] !== '(' && source[k] !== '.') {
          hits.push({ kind: 'import', start: i });
        }
      } else if (source.startsWith('export', i) && !isIdentChar(source[i + 6] || '') && (i === 0 || !isIdentChar(source[i - 1]))) {
        let k = i + 6;
        while (k < len && /\s/.test(source[k])) k += 1;
        if (source[k] !== '.') {
          hits.push({ kind: 'export', start: i });
        }
      }
    }

    i += 1;
  }

  return hits;
}

function readUntilSemicolon(source, start) {
  let i = start;
  const len = source.length;
  let braceDepth = 0;
  while (i < len) {
    const ch = source[i];
    if (ch === '\'' || ch === '"') {
      const q = ch;
      i += 1;
      while (i < len) {
        if (source[i] === '\\') { i += 2; continue; }
        if (source[i] === q) { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < len && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === ';' && braceDepth === 0) {
      return i + 1;
    } else if (ch === '\n' && braceDepth === 0) {
      // Allow import/export without trailing semicolon if line ends with quoted path
      const slice = source.slice(start, i).trim();
      if (/from\s+['"][^'"]+['"]\s*$/.test(slice) || /^import\s+['"][^'"]+['"]\s*$/.test(slice)) {
        return i;
      }
    }
    i += 1;
  }
  return len;
}

function stripInlineComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

function parseImportSpecifiers(specRaw) {
  const cleaned = stripInlineComments(specRaw).trim();
  const inner = cleaned.replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!inner) return [];
  return inner
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z0-9_$]+)\s+as\s+([A-Za-z0-9_$]+)$/);
      if (m) return { imported: m[1], local: m[2] };
      return { imported: part, local: part };
    });
}

function resolveImportPath(fromFile, spec) {
  const baseDir = path.dirname(fromFile);
  let target = path.resolve(baseDir, spec);
  if (!fs.existsSync(target) && fs.existsSync(`${target}.js`)) {
    target = `${target}.js`;
  }
  if (!fs.existsSync(target)) {
    throw new Error(`Cannot resolve import "${spec}" from "${toModuleKey(fromFile)}"`);
  }
  return target;
}

function transformModule(absPath) {
  const source = fs.readFileSync(absPath, 'utf8');
  const hits = scanTopLevelKeywords(source);
  const deps = [];
  const exportBindings = []; // { exportName, localName }
  const reExportStatements = [];
  const replacements = [];

  for (const hit of hits) {
    if (hit.kind === 'import') {
      const end = readUntilSemicolon(source, hit.start);
      const stmt = source.slice(hit.start, end);

      // Side-effect import: import './foo.js';
      const sideEffectMatch = stmt.match(/^import\s+['"]([^'"]+)['"]\s*;?$/);
      if (sideEffectMatch) {
        const depAbs = resolveImportPath(absPath, sideEffectMatch[1]);
        const depKey = toModuleKey(depAbs);
        deps.push(depAbs);
        replacements.push({ start: hit.start, end, text: `__require(${JSON.stringify(depKey)});` });
        continue;
      }

      // Namespace import: import * as ns from './foo.js';
      const nsMatch = stmt.match(/^import\s+\*\s+as\s+([A-Za-z0-9_$]+)\s+from\s+['"]([^'"]+)['"]\s*;?$/);
      if (nsMatch) {
        const depAbs = resolveImportPath(absPath, nsMatch[2]);
        const depKey = toModuleKey(depAbs);
        deps.push(depAbs);
        replacements.push({ start: hit.start, end, text: `const ${nsMatch[1]} = __require(${JSON.stringify(depKey)});` });
        continue;
      }

      // Named import: import { a, b as c } from './foo.js';
      const namedMatch = stmt.match(/^import\s+(\{[\s\S]*?\})\s+from\s+['"]([^'"]+)['"]\s*;?$/);
      if (namedMatch) {
        const depAbs = resolveImportPath(absPath, namedMatch[2]);
        const depKey = toModuleKey(depAbs);
        deps.push(depAbs);
        const specs = parseImportSpecifiers(namedMatch[1]);
        const destructured = specs
          .map((s) => (s.imported === s.local ? s.local : `${s.imported}: ${s.local}`))
          .join(', ');
        replacements.push({
          start: hit.start,
          end,
          text: `const { ${destructured} } = __require(${JSON.stringify(depKey)});`
        });
        continue;
      }

      throw new Error(`Unsupported import syntax in ${toModuleKey(absPath)}: ${stmt.slice(0, 120)}`);
    }

    if (hit.kind === 'export') {
      const rest = source.slice(hit.start);

      // Re-export all: export * from './foo.js';
      const starReMatch = rest.match(/^export\s+\*\s+from\s+['"]([^'"]+)['"]\s*;?/);
      if (starReMatch) {
        const end = hit.start + starReMatch[0].length;
        const depAbs = resolveImportPath(absPath, starReMatch[1]);
        const depKey = toModuleKey(depAbs);
        deps.push(depAbs);
        replacements.push({
          start: hit.start,
          end,
          text: `Object.defineProperties(__exports, Object.getOwnPropertyDescriptors(__require(${JSON.stringify(depKey)})));`
        });
        continue;
      }

      // Export list (with optional from): export { a, b as c } [from './foo.js'];
      const listMatch = rest.match(/^export\s+(\{[\s\S]*?\})(?:\s+from\s+['"]([^'"]+)['"])?\s*;?/);
      if (listMatch) {
        const end = hit.start + listMatch[0].length;
        const specs = parseImportSpecifiers(listMatch[1]);
        if (listMatch[2]) {
          const depAbs = resolveImportPath(absPath, listMatch[2]);
          const depKey = toModuleKey(depAbs);
          deps.push(depAbs);
          const lines = specs.map(
            (s) => `Object.defineProperty(__exports, ${JSON.stringify(s.local)}, { enumerable: true, get: function() { return __require(${JSON.stringify(depKey)})[${JSON.stringify(s.imported)}]; } });`
          );
          replacements.push({ start: hit.start, end, text: lines.join('\n') });
        } else {
          for (const s of specs) {
            exportBindings.push({ exportName: s.local, localName: s.imported });
          }
          replacements.push({ start: hit.start, end, text: '' });
        }
        continue;
      }

      // Declaration exports: export (const|let|var|function|async function|class) NAME
      const declMatch = rest.match(/^export\s+(?:async\s+)?(const|let|var|function|class)\s+([A-Za-z0-9_$]+)/);
      if (declMatch) {
        const name = declMatch[2];
        exportBindings.push({ exportName: name, localName: name });
        // Remove only the leading "export " keyword (preserving async/const/let/var/function/class)
        const kwLen = rest.match(/^export\s+/)[0].length;
        replacements.push({ start: hit.start, end: hit.start + kwLen, text: '' });
        continue;
      }

      throw new Error(`Unsupported export syntax in ${toModuleKey(absPath)}: ${rest.slice(0, 120)}`);
    }
  }

  // Apply replacements from end to start so offsets stay exact
  replacements.sort((a, b) => b.start - a.start);
  let body = source;
  for (const rep of replacements) {
    body = body.slice(0, rep.start) + rep.text + body.slice(rep.end);
  }

  const getterHeader = exportBindings
    .map(
      (b) => `Object.defineProperty(__exports, ${JSON.stringify(b.exportName)}, { enumerable: true, get: function() { return ${b.localName}; } });`
    )
    .join('\n');

  const extra = reExportStatements.join('\n');
  const wrapped =
    `__modules[${JSON.stringify(toModuleKey(absPath))}] = function(__exports, __require) {\n` +
    (getterHeader ? `${getterHeader}\n` : '') +
    `${body}\n` +
    (extra ? `${extra}\n` : '') +
    `};\n`;

  return { deps, wrapped };
}

function buildGraph(entryFile) {
  const ordered = [];
  const visited = new Set();
  const visiting = new Set();
  const transformed = new Map();

  function visit(absPath) {
    const key = toModuleKey(absPath);
    if (visited.has(key)) return;
    if (visiting.has(key)) {
      throw new Error(`Circular dependency detected involving ${key}`);
    }
    visiting.add(key);
    const result = transformModule(absPath);
    for (const dep of result.deps) {
      visit(dep);
    }
    visiting.delete(key);
    visited.add(key);
    transformed.set(key, result.wrapped);
    ordered.push(key);
  }

  visit(entryFile);
  return { ordered, transformed };
}

function run() {
  const htmlRaw = fs.readFileSync(ENTRY_HTML, 'utf8');
  const cssRaw = fs.readFileSync(ENTRY_CSS, 'utf8');
  const { ordered, transformed } = buildGraph(ENTRY_JS);

  const runtimeHeader =
    `(function(){\n` +
    `"use strict";\n` +
    `const __modules = Object.create(null);\n` +
    `const __cache = Object.create(null);\n` +
    `function __require(id) {\n` +
    `  if (__cache[id]) return __cache[id];\n` +
    `  const factory = __modules[id];\n` +
    `  if (!factory) throw new Error("Missing bundled module: " + id);\n` +
    `  const exports = {};\n` +
    `  __cache[id] = exports;\n` +
    `  factory(exports, __require);\n` +
    `  return exports;\n` +
    `}\n`;

  const modulesCode = ordered.map((k) => transformed.get(k)).join('\n');
  const entryKey = toModuleKey(ENTRY_JS);
  const runtimeFooter = `__require(${JSON.stringify(entryKey)});\n})();\n`;
  const bundledJs = `${runtimeHeader}\n${modulesCode}\n${runtimeFooter}`;

  // Validate syntax of bundled JS before emitting HTML
  try {
    new Function(bundledJs);
  } catch (err) {
    console.error('Bundle JS syntax validation failed:', err);
    process.exit(1);
  }

  // Safely escape any accidental closing script tags inside JS payload
  const safeJsForHtml = bundledJs.replace(/<\/script/gi, '<\\/script');

  // Inline CSS and remove external stylesheet & module script tags
  let outHtml = htmlRaw.replace(
    /<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']\.\/src\/ui\/styles\.css["'][^>]*\/?>/i,
    () => `<style>\n${cssRaw}\n</style>`
  );
  outHtml = outHtml.replace(
    /<script\s+[^>]*type=["']module["'][^>]*src=["']\.\/src\/engine\/game\.js["'][^>]*>\s*<\/script>/i,
    () => `<script>\n${safeJsForHtml}\n</script>`
  );

  // Sanity checks
  if (/type=["']module["']/i.test(outHtml)) {
    throw new Error('Residual <script type="module"> found in output HTML');
  }
  if (/href=["']\.\/src\/ui\/styles\.css["']/i.test(outHtml)) {
    throw new Error('Stylesheet was not inlined into output HTML');
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_HTML, outHtml, 'utf8');
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  fs.writeFileSync(DOCS_HTML, outHtml, 'utf8');

  const sizeKb = (Buffer.byteLength(outHtml, 'utf8') / 1024).toFixed(1);
  console.log(`Built single-file bundle: ${OUT_HTML}`);
  console.log(`Synced GitHub Pages copy: ${DOCS_HTML}`);
  console.log(`Modules bundled (${ordered.length}): ${ordered.join(', ')}`);
  console.log(`Bundle size: ${sizeKb} KB`);
}

run();
