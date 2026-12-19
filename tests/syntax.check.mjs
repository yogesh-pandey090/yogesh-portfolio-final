import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const jsFiles = ['dev-server.mjs'];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (ent.name.endsWith('.js') || ent.name.endsWith('.mjs')) jsFiles.push(full);
  }
}

walk(path.join(root, 'js'));
walk(path.join(root, 'api'));
walk(path.join(root, 'tests'));

let errors = 0;
const importRe = /import\s+(?:[^'"]+\s+from\s+)?['"]([^'"]+)['"]/g;

for (const f of jsFiles) {
  const abs = path.isAbsolute(f) ? f : path.join(root, f);
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  } catch (err) {
    console.error(`SYNTAX ERROR in ${abs}:`, err.stderr?.toString() || err.message);
    errors++;
  }

  const content = fs.readFileSync(abs, 'utf8');
  let m;
  while ((m = importRe.exec(content)) !== null) {
    const spec = m[1];
    if (spec.startsWith('.')) {
      const target = path.resolve(path.dirname(abs), spec);
      if (!fs.existsSync(target)) {
        console.error(`MISSING IMPORT in ${abs}: ${spec}`);
        errors++;
      }
    }
  }
}

const requiredAssets = [
  'index.html', 'favicon.svg', 'new_resume.pdf', 'assets/profile.jpg', 'yogeshh.jpeg',
  'css/tokens.css', 'css/base.css', 'css/components.css', 'css/sections.css',
  'css/ai-assistant.css', 'css/animations.css', 'vercel.json'
];
for (const asset of requiredAssets) {
  if (!fs.existsSync(path.join(root, asset))) {
    console.error(`MISSING ASSET: ${asset}`);
    errors++;
  }
}

if (errors > 0) {
  console.error(`\nSyntax & asset check FAILED with ${errors} error(s).`);
  process.exit(1);
}
console.log(`Syntax & asset check PASSED (${jsFiles.length} JS/MJS files, ${requiredAssets.length} required assets).`);
