'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const file = require('node:url').pathToFileURL(require('node:path').resolve('build/app/index.html')).href;
let browser;
async function test() {
  browser = await chromium.launch();
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.route('**/*',r=>{
    if(r.request().url()===file) return r.continue();
    errors.push(r.request().url());
    return r.abort();
  });
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:00:02Z'));
  await page.addInitScript(()=>{
    const x=window.sim={seen:[],closed:0,aborted:0,hidden:false,opts:{seconds:'8'},block:false,failed:false};
    Object.defineProperty(document,'hidden',{get:()=>x.hidden});
    Object.defineProperty(document,'webkitHidden',{get:()=>x.hidden});
    window.PalmSystem={launchParams:'{'};
    window.close=()=>{x.closed++;};
    window.XMLHttpRequest=class Request {
      open(method,url) {this.url=url;this.method=method;}
      send(){
        const settings=this.url.includes('/settings?'), sound=this.url.endsWith('/now');
        x.seen.push([this.method, this.url, this.timeout, Date.now()]);
        this.status=0;
        if (x.block && !settings) {
          this.task=setTimeout(()=>{this.task=0; if(this.ontimeout)this.ontimeout();},this.timeout);
          return;
        }
        this.status=x.failed && sound?503:200;
        this.responseText=JSON.stringify(settings?{ok:true,values:x.opts}:sound?{ok:true,source:{codec:'PCM',channels:2}}:{ok:true,signal:{input:'TV'}});
        this.onload();
      }
      abort(){x.aborted++; clearTimeout(this.task);}
    };
  });
  await page.goto(file);
  const change=options=>page.evaluate(o=>Object.assign(window.sim,o),options);
  const state=()=>page.evaluate(()=>({
    closed:sim.closed,hidden:document.getElementById('card').hidden,
    audio:sim.seen.filter(e=>e[1].endsWith('/now')).length,
    requests:sim.seen.length,aborted:sim.aborted,caption:document.getElementById('state').textContent,
    values:sim.seen
  }));
  const tick=n=>page.clock.runFor(n);
  const start=a=>page.evaluate(action=>window.dispatchEvent(new CustomEvent('webOSRelaunch',{detail:{action}})),a);
  const key=code=>page.evaluate(keyCode=>document.dispatchEvent(new KeyboardEvent('keydown',{keyCode,bubbles:true})),code);
  assert.equal((await state()).audio,1);
  await tick(4999);
  assert.equal((await state()).audio,1);
  await tick(1);
  assert.equal((await state()).audio,2);
  await tick(2999);
  assert.equal((await state()).closed,0);
  await tick(1);
  assert.equal((await state()).closed,1);
  await tick(40000);
  assert.equal((await state()).audio,2);
  await change({opts:{refresh:false}});
  await start('not-supported');
  await tick(14999);
  assert.equal((await state()).closed,1);
  assert.equal((await state()).audio,3);
  await tick(1);
  assert.equal((await state()).closed,2);
  await change({opts:{seconds:'30',refresh:false}});
  await start('');
  await tick(29000);
  await key(13);
  await tick(59000);
  assert.equal((await state()).closed,2);
  const prev=(await state()).audio;
  await key(40);
  await key(13);
  assert.equal((await state()).audio,prev+1);
  await tick(59999);
  assert.equal((await state()).closed,2);
  await tick(1);
  assert.equal((await state()).closed,3);
  await start('');
  await tick(30000);
  assert.equal((await state()).closed,4);
  const before=(await state()).requests;
  await change({hidden:true});
  await start('signal');
  await tick(6000);
  assert.equal((await state()).closed,5);
  assert.equal(await page.locator('#opening').isVisible(),false);
  assert.equal((await state()).requests,before);
  await change({hidden:false,block:true,opts:{refresh:true}});
  await start('tracks');
  await tick(3499);
  const busy=(await state()).audio;
  await tick(1);
  assert.equal((await state()).caption,'Offline');
  await tick(7999);
  assert.equal((await state()).audio,busy);
  await change({block:false,failed:true});
  await tick(1);
  assert.equal((await state()).audio,busy+1);
  await tick(14999);
  assert.equal((await state()).audio,busy+1);
  await change({failed:false});
  await tick(1);
  assert.equal((await state()).caption,'Live');
  await change({block:true});
  await tick(5000);
  await page.evaluate(()=>{sim.hidden=true;document.dispatchEvent(new Event('visibilitychange'));});
  const end=await state();
  assert.equal(end.aborted,2);
  assert.equal(end.closed,6);
  assert.equal(end.hidden,true);
  await tick(90000);
  assert.deepEqual(await state(),end);
  assert.ok(end.values.every(([method,url,timeout])=>method==='GET'&&url.startsWith('http://localhost:8080/api/')&&timeout>0&&timeout<=3500));
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>{window.PalmSystem.identifier='com.tvweb.addon.audio-companion-tv';document.hasFocus=()=>true;});
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('webOSRelaunch',{detail:{sourceChange:{hdmi:1}}})));
  await tick(6000);
  assert.equal((await state()).requests,end.requests);
  await start('signal');
  await tick(400);
  assert.equal((await state()).hidden,false);
  assert.equal((await state()).audio,end.audio+1);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  const blurred=await state();
  assert.equal(blurred.hidden,true);
  await tick(60000);
  assert.deepEqual(await state(),blurred);
  console.log('PASS  simulated 8, 15 and 30 s deadlines, 60 s details idle, manual refresh, 5 s polling, hidden start, timeouts, retry backoff, recovery, cancellation and silence after close.');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();});
