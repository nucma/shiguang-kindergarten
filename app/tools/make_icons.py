# -*- coding: utf-8 -*-
"""
make_icons.py · 从 Remix Icon 4.5 提取需要的图标，生成本地 SVG sprite

用法：python tools/make_icons.py
产物：assets/icons-remix.js  （离线可用，无需联网、无需字体文件）

图标来源：Remix Icon v4.5.0  https://remixicon.com  (Apache License 2.0)
"""
import json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CDN = "https://cdn.jsdelivr.net/npm/remixicon@4.5.0/icons"
FILES_JSON = os.path.join(ROOT, "_files.json")

# 应用内图标名 -> Remix Icon 文件名
MAP = {
    # 花与自然
    "flower": "flower-line", "tree": "tree-line", "sprout": "seedling-line",
    "plant": "plant-line", "leaf": "leaf-line", "star": "star-line",
    "heart": "heart-line", "sun": "sun-line", "cloud": "cloud-line",
    "moon": "moon-line",
    # 导航
    "plus": "add-line", "calendar": "calendar-check-line", "broom": "brush-line",
    "wheel": "compass-3-line", "group": "group-line", "gift": "gift-line",
    "chart": "bar-chart-line", "cog": "settings-3-line", "home": "home-line",
    "users": "team-line", "timer": "timer-line", "water": "cup-line",
    "mood": "emotion-line", "seat": "layout-grid-line", "play": "play-line",
    "tools": "tools-line", "trophy": "trophy-line", "cake": "cake-line",
    # 值日项目
    "tissue": "file-paper-2-line", "towel": "drop-line", "table": "table-line",
    "sweep": "brush-line",
    # 礼品与荣誉
    "crown": "vip-crown-line", "badge": "award-line", "book": "book-open-line",
    "bowl": "bowl-line", "flag": "flag-line", "sticker": "emoji-sticker-line",
    "pencil": "pencil-line",
    # 操作
    "check": "check-line", "close": "close-line", "edit": "edit-line",
    "trash": "delete-bin-line", "undo": "arrow-go-back-line",
    "search": "search-line", "export": "download-line", "import": "upload-line",
    "camera": "camera-line", "scan": "scan-line", "clock": "time-line",
    "warn": "error-warning-line", "info": "information-line", "save": "save-line",
    "refresh": "refresh-line", "prev": "arrow-left-s-line", "next": "arrow-right-s-line",
    "print": "printer-line", "sort": "sort-asc",
    # 三端 / 权限
    "lock": "lock-line", "unlock": "lock-unlock-line", "shield": "shield-check-line",
    "eye": "eye-line", "eyeoff": "eye-off-line", "phone": "smartphone-line",
    "screen": "tv-line", "pc": "computer-line", "parent": "parent-line",
    "qr": "qr-code-line", "key": "key-line", "login": "login-box-line",
    "logout": "logout-box-line", "wifi": "wifi-line", "device": "device-line",
    "logout2": "logout-circle-line",
}


def load_index():
    if os.path.exists(FILES_JSON):
        d = json.load(open(FILES_JSON, encoding="utf-8"))
        files = [f["name"] for f in d["files"]]
    else:
        url = "https://data.jsdelivr.com/v1/packages/npm/remixicon@4.5.0?structure=flat"
        with urllib.request.urlopen(url, timeout=60) as r:
            d = json.loads(r.read().decode("utf-8"))
        files = [f["name"] for f in d["files"]]
    idx = {}
    for f in files:
        if f.startswith("/icons/") and f.endswith(".svg"):
            idx[f.split("/")[-1][:-4]] = f
    return idx


def fetch(args):
    import subprocess, time
    app, remix, path = args
    url = CDN + path
    for attempt in range(3):
        try:
            p = subprocess.run(["curl", "-sL", "--max-time", "15", url],
                               capture_output=True, timeout=25)
            s = p.stdout.decode("utf-8", "replace")
            if s.strip().startswith("<"):
                return app, remix, s
        except Exception:
            pass
        time.sleep(0.6 * (attempt + 1))
    return app, remix, None


def inner(svg):
    svg = re.sub(r"<\?xml[^>]*\?>", "", svg)
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    svg = re.sub(r"<title>.*?</title>", "", svg, flags=re.S)
    m = re.search(r"<svg[^>]*>(.*?)</svg>", svg, re.S)
    body = m.group(1) if m else svg
    vb = re.search(r'viewBox="([^"]+)"', svg)
    return (vb.group(1) if vb else "0 0 24 24"), body.strip()


