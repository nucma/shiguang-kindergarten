// 拾光 · 教室大屏 —— Tauri 2 桌面壳：在线更新 Rust 后端命令。
//
// 硬事实（SPEC.md §1.2 / §8.3，platform/README.md）：
// 1) Tauri 2 复用系统 Edge WebView2 运行时，**不自带也不打包 Chromium**；
// 2) 前置：rustup 安装 Rust 工具链，系统已装 WebView2 运行时（缺失需 Evergreen Runtime）；
// 3) 配置对应：tauri.conf.json 位于上一级，generate_context! 显式指向 ../tauri.conf.json。
//
// 本文件提供 5 个 #[tauri::command]，前端经 window.__TAURI_INTERNALS__.invoke 调用：
//   update_dir / download_update / download_status / install_update / open_update_dir
// 权限最小化：不启用 fs/shell/http 插件，只用 std + reqwest + Tauri 自带 command 机制；
// 自定义 command 无需额外 capability（capabilities/default.json 保持不变）。

// release 下隐藏 Windows 控制台窗口；debug 下保留以便看日志。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use reqwest::Url;
use serde::Serialize;
use tauri::Manager;

// ---------------------------------------------------------------------------
// 下载状态（全局单例，前端轮询 download_status）
// ---------------------------------------------------------------------------

/// 前端按 state / percent / path / error 四个字段读取。
#[derive(Clone, Serialize)]
pub struct DownloadState {
    pub state: String, // idle | downloading | done | error
    pub percent: u8,   // 0..=100，未知长度保持 0
    pub path: String,  // 完成时的安装包绝对路径
    pub error: String, // 错误描述
}

impl Default for DownloadState {
    fn default() -> Self {
        Self {
            state: "idle".into(),
            percent: 0,
            path: String::new(),
            error: String::new(),
        }
    }
}

fn dl_state() -> &'static Mutex<DownloadState> {
    static STATE: OnceLock<Mutex<DownloadState>> = OnceLock::new();
    STATE.get_or_init(|| Mutex::new(DownloadState::default()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// 下载任务代次与最近活动时间：新任务可顶替卡死的旧任务，旧任务也不再回写状态。
const DOWNLOAD_STALE_MS: u64 = 20_000;
static ACTIVE_DOWNLOAD_GEN: AtomicU64 = AtomicU64::new(0);
static DOWNLOAD_LAST_TICK: AtomicU64 = AtomicU64::new(0);

fn is_active_gen(gen: u64) -> bool {
    ACTIVE_DOWNLOAD_GEN.load(Ordering::SeqCst) == gen
}

fn touch_download() {
    DOWNLOAD_LAST_TICK.store(now_ms(), Ordering::SeqCst);
}

/// 仅当本次任务仍是当前任务时才写状态，避免被顶替后的旧任务改坏新任务进度。
fn mutate_state_for(gen: u64, f: impl FnOnce(&mut DownloadState)) {
    let mut guard = dl_state().lock().unwrap_or_else(|e| e.into_inner());
    if is_active_gen(gen) {
        f(&mut guard);
    }
}

fn fail_download(gen: u64, message: String) {
    mutate_state_for(gen, |s| {
        s.state = "error".into();
        s.error = message;
    });
}

// ---------------------------------------------------------------------------
// 更新目录：优先 exe 旁 update/，不可写降级 %LOCALAPPDATA%\拾光\update\
// ---------------------------------------------------------------------------

/// 目录可写探测：创建目录 + 写探针文件 + 删除探针。
fn is_writable_dir(dir: &Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let probe = dir.join(format!(".__sg_probe_{}_{}", std::process::id(), nanos));
    match fs::write(&probe, b"probe") {
        Ok(_) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

/// 计算实际使用的更新目录（每次调用重新探测，恰好是契约要求的行为）。
fn resolve_update_dir() -> PathBuf {
    // 方案 A：安装目录旁。admin 模式装到 Program Files 时普通权限不可写，探测会失败。
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            let beside = parent.join("update");
            if is_writable_dir(&beside) {
                return beside;
            }
        }
    }

    // 方案 B：用户 LOCALAPPDATA。普通权限必然可写。
    let fallback = match std::env::var("LOCALAPPDATA") {
        Ok(v) if !v.trim().is_empty() => PathBuf::from(v).join("拾光").join("update"),
        _ => std::env::temp_dir().join("拾光").join("update"),
    };
    // 尽力创建；即使失败也返回该路径，由后续写入报错给出明确原因。
    let _ = fs::create_dir_all(&fallback);
    fallback
}

#[tauri::command]
fn update_dir() -> String {
    resolve_update_dir().to_string_lossy().into_owned()
}

// ---------------------------------------------------------------------------
// 安全校验：URL 白名单 / 文件名 basename / 安装路径必须在 update 目录内
// ---------------------------------------------------------------------------

const ALLOWED_REPO_PATH: &str = "/nucma/shiguang-kindergarten";

/// 只允许 https + github.com/gitee.com + 指定仓库路径。
fn validate_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|e| format!("URL 解析失败: {e}"))?;
    if url.scheme() != "https" {
        return Err(format!("仅允许 HTTPS 下载，实际 scheme={}", url.scheme()));
    }
    let host = url.host_str().unwrap_or("");
    if !(host.eq_ignore_ascii_case("github.com") || host.eq_ignore_ascii_case("gitee.com")) {
        return Err(format!("下载域名不在白名单: {host}"));
    }
    let path = url.path();
    if !(path == ALLOWED_REPO_PATH || path.starts_with(&format!("{ALLOWED_REPO_PATH}/"))) {
        return Err(format!("下载路径不在允许仓库内: {path}"));
    }
    Ok(url)
}

