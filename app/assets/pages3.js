/* =========================================================
   pages3.js · 保育与安全记录（晨检 / 服药 / 缺勤 / 在园动态 / 观察 / 交接 / 代管）
   共同原则：只记录事实，不给花、不改账本。
   ========================================================= */
(function () {
  var S = Store, U = UI, A = App, C = Care, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var av = A.avatar, head = A.pageHead;

  var CAT = {
    meal: { n: '进餐', i: 'bowl' }, nap: { n: '午睡', i: 'moon' },
    mood: { n: '情绪', i: 'mood' }, activity: { n: '活动', i: 'sun' },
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

    root.innerHTML = head('晨检与体温', '体温记数值 · 异常走保健室流程，不给花',
      dayBar(date) + '<button class="btn primary" id="hAdd"><svg class="ic"><use href="#ic-plus"/></svg>记录晨检</button>') +
      '<div class="grid2" style="grid-template-columns:1.1fr .9fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>' + U.cnDate(date) + ' 晨检记录</h3>' +
      '<div class="right"><span class="small muted">' + recs.length + ' 条</span></div></div>' +
      '<div class="p-b">' + (recs.length ? '<table class="tbl"><thead><tr><th>孩子</th><th>体温</th><th>症状</th><th>处置</th><th></th></tr></thead><tbody>' +
      recs.map(function (r) {
        var hot = (parseFloat(r.temp) || 0) >= 37.2;
        return '<tr><td>' + kidSel(r.childId) + '</td>' +
          '<td><b style="color:' + (hot ? 'var(--red-d)' : 'inherit') + '">' + esc(r.temp || '—') + '</b></td>' +
          '<td class="small">' + esc((r.symptom || []).join('、') || '正常') + '</td>' +
          '<td class="small muted">' + esc(r.disposition || '—') + '</td>' +
          '<td style="text-align:right;white-space:nowrap"><button class="btn sm ghost" data-he="' + r.id + '"><svg class="ic"><use href="#ic-edit"/></svg></button> ' +
          '<button class="btn sm ghost" data-hd="' + r.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
      }).join('') + '</tbody></table>' : '<div class="small muted">这一天还没有晨检记录</div>') + '</div></div>' +

      '<div><div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>连续三天体温偏高</h3></div>' +
      '<div class="p-b">' + (alerts.length ? alerts.map(function (a) {
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' + av(a.child, 'sm') +
          '<div style="flex:1"><div style="font-size:13px">' + esc(a.child.name) + '</div>' +
          '<div class="small muted">' + a.days.map(function (x) { return U.cnDate(x.date) + ' ' + x.temp + '°'; }).join(' · ') + '</div></div>' +
          '<button class="btn sm" data-hv="' + a.child.id + '">看记录</button></div>';
      }).join('') : '<div class="empty-state">' +
        '<span class="es-ic"><svg class="ic"><use href="#ic-shield"/></svg></span>' +
        '<div class="es-t">暂无连续偏高</div>' +
        '<div class="es-d">单天偏高不计入。同一孩子连续三个工作日体温 ≥ 37.2°，才会出现在这里。</div>' +
        '</div>') + '</div></div>' +
      '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>口径</h3></div>' +
      '<div class="p-b"><ol class="rule-list">' +
      '<li><span class="rn">1</span><div><b>一摸二看三问四查</b><br>体温记实测数值，不勾「正常」。</div></li>' +
      '<li><span class="rn">2</span><div><b>为什么记数值</b><br>同一孩子连续三天 37.2，勾选看不出来，数值看得出来。</div></li>' +
      '<li><span class="rn">3</span><div><b>异常要留时间</b><br>通知家长几点、家长接回几点。保教记录，<b>不进红花账本</b>。</div></li>' +
      '</ol></div></div></div></div>';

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
    U.form({
      title: rec ? '修改晨检记录' : '记录晨检', icon: 'calendar',
      fields: [
        { k: 'childId', label: '孩子', type: 'select', req: true,
          options: S.activeChildren().map(function (c) { return { v: c.id, l: c.name }; }), def: rec ? rec.childId : '' },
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
        var data = {
          childId: o.childId, date: o.date, temp: o.temp,
          symptom: o.symptomS ? o.symptomS.split(/[、,，\s]+/).filter(Boolean) : [],
          disposition: o.disposition, notifiedAt: o.notifiedAt, takenAt: o.takenAt,
          observer: o.observer, note: o.note
        };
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
    var recs = C.dailyByDate(date);
    var kids = S.activeChildren();

    root.innerHTML = head('在园动态', '随手点选，家长端同步看到 · 不给花',
      dayBar(date) + '<button class="btn primary" id="dyAdd"><svg class="ic"><use href="#ic-plus"/></svg>记一条</button>') +
      '<div class="grid2" style="grid-template-columns:1fr 1fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sun"/></svg></span><h3>' + U.cnDate(date) + ' 记录</h3>' +
      '<div class="right"><span class="small muted">' + recs.length + ' 条</span></div></div>' +
      '<div class="p-b">' + (recs.length ? recs.map(function (r) {
        var m = CAT[r.category] || { n: r.category, i: 'info' };
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' + kidSel(r.childId) +
          '<span class="chip">' + esc(m.n) + '</span><span style="font-size:13px;flex:1">' + esc(r.value) + '</span>' +
          '<span class="small muted">' + esc((r.at || '').slice(11, 16)) + '</span>' +
          '<button class="btn sm ghost" data-dx="' + r.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div>';
      }).join('') : '<div class="small muted">这一天还没有记录</div>') + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-users"/></svg></span><h3>每个孩子今天记了什么</h3></div>' +
      '<div class="p-b">' + kids.map(function (c) {
        var own = recs.filter(function (r) { return r.childId === c.id; });
        return '<div class="row" style="padding:4px 0;border-bottom:1px solid var(--line2)">' + av(c, 'sm') +
          '<span style="font-size:13px;min-width:64px">' + esc(c.name) + '</span><span class="spacer"></span>' +
          '<span class="small muted">' + (own.length ? own.map(function (r) { return (CAT[r.category] || {}).n || r.category; }).join('、') : '—') + '</span></div>';
      }).join('') + '</div></div></div>';

    bindDay('daily');
    $('#dyAdd').onclick = function () {
      U.form({
        title: '记一条在园动态', icon: 'sun',
        fields: [
          { k: 'childId', label: '孩子', type: 'select', req: true, options: kids.map(function (c) { return { v: c.id, l: c.name }; }) },
          { k: 'category', label: '类别', type: 'select', def: 'meal', options: Object.keys(CAT).map(function (k) { return { v: k, l: CAT[k].n }; }) },
          { k: 'value', label: '内容', req: true, ph: '例：午餐吃完 / 午睡 12:30–14:00 / 情绪愉快', full: true },
          { k: 'note', label: '备注', type: 'textarea', full: true }
        ],
        onSubmit: function (o) {
          o.date = date; C.add('daily', o); U.toast('已记录，家长端可见', 'ok'); A.go('daily');
        }
      });
    };
    $$('[data-dx]', root).forEach(function (b) {
      b.onclick = function () { C.remove('daily', b.dataset.dx); A.go('daily'); };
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
     交接班
     ========================================================= */
  A.pages.handover = function (root) {
    var date = A.state.cdate || S.today();
    var recs = C.handoversOf(date);
    root.innerHTML = head('交接班', '早班交给午班 · 事项写清楚，谁接谁签字',
      dayBar(date) + '<button class="btn primary" id="hoAdd"><svg class="ic"><use href="#ic-plus"/></svg>写一条</button>') +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-edit"/></svg></span><h3>' + U.cnDate(date) + ' 交接事项</h3></div>' +
      '<div class="p-b">' + (recs.length ? recs.map(function (r) {
        return '<div class="row" style="padding:12px 0;border-bottom:1px solid var(--line2);align-items:flex-start">' +
          '<span class="chip">' + esc(r.from) + ' → ' + esc(r.to) + '</span>' +
          '<span style="font-size:13px;flex:1;line-height:1.7">' + esc(r.text) + '</span>' +
          (r.done ? '<span class="chip ok">已接</span>' : '<button class="btn sm" data-ho="' + r.id + '">标记已接</button>') +
          '<button class="btn sm ghost" data-hx="' + r.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div>';
      }).join('') : '<div class="small muted">这一天没有交接事项</div>') + '</div></div>';

    bindDay('handover');
    $('#hoAdd').onclick = function () {
      U.form({
        title: '写交接事项', icon: 'edit',
        fields: [
          { k: 'date', label: '日期', type: 'date', def: date },
          { k: 'from', label: '交班人', def: '早班' },
          { k: 'to', label: '接班人', def: '午班' },
          { k: 'text', label: '事项', type: 'textarea', req: true, full: true, ph: '例：陈奕礼午后需复测体温；王小明服药在午饭后。' }
        ],
        onSubmit: function (o) { o.done = false; C.add('handovers', o); A.go('handover'); }
      });
    };
    $$('[data-ho]', root).forEach(function (b) {
      b.onclick = function () { C.update('handovers', b.dataset.ho, { done: true }); A.go('handover'); };
    });
    $$('[data-hx]', root).forEach(function (b) {
      b.onclick = function () { C.remove('handovers', b.dataset.hx); A.go('handover'); };
    });
  };

  /* =========================================================
     危险物品代管
     ========================================================= */
  A.pages.danger = function (root) {
    var date = A.state.cdate || S.today();
    var recs = C.dangerOf(date);
    var pending = C.dangerPending();
    root.innerHTML = head('物品代管', '发现 → 代管 → 离园归还签字 · 不给花',
      dayBar(date) + '<button class="btn primary" id="dgAdd"><svg class="ic"><use href="#ic-plus"/></svg>登记物品</button>') +
      '<div class="grid2" style="grid-template-columns:1.2fr .8fr">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-shield"/></svg></span><h3>' + U.cnDate(date) + ' 代管记录</h3></div>' +
      '<div class="p-b">' + (recs.length ? recs.map(function (r) {
        return '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line2)">' + kidSel(r.childId) +
          '<span style="font-size:13px;flex:1">' + esc(r.item) + '</span>' +
          (r.returnedAt ? '<span class="chip ok">' + esc(r.returnedTo || '已归还') + ' ' + esc(r.returnedAt) + '</span>'
            : '<button class="btn sm" data-dg="' + r.id + '">归还</button>') +
          '<button class="btn sm ghost" data-dx="' + r.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div>';
      }).join('') : '<div class="small muted">这一天没有代管物品</div>') + '</div></div>' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>还没归还</h3></div>' +
      '<div class="p-b">' + (pending.length ? pending.map(function (r) {
        return '<div class="row" style="padding:4px 0;border-bottom:1px solid var(--line2)">' + kidSel(r.childId) +
          '<span class="small muted">' + esc(r.item) + '</span><span class="spacer"></span>' +
          '<span class="small muted">' + U.cnDate(r.date) + '</span></div>';
      }).join('') : '<div class="small muted">都还清了</div>') + '</div></div></div>';

    bindDay('danger');
    $('#dgAdd').onclick = function () {
      U.form({
        title: '登记代管物品', icon: 'shield',
        fields: [
          { k: 'childId', label: '孩子', type: 'select', req: true, options: S.activeChildren().map(function (c) { return { v: c.id, l: c.name }; }) },
          { k: 'date', label: '日期', type: 'date', def: date },
          { k: 'item', label: '物品', req: true, ph: '例：小珠子两颗' },
          { k: 'foundBy', label: '发现人', def: '李老师' },
          { k: 'keptBy', label: '代管人', def: '李老师' }
        ],
        onSubmit: function (o) { o.returnedAt = ''; o.returnedTo = ''; C.add('danger', o); A.go('danger'); }
      });
    };
    $$('[data-dg]', root).forEach(function (b) {
      b.onclick = function () {
        U.form({
          title: '归还物品', icon: 'check',
          fields: [
            { k: 'returnedTo', label: '归还给', type: 'select', def: '家长', options: ['家长', '孩子', '保健室'] },
            { k: 'returnedAt', label: '时间', type: 'time', def: S.nowTime() }
          ],
          onSubmit: function (o) { C.update('danger', b.dataset.dg, o); U.toast('已登记归还', 'ok'); A.go('danger'); }
        });
      };
    });
    $$('[data-dx]', root).forEach(function (b) {
      b.onclick = function () { C.remove('danger', b.dataset.dx); A.go('danger'); };
    });
  };

  /* =========================================================
     今日看板（教室端只读）
     ========================================================= */
  A.pages.careBoard = function (root) {
    var t = S.today();
    var hot = C.healthAlerts(t), med = C.pendingMedicine(t), ab = C.absenceAlerts(t),
      dy = C.dailyByDate(t), ho = C.handoversOf(t), dg = C.dangerPending();
    root.innerHTML = head('今日保育看板', U.cnDate(t) + ' ' + U.weekday(t) + ' · 只读，录入请到教师端', '') +
      '<div class="grid3">' +
      board('晨检异常', hot, function (r) { return kidSel(r.childId) + ' ' + esc(r.temp || '') + '° ' + esc((r.symptom || []).join('、')); }, 'warn') +
      board('待喂药', med, function (r) { return kidSel(r.childId) + ' ' + esc(r.name) + ' ' + esc(r.time); }, '') +
      board('需要跟进', ab, function (r) { return r.child ? esc(r.child.name) + ' 连续 ' + r.days + ' 天未到' : esc(r.symptom) + ' ' + r.n + ' 例'; }, 'warn') +
      board('在园动态', dy.slice(-8), function (r) { return kidSel(r.childId) + ' ' + esc((CAT[r.category] || {}).n || '') + ' ' + esc(r.value); }, '') +
      board('交接事项', ho, function (r) { return esc(r.from) + '→' + esc(r.to) + ' ' + esc(r.text); }, '') +
      board('未归还物品', dg, function (r) { return kidSel(r.childId) + ' ' + esc(r.item); }, '') +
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
