// 拾光 · 教室大屏 —— 最小 Tauri 2 启动骨架。
//
// 硬事实（SPEC.md §1.2 / §8.3，platform/README.md）：
// 1) Tauri 2 复用系统 Edge WebView2 运行时，**不自带也不打包 Chromium**；
// 2) 前置：rustup 安装 Rust 工具链，系统已装 WebView2 运行时（缺失需 Evergreen Runtime）；
// 3) 本机 rustc/cargo 实测未安装，本次只落源码，未尝试安装、未编译。
//
// 配置对应：tauri.conf.json 位于上一级（apps/desktop/tauri/tauri.conf.json），
// 不在 Cargo manifest 目录，因此 generate_context! 必须显式指向 ../tauri.conf.json。
// 其中 build.devUrl = http://127.0.0.1:5173（开发态），
// build.frontendDist = ../../web-teacher/dist（打包态，相对该 conf 所在目录解析）。

// release 下隐藏 Windows 控制台窗口；debug 下保留以便看日志。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!("../tauri.conf.json"))
        .expect("启动 Tauri 应用失败：请确认 WebView2 运行时与 tauri.conf.json 均可用");
}
