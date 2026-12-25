//! Sao lưu TRỌN BỘ ra thư mục người dùng chọn (nên ở ổ khác): ngân hàng câu, thư viện đề, kho hình, ảnh câu, Đọc đề, Soạn TeX, bản nháp.
//! Không đổi định dạng của các bản sao lưu đang có; đây là một thư mục thường, mở ra xem được:
//!   <thư mục chọn>/HEdu-sao-luu/<ngày giờ>/{so.json, hedu.db, kho-hinh.db, nhap.json, exam-library/, question-images/, ocr-projects/, xu-li-tex/}
//! Dựng ở thư mục `.dang-chep-…` rồi mới đổi tên, nên bản có tên ngày giờ luôn là bản trọn vẹn. Giữ GIU bản mới nhất.
//! Lấy lại (`bu_thieu`) CHỈ thêm thứ đang thiếu, không bao giờ ghi đè hay xoá dữ liệu đang có.
use crate::dbbackup::Manifest;
use crate::jsonmig::{sha256_hex, utc_stamp};
use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

const THU_MUC: &str = "HEdu-sao-luu";
const DANG_CHEP: &str = ".dang-chep-";
pub const GIU: usize = 3;
/// Thư mục chép nguyên; `exam-library` bỏ `backups` (đã là bản sao) và `trash`.
const CAY: [&str; 4] = ["exam-library", "question-images", "ocr-projects", "xu-li-tex"];

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct So {
    pub at: i64,
    pub app_version: String,
    pub cau: i64,
    pub db_sha256: String,
    pub de: usize,
    pub doc_de: usize,
    pub anh: usize,
    pub kho_hinh: bool,
    pub tep: usize,
    pub bytes: u64,
    dau: String,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Ban {
    pub duong_dan: String,
    pub so: So,
}

#[derive(Serialize, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Bu {
    pub de: usize,
    pub doc_de: usize,
    pub anh: usize,
    /// số hình thêm vào Kho hình
    pub hinh: usize,
    /// số bàn nháp Soạn TeX thêm lại
    pub ban_tex: usize,
    pub nhap: Option<String>,
}

type R<T> = Result<T, String>;
fn e(what: &str) -> impl Fn(std::io::Error) -> String + '_ { move |x| format!("{what}: {x}") }
fn bo_qua(rel: &str) -> bool { rel == "exam-library/backups" || rel == "exam-library/trash" || rel == "xu-li-tex/build" }

/// Mọi tệp thường dưới `goc/rel` (đường dẫn tương đối, dấu /). Liên kết không bao giờ được đi theo.
fn quet(goc: &Path, rel: &str, out: &mut Vec<(String, u64, u128)>) -> R<()> {
    if bo_qua(rel) { return Ok(()); }
    let rd = match fs::read_dir(goc.join(rel)) {
        Ok(r) => r,
        Err(x) if x.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(x) => return Err(format!("Không đọc được {rel}: {x}")),
    };
    for f in rd {
        let f = f.map_err(e("Không đọc được thư mục dữ liệu"))?;
        let r = format!("{rel}/{}", f.file_name().to_string_lossy());
        let m = fs::symlink_metadata(f.path()).map_err(e("Không đọc được tệp dữ liệu"))?;
        if m.is_dir() { quet(goc, &r, out)?; }
        else if m.is_file() {
            let t = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis()).unwrap_or(0);
            out.push((r, m.len(), t));
        }
    }
    Ok(())
}

fn chep(goc: &Path, dich: &Path, rel: &str) -> R<u64> {
    let d = dich.join(rel);
    if let Some(p) = d.parent() { fs::create_dir_all(p).map_err(e("Không tạo được thư mục"))?; }
    let n = fs::copy(goc.join(rel), &d).map_err(|x| format!("Không chép được {rel}: {x}"))?;
    if fs::metadata(&d).map(|m| m.len()).unwrap_or(0) != n { return Err(format!("Tệp {rel} chép chưa đủ.")); }
    Ok(n)
}

