import {blank,legacy,validate} from './model.js';
let connection;
function database(){
  if(!connection)connection=new Promise((resolve,reject)=>{
    const req=indexedDB.open('atlant-crm-1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('spaces');
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Закройте другие вкладки CRM и повторите'));
    req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null};resolve(req.result)};
  });
  return connection;
}
export async function read(key){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const req=db.transaction('spaces').objectStore('spaces').get(key);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export async function write(key,state){
  validate(state.data);
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('spaces','readwrite'), store=tx.objectStore('spaces');
    const req=store.get(key), next={...state,v:state.v+1};
    let stale=false;
    req.onsuccess=()=>{
      if((req.result?.v||0)!==state.v){stale=true;tx.abort();return}
      store.put(next,key);
    };
    tx.oncomplete=()=>resolve(next);
    tx.onabort=()=>reject(Error(stale?'Данные изменились во второй вкладке. Обновите страницу.':'Запись не удалась. Проверьте свободное место.'));
  });
}
export async function start(key){
  const prev=await read(key);
  if(prev){validate(prev.data);return prev}
  const initial={data:blank(),v:0,rev:0,dirty:false};
  if(key==='guest'){
    try{
      const get=k=>JSON.parse(localStorage.getItem('atlant_crm_v3_'+k)||'null');
      const old=get('leads'),profile=get('profile'),goals=get('goals');
      if(old!==null||profile||goals){
        initial.data=legacy(old??[],profile,goals);
        return await write(key,initial);
      }
    }catch{initial.warning='Не удалось перенести v3. Исходные данные сохранены. Проверьте резервную копию v3.'}
  }
  return initial;
}
