import {day,rub,stages} from './model.js';
import {btn,icon,esc} from './ui.js';

const metrics={income:'Выручка',customers:'Клиенты',orders:'Сделки'};
const periods={7:'7 дней',30:'30 дней',12:'12 месяцев'};
const months=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'].map(s=>s[0].toUpperCase()+s.slice(1));
const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const format=(metric,n)=>metric==='income'?rub(n):String(n);
function scaleLabel(value,money){
  const n=money?value/100:value;
  if(n<1000)return money?rub(value):String(n);
  const [cut,suffix]=n>=1e9?[1e9,' млрд']:n>=1e6?[1e6,' млн']:[1e3,' тыс.'];
  return number.format(n/cut)+suffix;
}
const cache=new WeakMap();
export function series(db,period=7,today=day()){
  const m=period===12;
  const key=today+'/'+period;
  if(!cache.has(db))cache.set(db,new Map());
  const memo=cache.get(db);
  if(memo.has(key))return memo.get(key);
  const end=new Date(today+'T12:00:00'), buckets=new Map();
  const totals={income:0,orders:0,customers:0,paid:0};
  for(let i=period-1;i>=0;i--){
    const d=new Date(end);
    if(m){d.setDate(1);d.setMonth(d.getMonth()-i)}else d.setDate(d.getDate()-i);
    const date=day(d).slice(0,m?7:10);
    const mon=months[d.getMonth()];
    buckets.set(date,{date,label:m?mon+' '+String(d.getFullYear()).slice(-2):d.getDate()+' '+mon,income:0,customers:0,orders:0});
  }
  const bucket=date=>date<=today?buckets.get(date.slice(0,m?7:10)):undefined;
  const distribution=Object.fromEntries(Object.keys(stages).map(stage=>[stage,{count:0,sum:0}]));
  for(const d of db.deals){
    if(d.archived)continue;
    const created=bucket(day(new Date(d.created)));
    if(created){created.orders++;totals.orders++}
    const group=distribution[d.stage];group.count++;group.sum+=d.amount;
    if(d.stage==='won'){
      const paid=bucket(d.paid);
      if(paid){paid.income+=d.amount;totals.income+=d.amount;totals.paid++}
    }
  }
  for(const c of db.clients){
    if(c.archived)continue;
    const created=bucket(day(new Date(c.created)));
    if(created){created.customers++;totals.customers++}
  }
  const result={points:Array.from(buckets.values()),totals,distribution};
  if(memo.size>5)memo.clear();
  memo.set(key,result);return result;
}
const xFor=(i,n)=>Math.round((8+284*i/(n-1))*10)/10;
const yFor=(value,max)=>Math.round((91-81*value/(max||1))*10)/10;

