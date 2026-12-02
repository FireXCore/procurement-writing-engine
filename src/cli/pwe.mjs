#!/usr/bin/env node
import {open,readFile,stat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {validateDocument} from '../regions.mjs';
import {createLocalReviewProfile,prepareLilakDictionary} from '../local-review-profile.mjs';

const MAX_INPUT=256*1024;
const HELP='Usage: pwe --help | --version | doctor | providers\n       pwe review <document.json|-> [--format json] [--dictionary] [--no-policies]\nReview only. An explicit, complete UTF-16 region map is required.\nUse - for UTF-8 JSON on stdin. No automatic language or protection inference.\nOutput: JSON on stdout; diagnostics on stderr.\nExit: 0 clean, 1 findings, 2 incomplete, 64 usage, 65 input, 69 provider unavailable, 70 internal error.';
const modules=Object.freeze({
  harper:['harper.js','harper.js/binaryInlined'],
  virastar:['virastar'],
  textlint:['@textlint/kernel','@textlint/textlint-plugin-text'],
  lilak:['dictionary-fa']
});
const json=value=>process.stdout.write(JSON.stringify(value)+'\n');
const error=(message,code)=>{process.stderr.write('pwe: '+message+'\n');return code;};
function resolvable(id){try{import.meta.resolve(id);return true;}catch{return false;}}
function providerStatus(){
  return Object.entries(modules).map(([id,dependencies])=>({
    id,dependencies,available:dependencies.every(resolvable),optional:id==='lilak'
  }));
}
function options(args){
  if(args.length<1||!args[0]||(args[0].startsWith('-')&&args[0]!=='-'))return null;
  const config={path:args[0],dictionary:false,policies:true};
  const seen=new Set();
  for(let i=1;i<args.length;i++){
    const flag=args[i];
    if(seen.has(flag))return null;
    seen.add(flag);
    if(flag==='--dictionary')config.dictionary=true;
    else if(flag==='--no-policies')config.policies=false;
    else if(flag==='--format'&&args[++i]==='json')continue;
    else return null;
  }
  return config;
}
async function input(path){
  let bytes;
  if(path==='-'){
    const chunks=[];let total=0;
    for await(const chunk of process.stdin){
      total+=chunk.length;
      if(total>MAX_INPUT)throw Error('input limit');
      chunks.push(chunk);
    }
    bytes=Buffer.concat(chunks,total);
  }else{
    if(!(await stat(path)).isFile())throw Error('not a regular file');
    const handle=await open(path,constants.O_RDONLY|(constants.O_NONBLOCK??0));
    try{
      const meta=await handle.stat();
      if(!meta.isFile()||meta.size>MAX_INPUT)throw Error('input limit');
      const buffer=Buffer.alloc(MAX_INPUT+1);let offset=0;
      while(offset<buffer.length){
        const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,null);
        if(!bytesRead)break;
        offset+=bytesRead;
      }
      if(offset>MAX_INPUT)throw Error('input limit');
      bytes=buffer.subarray(0,offset);
    }finally{await handle.close();}
  }
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!validateDocument(doc))throw Error('invalid document');
  return doc;
}
async function review(config){
  let doc;
  try{doc=await input(config.path);}catch{return error('Expected bounded UTF-8 JSON with a valid complete region map.',65);}
  const languages=[...new Set(doc.regions.filter(r=>r.kind==='prose').map(r=>r.language))];
  if(config.dictionary&&!languages.includes('fa'))return error('--dictionary requires a Persian prose region.',64);
  if(!languages.length){
    json({snapshotId:doc.snapshotId,status:'complete',findings:[],diagnostics:[],apply:false});
    return 0;
  }
  let profile;
  try{
    const opts={languages,policies:config.policies};
    if(languages.includes('en'))opts.harperBinary=(await import('harper.js/binaryInlined')).binaryInlined;
    if(config.dictionary){
      const dictionary=(await import('dictionary-fa')).default;
      opts.persianDictionary=prepareLilakDictionary(dictionary.dic.toString('utf8'),dictionary.aff.toString('utf8'));
    }
    profile=await createLocalReviewProfile(opts);
  }catch{return error('Local provider initialization failed. Run pwe doctor and install the documented pinned packages.',69);}
  let report;
  try{report=await profile.analyze(doc);}finally{await profile.dispose();}
  json(report);
  return report.status==='complete'?(report.findings.length?1:0):2;
}
async function main(args){
  if(args.length===1&&args[0]==='--help'){process.stdout.write(HELP+'\n');return 0;}
  if(args.length===1&&args[0]==='--version'){
    const pkg=JSON.parse(await readFile(new URL('../../package.json',import.meta.url),'utf8'));
    process.stdout.write(pkg.version+'\n');return 0;
  }
  if(args.length===1&&['doctor','providers'].includes(args[0])){
    const providers=providerStatus();
    const ready=providers.filter(p=>!p.optional).every(p=>p.available);
    json({ready,providers,scope:'module-resolution-only',apply:false});
    return args[0]==='doctor'&&!ready?69:0;
  }
  if(args[0]==='review'){
    const config=options(args.slice(1));
    if(config)return review(config);
  }
  return error('Invalid arguments. Run pwe --help.',64);
}
try{process.exitCode=await main(process.argv.slice(2));}
catch{process.exitCode=error('Unexpected CLI failure.',70);}
