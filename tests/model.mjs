import assert from 'node:assert/strict';
import {blank,legacy,unpack,merge,money,stats,csv,validate} from '../src/model.js';
import {exchange} from '../src/cloud.js';
import {inflateSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
for(const size of [180,192,512]){
  const img=readFileSync('assets/icon-'+size+'.png');
  assert.equal(inflateSync(img.subarray(41,41+img.readUInt32BE(33))).length,size*(size+1));
}
assert.equal(money('10 250,45'),1025045);
for(const x of ['-2','0.001','1e3','1.2.3','Infinity'])assert.throws(()=>money(x));
const row={name:'Тест',price:315.91,status:'warm',nextContact:'2026-12-29',phone:'+70000000000'};
const db=legacy([row,{name:'Ещё один'}],{name:'Я'},{revenueTarget:3000});
assert.equal(db.prefs.target,300000);
assert.equal(db.deals[0].client,db.clients[0].id);
assert.equal(db.tasks[0].client,db.clients[0].id);
assert.deepEqual(stats(db),{customers:2,open:1,portfolio:31591,revenue:0,paid:0});
Object.assign(db.deals[0],{stage:'won',paid:'2026-12-01'});
assert.equal(stats(db,'2026-12-31').revenue,31591);
assert.equal(stats(db,'2027-01-01').revenue,0);
assert.throws(()=>unpack([null]));
assert.throws(()=>validate({...db,clients:[]}));
assert.throws(()=>validate({...db,clients:[...db.clients,db.clients[0]]}));
assert.match(csv(db),/'\+70000000000/);
const copy=merge(blank(),JSON.parse(JSON.stringify(db)));
merge(copy,db);assert.equal(copy.clients.length,2);
assert.throws(()=>merge(copy,{...db,clients:db.clients.map(c=>({...c,name:'Изменено'}))}));
const state={data:db,v:1,rev:0,dirty:true};
let rows=[],writes=0;
global.fetch=async(url,o)=>{
  if(o.method!=='GET'){writes++;rows=[JSON.parse(o.body)]}
  return new Response(JSON.stringify(rows));
};
const res=await exchange(state,'1','test');
assert.equal(res.next.dirty,false);
assert.equal((await exchange(state,'1','test')).conflict,true);
assert.equal((await exchange({...state,dirty:false},'1','test')).next.rev,1);
assert.equal(writes,1);
console.log('model, migration, validation, icons, cloud conflict OK');
