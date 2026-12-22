/* =========================================================
   icons.js · 手写矢量图标库
   规格统一：24×24 网格 / stroke 1.6 / 圆头圆角 / currentColor
   无 emoji，无第三方字体
   ========================================================= */
(function () {
  var S = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

  var P = {
    /* ---- 花与成长 ---- */
    flower: '<circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/>' +
            '<path d="M12 9.9c0-2.4.7-4.2 2-5.2-1.6-.6-3.2.3-4 2.2-.6 1.4-.4 2.6.2 3.4" ' + S + '/>' +
            '<path d="M14.1 12c2.4 0 4.2.7 5.2 2-.6 1.6-2.3 2.5-4.2 1.7-1.4-.6-2.1-1.8-2.1-2.9" ' + S + '/>' +
            '<path d="M12 14.1c0 2.4-.7 4.2-2 5.2 1.6.6 3.2-.3 4-2.2.6-1.4.4-2.6-.2-3.4" ' + S + '/>' +
            '<path d="M9.9 12c-2.4 0-4.2-.7-5.2-2 .6-1.6 2.3-2.5 4.2-1.7 1.4.6 2.1 1.8 2.1 2.9" ' + S + '/>',
    flowerBig: '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>' +
            '<path d="M12 9.1C12 5.2 14.6 2.6 19 2c.6 4.4-1.9 7.2-5.4 7.8" ' + S + '/>' +
            '<path d="M14.8 12c3.9 0 6.6 2.6 7.2 7-4.4.6-7.2-1.9-7.8-5.4" ' + S + '/>' +
            '<path d="M12 14.8c0 3.9-2.6 6.6-7 7.2-.6-4.4 1.9-7.2 5.4-7.8" ' + S + '/>' +
            '<path d="M9.2 12C5.3 12 2.6 9.4 2 5c4.4-.6 7.2 1.9 7.8 5.4" ' + S + '/>',
    /* 小红花：五片各不相同的扭转心形瓣汇聚成一朵花，S形弯曲白缝（视觉致敬公益小红花的国民意象，SVG 手绘重绘，非官方素材），颜色走项目变量 */
    bloom: (function () {
      function heart(w, h, dip) {
        return 'M0 0C' + (-w * .25).toFixed(2) + ' ' + (-h * .18).toFixed(2) + ' ' + (-w).toFixed(2) + ' ' + (-h * .28).toFixed(2) + ' ' + (-w).toFixed(2) + ' ' + (-h * .55).toFixed(2) +
               'C' + (-w).toFixed(2) + ' ' + (-h * .82).toFixed(2) + ' ' + (-w * .35).toFixed(2) + ' ' + (-h * .92).toFixed(2) + ' 0 ' + (-dip).toFixed(2) +
               'C' + (w * .35).toFixed(2) + ' ' + (-h * .92).toFixed(2) + ' ' + w.toFixed(2) + ' ' + (-h * .82).toFixed(2) + ' ' + w.toFixed(2) + ' ' + (-h * .55).toFixed(2) +
               'C' + w.toFixed(2) + ' ' + (-h * .28).toFixed(2) + ' ' + (w * .25).toFixed(2) + ' ' + (-h * .18).toFixed(2) + ' 0 0Z';
      }
      /* 五片宽高各异 + 各自扭转角度，形成官方图那种不规则手绘感 */
      var spec = [
        [4.3, 9.2, 6.9, 2, 1.00], [4.1, 8.8, 6.6, 74, .97], [4.5, 9.0, 7.0, 143, 1.03],
        [4.0, 9.3, 6.7, 217, .98], [4.2, 8.9, 6.8, 289, 1.02]
      ];
      var petals = '';
      for (var i = 0; i < spec.length; i++) {
        var s = spec[i];
        petals += '<path d="' + heart(s[0], s[1], s[2]) + '" transform="rotate(' + s[3] + ') skewX(12) scale(' + s[4] + ')"/>';
      }
      return '<g transform="translate(12 12)" style="fill:var(--bloom-red);stroke:var(--paper);stroke-width:1.3;stroke-linejoin:round">' +
             petals + '</g>';
    })(),
    /* 小红花（等级/奖励展示用）：五瓣圆润小花 + 暖黄花心；颜色走 currentColor，花心/白缝走 CSS 变量，空心格自动变灰 */
    redflower: '<g transform="scale(0.09375)"><g fill="currentColor" stroke="var(--flv-ring,#FFFDF8)" stroke-width="6">' +
            '<circle cx="128" cy="74" r="40"/><circle cx="128" cy="74" r="40" transform="rotate(72 128 128)"/><circle cx="128" cy="74" r="40" transform="rotate(144 128 128)"/><circle cx="128" cy="74" r="40" transform="rotate(216 128 128)"/><circle cx="128" cy="74" r="40" transform="rotate(288 128 128)"/>' +
            '</g><circle cx="128" cy="128" r="34" fill="var(--flv-ring,#FFFDF8)"/>' +
            '<circle cx="128" cy="128" r="26" fill="var(--flv-core,#FFC94D)"/></g>',
    /* 大红花：奖章式重瓣大红花——12 瓣锯齿外瓣 + 5 瓣亮红外瓣 + 金环 + 五角星花心，和小红花五瓣圆花一眼区分 */
    redflowerBig: '<g transform="scale(0.09375)">' +
            '<g fill="var(--flv-big-petal, currentColor)" stroke="var(--flv-ring,#FFFDF8)" stroke-width="5">' +
            '<circle cx="128" cy="56" r="38"/><circle cx="128" cy="56" r="38" transform="rotate(30 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(60 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(90 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(120 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(150 128 128)"/>' +
            '<circle cx="128" cy="56" r="38" transform="rotate(180 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(210 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(240 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(270 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(300 128 128)"/><circle cx="128" cy="56" r="38" transform="rotate(330 128 128)"/>' +
            '</g><g fill="var(--flv-big-petal2,#FF7D86)" stroke="var(--flv-ring,#FFFDF8)" stroke-width="4">' +
            '<circle cx="128" cy="72" r="30"/><circle cx="128" cy="72" r="30" transform="rotate(72 128 128)"/><circle cx="128" cy="72" r="30" transform="rotate(144 128 128)"/><circle cx="128" cy="72" r="30" transform="rotate(216 128 128)"/><circle cx="128" cy="72" r="30" transform="rotate(288 128 128)"/>' +
            '</g><circle cx="128" cy="128" r="42" fill="var(--flv-ring,#FFFDF8)"/>' +
            '<circle cx="128" cy="128" r="35" fill="var(--flv-core,#FFC94D)"/>' +
            '<path d="M128 105L133.58 120.31L149.87 120.89L137.04 130.94L141.52 146.61L128 137.5L114.48 146.61L118.96 130.94L106.13 120.89L122.42 120.31Z" fill="var(--flv-star,#FFF9E8)" stroke="var(--flv-star-edge,#E2A02A)" stroke-width="3" stroke-linejoin="round"/></g>',
    sprout: '<path d="M12 21v-7" ' + S + '/><path d="M12 14c0-3 2.2-5.4 5.4-5.4 0 3-2.4 5.4-5.4 5.4z" ' + S + '/>' +
            '<path d="M12 14c0-3.4-2.4-6-6-6 0 3.4 2.6 6 6 6z" ' + S + '/>',
    star: '<path d="M12 3.4l2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.2 5.9-.8z" ' + S + '/>',
    leaf: '<path d="M20 4C10 4 4 9 4 16c0 2 .6 3.4.6 3.4" ' + S + '/><path d="M20 4c0 10-6 15.4-15.4 15.4" ' + S + '/>',
    heart: '<path d="M12 20.2S3.6 15 3.6 9.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8.4 2.4c0 5.6-8.4 10.8-8.4 10.8z" ' + S + '/>',
    sun: '<circle cx="12" cy="12" r="4.2" ' + S + '/><path d="M12 2.4v2.2M12 19.4v2.2M4.2 12H2M22 12h-2.2M6.3 6.3L4.8 4.8M19.2 19.2l-1.5-1.5M17.7 6.3l1.5-1.5M4.8 19.2l1.5-1.5" ' + S + '/>',
    cloud: '<path d="M7 18.4a4.1 4.1 0 0 1-.6-8.1 5.5 5.5 0 0 1 10.6-1.3A4.5 4.5 0 0 1 17.2 18.4z" ' + S + '/>',

    /* ---- 导航 ---- */
    plus: '<path d="M12 5v14M5 12h14" ' + S + '/>',
    calendar: '<rect x="3.2" y="5" width="17.6" height="15.8" rx="2.4" ' + S + '/><path d="M3.2 9.8h17.6M8 3v4M16 3v4" ' + S + '/><path d="M8.4 14.4l2.2 2.2 4.4-4.4" ' + S + '/>',
    broom: '<path d="M14.6 3.4l6 6" ' + S + '/><path d="M17.6 6.4l-8.4 8.4-4.8 4.8-3.2-3.2 4.8-4.8z" ' + S + '/><path d="M9.2 9.2l5.6 5.6" ' + S + '/>',
    wheel: '<circle cx="12" cy="12" r="9" ' + S + '/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" ' + S + '/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>',
    group: '<circle cx="9" cy="8" r="3.2" ' + S + '/><circle cx="16.6" cy="9.4" r="2.4" ' + S + '/><path d="M3.4 19.4c0-3.2 2.5-5.4 5.6-5.4s5.6 2.2 5.6 5.4" ' + S + '/><path d="M15 14.2c2.6.2 4.6 2.2 4.6 5.2" ' + S + '/>',
    gift: '<rect x="3.2" y="8.4" width="17.6" height="12.4" rx="1.8" ' + S + '/><path d="M2 5.4h20v3H2zM12 5.4v15.4" ' + S + '/><path d="M12 5.4C10.4 5.4 7.6 4 7.6 2.4c0 1.6 1.8 3 4.4 3zM12 5.4c1.6 0 4.4-1.4 4.4-3 0 1.6-1.8 3-4.4 3z" ' + S + '/>',
    chart: '<path d="M4 20h16" ' + S + '/><rect x="5.6" y="11" width="3.4" height="6" rx="1" ' + S + '/><rect x="10.6" y="6.6" width="3.4" height="10.4" rx="1" ' + S + '/><rect x="15.6" y="9" width="3.4" height="8" rx="1" ' + S + '/>',
    cog: '<circle cx="12" cy="12" r="3.2" ' + S + '/><path d="M19.4 14.6a1.4 1.4 0 0 0 .3 1.6l.1.1a1.8 1.8 0 1 1-2.5 2.5l-.1-.1a1.4 1.4 0 0 0-2.4 1v.2a1.8 1.8 0 1 1-3.6 0v-.1a1.4 1.4 0 0 0-2.4-1l-.1.1a1.8 1.8 0 1 1-2.5-2.5l.1-.1a1.4 1.4 0 0 0-1-2.4H4.6a1.8 1.8 0 1 1 0-3.6h.2a1.4 1.4 0 0 0 1-2.4l-.1-.1a1.8 1.8 0 1 1 2.5-2.5l.1.1a1.4 1.4 0 0 0 1.6.3h.1a1.4 1.4 0 0 0 .8-1.3V4.6a1.8 1.8 0 1 1 3.6 0v.2a1.4 1.4 0 0 0 2.4 1l.1-.1a1.8 1.8 0 1 1 2.5 2.5l-.1.1a1.4 1.4 0 0 0 1 2.4h.2a1.8 1.8 0 1 1 0 3.6h-.2a1.4 1.4 0 0 0-1.3.8z" ' + S + '/>',
    home: '<path d="M4 10.6L12 4l8 6.6V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" ' + S + '/><path d="M9.6 21v-6.4h4.8V21" ' + S + '/>',
    users: '<circle cx="8.4" cy="8" r="3.4" ' + S + '/><path d="M2.6 20c0-3.4 2.6-5.8 5.8-5.8s5.8 2.4 5.8 5.8" ' + S + '/><path d="M16 4.8a3.4 3.4 0 0 1 0 6.6M17.4 14.4c2.3.5 4 2.6 4 5.6" ' + S + '/>',

    /* ---- 值日项目 ---- */
    tissue: '<path d="M5 20.4V9.6a1.6 1.6 0 0 1 1.6-1.6h10.8A1.6 1.6 0 0 1 19 9.6v10.8" ' + S + '/><path d="M5 20.4h14" ' + S + '/><path d="M9 8V4.6c1-1 2-1.6 3-1.6s2 .6 3 1.6V8" ' + S + '/>',
    mop: '<path d="M9.6 3.6l10.8 10.8" ' + S + '/><path d="M17.2 11.8l-5 5-4.4.6-1-1 .6-4.4z" ' + S + '/><path d="M6.8 20.4l6.4-6.4" ' + S + '/>',
    towel: '<rect x="4.4" y="3.6" width="15.2" height="16.8" rx="2" ' + S + '/><path d="M4.4 8.6h15.2M4.4 15.4h15.2" ' + S + '/><path d="M9.6 3.6v5M9.6 15.4v5" ' + S + '/>',
    table: '<rect x="3.2" y="8" width="17.6" height="3.2" rx="1" ' + S + '/><path d="M5.6 11.2v8.8M18.4 11.2v8.8M9.6 11.2v8.8M14.4 11.2v8.8" ' + S + '/><path d="M3.2 8c0-2.4 2-4 4.8-4h8c2.8 0 4.8 1.6 4.8 4" ' + S + '/>',

    /* ---- 荣誉/礼品 ---- */
    crown: '<path d="M3.4 18.4h17.2" ' + S + '/><path d="M4.6 18.4L3 6.8l5 3.6L12 3.6l4 6.8 5-3.6-1.6 11.6z" ' + S + '/>',
    moon: '<path d="M20 14.4A8.4 8.4 0 0 1 9.6 4 8.4 8.4 0 1 0 20 14.4z" ' + S + '/>',
    badge: '<circle cx="12" cy="9.6" r="6" ' + S + '/><path d="M9 15.2L7.6 21l4.4-2.4L16.4 21 15 15.2" ' + S + '/><path d="M12 6.8l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z" ' + S + '/>',
    book: '<path d="M4 4.6h6a2.6 2.6 0 0 1 2 2.4v12.4a2 2 0 0 0-1.4-1.4H4z" ' + S + '/><path d="M20 4.6h-6a2.6 2.6 0 0 0-2 2.4v12.4a2 2 0 0 1 1.4-1.4H20z" ' + S + '/>',
    bowl: '<path d="M3.6 10.4h16.8a8.4 8.4 0 0 1-8.4 8.4 8.4 8.4 0 0 1-8.4-8.4z" ' + S + '/><path d="M9 7.4c0-1.4 1-1.4 1-2.6M13 7.4c0-1.4 1-1.4 1-2.6" ' + S + '/>',
    flag: '<path d="M5.4 21V3.6" ' + S + '/><path d="M5.4 4.6h12.2l-2.4 4 2.4 4H5.4z" ' + S + '/>',
    sticker: '<path d="M12 3.4l8.6 5v7.2L12 20.6 3.4 15.6V8.4z" ' + S + '/><path d="M9 10.4l2.2 2.2 4-4" ' + S + '/>',
    pencil: '<path d="M16.6 3.6l3.8 3.8L8.4 19.4l-4.8.8.8-4.8z" ' + S + '/><path d="M14.4 5.8l3.8 3.8" ' + S + '/>',

    /* ---- 操作 ---- */
    check: '<path d="M5 12.6l4.4 4.4L19 6.4" ' + S + '/>',
    close: '<path d="M6 6l12 12M18 6L6 18" ' + S + '/>',
    edit: '<path d="M4 20h4l10.4-10.4a2.4 2.4 0 0 0-3.4-3.4L4.6 16.6z" ' + S + '/><path d="M13.6 6.4l4 4" ' + S + '/>',
    trash: '<path d="M4 6.4h16M9.4 6.4V4.4h5.2v2M6.4 6.4l1 13.2h9.2l1-13.2" ' + S + '/><path d="M10.2 10.4v5.6M13.8 10.4v5.6" ' + S + '/>',
    undo: '<path d="M8.4 7.4H4.6v-3.8" ' + S + '/><path d="M4.9 7.2A8.4 8.4 0 1 1 6 17.6" ' + S + '/>',
    search: '<circle cx="10.8" cy="10.8" r="6.4" ' + S + '/><path d="M15.6 15.6l4.4 4.4" ' + S + '/>',
    export: '<path d="M12 15.6V3.6M8 7.6l4-4 4 4" ' + S + '/><path d="M4 15.4v3.6a1.6 1.6 0 0 0 1.6 1.6h12.8a1.6 1.6 0 0 0 1.6-1.6v-3.6" ' + S + '/>',
    import: '<path d="M12 3.6v12M8 11.6l4 4 4-4" ' + S + '/><path d="M4 15.4v3.6a1.6 1.6 0 0 0 1.6 1.6h12.8a1.6 1.6 0 0 0 1.6-1.6v-3.6" ' + S + '/>',
    camera: '<path d="M3.4 8.4a1.8 1.8 0 0 1 1.8-1.8h2.2l1.4-2.2h6.4l1.4 2.2h2.2a1.8 1.8 0 0 1 1.8 1.8v9.2a1.8 1.8 0 0 1-1.8 1.8H5.2a1.8 1.8 0 0 1-1.8-1.8z" ' + S + '/><circle cx="12" cy="13" r="3.4" ' + S + '/>',
    scan: '<path d="M4 8.4V5.6A1.6 1.6 0 0 1 5.6 4h2.8M15.6 4h2.8A1.6 1.6 0 0 1 20 5.6v2.8M20 15.6v2.8a1.6 1.6 0 0 1-1.6 1.6h-2.8M8.4 20H5.6A1.6 1.6 0 0 1 4 18.4v-2.8" ' + S + '/><path d="M4 12h16" ' + S + '/>',
    clock: '<circle cx="12" cy="12" r="8.6" ' + S + '/><path d="M12 7.2V12l3.4 2" ' + S + '/>',
    warn: '<path d="M12 4.4L2.8 20h18.4z" ' + S + '/><path d="M12 10v4.2M12 17.2v.2" ' + S + '/>',
    info: '<circle cx="12" cy="12" r="8.6" ' + S + '/><path d="M12 11.2v5M12 8.2v.2" ' + S + '/>',
    save: '<path d="M5.4 4h11.2L20 7.4V19a1 1 0 0 1-1 1H5.4a1.4 1.4 0 0 1-1.4-1.4V5.4A1.4 1.4 0 0 1 5.4 4z" ' + S + '/><path d="M8 4v5.4h7V4M8 20v-6.4h8V20" ' + S + '/>',
    refresh: '<path d="M20 11.4a8 8 0 1 0-.6 4.4" ' + S + '/><path d="M20 5.4v6h-6" ' + S + '/>',
    water: '<path d="M12 3.4s5.6 6 5.6 10a5.6 5.6 0 1 1-11.2 0c0-4 5.6-10 5.6-10z" ' + S + '/>',
    timer: '<circle cx="12" cy="13.4" r="7.4" ' + S + '/><path d="M12 13.4V9M9.4 3.4h5.2" ' + S + '/>',
    seat: '<rect x="4" y="4.4" width="6.4" height="6.4" rx="1.4" ' + S + '/><rect x="13.6" y="4.4" width="6.4" height="6.4" rx="1.4" ' + S + '/><rect x="4" y="13.2" width="6.4" height="6.4" rx="1.4" ' + S + '/><rect x="13.6" y="13.2" width="6.4" height="6.4" rx="1.4" ' + S + '/>',
    sort: '<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3" ' + S + '/>',
    play: '<path d="M7.4 4.6l11.2 7.4-11.2 7.4z" ' + S + '/>',

    /* ---- 孩子造型（fill 为主） ---- */
    kidRun: '<circle cx="13" cy="4.6" r="3.4" fill="currentColor"/>' +
            '<path d="M12 8.6l-2.4 5.2 1.6 5.4 2.6.6 1-5.6z" fill="currentColor"/>' +
            '<path d="M12 8.6l4.4 2.6 2.6 5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            '<path d="M9.6 13.8L5 16.2M13.2 14.4l3.6 1.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            '<path d="M11 19.4l-1.4 3.4M14.4 19.8l2.6 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    kidWave: '<circle cx="12" cy="4.4" r="3.4" fill="currentColor"/>' +
             '<path d="M9.4 8.4h5.2l1.6 8.4-1.8 5.4h-5.2l-1.8-5.4z" fill="currentColor"/>' +
             '<path d="M14.6 8.8l4.4-3M9.4 9.2L5 13.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
             '<path d="M10.2 17l-1 5.4M13.8 17l1.2 5.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    kidJump: '<circle cx="12" cy="4" r="3.4" fill="currentColor"/>' +
             '<path d="M9.4 8h5.2l1.4 8.2-1.6 5.2h-4.8l-1.6-5.2z" fill="currentColor"/>' +
             '<path d="M14.6 8.4l4.6-1.6M9.4 8.4L4.8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
             '<path d="M10 16.4l-2 5.8M14 16.4l2.4 5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    kidSit: '<circle cx="10" cy="6" r="3.4" fill="currentColor"/>' +
            '<path d="M7.4 9.8h5.4l2 6.4-3 5.6H9l-2.6-5.6z" fill="currentColor"/>' +
            '<path d="M12.8 10.4l4.4 3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
            '<path d="M9 16.2l-4.6 2.4 2 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  };

  /* 旧版「简单四叶花」下线：flower / flowerBig 统一复用大红花，
     任何还写着 #ic-flower / #ic-flowerBig 的地方（合并大花、表扬条、班级 logo 占位）都直接显示红花 */
  P.flower = P.redflower;
  P.flowerBig = P.redflowerBig;

  var out = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">';
  for (var k in P) out += '<symbol id="ic-' + k + '" viewBox="0 0 24 24">' + P[k] + '</symbol>';
  out += '</svg>';
  document.addEventListener('DOMContentLoaded', function () {
    document.body.insertAdjacentHTML('afterbegin', out);
  });
  if (document.body) document.body.insertAdjacentHTML('afterbegin', out);

  window.ICONS = P;
  window.icon = function (name, cls, style) {
    return '<svg class="ic ' + (cls || '') + '"' + (style ? ' style="' + style + '"' : '') +
           ' aria-hidden="true"><use href="#ic-' + name + '"/></svg>';
  };
})();