def build_local():
    """从 _icons/<name>.svg 构建 sprite（下载由 shell 完成，绕开子进程网络限制）"""
    d = os.path.join(ROOT, "_icons")
    out = {}
    for app in sorted(MAP):
        f = os.path.join(d, app + ".svg")
        if not os.path.exists(f):
            print("  !! 缺少:", app)
            continue
        svg = open(f, encoding="utf-8").read()
        if not svg.strip().startswith("<"):
            print("  !! 内容异常:", app)
            continue
        vb, body = inner(svg)
        out[app] = (vb, body)
    write_sprite(out)


def write_sprite(out):
    syms = []
    for app in sorted(out):
        vb, body = out[app]
        syms.append('<symbol id="ic-%s" viewBox="%s" fill="currentColor">%s</symbol>'
                    % (app, vb, body))
    sprite = "".join(syms)
    js = """/* =========================================================
   icons-remix.js · 自动生成，请勿手改
   来源：Remix Icon v4.5.0（remixicon.com，Apache License 2.0）
   生成：tools/make_icons.py
   共 %d 个图标
   ========================================================= */
(function () {
  var SPRITE = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">' +
    %s +
    '</svg>';
  function inject() {
    if (document.getElementById('__remixSprite')) return;
    var d = document.createElement('div');
    d.id = '__remixSprite';
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = SPRITE;
    document.body.insertBefore(d, document.body.firstChild);
  }
  if (document.body) inject();
  else document.addEventListener('DOMContentLoaded', inject);
})();
""" % (len(syms), json.dumps(sprite, ensure_ascii=False))
    dst = os.path.join(ROOT, "assets", "icons-remix.js")
    open(dst, "w", encoding="utf-8").write(js)
    print("已生成 %s，共 %d 个图标，%.1f KB" % (dst, len(syms), len(js) / 1024))


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "auto"
    if mode == "list":
        idx = load_index()
        for app, remix in sorted(MAP.items()):
            p = idx.get(remix) or idx.get(remix + "-line")
            if p:
                print("%s|%s" % (app, p))
        return
    if mode == "build":
        build_local()
        return
    idx = load_index()
    jobs, missing = [], []
    for app, remix in MAP.items():
        if remix in idx:
            jobs.append((app, remix, idx[remix]))
        elif remix + "-line" in idx:
            jobs.append((app, remix, idx[remix + "-line"]))
        else:
            missing.append((app, remix))
    print("待下载 %d 个，缺失 %d 个" % (len(jobs), len(missing)))
    for m in missing:
        print("  !! 未找到:", m)

    out = {}
    with ThreadPoolExecutor(max_workers=1) as ex:
        for app, remix, svg in ex.map(fetch, jobs):
            if svg is None:
                print("  !! 下载失败:", app, remix)
                continue
            vb, body = inner(svg)
            out[app] = (vb, body)

    syms = []
    for app in sorted(out):
        vb, body = out[app]
        syms.append('<symbol id="ic-%s" viewBox="%s" fill="currentColor">%s</symbol>'
                    % (app, vb, body))
    sprite = "".join(syms)

    js = """/* =========================================================
   icons-remix.js · 自动生成，请勿手改
   来源：Remix Icon v4.5.0（remixicon.com，Apache License 2.0）
   生成：tools/make_icons.py
   共 %d 个图标
   ========================================================= */
(function () {
  var SPRITE = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">' +
    %s +
    '</svg>';
  function inject() {
    if (document.getElementById('__remixSprite')) return;
    var d = document.createElement('div');
    d.id = '__remixSprite';
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = SPRITE;
    document.body.insertBefore(d, document.body.firstChild);
  }
  if (document.body) inject();
  else document.addEventListener('DOMContentLoaded', inject);
})();
""" % (len(syms), json.dumps(sprite, ensure_ascii=False))

    dst = os.path.join(ROOT, "assets", "icons-remix.js")
    open(dst, "w", encoding="utf-8").write(js)
    print("已生成 %s，共 %d 个图标，%.1f KB" % (dst, len(syms), len(js) / 1024))


if __name__ == "__main__":
    main()
