import {day,rub,stages,photo} from './model.js';
const paths={
 home:'M3 10 12 3 21 10V20H15V14H9V20H3Z',
 people:'M15 20v-1a6 5 0 0 0-12 0v1 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4q6 3 0 6 M18 14q4 1 4 6',
 deal:'M3 7h18v13H3Z M9 7V4h6v3 M3 11q9 4 18 0 M12 12v3',
 user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
 down:'M6 9l6 6 6-6',plus:'M4 12h16M12 4v16',close:'M6 6l12 12M18 6 6 18',right:'M9 5l7 7-7 7',
 arrow:'M6 18 18 6H7M18 6v11',calendar:'M4 5h16v16H4Z M8 3v4M16 3v4M4 10h16 M8 14h2 M14 14h2 M8 17h2',
 check:'M5 12l5 5L20 6',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
 search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0 M16 16l5 5',
 filter:'M3 7h8m4 0h6M3 17h2m4 0h12 M11 5h4v4h-4zM5 15h4v4H5z',
 cloud:'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 0 8Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 upload:'M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5',
 target:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 edit:'M4 16 17 3l4 4-13 13H4Z M14 6l4 4',archive:'M3 4h18v5H3z M5 9v11h14V9M10 13h4',
 pulse:'M2 12h5l3-8 4 16 3-8h5',exit:'M10 4H4v16h6 M9 12h12l-5-5M21 12l-5 5'
};
export const icon=(name,size=21)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const btn=(act,html,cls='',id='',label='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}" ${label?'aria-label="'+esc(label)+'"':''}>${html}</button>`;
export const small=(act,ico,label,id='')=>btn(act,icon(ico),'round',id,label);
export const row=(act,ico,title,value='',id='')=>btn(act,`${icon(ico)}<span>${esc(title)}</span><small>${esc(value)}</small>${icon('right',15)}`,'row',id);
export const initials=name=>esc((name||'А').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase());
export const avatar=(name,src)=>`<span class="avatar">${photo(src)?'<img alt="" src="'+esc(src)+'">':initials(name)}</span>`;
const shortDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'});
const longDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric'});
export function when(d){
  if(!d)return '';
  const now=day();
  if(d===now)return 'Сегодня';
  return (d.slice(0,4)===now.slice(0,4)?shortDate:longDate).format(new Date(d+'T12:00:00'));
}
export const dateText=value=>value?longDate.format(new Date(value+'T12:00:00')):'Выберите дату';
export function field(title,key,value='',type='text',extra=''){
  const picker=type==='file'||type==='date';
  const face=picker?`<span class="picker-face" aria-hidden="true"><span>${type==='date'?dateText(value):'Выберите файл'}</span>${icon(type==='date'?'calendar':'upload',17)}</span>`:'';
  return `<label class="field"><span>${title}</span><span class="control${picker?' picker':''}">${face}<input name="${key}" type="${type}" value="${esc(value)}" maxlength="250" ${extra}></span></label>`;
}
export const area=(title,key,value='')=>`<label class="field"><span>${title}</span><textarea rows="2" maxlength="10000" name="${key}">${esc(value)}</textarea></label>`;
export const select=(title,key,options,value='',extra='')=>`<label class="field"><span>${title}</span><span class="control dropdown"><select name="${key}" ${extra}>${Object.entries(options).map(([v,t])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(t)}</option>`).join('')}</select>${icon('down',17)}</span></label>`;
export const empty=(ico,title,detail,cta='')=>`<div class="empty">${icon(ico,26)}<strong>${title}</strong><small>${detail}</small>${cta}</div>`;
export const tag=d=>`<span class="tag s-${d.stage}">${stages[d.stage]}</span>`;
export const title=(text,action='')=>`<div class="section"><h2>${text}</h2>${action}</div>`;
export const tabs=[['home','Главная'],['people','Клиенты'],['deal','Сделки'],['user','Профиль']];
export const path=(raw)=>{
  if(!raw)return '';
  try{
    const s=raw.trim(),url=new URL(s.startsWith('@')?'https://t.me/'+encodeURIComponent(s.slice(1)):/^https?:\/\//i.test(s)?s:'https://'+s);
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';
  }catch{return ''}
};
export function download(data,name,type='application/json'){
  const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function fileData(file,limit){
  if(file.size>limit)throw Error('Файл слишком большой');
  return new Promise((resolve,reject)=>{
    const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Не удалось открыть файл'));r.readAsDataURL(file);
  });
}
