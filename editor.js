"use strict";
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
 return {items:JSON.parse(raw.slice(prefix.length,-1)),sha,revision:file.sha}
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
 $('logout').hidden=$('studio').hidden=false;statusText('');catalog();if(draft)render()
 }catch(err){token='';statusText(err.message)}finally{auth.querySelector('button').disabled=false}
};
function storage(action){
 return new Promise((ok,no)=>{
 const tx=db.transaction('local','readwrite'),s=tx.objectStore('local'),req=action==='put'?s.put(draft,'draft'):s[action]('draft');
 tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error)
 })
}
function save(){
 editing=true;$('save').textContent='Сохранение…';clearTimeout(timer);
 timer=setTimeout(async()=>{try{await storage('put');$('save').textContent='Черновик в этом браузере'}catch{$('save').textContent='Не удалось сохранить черновик'}},180)
}
function button(parent,label,fn){const b=element('button','',label);b.onclick=fn;parent.append(b);return b}
function catalog(){
 const node=$('catalog');node.replaceChildren();
 function start(i){
 if(draft&&editing&&!confirm('Заменить текущий черновик?'))return;
 draft=i<0?{name:'',description:'',tags:'',blocks:[],index:-1}:{...structuredClone(items[i]),tags:items[i].tags.join(', '),index:i,revision};
 render();save();statusText('')
 }
 button(node,'＋ Новый проект',()=>start(-1)).className='primary';
 items.forEach((v,i)=>button(node,v.name,()=>start(i)));
 node.append(element('p','','Здесь доступны проекты, созданные в редакторе. Один локальный черновик на браузер. Публикация добавит проект на главную в обеих версиях сайта.'))
}
const types={heading:'Заголовок и пояснение',accent:'Крупный текст',body:'Обычный текст',credits:'Моя роль и программы',photo1:'Одна картинка',photo2:'Две картинки',photo3:'Три картинки',video:'Видео · Vimeo или YouTube'};
for(const [v,t] of Object.entries(types))$('type').add(new Option(t,v));
$('add').onclick=()=>{
 const type=$('type').value,n=type==='video'?1:Number(type.slice(-1))||0;
 draft.blocks.push(n?{type,files:Array(n).fill(''),captions:Array(n).fill('')}:{type});
 render();save();$('blocks').lastChild.scrollIntoView({block:'center'})
};
function field(root,obj,k,label,multi=false){
 const l=element('label','',label),input=element(multi?'textarea':'input');input.value=obj[k]||'';
 input.oninput=()=>{obj[k]=input.value;save()};l.append(input);root.append(l)
}
function url(file){if(typeof file==='string')return file;const src=URL.createObjectURL(file);urls.push(src);return src}
function photo(root,obj,k,label){
 const l=element('label','',label),input=element('input'),img=element('img');input.type='file';input.accept='image/jpeg,image/png,image/webp,image/gif';
 if(obj[k])img.src=url(obj[k]);
 input.onchange=async()=>{
 const file=input.files[0];if(!file)return;
 if(file.size>15*1024*1024||!input.accept.split(',').includes(file.type)){input.value='';return statusText('Выбери JPG, PNG, GIF или WebP до 15 МБ.')}
 const test=new Image();test.src=url(file);
 try{await test.decode();obj[k]=file;img.src=test.src;save();statusText('')}catch{input.value='';statusText('Не удалось открыть изображение')}
 };l.append(input);root.append(l,img)
}
function render(){
 editing=true;urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 $('editor').hidden=false;const f=$('fields'),list=$('blocks');f.replaceChildren();list.replaceChildren();
 field(f,draft,'name','Название проекта');field(f,draft,'description','Короткое описание',true);field(f,draft,'tags','Теги через запятую · 2D, 3D, Animation');
 photo(f,draft,'cover','Обложка для главной · JPG, PNG, WebP или GIF до 15 МБ');
 draft.blocks.forEach((b,i)=>{
 const box=element('article'),r=element('div','row');box.append(r);list.append(box);r.append(element('h2','',(i+1)+' / '+types[b.type]));
 for(const d of [-1,1])button(r,d<0?'↑':'↓',()=>{draft.blocks.splice(i,1);draft.blocks.splice(i+d,0,b);render();save()}).disabled=!draft.blocks[i+d];
 button(r,'Удалить',()=>{if(confirm('Удалить блок?')){draft.blocks.splice(i,1);render();save()}});
 if(b.files)b.files.forEach((_,j)=>{
 if(b.type==='video')field(box,b.files,j,'Ссылка на видео');else photo(box,b.files,j,'Картинка '+(j+1));
 field(box,b.captions,j,'Подпись или ссылка · необязательно')
 });
 else if(b.type==='credits'){field(box,b,'role','Моя роль',true);field(box,b,'tools','Программы')}
 else{if(b.type!=='body')field(box,b,'title',b.type==='accent'?'Крупный текст':'Заголовок',true);if(b.type!=='accent')field(box,b,'text',b.type==='body'?'Текст':'Пояснение',true)}
 })
}
function prepare(){
 const {index,revision:old,...item}=structuredClone(draft);
 item.tags=item.tags.split(',').map(t=>t.trim()).filter(Boolean);
 if(!item.name.trim()||!item.description.trim()||!item.blocks.length)throw Error('Добавь название, описание и хотя бы один блок');
 item.blocks.forEach((b,i)=>{
 if(b.files?b.files.some(s=>!s||(b.type==='video'&&!videoUrl(s))):![b.title,b.text,b.tools,b.role].some(t=>t?.trim()))throw Error('Проверь блок '+(i+1)+' — заполни поля или удали его')
 });
 return item
}
async function media(item,fn){
 if(item.cover)item.cover=await fn(item.cover);
 for(const b of item.blocks)if(b.files&&b.type!=='video')for(let j=0;j<b.files.length;j++)b.files[j]=await fn(b.files[j])
}
$('preview').onclick=async()=>{
 try{
 const item=prepare();await media(item,url);sessionStorage.casePreview=JSON.stringify(item);
 document.querySelector('iframe').src='project.html?preview=1';$('modal').showModal();statusText('')
 }catch(err){statusText(err.message)}
};
$('close').onclick=()=>$('modal').close();
$('modal').onclose=()=>{sessionStorage.removeItem('casePreview');document.querySelector('iframe').src='about:blank'};
$('publish').onclick=async()=>{
 try{
 const item=prepare();if(!item.cover)throw Error('Выбери обложку для главной');
 if(!confirm('Опубликовать «'+item.name+'» на сайте? Текст и изображения будут доступны публично и останутся в истории GitHub.'))return;
 $('studio').disabled=true;$('logout').disabled=true;clearTimeout(timer);await storage('put');statusText('Проверяю версию сайта…');
 const current=await readData(),all=current.items;
 if(draft.index>=0&&draft.revision!==current.revision)throw Error('Каталог обновился. Открой свежую версию проекта перед изменениями.');
 const tree=[];
 async function blob(path,bytes){
 const result=await api('/git/blobs',{content:base64(bytes),encoding:'base64'});
 tree.push({path,mode:'100644',type:'blob',sha:result.sha});return path
 }
 await media(item,async file=>{
 if(typeof file==='string')return file;
 statusText('Загружаю изображение '+(tree.length+1)+'…');
 return blob('uploads/'+crypto.randomUUID()+'.'+file.type.split('/')[1],new Uint8Array(await file.arrayBuffer()))
 });
 const index=draft.index<0?all.length:draft.index;all[index]=item;
 statusText('Публикую проект…');
 await blob('portfolio-data.js',enc.encode(prefix+JSON.stringify(all)+';\n'));
 const newTree=await api('/git/trees',{base_tree:current.sha,tree});
 const commit=await api('/git/commits',{tree:newTree.sha,parents:[current.sha],message:'Portfolio: '+item.name.slice(0,100)});
 await api('/git/refs/heads/main',{sha:commit.sha,force:false});
 items=all;revision=tree.at(-1).sha;draft={...item,tags:item.tags.join(', '),index,revision};catalog();render();editing=false;
 await storage('delete');$('save').textContent='Отправлено на публикацию';
 statusText('Проект сохранён в GitHub. Render обновит сайт после сборки. ');
 const a=element('a','','Открыть проект ↗');a.href='project.html?id='+(6+index);a.target='_blank';a.rel='noopener';$('status').append(a);scrollTo(0,0)
 }catch(err){statusText(err.message)}finally{$('studio').disabled=false;$('logout').disabled=false}
};
