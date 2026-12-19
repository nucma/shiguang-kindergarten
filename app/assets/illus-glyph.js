/* =========================================================
   illus-glyph.js · 拾光绘本土贴纸图标（孩子身份图形 / 大屏底栏）
   ---------------------------------------------
   与 icons-remix.js 的区别：
   · Remix 是「单色实心/线性」系统图标，适合后台表格与工具按钮；
   · 这里是「贴纸插画」：自带奶白纸底、暖棕描边、双色水彩与高光，
     用在孩子能看见的地方（头像身份图形、教室底栏、奖励）。
   规格统一：viewBox 0 0 64 64 / 描边 2.6 / 线头圆角 / 主体占 44–48px。
   全部内联 SVG，无外部请求，亮暗主题下都清楚。
   ========================================================= */
(function () {
  var INK = '#5B4033';          /* 暖墨棕描边 */
  var PAPER = '#FFFDF8';        /* 纸白底 */

  /* 统一的纸底：外圈一层极淡的暖边，中心一块纸白，像剪下来的圆贴纸 */
  function base(inner) {
    return '<svg viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="30" fill="' + PAPER + '"/>' +
      '<circle cx="32" cy="32" r="30" fill="none" stroke="#F0D9BC" stroke-width="2"/>' +
      inner +
      '</svg>';
  }

  var G = {
    /* 星星：五角，黄底深黄描边，左上一点奶白高光 */
    'ic-star': base(
      '<path d="M32 13l5.6 11.9 12.9 1.7-9.4 9 2.4 12.9L32 42.4 20.5 48.5 22.9 35.6l-9.4-9 12.9-1.7z" fill="#FFCE4A" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M32 20.5l3 6.4 6.9.9-5 4.8 1.3 6.9L32 36.1l-6.2 3.4 1.3-6.9-5-4.8 6.9-.9z" fill="#FFE79B" opacity=".95"/>' +
      '<circle cx="24.6" cy="24.4" r="1.9" fill="#FFFDF8" opacity=".9"/>'
    ),
    /* 太阳：橙心 + 八道圆头光芒 + 笑眼 */
    'ic-sun': base(
      '<g stroke="#F2A02E" stroke-width="3" stroke-linecap="round">' +
      '<path d="M32 8.5v4.6M32 50.9v4.6M8.5 32h4.6M50.9 32h4.6M15.4 15.4l3.3 3.3M45.3 45.3l3.3 3.3M48.6 15.4l-3.3 3.3M18.7 45.3l-3.3 3.3"/></g>' +
      '<circle cx="32" cy="32" r="15.4" fill="#FFCE4A" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="26.6" cy="30" r="1.9" fill="' + INK + '"/><circle cx="37.4" cy="30" r="1.9" fill="' + INK + '"/>' +
      '<path d="M27 37.4c3 3 7 3 10 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="22.4" cy="35" r="2.6" fill="#FF9E8E" opacity=".75"/><circle cx="41.6" cy="35" r="2.6" fill="#FF9E8E" opacity=".75"/>'
    ),
    /* 小红花：五瓣珊瑚红花 + 金心 */
    'ic-flower': base(
      '<g fill="#FF8B78" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round">' +
      '<circle cx="32" cy="18.4" r="8.2"/><circle cx="45" cy="27.4" r="8.2"/><circle cx="40" cy="42.6" r="8.2"/>' +
      '<circle cx="24" cy="42.6" r="8.2"/><circle cx="19" cy="27.4" r="8.2"/></g>' +
      '<circle cx="32" cy="31" r="7.2" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="29.4" cy="28.6" r="1.7" fill="#FFFDF8" opacity=".85"/>'
    ),
    /* 心：珊瑚红心，右上一道奶白高光 */
    'ic-heart': base(
      '<path d="M32 50.6c-9.4-6.6-16-12.6-16-20.2 0-5.2 3.9-9 8.8-9 3 0 5.6 1.4 7.2 3.8 1.6-2.4 4.2-3.8 7.2-3.8 4.9 0 8.8 3.8 8.8 9 0 7.6-6.6 13.6-16 20.2z" fill="#FF8F86" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M24.4 26.4c-2.2.8-3.6 2.8-3.6 5.2" fill="none" stroke="#FFFDF8" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>'
    ),
    /* 月亮：明确的弯月（左侧厚、右侧收尖）+ 两颗小星 */
    'ic-moon': base(
      '<path d="M39 9.6a23.2 23.2 0 1 0 0 44.8A27.6 27.6 0 0 1 39 9.6z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M46.6 17.4l1.9 4.1 4.3.6-3.1 3 0.8 4.3-3.9-2.1-3.9 2.1.8-4.3-3.1-3 4.3-.6z" fill="#FFE79B" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="49.6" cy="35.6" r="2.4" fill="#FFE79B" stroke="' + INK + '" stroke-width="1.4"/>'
    ),
    /* 云：天蓝双色云朵 + 一点雨滴 */
    'ic-cloud': base(
      '<path d="M20.6 43.4c-5 0-9-3.9-9-8.8 0-4.7 3.7-8.5 8.4-8.8 1.3-5 5.8-8.6 11.2-8.6 6.3 0 11.4 5 11.6 11.2 4.2.6 7.4 4.2 7.4 8.5 0 4.7-3.9 8.5-8.7 8.5z" fill="#B9E4FA" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M24.4 33.6c1.4-1.6 3.6-1.6 5 0M36 33.6c1.4-1.6 3.6-1.6 5 0" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round" opacity=".5"/>' +
      '<path d="M27 51.4l-1.6 4.2M35 51.4l-1.6 4.2M43 51.4l-1.6 4.2" stroke="#7DC3EE" stroke-width="2.8" stroke-linecap="round" opacity=".9"/>'
    ),
    /* 叶：两色绿叶 + 中脉 */
    'ic-leaf': base(
      '<path d="M49 15c2.2 16-6 28.4-21 28.4-2.6 0-5-.4-7-1.2C22.4 26.6 32.6 17.6 49 15z" fill="#7FD49A" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M21 51.4c2.6-9.6 9-17 19-21.6" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M43 22.4c-6 1.2-11 4.6-14.4 9.6" fill="none" stroke="#FFFDF8" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>'
    ),
    /* 芽：一株双叶新芽，棕土色茎 */
    'ic-sprout': base(
      '<path d="M32 52V30" stroke="#6BA86A" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M32 34c-3-8-10-11-16-10 0 7 5 12 12 12.4" fill="#8FDD9E" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M32 30c2.6-8 9-11.6 15.4-10.6.4 7.4-4.6 12.6-11.4 13" fill="#6FCB84" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M20 52.6h24" stroke="#C9A27C" stroke-width="3" stroke-linecap="round"/>'
    ),
    /* 树：圆冠大树 + 树干 */
    'ic-tree': base(
      '<path d="M32 51.6V36" stroke="#B97A4B" stroke-width="4.4" stroke-linecap="round"/>' +
      '<circle cx="32" cy="26" r="13.4" fill="#6FCB84" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="21.4" cy="33.4" r="8.6" fill="#8FDD9E" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="42.6" cy="33.4" r="8.6" fill="#59B874" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<circle cx="26.6" cy="19.4" r="3" fill="#FFDF8A" opacity=".85"/>'
    ),
    /* 小皇冠：金色三尖 + 宝石 */
    'ic-crown': base(
      '<path d="M14 44l-2.6-18.6 10.4 7L32 15l10.2 17.4 10.4-7L50 44z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M14.6 48.4h34.8" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="32" cy="34" r="3" fill="#FF8B78" stroke="' + INK + '" stroke-width="1.6"/>' +
      '<circle cx="22.6" cy="38.4" r="2.1" fill="#7DC3EE" stroke="' + INK + '" stroke-width="1.4"/>' +
      '<circle cx="41.4" cy="38.4" r="2.1" fill="#7FD49A" stroke="' + INK + '" stroke-width="1.4"/>'
    ),

    /* ---------------- 大屏底栏用的 10 枚 ---------------- */
    'ic-users': base(
      '<circle cx="25" cy="24" r="8" fill="#FFCFC0" stroke="' + INK + '" stroke-width="2.4"/>' +
      '<path d="M11 49c0-7.4 6.2-12.4 14-12.4S39 41.6 39 49z" fill="#FF9E8E" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<circle cx="43" cy="27" r="6.2" fill="#FFE7A8" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M35 49c0-6 3.6-10.4 9-10.4 5 0 9 4 9 10.4z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>'
    ),
    'ic-screen': base(
      '<rect x="9" y="15" width="46" height="30" rx="5" fill="#BFE7FA" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M22 52h20M32 45v7" stroke="' + INK + '" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path d="M18 24h12M18 31h20" stroke="#FFFDF8" stroke-width="2.6" stroke-linecap="round" opacity=".95"/>' +
      '<circle cx="45" cy="35" r="4" fill="#FFD86B" stroke="' + INK + '" stroke-width="1.6"/>'
    ),
    'ic-checklist': base(
      '<rect x="13" y="12" width="38" height="42" rx="5" fill="#FFFCEE" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M25 10h14v6H25z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M21 26l3.4 3.4 6-6.4" fill="none" stroke="#5FBF7E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M35 27h10" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>' +
      '<path d="M21 39l3.4 3.4 6-6.4" fill="none" stroke="#5FBF7E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M35 40h10" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>'
    ),
    'ic-broom': base(
      '<path d="M45 15L30 30" stroke="#B97A4B" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M30 28c-8 2-13 8-15 18 10 2 18-2 22-10z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M20 39l4 4M26 34l4 4" stroke="#C98A36" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>'
    ),
    'ic-water': base(
      '<path d="M22 14h20l-3 30a7 7 0 0 1-7 6h-1a7 7 0 0 1-7-6z" fill="#DCF2FF" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M24 30c6-3.6 14 3.6 20 0l-2.6 15a6 6 0 0 1-6 5h-3.4a6 6 0 0 1-6-5z" fill="#6FC4F2"/>' +
      '<path d="M44 8c3.4 4.6 5 7.4 5 10a5 5 0 0 1-10 0c0-2.6 1.6-5.4 5-10z" fill="#3FA3EA" stroke="' + INK + '" stroke-width="2.2"/>'
    ),
    'ic-wheel': base(
      '<circle cx="32" cy="37" r="17.4" fill="#FFE7A8" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<g stroke="#F2A02E" stroke-width="2" stroke-linecap="round" opacity=".75">' +
      '<path d="M32 19.6v17.4M14.6 37h34.8M20.2 25.2l23.6 23.6M43.8 25.2L20.2 48.8"/></g>' +
      '<circle cx="32" cy="37" r="5.4" fill="#FF8B78" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M32 9.2l5.2 8.6H26.8z" fill="#F2727F" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>'
    ),
    'ic-group': base(
      '<circle cx="21" cy="23" r="6.6" fill="#FFCFC0" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<circle cx="43" cy="23" r="6.6" fill="#BFE7FA" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<circle cx="32" cy="38" r="7.4" fill="#FFE7A8" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M9 47c0-6 5.2-10 12-10s12 4 12 10z" fill="#FF9E8E" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M31 47c0-6 5.2-10 12-10s12 4 12 10z" fill="#7DC3EE" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>'
    ),
    'ic-gift': base(
      '<rect x="13" y="27" width="38" height="26" rx="4" fill="#FF9E8E" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M28 27h8v26h-8z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.2"/>' +
      '<path d="M32 27c-10 0-14-4-12-8 3-4 10-1 12 8zM32 27c10 0 14-4 12-8-3-4-10-1-12 8z" fill="#FFD86B" stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M13 34h38" stroke="' + INK + '" stroke-width="2.2" opacity=".45"/>'
    ),
    'ic-star2': base(
      '<path d="M32 10l6.4 13.4 14.6 1.9-10.6 10.2 2.7 14.5L32 43.2 18.9 50l2.7-14.5L11 25.3l14.6-1.9z" fill="#FFCE4A" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<circle cx="24" cy="26" r="2.6" fill="#FF8B78" stroke="' + INK + '" stroke-width="1.4"/>' +
      '<circle cx="40" cy="26" r="2.6" fill="#7DC3EE" stroke="' + INK + '" stroke-width="1.4"/>'
    ),
    'ic-timer': base(
      '<circle cx="32" cy="35" r="16.4" fill="#FFE7A8" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<path d="M32 35V24" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M32 35l8 5.6" stroke="#FF8B78" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="32" cy="35" r="2.4" fill="' + INK + '"/>' +
      '<path d="M26 13h12M32 13v5" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
    ),
    'ic-praise': base(
      '<circle cx="32" cy="30" r="14" fill="#FFE7A8" stroke="' + INK + '" stroke-width="2.6"/>' +
      '<circle cx="27" cy="28" r="1.9" fill="' + INK + '"/><circle cx="37" cy="28" r="1.9" fill="' + INK + '"/>' +
      '<path d="M26.6 35c3.2 3.4 7.6 3.4 10.8 0" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M44 12l4.6 9.6M20 12l-4.6 9.6" stroke="#FF8B78" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="52" cy="24" r="2.6" fill="#FF8B78"/><circle cx="12" cy="24" r="2.6" fill="#7DC3FA"/>'
    )
  };

  /* 对外：window.GlyphIllus[id] 返回完整 svg 字符串，未收录的返回 null */
  window.GlyphIllus = G;
  window.GlyphIllusHTML = function (id, cls) {
    var s = G[id];
    if (!s) return null;
    return cls ? s.replace('<svg ', '<svg class="' + cls + '" ') : s;
  };
})();
