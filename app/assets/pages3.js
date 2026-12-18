/* =========================================================
   pages3.js · 保育与安全记录（晨检 / 服药 / 缺勤 / 在园动态 / 观察）
   共同原则：只记录事实，不给花、不改账本。
   ========================================================= */
(function () {
  var S = Store, U = UI, A = App, C = Care, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var av = A.avatar, head = A.pageHead;

  var CAT = {
    meal: { n: '进餐', i: 'bowl' }, nap: { n: '午睡', i: 'moon' },
    activity: { n: '活动', i: 'sun' },
    water: { n: '喝水', i: 'water' }, toilet: { n: '如厕', i: 'home' }
  };
  var ABS = { sick: '病假', personal: '事假', unknown: '未说明' };
  var SYMPTOMS = ['发热', '咳嗽', '呕吐腹泻', '皮疹', '口腔疱疹', '咽红', '其他'];

  function kidSel(id) {
    var c = S.child(id);
    return c ? av(c, 'sm') + ' ' + esc(c.name) : '—';
  }
  function dayBar(date, route, cb) {
    return '<div class="row tight">' +
      '<button class="btn sm ghost" id="pPrev"><svg class="ic"><use href="#ic-prev"/></svg></button>' +
      '<span class="small muted" style="min-width:88px;text-align:center">' + U.cnDate(date) + ' ' + U.weekday(date) + '</span>' +
      '<button class="btn sm ghost" id="pNext"><svg class="ic"><use href="#ic-next"/></svg></button>' +
      '<button class="btn sm ghost" id="pToday">今天</button></div>';
  }
  function bindDay(route) {
    var d = A.state.cdate || S.today();
    var p = $('#pPrev'), n = $('#pNext'), t = $('#pToday');
    if (p) p.onclick = function () { A.state.cdate = S.today(S.dateAdd(-1, new Date(d + 'T00:00:00'))); A.go(route); };
    if (n) n.onclick = function () { A.state.cdate = S.today(S.dateAdd(1, new Date(d + 'T00:00:00'))); A.go(route); };
    if (t) t.onclick = function () { A.state.cdate = S.today(); A.go(route); };
  }

  /* =========================================================
     晨检与体温趋势
     ========================================================= */
  A.pages.health = function (root) {
    var date = A.state.cdate || S.today();
    var alerts = C.tempAlerts();
    var recs = C.list('health', function (h) { return h.date === date; });

    /* 记录列表：每个孩子一张等宽等高的虚线卡片（宽屏两列、窄屏一列）；
       表头与卡片共用同一套列网格（26/16/18/24/16%），逐列对齐 */
    var HEAD = '<span>孩子</span><span>体温</span><span>症状</span><span>处置</span><span></span>';
    var recHtml = recs.length
      ? '<div class="rd-cols' + (recs.length > 1 ? '' : ' is-one') + '">' +
        '<div class="rd-head" aria-hidden="true">' + HEAD + '</div>' +
        (recs.length > 1 ? '<div class="rd-head rd-head2" aria-hidden="true">' + HEAD + '</div>' : '') +
        recs.map(function (r) {
          var hot = (parseFloat(r.temp) || 0) >= 37.2;
          return '<div class="rd-row">' +
            '<span class="rd-c kid"><span class="kidc">' + kidSel(r.childId) + '</span></span>' +
            '<span class="rd-c tempc"><span class="temp' + (hot ? ' hot' : '') + '">' + esc(r.temp || '—') + '</span></span>' +
            '<span class="rd-c sym">' + esc((r.symptom || []).join('、') || '正常') + '</span>' +
            '<span class="rd-c disp">' + esc(r.disposition || '—') + '</span>' +
            '<span class="rd-c ops"><button class="icon-btn" data-he="' + r.id + '" aria-label="修改晨检记录"><svg class="ic"><use href="#ic-edit"/></svg></button>' +
            '<button class="icon-btn" data-hd="' + r.id + '" aria-label="删除晨检记录"><svg class="ic"><use href="#ic-trash"/></svg></button></span>' +
            '</div>';
        }).join('')
      : '<div class="rec-empty">这一天还没有晨检记录</div>';

    root.innerHTML = head('晨检与体温', '体温写实测数字。异常先照顾孩子，再走保健室流程，不扣花。',
      dayBar(date) + '<button class="btn primary" id="hAdd"><svg class="ic"><use href="#ic-plus"/></svg>记录晨检</button>') +
      '<div class="hlth"><div class="stack">' +
      /* 记录卡：独占整行，表头与数据逐列居中 */
      '<section class="panel rec-card"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>' + U.cnDate(date) + ' 晨检记录</h3>' +
      '<span class="count">' + recs.length + ' 条</span></div>' +
      '<div class="p-b">' + recHtml + '</div></section>' +

      /* 下方两卡：连续偏高 + 怎么记，各 1fr */
      '<div class="grid2">' +
      '<section class="panel alert-card"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>连续三天体温偏高</h3></div>' +
      '<div class="p-b">' + (alerts.length ? alerts.map(function (a) {
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' + av(a.child, 'sm') +
          '<div style="flex:1"><div style="font-size:13px">' + esc(a.child.name) + '</div>' +
          '<div class="small muted">' + a.days.map(function (x) { return U.cnDate(x.date) + ' ' + x.temp + '°'; }).join(' · ') + '</div></div>' +
          '<button class="btn sm" data-hv="' + a.child.id + '">看记录</button></div>';
      }).join('') : '<div class="empty-h">' +
        '<span class="es-ic"><svg class="ic"><use href="#ic-shield"/></svg></span>' +
        '<div class="es-body"><div class="es-t">这几天没有连续偏高的孩子</div>' +
        '<div class="es-d">偶尔一次 37.2° 不提醒。同一个孩子连着三个工作日都偏高，才需要盯一下。</div></div>' +
        '</div>') + '</div></section>' +
      '<section class="panel rule-card"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>怎么记</h3></div>' +
      '<div class="p-b"><ol class="rule-list">' +
      '<li><span class="rn">1</span><div><b>摸、看、问、查：</b>体温写数字，别只勾「正常」。</div></li>' +
      '<li><span class="rn">2</span><div><b>为什么写数字：</b>连着三天 37.2，数字比勾勾看得清楚。</div></li>' +
      '<li><span class="rn">3</span><div><b>异常记时间：</b>几点通知、几点接走，写下来。这是保教记录，<b>不进红花账本</b>。</div></li>' +
      '</ol></div></section>' +
      '</div></div></div>';

    bindDay('health');
    $('#hAdd').onclick = function () { healthForm(date); };
    $$('[data-he]', root).forEach(function (b) {
      b.onclick = function () {
        var r = C.find('health', b.dataset.he);
        healthForm(r.date, r);
      };
    });
    $$('[data-hd]', root).forEach(function (b) {
      b.onclick = function () { U.confirm('删除晨检记录', '删除后不可恢复。', function () { C.remove('health', b.dataset.hd); A.go('health'); }, '删除'); };
    });
    $$('[data-hv]', root).forEach(function (b) {
      b.onclick = function () { A.state.cid = b.dataset.hv; A.go('observe'); };
    });
  };

  function healthForm(date, rec) {
    /* 查重：同一个孩子同一天只留一条晨检记录（修改时排除自己）。
       孩子下拉里把这一天已记过的标出来；提交时再拦一次，避免重复写入 */
    var taken = {};
    C.list('health', function (h) { return h.date === date && (!rec || h.id !== rec.id); })
      .forEach(function (h) { taken[h.childId] = 1; });
    function dupRec(childId, d) {
      return C.list('health', function (h) {
        return h.date === d && h.childId === childId && (!rec || h.id !== rec.id);
      })[0] || null;
    }
    var saved = false;
    U.form({
      title: rec ? '修改晨检记录' : '记录晨检', icon: 'calendar',
      fields: [
        { k: 'childId', label: '孩子', type: 'select', req: true,
          options: S.activeChildren().map(function (c) {
            return { v: c.id, l: c.name + (taken[c.id] ? '（已记）' : '') };
          }), def: rec ? rec.childId : '' },
        { k: 'date', label: '日期', type: 'date', def: date, req: true },
        { k: 'temp', label: '体温（℃）', type: 'number', def: rec ? rec.temp : '36.5', req: true, help: '填实测数值，例 37.2' },
        { k: 'symptomS', label: '症状', type: 'text', def: (rec && rec.symptom || []).join('、'), ph: '例：咽红、皮疹（没有就空着）', full: true },
        { k: 'disposition', label: '处置', type: 'select', def: rec ? rec.disposition : '',
          options: ['', '全班观察，多饮水', '午检加测一次', '隔离观察', '已通知家长接回', '送保健室'] },
        { k: 'notifiedAt', label: '通知家长时间', type: 'time', def: rec ? rec.notifiedAt : '' },
        { k: 'takenAt', label: '家长接回时间', type: 'time', def: rec ? rec.takenAt : '' },
        { k: 'observer', label: '检查人', def: rec ? rec.observer : '王老师' },
        { k: 'note', label: '备注', type: 'textarea', def: rec ? rec.note : '', full: true, ph: '例：精神好，无咳嗽' }
      ],
      onSubmit: function (o) {
        if (saved) return false;   // 双击/连点保存只写一次
        // 新增：孩子+日期不能与已有记录重复；修改：只有改了孩子或日期才查重（老数据里已有重复的仍可改体温等）
        var moved = rec && (o.childId !== rec.childId || o.date !== rec.date);
        if ((!rec || moved) && dupRec(o.childId, o.date)) {
          var nm = (S.child(o.childId) || {}).name || '这个孩子';
          U.toast(nm + ' 在 ' + U.cnDate(o.date) + ' 已经记过晨检，点那条记录改就行', 'bad');
          return false;
        }
        var data = {
          childId: o.childId, date: o.date, temp: o.temp,
          symptom: o.symptomS ? o.symptomS.split(/[、,，\s]+/).filter(Boolean) : [],
          disposition: o.disposition, notifiedAt: o.notifiedAt, takenAt: o.takenAt,
          observer: o.observer, note: o.note
        };
        saved = true;
        if (rec) C.update('health', rec.id, data); else C.add('health', data);
        U.toast(rec ? '已修改' : '晨检记录已保存', 'ok');
        A.state.cdate = o.date; A.go('health');
      }
    });
  }

  /* =========================================================
     服药委托
     ========================================================= */
  A.pages.medicine = function (root) {
    var date = A.state.cdate || S.today();
    var recs = C.list('medicine', function (m) { return m.date === date; });
    var pending = C.pendingMedicine(date).length;

    root.innerHTML = head('服药委托', '家长签名 → 到园核对 → 喂药留痕 · 不给花',
      dayBar(date) + '<button class="btn primary" id="medAdd"><svg class="ic"><use href="#ic-plus"/></svg>新增委托</button>') +
      '<div class="grid2" style="grid-template-columns:1.3fr .7fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>' + U.cnDate(date) + ' 服药记录</h3>' +
      '<div class="right"><span class="chip warn">待喂 ' + pending + ' 人</span></div></div>' +
      '<div class="p-b">' + (recs.length ? recs.map(function (m) {
        var done = m.status === 'done';
        return '<div class="row" style="padding:12px 0;border-bottom:1px solid var(--line2);align-items:flex-start">' +
          '<div style="min-width:84px">' + kidSel(m.childId) + '</div>' +
          '<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:600">' + esc(m.name) + ' · ' + esc(m.dose) + ' · ' + esc(m.time) + '</div>' +
          '<div class="small muted" style="line-height:1.7">委托人 ' + esc(m.guardian || '—') + ' · ' + esc(m.sign || '未签名') +
          ' · 核对 ' + esc(m.verifyBy || '未核对') + (m.doneAt ? ' · 喂药 ' + esc(m.doneAt) : '') +
          (m.note ? '<br>备注：' + esc(m.note) : '') + '</div></div>' +
          '<div class="row tight">' +
          (m.verifyBy ? '' : '<button class="btn sm" data-mv="' + m.id + '">核对</button>') +
          (done ? '<span class="chip ok">已喂</span><button class="btn sm ghost" data-mu="' + m.id + '" title="撤销已喂"><svg class="ic"><use href="#ic-undo"/></svg>撤销</button>'
                : '<button class="btn sm primary" data-md="' + m.id + '">已喂</button>') +
          '<button class="btn sm ghost" data-mx="' + m.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div></div>';
      }).join('') : '<div class="small muted">这一天没有服药委托</div>') + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-shield"/></svg></span><h3>流程</h3></div>' +
      '<div class="p-b small muted" style="line-height:1.9">' +
      '家长写药名、剂量、时间并签名 → 到园老师核对药和姓名 → 按时间喂药并记下喂药人、时间。<br>' +
      '没有核对的委托显示为「未核对」，不能标记已喂。全部只是留痕，<b>不影响红花</b>。</div></div></div>';

    bindDay('medicine');
    $('#medAdd').onclick = function () {
      U.form({
        title: '新增服药委托', icon: 'heart',
        fields: [
          { k: 'childId', label: '孩子', type: 'select', req: true, options: S.activeChildren().map(function (c) { return { v: c.id, l: c.name }; }) },
          { k: 'date', label: '日期', type: 'date', def: date, req: true },
          { k: 'name', label: '药名', req: true, ph: '例：小儿头孢颗粒' },
          { k: 'dose', label: '剂量', req: true, ph: '例：半包' },
          { k: 'time', label: '服用时间', req: true, ph: '例：午餐后' },
          { k: 'guardian', label: '委托人', ph: '例：妈妈' },
          { k: 'sign', label: '家长签名', def: '已签名' },
          { k: 'note', label: '备注', type: 'textarea', full: true }
        ],
        onSubmit: function (o) {
          o.status = 'pending'; o.verifyBy = ''; o.verifyAt = ''; o.doneAt = '';
          C.add('medicine', o); U.toast('委托已登记', 'ok'); A.state.cdate = o.date; A.go('medicine');
        }
      });
    };
    $$('[data-mv]', root).forEach(function (b) {
      b.onclick = function () { C.update('medicine', b.dataset.mv, { verifyBy: 't1', verifyAt: S.iso() }); A.go('medicine'); };
    });
    $$('[data-md]', root).forEach(function (b) {
      b.onclick = function () { C.update('medicine', b.dataset.md, { status: 'done', doneAt: S.nowTime() }); U.toast('已记录喂药', 'ok'); A.go('medicine'); };
    });
    $$('[data-mu]', root).forEach(function (b) {
      b.onclick = function () {
        U.confirm('撤销已喂', '撤销后这条委托回到「未喂」，喂药时间会清除。', function () {
          C.update('medicine', b.dataset.mu, { status: 'pending', doneAt: null });
          U.toast('已撤销，恢复为未喂', 'ok'); A.go('medicine');
        }, '撤销');
      };
    });
    $$('[data-mx]', root).forEach(function (b) {
      b.onclick = function () { U.confirm('删除委托', '删除后不可恢复。', function () { C.remove('medicine', b.dataset.mx); A.go('medicine'); }, '删除'); };
    });
  };

  /* =========================================================
     缺勤追踪
     ========================================================= */
  A.pages.absence = function (root) {
    var date = A.state.cdate || S.today();
    var alerts = C.absenceAlerts(date);
    var recs = C.list('absence', function (a) { return a.date === date; });
    var leaveToday = S.attOf(date).filter(function (a) { return a.status === 'leave'; });

    root.innerHTML = head('缺勤追踪', '病假细分症状 · 连续缺勤和聚集性信号自动提示 · 不给花',
      dayBar(date) + '<button class="btn primary" id="abAdd"><svg class="ic"><use href="#ic-plus"/></svg>登记缺勤</button>') +
      (alerts.length ? '<div class="panel" style="margin-bottom:16px;border-color:var(--gold)">' +
        '<div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>需要跟进</h3></div><div class="p-b">' +
        alerts.map(function (a) {
          return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' +
            '<span class="chip warn">' + esc(a.kind) + '</span>' +
            '<span style="font-size:13px">' + (a.child ? esc(a.child.name) + ' 连续 ' + a.days + ' 个工作日未到' : '同班同日 ' + a.n + ' 例「' + esc(a.symptom) + '」') + '</span></div>';
        }).join('') + '</div></div>' : '') +
      '<div class="grid2" style="grid-template-columns:1fr 1fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-users"/></svg></span><h3>' + U.cnDate(date) + ' 请假孩子</h3>' +
      '<div class="right"><span class="small muted">' + leaveToday.length + ' 人</span></div></div>' +
      '<div class="p-b">' + (leaveToday.length ? leaveToday.map(function (a) {
        var c = S.child(a.childId), ab = recs.filter(function (x) { return x.childId === a.childId; })[0];
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' + av(c, 'sm') +
          '<span style="font-size:13px">' + esc(c.name) + '</span><span class="spacer"></span>' +
          '<span class="small muted">' + esc(ab ? (ABS[ab.type] || ab.type) + (ab.symptoms ? ' · ' + ab.symptoms : '') : '未填原因') + '</span></div>';
      }).join('') : '<div class="small muted">这一天没有请假</div>') + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>原因分类口径</h3></div>' +
      '<div class="p-b small muted" style="line-height:1.9">' +
      '<b>病假</b>要选症状（发热/咳嗽/呕吐腹泻/皮疹/口腔疱疹/其他），当日登记、24 小时内回访。<br>' +
      '<b>事假</b>选家庭事务/外出旅行/探亲，当日登记。<br>' +
      '<b>未说明</b>当日上午 10 点前必须核实。<br>' +
      '连续 3 个工作日未到、同班同日 3 例同症状，会出现在上方「需要跟进」。<b>缺勤不扣花，也不给花。</b></div></div></div>';

    bindDay('absence');
    $('#abAdd').onclick = function () {
      U.form({
        title: '登记缺勤', icon: 'calendar',
        fields: [
          { k: 'childId', label: '孩子', type: 'select', req: true, options: S.activeChildren().map(function (c) { return { v: c.id, l: c.name }; }) },
          { k: 'date', label: '日期', type: 'date', def: date, req: true },
          { k: 'type', label: '类别', type: 'select', def: 'sick', options: [{ v: 'sick', l: '病假' }, { v: 'personal', l: '事假' }, { v: 'unknown', l: '未说明（需核实）' }] },
          { k: 'symptoms', label: '症状', type: 'select', def: '', options: [''].concat(SYMPTOMS), full: true, help: '病假必选，便于看聚集性信号' },
          { k: 'followUp', label: '追踪时限', type: 'select', def: '24 小时内回访', options: ['24 小时内回访', '当日上午 10 点前核实', '无需回访'] },
          { k: 'contactedAt', label: '已回访时间', type: 'time', def: '' },
          { k: 'note', label: '备注', type: 'textarea', full: true }
        ],
        onSubmit: function (o) {
          if (o.type === 'sick' && !o.symptoms) { U.toast('病假要选一个症状', 'bad'); return false; }
          o.escalated = false;
          C.add('absence', o);
          S.setAtt(o.childId, o.date, { status: 'leave' });
          S.logOp('缺勤登记 · ' + ((S.child(o.childId) || {}).name || '幼儿') + ' · ' + o.date + ' · ' + o.type);
          U.toast('缺勤已登记', 'ok'); A.state.cdate = o.date; A.go('absence');
        }
      });
    };
  };

  /* =========================================================
     在园动态
     ========================================================= */
  A.pages.daily = function (root) {
    var date = A.state.cdate || S.today();
    var kids = S.activeChildren();
    var statusOf = function (cid) { return C.dailyStatusOf(cid, date) || {}; };

    /* 草稿：cid -> {meal,nap,note}，初始 = 已保存值；只有点「提交」才写回 Store */
    var draft = {};
    kids.forEach(function (c) {
      var s = statusOf(c.id);
      draft[c.id] = { meal: s.meal || '', nap: s.nap || '', note: s.note || '' };
    });
    var isDirty = function (cid) {
      var d = draft[cid], s = statusOf(cid);
      return d.meal !== (s.meal || '') || d.nap !== (s.nap || '') || d.note !== (s.note || '');
    };
    function counts() {
      var m = 0, n = 0, rec = 0;
      kids.forEach(function (c) {
        var d = draft[c.id];
        if (d.meal === 'yes') m++;
        if (d.nap === 'yes') n++;
        if (d.meal || d.nap || d.note.trim()) rec++;
      });
      return { m: m, n: n, rec: rec };
    }
    function renderCount() {
      var k = counts(), hint = $('#dyCount', root);
      if (hint) hint.textContent = kids.length + ' 人 · 已记 ' + k.rec + ' · 吃饭 ' + k.m + ' · 午睡 ' + k.n;
    }
    function renderEmpty() {
      var k = counts(), bar = $('.dy-empty', root);
      if (!bar && k.rec === 0) {
        $('.dy-status-list', root).insertAdjacentHTML('beforebegin',
          '<div class="dy-empty"><span class="dy-empty-ic"><svg class="ic"><use href="#ic-sun"/></svg></span>' +
          '<div><div class="dy-empty-t">今天还没有记录</div>' +
          '<div class="dy-empty-d">在下面给每个孩子选吃饭 / 午睡，或点「＋ 备注」写点什么。点「提交」后家长端同步可见。</div></div></div>');
      } else if (bar && k.rec > 0) bar.remove();
    }

    var k0 = counts();
    root.innerHTML = head('在园动态', '全班每人一盏 · 吃饭 / 午睡 / 备注 · 点「提交」后家长端同步看到',
      dayBar(date)) +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sun"/></svg></span><h3>' + U.cnDate(date) + ' 在园状态</h3>' +
      '<div class="right"><span class="small muted" id="dyCount">' + kids.length + ' 人 · 已记 ' + k0.rec + ' · 吃饭 ' + k0.m + ' · 午睡 ' + k0.n + '</span></div></div>' +
      '<div class="p-b">' + (k0.rec === 0 ? '<div class="dy-empty"><span class="dy-empty-ic"><svg class="ic"><use href="#ic-sun"/></svg></span>' +
        '<div><div class="dy-empty-t">今天还没有记录</div>' +
        '<div class="dy-empty-d">在下面给每个孩子选吃饭 / 午睡，或点「＋ 备注」写点什么。点「提交」后家长端同步可见。</div></div></div>' : '') +
        '<div class="dy-status-list">' + kids.map(function (c) {
          var d = draft[c.id];
          var marked = !!(d.meal || d.nap || d.note.trim());
          return '<div class="dy-status-row' + (marked ? ' marked' : ' pending') + '" data-cid="' + c.id + '">' +
            '<button type="button" class="dy-reset" title="清空这张卡（恢复空状态）" aria-label="清空 ' + esc(c.name) + ' 的卡片"><svg class="ic"><use href="#ic-refresh"/></svg></button>' +
            '<div class="dy-who">' + av(c, 'sm') + '<span class="dy-name">' + esc(c.name) + '</span>' +
              (marked ? '' : '<span class="dy-pending-tag">待记录</span>') + '</div>' +
            '<div class="dy-toggle-group" role="group" aria-label="' + esc(c.name) + ' 吃饭">' +
              '<span class="dy-lb">吃饭</span>' +
              '<button type="button" class="dy-toggle' + (d.meal === 'yes' ? ' on yes' : '') + '" data-k="meal" data-v="yes" aria-pressed="' + (d.meal === 'yes') + '">是</button>' +
              '<button type="button" class="dy-toggle' + (d.meal === 'no' ? ' on no' : '') + '" data-k="meal" data-v="no" aria-pressed="' + (d.meal === 'no') + '">否</button>' +
            '</div>' +
            '<div class="dy-toggle-group" role="group" aria-label="' + esc(c.name) + ' 午睡">' +
              '<span class="dy-lb">午睡</span>' +
              '<button type="button" class="dy-toggle' + (d.nap === 'yes' ? ' on yes' : '') + '" data-k="nap" data-v="yes" aria-pressed="' + (d.nap === 'yes') + '">是</button>' +
              '<button type="button" class="dy-toggle' + (d.nap === 'no' ? ' on no' : '') + '" data-k="nap" data-v="no" aria-pressed="' + (d.nap === 'no') + '">否</button>' +
            '</div>' +
            '<div class="dy-note-cell">' +
              (d.note.trim()
                ? '<button type="button" class="dy-note-view" title="点击编辑">' + esc(d.note) + '</button>' +
                  '<input class="dy-note" type="text" data-note="' + c.id + '" value="' + esc(d.note) + '" aria-label="' + esc(c.name) + ' 备注" maxlength="200">'
                : '<button type="button" class="dy-note-add">＋ 备注</button>' +
                  '<input class="dy-note" type="text" data-note="' + c.id + '" value="" aria-label="' + esc(c.name) + ' 备注" maxlength="200">') +
            '</div>' +
            '<button type="button" class="dy-submit" disabled>提交</button>' +
          '</div>';
        }).join('') + '</div></div></div>';

    bindDay('daily');

    /* 依据草稿重算卡片外观（marked/pending + 待记录签）+ 顶部统计 + 空状态 */
    function syncRow(row) {
      var d = draft[row.dataset.cid];
      var marked = !!(d.meal || d.nap || d.note.trim());
      row.classList.toggle('marked', marked);
      row.classList.toggle('pending', !marked);
      var tag = $('.dy-pending-tag', row);
      if (marked) { if (tag) tag.remove(); }
      else if (!tag) {
        var t = document.createElement('span');
        t.className = 'dy-pending-tag'; t.textContent = '待记录';
        $('.dy-who', row).appendChild(t);
      }
      var dirty = isDirty(row.dataset.cid);
      row.classList.toggle('dirty', dirty);
      var sub = $('.dy-submit', row);
      if (sub) { sub.disabled = !dirty; sub.textContent = dirty ? '提交' : '已提交'; }
      renderCount(); renderEmpty();
    }

    /* 备注：点击展开输入框，失焦只更新草稿（不写 Store） */
    function openNote(row) {
      var inp = $('.dy-note', row), view = $('.dy-note-view', row), add = $('.dy-note-add', row);
      if (view && inp) inp.value = view.textContent;
      if (view) view.style.display = 'none';
      if (add) add.style.display = 'none';
      if (inp) { inp.style.display = 'block'; inp.focus(); }
    }
    function closeNote(row) {
      var inp = $('.dy-note', row), cell = $('.dy-note-cell', row);
      var v = inp ? inp.value : '';
      draft[row.dataset.cid].note = v;
      if (inp) inp.style.display = 'none';
      var old = $('.dy-note-view', cell); if (old) old.remove();
      var oldAdd = $('.dy-note-add', cell); if (oldAdd) oldAdd.remove();
      var el = document.createElement('button');
      el.type = 'button';
      if (v.trim()) { el.className = 'dy-note-view'; el.textContent = v; el.title = '点击编辑'; }
      else { el.className = 'dy-note-add'; el.textContent = '＋ 备注'; }
      el.onclick = function () { openNote(row); };
      cell.insertBefore(el, inp);
      syncRow(row);
    }
    $$('.dy-note-add, .dy-note-view', root).forEach(function (b) {
      b.onclick = function () { openNote(b.closest('.dy-status-row')); };
    });
    $$('.dy-note', root).forEach(function (inp) {
      inp.onblur = function () { closeNote(inp.closest('.dy-status-row')); };
      inp.onkeydown = function (e) {
        if (e.key === 'Enter') inp.blur();
        if (e.key === 'Escape') { inp.value = draft[inp.dataset.note].note; inp.blur(); }
      };
    });

    /* 开关：只改草稿 + 本地按钮态，不写 Store */
    $$('.dy-toggle', root).forEach(function (b) {
      b.onclick = function () {
        var row = b.closest('.dy-status-row'), cid = row.dataset.cid;
        var k = b.dataset.k, v = b.dataset.v;
        draft[cid][k] = v;
        $$('[data-k="' + k + '"]', row).forEach(function (x) {
          var on = x === b;
          x.classList.toggle('on', on);
          x.classList.toggle('yes', on && v === 'yes');
          x.classList.toggle('no', on && v === 'no');
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        syncRow(row);
      };
    });

    /* 提交：把草稿写回 Store（防点错） */
    $$('.dy-submit', root).forEach(function (b) {
      b.onclick = function () {
        var row = b.closest('.dy-status-row'), cid = row.dataset.cid, d = draft[cid];
        C.setDailyStatus(cid, date, { meal: d.meal, nap: d.nap, note: d.note });
        syncRow(row);
      };
    });

    /* 重置：清空这张卡的草稿 + Store（若有），恢复空状态 */
    $$('.dy-reset', root).forEach(function (b) {
      b.onclick = function () {
        var row = b.closest('.dy-status-row'), cid = row.dataset.cid;
        draft[cid] = { meal: '', nap: '', note: '' };
        if (statusOf(cid).id) C.remove('dailystatus', statusOf(cid).id);
        $$('.dy-toggle', row).forEach(function (x) {
          x.classList.remove('on', 'yes', 'no'); x.setAttribute('aria-pressed', 'false');
        });
        var cell = $('.dy-note-cell', row), inp = $('.dy-note', row);
        if (inp) { inp.value = ''; inp.style.display = 'none'; }
        var view = $('.dy-note-view', cell); if (view) view.remove();
        var add = $('.dy-note-add', cell);
        if (!add && cell && inp) {
          add = document.createElement('button');
          add.type = 'button'; add.className = 'dy-note-add'; add.textContent = '＋ 备注';
          add.onclick = function () { openNote(row); };
          cell.insertBefore(add, inp);
        } else if (add) add.style.display = '';
        syncRow(row);
      };
    });
  };

  /* =========================================================
     观察速记（含期末评语素材）
     ========================================================= */
  A.pages.observe = function (root) {
    var cid = A.state.cid || (S.activeChildren()[0] || {}).id;
    var kid = S.child(cid);
    var list = cid ? C.observationsOf(cid) : [];
    var mat = cid ? C.commentMaterial(cid, S.db.config.term.start) : [];

    root.innerHTML = head('观察速记', '一句话 + 照片 + 标签 · 期末自动汇总成评语素材 · 不给花',
      '<span style="display:inline-flex;gap:8px;flex-wrap:nowrap">' +
      '<select class="sel" id="obKid" style="min-width:112px;max-width:132px">' + S.activeChildren().map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === cid ? ' selected' : '') + '>' + esc(c.name) + '</option>';
      }).join('') + '</select>' +
      '<button class="btn primary" id="obAdd"><svg class="ic"><use href="#ic-plus"/></svg>记一条</button></span>') +
      '<div class="grid2" style="grid-template-columns:1fr 1fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-pencil"/></svg></span><h3>' + (kid ? esc(kid.name) : '') + ' 的观察</h3>' +
      '<div class="right"><span class="small muted">' + list.length + ' 条</span></div></div>' +
      '<div class="p-b">' + (list.length ? list.map(function (r) {
        return '<div style="padding:8px 0;border-bottom:1px solid var(--line2)">' +
          '<div class="row tight"><span class="small muted">' + U.cnDate(r.date) + '</span>' +
          (r.tags || []).map(function (t) { return '<span class="chip" style="color:' + S.tagColor(t) + '">' + esc(S.tagName(t)) + '</span>'; }).join('') +
          '<span class="spacer"></span><button class="btn sm ghost" data-ox="' + r.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div>' +
          '<div style="font-size:13px;line-height:1.7;margin-top:4px">' + esc(r.text) + '</div>' +
          (r.photo && S.img(r.photo) ? '<img src="' + S.img(r.photo) + '" alt="" style="width:88px;height:88px;object-fit:cover;border-radius:8px;margin-top:8px">' : '') +
          '</div>';
      }).join('') : '<div class="small muted">还没有观察记录</div>') + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-chart"/></svg></span><h3>本学期评语素材</h3></div>' +
      '<div class="p-b">' + (mat.length ? mat.map(function (g) {
        return '<div style="padding:8px 0;border-bottom:1px solid var(--line2)">' +
          '<div class="row tight"><span class="chip" style="color:' + g.color + '">' + esc(g.name) + '</span>' +
          '<span class="small muted">' + g.items.length + ' 条</span></div>' +
          '<div class="small muted" style="line-height:1.75;margin-top:4px">' +
          esc(g.items.slice(0, 3).map(function (x) { return x.text; }).join('；')) + (g.items.length > 3 ? '…' : '') + '</div></div>';
      }).join('') : '<div class="small muted">还没有素材。加花时打标签、或写观察速记，这里会自己长出来。</div>') + '</div></div></div>';

    $('#obKid').onchange = function () { A.state.cid = this.value; A.go('observe'); };
    $('#obAdd').onclick = function () {
      var tags = S.db.tags.filter(function (t) { return S.levelOpen(t); });
      U.modal({
        title: '记一条观察', icon: 'pencil', wide: true,
        body: '<div class="fgrid">' +
          '<div class="field"><label>孩子</label><select class="sel" id="oKid">' + S.activeChildren().map(function (c) {
            return '<option value="' + c.id + '"' + (c.id === cid ? ' selected' : '') + '>' + esc(c.name) + '</option>';
          }).join('') + '</select></div>' +
          '<div class="field"><label>日期</label><input class="inp" id="oDate" type="date" value="' + S.today() + '"></div>' +
          '<div class="field" style="grid-column:1/-1"><label>看到了什么</label>' +
          '<textarea class="ta" id="oText" placeholder="例：午睡后自己叠被子，还帮旁边小朋友拉了拉被角"></textarea></div>' +
          '<div class="field" style="grid-column:1/-1"><label>维度标签（可多选）</label>' +
          '<div class="row tight" id="oTags">' + tags.map(function (t) {
            return '<button type="button" class="tagpick" data-t="' + t.id + '" style="color:' + t.color + '">' +
              '<svg class="ic"><use href="#ic-' + t.icon + '"/></svg>' + esc(t.name) + '</button>';
          }).join('') + '</div></div></div>' +
          '<div class="small muted mt12">观察不给花，别把「记录了」当成「奖励了」。</div>',
        buttons: [{ label: '取消', cls: 'ghost' }, {
          label: '保存', cls: 'primary', onClick: function (mask) {
            var text = ($('#oText', mask) || {}).value || '';
            if (!text.trim()) { U.toast('写一句看到了什么', 'bad'); return false; }
            var picks = $$('#oTags .tagpick.on', mask).map(function (b) { return b.dataset.t; });
            C.add('observations', {
              childId: $('#oKid', mask).value, date: $('#oDate', mask).value || S.today(),
              text: text.trim(), tags: picks, photo: ''
            });
            U.toast('观察已保存', 'ok');
            A.state.cid = $('#oKid', mask).value; A.go('observe');
          }
        }],
        onMount: function (mask) {
          $$('#oTags .tagpick', mask).forEach(function (b) { b.onclick = function () { b.classList.toggle('on'); }; });
        }
      });
    };
    $$('[data-ox]', root).forEach(function (b) {
      b.onclick = function () { C.remove('observations', b.dataset.ox); A.go('observe'); };
    });
  };

  /* =========================================================
     今日保育看板（教师端）
     ========================================================= */
  A.pages.careBoard = function (root) {
    var t = S.today();
    var hot = C.healthAlerts(t), med = C.pendingMedicine(t), ab = C.absenceAlerts(t),
      dy = C.dailyByDate(t);
    root.innerHTML = head('今日保育看板', U.cnDate(t) + ' ' + U.weekday(t) + ' · 晨检 / 服药 / 缺勤 / 在园动态一览', '') +
      '<div class="grid3">' +
      board('晨检异常', hot, function (r) { return kidSel(r.childId) + ' ' + esc(r.temp || '') + '° ' + esc((r.symptom || []).join('、')); }, 'warn') +
      board('待喂药', med, function (r) { return kidSel(r.childId) + ' ' + esc(r.name) + ' ' + esc(r.time); }, '') +
      board('需要跟进', ab, function (r) { return r.child ? esc(r.child.name) + ' 连续 ' + r.days + ' 天未到' : esc(r.symptom) + ' ' + r.n + ' 例'; }, 'warn') +
      board('在园动态', dy.slice(-8), function (r) { return kidSel(r.childId) + ' ' + esc((CAT[r.category] || {}).n || '') + ' ' + esc(r.value); }, '') +
      '</div>';

    function board(title, arr, fmt, cls) {
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>' + title + '</h3>' +
        '<div class="right"><span class="small muted">' + arr.length + '</span></div></div>' +
        '<div class="p-b">' + (arr.length ? arr.map(function (r) {
          return '<div class="row ' + cls + '" style="padding:8px 0;border-bottom:1px solid var(--line2);font-size:13px">' + fmt(r) + '</div>';
        }).join('') : '<div class="small muted">无</div>') + '</div></div>';
    }
  };
})();
