/* =========================================================
   store.js · 数据层
   唯一真实来源：ledger（流水账本）。其余一切都是它的投影。
   ========================================================= */
(function () {
  var KEY = 'sg_kindergarten_v2';
  var MKEY = 'sg_media_v2';
  var RUN_KEY = 'sg_runlog_v2';   // 运行日志独立键：不进主库，备份/清空数据都不动它
  var RUN_MAX = 200;             // 滚动淘汰，最新 200 条
  var QUOTA = 5242880; // 约 5MB（UTF-16 字符数）

  /* ---------------- 安全存储层 ----------------
     部分环境（第三方 iframe 预览、隐私模式）会抛 SecurityError 禁止访问
     localStorage。这里统一包装：不可用时降级为内存存储，页面照常跑，
     只是数据不落盘 —— 并通过 LS_OK 告知 UI 给出一次性提示，不刷屏。   */
  var MEM = {}, LS_OK = true, FAILS = 0;  // 乐观假设可用；连续 3 次失败才判定环境禁用
  var LS = {
    ok: function () { return LS_OK; },
    /** 启动后复检：head 阶段误判 StorageError 的环境，此时往往已可用；成功则把内存数据回写 */
    recheck: function () {
      if (LS_OK) return true;
      try { window.localStorage.setItem('__sg_t', '1'); window.localStorage.removeItem('__sg_t'); }
      catch (e) { return false; }
      LS_OK = true; FAILS = 0;
      var copy = MEM; MEM = {};
      Object.keys(copy).forEach(function (k) { try { window.localStorage.setItem(k, copy[k]); } catch (e) { } });
      return true;
    },
    get: function (k) {
      if (LS_OK) {
        try { FAILS = 0; return window.localStorage.getItem(k); }
        catch (e) { if (++FAILS >= 3) LS_OK = false; }
      }
      return MEM[k] != null ? MEM[k] : null;
    },
    set: function (k, v) {
      if (LS_OK) {
        try { window.localStorage.setItem(k, v); FAILS = 0; return true; }
        catch (e) {
          if (e && (e.name === 'SecurityError' || e.code === 18)) { if (++FAILS >= 3) LS_OK = false; }
          else throw e;  // 配额错误交给上层自救
        }
      }
      MEM[k] = v; return true;
    },
    del: function (k) {
      if (LS_OK) {
        try { window.localStorage.removeItem(k); return; }
        catch (e) { if (++FAILS >= 3) LS_OK = false; }
      }
      delete MEM[k];
    }
  };

  function uid(p) { return (p || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowTime(d) { d = d || new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  /* 本地时间带时区偏移：前 10 位=本地日期、11–16 位=本地时分。
     不能用 toISOString()（UTC）—— 北京时间 0–8 点记账会被算到昨天，表扬/喝水当天统计全错位。 */
  function iso(d) {
    d = d || new Date();
    var off = -d.getTimezoneOffset(), sign = off >= 0 ? '+' : '-', a = Math.abs(off);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
      '.' + ('00' + d.getMilliseconds()).slice(-3) +
      sign + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }
  function dateAdd(days, from) {
    var d = from ? new Date(from) : new Date(); d.setDate(d.getDate() + days); return d;
  }
  function daysBetween(a, b) {
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  }
  function weekKey(dstr) {
    var d = new Date((dstr || today()) + 'T00:00:00');
    var day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day);
    return today(d);
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /** 生成 6 位家长口令，避开已经分配给其他孩子的号码 */
  function genParentCode(list) {
    var used = {};
    (list || (DB && DB.children) || []).forEach(function (c) { if (c.parentCode) used[c.parentCode] = 1; });
    for (var i = 0; i < 200; i++) {
      var s = String(100000 + Math.floor(Math.random() * 900000));
      if (!used[s]) return s;
    }
    for (var n = 100000; n < 1000000; n++) { var x = String(n); if (!used[x]) return x; }
    return '';
  }

  /* ---------------- 分年龄规则（小/中/大班） ---------------- */
  var GRADE_RULES = {
    tuo: {
      key: 'tuo', label: '托班', age: '2–3 岁', order: 0,
      mergeRatio: 3, dailyLimit: 10, tapConfirm: true, instantRedeem: true,
      dutyIds: [], honorRatio: 0.5,
      note: '刚入园，反馈要快、要具体。3 朵就合一朵大红花，荣誉类半价——这个年纪更需要看得见摸得着的奖励。'
    },
    small: {
      key: 'small', label: '小班', age: '3–4 岁', order: 1,
      mergeRatio: 5,          // 几朵小红花合成一朵大红花
      dailyLimit: 8,          // 单日加分上限（超出只提醒，不阻止）
      tapConfirm: true,       // 3 秒内重复点击需二次确认
      instantRedeem: true,    // 兑换当场兑现
      dutyIds: ['napkin', 'towel'],                 // 开放的值日项目
      honorRatio: 0.6,        // 荣誉类奖励折扣：小班更需要实物，荣誉便宜些
      note: '即时反馈为主，花朵给得勤，攒得快，荣誉类少而便宜。'
    },
    mid: {
      key: 'mid', label: '中班', age: '4–5 岁', order: 2,
      mergeRatio: 8, dailyLimit: 6, tapConfirm: true, instantRedeem: true,
      dutyIds: ['napkin', 'towel', 'table'],
      honorRatio: 0.8,
      note: '开始理解「攒」，合成比拉长到 8，值日增加到三项。'
    },
    big: {
      key: 'big', label: '大班', age: '5–6 岁', order: 3,
      mergeRatio: 10, dailyLimit: 5, tapConfirm: false, instantRedeem: false,
      dutyIds: ['napkin', 'towel', 'table', 'sweep'],
      honorRatio: 1,
      note: '懂延迟满足：合成比 10，兑换改为预约制，荣誉类全额计价且限额。'
    }
  };

  var DEFAULT_TAGS = [
    { id: 'self',   name: '自己吃饭', color: '#8FB08F', icon: 'sprout',  grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'share',  name: '懂得分享', color: '#D9A441', icon: 'flower',  grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'brave',  name: '勇敢表达', color: '#C97C7E', icon: 'sun',     grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'polite', name: '有礼貌',   color: '#B08BB5', icon: 'moon',    grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'help',   name: '乐于助人', color: '#D0575A', icon: 'heart',   grades: ['small', 'mid', 'big'] },
    { id: 'focus',  name: '专注认真', color: '#8AA6BE', icon: 'star',    grades: ['small', 'mid', 'big'] },
    { id: 'tidy',   name: '收拾整齐', color: '#7C9A86', icon: 'towel',   grades: ['mid', 'big'] },
    { id: 'lead',   name: '带头示范', color: '#C98A3E', icon: 'crown',   grades: ['big'] },
    { id: 'create', name: '动脑创造', color: '#6E8FA8', icon: 'pencil',  grades: ['big'] }
  ];

  var DEFAULT_DUTIES = [
    { id: 'cup',    name: '收小水杯',   icon: 'water',  desc: '把小朋友的水杯收回水杯架', order: 0,
      grades: ['small', 'mid', 'big'] },
    { id: 'napkin', name: '收发餐巾纸', icon: 'tissue', desc: '饭前发放、饭后收回',  order: 1,
      grades: ['small', 'mid', 'big'] },
    { id: 'towel',  name: '收小毛巾',   icon: 'towel',  desc: '饭后把小毛巾收进篮子', order: 2,
      grades: ['small', 'mid', 'big'] },
    { id: 'table',  name: '擦桌子',     icon: 'table',  desc: '饭后擦净自己小组的桌子', order: 3,
      grades: ['mid', 'big'] },
    { id: 'sweep',  name: '扫地',       icon: 'broom',  desc: '活动区地面清扫',      order: 4,
      grades: ['big'] }
  ];

  var DEFAULT_GIFTS = [
    { id: 'g_sticker', name: '恐龙贴纸一张', icon: 'sticker', pic: 'sticker', type: 'item', costBig: 1,  stock: 60, weeklyLimit: 0, fulfill: 'now',   grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'g_badge',   name: '园徽小徽章',   icon: 'badge',   pic: 'badge',   type: 'item', costBig: 3,  stock: 12, weeklyLimit: 0, fulfill: 'now',   grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'g_book',    name: '绘本借回家一晚', icon: 'book',  pic: 'book',    type: 'item', costBig: 5,  stock: 0,  weeklyLimit: 0, fulfill: 'later', grades: ['tuo', 'small', 'mid', 'big'] },
    { id: 'g_nap',     name: '当睡前监督员一次', icon: 'moon', pic: 'nap',     type: 'honor', costBig: 2, stock: 0, weeklyLimit: 2, fulfill: 'later', grades: ['small', 'mid', 'big'] },
    { id: 'g_lead',    name: '当小班长一天',   icon: 'crown', pic: 'lead',    type: 'honor', costBig: 6, stock: 0, weeklyLimit: 1, fulfill: 'later', grades: ['mid', 'big'] },
    { id: 'g_flag',    name: '当升旗手一次',   icon: 'flag',  pic: 'flag',    type: 'honor', costBig: 10, stock: 0, weeklyLimit: 1, fulfill: 'later', grades: ['big'] },
    { id: 'g_lunch',   name: '和老师吃一次午饭', icon: 'bowl', pic: 'lunch',   type: 'activity', costBig: 12, stock: 0, weeklyLimit: 2, fulfill: 'later', grades: ['small', 'mid', 'big'] },
    { id: 'g_read',    name: '选一次晨读故事', icon: 'sun',   pic: 'read',    type: 'activity', costBig: 4, stock: 0, weeklyLimit: 3, fulfill: 'later', grades: ['small', 'mid', 'big'] }
  ];

  /* 礼物屋插画：每件礼物都有一张图；旧数据没有 pic 字段时按 id / icon 自动匹配 */
  var GIFT_PICS = [
    { k: 'sticker', n: '恐龙贴纸', src: 'assets/gifts/sticker.png' },
    { k: 'badge',   n: '园徽徽章', src: 'assets/gifts/badge.png' },
    { k: 'book',    n: '绘本图书', src: 'assets/gifts/book.png' },
    { k: 'nap',     n: '月亮晚安', src: 'assets/gifts/nap.png' },
    { k: 'lead',    n: '小班长皇冠', src: 'assets/gifts/lead.png' },
    { k: 'flag',    n: '升旗红旗', src: 'assets/gifts/flag.png' },
    { k: 'lunch',   n: '老师午餐', src: 'assets/gifts/lunch.png' },
    { k: 'read',    n: '晨读故事', src: 'assets/gifts/read.png' },
    { k: 'gift',    n: '通用礼盒', src: 'assets/gifts/gift.png' }
  ];
  var GIFT_PIC_BY_ID = {
    g_sticker: 'sticker', g_badge: 'badge', g_book: 'book', g_nap: 'nap',
    g_lead: 'lead', g_flag: 'flag', g_lunch: 'lunch', g_read: 'read'
  };
  var GIFT_PIC_BY_ICON = {
    sticker: 'sticker', badge: 'badge', book: 'book', moon: 'nap',
    crown: 'lead', flag: 'flag', bowl: 'lunch', sun: 'read'
  };
  function giftPic(g) {
    g = g || {};
    var key = (g.pic && g.pic !== 'auto') ? g.pic : (GIFT_PIC_BY_ID[g.id] || GIFT_PIC_BY_ICON[g.icon] || '');
    for (var i = 0; i < GIFT_PICS.length; i++) if (GIFT_PICS[i].k === key) return GIFT_PICS[i];
    return GIFT_PICS[GIFT_PICS.length - 1];
  }

  /* ---------------- 种子数据 ---------------- */
  var NAMES = [
    ['陈奕礼', 'b'], ['王小满', 'g'], ['李知遥', 'b'], ['周予安', 'g'], ['苏念', 'g'], ['何乐乐', 'b'],
    ['林一诺', 'g'], ['郑小舟', 'b'], ['吴桐', 'g'], ['白果', 'g'], ['顾星野', 'b'], ['许清和', 'g'],
    ['沈可言', 'b'], ['唐豆豆', 'g'], ['邵亦然', 'b'], ['冯知夏', 'g'], ['崔小满', 'b'], ['邓一方', 'b'],
    ['陆呦呦', 'g'], ['宋晓禾', 'b'], ['姜采薇', 'g'], ['谢云舟', 'b']
  ];
  /* 全端统一头像色板 A（明快糖果）。老在册孩子的 color 是具体 hex，须经 migrateAvatarPalette 一次性迁移。 */
  var COLORS = ['#F08A7C', '#6FAEE8', '#F2CB51', '#5CC4C0', '#F5A623', '#9AA7DC', '#86C86F', '#C9956E'];
  var COLORS_OLD = ['#E59597', '#D9A441', '#8FB08F', '#8AA6BE', '#B08BB5', '#C98A3E', '#7C9A86', '#B4796E'];
  var PALETTE_FLAG = 'sg_avatarPalette_v2';
  var REASONS = [
    ['帮小朋友系鞋带', ['help']], ['午睡后自己叠被子', ['self']], ['把玩具分给大家', ['share']],
    ['讲故事声音很响亮', ['brave']], ['一整个上午都很专心', ['focus']], ['主动把椅子摆好', ['tidy']],
    ['看见老师主动问好', ['polite']], ['带着小组一起收拾', ['lead']], ['搭了一个没见过的房子', ['create']],
    ['扶起了摔倒的同学', ['help']], ['吃饭不挑食全吃完了', ['self']], ['把最后一块积木让给弟弟', ['share']]
  ];

  function seed() {
    // 示例数据里的生日只用于演示生日墙；正式使用请在「大屏展示」里按真实生日登记
    function demoBirthday(i) {
      var d = new Date();
      if (i === 0) return pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      if (i === 1) return pad(d.getMonth() + 1) + '-08';
      if (i === 2) return pad(d.getMonth() + 1) + '-22';
      if (i === 3) { var nd = new Date(d.getFullYear(), d.getMonth() + 1, 15); return pad(nd.getMonth() + 1) + '-15'; }
      return '';
    }
    var db = {
      version: 1,
      meta: { className: '太阳花班', school: '第三实验幼儿园', createdAt: iso(),
        logo: '', motto: '', philosophy: '', feature: '', contact: '' },
      children: [], ledger: [], attendance: [], dutyLog: [], redeems: [], teachers: [],
      tags: clone(DEFAULT_TAGS), duties: clone(DEFAULT_DUTIES), gifts: clone(DEFAULT_GIFTS),
      config: {
        classLevel: 'big',           // 本班是：托班 / 小班 / 中班 / 大班（不混龄）
        kidRailLogo: 'app',          // 侧栏顶部 Logo：app=软件 Logo，class=班级 Logo
        grades: clone(GRADE_RULES),
        attendance: {
          earlyBefore: '08:00', earlyPoints: 1, weekBonus: 3, lateNoPunish: true,
          streak: { '5': 2, '10': 5, '20': 8 },   // 连续到园 N 天，奖 N 朵
          autoSettle: true
        },
        duty: { perTask: 1, allDoneBonus: 1, autoRoll: true },
        safety: { tapWindowSec: 3, batchOn: false },
        term: { name: '2026 秋季学期', start: today(dateAdd(-30)), carryOver: false },
        appearance: {
          mode: 'light', preset: 'sky', mascot: 'shiguang', mascotCustom: '',
          luckyColor: '#FF8B84', luckyAnimal: 'rabbit', luckySymbol: 'flower',
          luckyWord: '每天进步一点点', zodiacBg: 'lucky'
        },
        /* 语音默认关闭：大屏一开机就说话会打断正在进行的活动，需要时在设置里打开 */
        voice: { pack: 'auto', style: 'off' },
        showcase: {
          routine: {
            items: [
              { t: '07:50', n: '入园晨检', i: 'sun' },
              { t: '08:10', n: '早餐时间', i: 'bowl' },
              { t: '08:40', n: '晨圈活动', i: 'users' },
              { t: '09:20', n: '喝水如厕', i: 'water' },
              { t: '09:40', n: '户外游戏', i: 'sprout' },
              { t: '10:40', n: '集体教学', i: 'book' },
              { t: '11:20', n: '午餐时光', i: 'bowl' },
              { t: '12:10', n: '午睡休息', i: 'moon' },
              { t: '14:30', n: '起床整理', i: 'sun' },
              { t: '15:10', n: '点心游戏', i: 'star' },
              { t: '16:20', n: '离园准备', i: 'home' }
            ]
          },
          goal: { title: '一起点亮班级小花园', target: 100, reward: '凑满后一起去草坪野餐！', start: today() },
          pack: { title: '今天记得带回家', items: ['水杯', '汗巾', '成长册'], note: '请家长检查书包，谢谢配合' },
          festival: { enabled: true }
        }
      },
      auth: {
        teacherPin: '1234',          // 教师端登录口令
        pinSet: false,               // 首次打开提醒自定义后台密码
        pinEnabled: false,           // 进入后台是否启用密码验证（默认不启用）
        security: { question: '', answerHash: '' },
        deviceSeed: uid('dv'),       // 教室端授权码种子
        devices: []                  // 已授权的教室设备
      },
      ui: { icons: {}, treeBg: '' }
    };
    // 一个班的孩子（不再按年级混排）
    NAMES.forEach(function (n, idx) {
      db.children.push({
        id: uid('c'), name: n[0], gender: n[1],
        color: COLORS[(idx * 3 + 1) % COLORS.length], active: true,
        photo: '', joinedAt: today(), note: '',
        birthday: demoBirthday(idx),
        parentCode: genParentCode(db.children)
      });
    });
    // 近 10 个工作日流水
    var t = new Date();
    var dback = 10;
    for (var d = dback; d >= 0; d--) {
      var day = dateAdd(-d, t);
      var wd = day.getDay(); if (wd === 0 || wd === 6) continue;
      var dstr = today(day);
      db.children.forEach(function (c) {
        var n = Math.floor(Math.random() * 3);
        if (Math.random() < 0.25) n += 1;
        for (var k = 0; k < n; k++) {
          var r = REASONS[Math.floor(Math.random() * REASONS.length)];
          var hh = 9 + Math.floor(Math.random() * 8), mm = Math.floor(Math.random() * 60);
          var at = new Date(day); at.setHours(hh, mm, 0, 0);
          db.ledger.push({
            id: uid('l'), childId: c.id, delta: 1, reason: r[0], tags: r[1],
            batchId: '', teacherId: 't1', at: iso(at), void: false, voidAt: '', voidBy: ''
          });
        }
      });
    }
    // 近 13 天签到：大部分孩子连续到园，好让「连续签到奖励」有数据可看
    var td = today();
    var t2 = new Date();
    db.children.forEach(function (c, ci) {
      var skipDay = (ci % 7 === 3) ? 6 : -1;      // 少数孩子中途请一天
      for (var dd = 12; dd >= 0; dd--) {
        var day = dateAdd(-dd, t2);
        var wd = day.getDay(); if (wd === 0 || wd === 6) continue;
        if (dd === skipDay) continue;
        var st = (dd <= 2 && Math.random() < 0.14) ? 'late' : 'ok';
        var hh = st === 'late' ? 8 : 7;
        var mm = st === 'late' ? 20 + Math.floor(Math.random() * 30) : 30 + Math.floor(Math.random() * 28);
        db.attendance.push({
          id: uid('a'), childId: c.id, date: today(day), status: st, at: pad(hh) + ':' + pad(mm),
          method: (ci + dd) % 3 === 0 ? 'face' : 'manual', photo: '',
          temp: '36.' + (4 + Math.floor(Math.random() * 5)), throat: 'ok', hand: 'ok', note: ''
        });
      }
    });
    // 今日值日
    var dutiesByGrade = {};
    db.duties.forEach(function (x) { dutiesByGrade[x.id] = x; });
    var lvl = db.config.classLevel;
    var pool = db.children.filter(function () { return true; });
    ['napkin', 'towel', 'table', 'sweep'].forEach(function (did, i) {
      var c = pool[i % pool.length];
      if (!c || dutiesByGrade[did].grades.indexOf(lvl) < 0) return;
      db.dutyLog.push({
        id: uid('dl'), childId: c.id, dutyId: did, date: td,
        status: i < 2 ? 'done' : 'pending', confirmedAt: i < 2 ? nowTime() : '', confirmedBy: 't1'
      });
    });
    db.teachers = [{ id: 't1', name: '王老师', role: '主班' }, { id: 't2', name: '李老师', role: '配班' }];

    // 让示例数据里也有「早到 / 连续到园 / 全勤」的自动奖励，方便看效果
    DB = db;
    for (var sd = 13; sd >= 0; sd--) {
      var sday = dateAdd(-sd, new Date());
      var swd = sday.getDay(); if (swd === 0 || swd === 6) continue;
      settleAttendance(today(sday));
    }
    return db;
  }

  /* ---------------- 存取 ---------------- */
  var DB = null;

  /** 补齐老版本 / 外部备份缺失的结构字段，避免运行时读 undefined 崩掉 */
  function normalize() {
    if (!DB) { DB = seed(); return; }
    if (!DB.config) DB.config = {};
    if (!DB.config.grades) DB.config.grades = clone(GRADE_RULES);
    if (!DB.meta) DB.meta = { className: '太阳花班', school: '', createdAt: iso() };
    ['logo', 'motto', 'philosophy', 'feature', 'contact'].forEach(function (k) { if (DB.meta[k] == null) DB.meta[k] = ''; });
    if (!DB.children) DB.children = [];
    ['tags', 'duties', 'gifts', 'teachers', 'attendance', 'dutyLog', 'redeems'].forEach(function (k) {
      if (!DB[k]) DB[k] = [];
    });
    var c = DB.config;
    if (!GRADE_RULES[c.classLevel]) c.classLevel = 'big';
    if (!c.kidRailLogo) c.kidRailLogo = 'app';
    if (!c.attendance) c.attendance = { earlyBefore: '08:00', earlyPoints: 1, weekBonus: 3, lateNoPunish: true, streak: {}, autoSettle: true };
    if (!c.attendance.streak) c.attendance.streak = {};
    if (!c.duty) c.duty = { perTask: 1, allDoneBonus: 1, autoRoll: true };
    if (!c.safety) c.safety = { tapWindowSec: 3, batchOn: false };
    if (!c.term) c.term = { name: '', start: today(), carryOver: false };
    if (!c.term.start) c.term.start = today();
    if (c.term.carryOver == null) c.term.carryOver = false;
    if (!c.storage) c.storage = { keepPhotoDays: 3 };
    if (!c.appearance) c.appearance = { mode: 'light', preset: 'sky', mascot: 'shiguang', mascotCustom: '', luckyColor: '#FF8B84', luckyAnimal: 'rabbit', luckySymbol: 'flower', luckyWord: '每天进步一点点', zodiacBg: 'lucky' };
    if (!c.voice) c.voice = { pack: 'auto', style: 'full' };
    if (!c.voice.pack) c.voice.pack = 'auto';
    if (!c.voice.style) c.voice.style = 'full';
    // 大屏展示配置：老数据补齐默认结构（不覆盖老师已经改过的内容）
    if (!c.showcase) c.showcase = {};
    var sc = c.showcase;
    if (!sc.routine || !Array.isArray(sc.routine.items) || !sc.routine.items.length) {
      sc.routine = { items: [
        { t: '07:50', n: '入园晨检', i: 'sun' }, { t: '08:10', n: '早餐时间', i: 'bowl' },
        { t: '08:40', n: '晨圈活动', i: 'users' }, { t: '09:20', n: '喝水如厕', i: 'water' },
        { t: '09:40', n: '户外游戏', i: 'sprout' }, { t: '10:40', n: '集体教学', i: 'book' },
        { t: '11:20', n: '午餐时光', i: 'bowl' }, { t: '12:10', n: '午睡休息', i: 'moon' },
        { t: '14:30', n: '起床整理', i: 'sun' }, { t: '15:10', n: '点心游戏', i: 'star' },
        { t: '16:20', n: '离园准备', i: 'home' }
      ] };
    }
    if (!sc.goal) sc.goal = { title: '一起点亮班级小花园', target: 100, reward: '凑满后一起去草坪野餐！', start: today() };
    if (sc.goal.target == null || !(sc.goal.target > 0)) sc.goal.target = 100;
    if (!sc.goal.start) sc.goal.start = today();
    if (!sc.goal.title) sc.goal.title = '一起点亮班级小花园';
    if (sc.goal.reward == null) sc.goal.reward = '';
    if (!sc.pack) sc.pack = { title: '今天记得带回家', items: ['水杯', '汗巾', '成长册'], note: '请家长检查书包，谢谢配合' };
    if (!Array.isArray(sc.pack.items)) sc.pack.items = [];
    if (!sc.pack.title) sc.pack.title = '今天记得带回家';
    if (sc.pack.note == null) sc.pack.note = '';
    if (!sc.festival) sc.festival = { enabled: true };
    if (sc.festival.enabled == null) sc.festival.enabled = true;
    DB.children.forEach(function (ch) { if (ch.birthday == null) ch.birthday = ''; });
    Object.keys(GRADE_RULES).forEach(function (k) {
      var g = GRADE_RULES[k];
      if (!c.grades[k]) c.grades[k] = clone(g);
      else Object.keys(g).forEach(function (f) { if (c.grades[k][f] == null) c.grades[k][f] = g[f]; });
    });
    if (!DB.auth) DB.auth = { teacherPin: '1234', deviceSeed: uid('dv'), devices: [] };
    if (!DB.auth.devices) DB.auth.devices = [];
    if (!DB.auth.deviceSeed) DB.auth.deviceSeed = uid('dv');
    if (!DB.auth.teacherPin) DB.auth.teacherPin = '1234';
    if (!DB.auth.security) DB.auth.security = { question: '', answerHash: '' };
    if (DB.auth.pinSet == null) DB.auth.pinSet = DB.auth.teacherPin !== '1234';
    if (DB.auth.pinEnabled == null) DB.auth.pinEnabled = false;
    if (!DB.ui) DB.ui = { icons: {}, treeBg: '' };
    if (!DB.ui.icons) DB.ui.icons = {};
    if (!DB.ui.settled) DB.ui.settled = {};
    // 补齐老数据里新增的默认值日项目（如「收小水杯」）。只补一次：
    // 之后用户主动删除的项目不会被复活，自定义/改名过的项目按 id 原样保留。
    if (!DB.ui.seededDuties) {
      var added = 0;
      DEFAULT_DUTIES.forEach(function (def) {
        var hit = false;
        DB.duties.forEach(function (d) { if (d && d.id === def.id) hit = true; });
        if (!hit) { DB.duties.push(clone(def)); added++; }
      });
      DB.ui.seededDuties = true;
      if (added) save();
    }
    // 老备份里家长口令可能重复，保留第一个，其余重发
    var used = {};
    DB.children.forEach(function (ch) {
      if (!ch.parentCode || used[ch.parentCode]) ch.parentCode = genParentCode(DB.children);
      if (ch.parentCode) used[ch.parentCode] = 1;
    });
  }

  function load() {
    try {
      var raw = LS.get(KEY);
      DB = raw ? JSON.parse(raw) : seed();
    } catch (e) { DB = seed(); }
    normalize();
    migrateAvatarPalette();
    loadMedia();
    migrateMedia();
    if (window.Care && Care.init) Care.init();
    return DB;
  }

  /** 一次性头像色板迁移：旧色按索引换成新色，自定义色保留；标记写入 DB.ui 防重复。 */
  function migrateAvatarPalette() {
    if (!DB.ui) DB.ui = {};
    if (DB.ui[PALETTE_FLAG]) return 0;
    var n = 0;
    DB.children.forEach(function (c) {
      var i = COLORS_OLD.indexOf(String(c.color || '').toUpperCase());
      if (i >= 0) { c.color = COLORS[i]; n++; }
    });
    DB.ui[PALETTE_FLAG] = true;
    if (n) save();
    return n;
  }

  /* ---------------- 图片库（独立 key，绝不拖垮记账数据） ----------------
     localStorage 配额按 UTF-16 计，base64 照片占双倍体积，是最容易撑爆的部分。
     所以照片、背景图全部存在单独的 MEDIA 里：写满了只淘汰图片，
     主库（孩子 / 流水 / 签到记录）永远能保存成功。                       */
  var MEDIA = {}, SEQ = 0;
  function loadMedia() {
    try { MEDIA = JSON.parse(LS.get(MKEY)) || {}; } catch (e) { MEDIA = {}; }
  }
  /** 老版本里照片是直接内联的 base64，搬进图片库 */
  function migrateMedia() {
    var n = 0;
    function ext(v, tag) {
      if (typeof v === 'string' && v.indexOf('data:image') === 0) { n++; return putImage(tag, v, true); }
      return v;
    }
    DB.children.forEach(function (c) { if (c.photo) c.photo = ext(c.photo, 'c'); });
    DB.attendance.forEach(function (a) { if (a.photo) a.photo = ext(a.photo, 'a'); });
    if (DB.ui && DB.ui.treeBg) DB.ui.treeBg = ext(DB.ui.treeBg, 'b');
    if (n) { save(); saveMedia(); }
  }
  function isQuota(e) {
    return e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  }
  /** tag: a=签到留痕 c=头像 b=背景图。淘汰优先级 a > c > b */
  function putImage(tag, dataURL, quiet) {
    var k = tag + Date.now().toString(36) + (++SEQ).toString(36);
    MEDIA[k] = dataURL;
    if (!quiet) saveMedia();
    return k;
  }
  function img(key) {
    if (!key) return '';
    if (key.indexOf('data:image') === 0) return key;  // 兼容尚未迁移的内联数据
    return MEDIA[key] || '';
  }
  function dropImage(key) { if (key && MEDIA[key]) { delete MEDIA[key]; saveMedia(); } }
  /** 淘汰顺序：签到照片 → 头像 → 背景图，每轮删 30% */
  function saveMedia() {
    // 在册头像不参与配额淘汰：头像只由用户主动更换，不能被签到照挤掉
    var activePortrait = new Set((DB.children || []).map(function (c) { return c && c.photo; }).filter(Boolean));
    var order = ['a', 'c', 'b'];
    for (var round = 0; round < 4; round++) {
      try { LS.set(MKEY, JSON.stringify(MEDIA)); return { ok: true, dropped: round > 0 }; }
      catch (e) {
        if (!isQuota(e)) return { ok: false, msg: e.name || '媒体存储不可用' };
        var pool = Object.keys(MEDIA).filter(function (k) {
          return order.indexOf(k[0]) >= 0 && !activePortrait.has(k);
        })
          .sort(function (x, y) { return order.indexOf(x[0]) - order.indexOf(y[0]) || (x < y ? -1 : 1); });
        var cut = Math.max(1, Math.ceil(pool.length * 0.3));
        pool.slice(0, cut).forEach(function (k) { delete MEDIA[k]; });
        if (!Object.keys(MEDIA).length) break;
      }
    }
    try { LS.set(MKEY, JSON.stringify(MEDIA)); } catch (e) { }
    return { ok: false, dropped: true, msg: '照片已自动清理腾空间' };
  }
  /** 签到照片保留天数（0 = 不存）。默认 3 天 */
  function keepDays() {
    var s = (DB.config && DB.config.storage) || {};
    return s.keepPhotoDays == null ? 3 : (+s.keepPhotoDays || 0);
  }
  function pruneAttPhoto() {
    var d = keepDays(), n = 0;
    if (d <= 0) { DB.attendance.forEach(function (a) { if (a.photo) { dropImage(a.photo); a.photo = ''; n++; } }); }
    else {
      var limit = dateAdd(-d);
      DB.attendance.forEach(function (a) {
        if (a.photo && a.date && a.date < limit) { dropImage(a.photo); a.photo = ''; n++; }
      });
    }
    if (n) save();
    return n;
  }
  /** 存储用量（字符数，UTF-16；Chrome 上限约 5,242,880 字符 ≈ 5MB） */
  function usage() {
    var main = 0, media = 0;
    try { main = (LS.get(KEY) || '').length; } catch (e) { }
    try { media = (LS.get(MKEY) || '').length; } catch (e) { }
    var n = Object.keys(MEDIA).length;
    var photos = Object.keys(MEDIA).filter(function (k) { return k[0] === 'a'; }).length;
    return { main: main, media: media, total: main + media, limit: QUOTA, count: n, photos: photos, pct: Math.min(100, (main + media) / QUOTA * 100) };
  }

  function save() {
    try { LS.set(KEY, JSON.stringify(DB)); return { ok: true }; }
    catch (e) {
      var msg = isQuota(e) ? '浏览器存储已满（约 5MB）' : ('保存失败：' + (e.name || e.message));
      // 自救：主库都写不下，说明记录本身太多 —— 先清图片，再试一次
      try { MEDIA = {}; LS.set(MKEY, '{}'); } catch (e2) { }
      try {
        LS.set(KEY, JSON.stringify(DB));
        if (window.UI && UI.toast) UI.toast('已清空全部照片腾出空间，请到「设置 → 存储」清理历史记录', 'warn');
        return { ok: true, droppedImages: true };
      } catch (e3) {
        if (window.UI && UI.toast) UI.toast(msg + '。请先「设置 → 备份」导出，再清理历史记录', 'warn');
        return { ok: false, msg: msg };
      }
    }
  }
  function reset() { DB = seed(); MEDIA = {}; if (window.Care && Care.init) Care.init(); save(); saveMedia(); }
  /** 导出时把照片内联回去，保证备份可迁移 */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvLine(arr) { return arr.map(csvCell).join(','); }
  function exportChildrenCSV() {
    var rows = ['姓名,性别,状态,小红花余额,大红花,打卡次数,家长口令,备注'];
    DB.children.forEach(function (c) {
      var st = (c.active === false) ? '停用' : '在册';
      var att = DB.attendance.filter(function (a) { return a.childId === c.id; }).length;
      rows.push(csvLine([c.name, c.gender === 'b' ? '男' : '女', st, balance(c.id), bigOf(c.id), att, c.parentCode || '', c.note || '']));
    });
    return '\uFEFF' + rows.join('\r\n') + '\r\n';
  }
  function exportLedgerCSV() {
    var rows = ['日期,时间,姓名,变动,原因,标签,状态'];
    DB.ledger.forEach(function (l) {
      var c = child(l.childId) || {};
      var at = String(l.at || '');
      rows.push(csvLine([at.slice(0, 10), at.slice(11, 16), c.name || '', l.delta,
        l.reason || '', (l.tags || []).map(tagName).join(' / '), l.void ? '已撤销' : '有效']));
    });
    return '\uFEFF' + rows.join('\r\n') + '\r\n';
  }
  function backupSummary(text) {
    var o = JSON.parse(text);
    if (!o || !o.children || !o.ledger) throw new Error('不是有效的拾光备份文件');
    var m = o.meta || {};
    return {
      school: m.school || '', className: m.className || '',
      children: o.children.length, ledger: o.ledger.length,
      attendance: (o.attendance || []).length, gifts: (o.gifts || []).length,
      redeems: (o.redeems || []).length,
      exportedAt: m.createdAt || '', hasMedia: !!(o.__media && Object.keys(o.__media).length)
    };
  }

  function exportJSON() {
    var o = JSON.parse(JSON.stringify(DB));
    var m = {};
    Object.keys(MEDIA).forEach(function (k) { m[k] = MEDIA[k]; });
    o.__media = m;
    return JSON.stringify(o, null, 2);
  }
  function importJSON(text) {
    var o = JSON.parse(text);
    if (!o.children || !o.ledger) throw new Error('不是有效的备份文件');
    var m = o.__media || {}; delete o.__media;
    DB = o;
    normalize();
    if (window.Care && Care.init) Care.init();
    // 内联的老备份会自动在后续渲染时兜底；新备份走图片库
    Object.keys(m).forEach(function (k) { MEDIA[k] = m[k]; });
    save(); saveMedia();
  }
  /** 清理：删掉全部照片 / 只删签到照片 */
  function clearMedia(scope) {
    var n = 0;
    Object.keys(MEDIA).forEach(function (k) {
      if (scope === 'photo' && k[0] !== 'a') return;
      delete MEDIA[k]; n++;
    });
    if (scope !== 'bg') DB.attendance.forEach(function (a) { a.photo = ''; });
    if (scope === 'all') DB.children.forEach(function (c) { c.photo = ''; });
    try { LS.del(MKEY); } catch (e) { }  // 先释放，避免剩余空间不足写不回去
    save(); saveMedia();
    return n;
  }

  /** 新学期结转：keep = 红花接着攒；clear = 流水整批撤销留痕，余额归零 */
  function rolloverTerm(mode) {
    var t = today(), n = 0;
    if (mode === 'clear') {
      DB.ledger.forEach(function (l) {
        if (!l.void) { l.void = true; l.voidAt = iso(); l.voidBy = 'term'; n++; }
      });
      DB.redeems.forEach(function (r) { if (!r.void) { r.void = true; r.voidAt = iso(); } });
      DB.ui = DB.ui || {}; DB.ui.settled = {};
    }
    DB.config.term.start = t;
    DB.config.term.carryOver = mode !== 'clear';
    save();
    return { date: t, voided: n };
  }

  /* ---------------- 查询 ---------------- */
  function child(id) { return DB.children.filter(function (c) { return c.id === id; })[0]; }
  function activeChildren(grade) {
    return DB.children.filter(function (c) {
      return c.active !== false && (!grade || grade === 'all');
    });
  }
  /** 本班是哪个年级（不混龄，全班共用一套规则） */
  function curLevel() { return DB.config.classLevel || 'big'; }
  function curGrade() { return DB.config.grades[curLevel()] || GRADE_RULES[curLevel()]; }
  function gradeOf() { return curGrade(); }
  /** 某个功能（标签/值日/礼品）对本班是否开放 */
  function levelOpen(item) {
    return !item.grades || item.grades.length === 0 || item.grades.indexOf(curLevel()) >= 0;
  }

  function ledgerOf(childId) {
    return DB.ledger.filter(function (l) { return l.childId === childId && !l.void; });
  }
  /** 小红花余额：由流水汇总，从不单独维护 */
  function balance(childId) {
    var n = 0;
    DB.ledger.forEach(function (l) { if (l.childId === childId && !l.void) n += l.delta; });
    return n;
  }
  /** 大红花数 = floor(small / ratio)，不是第二种余额 */
  function bigOf(childId) { return Math.floor(balance(childId) / gradeOf(child(childId)).mergeRatio); }
  function smallLeft(childId) { return balance(childId) % gradeOf(child(childId)).mergeRatio; }
  function progressToNext(childId) {
    var r = gradeOf(child(childId)).mergeRatio, b = balance(childId);
    return { have: b % r, need: r, ratio: r, big: Math.floor(b / r), pct: Math.round((b % r) / r * 100) };
  }
  function todayCount(childId) {
    var t = today();
    return ledgerOf(childId).filter(function (l) { return (l.at || '').slice(0, 10) === t; })
      .reduce(function (s, l) { return s + (l.delta > 0 ? l.delta : 0); }, 0);
  }
  function lastGain(childId) {
    var ls = ledgerOf(childId).filter(function (l) { return l.delta > 0; });
    return ls.length ? ls[ls.length - 1] : null;
  }
  function tagStat(childId, since) {
    var m = {};
    ledgerOf(childId).forEach(function (l) {
      if (since && (l.at || '').slice(0, 10) < since) return;
      (l.tags || []).forEach(function (t) { m[t] = (m[t] || 0) + l.delta; });
    });
    return m;
  }
  function tagName(id) {
    var t = DB.tags.filter(function (x) { return x.id === id; })[0];
    return t ? t.name : id;
  }
  function tagColor(id) {
    var t = DB.tags.filter(function (x) { return x.id === id; })[0];
    return t ? t.color : '#9A938B';
  }

  /* ---------------- 写操作 ---------------- */
  function addPoints(opt) {
    var batch = opt.batchId || uid('b');
    var arr = [].concat(opt.childId);
    var out = [];
    arr.forEach(function (cid) {
      var e = {
        id: uid('l'), childId: cid, delta: opt.delta || 1, reason: opt.reason || '',
        tags: opt.tags || [], batchId: arr.length > 1 ? batch : '', teacherId: opt.teacherId || 't1',
        at: iso(), void: false, voidAt: '', voidBy: ''
      };
      DB.ledger.push(e); out.push(e);
    });
    save(); return out;
  }
  function voidEntry(id) {
    var e = DB.ledger.filter(function (l) { return l.id === id; })[0];
    if (!e || e.void) return false;
    e.void = true; e.voidAt = iso(); e.voidBy = 't1';
    save(); logOp('撤销给花 · ' + ((child(e.childId) || {}).name || '幼儿') + ' · ' + (e.reason || ''));
    return true;
  }
  function voidBatch(batchId) {
    var n = 0;
    DB.ledger.forEach(function (l) {
      if (l.batchId === batchId && !l.void) { l.void = true; l.voidAt = iso(); l.voidBy = 't1'; n++; }
    });
    save(); if (n) logOp('撤销批量给花 · ' + n + ' 笔流水');
    return n;
  }
  function unvoid(id) {
    var e = DB.ledger.filter(function (l) { return l.id === id; })[0];
    if (!e || !e.void) return false;
    e.void = false; e.voidAt = ''; e.voidBy = '';
    save(); logOp('恢复给花 · ' + ((child(e.childId) || {}).name || '幼儿'));
    return true;
  }

  /* ---------------- 签到 ---------------- */
  function attOf(date) { return DB.attendance.filter(function (a) { return a.date === date; }); }
  function attOne(childId, date) {
    return DB.attendance.filter(function (a) { return a.childId === childId && a.date === date; })[0];
  }
  /** 签到状态变了：撤回当天已发的自动奖励并清掉结算标记，允许重新结算 */
  function rollbackAuto(childId, date) {
    DB.ui = DB.ui || {}; DB.ui.settled = DB.ui.settled || {};
    var mark = DB.ui.settled[date];
    if (mark) Object.keys(mark).forEach(function (k) {
      if (k.indexOf(childId + ':') === 0) delete mark[k];
    });
    DB.ledger.forEach(function (l) {
      if (l.childId === childId && !l.void && l.teacherId === 'auto'
        && (l.settleDate || (l.at || '').slice(0, 10)) === date
        && /^(早到|连续到园|一周全勤)/.test(l.reason || '')) {
        l.void = true; l.voidAt = iso(); l.voidBy = 'auto';
      }
    });
  }
  function setAtt(childId, date, data) {
    var a = attOne(childId, date);
    var old = a ? a.status : '';
    if (!a) { a = { id: uid('a'), childId: childId, date: date }; DB.attendance.push(a); }
    for (var k in data) a[k] = data[k];
    if (data.status && data.status !== old) rollbackAuto(childId, date);
    save(); return a;
  }
  function delAtt(childId, date) {
    DB.attendance = DB.attendance.filter(function (a) { return !(a.childId === childId && a.date === date); });
    rollbackAuto(childId, date);
    save();
  }
  function consecutiveOk(childId, endDate) {
    var n = 0, d = endDate || today();
    for (var i = 0; i < 60; i++) {
      var ds = today(dateAdd(-i, new Date(d + 'T00:00:00')));
      var wd = new Date(ds + 'T00:00:00').getDay();
      if (wd === 0 || wd === 6) continue;
      var a = attOne(childId, ds);
      if (a && (a.status === 'ok' || a.status === 'late')) n++; else break;
    }
    return n;
  }

  /* ---------------- 值日 ---------------- */
  function duty(id) { return DB.duties.filter(function (d) { return d.id === id; })[0]; }
  function dutyLogOf(date) {
    return DB.dutyLog.filter(function (d) { return d.date === date; });
  }
  function setDuty(childId, dutyId, date) {
    DB.dutyLog = DB.dutyLog.filter(function (d) { return !(d.dutyId === dutyId && d.date === date); });
    var e = { id: uid('dl'), childId: childId, dutyId: dutyId, date: date, status: 'pending', confirmedAt: '', confirmedBy: '' };
    DB.dutyLog.push(e); save(); return e;
  }
  function confirmDuty(id, ok) {
    var e = DB.dutyLog.filter(function (d) { return d.id === id; })[0];
    if (!e) return;
    if (ok) { e.status = 'done'; e.confirmedAt = nowTime(); e.confirmedBy = 't1'; }
    else e.status = 'pending';
    save();
  }
  function clearDuty(dutyId, date) {
    DB.dutyLog = DB.dutyLog.filter(function (d) { return !(d.dutyId === dutyId && d.date === date); });
    save();
  }
  function dutyDoneCount(childId, dutyId) {
    return DB.dutyLog.filter(function (d) { return d.childId === childId && d.dutyId === dutyId && d.status === 'done'; }).length;
  }

  /* ---------------- 兑换 ---------------- */
  function gift(id) { return DB.gifts.filter(function (g) { return g.id === id; })[0]; }
  /** 该礼品对这个孩子需要多少朵小红花（按本班合成比折算，荣誉类按年龄折扣） */
  function costSmall(g) {
    var gr = curGrade();
    var rate = gr.mergeRatio;
    var big = g.costBig;
    if (g.type === 'honor') big = Math.max(1, Math.round(big * (gr.honorRatio || 1)));
    return big * rate;
  }
  function redeemCount(giftId, since) {
    return DB.redeems.filter(function (r) {
      return r.giftId === giftId && !r.void && (!since || (r.at || '').slice(0, 10) >= since);
    }).length;
  }
  function redeem(childId, giftId) {
    var g = gift(giftId); if (!g) return { ok: false, msg: '礼品不存在' };
    var c = child(childId);
    var cost = costSmall(g, c);
    if (balance(childId) < cost) return { ok: false, msg: '红花不够，还差 ' + (cost - balance(childId)) + ' 朵' };
    if (g.type === 'item' && g.stock <= 0) return { ok: false, msg: '库存不足' };
    if (g.weeklyLimit > 0 && redeemCount(giftId, weekKey()) >= g.weeklyLimit) return { ok: false, msg: '本周名额已满' };
    if (!levelOpen(g)) return { ok: false, msg: g.name + ' 不向' + curGrade().label + '开放' };
    if (g.type === 'item' && g.stock > 0) g.stock -= 1;
    var ledgerRec = {
      id: uid('l'), childId: childId, delta: -cost, reason: '兑换：' + g.name,
      tags: [], batchId: '', teacherId: 't1', at: iso(), void: false, voidAt: '', voidBy: ''
    };
    DB.ledger.push(ledgerRec);
    // 当场兑现 = 本年级允许 + 礼品本身是当场兑现类；年级关掉后一律走预约
    var instant = curGrade().instantRedeem !== false && g.fulfill === 'now';
    var r = { id: uid('r'), childId: childId, giftId: giftId, costSmall: cost, costBig: g.costBig,
              ledgerId: ledgerRec.id, instant: instant,
              at: iso(), status: instant ? 'done' : 'pending', void: false, voidAt: '' };
    DB.redeems.push(r); save();
    logOp('兑换 · ' + ((c || {}).name || '幼儿') + ' 兑换「' + g.name + '」花 ' + cost + ' 朵');
    return { ok: true, rec: r };
  }
  function voidRedeem(id) {
    var r = DB.redeems.filter(function (x) { return x.id === id; })[0];
    if (!r || r.void) return false;
    r.void = true; r.voidAt = iso();
    // 精确撤销这一笔扣款。老记录没有 ledgerId：只匹配最近一笔未撤的同款，不能全撤
    var l = null;
    if (r.ledgerId) l = DB.ledger.filter(function (x) { return x.id === r.ledgerId; })[0];
    else {
      var name = (gift(r.giftId) || {}).name;
      l = DB.ledger.filter(function (x) {
        return x.childId === r.childId && x.delta < 0 && !x.void && x.reason === '兑换：' + name;
      }).sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; })[0];
    }
    if (l && !l.void) { l.void = true; l.voidAt = iso(); l.voidBy = 't1'; }
    var g = gift(r.giftId); if (g && g.type === 'item' && g.stock >= 0) g.stock += 1;
    save(); logOp('撤销兑换 · ' + ((child(r.childId) || {}).name || '幼儿') + '「' + ((g || {}).name || '礼品') + '」');
    return true;
  }
  function fulfillRedeem(id) {
    var r = DB.redeems.filter(function (x) { return x.id === id; })[0];
    if (!r) return; r.status = 'done'; save();
    logOp('兑现兑换 · ' + ((child(r.childId) || {}).name || '幼儿') + '「' + ((gift(r.giftId) || {}).name || '礼品') + '」');
  }

  /* ---------------- 签到联动积分 ---------------- */
  function cmpTime(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
  /** 结算某一天的自动奖励：早到 + 连续到园 + 一周全勤。同一天同一项只发一次 */
  function settleAttendance(date) {
    date = date || today();
    var cfg = DB.config.attendance;
    DB.ui = DB.ui || {}; DB.ui.settled = DB.ui.settled || {};
    var mark = DB.ui.settled[date] || (DB.ui.settled[date] = {});
    var res = { early: [], streak: [], week: [] };
    var isFri = new Date(date + 'T00:00:00').getDay() === 5;
    var wkStart = weekKey(date);

    activeChildren().forEach(function (c) {
      var a = attOne(c.id, date);
      if (!a || a.status === 'leave') return;

      // 1) 早到
      if (cfg.earlyPoints > 0 && a.status === 'ok' && a.at && cmpTime(a.at, cfg.earlyBefore) <= 0
        && !mark[c.id + ':early']) {
        addPoints({ childId: c.id, delta: cfg.earlyPoints, reason: '早到（' + a.at + '）', tags: [], teacherId: 'auto' })[0].settleDate = date;
        mark[c.id + ':early'] = 1;
        res.early.push({ c: c, n: cfg.earlyPoints });
      }
      // 2) 连续到园
      var n = consecutiveOk(c.id, date);
      var steps = cfg.streak || {};
      Object.keys(steps).map(Number).sort(function (x, y) { return y - x; }).forEach(function (th) {
        if (n > 0 && n % th === 0 && steps[th] > 0 && !mark[c.id + ':s' + th]) {
          addPoints({ childId: c.id, delta: steps[th], reason: '连续到园 ' + n + ' 天', tags: [], teacherId: 'auto' })[0].settleDate = date;
          mark[c.id + ':s' + th] = 1;
          res.streak.push({ c: c, n: steps[th], days: n });
        }
      });
      // 3) 一周全勤（周五结算）
      if (isFri && cfg.weekBonus > 0 && !mark[c.id + ':week']) {
        var all = true;
        for (var i = 0; i < 5; i++) {
          var ds = today(dateAdd(i, new Date(wkStart + 'T00:00:00')));
          var a2 = attOne(c.id, ds);
          if (!a2 || a2.status === 'leave') { all = false; break; }
        }
        if (all) {
          addPoints({ childId: c.id, delta: cfg.weekBonus, reason: '一周全勤', tags: [], teacherId: 'auto' })[0].settleDate = date;
          mark[c.id + ':week'] = 1;
          res.week.push({ c: c, n: cfg.weekBonus });
        }
      }
    });
    save();
    return res;
  }
  function settledDates() { return Object.keys((DB.ui || {}).settled || {}); }

  /* ---------------- 三端鉴权 ---------------- */
  var SESSION = null;   // 仅内存，不落盘
  var EMERGENCY_PIN = '112233';   // 内置应急密码：忘记自定义密码时仍可进入后台
  function verifyTeacherPin(pin) {
    pin = String(pin || '').trim();
    return pin === DB.auth.teacherPin || pin === EMERGENCY_PIN;
  }
  function loginTeacher(pin) {
    if (verifyTeacherPin(pin)) {
      SESSION = { role: 'teacher', at: iso() };
      try { sessionStorage.setItem('sg_role', 'teacher'); } catch (e) { }
      return true;
    }
    return false;
  }
  function teacherLoggedIn() {
    try {
      if (sessionStorage.getItem('sg_role') === 'teacher') return true;
    } catch (e) { }
    return !!(SESSION && SESSION.role === 'teacher');
  }
  function logoutTeacher() {
    SESSION = null;
    try { sessionStorage.removeItem('sg_role'); } catch (e) { }
  }
  function pinNeedInit() { return !DB.auth.pinSet; }
  function pinEnabled() { return DB.auth.pinEnabled === true; }
  function setPinEnabled(on) { DB.auth.pinEnabled = !!on; save(); return DB.auth.pinEnabled; }
  function validPin(p) { return /^\d{4,12}$/.test(String(p || '').trim()); }
  function initPin(newPin, question, answer) {
    newPin = String(newPin || '').trim();
    if (!validPin(newPin)) return { ok: false, msg: '密码请用 4–12 位数字' };
    DB.auth.teacherPin = newPin;
    DB.auth.pinSet = true;
    if (question && answer) DB.auth.security = { question: String(question).trim(), answerHash: hashAnswer(answer) };
    save();
    return { ok: true };
  }
  function setPin(oldPin, newPin) {
    oldPin = String(oldPin || '').trim(); newPin = String(newPin || '').trim();
    if (!verifyTeacherPin(oldPin)) return { ok: false, msg: '原密码不对' };
    if (!validPin(newPin)) return { ok: false, msg: '新密码请用 4–12 位数字' };
    DB.auth.teacherPin = newPin; DB.auth.pinSet = true; save();
    return { ok: true };
  }
  function hashAnswer(s) {
    var t = String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '');
    var h = 2166136261;
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return 'h' + h.toString(36);
  }
  function setSecurity(question, answer) {
    question = String(question || '').trim(); answer = String(answer || '').trim();
    if (!question || !answer) return { ok: false, msg: '密保问题和答案都要填写' };
    DB.auth.security = { question: question, answerHash: hashAnswer(answer) };
    save(); return { ok: true };
  }
  function getSecurity() {
    var s = DB.auth.security || {};
    return { question: s.question || '', hasAnswer: !!s.answerHash };
  }
  function checkSecurityAnswer(answer) {
    var s = DB.auth.security || {};
    return !!s.answerHash && hashAnswer(answer) === s.answerHash;
  }
  function resetPinByRecovery(newPin) {
    newPin = String(newPin || '').trim();
    if (!validPin(newPin)) return { ok: false, msg: '新密码请用 4–12 位数字' };
    DB.auth.teacherPin = newPin; DB.auth.pinSet = true; save();
    return { ok: true };
  }

  /** 教室端授权码：长期码 + 当日码（seed + 日期哈希，可离线校验） */
  function deviceCode(offsetDays) {
    var key = DB.auth.deviceSeed + (offsetDays === null ? 'LONG' : today(dateAdd(offsetDays || 0)));
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return ('00000' + (h % 1000000)).slice(-6);
  }
  function verifyDeviceCode(code) {
    code = String(code || '').trim();
    if (code === deviceCode(null)) return 'long';
    for (var k = -1; k <= 1; k++) if (code === deviceCode(k)) return 'day';
    return null;
  }
  function bindDevice(code, name) {
    var kind = verifyDeviceCode(code);
    if (!kind) return null;
    var d = {
      id: uid('dev'), name: name || '教室设备', kind: kind,
      boundAt: iso(), expire: kind === 'long' ? '' : today(dateAdd(180)), lastAt: iso()
    };
    DB.auth.devices.push(d);
    try {
      LS.set('sg_device', JSON.stringify({
        bound: true, id: d.id, name: d.name, at: Date.now(),
        expire: kind === 'long' ? 0 : Date.now() + 180 * 86400000
      }));
    } catch (e) { }
    save();
    return d;
  }
  function deviceBound() {
    try {
      var s = LS.get('sg_device');
      if (!s) {
        // 桌面壳（Tauri）为本机信任：单机无网、无多设备接入，授权码要防的威胁不存在。
        // 只在 Tauri 环境首次自动写信任标记；浏览器单机版仍走 6 位授权码闸。
        if (window.__TAURI_INTERNALS__ || window.__TAURI__) {
          var t = { bound: true, id: uid('dev'), name: '本机教室大屏', kind: 'long', at: Date.now(), expire: 0 };
          LS.set('sg_device', JSON.stringify(t));
          return t;
        }
        return null;
      }
      var d = JSON.parse(s);
      if (!d.bound) return null;
      if (d.expire && d.expire < Date.now()) return null;
      return d;
    } catch (e) { return null; }
  }
  function unbindDevice(id) {
    DB.auth.devices = DB.auth.devices.filter(function (d) { return d.id !== id; });
    save();
  }

  /** 家长端：口令只对应一个孩子，会话存 sessionStorage，不落盘 */
  function findByParentCode(code) {
    code = String(code || '').trim();
    return DB.children.filter(function (c) { return c.active !== false && c.parentCode === code; })[0] || null;
  }
  function resetParentCode(childId) {
    var c = child(childId); if (!c) return '';
    c.parentCode = genParentCode();
    save(); return c.parentCode;
  }
  function loginParent(code) {
    var c = findByParentCode(code);
    if (!c) return null;
    try { sessionStorage.setItem('sg_parent', c.id); } catch (e) { }
    return c;
  }
  function parentKid() {
    try {
      var id = sessionStorage.getItem('sg_parent');
      if (id) { var c = child(id); if (c && c.active !== false) return c; }
    } catch (e) { }
    return null;
  }
  function logoutParent() { try { sessionStorage.removeItem('sg_parent'); } catch (e) { } }

  /* ---------------- 统计 ---------------- */
  function zeroAlert(days) {
    var n = days || 3, t = today(), out = [];
    activeChildren().forEach(function (c) {
      var last = lastGain(c.id);
      var d = last ? daysBetween((last.at || '').slice(0, 10), t) : 999;
      if (d >= n) out.push({ child: c, days: d > 900 ? null : d });
    });
    return out.sort(function (a, b) { return (b.days || 999) - (a.days || 999); });
  }
  function weekTrend(days) {
    var out = [], t = new Date();
    for (var i = (days || 7) - 1; i >= 0; i--) {
      var ds = today(dateAdd(-i, t));
      var n = 0;
      DB.ledger.forEach(function (l) { if (!l.void && l.delta > 0 && (l.at || '').slice(0, 10) === ds) n += l.delta; });
      out.push({ date: ds, n: n });
    }
    return out;
  }
  function classTagStat() {
    var m = {};
    activeChildren().forEach(function (c) {
      var s = tagStat(c.id);
      for (var k in s) m[k] = (m[k] || 0) + s[k];
    });
    return m;
  }

  /* ---------------- 运行日志（操作 / 错误） ----------------
     独立键 sg_runlog_v2，和账本、媒体完全隔离；日志自身出错一律吞掉，
     并用 BUSY 闸门防止「记录失败 → 再报错 → 再记录」的死循环。 */
  var RUN_BUSY = false;
  function runlog() {
    try {
      var a = JSON.parse(LS.get(RUN_KEY));
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }
  function pushRun(kind, text) {
    if (RUN_BUSY) return;
    RUN_BUSY = true;
    try {
      var a = runlog();
      a.push({ t: iso(), k: kind === 'op' ? 'op' : 'err', m: String(text == null ? '' : text).slice(0, 240) });
      if (a.length > RUN_MAX) a = a.slice(a.length - RUN_MAX);
      LS.set(RUN_KEY, JSON.stringify(a));
    } catch (e) { /* 日志永远不能把业务拖垮 */ }
    finally { RUN_BUSY = false; }
  }
  function logOp(text) { pushRun('op', text); }
  function logError(text) { pushRun('err', text); }
  function clearRunlog() { try { LS.del(RUN_KEY); } catch (e) { } }

  /* window.onerror 与 error 事件两条路都兜住；同一条错误 50ms 内只记一次。
     返回 false：不吞掉浏览器默认行为，也不影响页面里其它错误监听。 */
  var LAST_ERR = '', LAST_ERR_AT = 0;
  function onWindowError(msg, line) {
    try {
      var text = String(msg || '未知错误') + (line ? '（第 ' + line + ' 行）' : '');
      var at = Date.now();
      if (text === LAST_ERR && at - LAST_ERR_AT < 50) return false;
      LAST_ERR = text; LAST_ERR_AT = at;
      logError(text);
    } catch (e) { }
    return false;
  }
  window.onerror = function (msg, src, line) { return onWindowError(msg, line); };
  window.addEventListener('error', function (e) {
    if (!e || e.target !== window || !e.message) return;   // 图片等资源错误不算脚本错误
    onWindowError(e.message, e.lineno);
  });
  window.addEventListener('unhandledrejection', function (e) {
    try {
      var r = e && e.reason;
      logError('未处理的 Promise：' + (r && r.message ? r.message : String(r || '未知原因')));
    } catch (x) { }
  });

  window.Store = {
    KEY: KEY, GRADE_RULES: GRADE_RULES,
    RUN_KEY: RUN_KEY, RUN_MAX: RUN_MAX,
    logOp: logOp, logError: logError, runlog: runlog, clearRunlog: clearRunlog,
    uid: uid, today: today, nowTime: nowTime, iso: iso, dateAdd: dateAdd, daysBetween: daysBetween,
    weekKey: weekKey, clone: clone, pad: pad, COLORS: COLORS,
    get db() { return DB; },
    load: load, save: save, reset: reset, exportJSON: exportJSON, importJSON: importJSON, seed: seed,
    exportChildrenCSV: exportChildrenCSV, exportLedgerCSV: exportLedgerCSV, backupSummary: backupSummary,
    rolloverTerm: rolloverTerm,
    img: img, putImage: putImage, dropImage: dropImage, clearMedia: clearMedia,
    pruneAttPhoto: pruneAttPhoto, keepDays: keepDays, usage: usage, LS: LS,
    child: child, activeChildren: activeChildren, gradeOf: gradeOf,
    curLevel: curLevel, curGrade: curGrade, levelOpen: levelOpen, setLevel: function (l) {
      DB.config.classLevel = l; save();
    },
    ledgerOf: ledgerOf, balance: balance, bigOf: bigOf, smallLeft: smallLeft, progressToNext: progressToNext,
    todayCount: todayCount, lastGain: lastGain, tagStat: tagStat, tagName: tagName, tagColor: tagColor,
    addPoints: addPoints, voidEntry: voidEntry, voidBatch: voidBatch, unvoid: unvoid,
    attOf: attOf, attOne: attOne, setAtt: setAtt, delAtt: delAtt, consecutiveOk: consecutiveOk,
    duty: duty, dutyLogOf: dutyLogOf, setDuty: setDuty, confirmDuty: confirmDuty, clearDuty: clearDuty,
    dutyDoneCount: dutyDoneCount,
    gift: gift, giftPic: giftPic, GIFT_PICS: GIFT_PICS,
    costSmall: costSmall, redeem: redeem, voidRedeem: voidRedeem, fulfillRedeem: fulfillRedeem,
    redeemCount: redeemCount,
    zeroAlert: zeroAlert, weekTrend: weekTrend, classTagStat: classTagStat,
    settleAttendance: settleAttendance, settledDates: settledDates, cmpTime: cmpTime,
    loginTeacher: loginTeacher, teacherLoggedIn: teacherLoggedIn, logoutTeacher: logoutTeacher, setPin: setPin,
    verifyTeacherPin: verifyTeacherPin, pinNeedInit: pinNeedInit, initPin: initPin, validPin: validPin,
    pinEnabled: pinEnabled, setPinEnabled: setPinEnabled,
    setSecurity: setSecurity, getSecurity: getSecurity, checkSecurityAnswer: checkSecurityAnswer,
    resetPinByRecovery: resetPinByRecovery, EMERGENCY_PIN: EMERGENCY_PIN,
    deviceCode: deviceCode, verifyDeviceCode: verifyDeviceCode, bindDevice: bindDevice,
    deviceBound: deviceBound, unbindDevice: unbindDevice,
    findByParentCode: findByParentCode, resetParentCode: resetParentCode,
    loginParent: loginParent, parentKid: parentKid, logoutParent: logoutParent
  };
})();
