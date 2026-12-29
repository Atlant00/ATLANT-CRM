import {active,day,merge,money,note,unpack,validate} from './model.js';
import {chartInteraction,report,updateChart} from './analytics.js';
import {btn,esc,icon,row,small,field,area,dateText,avatar,download,tabs} from './ui.js';
import {page,results,historyRows,agenda,initialRows,initialCards,pageSize} from './views.js';
import {detail,editor,archive,filters,settings} from './forms.js';
import {stepFields,liquidDock,fitSheet} from './glass.js';
import {start,write} from './store.js';
import * as cloud from './cloud.js';
const $=s=>document.querySelector(s), modal=$('dialog'), form=$('form');
const resizeSheet=fitSheet(modal);
const freshFilter=()=>({q:'',sort:'newest',mode:'all',owner:''});
form.addEventListener('fieldchange',resizeSheet);
const ui={tab:0,period:7,metric:'income',board:true,1:freshFilter(),2:freshFilter(),status:'На устройстве'};
let state,key,account={},timer,handler,saving=false,conflict=null,editing=false,queue=Promise.resolve();
const CURRENT_BUILD='1.0.9-2';
let updating=false,updateAvailable=false,lastUpdateCheck=0;
const serial=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p};
function toast(message){
  const el=modal.open?$('#error'):$('#toast');
  el.textContent=message;
  if(!modal.open){clearTimeout(timer);timer=setTimeout(()=>el.textContent='',4200)}
}
function fail(err){toast(err.message||'Не удалось выполнить действие')}
const root=$('#view'),dock=$('nav'),panels=new Map();
const calendar=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'});
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let visiblePanel,previousData,previousDay,previousAvatar,previousName,selected=-1;
function signature(view){
  if(!view.tab)return [view.metric,view.period,!!view.expanded,view.historyLimit||30].join(':');
  if(view.tab===3)return [view.name,view.handle].join(':');
  return JSON.stringify([view.tab===2&&view.board,view[view.tab]]);
}
function panelFor(view){
  const sig=signature(view);
  let panel=panels.get(view.tab);
  if(!panel){
    const node=document.createElement('div');
    node.className='screen';
    panel={node};
    panels.set(view.tab,panel);
  }
  if(panel.sig!==sig){
    panel.recent=new Map();
    panel.node.innerHTML=page(state.data,view);
    paintUpdateButton(panel.node);
    panel.sig=sig;
  }
  if(view.tab===3&&panel.status!==view.status){
    const el=panel.node.querySelector('[data-act=sync] small');
    if(el)el.textContent=view.status;
    panel.status=view.status;
  }
  return panel;
}
// Prepare one populated tab at a time after the first paint. Never interrupt a form or search.
function prepareLists(){
  const data=state.data;
  const tabs=[1,2,3].filter(tab=>tab===3?data.clients.length+data.deals.length:tab===1?data.clients.length:data.deals.length);
  function next(){
    if(!tabs.length)return;
    const run=()=>{
      if(data!==state.data||document.hidden||modal.open||ui.tab!==0)return;
      const tab=tabs.shift();
      if(!panels.has(tab)){
        const {node}=panelFor({...ui,tab});
        node.setAttribute('inert','');
        root.append(node);
      }
      next();
    };
    requestAnimationFrame(()=>{
      if(window.requestIdleCallback)window.requestIdleCallback(run);
      else setTimeout(run,40);
    });
  }
  next();
}
function render(){
  const p=state.data.prefs,today=day();
  ui.name=p.name||account.display_name||ui.session?.user.email?.split('@')[0]||'Пользователь';
  ui.avatar=p.avatar||account.avatar;
  if(previousData!==state.data||previousDay!==today){
    root.replaceChildren();panels.clear();visiblePanel=null;previousData=state.data;
    document.documentElement.classList.toggle('lite',p.lite);
  }
  if(previousAvatar!==ui.avatar||previousName!==ui.name){
    $('#account').innerHTML=avatar(ui.name,ui.avatar);
    previousAvatar=ui.avatar;previousName=ui.name;
    if(panels.has(3))panels.get(3).sig=null;
  }
  if(previousDay!==today){$('#date').textContent=calendar.format(new Date()).replace(/[а-яё]+/giu,w=>w[0].toUpperCase()+w.slice(1));previousDay=today}
  if(selected!==ui.tab){
    const previous=selected;
    selected=ui.tab;
    $('#heading').textContent=tabs[ui.tab][1];
    $('#action').innerHTML=ui.tab===3?small('prefs','edit','Настроить профиль'):small(['quick','client','deal'][ui.tab],'plus',['Добавить','Добавить клиента','Создать сделку'][ui.tab]);
    dock.style.setProperty('--pos',String(ui.tab));
    if(previous<0)for(const el of dock.querySelectorAll('button'))el.setAttribute('aria-current','false');
    else dock.children[previous].setAttribute('aria-current','false');
    dock.children[selected].setAttribute('aria-current','page');
  }
  const panel=panelFor(ui);
  // Keep the other tabs laid out, clipped and outside the focus order.
  if(visiblePanel!==panel){
    if(visiblePanel)visiblePanel.node.setAttribute('inert','');
    panel.node.removeAttribute('inert');
    if(!panel.node.isConnected)root.append(panel.node);
    visiblePanel=panel;
  }
}
let transition;
const offsets=[];
function go(tab,shortcut=false){
  const currentY=window.scrollY;
  offsets[ui.tab]=currentY;
  if(modal.open)modal.close();
  const direction=Math.sign(tab-ui.tab);
  const switching=direction!==0;
  if(shortcut)offsets[tab]=0;
  ui.tab=tab;render();
  const target=switching?offsets[tab]||0:0;
  if(currentY!==target)window.scrollTo({top:target,behavior:!switching&&!reduce.matches&&!state.data.prefs.lite?'smooth':'instant'});
  if(switching&&!state.data.prefs.lite&&!reduce.matches){
    transition?.cancel();
    transition=$('#heading').animate([
      {opacity:.88,transform:'translate3d('+direction*8+'px,0,0)'},
      {opacity:1,transform:'translate3d(0,0,0)'}
    ],{duration:155,easing:'cubic-bezier(.18,.8,.24,1)'});
  }
}
function refreshResults(){
  const box=$('#results-'+ui.tab);
  if(!box)return;
  const panel=panels.get(ui.tab),sig=signature(ui);
  if(sig===panel.sig)return;
  if(ui.tab===1){
    const html=results(state.data,ui,box)
    if(html!==null)box.innerHTML=html
    panel.sig=sig
    return
  }
  // Keep a short history of small lists for backspacing. Discard on data changes.
  const recent=panel.recent;
  const scroll=box.querySelector('.board')?.scrollLeft;
  let next=recent.get(sig);
  if(next)recent.delete(sig);
  else{
    next=box.cloneNode(false);
    next.innerHTML=results(state.data,ui);
  }
  box.replaceWith(next);
  if(!box.querySelector('.board')&&box.querySelectorAll('.item').length<=initialRows){
    recent.set(panel.sig,box);
    if(recent.size>4)recent.delete(recent.keys().next().value);
  }
  if(scroll)next.querySelector('.board')?.scrollTo(scroll,0);
  panel.sig=sig;
}
chartInteraction(root,()=>({db:state.data,metric:ui.metric,period:ui.period}));
function sheet(name,body,cb,ok='Сохранить'){
  handler=cb;
  modal.classList.remove('auth','editor');
  form.innerHTML=`<header><h2 id="modalTitle">${esc(name)}</h2>${small('close','close','Закрыть')}</header><div class="body">${body}</div><div id="error" role="alert"></div>${cb?'<button class="primary save" type="submit">'+esc(ok)+'</button>':''}`;
  if(form.querySelector('.auth-card')){
    modal.classList.add('auth');
    const submit=form.querySelector('.save');
    submit.setAttribute('aria-label',ok);submit.innerHTML=icon('right',19);
    form.querySelector('.password').append(submit);
    form.querySelector('.auth-card').append(form.querySelector('#error'));
  }
  if(cb&&!modal.classList.contains('auth')&&form.querySelector('.body > label.field'))stepFields(form);
  if(!modal.open)modal.showModal();
  resizeSheet();
  modal.scrollTop=0;form.querySelector('header button').focus({preventScroll:true});
}
modal.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
modal.addEventListener('close',()=>{if(!modal.open){handler=null;form.replaceChildren();schedule(250)}});
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!handler||saving||form.querySelector('.save')?.hidden)return;
  const cb=handler,values=Object.fromEntries(new FormData(form));
  for(const k of Object.keys(values))if(typeof values[k]==='string'&&k!=='password')values[k]=values[k].trim();
  saving=true;const save=form.querySelector('.save');save.disabled=true;
  try{await cb(values);if(cb===handler)modal.close()}catch(err){fail(err)}
  finally{save.disabled=false;saving=false}
});
function schedule(delay=250){
  clearTimeout(ui.timer);
  if(ui.session&&!conflict)ui.timer=setTimeout(()=>sync(),delay);
}
function change(edit){
  if(editing)return Promise.reject(Error('Дождитесь сохранения'));
  editing=true;
  return serial(async()=>{
    const draft=structuredClone(state.data);
    edit(draft);
    // Do not reopen work under a client hidden by the archive.
    const archived=new Set(draft.clients.filter(c=>c.archived).map(c=>c.id));
    if(archived.size){
      const blocked=(item)=>!item.archived&&archived.has(item.client);
      const oldClients=new Set(state.data.clients.filter(c=>c.archived).map(c=>c.id));
      for(const [key,open] of [['tasks',t=>!t.done],['deals',active]]){
        const previous=new Set(state.data[key].filter(t=>!t.archived&&oldClients.has(t.client)&&open(t)).map(t=>t.id));
        if(draft[key].some(t=>blocked(t)&&open(t)&&!previous.has(t.id)))throw Error('Сначала восстановите клиента из архива');
      }
    }
    state=await write(key,{...state,data:draft,dirty:!!ui.session});
    if(ui.session)ui.status=conflict?'Конфликт':'В очереди';
    modal.close();render();toast(ui.session?'Сохранено на устройстве · отправляем':'Сохранено на устройстве');schedule();
  }).finally(()=>editing=false);
}
// The network never holds the local write queue. Reconcile only the snapshot we sent.
let syncing=false;
async function sync(manual=false){
  if(!ui.session||modal.open||syncing||(!manual&&conflict))return;
  syncing=true;
  const snapshot=state;
  let retry=false;
  try{
    if(!navigator.onLine)throw Error('Нет сети');
    ui.status='Обмен…';if(ui.tab===3)render();
    const token=await cloud.tokenFor(key);
    if(!ui.numberChecked)cloud.accountNumber(key,token).then(label=>{
      if(!label)return;
      ui.numberChecked=true;
      if(ui.handle!==label){ui.handle=label;if(ui.tab===3)render()}
    }).catch(()=>{}); // Keep the cached label while offline, retry on the next sync.
    const profileRequest=account.loaded?null:cloud.profile(key,token).catch(()=>null);
    const [result,profile]=await Promise.all([cloud.exchange(snapshot,key,token),profileRequest]);
    if(profile)account={...profile,loaded:true};
    await serial(async()=>{
      if(result.conflict){
        conflict=result;ui.status='Конфликт';
        if(manual&&!modal.open)resolveConflict();
        return;
      }
      if(state!==snapshot){
        // A later local edit must remain dirty even if the earlier upload succeeded.
        if(snapshot.dirty&&result.next)state=await write(key,{...state,rev:result.next.rev,dirty:true});
        retry=true;
      }else if(result.next){
        if(!snapshot.dirty&&(modal.open||editing||$('#search-'+ui.tab)?.matches(':focus'))){
          retry=true;
        }else{
          state=await write(key,result.next);
        }
      }
      conflict=null;ui.status=retry?'В очереди':'Синхронизировано';
      if(manual&&!retry)toast('Синхронизация завершена');
    });
  }catch(err){
    ui.status=navigator.onLine?'Ошибка':'Нет сети';
    if(manual)fail(err);
  }finally{
    syncing=false;
    if(state.data!==snapshot.data||ui.tab===3||previousAvatar!==(state.data.prefs.avatar||account.avatar))render();
    schedule(retry||state!==snapshot&&state.dirty?1200:60000);
  }
}
function resolveConflict(){
  const remote=conflict?.remote;
  sheet('Данные изменились','<p>На другом устройстве есть изменения. Автозапись приостановлена. Скачайте обе версии перед выбором.</p>'+row('export','download','Копия устройства')+(remote?row('remote','download','Копия облака')+row('useRemote','cloud','Принять облачную версию'):'')+row('useLocal','upload','Оставить версию устройства'));
}
function preview(incoming){
  const db=state.data;
  const added=['clients','deals','tasks'].map(k=>{
    const ids=new Set(db[k].map(o=>o.id));
    return incoming[k].filter(o=>!ids.has(o.id)).length;
  });
  merge(structuredClone(db),incoming);
  sheet('Проверка импорта',`<p>Новых клиентов — ${added[0]}<br>Сделок — ${added[1]}<br>Задач — ${added[2]}</p><small>Записи с новыми идентификаторами добавятся в ${ui.session?'аккаунт ATLANT ID':'локальную базу'}. Повторная загрузка старого формата может создать дубликаты.</small>`,()=>change(d=>{merge(d,incoming);note(d,'Импорт данных')}),'Добавить');
}
function auth(signup){
  const headline=signup?'Создать ATLANT ID':'С возвращением';
  const details=signup?'Один аккаунт для всех приложений':'Войдите в свой аккаунт ATLANT';
  const hint=signup?'new-password':'current-password';
  const card='<div class="beam" aria-hidden="true"><img src="./assets/icon.svg" width="62" height="62" alt=""></div>'+
    '<section class="auth-card"><div class="auth-brand">ATLANT ID</div><h2>'+headline+'</h2><p>'+details+'</p>'+
    '<input aria-label="Почта" type="email" name="email" placeholder="Электронная почта" autocomplete="email" required>'+
    '<div class="password"><input aria-label="Пароль" placeholder="Пароль" name="password" type="password" autocomplete="'+hint+'" minlength="6" required></div>'+
    '<div class="auth-options">'+btn(signup?'login':'signup',signup?'Уже есть аккаунт · Войти':'Регистрация','auth-switch')+
    (!signup&&localStorage.getItem('atlant-id-auth-v2')?btn('connect','Через ATLANT ID','link'):'')+'</div></section>'+
    btn('close','Продолжить на устройстве','local-only');
  sheet(headline,card,async f=>{
    if(await cloud.login(f.email,f.password,signup))location.reload();
    else sheet('Подтвердите почту','<p>Откройте ссылку из письма и вернитесь для входа.</p>'+btn('login','Войти','primary'));
  },signup?'Создать':'Войти');
}
function paintUpdateButton(root=document){
  for(const button of root.querySelectorAll('[data-act=installUpdate]')){
    button.closest('.update-footer').style.display=updateAvailable?'flex':'none';
    button.disabled=updating;
    button.textContent=updating?'Проверяем обновление…':'Установить обновление';
  }
}
function newerBuild(remote,local){
  const a=remote.split(/[.-]/).map(Number),b=local.split(/[.-]/).map(Number);
  for(let i=0;i<Math.max(a.length,b.length);i++){
    if((a[i]||0)!==(b[i]||0))return (a[i]||0)>(b[i]||0);
  }
  return false;
}
async function checkForUpdate(force=false){
  if(!navigator.onLine)return;
  if(!force&&Date.now()-lastUpdateCheck<60000)return;
  lastUpdateCheck=Date.now();
  try{
    const response=await fetch('./sw.js',{cache:'no-store'});
    if(!response.ok)throw Error('Проверка обновлений недоступна');
    const source=await response.text();
    const version=source.match(/atlant-crm-shell-(\d+\.\d+\.\d+-\d+)/)?.[1];
    if(!version)throw Error('Версия обновления не найдена');
    updateAvailable=newerBuild(version,CURRENT_BUILD);
    paintUpdateButton(root);
  }catch{updateAvailable=false;paintUpdateButton(root)}
}
function waitForWorker(worker){
  if(!worker||worker.state==='activated')return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const finish=err=>{
      clearTimeout(timeout);
      worker.removeEventListener('statechange',check);
      err?reject(err):resolve();
    };
    const check=()=>{
      if(worker.state==='activated')finish();
      else if(worker.state==='redundant')finish(Error('Не удалось установить обновление'));
    };
    const timeout=setTimeout(()=>finish(Error('Обновление не завершилось. Повторите попытку.')),30000);
    worker.addEventListener('statechange',check);
    check();
  });
}
async function installUpdate(){
  if(updating)return;
  await checkForUpdate(true);
  if(!updateAvailable)return toast('Установлена последняя версия');
  if(!navigator.onLine)return toast('Для обновления нужен интернет');
  if(!('serviceWorker' in navigator))return toast('Обновление недоступно в этом браузере');
  updating=true;paintUpdateButton();
  try{
    const registration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    let candidate=registration.installing||registration.waiting;
    const found=()=>{candidate=registration.installing||candidate};
    registration.addEventListener('updatefound',found);
    try{
      if(registration.active)await registration.update();
    }finally{
      registration.removeEventListener('updatefound',found);
    }
    const pending=registration.installing||registration.waiting||candidate||registration.active;
    if(!pending)throw Error('Не удалось проверить обновление');
    await waitForWorker(pending);
    // Keep local data and account intact. Do not reload over an open form or sync.
    const maxWait=Date.now()+20000;
    while(syncing&&Date.now()<maxWait)await new Promise(r=>setTimeout(r,150));
    await queue;
    if(modal.open||saving||editing||syncing){
      toast('Обновление проверено. Завершите редактирование или синхронизацию и нажмите ещё раз.');
      return;
    }
    location.reload();
  }catch(err){
    toast(err.message||'Не удалось проверить обновление');
  }finally{
    updating=false;paintUpdateButton();
  }
}
async function act(a,id){
  const db=state.data,ctx={db,ui,sheet,change,render,fresh:()=>state.data};
  switch(a){
    case 'tab':return go(+id);
    case 'installUpdate':return installUpdate();
    case 'report':return sheet('Статистика',report(db,ui.period));
    case 'period':case 'metric':{
      if(ui.tab!==0||String(ui[a])===id)return;
      ui[a]=a==='period'?Number(id):id;
      updateChart($('#statistics'),db,ui);panels.get(0).sig=signature(ui);return;
    }
    case 'moreRows':{
      const filter=ui[ui.tab];
      if(id){filter.columns??={};filter.columns[id]=(filter.columns[id]||initialCards)+pageSize}
      else filter.limit=(filter.limit||initialRows)+pageSize;
      return refreshResults();
    }
    case 'close':return modal.close();
    case 'quick':return sheet('Добавить',row('client','people','Клиент')+row('deal','deal','Сделка')+row('task','calendar','Задача'));
    case 'peopleTab':ui[1]=freshFilter();return go(1,true);
    case 'stage':case 'openTab':ui[2]={...freshFilter(),mode:id||'active'};return go(2,true);
    case 'agenda':return sheet('Все задачи',agenda(db)+db.tasks.filter(t=>t.archived).map(t=>row('task','archive',t.title,'Архив',t.id)).join(''));
    case 'expand':case 'moreHistory':{
      if(a==='expand'){ui.expanded=!ui.expanded;ui.historyLimit=30}
      else ui.historyLimit+=30
      const panel=panels.get(0)
      panel.node.querySelector('.history').innerHTML=historyRows(db,ui)
      panel.node.querySelector('[data-act=expand]').textContent=ui.expanded?'Свернуть':'Показать ещё'
      panel.sig=signature(ui)
      return
    }
    case 'board':case 'list':{
      if(ui.board===(a==='board'))return;
      ui.board=a==='board';localStorage.setItem('atlant-crm-board',String(ui.board));
      for(const button of visiblePanel.node.querySelectorAll('.seg button'))button.classList.toggle('on',button.dataset.act===a);
      return refreshResults();
    }
    case 'filter':return filters(ctx);
    case 'reset':ui[ui.tab]=freshFilter();modal.close();return render();
    case 'detail':{const c=db.clients.find(c=>c.id===id);return sheet(c.name,detail(db,c))}
    case 'client':case 'task':case 'deal':return editor(ctx,a,id);
    case 'firstClient':return editor(ctx,'client','','first');
    case 'newDeal':case 'newTask':return editor(ctx,a==='newDeal'?'deal':'task','',id);
    case 'deleteRecord':{
      const [type,recordId]=id.split(':');
      if(type!=='client'&&type!=='deal')return;
      const collection=type==='client'?'clients':'deals';
      const item=db[collection].find(x=>x.id===recordId);
      if(!item)throw Error('Запись не найдена');
      const linked=type==='client'?db.deals.filter(x=>x.client===recordId).length+db.tasks.filter(x=>x.client===recordId).length:0;
      return sheet('Подтвердите удаление','<p>Удалить «'+esc(item.name||item.title)+'» навсегда? '+(linked?'Связанные сделки и задачи тоже будут удалены. ':'')+'Это действие нельзя отменить.</p>',()=>change(data=>{
        data[collection]=data[collection].filter(x=>x.id!==recordId);
        if(type==='client'){
          data.deals=data.deals.filter(x=>x.client!==recordId);
          data.tasks=data.tasks.filter(x=>x.client!==recordId);
          data.events=data.events.filter(x=>x.client!==recordId);
        }
      }),'Удалить');
    }
    case 'archive':return archive(ctx,id);
    case 'toggle':return change(d=>{const t=d.tasks.find(t=>t.id===id);t.done=!t.done;note(d,(t.done?'Выполнено · ':'Открыто · ')+t.title,t.client)});
    case 'contact':return sheet('История общения',area('Что обсудили','text')+field('Следующий контакт','date','','date'),f=>{
      if(!f.text)throw Error('Введите заметку');
      return change(d=>{note(d,f.text,id,'contact');if(f.date)d.tasks.unshift({id:crypto.randomUUID(),client:id,created:Date.now(),archived:false,done:false,title:'Связаться · '+d.clients.find(c=>c.id===id).name,due:f.date})});
    });
    case 'attachment':{
      const file=db.clients.find(c=>c.id===id).file;
      return download(Uint8Array.from(atob(file.dataUrl.split(',')[1]),c=>c.charCodeAt(0)),file.name.replace(/[\\/]/g,'_'),'application/octet-stream');
    }
    case 'goal':return sheet('Цель на месяц',field('Выручка, ₽','target',db.prefs.target?db.prefs.target/100:'','text','inputmode="decimal"')+'<small>Только оплаченные сделки текущего месяца. Одинаковая цель повторяется ежемесячно. Ноль отключает цель.</small>',f=>change(d=>d.prefs.target=money(f.target)));
    case 'prefs':return settings(ctx);
    case 'motion':return change(d=>d.prefs.lite=!d.prefs.lite);
    case 'login':case 'signup':return auth(a==='signup');
    case 'connect':await cloud.connectId();return location.reload();
    case 'logout':return sheet('Выход','<p>Локальная копия аккаунта останется на устройстве до повторного входа. Несинхронизированные изменения будут ожидать входа.</p>',async()=>{await cloud.logout();location.reload()},'Выйти');
    case 'sync':return conflict?resolveConflict():sync(true);
    case 'remote':return download(JSON.stringify(conflict.remote.payload),'crm-cloud.json');
    case 'useLocal':case 'useRemote':{
      const remote=conflict.remote,local=a==='useLocal';
      return sheet('Подтвердите выбор','<p>Вторая версия будет заменена. Убедитесь, что сохранили копии.</p>',()=>serial(async()=>{
        state=await write(key,{...state,rev:remote?.revision||0,data:local?state.data:validate(remote.payload),dirty:local});
        conflict=null;ui.status='Ожидание';render();schedule(500);
      }),local?'Отправить с устройства':'Принять из облака');
    }
    case 'localImport':{
      const local=await start('guest');if(local.warning)throw Error(local.warning);return preview(local.data);
    }
    case 'export':return download(JSON.stringify(db,null,2),'atlant-crm-'+day()+'.json');
    case 'import':return sheet('Импорт JSON',field('Резервная копия CRM или v3','json','','file','accept=".json,application/json" required'),async f=>{
      if(f.json.size>50000000)throw Error('Размер файла превышает 50 МБ');
      let data;try{data=JSON.parse(await f.json.text())}catch{throw Error('Не удалось прочитать JSON')}
      preview(unpack(data));
    },'Проверить');

  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b||saving)return;
  act(b.dataset.act,b.dataset.id||'').catch(fail);
});
document.addEventListener('input',e=>{
  if(e.target.id==='search-'+ui.tab){
    const f=ui[ui.tab];f.q=e.target.value;delete f.limit;delete f.columns;
    refreshResults();
  }
});
form.addEventListener('click',e=>{
  // The whole date field is a touch target, including the formatted text.
  if(e.target.type==='date'&&e.target.showPicker&&e.isTrusted){
    try{e.target.showPicker()}catch{/* Native tap fallback on iOS. */}
  }
});
form.addEventListener('change',e=>{
  const el=e.target;
  if(el.name==='stage'){$('#paid').hidden=el.value!=='won';resizeSheet()}
  if(el.type==='date'||el.type==='file'){
    const text=el.parentElement.querySelector('.picker-face span');
    if(text)text.textContent=el.type==='date'?dateText(el.value):el.files[0]?.name||'Выберите файл';
  }
});
window.addEventListener('storage',e=>{
  if(ui.session?.linked&&e.key==='atlant-id-auth-v2'&&JSON.parse(e.newValue||'null')?.user?.id!==key){cloud.logout().finally(()=>location.reload());return}
  if(e.key==='atlant-crm:session-v1'&&cloud.current()?.user.id!==ui.session?.user.id)location.reload();
});
window.addEventListener('online',()=>{schedule(200);checkForUpdate(true)});
window.addEventListener('offline',()=>{if(ui.session){ui.status='Нет сети';if(ui.tab===3)render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state&&!modal.open){render();schedule();checkForUpdate()}});
async function boot(){
  ui.session=cloud.current();
  if(ui.session?.linked&&JSON.parse(localStorage.getItem('atlant-id-auth-v2')||'null')?.user?.id!==ui.session.user.id){await cloud.logout();ui.session=null}
  key=ui.session?.user.id||'guest';
  ui.board=localStorage.getItem('atlant-crm-board')!=='false';
  state=await start(key);
  if(ui.session){ui.handle=cloud.cachedNumber(key);ui.status='Ожидание'}
  $('nav').innerHTML=tabs.map(([i,t],idx)=>btn('tab',icon(i)+t,'',idx)).join('');
  liquidDock($('nav'),go);
  render();prepareLists();checkForUpdate(true);if(state.warning)toast(state.warning);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>toast('Офлайн-запуск недоступен'));
  schedule(100);
}
boot().catch(err=>{$('#view').textContent='Не удалось открыть хранилище. Данные не удалены. '+err.message;$('#retry').hidden=false});
