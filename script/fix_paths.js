#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function readAllFiles(dir, exts = ['.html', '.htm', '.js', '.ts', '.tsx', '.jsx', '.css']){
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for(const e of entries){
    const p = path.join(dir, e.name);
    if(e.isDirectory()){
      if(e.name === 'node_modules' || e.name === '.git') continue;
      out.push(...readAllFiles(p, exts));
    } else {
      if(exts.includes(path.extname(e.name))) out.push(p);
    }
  }
  return out;
}

function findAttrPaths(contents){
  const results = [];
  const attrRe = /(src|href)=(["'])(\/[^"]+?)\2/gi;
  let m;
  while((m = attrRe.exec(contents))){
    results.push({attr: m[1], raw: m[0], value: m[3], index: m.index});
  }
  return results;
}

function findScriptTags(contents){
  const results = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while((m = scriptRe.exec(contents))){
    const attrs = m[1];
    const body = m[2];
    const srcMatch = /src=(["'])(\/[^"]+?)\1/i.exec(attrs);
    results.push({attrs, body, src: srcMatch ? srcMatch[2] : null, index: m.index});
  }
  return results;
}

function fileContainsImportExport(filePath){
  try{
    const c = fs.readFileSync(filePath, 'utf8');
    return /\b(import|export)\b/.test(c);
  }catch(e){
    return false;
  }
}

function resolveReferencedPath(ref, containingFile){
  // ref starts with '/'
  // try removing leading slash and resolving relative to project root and client
  const candidates = [
    path.join(root, ref.slice(1)),
    path.join(root, 'client', ref.slice(1)),
    path.join(root, 'client', 'src', ref.slice(1)),
  ];
  for(const c of candidates){
    if(fs.existsSync(c)) return c;
  }
  // fallback: search by basename
  const base = path.basename(ref);
  const all = readAllFiles(root);
  const found = all.find(f => path.basename(f).toLowerCase() === base.toLowerCase());
  return found || null;
}

function suggestReplacementForValue(v){
  if(/^\/(src|client|assets|js|css|images|public)\//i.test(v)){
    return './' + v.slice(1);
  }
  return null; // no automatic suggestion
}

function main(){
  const files = readAllFiles(root);
  const suggestions = [];
  for(const file of files){
    const rel = path.relative(root, file);
    const contents = fs.readFileSync(file, 'utf8');
    const attrs = findAttrPaths(contents);
    for(const a of attrs){
      if(a.value.startsWith('/')){
        const suggestion = suggestReplacementForValue(a.value);
        suggestions.push({file: rel, type: 'attr-path', attr: a.attr, original: a.value, suggestion, raw: a.raw});
      }
    }

    const scripts = findScriptTags(contents);
    for(const s of scripts){
      if(s.src){
        const hasType = /\btype=(["'])module\1/i.test(s.attrs);
        const target = resolveReferencedPath(s.src, file);
        const usesModule = target ? fileContainsImportExport(target) : false;
        if(!hasType && usesModule){
          suggestions.push({file: rel, type: 'script-module', originalSrc: s.src, suggestion: 'add type="module"'});
        }
      }
    }
  }

  // Print a short human report and JSON for automation
  console.log('Fix Paths Report - suggestions found:', suggestions.length);
  for(const s of suggestions){
    if(s.type === 'attr-path'){
      console.log(`- ${s.file}: ${s.attr}="${s.original}" -> ${s.suggestion || 'REVIEW (no auto suggestion)'}`);
    } else if(s.type === 'script-module'){
      console.log(`- ${s.file}: <script src="${s.originalSrc}"> uses import/export -> add type="module"`);
    }
  }

  const outPath = path.join(root, 'script', 'fix_paths_report.json');
  fs.writeFileSync(outPath, JSON.stringify(suggestions, null, 2), 'utf8');
  console.log('\nWrote suggestions to', outPath);
  console.log('\nTo apply safe replacements automatically (only for suggested attr-paths), run:');
  console.log('  node script/fix_paths.js --apply');
}

async function applyMode(){
  const suggestions = [];
  const files = readAllFiles(root);
  for(const file of files){
    const rel = path.relative(root, file);
    const contents = fs.readFileSync(file, 'utf8');
    const attrs = findAttrPaths(contents);
    let newContents = contents;
    let changed = false;
    for(const a of attrs){
      if(a.value.startsWith('/')){
        const suggestion = suggestReplacementForValue(a.value);
        if(suggestion){
          const before = `${a.attr}="${a.value}"`;
          const after = `${a.attr}="${suggestion}"`;
          if(newContents.includes(before)){
            newContents = newContents.split(before).join(after);
            suggestions.push({file: path.relative(root, file), type:'attr-path', original: a.value, suggestion});
            changed = true;
          }
        }
      }
    }

    // script tags: add type="module" when referenced file uses import/export
    const scripts = findScriptTags(newContents);
    for(const s of scripts){
      if(s.src){
        const hasType = /\btype=(["'])module\1/i.test(s.attrs);
        const target = resolveReferencedPath(s.src, file);
        const usesModule = target ? fileContainsImportExport(target) : false;
        if(!hasType && usesModule){
          // insert type="module" into the opening tag
          const openTagRe = new RegExp(`<script\\b([^>]*)src=(["'])${escapeRegExp(s.src)}\\2([^>]*)>`, 'i');
          newContents = newContents.replace(openTagRe, '<script type="module" $1src="$2'+s.src+'"$3>');
          suggestions.push({file: path.relative(root, file), type:'script-module', originalSrc: s.src, suggestion:'add type="module"'});
          changed = true;
        }
      }
    }

    if(changed){
      const bak = file + '.bak.' + Date.now();
      fs.writeFileSync(bak, contents, 'utf8');
      fs.writeFileSync(file, newContents, 'utf8');
      console.log('Patched', path.relative(root, file), 'backup:', path.relative(root, bak));
    }
  }
  const outPath = path.join(root, 'script', 'fix_paths_applied.json');
  fs.writeFileSync(outPath, JSON.stringify({applied: true, date: new Date().toISOString()}, null, 2), 'utf8');
  console.log('Apply complete. See', outPath);
}

const args = process.argv.slice(2);
if(args.includes('--apply')){
  applyMode().catch(e=>{ console.error('apply error', e); process.exit(1); });
} else {
  main();
}

function escapeRegExp(string){
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
