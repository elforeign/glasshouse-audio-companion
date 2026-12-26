'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const acorn = require('acorn');
const m = require('../app/model.js');
const p = require('../app/appinfo.json');
const config = require('../app/addon.json');
const html = fs.readFileSync('build/app/index.html','utf8');
assert.equal(p.id, 'com.tvweb.addon.audio-companion-tv');
assert.equal(config.api, 2);
assert.deepEqual(config.permissions || [], []);
assert.deepEqual(p.requiredACG, []);
assert.ok(p.transparent && p.defaultWindowType==='overlay' && p.noSplashOnLaunch);
for (const [tag,files] of [['script',['model.js','panel.js']],['style',['style.css']]]) {
  const code = html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
  assert.equal(code, files.map(f => fs.readFileSync('app/'+f,'utf8').replace(/\r\n?/g,'\n')).join('\n'));
  assert.ok(html.includes(tag+"-src 'sha256-"+createHash('sha256').update(code).digest('base64')+"'"));
  if (tag==='script') {
    acorn.parse(code,{ecmaVersion:5});
    assert.doesNotMatch(code,/innerHTML|localStorage|sessionStorage|document\.cookie|sendBeacon|WebSocket|eval\(|new Function|\.open\(['"]POST|\/sonos|127\.0\.0\.1/i);
  }
}
const paths = [...new Set(Array.from(html.matchAll(/https?:\/\/[^'"\s;]+/g), x=>x[0]))];
assert.deepEqual(paths.sort(),['http://localhost:8080/api/addons/settings','http://localhost:8080/api/addons/settings?id=audio-companion-tv','http://localhost:8080/api/audio/now','http://localhost:8080/api/signal']);
const lang = m.language('auto','en-US'), es = m.language('auto','es-MX');
assert.deepEqual(Object.keys(lang).sort(), Object.keys(es).sort());
assert.equal(m.language('en','es'), lang);
assert.equal(m.language('auto','es_ES'), es);
assert.equal(m.language('es','en'), es);
for (const k of html.matchAll(/data-text="([a-z]+)"/gi)) assert.ok(lang[k[1]] && es[k[1]]);
assert.equal(m.settings({ok:true,values:{seconds:'invalid'}}).seconds,15);
assert.equal(m.settings({ok:true,values:{seconds:'8',refresh:false}}).seconds,8);
assert.equal(m.settings({ok:true,values:{refresh:false}}).refresh,false);
assert.equal(m.settings({ok:false,values:{refresh:false}}).refresh,true);
for (const d of [undefined,null,true,{}, {ok:1},{ok:false,source:{codec:'DTS'}}]) assert.equal(m.sample(d),null);
const arc = {id:'external_arc',name:'HDMI ARC'}, link = {link:'eARC',format:'MAT'};
const sample = (source,output=arc,receiver=link) => m.sample({ok:true,source,output,receiver},{ok:true,signal:{hdmi:1}});
const pcm = {codec:'PCM',channels:6,sampleRate:48000};
assert.equal(sample(pcm).input,'HDMI 1');
assert.equal(sample(pcm).sent,'MAT');
assert.equal(sample(null).sent,'');
assert.equal(sample(pcm,{id:'tv_speaker',name:'TV'}).sent,'');
assert.equal(sample(pcm,null).sent,'');
for (const state of ['inactive','unknown',null,'maybe']) assert.equal(sample(pcm,arc,{link:state,format:'DTS'}).sent,'');
assert.equal(sample(pcm,arc,{link:'ARC'}).link,'ARC');
assert.equal(m.fields(sample(pcm),lang).channels,'6');
assert.equal(m.fields(sample({...pcm,sampleRate:44100}),lang).rate,'44.1 kHz');
for (const n of [0,-1,NaN,9.1,'8',Infinity,999,null]) assert.equal(sample({...pcm,channels:n}).count,null);
for (const r of [0,-1,NaN,48,'48000',Infinity,999999,null]) assert.equal(sample({...pcm,sampleRate:r}).rate,null);
assert.ok(sample({codec:'\u202E'+'a'.repeat(1200)}).label.length<=60);
const cases = [
  [null,'dts51','need'], [pcm,'dts51','equal'], [pcm,'dts71','fewer'],
  [{...pcm,channels:8},'dts51','extra'], [{...pcm,channels:8},'dts71','equal'],
  [{...pcm,channels:null},'dts51','noWidth'], [{...pcm,sampleRate:96000},'dts51','high'],
  [{codec:'DTS-HD'},'dts71','compressed'], [pcm,'atmos','checkObject'],
  [{codec:'Dolby Digital Plus',immersive:'Dolby Atmos'},'atmos','object'],
  [{codec:'Dolby Atmos'},'atmos','object'], [{codec:'MAT'},'atmos','checkObject']
];
for (const [s,mode,expect] of cases) {
  const a = m.advice(sample(s),mode);
  assert.equal(a[0],expect);
  for (const key of a) assert.ok(lang[key] && es[key]);
}
console.log('PASS  ES5, CSP, resource allowlist, language parity, TV-only attribution, numeric guards and '+cases.length+' advice cases');
