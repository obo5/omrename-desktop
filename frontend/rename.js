(function(root){
'use strict';
function split(s){const i=s.lastIndexOf('.');return i>0?[s.slice(0,i),s.slice(i)]:[s,'']}
function parseList(text,format){
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);while(lines.length&&lines.at(-1).trim()==='')lines.pop();
 const issues=[],names=lines.map((line,i)=>{
  if(!line.trim()){issues.push('Baris '+(i+1)+' kosong.');return ''}
  const col=line.split('\t').map(v=>v.trim());
  if(format==='name'){if(col.length!==1){issues.push('Baris '+(i+1)+': salin satu kolom nama saja.');return ''}return col[0]}
  let parts=col;if(parts.length===1)parts=line.trim().split(/\s+-\s+/,2);
  if(parts.length!==2||!/^\d+$/.test(parts[0])||!parts[1]){issues.push('Baris '+(i+1)+': perlu '+(format==='nisn'?'NISN':'No absen')+' dan nama lengkap.');return ''}
  return parts[0]+' - '+parts[1]
 });return {names,issues}
}
function invalid(n){
 if(!n||n==='.'||n==='..')return 'Nama tidak boleh kosong.';
 if(/[<>:"/\\|?*\x00-\x1f]/.test(n))return 'Karakter tidak diizinkan Windows.';
 if(/[. ]$/.test(n)||n.length>255)return 'Nama terlalu panjang atau diakhiri spasi/titik.';
 if(/^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])$/i.test(n.split('.')[0].trimEnd()))return 'Nama khusus Windows tidak diizinkan.';
 return ''
}
function buildPlan(files,names){
 const rows=[],targets=new Map();
 for(let i=0;i<Math.max(files.length,names.length);i++){
  const f=files[i],base=names[i]??'',ext=f?split(f.name)[1]:'',next=base+ext;
  const error=!f?'File sumber tidak tersedia.':!base.trim()?'Nama tidak boleh kosong.':invalid(next);
  const row={index:i,file:f,base,ext,next,error,changed:!!f&&next!==f.name};rows.push(row);
  if(f&&!error){const key=(f.parent||'').replace(/\\/g,'/').toLowerCase()+'/'+next.toLowerCase();if(targets.has(key)){rows[targets.get(key)].error='Nama tujuan duplikat.';row.error='Nama tujuan duplikat.'}else targets.set(key,i)}
 }
 return rows
}
function generate(files,r){
 if(!files.length)throw Error('Pilih file sebelum membuat nama otomatis.');
 const start=Number(r.start),digits=Number(r.digits);
 if(r.number&&(!Number.isInteger(start)||start<0||start>999999||!Number.isInteger(digits)||digits<1||digits>5))throw Error('Nomor awal atau jumlah digit tidak valid.');
 return files.map((f,i)=>{
  let base=r.baseMode==='original'?split(f.name)[0]:r.base.trim();
  if(r.number){const n=String(start+i).padStart(digits,'0');base=r.numberPosition==='start'?n+r.separator+base:base+r.separator+n}
  return r.prefix+base+r.suffix
 })
}
const api={split,parseList,invalid,buildPlan,generate};if(typeof module!=='undefined')module.exports=api;else root.OmRename=api
})(typeof globalThis!=='undefined'?globalThis:this);