/// 文件名只允许 basename（无路径分隔符/无 .. /无盘符冒号），且 .exe/.msi 结尾。
fn validate_filename(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("文件名不能为空".into());
    }
    if name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || name.contains(':')
        || name.contains('\0')
    {
        return Err(format!("文件名含非法路径字符: {name}"));
    }
    if Path::new(name).file_name().and_then(|s| s.to_str()) != Some(name) {
        return Err(format!("文件名必须是 basename: {name}"));
    }
    let lower = name.to_ascii_lowercase();
    if !(lower.ends_with(".exe") || lower.ends_with(".msi")) {
        return Err(format!("安装包必须是 .exe 或 .msi 结尾: {name}"));
    }
    Ok(())
}

/// 安装路径校验：绝对路径 + basename 合法 + 经 canonicalize 后位于 update_dir 之内（防穿越）。
fn validate_install_path(raw: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(raw);
    if !path.is_absolute() {
        return Err(format!("安装路径必须是绝对路径: {raw}"));
    }
    let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("");
    validate_filename(name)?;

    let root_raw = resolve_update_dir();
    // 两边都 canonicalize：把 .. 与符号链接归一化后再比前缀，杜绝绕过。
    let root = fs::canonicalize(&root_raw).unwrap_or(root_raw);
    let target = fs::canonicalize(&path)
        .map_err(|e| format!("安装包不存在或不可访问: {e}"))?;
    if !target.starts_with(&root) {
        return Err(format!("安装路径不在更新目录内: {raw}"));
    }
    Ok(target)
}

// ---------------------------------------------------------------------------
// 命令：启动下载 / 查询状态
// ---------------------------------------------------------------------------

#[tauri::command]
fn download_update(url: String, filename: String) -> Result<bool, String> {
    let parsed = validate_url(&url)?;
    validate_filename(&filename)?;

    let now = now_ms();
    let my_gen;
    {
        let mut guard = dl_state().lock().unwrap_or_else(|e| e.into_inner());
        let last_tick = DOWNLOAD_LAST_TICK.load(Ordering::SeqCst);
        // 只有在「确实仍在下载且最近还有动静」时拒绝；超过 20 秒无进度视为旧任务已卡死，允许新任务接管。
        if guard.state == "downloading" && now.saturating_sub(last_tick) < DOWNLOAD_STALE_MS {
            return Err("已有下载任务进行中，请等待完成".into());
        }
        my_gen = ACTIVE_DOWNLOAD_GEN.fetch_add(1, Ordering::SeqCst) + 1;
        DOWNLOAD_LAST_TICK.store(now, Ordering::SeqCst);
        guard.state = "downloading".into();
        guard.percent = 0;
        guard.path.clear();
        guard.error.clear();
    }

    let dir = resolve_update_dir();
    // 每次任务用独立临时文件，旧任务被顶替后不会和新任务抢同一个 .part。
    let part_name = format!("{filename}.{my_gen}.part");
    let final_name = filename.clone();

    // 后台任务：不阻塞 UI，立即返回 Ok(true)。
    tauri::async_runtime::spawn(async move {
        run_download(my_gen, parsed, dir, part_name, final_name).await;
    });

    Ok(true)
}

