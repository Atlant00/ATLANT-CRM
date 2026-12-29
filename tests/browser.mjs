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
 const next=()=>p.locator('dialog .next').click();
 const save=async()=>{while(await p.locator('dialog .next').isVisible())await next();await p.locator('.save').click();await p.locator('dialog').waitFor({state:'hidden'})};
 const shot=async label=>{
  if(!mobile)return;
  await wait(500);
  const bytes=await p.screenshot({type:'jpeg',quality:68});
  for(const s of bytes.toString('base64').match(/.{1,3500}/g))console.log('PREVIEW_'+label+' '+s);
 };
 const has=s=>p.getByText(s,{exact:false}).filter({visible:true}).first().waitFor();
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 try{
     await checkCloudRestore(browser,root)

  await p.goto('http://127.0.0.1:8765/ATLANT-CRM/');

  await has('Здесь будет история');await fits();
  console.log(engine.name(),'boot');
  await p.waitForFunction(()=>document.querySelector('.streak-pill atlant-streak')?.textContent==='1');
  assert.equal(await p.locator('.hero .meter').count(),0);
  await shot('home');
  await has('Статистика');
  assert.equal(await p.locator('.streak-pill svg').count(),1);
  assert.equal(await p.locator('.plot').getAttribute('aria-valuemax'),'7');
  if(mobile){
    for(const width of [320,360,375,390,430]){
      await p.setViewportSize({width,height:844});await fits();
      assert.ok(await p.evaluate(()=>document.querySelector('.brand').getBoundingClientRect().right<=document.querySelector('.quick-profile').getBoundingClientRect().left && document.querySelector('.streak-pill atlant-streak').getBoundingClientRect().right+6<=document.querySelector('#account').getBoundingClientRect().left));
    }
    await p.setViewportSize({width:390,height:844});
  }
  const box=await p.locator('nav').boundingBox();
  await p.mouse.move(box.x+box.width*.15,box.y+30);await p.mouse.down();
  await p.mouse.move(box.x+box.width*.68,box.y+30,{steps:10});await p.mouse.up();
  await p.locator('.seg').waitFor();await tab(0);
  assert.equal(await p.locator('#view>.screen:not([inert])').count(),1);
  assert.equal(await p.locator('#view>.screen[inert]').count(),1);
  assert.ok(await p.evaluate(()=>document.querySelector('.screen[inert]').getBoundingClientRect().height===0));
  assert.equal(await p.locator('nav [aria-current=page]').getAttribute('data-id'),'0');
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
  await click('task');assert.equal(await p.locator('form [name=title]').isVisible(),false);
  await p.locator('[name=due]').waitFor();await shot('task');
  const taskVisible=await p.evaluate(()=>{
    const dialog=document.querySelector('dialog'),r=dialog.getBoundingClientRect()
    const hit=document.elementFromPoint(innerWidth/2,innerHeight/2)
    return {visible:dialog.contains(hit)&&Number(getComputedStyle(dialog).opacity)===1,top:r.top,height:r.height,scroll:scrollY}
  })
  console.log('Task hit test',JSON.stringify(taskVisible));assert.ok(taskVisible.visible)
  assert.ok(taskVisible.top>=0&&taskVisible.top+taskVisible.height<=p.viewportSize().height+1);
  await fill('due','2027-02-01');
  assert.match(await p.locator('.picker-face').first().textContent(),/2027/);
  assert.ok(await p.evaluate(()=>[...document.querySelectorAll('dialog .control')].filter(el=>el.offsetWidth).every(el=>el.offsetHeight===43 && el.clientWidth===document.querySelector('dialog .body').clientWidth)));
  await p.locator('form [name=client]').waitFor();
  const start=await p.locator('dialog').boundingBox();
  assert.ok(Math.abs(start.y+start.height/2-p.viewportSize().height/2)<2);
  await next();await fill('title','Тест задачи');
  const end=await p.locator('dialog').boundingBox();
  assert.ok(Math.abs(start.y-end.y)<1&&start.height===end.height);await click('close');
  await click('goal');await fill('target','50000');await p.setViewportSize({width:360,height:390});await wait(300);
  const bounds=await p.locator('dialog').boundingBox();
  assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=360.5&&bounds.y+bounds.height<=391);
  await shot('goal');
  if(mobile){
    await p.setViewportSize({width:390,height:844});
    await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{value:365,configurable:true});visualViewport.dispatchEvent(new Event('resize'))});
    await wait(200);
    const kb=await p.locator('dialog').boundingBox();
    assert.ok(kb.y>=0&&kb.y+kb.height<=366);
    await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))});
  }
  await click('close');await p.setViewportSize(mobile?{width:390,height:844}:{width:1366,height:850});
  await p.evaluate(()=>localStorage.setItem('atlant_crm_v3_leads',JSON.stringify([{name:'Перенос',price:100,status:'process',nextContact:'2026-12-12'}])));
  await p.reload();await has('Связаться');await click('toggle');await has('План свободен');
  await tab(1);await p.locator('#results-1').getByText('Перенос',{exact:true}).waitFor();await click('client','#action');assert.equal(await p.locator('[name=phone]').isVisible(),false);await next();await fill('name','Студия <North>');await fill('phone','12345');await shot('client');
  await p.locator('.step-controls button').first().click();
  assert.equal(await p.inputValue('input[name=name]'),'Студия <North>');await save();
  await p.locator('#search-1').fill('12345');await click('detail');await click('contact');await next();await fill('text','Встреча в среду');await save();
  await click('detail');await has('Встреча в среду');await click('newDeal');await p.locator('form [name=client]').waitFor();
  await p.selectOption('form [name=stage]','won');await next();
  await p.locator('form [name=paid]').waitFor();await next();
  await fill('title','Аудит');await fill('amount','12500,50');await save();
  await tab(0);assert.equal(await p.locator('.history .line').count(),3);await click('expand');assert.ok(await p.locator('.history .line').count()>3);await click('expand');
  assert.ok((await p.locator('.hero strong').textContent()).replace(/\s/g,'').includes('12,500.50'));
  assert.match((await p.locator('#chart-value').textContent()).replace(/\s/g,''),/12,500\.50/);
  await p.locator('.plot').press('Home');assert.equal(await p.locator('.plot').getAttribute('aria-valuenow'),'1');
  await p.locator('.plot').press('Escape');await shot('chart');
  await p.locator('[data-act=metric][data-id=orders]').click();
  assert.equal(await p.locator('#chart-value').textContent(),'2');
  await p.locator('[data-act=period][data-id="30"]').click();
  assert.equal(await p.locator('.plot rect').count(),30);
  await p.locator('[data-act=period][data-id="12"]').click();
  assert.equal(await p.locator('.plot rect').count(),12);
  await click('report');await has('Средний чек');assert.equal(await p.locator('dialog .breakdown').count(),6);
  await shot('report');await click('close');
  await click('goal');await fill('target','25000');await save();await has('50%');
  await tab(2);await fits();await click('list');await p.locator('#results-2').getByText('Аудит',{exact:true}).waitFor();await tab(1);
  assert.equal(await p.inputValue('#search-1'),'12345');
  await tab(2);
  assert.equal(await p.inputValue('#search-2'),'');
  await click('filter');await p.selectOption('[name=mode]','won');await save();
  assert.equal(await p.locator('#results-2 .item').count(),1);
  await click('deal','#results-2');await click('archive');await has('Ничего не найдено');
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
  await tab(3);assert.equal(await p.locator('[data-act=bulk],[data-act=csv]').count(),0);
  await click('import');await p.setInputFiles('[name=json]',{name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{name:'Другой',price:130.15}]))});await p.locator('.save').click();await has('Проверка импорта');await save();
  await tab(1);await has('Другой');
  // Match requests before the browser's network stack or service worker can see them.
  function mockIdentity(){
    const real=window.fetch;
    window.fetch=async (input,opts={})=>{
      const url=new URL(typeof input==='string'?input:input.url,location.href);
      if(!url.hostname.endsWith('.supabase.co'))return real(input,opts);
      const response=body=>new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
      if(url.pathname.endsWith('/token'))return response({access_token:'test',expires_at:4102444800,user:{id:'aaaaaaaa-0000-0000-0000-000000000001',email:'demo@example.org'}});
      if(url.pathname.endsWith('/atlant_numbers'))return response([{number:42}]);
      if(url.pathname.endsWith('/crm_state')){
        if(opts.method==='POST'||opts.method==='PATCH'){
          sessionStorage.setItem('test-cloud',opts.body);
          if(opts.method==='POST')await new Promise(res=>{window.finishUpload=res});
        }
        const snapshot=sessionStorage.getItem('test-cloud');
        return response(snapshot?[JSON.parse(snapshot)]:[]);
      }
      return response([]);
    };
  }
  await p.addInitScript(mockIdentity);await p.evaluate(mockIdentity);
  await tab(3);await click('login');await shot('login');await fill('email','demo@example.org');await fill('password','test-session');
  await p.locator('.save').click();await has('Здесь будет история');await tab(3);await has('ID:000042 · demo@example.org');await has('Синхронизировано');
  if(mobile){
    for(const width of [320,375,390]){
      await p.setViewportSize({width,height:844});await fits();
      assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('[data-act=sync] :is(span,small)')).every(el=>el.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))+1)));
    }
  }
  await shot('profile');
  assert.equal(await p.evaluate(async()=>{
    const cloud=await import('./src/cloud.js');
    return [cloud.cachedNumber('aaaaaaaa-0000-0000-0000-000000000001'),cloud.cachedNumber('another-user')].join('|');
  }),'ID:000042|');
  await click('localImport');await has('Проверка импорта');await save();
  await p.waitForFunction(()=>JSON.parse(sessionStorage.getItem('test-cloud')||'null')?.payload.clients.length===3);
  // A slow upload cannot block local editing or mark a concurrent edit as sent.
  await p.waitForFunction(()=>typeof window.finishUpload==='function');
  await click('goal');await fill('target','32000');await save();
  const localTarget=await p.evaluate(async()=>{
    const store=await import('./src/store.js');
    return (await store.read('aaaaaaaa-0000-0000-0000-000000000001')).data.prefs.target;
  });
  assert.equal(localTarget,3200000);
  await p.evaluate(()=>window.finishUpload());
  await p.waitForFunction(()=>{
    const row=JSON.parse(sessionStorage.getItem('test-cloud'));
    return row.revision===2&&row.payload.prefs.target===3200000;
  });
  console.log('Concurrent edit during pending upload OK');
  await click('logout');await p.locator('.save').click();
  await has('Последние действия');await tab(1);await has('Другой');
  assert.deepEqual(errors,[]);console.log(engine.name(),'offline and persistence OK');
 }catch(e){console.log((await p.locator('body').innerText()).slice(0,1200));throw e}
 finally{if(server)await stop(server);await browser.close()}
}

