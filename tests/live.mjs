import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const base='https://atlant00.github.io/ATLANT-CRM/';
const client=readFileSync('src/cloud.js','utf8');
const apikey=client.match(/const apikey='(sb_publishable_[^']+)'/)[1];
const url=client.match(/const url='([^']+)'/)[1];
const auth=await fetch(url+'/auth/v1/settings',{headers:{apikey},signal:AbortSignal.timeout(10000)});
if(!auth.ok)throw Error('ATLANT ID settings HTTP '+auth.status);
const settings=await auth.json();
if(!settings.external?.email)throw Error('Email login is unavailable');
console.log('ATLANT ID email provider available');
if(process.env.GITHUB_REF_NAME==='main'){
  const paths=JSON.parse(readFileSync('sw.js','utf8').match(/const assets=(\[[^;]+\]);/)[1]);
  const pending=new Set(['','sw.js',...paths]);
  for(let n=0;n<36&&pending.size;n++){
    await Promise.all([...pending].map(async path=>{
      try{
        const res=await fetch(base+path+'?release='+process.env.GITHUB_SHA+'&attempt='+n,{signal:AbortSignal.timeout(10000)});
        if(res.ok&&readFileSync(path||'index.html').equals(Buffer.from(await res.arrayBuffer())))pending.delete(path);
      }catch{}
    }));
    if(pending.size)await wait(10000);
  }
  if(pending.size)throw Error('Pages did not serve current release for '+[...pending].join(', '));
  console.log('Verified Pages root and all shell assets',base);
}
