#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
use base64::{engine::general_purpose::STANDARD,Engine as _};
use serde::{Serialize,Deserialize};
use std::{fs,io::Write,path::{Path,PathBuf},sync::Mutex,time::UNIX_EPOCH,process::Command};
use tauri::{AppHandle,Emitter,Manager};

#[derive(Clone,Serialize,Deserialize,Debug,PartialEq,Eq)]
struct Stamp { len:u64, modified:String }
fn stamp(path:&Path)->Result<Stamp,String>{
    let p=engine::checked_file(path)?;
    let m=fs::metadata(p).map_err(|e|e.to_string())?;
    let modified=m.modified().map_err(|e|e.to_string())?.duration_since(UNIX_EPOCH).map_err(|e|e.to_string())?.as_nanos().to_string();
    Ok(Stamp{len:m.len(),modified})
}
#[derive(Clone,Serialize,Deserialize)]
struct UndoEntry { change:engine::Change, stamp:Stamp }
#[derive(Clone,Serialize,Deserialize)]
struct Record { entries:Vec<UndoEntry> }
struct History { file:PathBuf, record:Mutex<Option<Record>> }
#[derive(Serialize)]
struct RenameResult { moves:Vec<engine::Move>, warning:String }
#[derive(Clone,Serialize)]
struct Progress { phase:String, done:usize, total:usize, name:String }

