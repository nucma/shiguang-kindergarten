// Tauri 2 构建脚本：每个平台都必须跑，不能加平台条件判断。
//
// 硬事实：本机 rustc/cargo 未安装，本骨架未编译验证；首次装好 Rust 工具链后由 cargo 执行。
// tauri-build 会读取 capabilities/ 下的权限文件、解析 ACL、生成 gen/schemas，
// 并把 frontendDist 指定的前端产物嵌入二进制。

fn main() {
    // tauri.conf.json 不在 Cargo manifest 目录（src-tauri/），而在上一级目录，
    // 所以用 config_path 显式指定；不指定会在 src-tauri/ 下找不到配置而构建失败。
    tauri_build::try_build(
        tauri_build::Attributes::new().config_path("../tauri.conf.json"),
    )
    .expect("tauri-build 失败：请检查 ../tauri.conf.json 与 capabilities/default.json");
}
