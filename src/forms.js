import {day,stages,money,uid,photo,note,active} from './model.js';
import {area,btn,esc,field,fileData,icon,path,row,select,small,title} from './ui.js';
import {activity,taskItem,dealItem} from './views.js';

export function detail(db,c){
  const ds=db.deals.filter(d=>d.client===c.id&&!d.archived);
  const ts=db.tasks.filter(t=>t.client===c.id&&!t.archived&&!t.done);
  const links=[...c.links.split(/[\s,;]+/),c.fileUrl].filter(Boolean).map(s=>path(s)?`<a href="${esc(path(s))}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`:esc(s));
  const digits=c.phone.replace(/[^\d+]/g,'');
  return `<div class="client-detail">
  <div class="record-actions">${btn('client',icon('edit',17)+'Редактировать','soft',c.id)}${btn('deleteRecord','Удалить','soft delete-action','client:'+c.id)}</div>
  <div class="info">${digits?'<a href="tel:'+digits+'">'+esc(c.phone)+'</a>':esc(c.phone)}
  ${c.email?'<a href="mailto:'+encodeURIComponent(c.email)+'">'+esc(c.email)+'</a>':''}
  ${c.address?'<a target="_blank" rel="noopener noreferrer" href="https://yandex.ru/maps/?text='+encodeURIComponent(c.address)+'">'+esc(c.address)+'</a>':''}
  ${links.join(' ')}${c.file?row('attachment','download',c.file.name,'',c.id):''}<p>${esc(c.notes)}</p></div>

  ${title('Сделки',c.archived?'':small('newDeal','plus','Добавить сделку',c.id))}
  ${ds.map(d=>dealItem(d,c)).join('')||'<small>Пока нет сделок</small>'}
  ${title('Задачи',c.archived?'':small('newTask','plus','Добавить задачу',c.id))}
  ${ts.map(taskItem).join('')||'<small>Нет открытых задач</small>'}
  ${title('История',small('contact','plus','Записать контакт',c.id))}
  ${db.events.filter(e=>e.client===c.id).map(activity).join('')}</div>`;
}
const configs={client:['clients','Новый клиент','Клиент'],deal:['deals','Новая сделка','Сделка'],task:['tasks','Новая задача','Задача']};
export function editor(ctx,type,id='',link=''){
  const {db,sheet,change,ui}=ctx;
  const [key,create,edit]=configs[type],o=db[key].find(x=>x.id===id);
  const clients=Object.fromEntries(db.clients.filter(c=>!c.archived||c.id===o?.client).map(c=>[c.id,c.name]));
  if(type==='deal'&&!Object.keys(clients).length){
    return sheet('Новая сделка','<p>Сначала добавьте клиента, чтобы связать его со сделкой.</p>'+btn('firstClient','Добавить клиента','primary'));
  }
  let html='';
  if(type==='client')html=field('Имя или компания','name',o?.name,'text','required')+field('Телефон','phone',o?.phone,'tel')+field('Электронная почта','email',o?.email,'email')+field('Адрес','address',o?.address)+area('Сайты и соцсети','links',o?.links)+area('Заметки','notes',o?.notes)+field('Ссылка на файл','fileUrl',o?.fileUrl)+field('Прикрепить файл до 1,5 МБ','file','','file')+(o?.file?`<label class="inline"><input name="remove" type="checkbox">Убрать ${esc(o.file.name)}</label>`:'');
  if(type==='deal')html=field('Название','title',o?.title,'text','required')+select('Клиент','client',clients,o?.client||link,'required')+field('Сумма, ₽','amount',o?o.amount/100:'','text','inputmode="decimal" placeholder="0" required')+select('Этап','stage',stages,o?.stage)+`<div id="paid" ${o?.stage==='won'?'':'hidden'}>${field('Дата оплаты','paid',o?.paid||day(),'date','max="'+day()+'"')}</div>`+field('Срок','due',o?.due,'date')+field('Ответственный','owner',o?.owner??(ui.name==='Пользователь'?'':ui.name))+area('Заметки','notes',o?.notes);
  if(type==='task')html=field('Название','title',o?.title,'text','required')+field('Дата','due',o?.due||day(),'date','required')+select('Клиент','client',{'':'Без клиента',...clients},o?.client||link);
  if(o){
    const archiveButton=btn('archive',icon('archive',16)+(o.archived?'Восстановить':'В архив'),'soft',type+':'+id);
    html+=type==='deal'?'<div class="record-actions record-actions--deal">'+archiveButton+btn('deleteRecord','Удалить','soft delete-action','deal:'+id)+'</div>':archiveButton;
  }
  sheet(o?edit:create,html,async f=>{
    const item=o?{...o}:{id:uid(),created:Date.now(),archived:false};
    if(type==='client'){
      for(const k of ['name','phone','email','address','links','notes','fileUrl'])item[k]=f[k];
      if(f.remove)item.file=null;
      if(f.file.name)item.file={name:f.file.name,dataUrl:await fileData(f.file,1572864)};
    }
    if(type==='deal'){
      Object.assign(item,{title:f.title,client:f.client,amount:money(f.amount),due:f.due,owner:f.owner,notes:f.notes,stage:f.stage,paid:f.stage==='won'?f.paid:''});
      if(item.stage==='won'&&(!item.paid||item.paid>day()))throw Error('Проверьте дату оплаты');
    }
    if(type==='task')Object.assign(item,{title:f.title,due:f.due,client:f.client,done:o?.done||false});
    const label=(o?edit+' · изменения':create)+' · '+(item.name||item.title)+(type==='deal'?' · '+stages[item.stage]:'');
    await change(data=>{
      if(o)data[key]=data[key].map(x=>x.id===id?item:x);else data[key].unshift(item);
      note(data,label,item.client??item.id);
    });
    if(type==='client'&&link==='first')editor({...ctx,db:ctx.fresh()},'deal','',item.id);
  });
}
export async function archive(ctx,id){
  const [type,key]=id.split(':'),collection=configs[type][0];
  await ctx.change(data=>{
    const obj=data[collection].find(x=>x.id===key);
    if(type==='client'&&!obj.archived&&(data.deals.some(d=>d.client===key&&!d.archived&&active(d))||data.tasks.some(t=>t.client===key&&!t.done&&!t.archived)))throw Error('Сначала завершите активные сделки и задачи клиента');
    obj.archived=!obj.archived;
    note(data,(obj.archived?'В архиве · ':'Восстановлено · ')+(obj.name||obj.title),obj.client??obj.id);
  });
}
export function filters({ui,sheet,render}){
  const f=ui[ui.tab],people=ui.tab===1;
  sheet('Фильтры и сортировка',select('Показать','mode',{all:'Все',active:people?'С активными сделками':'Активные',...(people?{none:'Без сделок'}:stages),archive:'Архив'},f.mode)+select('Сортировка','sort',{newest:'Сначала новые',name:'По алфавиту',amount:'По убыванию суммы',...(!people?{due:'Ближайший срок'}:{})},f.sort)+(!people?field('Ответственный','owner',f.owner):'')+btn('reset','Сбросить','soft'),v=>{Object.assign(f,v);delete f.columns;delete f.limit;render()},'Применить');
}
export function settings({db,sheet,change}){
  sheet('Профиль CRM',field('Имя в CRM','name',db.prefs.name)+field('Аватар до 1 МБ','image','','file','accept="image/png,image/jpeg,image/webp"')+'<label class="inline"><input type="checkbox" name="clear">Сбросить аватар CRM</label>',async f=>{
    const img=f.image.name?await fileData(f.image,1048576):f.clear?'':db.prefs.avatar;
    if(img&&!photo(img))throw Error('Нужно фото JPEG, PNG или WebP');
    await change(data=>Object.assign(data.prefs,{name:f.name,avatar:img}));
  });
}
