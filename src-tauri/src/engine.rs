use serde::{Deserialize, Serialize};
use std::{collections::{HashMap,HashSet},fs,io,path::{Path,PathBuf},sync::atomic::{AtomicU64,Ordering},time::{SystemTime,UNIX_EPOCH}};

#[derive(Serialize,Debug,Clone)]
pub struct FileInfo { pub path:String, pub parent:String, pub name:String }
#[derive(Deserialize,Serialize,Debug,Clone)]
pub struct Change { pub source:String, pub new_name:String }
#[derive(Serialize,Debug,Clone)]
pub struct Problem { pub source:String, pub message:String }
#[derive(Serialize,Debug,Clone)]
pub struct Move { pub source:String, pub path:String, pub name:String }

fn as_text(path:&Path)->Result<String,String>{path.to_str().map(str::to_owned).ok_or_else(||"Nama file bukan Unicode yang didukung.".into())}
fn path_key(path:&Path)->String{path.to_string_lossy().replace('\\',"/").to_lowercase()}
pub fn display(path:&Path)->String{
    let s=path.to_string_lossy();
    if let Some(v)=s.strip_prefix(r"\\?\UNC\"){format!(r"\\{}",v)}
    else{s.strip_prefix(r"\\?\").unwrap_or(&s).to_owned()}
}
fn filename(path:&Path)->Result<String,String>{
    path.file_name().and_then(|s|s.to_str()).map(str::to_owned).ok_or_else(||"Nama file tidak valid.".into())
}
pub fn checked_file(path:&Path)->Result<PathBuf,String>{
    if !path.is_absolute(){return Err("Path file harus absolut.".into())}
    let m=fs::symlink_metadata(path).map_err(|e|format!("File tidak dapat diakses: {} ({})",display(path),e))?;
    if !m.file_type().is_file(){return Err("Hanya file biasa yang didukung (bukan shortcut simbolik atau folder).".into())}
    fs::canonicalize(path).map_err(|e|e.to_string())
}
fn info(path:&Path)->Result<FileInfo,String>{
    let p=checked_file(path)?;
    Ok(FileInfo{path:as_text(&p)?,name:filename(&p)?,parent:display(p.parent().ok_or("Folder asal tidak ditemukan")?)})
}
pub fn list_files(paths:Vec<String>)->Result<Vec<FileInfo>,String>{
    let mut seen=HashSet::new();let mut out=Vec::new();
    for raw in paths {
        let p=PathBuf::from(raw);
        let m=fs::symlink_metadata(&p).map_err(|e|e.to_string())?;
        let mut candidates=Vec::new();
        if m.file_type().is_dir(){
            for entry in fs::read_dir(&p).map_err(|e|e.to_string())? {
                let entry=entry.map_err(|e|e.to_string())?;
                if entry.file_type().map_err(|e|e.to_string())?.is_file(){candidates.push(entry.path())}
            }
            candidates.sort_by_key(|p|path_key(p));
        }else if m.file_type().is_file(){candidates.push(p)}
        else{return Err("Pilih file biasa atau folder (bukan symlink).".into())}
        for file in candidates {
            let row=info(&file)?;
            if seen.insert(path_key(Path::new(&row.path))){out.push(row)}
            if out.len()>10000{return Err("Batasi satu batch hingga 10.000 file.".into())}
        }
    }
    Ok(out)
}
pub fn validate_name(name:&str)->Result<(),String>{
    if name.is_empty()||name=="."||name==".." {return Err("Nama tidak boleh kosong.".into())}
    if name.chars().any(|c|c<='\u{001f}'||"<>:\"/\\|?*".contains(c)) {
        return Err("Nama berisi karakter terlarang.".into())
    }
    if name.ends_with(' ')||name.ends_with('.')||name.encode_utf16().count()>255{
        return Err("Nama terlalu panjang atau diakhiri spasi/titik.".into())
    }
    let stem=name.split('.').next().unwrap_or("").trim_end().to_uppercase();
    let reserved=matches!(stem.as_str(),"CON"|"PRN"|"AUX"|"NUL")
        || ["COM","LPT"].iter().any(|p|stem.strip_prefix(*p).map(|s| matches!(s,"1"|"2"|"3"|"4"|"5"|"6"|"7"|"8"|"9"|"¹"|"²"|"³")).unwrap_or(false));
    if reserved{return Err("Nama khusus Windows tidak diizinkan.".into())}
    Ok(())
}
fn make_problem(c:&Change,msg:impl Into<String>)->Problem{Problem{source:c.source.clone(),message:msg.into()}}
#[derive(Clone,Debug)]
struct Entry { raw:String,src:PathBuf,dst:PathBuf }
fn prepare(changes:&[Change])->(Vec<Entry>,Vec<Problem>){
    let mut errors=Vec::new();let mut entries=Vec::new();
    if changes.len()>10000{return (entries,changes.iter().map(|c|make_problem(c,"Maksimal 10.000 file per batch.")).collect())}
    for c in changes{
        if let Err(e)=validate_name(&c.new_name){errors.push(make_problem(c,e));continue}
        let src=match checked_file(Path::new(&c.source)){Ok(s)=>s,Err(e)=>{errors.push(make_problem(c,e));continue}};
        let dst=match src.parent(){Some(p)=>p.join(&c.new_name),None=>{errors.push(make_problem(c,"Folder asal tidak valid."));continue}};
        if src.extension()!=dst.extension(){errors.push(make_problem(c,"Ekstensi file harus dipertahankan."));continue}
        // Case-only change is intentional, but a byte-identical source/target is not.
        if src.as_os_str()==dst.as_os_str(){continue}
        entries.push(Entry{raw:c.source.clone(),src,dst});
    }
    let mut origins:HashMap<String,usize>=HashMap::new();let mut destinations:HashMap<String,usize>=HashMap::new();
    for e in &entries{*origins.entry(path_key(&e.src)).or_default()+=1;*destinations.entry(path_key(&e.dst)).or_default()+=1;}
    let mut directory_names:HashMap<PathBuf,Result<HashSet<String>,String>>=HashMap::new();
    for e in &entries{
        let raw=&e.raw;let src_key=path_key(&e.src);let dst_key=path_key(&e.dst);
        let mut fail=|message:String|errors.push(Problem{source:raw.clone(),message});
        if origins[&src_key]>1{fail("File sumber dipilih lebih dari sekali.".into());continue}
        if destinations[&dst_key]>1{fail("Dua file akan memiliki nama tujuan yang sama.".into());continue}
        let parent=e.dst.parent().unwrap();
        let list=directory_names.entry(parent.to_path_buf()).or_insert_with(||{
            let mut names=HashSet::new();
            for item in fs::read_dir(parent).map_err(|x|x.to_string())?{
                let item=item.map_err(|x|x.to_string())?;
                names.insert(path_key(&item.path()));
            }
            Ok(names)
        });
        match list{
            Ok(names)=>if names.contains(&dst_key)&&!origins.contains_key(&dst_key){fail("File atau folder tujuan sudah ada.".into())},
            Err(e)=>fail(format!("Folder tidak dapat diperiksa: {}",e)),
        }
    }
    (entries,errors)
}
pub fn check(changes:&[Change])->Vec<Problem>{prepare(changes).1}

// Windows MoveFileW without MOVEFILE_REPLACE_EXISTING rejects all existing destinations.
// Unlike std::fs::rename, this does not silently overwrite a file created after preflight.
#[cfg(windows)]
fn no_replace(from:&Path,to:&Path)->io::Result<()>{
    use std::os::windows::ffi::OsStrExt;
    #[link(name="kernel32")]
    extern "system"{fn MoveFileW(existing:*const u16,new:*const u16)->i32;}
    let a:Vec<u16>=from.as_os_str().encode_wide().chain(Some(0)).collect();
    let b:Vec<u16>=to.as_os_str().encode_wide().chain(Some(0)).collect();
    if unsafe{MoveFileW(a.as_ptr(),b.as_ptr())}==0{Err(io::Error::last_os_error())}else{Ok(())}
}
#[cfg(not(windows))]
fn no_replace(from:&Path,to:&Path)->io::Result<()>{
    // Same-folder link creation fails if the destination already exists.
    fs::hard_link(from,to)?;
    if let Err(e)=fs::remove_file(from){let _=fs::remove_file(to);return Err(e)}
    Ok(())
}
static SEQ:AtomicU64=AtomicU64::new(0);
fn temp_name(parent:&Path)->PathBuf{
    let stamp=SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos();
    parent.join(format!(".omrename-{}-{}-{}.tmp",std::process::id(),stamp,SEQ.fetch_add(1,Ordering::Relaxed)))
}
/// Stage every file to a private temporary name before finalizing. If any move fails,
/// attempt to restore all original names. No file is deleted or overwritten by Windows moves.
pub fn execute(changes:&[Change])->Result<Vec<Move>,String>{execute_progress(changes,|_,_,_,_|{})}
pub fn execute_progress<F:FnMut(&str,usize,usize,&str)>(changes:&[Change],mut progress:F)->Result<Vec<Move>,String>{
    let (entries,problems)=prepare(changes);
    if !problems.is_empty(){
        return Err(format!("Dibatalkan: {} ({})",problems[0].message,problems[0].source))
    }
    if entries.is_empty(){return Err("Tidak ada perubahan nama.".into())}
    let mut result=Vec::with_capacity(entries.len());
    for e in &entries{
        result.push(Move{source:e.raw.clone(),path:as_text(&e.dst)?,name:filename(&e.dst)?});
    }
    let mut staged:Vec<PathBuf>=Vec::new();
    progress("stage",0,entries.len(),"");
    for e in &entries{
        let temp=temp_name(e.src.parent().unwrap());
        if let Err(err)=no_replace(&e.src,&temp){
            let mut rollback=Vec::new();
            for (k,p) in staged.iter().enumerate().rev(){if let Err(r)=no_replace(p,&entries[k].src){rollback.push(format!("{} ({})",display(p),r))}}
            return Err(failure("Tidak dapat memindahkan file ke nama sementara",err,rollback))
        }
        staged.push(temp);
        progress("stage",staged.len(),entries.len(),&filename(&e.src).unwrap_or_default());
    }
    let mut done=0;
    progress("final",0,entries.len(),"");
    for (i,e) in entries.iter().enumerate(){
        if let Err(err)=no_replace(&staged[i],&e.dst){
            let mut rollback=Vec::new();
            // First move finalized files back to their unique temp paths, freeing all originals.
            for j in (0..done).rev(){
                if let Err(r)=no_replace(&entries[j].dst,&staged[j]){
                    rollback.push(format!("{} ({})",display(&entries[j].dst),r));
                }
            }
            for j in (0..staged.len()).rev(){
                if staged[j].exists(){if let Err(r)=no_replace(&staged[j],&entries[j].src){rollback.push(format!("{} ({})",display(&staged[j]),r))}}
            }
            return Err(failure("Tidak dapat menyelesaikan perubahan nama",err,rollback))
        }
        done+=1;
        progress("final",done,entries.len(),&filename(&e.dst).unwrap_or_default());
    }
    Ok(result)
}
fn failure(prefix:&str,err:io::Error,rollback:Vec<String>)->String{
    if rollback.is_empty(){format!("{}: {}. Nama semula telah dipulihkan.",prefix,err)}
    else{format!("{}: {}. Pemulihan sebagian gagal; jangan hapus file berikut, pulihkan manual: {}",prefix,err,rollback.join("; "))}
}
#[cfg(test)]
mod tests{
    use super::*;
    fn dir()->PathBuf {let p=std::env::temp_dir().join(format!("omrename-test-{}-{}",std::process::id(),SEQ.fetch_add(1,Ordering::Relaxed)));fs::create_dir(&p).unwrap();p}
    fn change(p:&Path,name:&str)->Change{Change{source:p.to_string_lossy().into_owned(),new_name:name.to_owned()}}
    #[test]fn rejects_reserved(){for n in ["CON.txt","LPT1.pdf","a/b.txt","a. ","..","COM¹.png"]{assert!(validate_name(n).is_err())}}
    #[test]fn swaps_and_preserves_data(){let d=dir();let a=d.join("a.txt");let b=d.join("b.txt");fs::write(&a,b"a").unwrap();fs::write(&b,b"b").unwrap();execute(&[change(&a,"b.txt"),change(&b,"a.txt")]).unwrap();assert_eq!(fs::read(&a).unwrap(),b"b");assert_eq!(fs::read(&b).unwrap(),b"a");fs::remove_dir_all(d).unwrap()}
    #[test]fn protects_existing(){let d=dir();let a=d.join("a.txt");let b=d.join("b.txt");fs::write(&a,b"a").unwrap();fs::write(&b,b"b").unwrap();assert!(execute(&[change(&a,"b.txt")]).is_err());assert_eq!(fs::read(&a).unwrap(),b"a");assert_eq!(fs::read(&b).unwrap(),b"b");fs::remove_dir_all(d).unwrap()}
}
