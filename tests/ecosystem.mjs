import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';
const server=spawn('python3',['-m','http.server','8766','--bind','127.0.0.1','-d',process.env.RUNNER_TEMP+'/public'],{stdio:'ignore'});
const browser=await chromium.launch();
const ctx=await browser.newContext({viewport:{width:375,height:812},timezoneId:'Europe/Moscow',reducedMotion:'reduce'});
const p=await ctx.newPage();
p.setDefaultTimeout(12500);
const errors=[];
p.on('pageerror',err=>{errors.push(err.message);console.log('Page error',err.message)});
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
await p.addInitScript(()=>{
  const now=new Date();
  const day=n=>{const d=new Date(now);d.setDate(d.getDate()-n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  if(!localStorage.getItem('atlant:activity:1:guest'))localStorage.setItem('atlant:activity:1:guest',JSON.stringify({days:[day(1),day(2),day(4)],pending:[]}));
});
try{
 for(const name of ['ATLANT-CRM','ATLANT-Tasks','ATLANT-Finance','ATLANT-Workout','Atlant-ID']){
   await p.goto('http://127.0.0.1:8766/'+name+'/',{waitUntil:'domcontentloaded'});
   if(name==='Atlant-ID'){
      await p.locator('.atl-auth-card').waitFor();
      console.log('ATLANT ID auth card ready');continue;
   }
   await p.locator('nav button').last().click();
   await p.locator('atlant-streak').last().waitFor();
   const badge=p.locator('atlant-streak').last();
   assert.equal(await badge.textContent(),'3');
   assert.equal(await badge.locator('svg').count(),1);
   assert.match(await badge.getAttribute('aria-label'),/3 дня подряд/);
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('atlant:activity:1:guest')).days.length),4);
   console.log(name,'shared three-day streak OK');
 }
 assert.deepEqual(errors,[]);
}catch(e){console.log((await p.locator('body').innerText()).slice(0,600));throw e}
finally{server.kill();await browser.close()}
