import {chromium,webkit} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
const server=spawn('python3',['-m','http.server','8768','--bind','127.0.0.1','-d',process.env.RUNNER_TEMP+'/public'],{stdio:'ignore'});
const url='http://127.0.0.1:8768/ATLANT-CRM/';
try{
 await wait(300);
 for(const engine of [webkit,chromium]){
  const browser=await engine.launch({headless:true});
  try{
   await checkCloudRestore(browser,url);
   const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:3,timezoneId:'Europe/Moscow',locale:'ru-RU'});
   p.setDefaultTimeout(7500);
   const errors=[];
   p.on('pageerror',err=>errors.push(err.message));
   await p.goto(url);await p.locator('.plot').waitFor();
   await p.evaluate(async()=>{
    const {day,blank}=await import('./src/model.js');
    const {write}=await import('./src/store.js');
    const db=blank(),now=new Date();
    const counts=[2,5,3,7,5,9,7];
    for(let i=0;i<600;i++){
      const client='c'+i,created=Date.now()-i*86400000;
      db.clients.push({id:client,name:'Студия '+i,phone:'12345',email:'',links:'',address:'',fileUrl:'',notes:'',archived:false,created});
      const stage=i<7?'won':['work','talk','new','hold','lost'][i%5];
      db.deals.push({id:'d'+i,stage,amount:(counts[i]||2)*100000,paid:stage==='won'?day(new Date(now.getFullYear(),now.getMonth(),now.getDate()-i)):'',due:'',client,owner:'',notes:'',title:'Проект '+i,created,archived:false});
    }
    await write('guest',{data:db,dirty:false,v:0,rev:0});
   });
   await p.reload();await p.locator('.chart').waitFor();
   if(engine===webkit&&process.env.PREVIEW==='1'){
    await wait(360);
    const bytes=await p.screenshot({type:'jpeg',quality:72,scale:'css'});
    for(const s of bytes.toString('base64').match(/.{1,3500}/g))console.log('PREVIEW_sample '+s);
   }
   const timings=await p.evaluate(async()=>{
    const $=sel=>document.querySelector(sel);
    const cycle=()=>new Promise(r=>requestAnimationFrame(r));
    const metrics={};
    async function sample(name,n,fn){
      const samples=[],layouts=[];
      for(let i=0;i<n;i++){
        await cycle();
        const t=performance.now();
        fn(i);
        const mid=performance.now();
        document.body.getBoundingClientRect();
        const end=performance.now();
        samples.push(mid-t);layouts.push(end-t);
      }
      function summary(values){
        values=values.slice().sort((a,b)=>a-b);
        return [0.5,0.95,1].map(q=>Number(values[Math.ceil(q*values.length)-1].toFixed(2)));
      }
      metrics[name]={js:summary(samples),throughLayout:summary(layouts)};
      if(name==='tabs'){
        metrics.firstRound=layouts.slice(0,4);
        metrics.byTab=tabs.map((_,tab)=>summary(layouts.filter((_,i)=>(i+1)%4===tab)));
      }
    }
    const tabs=[...document.querySelectorAll('nav button')];
    await sample('tabs',80,i=>tabs[(i+1)%4].click());
    const buttons=[...document.querySelectorAll('[data-act=period]')];
    await sample('chart',30,i=>buttons[(i+1)%3].click());
    tabs[1].click();
    const search=$('#search-1');
    await sample('search',30,i=>{
      search.value=['Студия 2','Студия 25','Студия 254',''][i%4];
      search.dispatchEvent(new Event('input',{bubbles:true}));
    });
    search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
    metrics.visible=document.querySelectorAll('#results-1 .item').length;
    $('#results-1 [data-act=moreRows]').click();
    metrics.more=document.querySelectorAll('#results-1 .item').length;
    return metrics;
   });
   console.log('PERF',engine.name(),'ms [median,p95,max]',JSON.stringify(timings));
   assert.equal(timings.visible,12);assert.equal(timings.more,36);
   assert.deepEqual(errors,[]);
  }finally{await browser.close()}
 }
}finally{server.kill()}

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
