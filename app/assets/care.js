/* =========================================================
   care.js · 保育与安全记录
   这一层全部是「事实记录」，不产生任何流水、不给花。
   ========================================================= */
(function () {
  var S = Store, esc = UI.esc;
  var COLLS = ['health', 'medicine', 'absence', 'daily', 'observations', 'handovers', 'danger'];

  function seed(DB) {
    var src = DB.children || [];
    var c = [];
    for (var i = 0; i < 8; i++) c.push(src[i % (src.length || 1)] || { id: '' });
    if (!src.length) c = [{ id: '' }, { id: '' }, { id: '' }, { id: '' }, { id: '' }, { id: '' }];
    var t = S.today();
    var d = function (n) { return S.today(S.dateAdd(n)); };
    var at = S.iso();
    DB.care = {
      // 晨检：体温数值 + 症状 + 处置留痕
      health: [
        { id: S.uid('cr'), childId: c[0].id, date: d(-2), temp: '37.3', symptom: ['咽红'], disposition: '全班观察，多饮水', notifiedAt: '08:20', takenAt: '', observer: '王老师', note: '精神好，无咳嗽', at: at },
        { id: S.uid('cr'), childId: c[0].id, date: d(-1), temp: '37.4', symptom: ['咽红'], disposition: '午检加测一次', notifiedAt: '08:30', takenAt: '', observer: '李老师', note: '', at: at },
        { id: S.uid('cr'), childId: c[0].id, date: t, temp: '37.3', symptom: ['咽红'], disposition: '已通知家长接回', notifiedAt: '08:12', takenAt: '09:40', observer: '王老师', note: '家长已确认', at: at },
        { id: S.uid('cr'), childId: c[1].id, date: t, temp: '36.6', symptom: [], disposition: '', notifiedAt: '', takenAt: '', observer: '李老师', note: '', at: at }
      ],
      // 服药委托：家长签名 + 到园核对 + 喂药留痕
      medicine: [
        { id: S.uid('cr'), childId: c[2].id, date: t, name: '小儿头孢颗粒', dose: '半包', time: '午餐后', guardian: '妈妈', sign: '已签名', verifyBy: '李老师', verifyAt: at, status: 'pending', doneAt: '', note: '温水送服', at: at }
      ],
      // 缺勤原因：病假细分症状，便于聚集性预警
      absence: [
        { id: S.uid('cr'), childId: c[3].id, date: d(-1), type: 'sick', symptoms: '咳嗽', followUp: '24 小时内回访', contactedAt: '10:30', escalated: false, note: '家长说在家休息', at: at },
        { id: S.uid('cr'), childId: c[4].id, date: t, type: 'sick', symptoms: '咳嗽', followUp: '24 小时内回访', contactedAt: '', escalated: false, note: '', at: at }
      ],
      // 在园动态：家长端只读同步
      daily: [
        { id: S.uid('cr'), childId: c[0].id, date: t, category: 'meal', value: '午餐吃完', note: '', at: at },
        { id: S.uid('cr'), childId: c[0].id, date: t, category: 'nap', value: '午睡 12:30–14:00', note: '', at: at },
        { id: S.uid('cr'), childId: c[1].id, date: t, category: 'mood', value: '情绪愉快', note: '入园时有点哭，后来自己玩了', at: at },
        { id: S.uid('cr'), childId: c[2].id, date: t, category: 'activity', value: '区域活动：建构区', note: '', at: at }
      ],
      // 观察速记：一句话 + 照片 + 六维标签，汇入期末评语素材
      observations: [
        { id: S.uid('cr'), childId: c[0].id, date: d(-1), text: '午睡后自己叠被子，还帮旁边小朋友拉了拉被角', tags: ['self', 'help'], photo: '', at: at },
        { id: S.uid('cr'), childId: c[1].id, date: t, text: '讲故事时声音响亮，敢看着大家说', tags: ['brave'], photo: '', at: at }
      ],
      handovers: [
        { id: S.uid('cr'), date: t, from: '早班', to: '午班', text: '陈奕礼午后需复测体温；王小明服药在午饭后。', done: false, at: at }
      ],
      danger: [
        { id: S.uid('cr'), childId: c[5].id, date: t, item: '小珠子两颗', foundBy: '李老师', keptBy: '李老师', returnedTo: '家长', returnedAt: '16:20', at: at }
      ]
    };
  }

  function ensure() {
    var DB = S.db; if (!DB) return;
    if (!DB.care) seed(DB);
    COLLS.forEach(function (k) { if (!Array.isArray(DB.care[k])) DB.care[k] = []; });
  }
  function list(k, filter) {
    ensure();
    var arr = S.db.care[k] || [];
    return filter ? arr.filter(filter) : arr.slice();
  }
  function find(k, id) { return list(k, function (r) { return r.id === id; })[0] || null; }
  function add(k, obj) {
    ensure();
    var r = { id: S.uid('cr'), date: S.today(), at: S.iso() };
    for (var key in obj) r[key] = obj[key];
    S.db.care[k].push(r); S.save(); return r;
  }
  function update(k, id, patch) {
    var r = find(k, id); if (!r) return null;
    for (var key in patch) r[key] = patch[key];
    S.save(); return r;
  }
  function remove(k, id) {
    ensure();
    var n = S.db.care[k].length;
    S.db.care[k] = S.db.care[k].filter(function (r) { return r.id !== id; });
    if (S.db.care[k].length !== n) { S.save(); return true; }
    return false;
  }

  /* ---------------- 专用查询 ---------------- */

  /** 连续 n 个工作日体温都 >= 37.2 才预警，单日高不算 */
  function tempTrend(childId, n, endDate) {
    n = n || 3;
    var out = [], base = endDate || S.today();
    for (var i = 0; i < n; i++) {
      var ds = S.today(S.dateAdd(-i, new Date(base + 'T00:00:00')));
      var wd = new Date(ds + 'T00:00:00').getDay();
      if (wd === 0 || wd === 6) continue;
      var r = list('health', function (x) { return x.childId === childId && x.date === ds; })[0];
      var v = r ? parseFloat(r.temp) : 0;
      if (!v || v < 37.2) return [];
      out.push({ date: ds, temp: v, rec: r });
    }
    return out.length >= n ? out.reverse() : [];
  }
  function tempAlerts() {
    var out = [];
    S.activeChildren().forEach(function (c) {
      var t = tempTrend(c.id, 3);
      if (t.length) out.push({ child: c, days: t });
    });
    return out;
  }
  function healthAlerts(date) {
    var d = date || S.today();
    return list('health', function (h) {
      return h.date === d && ((parseFloat(h.temp) || 0) >= 37.2 || (h.symptom || []).length > 0 || !!h.disposition);
    });
  }

  function pendingMedicine(date) {
    var d = date || S.today();
    return list('medicine', function (m) { return m.date === d && m.status !== 'done'; });
  }

  /** 连续缺勤（跳过周末，最多数 10 个工作日） */
  function continuousAbsence(childId, endDate) {
    var base = endDate || S.today(), n = 0;
    for (var i = 0; i < 14 && n < 10; i++) {
      var ds = S.today(S.dateAdd(-i, new Date(base + 'T00:00:00')));
      var wd = new Date(ds + 'T00:00:00').getDay();
      if (wd === 0 || wd === 6) continue;
      var a = S.attOne(childId, ds);
      if (a && a.status === 'leave') { n++; continue; }
      break;
    }
    return n;
  }
  /** 连续 3 天以上缺勤 + 同日同症状 3 例（聚集性信号） */
  function absenceAlerts(date) {
    var d = date || S.today(), out = [];
    S.activeChildren().forEach(function (c) {
      var n = continuousAbsence(c.id, d);
      if (n >= 3) out.push({ kind: '连续缺勤', child: c, days: n });
    });
    var bySymptom = {};
    list('absence', function (a) { return a.date === d && a.symptoms; }).forEach(function (a) {
      var k = a.symptoms.split(/[、,，\/]/)[0].trim();
      if (!k) return;
      (bySymptom[k] = bySymptom[k] || []).push(a);
    });
    Object.keys(bySymptom).forEach(function (k) {
      if (bySymptom[k].length >= 3) out.push({ kind: '聚集性信号', symptom: k, n: bySymptom[k].length, recs: bySymptom[k] });
    });
    return out;
  }

  function dailyOf(childId, date) {
    return list('daily', function (x) {
      return x.childId === childId && (!date || x.date === date);
    }).sort(function (a, b) { return (a.at || '') < (b.at || '') ? -1 : 1; });
  }
  function dailyByDate(date) {
    var d = date || S.today();
    return list('daily', function (x) { return x.date === d; });
  }

  function observationsOf(childId) {
    return list('observations', function (x) { return x.childId === childId; })
      .sort(function (a, b) { return (b.date || '') < (a.date || '') ? -1 : 1; });
  }
  /** 期末评语素材：观察速记 + 红花理由，按六维标签聚合 */
  function commentMaterial(childId, since) {
    var m = {};
    function push(tag, text, date, source) {
      if (!tag) return;
      if (!m[tag]) m[tag] = { id: tag, name: S.tagName(tag), color: S.tagColor(tag), items: [] };
      m[tag].items.push({ text: text, date: date, source: source });
    }
    observationsOf(childId).forEach(function (o) {
      if (since && o.date < since) return;
      (o.tags || []).forEach(function (tg) { push(tg, o.text, o.date, '观察速记'); });
    });
    S.ledgerOf(childId).forEach(function (l) {
      if (since && (l.at || '').slice(0, 10) < since) return;
      (l.tags || []).forEach(function (tg) { push(tg, l.reason, (l.at || '').slice(0, 10), '红花记录'); });
    });
    return Object.keys(m).map(function (k) { return m[k]; })
      .sort(function (a, b) { return b.items.length - a.items.length; });
  }

  function handoversOf(date) {
    var d = date || S.today();
    return list('handovers', function (x) { return x.date === d; });
  }
  function dangerOf(date) {
    var d = date || S.today();
    return list('danger', function (x) { return x.date === d; });
  }
  function dangerPending() {
    return list('danger', function (x) { return !x.returnedAt; });
  }

  window.Care = {
    init: ensure, list: list, find: find, add: add, update: update, remove: remove,
    tempTrend: tempTrend, tempAlerts: tempAlerts, healthAlerts: healthAlerts,
    pendingMedicine: pendingMedicine, continuousAbsence: continuousAbsence, absenceAlerts: absenceAlerts,
    dailyOf: dailyOf, dailyByDate: dailyByDate,
    observationsOf: observationsOf, commentMaterial: commentMaterial,
    handoversOf: handoversOf, dangerOf: dangerOf, dangerPending: dangerPending,
    COLLS: COLLS
  };
})();
