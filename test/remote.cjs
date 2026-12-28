'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const url = require('node:url').pathToFileURL(require('node:path').resolve('build/app/index.html')).href;
const fs = require('node:fs');
const out = 'test-results';
const pcm = {ok:true,source:{codec:'PCM',channels:6,sampleRate:48000},output:{id:'external_arc',name:'HDMI ARC'},receiver:{link:'eARC',format:'PCM'}};
const film = {...pcm,source:{codec:'Dolby TrueHD',immersive:'Dolby Atmos',sampleRate:48000},receiver:{link:'eARC',format:'Dolby MAT'}};
const input = {ok:true,signal:{input:'HDMI 1',hdmi:1}};
const allowed = ['audio/now','signal','addons/settings?id=audio-companion-tv'];
let browser, snapshots = 0, fits = 0;
async function run() {
  fs.mkdirSync(out,{recursive:true});
  browser = await chromium.launch();
  const page = await browser.newPage({viewport:{width:1920,height:1080}, locale:'en-US'});
  const errors = [], log = [];
  page.on('pageerror', err=>errors.push(err.message));
  page.on('console', msg=>{if (msg.type()==='error' && !msg.text().includes('Failed to load resource')) errors.push(msg.text());});
  let audio=pcm, signal=input, opts={}, delay=false, waiting=[];
  const act = action=>page.evaluate(action=>window.dispatchEvent(new CustomEvent('webOSRelaunch',{detail:{action}})), action);
  const press = async sequence=>{for(const key of sequence.split(' ')) await page.keyboard.press(key);};
  const body = sel=>page.locator('#'+sel).textContent();
  const wait = async (id, expected)=> {
    await page.waitForFunction(([id,value])=>document.getElementById(id).textContent===value,[id,expected],{timeout:3500, polling:50});
  };
  const readCount=()=>log.filter(s=>s==='audio/now').length;
  async function fit(name) {
    const issues=await page.evaluate(()=>{
      const rect = document.getElementById('card').getBoundingClientRect(), issues=[];
      if (!rect.width || rect.bottom>innerHeight-10 || rect.left<0 || rect.right>innerWidth) issues.push('off screen: '+JSON.stringify(rect));
      for(const n of document.querySelectorAll('#card *')) {
        if(n.clientWidth && n.scrollWidth>n.clientWidth+1) issues.push((n.id||n.tagName)+' clipped '+n.clientWidth+'/'+n.scrollWidth+' '+n.textContent.slice(0,50));
      }
      return issues;
    });
    assert.deepEqual(issues,[],name+' layout '+JSON.stringify(issues));
    fits++;
  }
  async function shot(name) {
    await fit(name);
    await page.locator('#card').screenshot({path:out+'/'+name+'.png',omitBackground:true});
    snapshots++;
  }
  await page.addInitScript(()=>{
    window.closes=0;
    window.close=()=>{window.closes++;};
    window.simHidden=false;
    Object.defineProperty(document,'hidden',{get:()=>window.simHidden});
    Object.defineProperty(document,'webkitHidden',{get:()=>window.simHidden});
  });
  await page.route('**/*', async route=>{
    const req=route.request();
    if(req.url()===url) return route.continue();
    const key=req.url().replace(/^http:\/\/localhost:8080\/api\//,'');
    if (!allowed.includes(key) || req.method()!=='GET' || key===req.url()) {
      errors.push(req.method()+' '+req.url());
      return route.abort();
    }
    log.push(key);
    const data=key==='audio/now'?audio:key==='signal'?signal:{ok:true,values:opts};
    const send = ()=>route.fulfill({status:data===null?503:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:typeof data==='string'?data:JSON.stringify(data)}).catch(()=>{});
    if (delay && key==='audio/now') waiting.push(send);
    else await send();
  });
  await page.goto(url);
  await wait('codec','PCM');
  await shot('compact');
  assert.equal(await body('facts'),'6 channels  ·  48 kHz');
  assert.equal(await body('destination'),'HDMI ARC');
  assert.equal(log.includes('signal'),false,'no picture query in compact mode');
  await press('Enter');
  await wait('input','HDMI 1');
  await wait('transmit','PCM');
  await shot('signal');
  await press('ArrowRight ArrowDown Enter');
  await wait('pin','Clear reading');
  audio=film;
  await press('ArrowDown Enter');
  await wait('codec','Dolby TrueHD · Dolby Atmos');
  assert.ok(await page.locator('.diff').count()>=2);
  await shot('compare');
  await press('ArrowUp ArrowUp ArrowRight ArrowDown ArrowRight ArrowRight Enter');
  await wait('match','TV reports Dolby Atmos');
  await shot('tracks');
  await press('Escape');
  assert.equal(await page.locator('#card').isVisible(),false);
  const hid=()=>page.evaluate(()=>document.getElementById('card').hidden);
  opts={corner:'left',seconds:'8',language:'es',refresh:false};
  audio=pcm;
  await act('compare');
  await wait('pin','Fijar lectura');
  await wait('codec','PCM');
  assert.equal(await page.locator('.diff').count(),0);
  assert.equal(await page.locator('#card').evaluate(n=>n.classList.contains('left')),true);
  await fit('es-compare');
  await press('ArrowLeft');
  await wait('state','Captura');
  await shot('signal-es');
  await press('ArrowRight ArrowRight ArrowDown ArrowRight Enter');
  await wait('match','Menos canales de lo esperado');
  await shot('tracks-es');
  await page.locator('#close').click();
  assert.ok(await hid());
  const beforeHidden=readCount();
  await page.evaluate(()=>{window.simHidden=true;});
  await act('signal');
  await page.waitForTimeout(270);
  assert.equal(readCount(),beforeHidden);
  assert.ok(await hid());
  assert.equal(await page.locator('#opening').isVisible(),true);
  assert.equal(await page.locator('#opening').textContent(),'Audio Companion TV   ·   OK');
  opts={refresh:false};
  await page.evaluate(()=>{window.simHidden=false;});
  await wait('codec','PCM');
  assert.equal(await page.locator('#opening').isVisible(),false);
  assert.equal(readCount(),beforeHidden+1);
  await page.evaluate(()=>{window.simHidden=true;document.dispatchEvent(new Event('webkitvisibilitychange'));});
  assert.ok(await hid());
  await page.evaluate(()=>{window.simHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
  assert.ok(await hid());
  audio=film;
  delay=true;
  await act('signal');
  for(let i=0;i<20 && !waiting.length;i++) await page.waitForTimeout(25);
  assert.equal(waiting.length,1);
  await press('ArrowDown Enter Enter Enter');
  assert.equal(waiting.length,1,'overlapping reads');
  delay=false;
  audio=pcm;
  await act('signal');
  await wait('codec','PCM');
  await waiting.shift()();
  await page.waitForTimeout(100);
  assert.equal(await body('codec'),'PCM','stale callback after relaunch');
  audio=null;
  await press('ArrowDown Enter');
  await wait('state','Offline');
  assert.equal(await body('transmit'),'Not reported');
  assert.equal(await body('route'),'Not reported');
  await shot('offline');
  audio='not JSON';
  await press('Enter');
  await page.waitForTimeout(100);
  assert.equal(await body('state'),'Offline');
  audio={ok:true,output:{id:'tv_speaker',name:'TV Speaker'},receiver:film.receiver,source:null};
  await press('Enter');
  await wait('state','No signal data');
  assert.equal(await body('transmit'),'Not reported');
  assert.equal(await body('connection'),'Other output');
  await fit('no source');
  signal={ok:true,signal:{input:'<b>test</b>'}};
  audio={...pcm,source:{codec:'<i>test</i>',channels:8}};
  await press('Enter');
  await wait('input','<b>test</b>');
  assert.equal(await page.locator('#input b,#codec i').count(),0);
  await page.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{keyCode:461,bubbles:true})));
  assert.ok(await hid());
  signal=input;
  for(const size of [{width:1920,height:1080},{width:1280,height:720}]) {
    await page.setViewportSize(size);
    for(const language of ['en','es']) {
      opts={language,refresh:false};
      audio=film;
      await act('signal');
      await wait('codec','Dolby TrueHD · Dolby Atmos');
      await wait('state',language==='es'?'Captura':'Snapshot');
      await fit('expanded '+language+' '+size.width);
      await press('ArrowRight ArrowDown Enter');
      await fit('pin '+language);
      await press('ArrowUp ArrowRight ArrowDown');
      for (const source of [pcm.source,film.source,null,{codec:'PCM',channels:8},{codec:'PCM',channels:2},{codec:'LPCM',sampleRate:96000,channels:8},{codec:'PCM'}]) {
        audio={...pcm,source};
        const want = source===film.source?'Dolby TrueHD · Dolby Atmos': source?source.codec:language==='es'?'Sin lectura de audio':'No audio reading';
        await page.locator('#reload').click();
        await wait('codec',want);
        await page.waitForFunction(()=>!/…/.test(document.getElementById('time').textContent),null,{timeout:1500});
        for(const key of ['dts51','dts71','atmos']) {
          await page.locator('#'+key).click();
          await fit('advice '+language+' '+key);
        }
      }
      await act('');
      await wait('codec','PCM');
      await wait('state',language==='es'?'Captura':'Snapshot');
      await fit('compact '+language);
      audio={...pcm,source:{codec:'Dolby Digital Plus',immersive:'Dolby Atmos',sampleRate:48000}};
      await act('');
      await wait('codec','Dolby Digital Plus · Dolby Atmos');
      await fit('compact Atmos '+language);
      await press('Enter Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'compare');
      await press('Enter');
      assert.equal(await page.locator('#comparison').isVisible(),true);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS  '+fits+' layout checks, '+snapshots+' captures, navigation, 461 Back, no overlapping reads, hidden startup, delayed requests, offline and unknown input, text safety, session reset');
  console.log('Only declared GETs were requested from the simulated TV. All API calls mocked.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser) await browser.close();});