function plot({points,totals},metric){
  const values=points.map(p=>p[metric]),peak=Math.max(...values);
  const xy=values.map((n,i)=>[xFor(i,values.length),yFor(n,peak)]);
  const last=xy.at(-1),line='M'+xy.map(pair=>pair.join(' ')).join('L');
  const area=`<defs><linearGradient id="spark" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fff" stop-opacity=".29"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}V91H8Z" fill="url(#spark)"/>
    <path d="${line}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${xy.map(([x,y],i)=>i===xy.length-1||xy.length===7?`<circle cx="${x}" cy="${y}" r="2.4" fill="#fff"/>`:'').join('')}
    <circle cx="${last[0]}" cy="${last[1]}" r="6" fill="#ffffff38"/>`;
  const width=values.length===30?6:values.length===12?12:14;
  const bars=xy.map(([x,y],i)=>`<rect x="${x-width/2}" y="${y}" width="${width}" height="${91-y}" rx="3" fill="${i===xy.length-1?'#fff':'#ffffffae'}"/>`).join('');
  const xLabels = [0,Math.floor((points.length-1)/2),points.length-1].map(i=>'<span>'+points[i].label+'</span>').join('');
  return `<div class="chart-main">
    <div class="chart-readout"><b id="chart-value">${format(metric,totals[metric])}</b><span id="chart-day">${peak?'За период':'Нет данных'}</span></div>
    <div class="plot-row">
      <div class="y-axis"><span>${peak?scaleLabel(peak,metric==='income'):''}</span><span>0</span></div>
      <div class="plot" role="slider" tabindex="0" aria-label="${metrics[metric]} по датам" aria-valuemin="0" aria-valuemax="${points.length}" aria-valuenow="0" aria-valuetext="За период · ${format(metric,totals[metric])}">
        <svg viewBox="0 0 300 102" preserveAspectRatio="none" aria-hidden="true">
          <path stroke="#ffffff28" stroke-dasharray="3 4" d="M0 10H300 M0 50H300 M0 91H300"/>
          ${metric==='income'||!peak?area:bars}
          <g class="cursor" visibility="hidden"><path d="M0 3V96" stroke="#fff9" stroke-dasharray="3 3"/><circle r="4" fill="black" stroke="white" stroke-width="2"/></g>
        </svg>
        <div class="x-axis">${xLabels}</div>
      </div>
    </div></div>`;
}
function toggle(action,values,selected){
  const ordered=values===periods?[7,30,12].map(n=>[String(n),periods[n]]):Object.entries(values);
  return ordered.map(([v,t])=>`<button type="button" data-act="${action}" data-id="${v}" aria-pressed="${String(selected)===v}">${esc(t)}</button>`).join('');
}
export function chart(db,ui){
  return `<div class="section"><h2>Статистика</h2>${btn('report','Подробнее '+icon('right',13),'link')}</div>
    <div class="glass chart">
      <div class="metric-switch">${toggle('metric',metrics,ui.metric)}</div>
      ${plot(series(db,ui.period),ui.metric)}
      <div class="period-switch">${toggle('period',periods,ui.period)}</div>
    </div>`;
}
const chartCache=new WeakMap();
export function updateChart(el,db,ui){
  for(const b of el.querySelectorAll('[aria-pressed]')){
    const selected=String(String(ui[b.dataset.act])===b.dataset.id);
    if(b.getAttribute('aria-pressed')!==selected)b.setAttribute('aria-pressed',selected);
  }
  const main=el.querySelector('.chart-main');
  const data=series(db,ui.period);
  let plots=chartCache.get(data);
  if(!plots){plots=new Map();chartCache.set(data,plots)}
  let node=plots.get(ui.metric)
  // Never reuse a graph left in an interactive state.
  if(!node||node.querySelector('.plot').getAttribute('aria-valuenow')!=='0'){
    const holder=document.createElement('template')
    holder.innerHTML=plot(data,ui.metric)
    node=holder.content.firstElementChild
    plots.set(ui.metric,node)
  }
  if(node!==main)main.replaceWith(node)
}
export function chartInteraction(root,source){
  let tracking,frame
  function flush(){
    frame=0
    if(tracking?.el.isConnected)show(tracking.el,tracking.index)
  }
  function show(el,idx){
    if(!root.contains(el))return;
    const {db,metric,period}=source(),{points,totals}=series(db,period);
    const i=Math.min(points.length-1,Math.max(-1,idx));
    if(el.getAttribute('aria-valuenow')===String(i+1))return;
    const point=points[i],cursor=el.querySelector('.cursor');
    const what=point?point.label:totals[metric]?'За период':'Нет данных',value=format(metric,(point||totals)[metric]);
    root.querySelector('#chart-value').textContent=value;
    root.querySelector('#chart-day').textContent=what;
    el.setAttribute('aria-valuenow',String(i+1));el.setAttribute('aria-valuetext',what+' · '+value);
    cursor.setAttribute('visibility',point?'visible':'hidden');
    if(point){
      const peak=Math.max(...points.map(p=>p[metric]));
      cursor.setAttribute('transform','translate('+xFor(i,points.length)+' 0)');
      cursor.querySelector('circle').setAttribute('cy',yFor(point[metric],peak));
    }
  }
  function move(e){
    if(e.pointerId!==tracking?.id||!tracking.el.isConnected)return;
    const {el,box}=tracking;
    tracking.index=Math.round(((e.clientX-box.left)*300/box.width-8)/284*(source().period-1))
    if(!frame)frame=requestAnimationFrame(flush)
  }
  root.addEventListener('pointerdown',e=>{
    const el=e.target.closest('.plot');if(!el||!e.isPrimary||e.button!==0)return;
    tracking={el,box:el.getBoundingClientRect(),id:e.pointerId};
    el.setPointerCapture(e.pointerId);move(e);
  });
  root.addEventListener('pointermove',move,{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    root.addEventListener(name,e=>{
      if(e.pointerId!==tracking?.id)return;
      if(frame)cancelAnimationFrame(frame)
      frame=0
      const {el}=tracking;tracking=null;
      if(el.isConnected)show(el,-1);
    });
  }
  root.addEventListener('keydown',e=>{
    const el=e.target.closest('.plot');if(!el)return;
    const i=Number(el.getAttribute('aria-valuenow'))-1;
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:source().period-1,Escape:-1}[e.key];
    if(next!==undefined){e.preventDefault();show(el,next)}
  });
  root.addEventListener('focusout',e=>{if(e.target.matches('.plot'))show(e.target,-1)});
}
export function report(db,period){
  const {points,totals:t,distribution:dist}=series(db,period);
  const all=Object.values(dist).reduce((a,v)=>a+v.count,0);
  const average=t.paid?rub(Math.round(t.income/t.paid)):'—';
  const lines=Object.entries(stages).map(([k,name])=>{
    const {count,sum}=dist[k];
    const share=all?100*count/all:0;
    return btn('stage',`<span>${name} · ${count}</span><b>${rub(sum)}</b><svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" rx="1" fill="#fff1"/><rect width="${share}" height="4" rx="1" fill="white"/></svg>`,'breakdown',k);
  }).join('');
  return `<div class="report">
    <small>${points[0].label} — ${points.at(-1).label} · ${periods[period]}</small>
    <div class="figures">${[['Выручка',rub(t.income)],['Средний чек',average],['Новые клиенты',t.customers],['Новые сделки',t.orders]].map(([label,v])=>`<div><small>${label}</small><b>${v}</b></div>`).join('')}</div>
    <p>Оплат за период · ${t.paid}</p>
    <small>Выручка и средний чек по дате оплаты. Клиенты и сделки по дате создания.</small>
    <h3>Все сделки по этапам · ${all}</h3>
    <small>Доля по количеству сейчас, без архива</small>${lines}</div>`;
}
