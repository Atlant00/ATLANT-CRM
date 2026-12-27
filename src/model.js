export const stages = {new:'Новая',talk:'Переговоры',work:'В работе',hold:'Пауза',won:'Оплачена',lost:'Отказ'};
export const active = d => ['new','talk','work'].includes(d.stage);
export const uid = () => crypto.randomUUID();
export function day(date=new Date()){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function money(value){
  const n=String(value??'').trim().replace(/\s/g,'').replace(',','.')||'0';
  if(!/^\d{1,11}(\.\d{1,2})?$/.test(n)) throw Error('Введите сумму в рублях, например 12500,50');
  return Math.round(Number(n)*100);
}
const grouped=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
export const rub=n=>{
  const whole=grouped.format(Math.trunc(Math.abs(n)/100))
  const part=Math.abs(n)%100
  return (n<0?'−':'')+whole+(part?'.'+String(part).padStart(2,'0'):'')+' ₽'
};
export const blank = () => ({version:1, clients:[], deals:[], tasks:[], events:[],
  prefs:{name:'',avatar:'',target:0,lite:false},legacy:false});
export function stats(db,today=day()){
  const month=today.slice(0,7);
  let customers=0,open=0,portfolio=0,revenue=0,paid=0;
  for(const c of db.clients)if(!c.archived)customers++;
  for(const d of db.deals){
    if(d.archived)continue;
    if(active(d)){open++;portfolio+=d.amount}
    else if(d.stage==='won'&&d.paid<=today&&d.paid.startsWith(month)){
      paid++;revenue+=d.amount;
    }
  }
  return {customers,open,portfolio,revenue,paid};
}
export function note(db,title,client='',kind='event'){
  db.events.unshift({id:uid(),title,client,kind,at:Date.now()});
}
function check(ok){if(!ok)throw Error('Проверьте формат данных, даты и связи записей. Изменения не сохранены.')}
const validId = id=>typeof id==='string'&&/^[\w-]{1,100}$/.test(id);
const amount = n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999999999;
const validDate = s=>s===''||(/^\d{4}-\d\d-\d\d$/.test(s)&&day(new Date(s+'T12:00:00'))===s);
const fields=(o,keys)=>keys.split(' ').every(k=>typeof o[k]==='string'&&o[k].length<=50000);
const time = t=>Number.isSafeInteger(t)&&t>0&&t<8640000000000000;
export const photo=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)&&s.length<3000000;
export function validate(db){
  check(db?.version===1&&db.prefs&&fields(db.prefs,'name')&&amount(db.prefs.target)&&typeof db.prefs.lite==='boolean'&&(db.prefs.avatar===''||photo(db.prefs.avatar)));
  const ids=new Set(),people=new Set();
  for(const key of ['clients','deals','tasks','events']){
    check(Array.isArray(db[key]));
    for(const o of db[key]){
      check(o&&validId(o.id)&&!ids.has(o.id));ids.add(o.id);
      if(key!=='events')check(typeof o.archived==='boolean'&&time(o.created));
      if(key==='clients'){
        check(fields(o,'name phone email address links notes fileUrl')&&o.name.trim());
        if(o.file)check(fields(o.file,'name')&&typeof o.file.dataUrl==='string'&&/^data:[^,]*;base64,[a-z0-9+/=]*$/i.test(o.file.dataUrl)&&o.file.dataUrl.length<=2500000);
        people.add(o.id);continue;
      }
      check(typeof o.client==='string'&&(people.has(o.client)||(!o.client&&key!=='deals'))&&fields(o,'title')&&o.title.trim());
      if(key==='events')check(time(o.at)&&['event','contact'].includes(o.kind));
      if(key==='deals')check(fields(o,'stage owner due paid notes')&&Object.hasOwn(stages,o.stage)&&validDate(o.due)&&validDate(o.paid)&&(o.stage==='won')===!!o.paid&&amount(o.amount));
      if(key==='tasks')check(fields(o,'due')&&validDate(o.due)&&o.due&&typeof o.done==='boolean');
    }
  }
  check(Number.isSafeInteger(db.deals.reduce((s,d)=>s+d.amount,0)));
  return db;
}
export function legacy(rows,profile={},goals={}){
  check(Array.isArray(rows));const db=blank();db.legacy=true;
  db.prefs.name=String(profile?.name||'');
  if(photo(profile?.avatar))db.prefs.avatar=profile.avatar;
  db.prefs.target=money(goals?.revenueTarget);
  for(const r of rows){
    check(typeof r?.name==='string'&&r.name.trim());
    const client=uid(),created=time(r.createdAt)?r.createdAt:Date.now(),base={created,archived:false};
    const c={...base,id:client,name:r.name,phone:r.phone??'',email:r.email??'',address:r.address??'',links:r.links??'',notes:r.notes??'',fileUrl:r.fileUrl??'',file:r.fileData||null};
    db.clients.push(c);
    if(r.project||r.price||r.status&&r.status!=='cold'){
      const stage=new Map([['warm','talk'],['process','work'],['frozen','hold']]).get(r.status)||'new';
      db.deals.push({...base,id:uid(),client,title:r.project||r.name,stage,amount:money(r.price),due:'',paid:'',owner:'',notes:''});
    }
    if(r.nextContact)db.tasks.push({...base,id:uid(),client,title:'Связаться · '+r.name,due:r.nextContact.slice(0,10),done:false});
  }
  return validate(db);
}
export const unpack=obj=>Array.isArray(obj)?legacy(obj):validate(obj);
export function merge(db,incoming){
  validate(incoming);
  for(const k of ['clients','deals','tasks','events']){
    const ids=new Map(db[k].map(o=>[o.id,JSON.stringify(o)]));
    for(const o of incoming[k]){
      if(!ids.has(o.id))db[k].push(o);
      else if(ids.get(o.id)!==JSON.stringify(o))throw Error('Есть разные версии одной записи. Сначала сохраните обе копии.');
    }
  }
  db.events.sort((a,b)=>b.at-a.at);
  if(!db.prefs.name)db.prefs.name=incoming.prefs.name;
  if(!db.prefs.avatar)db.prefs.avatar=incoming.prefs.avatar;
  if(!db.prefs.target)db.prefs.target=incoming.prefs.target;
  return validate(db);
}
export function csv(db){
  const cell=v=>{let s=String(v??'');if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
  const rows=[['Клиент','Телефон','Почта','Сделка','Этап','Рубли','Срок','Оплата','Ответственный','Архив']];
  const byClient=new Map();
  for(const d of db.deals){
    if(!byClient.has(d.client))byClient.set(d.client,[]);
    byClient.get(d.client).push(d);
  }
  for(const c of db.clients){
    const related=byClient.get(c.id)||[];
    for(const d of related.length?related:[null])rows.push([c.name,c.phone,c.email,d?.title,d?stages[d.stage]:'',d?(d.amount/100).toFixed(2).replace('.',','):'',d?.due,d?.paid,d?.owner,d?.archived||c.archived?'Да':'']);
  }
  return '\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n');
}
