import {chart,series} from './analytics.js';
import {active,day,stats,rub,stages} from './model.js';
import {avatar,btn,empty,esc,icon,initials,row,small,tag,title,when} from './ui.js';
export const taskItem=t=>`<div class="task line">${btn('toggle',t.done?icon('check',15):'','tick '+(t.done?'done':''),t.id,t.done?'Открыть задачу':'Завершить задачу')}${btn('task',`<span>${esc(t.title)}</span><small>${!t.done&&t.due<day()?'Просрочено · ':''}${when(t.due)}</small>`,'grow',t.id)}</div>`;
const clock=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'});
export const activity=e=>`<div class="line"><i class="dot"></i><div class="grow"><span>${esc(e.title)}</span><small>${when(day(new Date(e.at)))} · ${clock.format(new Date(e.at))}</small></div></div>`;
const tasksOf=db=>db.tasks.filter(t=>!t.archived).sort((a,b)=>a.done-b.done||a.due.localeCompare(b.due));
export function agenda(db){
  const list=tasksOf(db);
  return btn('task',icon('plus')+'Новая задача','primary')+list.map(taskItem).join('');
}
export const dealItem=(d,c)=>btn('deal',`<div class="grow"><b>${esc(d.title)}</b><small>${esc(c?.name)}${d.owner?' · '+esc(d.owner):''}</small>${d.due?'<small>'+(!d.archived&&active(d)&&d.due<day()?'Просрочено · ':'Срок · ')+when(d.due)+'</small>':''}</div><div class="end"><b>${rub(d.amount)}</b>${tag(d)}</div>`,'line item',d.id);
const monthFormat=new Intl.DateTimeFormat('ru',{month:'long'});
function hero(m,target){
  const pct=target?Math.min(100,100*m.revenue/target):0;
  return btn('goal',`<div class="heroInfo"><div class="eyebrow">Выручка · ${monthFormat.format(new Date()).replace(/[а-яё]+/giu,w=>w[0].toUpperCase()+w.slice(1))}</div><strong>${rub(m.revenue)}</strong><span>${target?'Цель '+rub(target):'Задать цель '+icon('arrow',15)}</span></div>
  ${target?`<div class="meter"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${pct} 100"/></svg><b>${Math.floor(pct)+'%'}</b></div>`:''}`,'glass hero');
}
export function historyRows(db,ui){
  const count=ui.expanded?ui.historyLimit||30:3
  return db.events.slice(0,count).map(activity).join('')+
    (ui.expanded&&db.events.length>count?btn('moreHistory','Показать ещё','link add'):'')
}
function home(db,ui){
  const m=stats(db),tasks=[];
  // Only the five closest outstanding tasks are shown on the dashboard.
  for(const t of db.tasks){
    if(t.archived||t.done)continue;
    const pos=tasks.findIndex(a=>a.due>t.due);
    if(pos>=0)tasks.splice(pos,0,t);
    else if(tasks.length<5)tasks.push(t);
    if(tasks.length>5)tasks.pop();
  }
  const {distribution}=series(db,ui.period);
  const kpi=(a,i,label,n)=>btn(a,`<div>${icon(i)}${n<1000?icon('arrow',16):''}</div><strong>${n}</strong><small>${label}</small>`,'glass kpi');
  const summary=Object.entries(stages).slice(0,3).map(([k,label])=>{
    const group=distribution[k];
    return btn('stage',`<span>${label}</span><b>${group.count}</b><small>${rub(group.sum)}</small>`,'',k);
  }).join('');
  return `<div class="dashboard"><section>${hero(m,db.prefs.target)}
  <div class="pair">${kpi('peopleTab','people','Клиенты',m.customers)}${kpi('openTab','deal','Активные сделки',m.open)}</div>
  <div id="statistics">${chart(db,ui)}</div>
  ${title('Воронка',btn('openTab',rub(m.portfolio)+icon('right',14),'link'))}<div class="glass summary">${summary}</div></section>
  <section>${title('Ближайшие дела',btn('agenda','Все '+icon('right',14),'link'))}
  <div class="glass panel">${tasks.length?tasks.map(taskItem).join(''):empty('calendar','План свободен','Назначьте звонок или встречу')}
  ${btn('task',icon('plus',18)+'Добавить задачу','link add')}</div>
  ${title('Последние действия',db.events.length>3?btn('expand',ui.expanded?'Свернуть':'Показать ещё','link more'):'')}
  <div class="glass panel history">${historyRows(db,ui)||empty('pulse','Здесь будет история','Начните с первого клиента',btn('client','Добавить клиента','soft'))}</div></section></div>`;
}
export function filterBar(ui){
  const f=ui[ui.tab],filtered=f.mode!=='all'||f.sort!=='newest'||f.owner;
  return `<div class="tools"><div class="search">${icon('search')}<input type="search" aria-label="Поиск" placeholder="${ui.tab===1?'Имя, телефон, заметки':'Сделка, клиент, ответственный'}" value="${esc(f.q)}" id="search-${ui.tab}"></div>${btn('filter',icon('filter')+(filtered?'<i class="dot"></i>':''),'round','','Фильтры и сортировка')}</div>`;
}
// Render a phone viewport plus overscan. Totals and search always use the full data set.
export const initialRows=12,initialCards=5,pageSize=24;
const indexes=new WeakMap();
function indexFor(db){
  if(indexes.has(db))return indexes.get(db);
  const clients=new Map(db.clients.map(c=>[c.id,c]));
  const related=new Map(),text=new Map();
  for(const d of db.deals){
    text.set(d,[d.title,d.owner,d.notes,clients.get(d.client)?.name].join(' ').toLowerCase());
    if(d.archived)continue;
    if(!related.has(d.client))related.set(d.client,{sum:0,open:false,names:[]});
    const group=related.get(d.client);
    group.sum+=d.amount;group.open||=active(d);group.names.push(d.title);
  }
  for(const c of db.clients)text.set(c,[c.name,c.phone,c.email,c.notes,c.links,c.address,...(related.get(c.id)?.names||[])].join(' ').toLowerCase());
  const sorted=xs=>[...xs].sort((a,b)=>b.created-a.created);
  const result={clients,text,related,newest:[null,sorted(db.clients),sorted(db.deals)]};indexes.set(db,result);return result;
}
const compare=new Intl.Collator('ru',{numeric:true});
function clientRow(c,related){return btn('detail',`${avatar(c.name)}<div class="grow"><b>${esc(c.name)}</b><small>${esc(c.phone||c.email||'Нет контактов')}</small></div><div class="end">${rub(related.get(c.id)?.sum||0)}<small>Сделок · ${related.get(c.id)?.names.length||0}</small></div>${icon('right',15)}`,'line item',c.id)}
export function results(db,ui,patch=null){
  const f=ui[ui.tab],people=ui.tab===1,q=f.q.trim().toLowerCase(),ar=f.mode==='archive';
  const {clients:clientById,text,related,newest}=indexFor(db);
  const total=a=>a.reduce((s,d)=>s+d.amount,0);
  const owner=f.owner?.toLowerCase();
  const source=f.sort==='newest'?newest[ui.tab]:people?db.clients:db.deals;
  const list=source.filter(o=>{
    if(o.archived!==ar)return false;
    if(people){
      const group=related.get(o.id);
      if(f.mode==='active'&&!group?.open||f.mode==='none'&&group)return false;
    }else{
      if(!['archive','all'].includes(f.mode)&&(f.mode==='active'?!active(o):o.stage!==f.mode))return false;
      if(owner&&!o.owner.toLowerCase().includes(owner))return false;
    }
    return !q||text.get(o).includes(q);
  });
  const val=o=>people?related.get(o.id)?.sum||0:o.amount;
  if(f.sort!=='newest')list.sort((a,b)=>f.sort==='name'?compare.compare(a.name||a.title,b.name||b.title):f.sort==='amount'?val(b)-val(a):f.sort==='due'?(a.due||'z').localeCompare(b.due||'z'):b.created-a.created);
  const n=list.length;
  const limit=f.limit||initialRows;
  const more=(remaining,id='')=>remaining>0?btn('moreRows','Показать ещё · '+Math.min(pageSize,remaining),'link add',id):'';
  const count=`<div class="section"><small>${ar?'Архив':f.mode==='all'?'Всего':'Найдено'} · ${n}</small>${people?'':'<b>'+rub(total(list))+'</b>'}</div>`;
  if(!n){
    const filtered=q||f.mode!=='all'||f.owner;
    return count+'<div class="glass">'+(filtered?empty('search','Ничего не найдено','Попробуйте другие условия',btn('reset','Сбросить','soft')):empty(people?'people':'deal',people?'Первый клиент':'Первая сделка',people?'Сохраните контакт и запланируйте звонок':'Укажите клиента, сумму и этап',btn(people?'client':'deal',people?'Добавить клиента':'Создать сделку','primary')) )+'</div>';
  }
  if(people&&patch&&patch.querySelector('.panel .item')){
    const panel=patch.querySelector('.panel')
    const visible=list.slice(0,limit)
    const nodes=new Map(Array.from(panel.querySelectorAll('.item'),node=>[node.dataset.id,node]))
    const wanted=new Set(visible.map(c=>c.id))
    for(const [id,node] of nodes)if(!wanted.has(id))node.remove()
    const label=patch.querySelector('.section small')
    label.textContent=(ar?'Архив':f.mode==='all'?'Всего':'Найдено')+' · '+n
    const footer=panel.querySelector('[data-act=moreRows]')
    if(footer)footer.remove()
    visible.forEach((c,i)=>{
      const target=panel.children[i]
      if(target?.dataset.id===c.id)return
      const old=nodes.get(c.id)
      if(old)panel.insertBefore(old,target||null)
      else if(target)target.insertAdjacentHTML('beforebegin',clientRow(c,related))
      else panel.insertAdjacentHTML('beforeend',clientRow(c,related))
    })
    if(n>limit)panel.insertAdjacentHTML('beforeend',more(n-limit))
    return null
  }
  if(people)return count+'<div class="glass panel">'+list.slice(0,limit).map(c=>clientRow(c,related)).join('')+more(n-limit)+'</div>'; 
  const items=ds=>ds.map(d=>dealItem(d,clientById.get(d.client))).join('');
  if(!ui.board)return count+'<div class="glass panel">'+items(list.slice(0,limit))+more(n-limit)+'</div>';
  const columns=Object.fromEntries(Object.keys(stages).map(key=>[key,[]]));
  for(const d of list)columns[d.stage].push(d);
  return count+'<div class="board">'+Object.entries(stages).map(([k,name])=>{
    const ds=columns[k];
    if(!ds.length&&f.mode!=='all')return '';
    const cap=f.columns?.[k]||initialCards;
    return `<section class="glass"><div class="section"><b>${name} · ${ds.length}</b><small>${rub(total(ds))}</small></div>${items(ds.slice(0,cap))+more(ds.length-cap,k)||'<small class="vacant">Нет сделок</small>'}</section>`;
  }).join('')+'</div>';
}
export function profile(db,ui){
  const p=db.prefs,s=ui.session;
  return `<div class="dashboard"><section><div class="glass identity">${avatar(ui.name,ui.avatar)}<h2>${esc(ui.name)}</h2><small>${esc(s?[ui.handle,s.user.email].filter(Boolean).join(' · '):'Локальный профиль')}</small>
  <div class="streak-label"><atlant-streak></atlant-streak></div>
  ${btn('prefs',icon('edit',16)+'Настроить','soft')}</div>
  ${title('ATLANT ID')}<div class="glass panel">
  ${s?row('sync','cloud','Синхронизация',ui.status)+row('localImport','download','Добавить записи с устройства')+row('logout','exit','Выйти из CRM'):row('login','cloud','Войти в ATLANT ID')+row('connect','user','Использовать открытый ATLANT ID')}
  </div><p class="hint">${s?'Локальная база хранится отдельно от аккаунта.':'Данные остаются в этом браузере. Для синхронизации войдите и выберите перенос.'}</p></section>
  <section>${title('Настройки')}<div class="glass panel">
  ${row('goal','edit','Цель месяца',p.target?rub(p.target):'Задать')}${row('motion','pulse','Меньше движения',p.lite?'Вкл':'Выкл')}
  </div>${title('Управление данными')}<div class="glass panel">
  ${row('export','download','Экспорт','JSON')}${row('import','upload','Импорт','JSON')}</div>
  <p class="hint">Архив доступен в фильтрах клиентов и сделок. Восстановление из JSON добавляет записи без замены базы.</p>
  <div class="version">ATLANT CRM &nbsp; / &nbsp; 1.0.9</div></section></div>`;
}
export function page(db,ui){
  const footer='<div class="update-footer" style="display:none">'+btn('installUpdate','Установить обновление','update-button')+'</div>';
  if(!ui.tab)return home(db,ui)+footer;
  if(ui.tab===3)return profile(db,ui)+footer;
  return (ui.tab===2?`<div class="seg">${btn('board','Воронка',ui.board?'on':'')}${btn('list','Список',!ui.board?'on':'')}</div>`:'')+filterBar(ui)+'<section id="results-'+ui.tab+'">'+results(db,ui)+'</section>'+footer;
}
