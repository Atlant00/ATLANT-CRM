import assert from 'node:assert/strict';
import {blank,legacy,unpack,merge,money,stats,csv,validate} from '../src/model.js';
import {exchange,accountNumber} from '../src/cloud.js';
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
const later={...db,deals:[{...db.deals[0],paid:'2026-12-25'}]};
assert.equal(stats(later,'2026-12-24').revenue,0);
assert.equal(stats(later,'2026-12-25').revenue,31591);
assert.throws(()=>unpack([null]));
assert.throws(()=>validate({...db,clients:[]}));
assert.throws(()=>validate({...db,clients:[...db.clients,db.clients[0]]}));
assert.match(csv(db),/'\+70000000000/);
const copy=merge(blank(),JSON.parse(JSON.stringify(db)));
merge(copy,db);assert.equal(copy.clients.length,2);
assert.throws(()=>merge(copy,{...db,clients:db.clients.map(c=>({...c,name:'Изменено'}))}));
for(const [number,label] of [[1,'ID:000001'],[12,'ID:000012'],[1000000,'ID:1000000'],[0,''],[null,'']]){
  global.fetch=async()=>new Response(JSON.stringify([{number}]));
  assert.equal(await accountNumber('00000000-0000-0000-0000-000000000001','test'),label);
}
const state={data:db,v:1,rev:0,dirty:true};
let rows=[],writes=0;
global.fetch=async(url,o)=>{
  if(o.method!=='GET'){writes++;rows=[JSON.parse(o.body)]}
  return new Response(JSON.stringify(rows));
};
const res=await exchange(state,'1','test');
assert.equal(res.next.dirty,false);
const retry=await exchange(state,'1','test');
assert.equal(retry.next.dirty,false);
assert.equal(retry.next.rev,1);
const divergent=structuredClone(state);
divergent.data.clients[0].name='Changed offline';
assert.equal((await exchange(divergent,'1','test')).conflict,true);
assert.equal((await exchange({...state,dirty:false},'1','test')).next.rev,1);
assert.equal(writes,1);
console.log('model, migration, validation, icons, cloud conflict OK');

import {series} from '../src/analytics.js';
const analytics=blank();
const created=new Date(2026,11,26,0,10).getTime();
analytics.clients.push({created},{created,archived:true});
analytics.deals.push(
 {stage:'won',amount:3545,paid:'2026-12-26',created},
 {stage:'won',amount:1100,paid:'2026-12-20',created},
 {stage:'won',amount:5000,paid:'2026-12-19',created},
 {stage:'lost',amount:30000,created},
 {stage:'work',amount:20000,created},
 {stage:'won',amount:98765,paid:'2026-12-26',created,archived:true}
);
const week=series(analytics,7,'2026-12-26');
assert.deepEqual(week.totals,{customers:1,orders:5,income:4645,paid:2});
assert.equal(week.points[0].income,1100);
assert.deepEqual(week.distribution.work,{sum:20000,count:1});
assert.equal(series(analytics,30,'2026-12-26').totals.income,9645);
assert.equal(series(analytics,12,'2027-01-03').points[10].income,9645);
assert.equal(series(analytics,12,'2027-01-31').points[0].date,'2026-02');
assert.equal(series(analytics,7,'2028-03-01').points[5].date,'2028-02-29');
console.log('Report periods, leap day, stage totals, paid dates and archived records OK');