/// Bản chụp một tệp SQLite khác (kho hình), kiểm toàn vẹn rồi mới nhận.
fn chup_sqlite(src: &Path, dest: &Path) -> R<u64> {
    let loi = |x: rusqlite::Error| format!("Không chụp được kho hình: {x}");
    let c = Connection::open_with_flags(src, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(loi)?;
    c.busy_timeout(std::time::Duration::from_secs(10)).map_err(loi)?;
    c.execute("VACUUM INTO ?1", params![dest.to_string_lossy()]).map_err(loi)?;
    kiem_sqlite(dest)?;
    fs::metadata(dest).map(|m| m.len()).map_err(e("Không chụp được kho hình"))
}
fn kiem_sqlite(p: &Path) -> R<()> {
    let c = Connection::open_with_flags(p, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|x| x.to_string())?;
    let r: String = c.query_row("PRAGMA quick_check", [], |r| r.get(0)).map_err(|x| format!("Kho hình trong bản sao lưu bị hỏng: {x}"))?;
    if r == "ok" { Ok(()) } else { Err(format!("Kho hình trong bản sao lưu bị hỏng: {r}")) }
}

/// Tên bản: 20261225-101500 (giờ UTC, có thể kèm -2). Chỉ những thư mục khớp mẫu này mới được dọn.
fn ten_ban(n: &str) -> bool {
    let b = n.as_bytes();
    b.len() >= 15 && b[..8].iter().all(u8::is_ascii_digit) && b[8] == b'-' && b[9..15].iter().all(u8::is_ascii_digit)
        && (b.len() == 15 || (b[15] == b'-' && b.len() > 16 && b[16..].iter().all(u8::is_ascii_digit)))
}
fn doc_so(dir: &Path) -> Option<So> { serde_json::from_slice(&fs::read(dir.join("so.json")).ok()?).ok() }

/// Các bản trọn vẹn trong thư mục đã chọn, mới nhất trước.
pub fn liet_ke(cha: &Path) -> Vec<Ban> {
    let mut v: Vec<(String, Ban)> = fs::read_dir(cha.join(THU_MUC)).map(|rd| rd.flatten().filter_map(|f| {
        let n = f.file_name().to_string_lossy().into_owned();
        if !ten_ban(&n) || !fs::symlink_metadata(f.path()).ok()?.is_dir() { return None; }
        let so = doc_so(&f.path())?;
        Some((n, Ban { duong_dan: f.path().to_string_lossy().into_owned(), so }))
    }).collect()).unwrap_or_default();
    v.sort_by(|a, b| b.1.so.at.cmp(&a.1.so.at).then(b.0.cmp(&a.0)));
    v.into_iter().map(|x| x.1).collect()
}

/// Thư mục nhận bản sao phải có thật và KHÔNG nằm trong thư mục dữ liệu của app.
fn kiem_dich(root: &Path, cha: &Path) -> R<()> {
    let c = fs::canonicalize(cha).map_err(|_| "Không thấy thư mục sao lưu. Nếu là USB hay ổ rời, hãy cắm vào rồi thử lại.".to_string())?;
    if !c.is_dir() { return Err("Nơi sao lưu phải là một thư mục.".into()); }
    if fs::canonicalize(root).map(|r| c.starts_with(r)).unwrap_or(false) {
        return Err("Thư mục này nằm trong chỗ chứa dữ liệu của HEdu. Hãy chọn thư mục khác, tốt nhất ở ổ khác.".into());
    }
    Ok(())
}

/// Tạo một bản; `chup` chụp ngân hàng câu vào tệp được giao (chỉ bước này cần giữ khoá dữ liệu). `None` = không có gì đổi so với bản mới nhất (chỉ khi không `ep`).
pub fn tao(root: &Path, chup: impl FnOnce(&Path) -> R<Manifest>, cha: &Path, nhap: &str, ver: &str, at: i64, ep: bool) -> R<Option<Ban>> {
    kiem_dich(root, cha)?;
    serde_json::from_str::<serde_json::Value>(nhap).map_err(|_| "Bản nháp gửi sang bị hỏng.".to_string())?;
    let mut tep = vec![];
    for c in CAY { quet(root, c, &mut tep)?; }
    tep.sort();
    let mut nguon = tep.clone();
    quet(root, "kho-hinh", &mut nguon)?;
    quet(root, "profiles", &mut nguon)?;
    // SQLite để lại `-shm` và `-wal` rỗng sau khi đọc: không phải dữ liệu đổi (nếu tính vào, các bản y hệt nhau sẽ đẩy bản cũ ra khỏi GIU bản được giữ)
    nguon.retain(|x| !x.0.ends_with("-shm") && !(x.1 == 0 && x.0.ends_with("-wal")));
    nguon.sort();
    let dau = sha256_hex(format!("{nguon:?}{nhap}").as_bytes());
    let cu = liet_ke(cha);
    if !ep && cu.first().map(|b| b.so.dau == dau).unwrap_or(false) { return Ok(None); }

    let kho = cha.join(THU_MUC);
    fs::create_dir_all(&kho).map_err(e("Không tạo được thư mục sao lưu"))?;
    let goc = utc_stamp(at);
    let (mut ten, mut n) = (goc.clone(), 2);
    while kho.join(&ten).exists() { ten = format!("{goc}-{n}"); n += 1; }
    let tam = kho.join(format!("{DANG_CHEP}{ten}"));
    let lam = || -> R<So> {
        fs::create_dir_all(&tam).map_err(e("Không tạo được thư mục sao lưu"))?;
        let m = chup(&tam.join("hedu.db"))?;
        let mut bytes = m.bytes;
        for (rel, _, _) in &tep { bytes += chep(root, &tam, rel)?; }
        let kh = root.join("kho-hinh").join("kho-hinh.db");
        let co_kh = kh.is_file();
        if co_kh { bytes += chup_sqlite(&kh, &tam.join("kho-hinh.db"))?; }
        fs::write(tam.join("nhap.json"), nhap).map_err(e("Không ghi được bản nháp"))?;
        let dem = |p: &str, s: &str| tep.iter().filter(|x| x.0.starts_with(p) && x.0.ends_with(s) && x.0.matches('/').count() == p.matches('/').count() + s.matches('/').count()).count();
        let so = So { at, app_version: ver.into(), cau: m.questions, db_sha256: m.sha256, de: thu_muc_con(&tam.join("exam-library/projects")).len(),
            doc_de: dem("ocr-projects/", "/state.json"), anh: dem("question-images/", ""), kho_hinh: co_kh, tep: tep.len(), bytes, dau: dau.clone() };
        fs::write(tam.join("so.json"), serde_json::to_vec_pretty(&so).map_err(|x| x.to_string())?).map_err(e("Không ghi được sổ sao lưu"))?;
        Ok(so)
    };
    let so = match lam().and_then(|s| fs::rename(&tam, kho.join(&ten)).map(|_| s).map_err(e("Không hoàn tất được bản sao lưu"))) {
        Ok(s) => s,
        Err(x) => { let _ = fs::remove_dir_all(&tam); return Err(x); }
    };
    // chỉ dọn SAU KHI bản mới đã trọn vẹn, và không bao giờ dọn chính bản mới
    let moi = kho.join(&ten);
    for b in liet_ke(cha).into_iter().skip(GIU) {
        if Path::new(&b.duong_dan) != moi { let _ = fs::remove_dir_all(&b.duong_dan); }
    }
    Ok(Some(Ban { duong_dan: moi.to_string_lossy().into_owned(), so }))
}

fn thu_muc_con(p: &Path) -> Vec<String> {
    fs::read_dir(p).map(|rd| rd.flatten().filter(|f| fs::symlink_metadata(f.path()).map(|m| m.is_dir()).unwrap_or(false)).map(|f| f.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default()
}

/// Chép nguyên một thư mục con đang thiếu, qua tên tạm, để không bao giờ để lại đồ chép dở trông như đồ thật.
fn bu_thu_muc(ban: &Path, root: &Path, rel: &str, ten: &str) -> R<()> {
    let mut ds = vec![];
    quet(ban, &format!("{rel}/{ten}"), &mut ds)?;
    let tam = root.join(rel).join(format!("{DANG_CHEP}{ten}"));
    let _ = fs::remove_dir_all(&tam);
    let r = (|| {
        fs::create_dir_all(&tam).map_err(e("Không tạo được thư mục"))?;
        for (f, _, _) in &ds { chep(&ban.join(rel).join(ten), &tam, &f[rel.len() + ten.len() + 2..])?; }
        fs::rename(&tam, root.join(rel).join(ten)).map_err(e("Không hoàn tất được việc lấy lại"))
    })();
    if r.is_err() { let _ = fs::remove_dir_all(&tam); }
    r
}

const TEX: &str = "xu-li-tex";
const DS_TEX: &str = "xu-li-tex/nhap-danh-sach.tex";
fn la_ban_tex(f: &str) -> bool { f.starts_with("xu-li-tex/nhap") && f.ends_with(".tex") && f != DS_TEX }
fn muc_tex(p: &Path) -> Vec<serde_json::Value> {
    fs::read(p).ok().and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok()).and_then(|j| j.get("items")?.as_array().cloned()).unwrap_or_default()
}
/// Bàn nháp chính của hai máy khác nhau: bản sao lưu vào một bàn nháp riêng. Rồi ghép danh sách bàn nháp, nếu không thì bàn nháp vừa lấy lại nằm trên đĩa mà không hiện ra.
/// ponytail: app chỉ hiện 30 bàn nháp riêng đầu danh sách; phần dư vẫn còn tệp, tăng MAX_DRAFTS nếu có người chạm tới.
fn bu_ban_tex(root: &Path, ban: &Path) -> R<usize> {
    let (mut them, mut n) = (muc_tex(&ban.join(DS_TEX)), 0);
    let doc = |g: &Path| fs::read(g.join(TEX).join("nhap.tex")).unwrap_or_default();
    let (cu, nay) = (doc(ban), doc(root));
    if !cu.trim_ascii().is_empty() && cu != nay {
        if nay.trim_ascii().is_empty() { chep(ban, root, "xu-li-tex/nhap.tex")?; n += 1; }
        else {
            let id = format!("cu-{}", &sha256_hex(&cu)[..12]);
            let f = root.join(TEX).join(format!("nhap-{id}.tex"));
            if !f.exists() { fs::write(&f, &cu).map_err(e("Không lấy lại được bàn nháp"))?; n += 1; }
            them.push(serde_json::json!({ "id": id, "name": "Bàn nháp chính (bản sao lưu)" }));
        }
    }
    let p = root.join(DS_TEX);
    let mut ds = muc_tex(&p);
    let dau = ds.len();
    for m in them { if !ds.iter().any(|x| x["id"] == m["id"]) { ds.push(m); } }
    if ds.len() > dau {
        let mo = fs::read(&p).ok().and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok()).map(|j| j["active"].clone()).filter(|a| a.is_string()).unwrap_or_else(|| "".into());
        fs::create_dir_all(root.join(TEX)).map_err(e("Không tạo được thư mục"))?;
        crate::examlib::atomic_write(&p, serde_json::json!({ "v": 1, "items": ds, "active": mo }).to_string().as_bytes()).map_err(e("Không ghi được danh sách bàn nháp"))?;
    }
    Ok(n)
}

/// Thêm lại những thứ máy này đang thiếu. Đề đang nằm trong Thùng rác không bị kéo về.
pub fn bu_thieu(root: &Path, ban: &Path) -> R<Bu> {
    let so = doc_so(ban).ok_or("Thư mục này không phải một bản sao lưu trọn bộ của HEdu (không có so.json).")?;
    let mut bu = Bu::default();
    for t in thu_muc_con(&ban.join("exam-library/projects")) {
        if t.starts_with('.') || root.join("exam-library/projects").join(&t).exists() || root.join("exam-library/trash").join(&t).exists() { continue; }
        bu_thu_muc(ban, root, "exam-library/projects", &t)?;
        bu.de += 1;
    }
    if !root.join("exam-library/folders.json").exists() && ban.join("exam-library/folders.json").is_file() { chep(ban, root, "exam-library/folders.json")?; }
    for t in thu_muc_con(&ban.join("ocr-projects")) {
        if !crate::ocrproj::valid_id(&t) || root.join("ocr-projects").join(&t).exists() { continue; }
        bu_thu_muc(ban, root, "ocr-projects", &t)?;
        bu.doc_de += 1;
    }
    let mut ds = vec![];
    quet(ban, "question-images", &mut ds)?;
    quet(ban, "xu-li-tex", &mut ds)?;
    for (f, _, _) in &ds {
        if root.join(f).exists() { continue; }
        chep(ban, root, f)?;
        if f.starts_with("question-images/") { bu.anh += 1; }
        if la_ban_tex(f) { bu.ban_tex += 1; }
    }
    bu.ban_tex += bu_ban_tex(root, ban)?;
    if so.kho_hinh {
        let b = ban.join("kho-hinh.db");
        kiem_sqlite(&b)?;
        bu.hinh = crate::khohinh::bu_tu(&root.join("kho-hinh/kho-hinh.db"), &b)?;
    }
    bu.nhap = fs::read_to_string(ban.join("nhap.json")).ok();
    Ok(bu)
}

/// Nhận cả thư mục của một bản lẫn thư mục cha đã chọn lúc sao lưu (lấy bản mới nhất).
pub fn tim_ban(chon: &Path) -> R<Ban> {
    if let Some(so) = doc_so(chon) { return Ok(Ban { duong_dan: chon.to_string_lossy().into_owned(), so }); }
    let cha: PathBuf = if chon.file_name().map(|n| n == THU_MUC).unwrap_or(false) { chon.parent().unwrap_or(chon).into() } else { chon.into() };
    liet_ke(&cha).into_iter().next().ok_or_else(|| "Không thấy bản sao lưu trọn bộ nào trong thư mục này.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;
    fn c(db: &Db) -> impl FnOnce(&Path) -> R<Manifest> + '_ { |p| crate::dbbackup::snapshot_verified(db, p, "tron-bo", "tu-dong", "t").map_err(|x| x.to_string()) }
    fn ghi(r: &Path, rel: &str, s: &str) { let p = r.join(rel); fs::create_dir_all(p.parent().unwrap()).unwrap(); fs::write(p, s).unwrap(); }
    fn hinh(root: &Path, id: &str, ma: &str, xoa: i64) {
        let c = crate::khohinh::open(&root.join("kho-hinh/kho-hinh.db")).unwrap();
        c.execute("INSERT OR IGNORE INTO node(id,name) VALUES(?1,?1)", params![format!("muc-{id}")]).unwrap();
        c.execute("INSERT INTO item(id,node_id,title,code,code_hash,search,da_xoa) VALUES(?1,?2,?1,?3,?3,?1,?4)", params![id, format!("muc-{id}"), ma, xoa]).unwrap();
    }
    fn dung(ten: &str) -> (PathBuf, PathBuf, Db) {
        let d = crate::testutil::dir(ten);
        let _ = fs::remove_dir_all(&d);
        let (root, dich) = (d.join("app"), d.join("o-khac"));
        fs::create_dir_all(&dich).unwrap();
        for (p, s) in [("exam-library/projects/d1/main.tex", "đề 1"), ("exam-library/projects/d1/.hedu/a.json", "{}"), ("exam-library/projects/d2/main.tex", "đề 2"), ("exam-library/backups/x/backup.json", "nặng"),
            ("exam-library/trash/d3/main.tex", "đã xoá"), ("question-images/a.png", "ảnh"), ("ocr-projects/p1-doc-de/state.json", "{}"), ("ocr-projects/p1-doc-de/pages/1.jpg", "trang"), ("xu-li-tex/nhap.tex", "nháp"), ("xu-li-tex/build/m.log", "rác")] { ghi(&root, p, s); }
        fs::create_dir_all(root.join("kho-hinh")).unwrap();
        hinh(&root, "h1", "mã 1", 0);
        hinh(&root, "h2", "mã 2", 0);
        let p = crate::dbcmd::db_path_in(&root);
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        (root, dich, Db::create(&p).unwrap())
    }

    #[test]
    fn sao_luu_roi_lay_lai_tren_may_trong() {
        let (root, dich, db) = dung("saoluu-1");
        let b = tao(&root, c(&db), &dich, r#"{"hedu.examdraft.v1":"x"}"#, "t", 1_000_000, false).unwrap().unwrap();
        let p = PathBuf::from(&b.duong_dan);
        assert_eq!((b.so.de, b.so.doc_de, b.so.anh, b.so.kho_hinh), (2, 1, 1, true));
        assert!(p.join("hedu.db").is_file() && !p.join("exam-library/backups").exists() && !p.join("exam-library/trash").exists() && !p.join("xu-li-tex/build").exists());
        assert!(tao(&root, c(&db), &dich, r#"{"hedu.examdraft.v1":"x"}"#, "t", 1_000_100, false).unwrap().is_none(), "không đổi gì thì không chép lại");
        assert!(tao(&root, c(&db), &dich, r#"{"hedu.examdraft.v1":"y"}"#, "t", 1_000_200, false).unwrap().is_some(), "chỉ đổi bản nháp cũng phải chép");

        let moi = crate::testutil::dir("saoluu-1").join("may-moi");
        let r = bu_thieu(&moi, &p).unwrap();
        assert_eq!((r.de, r.doc_de, r.anh, r.hinh, r.ban_tex), (2, 1, 1, 2, 1));
        assert_eq!(fs::read_to_string(moi.join("exam-library/projects/d1/main.tex")).unwrap(), "đề 1");
        assert!(moi.join("exam-library/projects/d1/.hedu/a.json").is_file() && moi.join("ocr-projects/p1-doc-de/pages/1.jpg").is_file());
        kiem_sqlite(&moi.join("kho-hinh/kho-hinh.db")).unwrap();
        assert_eq!(thu_muc_con(&moi.join("exam-library/projects")).len(), 2, "không sót thư mục chép dở");
        let r2 = bu_thieu(&moi, &p).unwrap();
        assert_eq!((r2.de, r2.doc_de, r2.anh, r2.hinh, r2.ban_tex), (0, 0, 0, 0, 0), "lấy lại lần hai không nhân đôi");
    }

    /// Máy mới đã dùng một chút rồi mới lấy lại: mọi thứ trong bản sao lưu vẫn phải về đủ, đồ của máy mới giữ nguyên.
    #[test]
    fn may_moi_da_dung_mot_chut_van_lay_lai_du() {
        let (root, dich, db) = dung("saoluu-5");
        ghi(&root, "xu-li-tex/nhap-b1.tex", "nháp riêng cũ");
        ghi(&root, DS_TEX, r#"{"v":1,"items":[{"id":"b1","name":"Riêng cũ"}],"active":"b1"}"#);
        let b = tao(&root, c(&db), &dich, "{}", "t", 1_000_000, true).unwrap().unwrap();
        let (p, moi) = (PathBuf::from(&b.duong_dan), crate::testutil::dir("saoluu-5").join("may-moi"));
        fs::create_dir_all(moi.join("kho-hinh")).unwrap();
        hinh(&moi, "moi", "mã mới", 0);
        hinh(&moi, "h2", "mã 2 đã sửa ở máy mới", 1);
        ghi(&moi, "xu-li-tex/nhap.tex", "chữ máy mới");
        ghi(&moi, "xu-li-tex/nhap-m1.tex", "riêng máy mới");
        ghi(&moi, DS_TEX, r#"{"v":1,"items":[{"id":"m1","name":"Riêng mới"}],"active":"m1"}"#);
        let r = bu_thieu(&moi, &p).unwrap();
        assert_eq!((r.hinh, r.ban_tex), (1, 2), "thêm h1; thêm bàn nháp riêng và bàn nháp chính cũ");
        let k = Connection::open(moi.join("kho-hinh/kho-hinh.db")).unwrap();
        let ds: Vec<(String, i64)> = k.prepare("SELECT code, da_xoa FROM item ORDER BY id").unwrap().query_map([], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().map(|x| x.unwrap()).collect();
        assert_eq!(ds, vec![("mã 1".into(), 0), ("mã 2 đã sửa ở máy mới".into(), 1), ("mã mới".into(), 0)], "hình đang có và hình trong thùng rác giữ nguyên");
        assert_eq!(k.query_row("SELECT COUNT(*) FROM node WHERE id='muc-h1'", [], |r| r.get::<_, i64>(0)).unwrap(), 1, "mục chứa hình cũng về theo");
        assert_eq!(fs::read_to_string(moi.join("xu-li-tex/nhap.tex")).unwrap(), "chữ máy mới");
        let j: serde_json::Value = serde_json::from_slice(&fs::read(moi.join(DS_TEX)).unwrap()).unwrap();
        let ids: Vec<&str> = j["items"].as_array().unwrap().iter().map(|x| x["id"].as_str().unwrap()).collect();
        assert_eq!((ids.len(), ids[0], ids[1], j["active"].as_str()), (3, "m1", "b1", Some("m1")));
        assert!(ids[2].len() <= 40 && ids[2].bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-'), "tên ngăn hợp lệ với texscratch");
        assert_eq!(fs::read_to_string(moi.join(format!("xu-li-tex/nhap-{}.tex", ids[2]))).unwrap(), "nháp");
        assert_eq!(bu_thieu(&moi, &p).unwrap(), Bu { nhap: Some("{}".into()), ..Bu::default() }, "lấy lại lần hai không nhân đôi");

        let trong = crate::testutil::dir("saoluu-5").join("may-trong");
        ghi(&trong, "xu-li-tex/nhap.tex", " \n");
        assert_eq!(bu_thieu(&trong, &p).unwrap().ban_tex, 2);
        assert_eq!(fs::read_to_string(trong.join("xu-li-tex/nhap.tex")).unwrap(), "nháp", "bàn nháp chính trắng thì nhận luôn bản cũ");
    }

    #[test]
    fn khong_ghi_de_va_khong_keo_de_trong_thung_rac() {
        let (root, dich, db) = dung("saoluu-2");
        let b = tao(&root, c(&db), &dich, "{}", "t", 1_000_000, true).unwrap().unwrap();
        ghi(&root, "exam-library/projects/d1/main.tex", "đã sửa");
        ghi(&root, "question-images/a.png", "ảnh mới");
        fs::rename(root.join("exam-library/projects/d2"), root.join("exam-library/trash/d2")).unwrap();
        let r = bu_thieu(&root, Path::new(&b.duong_dan)).unwrap();
        assert_eq!((r.de, r.anh, r.hinh), (0, 0, 0));
        assert_eq!(fs::read_to_string(root.join("exam-library/projects/d1/main.tex")).unwrap(), "đã sửa");
        assert_eq!(fs::read_to_string(root.join("question-images/a.png")).unwrap(), "ảnh mới");
    }

    #[test]
    fn giu_ba_ban_khong_dung_do_nguoi_khac_va_chan_noi_sai() {
        let (root, dich, db) = dung("saoluu-3");
        ghi(&dich, "HEdu-sao-luu/anh-cua-toi/x.txt", "giữ");
        for i in 0..5 { tao(&root, c(&db), &dich, "{}", "t", 1_000_000 + i * 60, true).unwrap().unwrap(); }
        tao(&root, c(&db), &dich, "{}", "t", 1_000_240, true).unwrap().unwrap(); // trùng giây ⇒ tên -2
        let l = liet_ke(&dich);
        assert_eq!(l.len(), GIU);
        assert!(l[0].duong_dan.ends_with("-2"));
        assert!(dich.join("HEdu-sao-luu/anh-cua-toi/x.txt").is_file(), "không dọn thứ không phải của HEdu");
        assert!(tao(&root, c(&db), &root.join("question-images"), "{}", "t", 1, true).is_err(), "không cho chọn thư mục dữ liệu");
        assert!(tao(&root, c(&db), &dich.join("khong-co"), "{}", "t", 1, true).unwrap_err().contains("USB"));
        assert_eq!(tim_ban(&dich).unwrap(), l[0]);
        assert_eq!(tim_ban(&dich.join(THU_MUC)).unwrap(), l[0]);
        assert!(tim_ban(&root).is_err());
        assert!(bu_thieu(&root, &dich).is_err());
        assert!(ten_ban("20261225-101500") && ten_ban("20261225-101500-12") && !ten_ban("20261225-101500-") && !ten_ban("anh-cua-toi-2026"));
    }

    #[test]
    fn loi_giua_chung_khong_de_lai_ban_do() {
        let (root, dich, db) = dung("saoluu-4");
        fs::write(root.join("kho-hinh/kho-hinh.db"), "không phải sqlite, đủ dài để SQLite đọc phần đầu và từ chối").unwrap();
        assert!(tao(&root, c(&db), &dich, "{}", "t", 1_000_000, true).is_err());
        assert!(liet_ke(&dich).is_empty());
        assert_eq!(fs::read_dir(dich.join(THU_MUC)).unwrap().count(), 0);
    }
}
