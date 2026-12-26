'use strict';
// Keep the installed page self-contained for older webOS overlays.
const fs = require('node:fs'), path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
process.chdir(__dirname);
const target = 'build/app';
const sha = (data, enc = 'hex') => createHash('sha256').update(data).digest(enc);
for (const dir of [target, 'dist']) fs.mkdirSync(dir, {recursive:true});
const allowed = ['icon.png','largeIcon.png','appinfo.json','addon.json','index.html'];
for (const name of fs.readdirSync(target)) {
  if (!allowed.includes(name) || !fs.lstatSync(path.join(target, name)).isFile()) throw new Error('Unexpected package entry ' + name);
}
for (const name of allowed.slice(0,-1)) fs.copyFileSync('app/'+name, target+'/'+name);
function read(file) { return fs.readFileSync('app/'+file, 'utf8').replace(/\r\n?/g,'\n'); }
let html = read('index.html');
for (const [tag, files] of [['style',['style.css']], ['script',['model.js','panel.js']]]) {
  const code = files.map(read).join('\n');
  if (new RegExp('</'+tag,'i').test(code)) throw Error('Unexpected inline closing tag');
  if (!html.includes('<!-- '+tag+' -->') || !html.includes(tag+"-src 'self'")) throw Error('Missing '+tag+' insertion point');
  html = html.replace(tag+"-src 'self'", tag+"-src 'sha256-"+sha(code,'base64')+"'")
    .replace('<!-- '+tag+' -->', () => '<'+tag+'>'+code+'</'+tag+'>');
}
fs.writeFileSync(target+'/index.html', html);
console.log('Installed page SHA-256',sha(html));
if (!process.argv.includes('--page-only')) {
  execFileSync(process.env.PYTHON || 'python3', ['-B', 'tools/package_ipk.py', process.execPath], {stdio:'inherit'});
}
