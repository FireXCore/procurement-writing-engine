import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const entry=fileURLToPath(new URL('../src/cli/pwe.mjs',import.meta.url));
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const run=(args,input)=>spawnSync(process.execPath,[entry,...args],{input,encoding:'utf8',timeout:10000,maxBuffer:1024*1024});
const document={snapshotId:'fixture',text:'ABC999 150#',regions:[{start:0,end:11,kind:'protected'}]};
test('CLI version and help are available without optional providers',()=>{
  assert.equal(pkg.bin.pwe,'src/cli/pwe.mjs');
  const v=run(['--version']);assert.equal(v.status,0);assert.equal(v.stdout.trim(),pkg.version);
  const h=run(['--help']);assert.equal(h.status,0);assert.match(h.stdout,/Review only/);
});
test('CLI rejects unknown flags, duplicate flags and unsupported output formats',()=>{
  for(const args of [[],['review'],['review','-','--apply'],['review','-','--dictionary','--dictionary'],['review','-','--format','html']]){
    const r=run(args);assert.equal(r.status,64,args.join(' '));assert.equal(r.stdout,'');
  }
});
test('CLI fails closed for invalid, incomplete or malformed documents',()=>{
  for(const data of ['not json',JSON.stringify({...document,regions:[]}),JSON.stringify({...document,regions:[{start:0,end:3,kind:'prose',language:'en'}]}),Buffer.from([0xff])]){
    const r=run(['review','-'],data);assert.equal(r.status,65);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/ABC999/);
  }
});
test('CLI bounds input before parsing',()=>{
  const r=run(['review','-'],' '.repeat(256*1024+1));assert.equal(r.status,65);assert.equal(r.stdout,'');
});
test('CLI preserves protected-only documents and supports UTF-8 BOM',()=>{
  const r=run(['review','-','--format','json'],'\uFEFF'+JSON.stringify(document));
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout),{snapshotId:'fixture',status:'complete',findings:[],diagnostics:[],apply:false});
});
test('CLI accepts regular files without mutation and refuses directories',()=>{
  const dir=mkdtempSync(join(tmpdir(),'pwe-cli-'));
  try{
    const path=join(dir,'document.json'),original=JSON.stringify(document);
    writeFileSync(path,original,'utf8');
    const r=run(['review',path]);assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).apply,false);
    assert.equal(readFileSync(path,'utf8'),original);
    assert.equal(run(['review',dir]).status,65);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('CLI provider diagnostics do not initialize providers or read documents',()=>{
  const r=run(['providers']);assert.equal(r.status,0);const result=JSON.parse(r.stdout);
  assert.equal(result.scope,'module-resolution-only');assert.equal(result.apply,false);
  assert.deepEqual(result.providers.map(p=>p.id),['harper','virastar','textlint','lilak']);
  const d=run(['doctor']);assert.equal(d.status,JSON.parse(d.stdout).ready?0:69);
});
