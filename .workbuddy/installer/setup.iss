; ============================================================
; 拾光 · 幼儿园班级工作台 —— 安装程序脚本（Inno Setup 6）
; 界面语言：简体中文（使用官方 ChineseSimplified.isl 语言包）
; 生成日期：2026-12-19
; v2.0.1：布局遮挡修复、表扬合并、独立倒计时页、分组与兑换动效、更名点名、头像文件夹导入
; ============================================================

#define MyAppName "拾光 · 幼儿园班级工作台"
#define MyAppVersion "2.0.10"
#define MyAppPublisher "李晓静&陈虎飞"
#define MyAppExeName "shiguang-classroom-desktop.exe"

[Setup]
; ---- 应用基本信息（全部中文）----
AppId={{8F3C1A92-4C61-4E0B-9A57-2D7E6B4F1C33}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppComments=拾光 · 幼儿园班级工作台：教室大屏与后台管理，数据保存在本机。

; ---- 安装目录 ----
DefaultDirName={autopf}\拾光·班级工作台
DefaultGroupName=拾光 · 幼儿园班级工作台
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName=卸载 拾光 · 幼儿园班级工作台

; ---- 输出 ----
; 输出用纯英文路径+文件名：中文路径在「为所有用户」提权重启(ShellExecuteEx)时会触发错误代码5
OutputDir=F:\sg-installer
OutputBaseFilename=shiguang-setup-v2.0.10
SetupIconFile=F:\0Project\幼儿积分\platform\apps\desktop\tauri\icons\icon.ico
Compression=lzma2/max
SolidCompression=yes
LZMAUseSeparateProcess=yes
DiskSpanning=no

; ---- 界面 ----
WizardStyle=modern
WizardImageFile=F:\0Project\幼儿积分\.workbuddy\installer\wizard-large.png
WizardSmallImageFile=F:\0Project\幼儿积分\.workbuddy\installer\wizard-small.png
WizardImageStretch=yes
WizardImageAlphaFormat=defined
ShowTasksTreeLines=no
UsePreviousAppDir=yes
CloseApplications=yes
RestartApplications=no
ShowLanguageDialog=no
DisableProgramGroupPage=no
; 启动即请求管理员权限（UAC）。Inno 在已提权状态下默认「为所有用户安装」，
; 不再显示「为我 / 为所有用户」选择页——这正是用户确认的合理行为。
; 好处：无需二次提权(ShellExecuteEx)，彻底规避错误代码5；桌面/开始菜单快捷方式选择照常保留。
PrivilegesRequired=admin

[Languages]
Name: "ChineseSimplified"; MessagesFile: "F:\0Project\幼儿积分\.workbuddy\installer\ChineseSimplified.isl"

[CustomMessages]
ChineseSimplified.AppLaunchTitle=运行 拾光 · 班级工作台

[Tasks]
Name: "desktopicon"; Description: "在桌面创建快捷方式，方便老师双击打开"; GroupDescription: "快捷方式："; Flags: unchecked
Name: "startmenuicon"; Description: "在开始菜单创建「拾光 · 幼儿园班级工作台」文件夹"; GroupDescription: "快捷方式："; Flags: unchecked

[Files]
; ---- 主程序与运行库 ----
Source: "F:\0Project\幼儿积分\platform\apps\desktop\tauri\release\{#MyAppExeName}"; DestDir: "{app}"; DestName: "{#MyAppExeName}"; Flags: ignoreversion
Source: "F:\0Project\幼儿积分\platform\apps\desktop\tauri\release\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
; ---- 单机网页版（双击 index.html 即可用，不依赖桌面壳）----
Source: "F:\0Project\幼儿积分\app\*"; DestDir: "{app}\网页版"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
; ---- 开始菜单 ----
Name: "{group}\拾光 · 班级工作台"; Filename: "{app}\{#MyAppExeName}"; Tasks: startmenuicon
Name: "{group}\拾光 · 单机网页版"; Filename: "{app}\网页版\index.html"; Tasks: startmenuicon
Name: "{group}\卸载 拾光"; Filename: "{uninstallexe}"; Tasks: startmenuicon
; ---- 桌面 ----
Name: "{autodesktop}\拾光 · 班级工作台"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:AppLaunchTitle}"; Flags: nowait postinstall skipifsilent runascurrentuser

[UninstallDelete]
Type: filesandordirs; Name: "{app}\网页版"

[Messages]
; ---- 基于官方简体中文语言包，做少量项目定制（其余界面文案已由语言包全中文）----
ChineseSimplified.WelcomeLabel1=欢迎使用 拾光 · 幼儿园班级工作台 安装向导
ChineseSimplified.WelcomeLabel2=即将在您的计算机上安装 拾光 · 幼儿园班级工作台。%n%n所有数据仅保存在本机浏览器，不会上传; 建议安装后定期导出备份。
ChineseSimplified.SelectTasksDesc=请选择要创建的快捷方式，然后单击“下一步”。
ChineseSimplified.SelectTasksLabel2=勾选“桌面快捷方式”可在桌面直接打开; 勾选“开始菜单”可在开始菜单找到拾光。
ChineseSimplified.FinishedHeadingLabel=拾光 · 幼儿园班级工作台 安装完成
ChineseSimplified.InstallingLabel=正在安装 拾光 · 幼儿园班级工作台，请稍候…
ChineseSimplified.UninstallAppTitle=拾光 · 幼儿园班级工作台 卸载
