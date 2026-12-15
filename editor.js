"use strict";
if(window.top!==window)throw Error('Редактор доступен только в отдельной вкладке');
const $=id=>document.getElementById(id), auth=$('auth'), owner='pmirhsss05',repo='/repos/'+owner+'/forma-portfolio', prefix='window.portfolioData=',enc=new TextEncoder(),random=n=>crypto.getRandomValues(new Uint8Array(n));
const statusText=t=>$('status').textContent=t;
let token='',items=[],revision='',draft,db,timer,urls=[],editing=false;
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=24576)s+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));return s}
async function api(path,body){
 const res=await fetch('https://api.github.com'+(path==='/user'?'':repo)+path,{method:!body?'GET':path.startsWith('/git/refs/')?'PATCH':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},cache:'no-store',redirect:'error',body:body?JSON.stringify(body):undefined});
 if(!res.ok)throw Error(({401:'Проверь ключ GitHub и срок его действия.',403:'Нет доступа. Проверь разрешение Contents → Read and write и лимит GitHub.',409:'Есть другая версия. Перезагрузи страницу.',422:'GitHub отклонил публикацию. Проверь актуальность проекта и права.'})[res.status]||'GitHub вернул ошибку '+res.status);
 return res.json()
}
function setup(on){$('setup').hidden=!on;auth.elements.token.required=on;$('reconnect').hidden=on;auth.elements.password.autocomplete=on?'new-password':'current-password'}
setup(!localStorage.portfolioVault);
$('reconnect').onclick=()=>setup(true);
$('logout').onclick=()=>location.reload();
async function readData(){
 const head=await api('/git/ref/heads/main'),sha=head.object.sha;
 const file=await api('/contents/portfolio-data.js?ref='+sha);
 const raw=new TextDecoder().decode(Uint8Array.from(atob(file.content),v=>v.charCodeAt(0))).trim();
 if(!raw.startsWith(prefix))throw Error('Неизвестный формат каталога');
 const [catalog,overrides]=raw.slice(prefix.length,-1).split(';\nwindow.siteEdits=');
 return {items:JSON.parse(catalog),edits:overrides?JSON.parse(overrides):{},sha,revision:file.sha}
}
auth.onsubmit=async e=>{
 e.preventDefault();statusText('Проверяю доступ…');auth.querySelector('button').disabled=true;
 try{
 if(auth.elements.login.value.trim().toLowerCase()!==owner)throw Error('Проверь логин владельца портфолио');
 const fresh=!$('setup').hidden,box=fresh?{salt:[...random(16)],iv:[...random(12)]}:JSON.parse(localStorage.portfolioVault);
 const pass=await crypto.subtle.importKey('raw',enc.encode(auth.elements.password.value),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(box.salt),iterations:600000},pass,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const config={name:'AES-GCM',iv:new Uint8Array(box.iv)};
 if(fresh){
 token=auth.elements.token.value.trim();
 if(!token.startsWith('github_pat_'))throw Error('Нужен fine-grained token для одного репозитория.');
 box.data=[...new Uint8Array(await crypto.subtle.encrypt(config,key,enc.encode(token)))]
 }else{
 try{token=new TextDecoder().decode(await crypto.subtle.decrypt(config,key,new Uint8Array(box.data)))}catch{throw Error('Неверный пароль редактора')}
 }
 if((await api('/user')).login.toLowerCase()!==owner)throw Error('Ключ принадлежит другому аккаунту');
 const info=await readData();items=info.items;revision=info.revision;
 db=await new Promise((ok,no)=>{const req=indexedDB.open('forma-editor',1);req.onupgradeneeded=()=>req.result.createObjectStore('local');req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)});
 draft=await storage('get');localStorage.portfolioVault=JSON.stringify(box);auth.reset();auth.hidden=true;
 $('logout').hidden=$('studio').hidden=false;statusText('');openStudio(info);
 const previous=await storage('get','draft');
 if(previous&&!localStorage.studioImported&&previous.index===-1&&confirm('Импортировать черновик из старого редактора как новый проект?')){
 const adopt=file=>{
 if(!file||typeof file==='string')return file||'';
 const src='uploads/'+crypto.randomUUID()+'.'+file.type.split('/')[1];draft.files[src]=file;return src
 };
 const next={name:previous.name,description:previous.description,tags:previous.tags.split(',').map(t=>t.trim()).filter(Boolean),cover:adopt(previous.cover),blocks:previous.blocks};
 next.blocks.forEach(b=>{if(b.files&&b.type!=='video')b.files=b.files.map(adopt)});
 draft.items.push(next);changed();await save();localStorage.studioImported='1';go('p'+(5+draft.items.length))
 }
 }catch(err){token='';statusText(err.message)}finally{auth.querySelector('button').disabled=false}
};
function storage(action,slot='visual-v1'){
 return new Promise((ok,no)=>{
 const tx=db.transaction('local','readwrite'),s=tx.objectStore('local'),req=action==='put'?s.put(draft,slot):s[action](slot);
 tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error)
 })
}
const frame=$('stage'),historyStack=[],fileURLs=new Map();
let ctx,selected,activeBlock,dirty=false,afterLoad,uploadKey,saveQueue=Promise.resolve();
const names=['Kommo Night 2025','Arnold and Helga','New Year Postcard','What is pollinosis?','Moscow Postamat','Kommo — Motion Design'];
function openStudio(info){
 
 document.body.classList.add('open');
 if(!draft)draft={items:info.items,edits:info.edits,revision:info.revision,files:{}};
 else {dirty=true;$('save').textContent='Черновик восстановлен'}
 draft.edits.values||={};
 if(draft.revision!==info.revision)statusText('Каталог обновился. Этот черновик нельзя опубликовать поверх новой версии. Нажми сюда, чтобы загрузить свежую версию.');
 $('status').onclick=()=>{
 if(draft.revision!==revision&&confirm('Удалить локальный черновик и загрузить опубликованную версию?'))storage('delete').then(()=>location.reload());
 else statusText('')
 };
 go('home')
}
function currentLang(){return ctx?.doc.documentElement.lang==='ru'?'ru':'en'}
function menu(page){
 const list=$('pages');list.replaceChildren(new Option('Главная','home'),new Option('CV','cv'));
 [...names,...draft.items.map(x=>x.name)].forEach((name,i)=>{
 const v=draft.edits.values['card'+i+'/name'];
 list.add(new Option(v?.[currentLang()]||v?.en||v?.ru||name,'p'+i))
 });list.value=page
}
function go(page,scroll=0,target=null){
 afterLoad={scroll,target};ctx=null;selected=activeBlock=null;
 frame.src=page==='home'?'index.html':page==='cv'?'cv.html':'project.html?id='+Number(page.slice(1))
}
function reload(target){if(ctx)go(ctx.page,ctx.doc.defaultView.scrollY,target)}
$('pages').onchange=e=>go(e.target.value);
function checkpoint(){
 historyStack.push(structuredClone(draft));if(historyStack.length>24)historyStack.shift();
 $('undo').disabled=false
}
function save(){
 clearTimeout(timer);
 saveQueue=saveQueue.catch(()=>{}).then(()=>storage('put')).then(()=>{$('save').textContent='✓ В этом браузере'}).catch(()=>{statusText('Не удалось сохранить черновик. Проверь свободное место в браузере.')});
 return saveQueue
}
function changed(){
 dirty=true;$('save').textContent='Изменено';clearTimeout(timer);timer=setTimeout(save,400)
}
$('keep').onclick=save;
$('exit').onclick=async()=>{if(dirty)await save();location.reload()};
$('undo').onclick=()=>{
 if(!historyStack.length)return;
 draft=historyStack.pop();changed();$('undo').disabled=!historyStack.length;
 if(ctx&&Number(ctx.page.slice(1))>=6+draft.items.length)go('home');else reload()
};
$('undo').disabled=true;
function value(key){return draft.edits.values[key]||={}}
function fileURL(src){
 if(!draft.files[src])return src;
 if(!fileURLs.has(src))fileURLs.set(src,URL.createObjectURL(draft.files[src]));
 return fileURLs.get(src)
}
function path(id){return 'card'+id+'/'}
function getProjectId(){return Number(ctx.page.slice(1))}
function load(win){
 const edits=structuredClone(draft.edits);
 for(const v of Object.values(edits.values))if(v.src)v.src=fileURL(v.src);
 win.siteEdits=edits;
 win.portfolioData=draft.items.map(item=>({...structuredClone(item),cover:fileURL(item.cover)}))
}
function order(){
 const p=draft.edits[ctx.page]||={};
 p.extra||={};p.order||=[...ctx.groups.keys()];return p
}
function selectBlock(key){
 activeBlock=key;$('move').hidden=!key;
 if(key){const list=order().order;$('up').disabled=list.indexOf(key)<=0;$('down').disabled=list.indexOf(key)===list.length-1}
 if(ctx.media)for(const [id,row] of ctx.groups)for(const el of row)el.classList.toggle('picked',id===key)
}
function updateBar(){
 const project=!!ctx.media;
 $('tools').hidden=!portfolioStudio.editing;
 for(const id of ['add','cover','tags'])$(id).hidden=!project;
 $('coverPic').removeAttribute('src');
 if(project){
 const n=getProjectId(),src=draft.edits.values[path(n)+'cover']?.src||draft.items[n-6]?.cover;
 if(src)$('coverPic').src=fileURL(src)
 }
 $('format').hidden=true;$('move').hidden=true;$('hint').hidden=false;
 $('hint').textContent=project?'Выбери текст, картинку или блок':'Нажми на текст или картинку';
 $('mode').textContent=portfolioStudio.editing?'Превью':'Редактировать'
}
function selectText(obj){
 selected=obj;$('hint').hidden=true;$('format').hidden=false;
 const s=ctx.doc.defaultView.getComputedStyle(obj.el);
 $('fontFamily').value=s.fontFamily.split(',')[0].replaceAll('"','');
 $('fontWeight').value=s.fontWeight;
 $('fontSize').value=Math.round(parseFloat(s.fontSize));
 $('lineHeight').value=Math.round(100*parseFloat(s.lineHeight)/parseFloat(s.fontSize))||120;
 $('color').value='#'+s.color.match(/\d+/g).slice(0,3).map(v=>Number(v).toString(16).padStart(2,'0')).join('');
 $('link').hidden=!obj.el.matches('a')
}
for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','color']){
 $(k).onchange=()=>{
 if(!selected||!$(k).value||!$(k).checkValidity())return;
 checkpoint();const style=value(selected.key).style||={};
 style[k]=$(k).value+({fontSize:'px',lineHeight:'%'}[k]||'');selected.el.style[k]=style[k];changed()
 }
}
$('clearStyle').onclick=()=>{if(selected){checkpoint();delete value(selected.key).style;changed();reload()}};
$('link').onclick=()=>{
 const link=prompt('Адрес ссылки',selected.el.href);if(!link)return;
 if(!/^(https:\/\/|mailto:|tel:)/i.test(link))return statusText('Допустимы https://, mailto: и tel:');
 checkpoint();value(selected.key).href=link;selected.el.href=link;changed()
};
function choose(key){uploadKey=key;$('upload').value='';$('upload').click()}
$('cover').onclick=()=>choose(path(getProjectId())+'cover');
$('upload').onchange=async e=>{
 const file=e.target.files[0],key=uploadKey;if(!file)return;
 if(file.size>15*1024*1024||!['image/jpeg','image/webp','image/png','image/gif'].includes(file.type))return statusText('Выбери JPG, PNG, GIF или WebP до 15 МБ.');
 const img=new Image();img.src=URL.createObjectURL(file);
 try{await img.decode()}catch{return statusText('Не удалось прочитать картинку')}finally{URL.revokeObjectURL(img.src)}
 checkpoint();const src='uploads/'+crypto.randomUUID()+'.'+file.type.split('/')[1];draft.files[src]=file;value(key).src=src;
 if(/^card\d+\/cover$/.test(key)){
 const item=draft.items[Number(key.slice(4).split('/')[0])-6];if(item)item.cover=src
 }
 changed();reload(activeBlock)
};
function tags(obj){
 const input=prompt('Теги через запятую',Array.from(obj.el.children,x=>x.textContent).join(', '));
 if(input===null)return;
 checkpoint();const arr=input.split(',').map(t=>t.trim()).filter(Boolean);value(obj.key).tags=arr;
 const item=draft.items[Number(obj.key.slice(4).split('/')[0])-6];if(item)item.tags=arr;
 changed();reload()
}
$('tags').onclick=()=>tags(ctx.nodes.get(ctx.doc.querySelector('.case-tags')));
$('new').onclick=()=>{
 checkpoint();draft.items.push({name:'Новый проект',description:'Короткое описание проекта',tags:['3D'],cover:'',blocks:[]});changed();go('p'+(5+draft.items.length))
};
$('mode').onclick=()=>{portfolioStudio.editing=!portfolioStudio.editing;reload()};
$('add').onclick=()=>$('palette').showModal();
$('close').onclick=()=>$('palette').close();
for(const [type,icon,label] of [['heading','Aa','Заголовок и текст'],['accent','A','Крупный текст'],['body','¶','Текст'],['credits','≡','Роль и программы'],['photo1','▭','Фото'],['photo2','▯▯','Два фото'],['photo3','▥','Три фото'],['video','▷','Видео']]){
 const b=element('button');b.append(element('b','',icon),label);$('choices').append(b);
 b.onclick=()=>{
 checkpoint();const page=order(),key=crypto.randomUUID();
 page.extra[key]=type;page.order.splice(activeBlock?page.order.indexOf(activeBlock)+1:page.order.length,0,key);
 $('palette').close();changed();reload(key)
 }
}
function move(d){
 if(!activeBlock)return;
 const page=order(),i=page.order.indexOf(activeBlock);
 if(!d&&!confirm('Убрать выбранный блок?'))return;
 checkpoint();page.order.splice(i,1);
 if(d)page.order.splice(i+d,0,activeBlock);
 else{
 delete page.extra[activeBlock];
 for(const obj of ctx.nodes.values())if(ctx.groups.get(activeBlock).some(el=>el.contains(obj.el)))delete draft.edits.values[obj.key]
 }
 changed();reload(d?activeBlock:null)
}
$('up').onclick=()=>move(-1);$('down').onclick=()=>move(1);$('remove').onclick=()=>move(0);
function ready(data){
 ctx=data;selected=activeBlock=null;
 const {page,doc,nodes,groups,media,edit}=data;
 if(media&&page.startsWith('p'))doc.querySelector('#name').style.overflowWrap='anywhere';
 menu(page);updateBar();
 const pos=afterLoad;afterLoad=null;
 if(pos)doc.defaultView.scrollTo({top:pos.scroll,behavior:'instant'});
 if(!edit)return;
 doc.addEventListener('click',ev=>{
 const btn=ev.target.closest('[data-lang]');
 if(!btn)return;
 ev.stopImmediatePropagation();ev.preventDefault();
 localStorage.setItem('portfolio-language',btn.dataset.lang);reload()
 },true);
 if(page==='home'&&draft.edits.showreel)doc.querySelector('.screen').title='Изменить видео';
 const sheet=doc.createElement('style');sheet.textContent=`
 body,body *{cursor:auto!important}
 .playcursor,.case-dot,.cursor-echo{display:none!important}
 .grid .cover:hover,a:hover,button:hover{transform:none!important}
 [contenteditable]{cursor:text!important;outline-offset:3px;min-height:1em}
 [contenteditable]:hover,[data-studio]:hover{outline:1px dashed #88a6bb}
 [contenteditable]:focus{outline:2px solid #88b8ce}
 [contenteditable]:empty:before{content:attr(data-tip);opacity:.5}
 [data-studio]{cursor:pointer!important}
 .case-media>.picked{outline:2px solid #88b8ce;outline-offset:5px}
 .case-media:empty:after{content:"＋ Добавь первый блок в верхней панели";text-align:center;padding:80px 0;border:1px dashed #54291666}
 .studio-slot{display:grid;place-items:center;aspect-ratio:16/9;width:100%;border:1px dashed #54291666;background:#88b8ce22;border-radius:8px;cursor:pointer!important}
 .case-media figure{min-width:0}
 .case-media iframe{pointer-events:none}
 .portrait img[hidden]{display:none!important}
 .case-tags:empty:before{content:"＋ Теги"}
 `;doc.head.append(sheet);
 function blockFor(target){
 for(const [key,row] of groups)if(row.some(el=>el.contains(target)))return key;
 return null
 }
 function pickVideo(obj){
 const input=prompt('Ссылка на Vimeo или YouTube',obj.el.getAttribute('src')||'');if(!input)return;
 const url=videoUrl(input);if(!url)return statusText('Проверь ссылку на Vimeo или YouTube');
 checkpoint();value(obj.key).src=url;changed();reload(activeBlock)
 }
 const videoSurfaces=new Map();
 for(const obj of nodes.values()){
 const {el,key,kind}=obj;
 if(!el.isConnected)continue;
 if(kind==='text'){
 const target=el.querySelector('.locale-copy.is-current')||el;
 target.contentEditable='plaintext-only';target.style.overflowWrap='anywhere';target.style.pointerEvents='auto';
 target.dataset.tip=el.matches('figcaption')?'Подпись или ссылка':el.matches('h1,h2')?'Заголовок':'Введи текст';
 target.addEventListener('focus',()=>{selectBlock(blockFor(el));selectText(obj);checkpoint()});
 target.oninput=()=>{
 const l=currentLang(),t=target.innerText;value(key)[l]=t;
 if(/^card\d+\/(name|description)$/.test(key)){
 const [card,field]=key.split('/'),item=draft.items[Number(card.slice(4))-6];
 if(item&&(l==='en'||!value(key).en))item[field]=t;
 if(field==='name')menu(page)
 }
 changed()
 };
 }else{
 el.dataset.studio=kind;
 if(kind==='image'&&el.closest('.portrait'))el.parentNode.dataset.studio='image';
 if(kind==='video'||kind==='image'&&!el.getAttribute('src')){
 const slot=doc.createElement('button');slot.className='studio-slot';
 slot.textContent=kind==='video'?'▷  '+(el.getAttribute('src')||'Вставить видео'):'＋ Загрузить изображение';
 if(kind==='video'&&el.src){
 slot.style.cssText='position:absolute;inset:0;height:100%;aspect-ratio:auto;background:transparent;color:transparent';
 const holder=doc.createElement('div');holder.style.position='relative';el.before(holder);holder.append(el,slot);
 for(const row of groups.values()){const n=row.indexOf(el);if(n>=0)row[n]=holder}
 }else{el.hidden=true;el.after(slot)}
 videoSurfaces.set(slot,obj)
 }
 }
 }
 doc.addEventListener('click',e=>{
 const target=e.target;
 if(target.closest('.lang'))return;
 if(target.closest('.screen')){
 e.preventDefault();e.stopPropagation();
 const raw=prompt('Видео шоурила · Vimeo или YouTube. Очисти поле, чтобы вернуть исходный плеер.',draft.edits.showreel||'');
 if(raw===null)return;
 if(raw&&!videoUrl(raw))return statusText('Проверь ссылку на Vimeo или YouTube');
 checkpoint();draft.edits.showreel=raw;changed();reload();return
 }
 const key=blockFor(target);selectBlock(key);
 let obj=videoSurfaces.get(target);
 for(let el=target;el&&!obj;el=el.parentElement)obj=nodes.get(el);
 if(!obj&&target.closest('.portrait'))obj=nodes.get(doc.querySelector('.portrait img'));
 if(!obj){selected=null;$('format').hidden=true;$('hint').hidden=false;return}
 e.preventDefault();e.stopPropagation();
 if(obj.kind==='text'){selectText(obj);const t=obj.el.querySelector('.locale-copy.is-current')||obj.el;if(doc.activeElement!==t)t.focus({preventScroll:true});return}
 selected=null;$('format').hidden=true;$('hint').hidden=false;
 if(obj.kind==='image')choose(obj.key);
 if(obj.kind==='video')pickVideo(obj);
 if(obj.kind==='tags')tags(obj)
 },true);
 if(pos?.target&&groups.has(pos.target)){
 selectBlock(pos.target);groups.get(pos.target)[0].scrollIntoView({block:'center',behavior:'instant'})
 }
}
window.portfolioStudio={load,ready,editing:true};
$('publish').onclick=async()=>{
 if(!ctx)return;
 try{
 
 for(const [i,item] of draft.items.entries()){
 if(!item.cover||!item.name.trim()||item.name==='Новый проект'||item.description==='Короткое описание проекта'||!item.description.trim()||(!item.blocks.length&&!draft.edits['p'+(i+6)]?.order?.length))throw Error('Заполни название, описание, обложку и блоки проекта «'+item.name+'».')
 }
 for(const [p,config] of Object.entries(draft.edits)){
 for(const [id,type] of Object.entries(config.extra||{})){
 const get=k=>draft.edits.values[p+'/'+id+'/'+k];
 if(type==='video'||type.startsWith('photo')){
 for(let j=0;j<(Number(type.slice(-1))||1);j++)if(!get('asset'+j)?.src)throw Error('Добавь медиа в пустой блок проекта '+(Number(p.slice(1))+1)+' или убери его.')
 }else if(!['heading','body','1','3'].some(k=>get(k)?.en?.trim()||get(k)?.ru?.trim()))throw Error('Остался пустой текстовый блок в проекте '+(Number(p.slice(1))+1))
 }
 }
 if(!confirm('Опубликовать все изменения сайта? Тексты и файлы останутся в истории GitHub.'))return;
 $('studio').disabled=true;frame.inert=true;await save();statusText('Сверяю сайт…');
 const current=await readData();if(current.revision!==draft.revision)throw Error('Каталог обновился. Перезагрузи редактор.');
 const tree=[];
 async function blob(path,bytes){
 const result=await api('/git/blobs',{content:base64(bytes),encoding:'base64'});
 tree.push({path,mode:'100644',type:'blob',sha:result.sha})
 }
 const used=new Set(Object.values(draft.edits.values).map(v=>v.src));
 draft.items.forEach(item=>used.add(item.cover));
 for(const [src,file] of Object.entries(draft.files))if(used.has(src)){
 statusText('Загружаю изображение '+(tree.length+1)+'…');await blob(src,new Uint8Array(await file.arrayBuffer()))
 }
 statusText('Публикую…');
 const content=prefix+JSON.stringify(draft.items)+';\nwindow.siteEdits='+JSON.stringify(draft.edits)+';\n';
 await blob('portfolio-data.js',enc.encode(content));
 const next=await api('/git/trees',{base_tree:current.sha,tree});
 const commit=await api('/git/commits',{tree:next.sha,parents:[current.sha],message:'Update portfolio from visual editor'});
 await api('/git/refs/heads/main',{sha:commit.sha,force:false});
 revision=draft.revision=tree.at(-1).sha;dirty=false;historyStack.length=0;$('undo').disabled=true;
 await storage('delete');$('save').textContent='Отправлено на публикацию';
 statusText('Изменения в GitHub. Render обновит сайт после сборки. Нажми, чтобы закрыть.');
 }catch(err){statusText(err.message)}finally{$('studio').disabled=false;frame.inert=false}
};
