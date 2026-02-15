#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function readAllFiles(dir, exts = null){
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for(const e of entries){
    const p = path.join(dir, e.name);
    if(e.isDirectory()){
      if(e.name === 'node_modules' || e.name === '.git') continue;
      out.push(...readAllFiles(p, exts));
    } else {
      if(!exts || exts.includes(path.extname(e.name))) out.push(p);
    }
  }
  return out;
}

function buildFileMap(){
  const files = readAllFiles(root);
  const map = new Map();
  for(const f of files){
    const rel = path.relative(root, f).replace(/\\/g,'/');
    map.set(rel.toLowerCase(), rel);
  }
  return map;
}

function findStringPaths(contents){
  const results = [];
  const re = /(?:from\s+|require\(|import\(|\bimport\s+)["'`]([^"'`]+)["'`]|(?:src|href)=(["'])([^"']+)\2/gi;
  let m;
  while((m = re.exec(contents))){
    const p = m[1] || m[3];
    if(p) results.push(p);
  }
  return results;
}

function resolveRef(ref, containingFile){
  // handle aliases
  if(ref.startsWith('@/')){
    return path.join(root, 'client', 'src', ref.slice(2));
  }
  if(ref.startsWith('@shared/')){
    return path.join(root, 'shared', ref.slice('@shared/'.length));
  }
  if(ref.startsWith('/')){
    // root-relative -> try root and client
    const candidates = [path.join(root, ref.slice(1)), path.join(root, 'client', ref.slice(1))];
    for(const c of candidates) if(fs.existsSync(c)) return c;
    return path.join(root, ref.slice(1));
  }
  if(ref.startsWith('.')){
    return path.join(path.dirname(containingFile), ref);
  }
  // bare specifier - not a file path
  return null;
}

function tryResolveWithExt(base){
  const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.json', '.css', '.svg', '.png', '.jpg'];
  for(const e of exts){
    const candidate = base + e;
    if(fs.existsSync(candidate)) return candidate;
  }
  // also check index files
  for(const e of ['index.ts','index.tsx','index.js','index.jsx']){
    const c = path.join(base, e);
    if(fs.existsSync(c)) return c;
  }
  return null;
}

function makeRel(p){
  return path.relative(root, p).replace(/\\/g,'/');
}

function main(){
  const fileMap = buildFileMap();
  const scanFiles = readAllFiles(root, ['.js','.ts','.tsx','.jsx','.html','.htm']);
  const mismatches = [];
  for(const f of scanFiles){
    const contents = fs.readFileSync(f,'utf8');
    const refs = findStringPaths(contents);
    for(const r of refs){
      const resolved = resolveRef(r, f);
      if(!resolved) continue;
      const candidate = tryResolveWithExt(resolved) || tryResolveWithExt(resolved.replace(/\\/g,'/'));
      if(!candidate) continue;
      const relActual = makeRel(candidate);
      const relLower = relActual.toLowerCase();
      // find in fileMap by lowercased path
      if(fileMap.has(relLower)){
        const recorded = fileMap.get(relLower);
        if(recorded !== relActual){
          mismatches.push({file: makeRel(f), ref: r, actual: relActual, recorded});
        }
      }
    }
  }
  console.log('Case mismatch candidates found:', mismatches.length);
  for(const m of mismatches.slice(0,200)){
    console.log('-', m.file, 'ref:', m.ref, '-> actual:', m.actual);
  }
  fs.writeFileSync(path.join(root,'script','case_mismatch_report.json'), JSON.stringify(mismatches, null, 2));
}

if(process.argv.includes('--apply')){
  console.error('Apply not implemented in this preview script. Run without --apply to scan.');
  process.exit(1);
} else {
  main();
}
