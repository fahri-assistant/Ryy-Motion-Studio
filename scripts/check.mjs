// Cek sintaks semua modul sumber tanpa perlu dependensi.
import { readdirSync, readFileSync } from 'fs';
import { execFileSync } from 'child_process';
let bad = 0;
for (const f of readdirSync('src').filter((x) => x.endsWith('.js'))) {
  try { execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync('src/' + f) }); console.log('ok  src/' + f); }
  catch (e) { bad++; console.error('ERR src/' + f + '\n' + e.stderr); }
}
for (const f of ['vite.config.js', 'public/sw.js']) { try { execFileSync(process.execPath, ['--check', f]); console.log('ok  ' + f); } catch (e) { bad++; console.error('ERR ' + f); } }
process.exit(bad ? 1 : 0);