// Replace the journal atomically using a same-directory temporary file. A null
// journal is intentionally written before any new rename/undo so an older batch
// cannot be mistaken for the latest successful batch after an interrupted write.
fn write_record(file:&Path,record:&Option<Record>)->Result<(),String>{
    let parent=file.parent().ok_or("Lokasi riwayat tidak valid.")?;
    fs::create_dir_all(parent).map_err(|e|e.to_string())?;
    let temp=parent.join(format!("undo-{}.tmp",std::process::id()));
    let bytes=serde_json::to_vec(record).map_err(|e|e.to_string())?;
    let result=(||->Result<(),String>{
        let mut f=fs::File::create(&temp).map_err(|e|e.to_string())?;
        f.write_all(&bytes).map_err(|e|e.to_string())?;f.sync_all().map_err(|e|e.to_string())?;drop(f);
        fs::rename(&temp,file).map_err(|e|e.to_string())?;Ok(())
    })();
    if result.is_err(){let _=fs::remove_file(&temp);}
    result
}
fn history_from_disk(file:&Path)->Option<Record>{
    fs::read(file).ok().and_then(|bytes|serde_json::from_slice::<Option<Record>>(&bytes).ok()).flatten().filter(|r|!r.entries.is_empty())
}
fn emit_progress(app:&AppHandle,phase:&str,done:usize,total:usize,name:&str){
    let interval=(total/150).max(1);
    if done==0||done==total||done%interval==0{
        let _=app.emit("rename-progress",Progress{phase:phase.into(),done,total,name:name.into()});
    }
}
fn run_rename(app:AppHandle,changes:Vec<engine::Change>)->Result<RenameResult,String>{
    let h=app.state::<History>();
    let mut record=h.record.lock().map_err(|_|"Riwayat tidak tersedia.")?;
    if !engine::check(&changes).is_empty(){return Err("Nama atau file tujuan bermasalah. Periksa daftar kembali.".into())}
    let before=record.clone();
    write_record(&h.file,&None).map_err(|e|format!("Tidak dapat menyiapkan riwayat Undo. File belum diubah: {e}"))?;
    let moves=match engine::execute_progress(&changes,|p,d,t,n|emit_progress(&app,p,d,t,n)){
        Ok(m)=>m,
        Err(e)=>{let _=write_record(&h.file,&before);return Err(e)}
    };
    let mut warning=String::new();
    let reversed:Result<Vec<_>,String>=moves.iter().map(|m|{
        let original=Path::new(&m.source).file_name().and_then(|n|n.to_str()).ok_or("Nama asal tidak valid.")?;
        Ok(UndoEntry{change:engine::Change{source:m.path.clone(),new_name:original.to_owned()},stamp:stamp(Path::new(&m.path))?})
    }).collect();
    match reversed{
        Ok(entries)=>{*record=Some(Record{entries});if let Err(e)=write_record(&h.file,&record){warning=format!("Nama berhasil diubah. Riwayat Undo hanya tersedia dalam sesi ini: {e}")}},
        Err(e)=>{*record=None;warning=format!("Nama berhasil diubah, tetapi identitas file untuk Undo tidak dapat disimpan: {e}")}
    }
    Ok(RenameResult{moves,warning})
}
fn run_undo(app:AppHandle)->Result<RenameResult,String>{
    let h=app.state::<History>();
    let mut record=h.record.lock().map_err(|_|"Riwayat tidak tersedia.")?;
    let saved=record.clone().ok_or("Belum ada perubahan untuk dibatalkan.")?;
    for e in &saved.entries{
        let current=stamp(Path::new(&e.change.source)).map_err(|_|format!("File tidak ditemukan atau tidak dapat diperiksa: {}",engine::display(Path::new(&e.change.source))))?;
        if current!=e.stamp{return Err(format!("File telah berubah sejak rename. Undo dihentikan agar tidak mengubah file yang salah: {}",engine::display(Path::new(&e.change.source))))}
    }
    let changes:Vec<_>=saved.entries.iter().map(|e|e.change.clone()).collect();
    if let Some(p)=engine::check(&changes).first(){return Err(format!("Undo dihentikan: {}",p.message))}
    write_record(&h.file,&None).map_err(|e|format!("Tidak dapat menyiapkan Undo. File belum diubah: {e}"))?;
    let moves=match engine::execute_progress(&changes,|p,d,t,n|emit_progress(&app,p,d,t,n)){
        Ok(m)=>m,Err(e)=>{let _=write_record(&h.file,&record);return Err(e)}
    };
    *record=None;
    Ok(RenameResult{moves,warning:String::new()})
}
#[tauri::command]
async fn list_files(paths:Vec<String>)->Result<Vec<engine::FileInfo>,String>{tauri::async_runtime::spawn_blocking(move||engine::list_files(paths)).await.map_err(|e|e.to_string())?}
#[tauri::command]
async fn check_plan(changes:Vec<engine::Change>)->Result<Vec<engine::Problem>,String>{tauri::async_runtime::spawn_blocking(move||engine::check(&changes)).await.map_err(|e|e.to_string())}
#[tauri::command]
async fn rename_files(changes:Vec<engine::Change>,app:AppHandle)->Result<RenameResult,String>{tauri::async_runtime::spawn_blocking(move||run_rename(app,changes)).await.map_err(|e|e.to_string())?}
#[tauri::command]
async fn undo_last(app:AppHandle)->Result<RenameResult,String>{tauri::async_runtime::spawn_blocking(move||run_undo(app)).await.map_err(|e|e.to_string())?}
#[tauri::command]
fn history_count(history:tauri::State<'_,History>)->Result<usize,String>{Ok(history.record.lock().map_err(|_|"Riwayat tidak tersedia.")?.as_ref().map(|r|r.entries.len()).unwrap_or(0))}
#[tauri::command]
async fn image_preview(path:String,max_size:u32)->Result<String,String>{
    tauri::async_runtime::spawn_blocking(move||{
        let p=engine::checked_file(Path::new(&path))?;
        if fs::metadata(&p).map_err(|e|e.to_string())?.len()>80*1024*1024{return Err("File terlalu besar untuk pratinjau.".into())}
        let mut reader=image::ImageReader::open(&p).map_err(|e|e.to_string())?.with_guessed_format().map_err(|e|e.to_string())?;
        let mut limits=image::Limits::default();limits.max_image_width=Some(20000);limits.max_image_height=Some(20000);limits.max_alloc=Some(160*1024*1024);
        reader.limits(limits);
        let size=max_size.clamp(48,1600);
        let img=reader.decode().map_err(|e|format!("Format atau ukuran gambar tidak didukung: {e}"))?.thumbnail(size,size).to_rgb8();
        let mut buffer=Vec::new();image::codecs::jpeg::JpegEncoder::new_with_quality(&mut buffer,84).encode_image(&img).map_err(|e|e.to_string())?;
        Ok(format!("data:image/jpeg;base64,{}",STANDARD.encode(buffer)))
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
fn open_folder(path:String)->Result<(),String>{
    let p=PathBuf::from(path);
    if !p.is_absolute()||!p.is_dir(){return Err("Folder hasil tidak ditemukan.".into())}
    #[cfg(windows)]
    {Command::new("explorer.exe").arg(engine::display(&p)).spawn().map_err(|e|e.to_string())?;}
    #[cfg(target_os="linux")]
    {Command::new("xdg-open").arg(&p).spawn().map_err(|e|e.to_string())?;}
    #[cfg(target_os="macos")]
    {Command::new("open").arg(&p).spawn().map_err(|e|e.to_string())?;}
    Ok(())
}
fn main(){
    tauri::Builder::default().setup(|app|{
        let file=app.path().app_data_dir()?.join("undo-v020.json");
        let record=history_from_disk(&file);
        app.manage(History{file,record:Mutex::new(record)});Ok(())
    }).plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![list_files,check_plan,rename_files,undo_last,history_count,image_preview,open_folder])
        .run(tauri::generate_context!()).expect("OMRENAME gagal dibuka");
}
