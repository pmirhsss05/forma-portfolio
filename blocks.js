"use strict";
window.portfolioData ||= [];
window.siteEdits ||= {};
if(parent!==window){
 try{if(parent.portfolioStudio)parent.portfolioStudio.load(window)}catch{}
}
function element(tag,cls='',value=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=value;return e
}
function videoUrl(raw){
 try{
 const u=new URL(raw.trim()),host=u.hostname.replace(/^www\./,''),parts=u.pathname.split('/').filter(Boolean);
 if(u.protocol!=='https:')return '';
 if(['vimeo.com','player.vimeo.com'].includes(host)){
 const i=parts.findIndex(v=>/^\d+$/.test(v)),h=u.searchParams.get('h')||parts[i+1];
 if(i>=0)return 'https://player.vimeo.com/video/'+parts[i]+(h&&/^[a-z0-9]+$/i.test(h)?'?h='+h:'')+'#t=0s'
 }
 if(['youtube.com','m.youtube.com','youtu.be','youtube-nocookie.com'].includes(host)){
 const code=u.searchParams.get('v')||(host==='youtu.be'?parts[0]:parts[1]);
 if(/^[\w-]{11}$/.test(code||''))return 'https://www.youtube-nocookie.com/embed/'+code
 }
 }catch{}
 return ''
}
function addCards(){
 portfolioData.forEach((item,i)=>{
 const card=element('article','project'),link=element('a','cover'),img=element('img'),tags=element('div','tags');
 link.href='project.html?id='+(6+i);img.src=item.cover;img.alt=item.name;img.loading='lazy';link.append(img);
 for(const t of item.tags)tags.append(element('span','',t));
 card.append(link,element('h3','',item.name),element('p','summary',item.description),tags);
 document.querySelector('.grid').prepend(card)
 })
}
function showCase(item){
 const desc=document.querySelector('#description'),media=element('section','case-media');
 desc.closest('.case-intro').after(media);
 function sync(){desc.textContent=item.description}
 sync();new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 for(const b of item.blocks){
 if(b.type==='credits'){
 const box=element('div','case-credits');
 if(b.role)box.append(element('div','','My role'),element('div','',b.role));
 if(b.tools)box.append(element('div','','Software'),element('div','',b.tools));
 media.append(box)
 }else if(b.files){
 const row=element('div',b.files.length===1?'single-media':'case-media-grid'+(b.files.length===3?' story-triple':''));
 row.style.alignItems='start';
 b.files.forEach((src,i)=>{
 const fig=element('figure'),cap=b.captions[i];
 if(b.type==='video'){
 const v=element('iframe');v.src=videoUrl(src);v.title=cap||item.name;v.allowFullscreen=true;v.allow='autoplay; fullscreen; picture-in-picture';fig.append(v)
 }else{
 const img=element('img');img.src=src;img.alt=cap||item.name;fig.append(img)
 }
 if(cap){const c=element('figcaption');c.style.marginTop='8px';
 if(/^https:\/\//i.test(cap)){const a=element('a','',cap);a.href=cap;a.target='_blank';a.rel='noopener noreferrer';c.append(a)}else c.textContent=cap;
 fig.append(c)}
 row.append(fig)
 });
 media.append(row)
 }else{
 if(b.title)media.append(element('h2','accent',b.title));
 if(b.text)media.append(element('p',b.title?'mechanism-note':'case-copy',b.text))
 }
 }
 for(const node of [desc,media]){node.style.overflowWrap='anywhere';node.style.whiteSpace='pre-line'}
}

// Shared titles for portfolio cards, case pages and navigation.
const portfolioTitles = [
  [
    "Kommo Night intro",
    "Заставка для Kommo Night"
  ],
  [
    "3D promo video “Arnold and Helga”",
    "3D-проморолик «Арнольд и Хельга»"
  ],
  [
    "Animated card “New Year's Fair”",
    "Анимационная открытка «Новогодняя ярмарка»"
  ],
  [
    "Explainer “What is pollinosis?”",
    "Эксплейнер «Что такое поллиноз?»"
  ],
  [
    "Content for Moscow Postamat",
    "Контент для «Московского постамата»"
  ],
  [
    "Brand & Product Motion for Kommo",
    "Kommo — анимация для бренда и продукта"
  ]
];
function portfolioTitle(i,lang,fallback){
 const saved=window.siteEdits.values?.['card'+i+'/name'];
 return saved?.[lang] || portfolioTitles[i]?.[lang==='ru'?1:0] || fallback
}
