'use strict';
// Read an IPK with a local checkout of Glasshouse. No install or TV connection.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const meta = require('../app/appinfo.json'), config=require('../app/addon.json');
const id = meta.id.slice('com.tvweb.addon.'.length);
const file = path.resolve('dist',meta.id+'_'+meta.version+'_all.ipk');
async function verify(root) {
  const installer = require(path.resolve(root,'server/lib/installer.js'));
  const addons = require(path.resolve(root,'server/lib/addons.js'));
  const ipk = await new Promise((ok,fail)=>installer.inspectIpk(file,{addon:true},(e,r)=>e?fail(new Error(e)):ok(r)));
  const result=addons.checkPackage(ipk,id);
  assert.ok(result.manifest, result.error);
  const m = result.manifest;
  assert.equal(ipk.version,meta.version);
  assert.deepEqual(m.actions.map(x=>x.id),config.actions.map(a=>a.id));
  assert.deepEqual(m.settings.map(x=>x.key),config.settings.map(x=>x.key));
  assert.equal(m.api,config.api);
  assert.deepEqual(m.permissions||[],config.permissions||[]);
  assert.equal(ipk.services.length+ipk.machines.length,0);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'companion-fixture-'));
  const calls = [], fixtures = [];
  function record(key,manifest) {
    const d=path.join(dir,'addons',key);
    fs.mkdirSync(d,{recursive:true});
    fs.writeFileSync(path.join(d,'meta.json'),JSON.stringify({id:key,manifest}));
    fixtures.push(d);
  }
  try {
    addons.init({stateDir:dir,luna:(uri,params,done)=>{calls.push({uri,params});done({returnValue:true});}});
    record(id,m);
    const values=addons.values(id);
    for (const setting of config.settings) assert.equal(values[setting.key],setting.default);
    if (typeof addons.sourceChanged==='function') {
      // A consenting control add-on must get launches. This overlay must not.
      record('fixture-notify',{api:4,permissions:['sourceChanges'],actions:[],settings:[]});
      for(const p of [1,3,4]) addons.sourceChanged('com.webos.app.hdmi'+p,p);
      assert.equal(calls.length,3);
      for(const c of calls){
        assert.equal(c.uri,'com.webos.applicationManager/launch');
        assert.equal(c.params.id,'com.tvweb.addon.fixture-notify');
        assert.equal(c.params.preload,'full');
      }
    }
    console.log('PASS  '+root+' (API '+addons.API_LEVEL+'), IPK inspection, settings, permissions'+(calls.length?', 3 control preloads and no companion launches':''));
  } finally {
    for(const d of fixtures) {fs.unlinkSync(path.join(d,'meta.json'));fs.rmdirSync(d);}
    fs.rmdirSync(path.join(dir,'addons'));
    fs.rmdirSync(dir);
  }
}
(async()=>{
  const roots=process.argv.slice(2);
  assert.ok(roots.length,'Pass one or more paths to local Glasshouse checkouts.');
  for(const root of roots) await verify(root);
})().catch(e=>{console.error(e);process.exitCode=1;});