/// 流式下载到 .part，完成后 rename；全程更新全局状态。
async fn run_download(gen: u64, url: Url, dir: PathBuf, part_name: String, final_name: String) {
    let client = match reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .timeout(Duration::from_secs(600))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            fail_download(gen, format!("创建 HTTP 客户端失败: {e}"));
            return;
        }
    };

    let mut resp = match client.get(url).send().await {
        Ok(r) => r,
        Err(e) => {
            fail_download(gen, format!("下载请求失败: {e}"));
            return;
        }
    };
    if !is_active_gen(gen) {
        return;
    }

    if !resp.status().is_success() {
        let status = resp.status();
        fail_download(gen, format!("下载返回非成功状态: {status}"));
        return;
    }

    let total = resp.content_length();
    let part_path = dir.join(&part_name);
    let final_path = dir.join(&final_name);

    let mut file = match File::create(&part_path) {
        Ok(f) => f,
        Err(e) => {
            fail_download(gen, format!("创建临时文件失败: {e}"));
            return;
        }
    };

    let mut downloaded: u64 = 0;
    // reqwest 0.13 的 chunk().await 返回 Result<Option<Bytes>, Error>：
    // Ok(Some)=数据块 / Ok(None)=流结束 / Err=中断，必须三态分别处理。
    loop {
        let bytes = match resp.chunk().await {
            Ok(Some(b)) => b,
            Ok(None) => break,
            Err(e) => {
                let _ = fs::remove_file(&part_path);
                fail_download(gen, format!("下载数据流中断: {e}"));
                return;
            }
        };
        if !is_active_gen(gen) {
            let _ = fs::remove_file(&part_path);
            return;
        }
        touch_download();
        if let Err(e) = file.write_all(&bytes) {
            let _ = fs::remove_file(&part_path);
            fail_download(gen, format!("写入临时文件失败: {e}"));
            return;
        }
        downloaded += bytes.len() as u64;
        if let Some(total) = total {
            if total > 0 {
                let pct = ((downloaded as f64 / total as f64) * 100.0).min(100.0) as u8;
                mutate_state_for(gen, |s| s.percent = pct);
            }
        }
    }

    if let Err(e) = file.flush() {
        let _ = fs::remove_file(&part_path);
        fail_download(gen, format!("刷新临时文件失败: {e}"));
        return;
    }
    drop(file); // Windows 上必须先关闭句柄才能 rename。

    // 完成前在同一把锁内确认自己仍是当前任务，避免旧任务覆盖新任务写好的安装包。
    let mut guard = dl_state().lock().unwrap_or_else(|e| e.into_inner());
    if !is_active_gen(gen) {
        let _ = fs::remove_file(&part_path);
        return;
    }
    if let Err(e) = fs::rename(&part_path, &final_path) {
        let _ = fs::remove_file(&part_path);
        guard.state = "error".into();
        guard.error = format!("保存安装包失败: {e}");
        return;
    }
    guard.state = "done".into();
    guard.percent = 100;
    guard.path = final_path.to_string_lossy().into_owned();
    guard.error.clear();
    DOWNLOAD_LAST_TICK.store(now_ms(), Ordering::SeqCst);
}

#[tauri::command]
fn download_status() -> DownloadState {
    let guard = dl_state().lock().unwrap_or_else(|e| e.into_inner());
    guard.clone()
}

