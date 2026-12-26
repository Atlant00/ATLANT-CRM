import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
const root='http://127.0.0.1:8765/ATLANT-CRM/';
async function serve(){
  const proc=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','-d',process.env.RUNNER_TEMP+'/public'],{stdio:'ignore'});
  for(let i=0;i<60;i++){
    try{if((await fetch(root)).ok)return proc}catch{}
    await wait(100);
  }
  proc.kill();throw Error('Local test server did not start');
}
async function stop(proc){
  const done=once(proc,'exit');proc.kill();await done;
  await assert.rejects(fetch(root));
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 const mobile=engine===webkit;
 let server=await serve();
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:850},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',timezoneId:'Europe/Moscow'});
 const p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(7500);
 p.on('pageerror',err=>{errors.push(err.message);console.log('PAGE ERROR',err.message)});
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 const click=(a,root='')=>p.locator(root+' [data-act="'+a+'"]').first().click();
 const tab=n=>p.locator('nav button').nth(n).click();
 const fill=(k,s)=>p.locator('form [name="'+k+'"]').fill(s);
 const save=async()=>{await p.locator('.save').click();await p.locator('dialog').waitFor({state:'hidden'})};
 const has=s=>p.getByText(s,{exact:false}).first().waitFor();
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 try{
  await p.goto('http://127.0.0.1:8765/ATLANT-CRM/');

  await has('Здесь будет история');await fits();
  console.log(engine.name(),'boot');
  await p.evaluate(()=>localStorage.setItem('atlant_crm_v3_leads',JSON.stringify([{name:'Перенос',price:100,status:'process',nextContact:'2026-12-12'}])));
  await p.reload();await has('Связаться');await click('toggle');await has('План свободен');
  await tab(1);await has('Перенос');await click('client','#action');await fill('name','Студия <North>');await fill('phone','12345');await save();
  await p.locator('#search').fill('12345');await click('detail');await click('contact');await fill('text','Встреча в среду');await save();
  await click('detail');await has('Встреча в среду');await click('newDeal');await fill('title','Аудит');await fill('amount','12500,50');
  await p.selectOption('form [name=stage]','won');await save();
  await tab(0);assert.ok((await p.locator('.hero strong').textContent()).replace(/\s/g,'').includes('12500,5'));
  await click('goal');await fill('target','25000');await save();await has('50%');
  await tab(2);await fits();await click('list');await has('Аудит');await click('filter');await p.selectOption('[name=mode]','won');await save();
  assert.equal(await p.locator('#results .item').count(),1);
  await click('deal','#results');await click('archive');await has('Ничего не найдено');
  await tab(3);await fits();await click('import');await p.setInputFiles('[name=json]',{name:'test.json',mimeType:'application/json',buffer:Buffer.from('[null]')});await p.locator('.save').click();await has('Проверьте формат');await click('close');
  await click('motion');await has('Вкл');
  console.log(engine.name(),'CRUD and bad import OK');
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await stop(server);server=null;
  if(!mobile)await ctx.setOffline(true);
  console.log('Origin stopped for',engine.name());
  await p.goto(root+'index.html?restart=1');await has('Последние действия');await tab(1);await has('Студия <North>');await fits();
  assert.ok(await p.evaluate(()=>localStorage.getItem('atlant_crm_v3_leads').includes('Перенос')));
  server=await serve();if(!mobile)await ctx.setOffline(false);
  await tab(3);await click('bulk');await fill('lines','Другой | 321 | Город | | 130,15');await p.locator('.save').click();await has('Проверка импорта');await save();
  await tab(1);await has('Другой');
  // Match requests before the browser's network stack or service worker can see them.
  function mockIdentity(){
    const real=window.fetch;
    window.fetch=async (input,opts={})=>{
      const url=new URL(typeof input==='string'?input:input.url,location.href);
      if(!url.hostname.endsWith('.supabase.co'))return real(input,opts);
      const response=body=>new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
      if(url.pathname.endsWith('/token'))return response({access_token:'test',expires_at:4102444800,user:{id:'aaaaaaaa-0000-0000-0000-000000000001',email:'demo@example.org'}});
      if(url.pathname.endsWith('/crm_state')){
        if(opts.method==='POST'||opts.method==='PATCH')sessionStorage.setItem('test-cloud',opts.body);
        const snapshot=sessionStorage.getItem('test-cloud');
        return response(snapshot?[JSON.parse(snapshot)]:[]);
      }
      return response([]);
    };
  }
  await p.addInitScript(mockIdentity);await p.evaluate(mockIdentity);
  await tab(3);await click('login');await fill('email','demo@example.org');await fill('password','test-session');
  await p.locator('.save').click();await has('Здесь будет история');await tab(3);await has('ATL-AAAAAA');await has('Синхронизировано');
  await click('localImport');await has('Проверка импорта');await save();
  await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem('test-cloud')||'null')?.payload.clients.length===3);
  await click('logout');await p.locator('.save').click();
  await has('Последние действия');await tab(1);await has('Другой');
  assert.deepEqual(errors,[]);console.log(engine.name(),'offline and persistence OK');
 }catch(e){console.log((await p.locator('body').innerText()).slice(0,1200));throw e}
 finally{if(server)await stop(server);await browser.close()}
}
