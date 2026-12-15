(()=>{
'use strict';
const doc=document,home=doc.body.classList.contains('index'),cv=doc.body.classList.contains('cv');
const page=home?'home':cv?'cv':'p'+id,media=doc.querySelector('.case-media');
let bridge;
try{if(parent!==window)bridge=parent.portfolioStudio}catch{}
const edit=!!bridge?.editing,sets=window.siteEdits,pageData=sets[page]||{},language=()=>doc.documentElement.lang;
if(!bridge&&!Object.keys(sets).length)return;
const nodes=new Map(),groups=new Map();
const add=(el,key,kind='text')=>{
 if(!el)return;
 const obj={el,key,kind};nodes.set(el,obj);return obj
};
function scan(root,path){
 let i=0;
 for(const el of [root,...root.querySelectorAll('*')]){
 if(el.closest('script,style,.lang,.case-pager,.playcursor,.filters,.cursor-echo,.case-floating,#cv-sticky,.screen,.cv-highlight,svg')||el.matches('.locale-copy'))continue;
 if(el.matches('img,iframe')){add(el,path+'/media'+i++,el.tagName==='IMG'?'image':'video');continue}
 if(el.matches('[data-ru],[data-case-en],h1,h2,h3,h4,p,li,figcaption,.stat>b,.hero-meta span,.case-credits>div,.tags>span,.summary,.date,.footer-links a,.nav a,.about-cv,.pill,.cv-hero span')&&!el.closest('.case-tags')&&!el.querySelector('img,iframe')){
 if(el.matches('figcaption')&&el.querySelector('a'))add(el.querySelector('a'),path+'/t'+i++);
 else add(el,path+'/t'+i++)
 }
 }
}
if(home){
 if(sets.showreel&&videoUrl(sets.showreel)&&!edit){
 const btn=doc.querySelector('.screen');
 btn.addEventListener('click',ev=>{
 ev.preventDefault();ev.stopImmediatePropagation();
 const player=element('iframe');const url=new URL(videoUrl(sets.showreel));url.searchParams.set('autoplay','1');
 player.src=url.href;player.allowFullscreen=true;player.title='Showreel';player.allow='autoplay; fullscreen; picture-in-picture';player.style.aspectRatio='16/9';
 btn.replaceWith(player);doc.querySelector('.playcursor').classList.remove('tracking','visible')
 },true)
 }
 doc.querySelectorAll('.project').forEach(card=>{
 const n=Number(new URL(card.querySelector('a').href).searchParams.get('id'));
 add(card.querySelector('img'),'card'+n+'/cover','image');
 add(card.querySelector('h3'),'card'+n+'/name');add(card.querySelector('.summary'),'card'+n+'/description');
 add(card.querySelector('.tags'),'card'+n+'/tags','tags')
 });
 for(const key of ['header','.hero-meta','#about','footer','#portfolio>h2'])scan(doc.querySelector(key),key)
}else if(cv){
 scan(doc.querySelector('main'),'cv');scan(doc.querySelector('footer'),'footer')
}else{
 add(doc.querySelector('#name'),'card'+id+'/name');
 add(doc.querySelector('.case-intro>:last-child'),'card'+id+'/description');
 add(doc.querySelector('.case-tags'),'card'+id+'/tags','tags');
 scan(doc.querySelector('footer'),'footer');
 let last;
 for(const [i,el] of [...media.children].entries()){
 const key=el.matches('.mechanism-note')&&last?last:'b'+i;
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push(el);last=key;scan(el,page+'/b'+i)
 }
 for(const [key,type] of Object.entries(pageData.extra||{})){
 const row=[],make=(tag,cls,field,kind='text')=>{const el=element(tag,cls);add(el,page+'/'+key+'/'+field,kind);return el};
 if(type==='heading'||type==='accent')row.push(make('h2','accent','heading'));
 if(type==='heading'||type==='body')row.push(make('p',type==='heading'?'mechanism-note':'case-copy','body'));
 if(type==='credits'){
 const box=element('div','case-credits');
 for(const [i,v] of ['My role','','Software',''].entries()){const e=make('div','',i);e.textContent=v;box.append(e)}
 row.push(box)
 }
 if(type==='video'||type.startsWith('photo')){
 const count=Number(type.slice(-1))||1,box=element('div',count===1?'single-media':'case-media-grid'+(count===3?' story-triple':''));
 box.style.alignItems='start';
 for(let i=0;i<count;i++){
 const fig=element('figure'),video=type==='video',e=make(video?'iframe':'img','','asset'+i,video?'video':'image');
 if(video){e.allowFullscreen=true;e.allow='autoplay; fullscreen; picture-in-picture';e.title='Video'}else e.alt='';
 const caption=make('figcaption','','caption'+i);caption.style.marginTop='8px';fig.append(e,caption);box.append(fig)
 }
 row.push(box)
 }
 groups.set(key,row)
 }
 if(pageData.order){
 for(const el of [...media.children])el.remove();
 for(const key of pageData.order)media.append(...(groups.get(key)||[]))
 }
}
const values=sets.values||{};
function apply(obj){
 const {key,el,kind}=obj,v=values[key]||{},l=language();
 const value=v[l]??((key.startsWith('card')&&Number(key.slice(4).split('/')[0])>=6)||/^p[0-9]+\/[0-9a-f]{8}-/.test(key)?v.en??v.ru:undefined);
 if(v.src&&el.getAttribute('src')!==v.src){
 el.dataset.replaced='1';el.hidden=false;el.src=v.src;
 if(el.closest('.portrait'))el.parentNode.replaceChildren(el)
 }
 if(v.href&&/^(https:\/\/|mailto:|tel:)/i.test(v.href))el.href=v.href;
 if(kind==='tags'&&v.tags)el.replaceChildren(...v.tags.map(t=>element('span','',t)));
 if(kind==='text'&&value!==undefined){
 const target=el.querySelector('.locale-copy.is-current')||el;
 target.textContent=value;target.style.whiteSpace='pre-line';target.style.overflowWrap='anywhere';
 if(!edit&&el.matches('figcaption')&&/^https:\/\//i.test(value)){const link=element('a','',value);link.href=value;link.target='_blank';link.rel='noopener';el.replaceChildren(link)}
 }
 if(!edit&&key.startsWith(page+'/')&&/^[0-9a-f]{8}-/.test(key.split('/')[1])&&kind==='text'&&!el.closest('.case-credits'))el.hidden=!el.textContent.trim();
 if(el.matches('figcaption'))el.hidden=!edit&&!el.textContent;
 if(v.style)for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','color','textAlign','letterSpacing'])if(v.style[k])el.style[k]=v.style[k];
}
function refresh(){
 nodes.forEach(apply);
 if(media){
 const title=doc.querySelector('#name').textContent;
 if(values['card'+id+'/name'])doc.title=title+' — Kseniia Denisova';
 for(const a of doc.querySelectorAll('.case-pager a')){
 const n=new URL(a.href).searchParams.get('id'),v=values['card'+n+'/name'],t=v?.[language()]??(Number(n)>=6?v?.en??v?.ru:null);
 if(t)a.querySelector('span:not([aria-hidden])').textContent=t
 }
 }
}
refresh();
new MutationObserver(()=>queueMicrotask(refresh)).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
if(!bridge)return;
bridge.ready({page,groups,nodes,doc,media,apply,edit});
})();
