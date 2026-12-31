'use strict';
const $=id=>document.getElementById(id),native=!!window.__TAURI__?.core?.invoke,invoke=(cmd,args={})=>window.__TAURI__.core.invoke(cmd,args);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const safeGet=(k,d)=>{try{return localStorage.getItem(k)??d}catch{return d}},safeSet=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const sampleNames=['Hadi Saputra','Aurel Putri','Budi Santoso','Rina Aulia','Nadia Putri','Rizky Maulana','Intan Permata','Dimas Prasetyo','Yoga Ramadhan','Ayu Maharani','Fikri Akbar','Nisa Rahmawati','Rara Anggraini','Rafi Hidayat','Lina Amelia','Ahmad Yasin'];
const sample=sampleNames.map((_,i)=>{let name='DSC_'+String(i+1).padStart(3,'0')+'.jpg';return {name,path:'demo/'+name,parent:'Demo',demo:'assets/demo/'+name}});
let files=native?[]:sample.map(f=>({...f})),names=native?[]:sampleNames.slice(),current=[],busy=false,validated=false,historyCount=0,simHistory=null,lastFolders=[],serial=0,validationTimer,confirmAction=null,photoRequest=0;
let soundEnabled=safeGet('omrename-sound','on')==='on';
const sounds=Object.fromEntries(['success','undo','warning'].map(k=>{let a=new Audio('assets/'+k+'.wav');a.preload='auto';return [k,a]}));
function updateSound(){
 const button=$('sound');
 button.setAttribute('aria-pressed',String(soundEnabled));
 button.setAttribute('aria-label',soundEnabled?'Suara notifikasi aktif':'Suara notifikasi nonaktif');
 button.title=soundEnabled?'Suara notifikasi aktif · Klik untuk menonaktifkan':'Suara notifikasi nonaktif · Klik untuk mengaktifkan';
 for(const icon of button.querySelectorAll('[data-sound-icon]'))icon.toggleAttribute('hidden',icon.dataset.soundIcon!==(soundEnabled?'on':'off'));
 safeSet('omrename-sound',soundEnabled?'on':'off');
}
function play(kind){if(!soundEnabled)return;const a=sounds[kind];try{a.currentTime=0;a.play().catch(()=>{})}catch{}}
$('sound').onclick=()=>{soundEnabled=!soundEnabled;updateSound();if(soundEnabled)play('undo')};updateSound();
function theme(mode){document.documentElement.dataset.theme=mode;$('theme').textContent=mode==='dark'?'☀':'☾';$('theme').title=mode==='dark'?'Mode terang':'Mode gelap';safeSet('omrename-theme',mode)}
$('theme').onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark');theme(safeGet('omrename-theme','dark')==='light'?'light':'dark');
$('thumbnail').checked=safeGet('omrename-thumbnail','off')==='on';
$('thumbnail').onchange=()=>{let old=$('scroll').scrollTop,oldH=$('rows').classList.contains('thumbnail-on')?55:35;safeSet('omrename-thumbnail',$('thumbnail').checked?'on':'off');draw();$('scroll').scrollTop=old/oldH*($('thumbnail').checked?55:35)};
function toast(message,type='good'){const el=document.createElement('div');el.className='toast '+type;const s=document.createElement('span');s.textContent=message;const b=document.createElement('button');b.textContent='×';b.ariaLabel='Tutup notifikasi';b.onclick=()=>el.remove();el.append(s,b);$('toasts').append(el);while($('toasts').children.length>3)$('toasts').firstChild.remove();setTimeout(()=>el.remove(),type==='error'?6500:4000)}
function open(id){$(id).showModal()}
function close(id){if($(id).open)$(id).close()}
document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>close(el.dataset.close));
function ask(title,text,callback){$('confirmTitle').textContent=title;$('confirmText').textContent=text;confirmAction=callback;open('confirmDialog')}
$('confirmAction').onclick=()=>{close('confirmDialog');const fn=confirmAction;confirmAction=null;if(fn)fn()};
$('progressDialog').addEventListener('cancel',e=>e.preventDefault());
function revokeBrowser(list){for(const f of list)if(f.browserUrl)URL.revokeObjectURL(f.browserUrl)}
function acceptFiles(rows){if(!rows.length){toast('Tidak ada file di pilihan ini.','warn');return}revokeBrowser(files);files=rows;names=[];thumbCache.clear();thumbQueue=[];$('scroll').scrollTop=0;refresh();toast(rows.length+' file berhasil ditambahkan.')}
async function pick(isFolder){
 if(busy)return;
 try{
 if(!native){$(isFolder?'browserFolder':'browserFile').click();return}
 const picked=await window.__TAURI__.dialog.open({multiple:!isFolder,directory:isFolder});
 if(!picked||!picked.length)return;
 const paths=Array.isArray(picked)?picked:[picked];busy=true;updateControls();
 const rows=await invoke('list_files',{paths});
 if(isFolder)rows.sort((a,b)=>a.name.localeCompare(b.name,'id',{numeric:true,sensitivity:'base'}));
 acceptFiles(rows)
 }catch(e){toast(String(e),'error');play('warning')}finally{busy=false;refresh()}
}
$('pick').onclick=()=>pick(false);$('folder').onclick=()=>pick(true);
for(const id of ['browserFile','browserFolder'])$(id).onchange=e=>{const list=Array.from(e.target.files);e.target.value='';if(list.length){let rows=list.map((f,i)=>({name:f.name,path:'browser/'+i+'/'+(f.webkitRelativePath||f.name),parent:f.webkitRelativePath?.split('/').slice(0,-1).join('/')||'Browser',browserUrl:f.type.startsWith('image/')?URL.createObjectURL(f):null}));if(id==='browserFolder')rows.sort((a,b)=>a.name.localeCompare(b.name,'id',{numeric:true,sensitivity:'base'}));acceptFiles(rows)}};
$('sort').onclick=()=>{const go=()=>{files.sort((a,b)=>a.name.localeCompare(b.name,'id',{numeric:true,sensitivity:'base'}));refresh();toast('Nama file diurutkan A–Z.')};if(names.length)ask('Urutkan file?','Daftar nama tetap pada urutan semula. Periksa kembali pasangan setelah pengurutan.',go);else go()};
$('paste').onclick=()=>{$('pasteText').value=names.join('\n');$('format').value='name';inspectPaste();open('pasteDialog');$('pasteText').focus()};
function inspectPaste(){const p=OmRename.parseList($('pasteText').value,$('format').value);$('pasteInfo').textContent=p.issues.length?p.issues.slice(0,4).join('\n')+(p.issues.length>4?'\n… '+(p.issues.length-4)+' masalah lainnya.':''):p.names.length+' nama'+(files.length?' · '+files.length+' file':'');$('pasteInfo').classList.toggle('error',!!p.issues.length);$('usePaste').disabled=!p.names.length||!!p.issues.length;return p}
$('format').onchange=()=>{const f=$('format').value;$('pasteText').placeholder=f==='name'?'Hadi Saputra\nAurel Putri':(f==='nisn'?'0012345678':'01')+'\tHadi Saputra\n'+(f==='nisn'?'0012345679':'02')+'\tAurel Putri';inspectPaste()};$('pasteText').oninput=inspectPaste;
$('usePaste').onclick=()=>{const p=inspectPaste();if(p.issues.length||!p.names.length)return;names=p.names;close('pasteDialog');refresh();toast(names.length+' nama berhasil ditempel.',names.length===files.length?'good':'warn')};
const autoIds=['baseMode','base','prefix','suffix','number','start','digits','numberPosition','separator'];
function rules(){return Object.fromEntries(autoIds.map(id=>[id,id==='number'?$(id).checked:$(id).value]))}
function autoPreview(){const r=rules();$('baseWrap').hidden=r.baseMode==='original';$('numberOptions').hidden=!r.number;try{const n=OmRename.generate(files,r);const sample=n[0]+OmRename.split(files[0].name)[1];$('autoExample').textContent='Contoh: '+sample;$('autoExample').classList.toggle('error',!!OmRename.invalid(sample));$('useAuto').disabled=!!OmRename.invalid(sample);return n}catch(e){$('autoExample').textContent=String(e.message||e);$('autoExample').classList.add('error');$('useAuto').disabled=true;return []}}
$('auto').onclick=()=>{autoPreview();open('autoDialog')};for(const id of autoIds)$(id).oninput=autoPreview;$('useAuto').onclick=()=>{const n=autoPreview();if(!n.length||$('useAuto').disabled)return;names=n;close('autoDialog');refresh();toast(n.length+' nama otomatis dibuat.')};
const thumbCache=new Map();let thumbQueue=[],thumbActive=0;
const visible=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){const button=e.target;visible.unobserve(button);const file=button._file;getThumb(file,192,button)}},{root:$('scroll'),rootMargin:'110px'});
function thumbable(f){return !!f&&(f.demo||f.browserUrl||/\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(f.name))}
function cacheKey(f,max){return f.path+'|'+max}
function getThumb(f,max,button){let k=cacheKey(f,max);if(thumbCache.has(k)){setThumb(button,thumbCache.get(k));return}if(f.demo||f.browserUrl){setThumb(button,f.demo||f.browserUrl);return}thumbQueue.push({f,max,button,k});drainThumb()}
function setThumb(b,src){if(!b.isConnected)return;if(!src){b.textContent='IMG';b.title='Pratinjau tidak tersedia';return}let img=document.createElement('img');img.alt='';img.src=src;img.onerror=()=>{b.textContent='IMG'};b.replaceChildren(img)}
function drainThumb(){while(thumbActive<3&&thumbQueue.length){const job=thumbQueue.shift();if(!job.button.isConnected)continue;thumbActive++;invoke('image_preview',{path:job.f.path,maxSize:job.max}).then(src=>{if(thumbCache.size>=240)thumbCache.delete(thumbCache.keys().next().value);thumbCache.set(job.k,src);setThumb(job.button,src)}).catch(()=>setThumb(job.button,null)).finally(()=>{thumbActive--;drainThumb()})}}
async function preview(f){const seq=++photoRequest;$('photo').hidden=true;$('photo').removeAttribute('src');$('photoMessage').hidden=false;$('photoMessage').textContent='Memuat foto…';$('photoName').textContent=f.name;open('photoDialog');try{const src=f.demo||f.browserUrl||await invoke('image_preview',{path:f.path,maxSize:1400});if(seq!==photoRequest||!$('photoDialog').open)return;$('photo').onload=()=>{if(seq===photoRequest){$('photo').hidden=false;$('photoMessage').hidden=true}};$('photo').onerror=()=>{$('photoMessage').textContent='Pratinjau tidak tersedia.'};$('photo').src=src}catch(e){if(seq===photoRequest)$('photoMessage').textContent='Pratinjau tidak tersedia: '+String(e)}}
function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function draw(preserveFocus=true){
 const rows=$('rows'),focused=document.activeElement,focusIndex=preserveFocus&&focused?.classList.contains('name')?focused.dataset.index:null,selection=focusIndex!==null?[focused.selectionStart,focused.selectionEnd]:null,scroll=$('scroll').scrollTop;
 visible.disconnect();thumbQueue=[];rows.replaceChildren();rows.classList.toggle('thumbnail-on',$('thumbnail').checked);$('empty').hidden=!!current.length;
 const frag=document.createDocumentFragment();
 for(const r of current){
  const row=element('div','row'),left=element('div','cell'),right=element('div','cell'+(r.error?' invalid':'')),arrow=element('div','arrow',r.file?'→':'');
  if(r.file){
   if($('thumbnail').checked){let b=element('button','thumb',thumbable(r.file)?'…':(r.ext.slice(1).toUpperCase()||'FILE').slice(0,5));b.type='button';b._file=r.file;b.ariaLabel='Preview '+r.file.name;b.disabled=!thumbable(r.file)||busy;b.onclick=()=>preview(r.file);left.append(b);if(thumbable(r.file))visible.observe(b)}
   const fn=element('span','file-text',r.file.name);fn.title=r.file.name;left.append(fn)
  }else left.append(element('span','placeholder','—'));
  const input=element('input','name');input.value=r.base;input.placeholder='Nama belum diisi';input.disabled=busy;input.dataset.index=String(r.index);input.ariaLabel='Nama baru baris '+(r.index+1);input.title=r.error||r.next;input.oninput=e=>{while(names.length<=r.index)names.push('');names[r.index]=e.target.value;refresh(false)};right.append(input,element('span','extension',r.ext));
  const tag=element('span','valid'+(r.error?' bad':!validated&&r.changed?' wait':''),r.error?'!':!validated&&r.changed?'…':r.file?'✓':'');tag.title=r.error||'Nama valid';right.append(tag);row.append(left,arrow,right);frag.append(row)
 }
 rows.append(frag);$('scroll').scrollTop=scroll;
 if(focusIndex!==null){const n=rows.querySelector('input[data-index="'+focusIndex+'"]');if(n){n.focus({preventScroll:true});try{n.setSelectionRange(...selection)}catch{}}}
 updateControls()
}
function markValidation(){const nodes=$('rows').children;for(const [i,r] of current.entries()){const cell=nodes[i]?.lastElementChild;if(!cell)continue;cell.classList.toggle('invalid',!!r.error);const input=cell.querySelector('input');input.title=r.error||r.next;const tag=cell.querySelector('.valid');tag.textContent=r.error?'!':!validated&&r.changed?'…':r.file?'✓':'';tag.className='valid'+(r.error?' bad':!validated&&r.changed?' wait':'');tag.title=r.error||'Nama valid'}updateControls()}
function payload(){return current.filter(r=>r.changed&&!r.error&&r.file).map(r=>({source:r.file.path,new_name:r.next}))}
function updateControls(){
 $('fileCount').textContent=files.length+' file';$('nameCount').textContent=names.length+' nama';const mismatch=files.length!==names.length,errors=current.filter(r=>r.error).length,changed=payload().length;
 let msg=!files.length?'Tambahkan file untuk memulai.':mismatch?files.length+' file · '+names.length+' nama · Jumlah tidak sesuai':errors?errors+' nama bermasalah · Periksa tanda !':!validated&&changed?'Memeriksa nama tujuan…':files.length+' file · '+names.length+' nama · '+(!changed?'Tidak ada perubahan':'Jumlah sesuai');
 $('status').textContent=msg;$('status').title=msg;let kind=files.length&&(mismatch||errors)?'bad':files.length&&validated&&!mismatch&&!errors?'good':'';$('statusIcon').className='status-icon '+kind;$('statusIcon').textContent=kind==='good'?'✓':kind==='bad'?'!':'';
 $('apply').textContent=changed?'Ubah nama '+changed+' file':'Ubah nama file';$('apply').disabled=busy||!files.length||mismatch||errors>0||!changed||!validated;$('undo').disabled=busy||!historyCount;
 for(const id of ['pick','folder','sort','paste','auto','thumbnail'])$(id).disabled=busy||(id==='sort'||id==='auto')&&!files.length;
}
function refresh(redraw=true){
 clearTimeout(validationTimer);const seq=++serial;current=OmRename.buildPlan(files,names);validated=!native||!payload().length;
 if(redraw||$('rows').children.length!==current.length)draw();else markValidation();
 if(native&&files.length===names.length&&!current.some(r=>r.error)&&payload().length){
  validationTimer=setTimeout(async()=>{try{const p=await invoke('check_plan',{changes:payload()});if(seq!==serial)return;for(const issue of p){const r=current.find(r=>r.file?.path===issue.source);if(r)r.error=issue.message}validated=true;markValidation()}catch(e){if(seq!==serial)return;validated=false;$('status').textContent=String(e);$('apply').disabled=true}},160)
 }
}
function updateMoved(moves){const map=new Map(moves.map(m=>[m.source,m]));for(const f of files){const m=map.get(f.path);if(m){f.path=m.path;f.name=m.name}}thumbCache.clear();thumbQueue=[];names=files.map(f=>OmRename.split(f.name)[0])}
function setProgress(p){const total=Math.max(1,p.total||1),done=p.done||0;const v=p.phase==='stage'?Math.round(done/total*45):45+Math.round(done/total*55);$('progressBar').value=v;$('progressPercent').textContent=v+'%';$('progressText').textContent=(p.phase==='stage'?'Menyiapkan ':'Memproses ')+done+' dari '+total+' file';$('progressName').textContent=p.name||''}
function startProgress(undo=false){$('progressTitle').textContent=undo?'Mengembalikan nama file…':'Mengubah nama file…';$('progressBar').value=0;$('progressPercent').textContent='0%';$('progressText').textContent='Memeriksa file…';$('progressName').textContent='';open('progressDialog')}
function result(ok,moved,total,error='',warning='',undo=false){close('progressDialog');let success=ok;
 $('resultMark').textContent=success?'✓':'!';$('resultMark').classList.toggle('error',!success);$('resultTitle').textContent=success?(undo?'Undo berhasil!':'Rename selesai!'):(undo?'Undo tidak selesai':'Rename tidak selesai');$('resultText').textContent=success?(native?'Nama file berhasil '+(undo?'dikembalikan.':'diubah.'):'Simulasi berhasil. File asli tidak diubah.'):'Proses dihentikan. Periksa rincian sebelum mencoba lagi.';
 $('resultOK').textContent=success?moved:'—';$('resultFail').textContent=success?0:'—';$('resultDetails').hidden=!(error||warning);$('resultDetails').textContent=error||warning;$('resultDetails').classList.toggle('error',!!error);$('openFolder').disabled=!success||!lastFolders.length||!native;open('resultDialog');play(success?(undo?'undo':'success'):'warning')
}
async function syncHistory(){if(native){try{historyCount=await invoke('history_count')}catch{historyCount=0}}else historyCount=simHistory?.length||0;updateControls()}
async function execute(undo=false){
 if(busy||(!undo&&$('apply').disabled))return;
 const changes=payload();const total=undo?historyCount:changes.length;busy=true;clearTimeout(validationTimer);serial++;draw(false);startProgress(undo);try{
  let data;
  if(native){data=await invoke(undo?'undo_last':'rename_files',undo?{}:{changes})}
  else{
   for(const phase of ['stage','final']){for(let i=0;i<=Math.min(total,12);i++){setProgress({phase,total,done:Math.round(i*total/Math.min(total,12)),name:''});await wait(30)}}
   if(undo){data={moves:simHistory||[],warning:''};simHistory=null}else{const moves=changes.map(c=>({source:c.source,path:c.source.slice(0,c.source.lastIndexOf('/')+1)+c.new_name,name:c.new_name}));simHistory=moves.map((m,i)=>({source:m.path,path:m.source,name:files.find(f=>f.path===m.source)?.name||m.source.split('/').pop()}));data={moves,warning:''}}
  }
  lastFolders=[...new Set(data.moves.map(m=>m.path.slice(0,Math.max(m.path.lastIndexOf('/'),m.path.lastIndexOf('\\'))+1)))];updateMoved(data.moves);await syncHistory();busy=false;refresh();result(true,data.moves.length,total,'',data.warning||'',undo)
 }catch(e){busy=false;await syncHistory();refresh();result(false,0,total,String(e),'',undo)}
}
$('apply').onclick=()=>{if($('apply').disabled)return;ask('Konfirmasi perubahan nama',payload().length+' file akan diubah namanya '+(native?'di folder asal. Pastikan urutan nama sudah benar.':'dalam simulasi. File asli tidak diubah.'),()=>execute(false))};
$('undo').onclick=()=>{if(!$('undo').disabled)ask('Konfirmasi Undo terakhir',historyCount+' nama file akan dikembalikan ke nama sebelumnya. Tidak ada file yang ditimpa.',()=>execute(true))};
$('openFolder').onclick=async()=>{if(!native)return;try{for(const path of lastFolders.slice(0,8))await invoke('open_folder',{path});if(lastFolders.length>8)toast('8 folder pertama dibuka.','warn')}catch(e){toast(String(e),'error')}};
if(native){window.__TAURI__.event?.listen('rename-progress',e=>{if(busy)setProgress(e.payload)}).catch(()=>{});syncHistory()}
else{$('env').textContent='Simulasi browser';$('env').classList.add('demo-label')}
refresh();
