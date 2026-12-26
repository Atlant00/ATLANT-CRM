import {active,day,stats,rub,stages} from './model.js';
import {avatar,btn,empty,esc,icon,initials,row,small,tag,title,when} from './ui.js';
export const taskItem=t=>`<div class="task line">${btn('toggle',t.done?icon('check',15):'','tick '+(t.done?'done':''),t.id,t.done?'Открыть задачу':'Завершить задачу')}${btn('task',`<span>${esc(t.title)}</span><small>${!t.done&&t.due<day()?'Просрочено · ':''}${when(t.due)}</small>`,'grow',t.id)}</div>`;
export const activity=e=>`<div class="line"><i class="dot"></i><div class="grow"><span>${esc(e.title)}</span><small>${when(day(new Date(e.at)))} · ${new Date(e.at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</small></div></div>`;
const tasksOf=db=>db.tasks.filter(t=>!t.archived).sort((a,b)=>a.done-b.done||a.due.localeCompare(b.due));
export function agenda(db){
  const list=tasksOf(db);
  return btn('task',icon('plus')+'Новая задача','primary')+list.map(taskItem).join('');
}
export const dealItem=(d,c)=>btn('deal',`<div class="grow"><b>${esc(d.title)}</b><small>${esc(c?.name)}${d.owner?' · '+esc(d.owner):''}</small>${d.due?'<small>'+(!d.archived&&active(d)&&d.due<day()?'Просрочено · ':'Срок · ')+when(d.due)+'</small>':''}</div><div class="end"><b>${rub(d.amount)}</b>${tag(d)}</div>`,'line item',d.id);
function hero(m,target){
  const pct=target?Math.min(100,100*m.revenue/target):0;
  return btn('goal',`<div class="heroInfo"><div class="eyebrow">Выручка · ${new Date().toLocaleString('ru',{month:'long'})}</div><strong>${rub(m.revenue)}</strong><span>${target?'Цель '+rub(target):'Задать цель '+icon('arrow',15)}</span></div>
  <div class="meter"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${pct} 100"/></svg><b>${target?Math.floor(pct)+'%':icon('target',29)}</b></div>`,'glass hero');
}
function home(db){
  const m=stats(db),tasks=tasksOf(db).filter(t=>!t.done);
  const kpi=(a,i,label,n)=>btn(a,`<div>${icon(i)}${icon('arrow',16)}</div><strong>${n}</strong><small>${label}</small>`,'glass kpi');
  const summary=Object.entries(stages).slice(0,3).map(([k,label])=>{
    const ds=db.deals.filter(d=>!d.archived&&d.stage===k);
    return btn('stage',`<span>${label}</span><b>${ds.length}</b><small>${rub(ds.reduce((s,d)=>s+d.amount,0))}</small>`,'',k);
  }).join('');
  return `<div class="dashboard"><section>${hero(m,db.prefs.target)}
  <div class="pair">${kpi('peopleTab','people','Клиенты',m.customers)}${kpi('openTab','deal','Активные сделки',m.open)}</div>
  ${title('Воронка',btn('openTab',rub(m.portfolio)+icon('right',14),'link'))}<div class="glass summary">${summary}</div></section>
  <section>${title('Ближайшие дела',btn('agenda','Все '+icon('right',14),'link'))}
  <div class="glass panel">${tasks.length?tasks.slice(0,5).map(taskItem).join(''):empty('calendar','План свободен','Назначьте звонок или встречу')}
  ${btn('task',icon('plus',18)+'Добавить задачу','link add')}</div>
  ${title('Последние действия',db.events.length?btn('events','Все '+icon('right',14),'link'):'')}
  <div class="glass panel">${db.events.slice(0,5).map(activity).join('')||empty('pulse','Здесь будет история','Начните с первого клиента',btn('client','Добавить клиента','soft'))}</div></section></div>`;
}
export function filterBar(ui){
  const f=ui[ui.tab],filtered=f.mode!=='all'||f.sort!=='newest'||f.owner;
  return `<div class="tools"><div class="search">${icon('search')}<input type="search" aria-label="Поиск" placeholder="${ui.tab===1?'Имя, телефон, заметки':'Сделка, клиент, ответственный'}" value="${esc(f.q)}" id="search"></div>${btn('filter',icon('filter')+(filtered?'<i class="dot"></i>':''),'round','','Фильтры и сортировка')}</div>`;
}
export function results(db,ui){
  const f=ui[ui.tab],people=ui.tab===1,q=f.q.trim().toLowerCase(),ar=f.mode==='archive';
  const clientById=new Map(db.clients.map(c=>[c.id,c]));
  const related=new Map();
  for(const d of db.deals.filter(d=>!d.archived)){
    if(!related.has(d.client))related.set(d.client,[]);
    related.get(d.client).push(d);
  }
  const total=a=>a.reduce((s,d)=>s+d.amount,0);
  const list=(people?db.clients:db.deals).filter(o=>{
    if(o.archived!==ar)return false;
    const ds=related.get(o.id)||[];
    if(people){
      if(f.mode==='active'&&!ds.some(active)||f.mode==='none'&&ds.length)return false;
    }else{
      if(!['archive','all'].includes(f.mode)&&(f.mode==='active'?!active(o):o.stage!==f.mode))return false;
      if(f.owner&&!o.owner.toLowerCase().includes(f.owner.toLowerCase()))return false;
    }
    const parts=people?[o.name,o.phone,o.email,o.notes,o.links,o.address,...ds.map(d=>d.title)]:[o.title,o.owner,o.notes,clientById.get(o.client)?.name];
    return parts.join(' ').toLowerCase().includes(q);
  });
  const val=o=>people?total(related.get(o.id)||[]):o.amount;
  list.sort((a,b)=>f.sort==='name'?(a.name||a.title).localeCompare(b.name||b.title,'ru'):f.sort==='amount'?val(b)-val(a):f.sort==='due'?(a.due||'z').localeCompare(b.due||'z'):b.created-a.created);
  const n=list.length;
  const count=`<div class="section"><small>${ar?'Архив':f.mode==='all'?'Всего':'Найдено'} · ${n}</small>${people?'':'<b>'+rub(total(list))+'</b>'}</div>`;
  if(!n){
    const filtered=q||f.mode!=='all'||f.owner;
    return count+'<div class="glass">'+(filtered?empty('search','Ничего не найдено','Попробуйте другие условия',btn('reset','Сбросить','soft')):empty(people?'people':'deal',people?'Первый клиент':'Первая сделка',people?'Сохраните контакт и запланируйте звонок':'Укажите клиента, сумму и этап',btn(people?'client':'deal',people?'Добавить клиента':'Создать сделку','primary')) )+'</div>';
  }
  if(people)return count+'<div class="glass panel">'+list.map(c=>btn('detail',`${avatar(c.name)}<div class="grow"><b>${esc(c.name)}</b><small>${esc(c.phone||c.email||'Нет контактов')}</small></div><div class="end">${rub(val(c))}<small>Сделок · ${related.get(c.id)?.length||0}</small></div>${icon('right',15)}`,'line item',c.id)).join('')+'</div>';
  const items=ds=>ds.map(d=>dealItem(d,clientById.get(d.client))).join('');
  if(!ui.board)return count+'<div class="glass panel">'+items(list)+'</div>';
  return count+'<div class="board">'+Object.entries(stages).map(([k,name])=>{
    const ds=list.filter(d=>d.stage===k);
    if(!ds.length&&f.mode!=='all')return '';
    return `<section class="glass"><div class="section"><b>${name} · ${ds.length}</b><small>${rub(total(ds))}</small></div>${items(ds)||'<small class="vacant">Нет сделок</small>'}</section>`;
  }).join('')+'</div>';
}
export function profile(db,ui){
  const p=db.prefs,s=ui.session;
  return `<div class="dashboard"><section><div class="glass identity">${avatar(ui.name,ui.avatar)}<h2>${esc(ui.name)}</h2><small>${esc(s?ui.handle+' · '+s.user.email:'Локальный профиль')}</small>
  ${btn('prefs',icon('edit',16)+'Настроить','soft')}</div>
  ${title('ATLANT ID')}<div class="glass panel">
  ${s?row('sync','cloud','Синхронизация',ui.status)+row('localImport','download','Добавить записи с устройства')+row('logout','exit','Выйти из CRM'):row('login','cloud','Войти в ATLANT ID')+row('connect','user','Использовать открытый ATLANT ID')}
  </div><p class="hint">${s?'Локальная база хранится отдельно от аккаунта.':'Данные остаются в этом браузере. Для синхронизации войдите и выберите перенос.'}</p></section>
  <section>${title('Настройки')}<div class="glass panel">
  ${row('goal','target','Цель месяца',p.target?rub(p.target):'Задать')}${row('motion','pulse','Меньше движения',p.lite?'Вкл':'Выкл')}
  </div>${title('Управление данными')}<div class="glass panel">
  ${row('export','download','Резервная копия','JSON')}${row('csv','download','Клиенты и сделки','CSV')}${row('import','upload','Импорт из файла','JSON')}${row('bulk','people','Вставить список')}${!s&&ui.old?row('old','archive','Скачать исходные лиды v3'):''}</div>
  <p class="hint">Архив доступен в фильтрах клиентов и сделок. Восстановление из JSON добавляет записи без замены базы.</p>
  <div class="version">ATLANT CRM &nbsp; / &nbsp; 1.0.0</div></section></div>`;
}
export function page(db,ui){
  if(!ui.tab)return home(db);
  if(ui.tab===3)return profile(db,ui);
  return (ui.tab===2?`<div class="seg">${btn('board','Воронка',ui.board?'on':'')}${btn('list','Список',!ui.board?'on':'')}</div>`:'')+filterBar(ui)+'<section id="results">'+results(db,ui)+'</section>';
}