// ---------------------------------------------------------------------------
// 命令：启动安装 / 打开更新目录
// ---------------------------------------------------------------------------

/// 校验通过后 spawn 安装程序并立即返回；不做静默参数、不自动清理。
#[tauri::command]
fn install_update(path: String) -> Result<bool, String> {
    let target = validate_install_path(&path)?;
    Command::new(&target)
        .spawn()
        .map_err(|e| format!("启动安装程序失败: {e}"))?;
    // spawn 成功即返回，不等待安装进程结束（安装程序自行弹 UAC）。
    Ok(true)
}

#[tauri::command]
fn open_update_dir() -> Result<bool, String> {
    let dir = resolve_update_dir();
    // explorer.exe 即使返回非 0 退出码，通常也已打开窗口，故只看 spawn 是否成功。
    Command::new("explorer.exe")
        .arg(&dir)
        .spawn()
        .map_err(|e| format!("打开更新目录失败: {e}"))?;
    Ok(true)
}

// ---------------------------------------------------------------------------
// 命令：开机自启（HKCU Run 键，免管理员、可随时关掉）
// ---------------------------------------------------------------------------

const AUTOSTART_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const AUTOSTART_NAME: &str = "ShiguangClassroom";

fn exe_path() -> PathBuf {
    std::env::current_exe().unwrap_or_else(|_| PathBuf::from(""))
}

/// 开机自启开关：写 HKCU\...\Run，值带 `--classroom`，开机直接进教室大屏并全屏。
#[tauri::command]
fn set_autostart(enable: bool) -> Result<bool, String> {
    let exe = exe_path();
    if enable && !exe.exists() {
        return Err("找不到当前程序路径".into());
    }
    let value = format!("\"{}\" --classroom", exe.display());
    let out = if enable {
        Command::new("reg")
            .args([
                "add", AUTOSTART_KEY,
                "/v", AUTOSTART_NAME,
                "/t", "REG_SZ",
                "/d", value.as_str(),
                "/f",
            ])
            .output()
    } else {
        Command::new("reg")
            .args(["delete", AUTOSTART_KEY, "/v", AUTOSTART_NAME, "/f"])
            .output()
    }
    .map_err(|e| format!("调用注册表失败: {e}"))?;
    // 关闭时「值不存在」返回非 0，同样视为已关闭
    Ok(out.status.success() || !enable)
}

#[tauri::command]
fn get_autostart() -> bool {
    let out = Command::new("reg")
        .args(["query", AUTOSTART_KEY, "/v", AUTOSTART_NAME])
        .output();
    match out {
        Ok(o) => o.status.success(),
        Err(_) => false,
    }
}

/// 全屏开关：教室大屏习惯铺满整块屏幕，后台编辑时再退出。
#[tauri::command]
fn set_fullscreen(window: tauri::WebviewWindow, on: bool) -> Result<bool, String> {
    window
        .set_fullscreen(on)
        .map_err(|e| format!("切换全屏失败: {e}"))?;
    Ok(on)
}

#[tauri::command]
fn is_fullscreen(window: tauri::WebviewWindow) -> bool {
    window.is_fullscreen().unwrap_or(false)
}

/// 本次进程是否以「教室大屏」模式启动（开机自启 / 快捷方式带 --classroom）
#[tauri::command]
fn boot_classroom() -> bool {
    std::env::args().any(|a| a == "--classroom")
}

fn main() {
    // 开机自启（或安装器快捷方式）带 --classroom：直接进教室大屏并全屏
    let want_classroom = std::env::args().any(|a| a == "--classroom" || a == "--fullscreen");
    tauri::Builder::default()
        .setup(move |app| {
            if want_classroom {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.set_fullscreen(true);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            update_dir,
            download_update,
            download_status,
            install_update,
            open_update_dir,
            set_autostart,
            get_autostart,
            set_fullscreen,
            is_fullscreen,
            boot_classroom,
        ])
        .run(tauri::generate_context!("../tauri.conf.json"))
        .expect("启动 Tauri 应用失败：请确认 WebView2 运行时与 tauri.conf.json 均可用");
}

// build 2026-12-22T17:26:56.5283304+08:00