// Fresh browser profile with no app data. Only the ID session survives on the mock server.
async function checkCloudRestore(browser,base){
 const ctx=await browser.newContext({serviceWorkers:'block'})
 try{
   const page=await ctx.newPage()
   const id='00000000-0000-4000-8000-000000000057'
   const taskId='00000000-0000-4000-8000-000000000058'
   const {blank}=await import('../src/model.js')
   const payload=blank();payload.prefs.name='Restored'
   let refreshes=0,unexpectedWrites=0
   await page.addInitScript(({id,key})=>{
     const user={id,email:'restore@example.invalid'}
     localStorage.setItem('atlant-id-auth-v2',JSON.stringify({user,expires_at:1,access_token:'expired',refresh_token:'mock-refresh'}))
     localStorage.setItem(key,JSON.stringify({user,linked:true,access_token:'expired'}))
   },{id,key:'atlant-crm:session-v1'})
   await page.route('https://*.supabase.co/**',async route=>{
     const req=route.request(),path=new URL(req.url()).pathname
     const send=json=>route.fulfill({json,headers:{'access-control-allow-origin':'*'}})
     if(path==='/auth/v1/token'){
       refreshes++
       return send({user:{id},access_token:'fresh',refresh_token:'rotated',expires_at:4000000000})
     }
     if(path==='/rest/v1/crm_state'){
       if(req.headers().authorization!=='Bearer fresh')return route.abort()
       if(req.method()!=='GET')unexpectedWrites++
       return send([{revision:7,payload}])
     }
     if(path==='/rest/v1/rpc/save_workout')unexpectedWrites++
     return send([])
   })
   const reading=page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/crm_state',{timeout:12000})
   await Promise.all([reading,page.goto(base)])
   await page.waitForFunction(async ({id,taskId})=>{
     const store=await import('./src/store.js')
     const s=await store.read(id)
     return s?.rev===7&&s.data.prefs.name==='Restored'
   },{id,taskId},{timeout:12000,polling:200})
   assert.equal(refreshes,1)
   assert.equal(unexpectedWrites,0)
   console.log(browser.browserType().name(),'fresh storage, session rotation and cloud restore OK')
 }finally{await ctx.close()}
}
