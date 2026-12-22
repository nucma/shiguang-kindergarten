/* =========================================================
   pages2.js · 兑换台 / 班级数据 / 孩子名册 / 设置
   ========================================================= */
(function () {
  var S = Store, U = UI, A = App, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var av = A.avatar, head = A.pageHead, gseg = A.gradeSeg, bseg = A.bindGradeSeg;
  var TYPE = {
    item: { n: '实物', c: '#8AA6BE', bg: '#EDF2F6' },
    honor: { n: '荣誉', c: '#D9A441', bg: '#FBF3E2' },
    activity: { n: '活动', c: '#8FB08F', bg: '#EDF4ED' }
  };

  /* =========================================================
     兑换台
     ========================================================= */
  A.pages.gift = function (root) {
    var kids = S.activeChildren(A.grade);
    var cur = A.state.giftKid && S.child(A.state.giftKid) ? A.state.giftKid : (kids[0] && kids[0].id);
    var c = cur ? S.child(cur) : null;
    /* 同页数据变化（切换孩子 / 加礼品 / 兑换 / 已兑现 / 撤销）只做"原地"重绘：
       保留滚动位置，并给新渲染的 .phead/.panel 标 no-anim 不重播入场动效，
       否则点「撤销」确认后整页跳回顶部 + 淡入，看起来像界面被刷新了一遍 */
    function paint() {
      var m = $('#main'), st = m ? m.scrollTop : 0;
      A.go('gift');
      if (m) m.scrollTop = st;
      $$('.phead, .panel', root).forEach(function (el) { el.classList.add('no-anim'); });
    }

    root.innerHTML = head('礼物屋', '兑换与礼品管理都在这里',
      gseg(A.grade) +
      '<select class="sel" id="gk" style="width:132px">' + kids.map(function (k) {
        return '<option value="' + k.id + '"' + (k.id === cur ? ' selected' : '') + '>' + esc(k.name) + ' · ' + S.balance(k.id) + ' 朵</option>';
      }).join('') + '</select>' +
      '<button class="btn" id="gAdd"><svg class="ic"><use href="#ic-plus"/></svg>加礼品</button>');

    if (!c) { root.innerHTML += '<div class="empty"><img class="empty-mascot" src="assets/brand/img/mascot-128.png" alt="" loading="lazy" decoding="async">先在名册里添加孩子</div>'; return; }

    var g0 = S.gradeOf(c);
    var gifts = S.db.gifts.filter(function (g) { return g.active !== false; });
    var cards = gifts.map(function (g) {
      var cost = S.costSmall(g, c);
      var bal = S.balance(c.id);
      var open = (g.grades || []).indexOf(S.curLevel()) >= 0;
      var stockOut = g.type === 'item' && g.stock <= 0;
      var weekFull = g.weeklyLimit > 0 && S.redeemCount(g.id, S.weekKey()) >= g.weeklyLimit;
      var can = open && !stockOut && !weekFull && bal >= cost;
      var pct = Math.min(100, Math.round(bal / cost * 100));
      var t = TYPE[g.type] || TYPE.item;
      var honorCut = g.type === 'honor' && g0.honorRatio < 1;
      return '<div class="gift-card' + (can ? '' : ' off') + '" data-gid="' + g.id + '">' +
        '<div class="row"><span class="ico has-pic">' +
        '<img class="gift-thumb" src="' + esc(S.giftPic(g).src) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<span class="chip" style="background:' + t.bg + ';color:' + t.c + '">' + t.n + '</span>' +
        (!open ? '<span class="chip bad">' + g0.label + '未开放</span>' : '') +
        (stockOut ? '<span class="chip bad">缺货</span>' : '') +
        (weekFull ? '<span class="chip warn">本周满</span>' : '') +
        '</div>' +
        '<div><div class="nm">' + esc(g.name) + '</div>' +
        '<div class="price"><b>' + g.costBig + '</b> 朵大红花' +
        (honorCut ? '<span class="chip warn" style="margin-left:4px">' + g0.label + '折扣</span>' : '') + '</div>' +
        '<div class="small muted">= ' + cost + ' 朵小红花' + (g.weeklyLimit ? ' · 每周 ' + g.weeklyLimit + ' 个名额' : '') +
        (g.type === 'item' ? ' · 库存 ' + g.stock + ' 份' : ' · ' + (g.stock > 0 ? '库存 ' + g.stock + ' 份' : '不限库存')) + '</div></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="small muted">' + (bal >= cost ? '可以换了' : '还差 ' + (cost - bal) + ' 朵') + '</div>' +
        '<div class="gift-ops"><button class="btn sm primary" data-go' + (can ? '' : ' disabled') + '>兑换</button>' +
        '<button class="btn sm icon-btn" data-ged="' + g.id + '" title="编辑礼品" aria-label="编辑 ' + esc(g.name) + '"><svg class="ic"><use href="#ic-edit"/></svg></button>' +
        '<button class="btn sm ghost icon-btn" data-gdel="' + g.id + '" title="删除礼品" aria-label="删除 ' + esc(g.name) + '"><svg class="ic"><use href="#ic-trash"/></svg></button></div>' +
        '</div>';
    }).join('');

    var pend = S.db.redeems.filter(function (r) { return !r.void && r.status === 'pending'; })
      .sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; });

    root.innerHTML += '<div class="panel"><div class="p-b tight row" style="gap:16px">' + av(c, 'lg') +
      '<div><div style="font-size:17px;font-weight:600">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + g0.label + ' · ' + S.balance(c.id) + ' 朵小红花 = ' + S.bigOf(c.id) + ' 朵大红花' +
      ' · 合成比 1:' + g0.mergeRatio + '</div></div>' +
      '<span class="spacer"></span>' +
      '<div class="small muted" style="text-align:right;max-width:292px;line-height:1.6">' + esc(g0.note) + '</div>' +
      '</div></div>';

    root.innerHTML += '<div class="gift-grid mt16">' + cards + '</div>';

    root.innerHTML += '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-clock"/></svg></span><h3>待兑现</h3>' +
      '<div class="right"><span class="small muted">' + pend.length + ' 条</span></div></div><div class="p-b">' +
      (pend.length ? '<div class="tl">' + pend.map(function (r) {
        var k = S.child(r.childId), g = S.gift(r.giftId);
        if (!k || !g) return '';
        return '<div class="it"><span class="tm">' + U.cnDate((r.at || '').slice(0, 10)) + '</span>' + av(k, 'sm') +
          '<span class="bd"><div class="rs"><b>' + esc(k.name) + '</b> 兑换 ' + esc(g.name) + '</div>' +
          '<div class="mt"><span class="chip">' + r.costBig + ' 大红花</span>' +
          '<span class="muted">' + r.costSmall + ' 朵小红花</span></div></span>' +
          '<button class="btn sm" data-ok="' + r.id + '">已兑现</button>' +
          '<button class="btn sm ghost" data-void="' + r.id + '">撤销</button></div>';
      }).join('') + '</div>' : '<div class="small muted">没有待兑现的</div>') +
      '</div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>定价怎么来的</h3></div>' +
      '<div class="p-b small" style="line-height:1.85">' +
      '<b>礼品用大红花定价，不直接标小花。</b>因为三班的合成比不同：' +
      '小班 5 朵小红花 = 1 朵大红花，中班 8 朵，大班 10 朵。同一个"10 朵大红花"的礼品，' +
      '小班孩子需要 50 朵小红花，大班需要 100 朵——年龄越大越难，这正好。<br><br>' +
      '<b>荣誉类（小班长、睡前监督员）不花钱但稀缺</b>，所以按 ' + Math.round(g0.honorRatio * 100) + '% 计价，' +
      '再用「每周名额」卡住——不然会出现半个班都是班长。<br><br>' +
      '<span class="muted">成本为 0 的奖励最该小心：越便宜越要靠名额管，而不是靠价格管。</span></div></div>' +
      '</div>';

    $('#gk').onchange = function () { A.state.giftKid = this.value; paint(); };
    $('#gAdd').onclick = function () { editGift(null, paint); };
    bseg(root, null, function (g) { A.grade = g; A.state.giftKid = null; paint(); });

    $$('[data-gid] [data-go]', root).forEach(function (b) {
      b.onclick = function () {
        var gid = b.closest('[data-gid]').dataset.gid;
        doRedeem(c.id, gid, paint);
      };
    });
    $$('[data-ok]', root).forEach(function (b) {
      b.onclick = function () { S.fulfillRedeem(b.dataset.ok); U.toast('已标记兑现'); paint(); };
    });
    $$('[data-ged]', root).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); editGift(S.gift(b.dataset.ged), paint); };
    });
    $$('[data-gdel]', root).forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        U.confirm('删除礼品', '已兑换的记录会保留。', function () {
          S.db.gifts = S.db.gifts.filter(function (g) { return g.id !== b.dataset.gdel; });
          S.save(); U.toast('已删除礼品'); paint();
        }, '删除');
      };
    });
    $$('[data-void]', root).forEach(function (b) {
      b.onclick = function () {
        U.confirm('撤销兑换', '撤销后红花会退回给孩子，库存也会还原。', function () {
          S.voidRedeem(b.dataset.void); U.toast('已撤销'); paint();
        }, '撤销');
      };
    });
  };

  function doRedeem(cid, gid, after) {
    var g = S.gift(gid), c = S.child(cid);
    var cost = S.costSmall(g, c);
    var bal = S.balance(cid);
    var instant = S.curGrade().instantRedeem !== false && g.fulfill === 'now';
    var t = TYPE[g.type] || TYPE.item;
    var left = Math.max(0, bal - cost);
    U.modal({
      title: '兑换礼物 · 第二步 确认', icon: 'gift', wide: true, className: 'gift-confirm-dlg',
      body: '<div class="gf-step"><span class="on">1 选礼物</span><i></i><span class="on">2 确认扣花</span><i></i><span>3 领取礼物</span></div>' +
        '<div class="gf-confirm">' +
        '<span class="gf-gift-ico has-pic"><img class="gift-thumb" src="' + esc(S.giftPic(g).src) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<div class="gf-info"><b>' + esc(g.name) + '</b>' +
        '<div class="small muted">' + esc(c.name) + ' 用 <b>' + cost + '</b> 朵小红花（' + g.costBig + ' 朵大红花）兑换</div>' +
        '<div class="gf-bal"><span>兑换前 <b>' + bal + '</b> 朵</span><span class="gf-arrow">→</span><span>兑换后 <b>' + left + '</b> 朵</span>' +
        '<span class="chip ' + (instant ? 'ok' : 'warn') + '">' + (instant ? '当场兑现' : '预约券 · 之后兑现') + '</span></div>' +
        '<div class="gf-bar"><i style="width:' + Math.min(100, Math.round(left / Math.max(1, bal) * 100)) + '%"></i></div>' +
        '</div></div>' +
        (!instant ? '<div class="small muted mt12">这是一张<b>预约券</b>：现在扣花，兑现时再在下方「待兑现」点「已兑现」。</div>'
          : '<div class="small muted mt12">确认后礼物立即兑现，并生成一张可打印的兑换券。</div>'),
      buttons: [
        { label: '再想想', cls: 'ghost' },
        {
          label: '确认兑换', cls: 'primary', onClick: function () {
            var r = S.redeem(cid, gid);
            if (!r.ok) { U.toast(r.msg, 'bad'); return false; }
            giftRedeemFx(c, g, function () {
              if (window.Theme && Theme.celebrate) Theme.celebrate({ type: 'gift' });
              U.toast('兑换成功，扣 ' + cost + ' 朵小红花' + (r.rec.instant ? '，当场兑现' : '，已记入待兑现'), 'ok');
              after && after();
              coupon(c, g, r.rec);
            });
          }
        }
      ]
    });
  }

  /** 兑换成功动效：礼盒蹦跳 + 花瓣彩纸，再弹出兑换券 */
  function giftRedeemFx(c, g, done) {
    var b = document.createElement('div');
    b.className = 'gift-fx';
    var bits = '';
    for (var i = 0; i < 20; i++) bits += '<i class="gfx-bit gfx-b' + (i % 5 + 1) + '" data-css="--x=' + ((i % 10) - 5) * 34 + 'px;--y=' + (-80 - (i % 5) * 30) + 'px;--dl=' + ((i % 4) * 0.07) + 's"></i>';
    b.innerHTML = '<div class="gift-fx-box"><div class="gfx-box"><img class="gfx-pic" src="' + esc(S.giftPic(g).src) + '" alt=""></div>' +
      '<div class="gfx-bits">' + bits + '</div>' +
      '<div class="gfx-txt">兑换成功！<small>' + esc(c.name) + ' 的 ' + esc(g.name) + '</small></div></div>';
    document.body.appendChild(b);
    Array.prototype.forEach.call(b.querySelectorAll('[data-css]'), function (el) {
      (el.getAttribute('data-css') || '').split(';').forEach(function (pair) {
        var kv = pair.split('='); if (kv.length < 2) return;
        el.style.setProperty(kv[0].trim(), kv.slice(1).join('=').trim());
      });
    });
    if (window.ClassroomMode && ClassroomMode.speak) {
      try { ClassroomMode.speak('恭喜' + c.name + '小朋友，兑换到了' + g.name + '！真棒！'); } catch (e) { }
    }
    setTimeout(function () { if (b.parentNode) b.remove(); done && done(); }, 1300);
  }

  /* 兑换券底部的大红花：直接内联路径 + 明确宽高，不靠 <use> 引 sprite / 父级 font-size：
     <use> 在打印、另存 PDF 或部分内核里会被裁掉半朵，内联后各端尺寸一致 */
  function couponFlower(size) {
    var p = (window.ICONS && window.ICONS.flowerBig) || '';
    var open = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" style="display:block;overflow:visible">';
    if (!p) return open + '<use href="#ic-redflowerBig"/></svg>';
    return open + p + '</svg>';
  }

  function coupon(c, g, rec) {
    U.modal({
      title: '兑换券', icon: 'gift',
      body: '<div class="coupon" id="cp">' +
        '<div class="small muted">' + esc(S.db.meta.school || '') + ' · ' + esc(S.db.meta.className) + '</div>' +
        '<div class="cname" style="margin-top:8px">' + esc(c.name) + '</div>' +
        '<div class="cgift">' + esc(g.name) + '</div>' +
        '<div class="small muted" style="margin-top:8px">用 ' + rec.costBig + ' 朵大红花（' + rec.costSmall + ' 朵小红花）换来的</div>' +
        '<div class="small muted">' + U.cnDate((rec.at || '').slice(0, 10)) + ' · ' + (S.db.teachers[0] || {}).name + '</div>' +
        '<div style="margin-top:14px;display:flex;justify-content:center;color:var(--red)">' + couponFlower(42) + '</div>' +
        '</div>' +
        '<div class="small muted mt12" style="text-align:center">' +
        (g.fulfill === 'later' ? '兑现后请在「待兑现」里点已兑现。' : '当场兑现。') + '</div>',
      buttons: [
        { label: '关闭', cls: 'ghost' },
        { label: '打印', cls: 'primary', onClick: function () { window.print(); } }
      ]
    });
  }

  function editGift(g, done) {
    U.form({
      title: g ? '编辑礼品' : '新增礼品', icon: 'gift', wide: true,
      values: g || { type: 'item', costBig: 3, stock: 10, weeklyLimit: 0, fulfill: 'now', pic: 'auto', grades: ['tuo', 'small', 'mid', 'big'] },
      fields: [
        { k: 'name', label: '名称', req: true, ph: '例：当小班长一天' },
        { k: 'type', label: '类型', type: 'select', options: [{ v: 'item', l: '实物（有库存）' }, { v: 'honor', l: '荣誉（成本 0）' }, { v: 'activity', l: '活动' }] },
        { k: 'costBig', label: '价格（朵大红花）', type: 'number', min: 1, req: true, help: '各班按合成比自动折算成小红花' },
        { k: 'stock', label: '库存（份）', type: 'number', help: '实物：剩余份数，0 表示缺货；荣誉/活动：填 0 表示不限量，填数字则同步扣减库存' },
        { k: 'weeklyLimit', label: '每周名额', type: 'number', help: '0 = 不限。荣誉类一定要限额' },
        { k: 'fulfill', label: '兑现方式', type: 'select', options: [{ v: 'now', l: '当场给' }, { v: 'later', l: '预约券（延后兑现）' }] },
        { k: 'pic', label: '礼物图片', type: 'giftpic', full: true, help: '礼物屋卡片上显示的插画；选「自动」会按原来的图标匹配，没有对应图时用通用礼盒' },
        { k: 'grades', label: '对哪些年级开放', type: 'grades', full: true }
      ],
      note: '荣誉类奖励成本为 0，靠「每周名额」维持稀缺性。小班荣誉折扣在设置里调，默认 6 折——小班孩子更需要实物反馈。',
      onSubmit: function (o) {
        if (g) { for (var k in o) g[k] = o[k]; }
        else { o.id = S.uid('g'); o.active = true; S.db.gifts.push(o); }
        S.save(); U.toast('已保存'); done && done();
      }
    });
  }
  A.editGift = editGift;

  /* =========================================================
     班级数据
     ========================================================= */
  A.pages.data = function (root) {
    var trend = S.weekTrend(7);
    var maxT = Math.max.apply(null, trend.map(function (t) { return t.n; }).concat([1]));
    var tags = S.classTagStat();
    var tagArr = Object.keys(tags).map(function (k) { return { k: k, n: tags[k] }; })
      .sort(function (a, b) { return b.n - a.n; });
    var maxTag = tagArr.length ? tagArr[0].n : 1;
    var zero = S.zeroAlert(3);
    var kids = S.activeChildren(A.grade);

    root.innerHTML = head('班级数据', '没有排名，只有「谁被忽略了」· ' + U.cnDate(S.today()),
      gseg(A.grade) +
      '<button class="btn ghost" id="expCsv"><svg class="ic"><use href="#ic-export"/></svg>导出 CSV</button>' +
      '<button class="btn ghost" id="expJson"><svg class="ic"><use href="#ic-save"/></svg>备份</button>');

    root.innerHTML += '<div class="grid2">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-chart"/></svg></span><h3>近 7 天发出的红花</h3></div>' +
      '<div class="p-b"><div class="bars">' + trend.map(function (t) {
        return '<div class="b"><span>' + t.n + '</span><i style="height:' + Math.max(3, t.n / maxT * 104) + 'px"></i>' +
          '<span>' + U.weekday(t.date).slice(1) + '</span></div>';
      }).join('') + '</div></div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>全班被肯定的地方</h3></div>' +
      '<div class="p-b"><div class="dist">' + (tagArr.length ? tagArr.slice(0, 9).map(function (t) {
        var tg = S.db.tags.filter(function (x) { return x.id === t.k; })[0];
        var col = tg ? tg.color : '#9A938B';
        return '<div class="d"><span style="width:76px">' + esc(S.tagName(t.k)) + '</span>' +
          '<span class="bar"><i style="width:' + Math.round(t.n / maxTag * 100) + '%;background:' + col + '"></i></span>' +
          '<span style="width:36px;text-align:right">' + t.n + '</span></div>';
      }).join('') : '<div class="small muted">还没有记录</div>') + '</div>' +
      '</div></div>' +
      '</div>' +

      '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>连续 3 天没被点名</h3>' +
      '<div class="right"><span class="small muted">' + zero.length + ' 人</span></div></div><div class="p-b">' +
      (zero.length ? '<div class="tl kw-one">' + zero.map(function (z) {
        return '<div class="it one"><span class="tm">' + (z.days == null ? '从未' : z.days + ' 天') + '</span>' + av(z.child, 'sm') +
          '<span class="nm">' + esc(z.child.name) + '</span>' +
          '<span class="chip">' + S.curGrade().label + '</span>' +
          '<span class="cnt">' + S.balance(z.child.id) + ' 朵</span>' +
          '<button class="btn sm" data-g="' + z.child.id + '">给一朵</button></div>';
      }).join('') + '</div>' : '<div class="small muted">没有，很好。</div>') +
      '</div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-users"/></svg></span><h3>明细</h3>' +
      '<div class="right"><span class="small muted">' + kids.length + ' 人</span></div></div>' +
      '<div class="p-b" style="padding:8px 8px;max-height:420px;overflow:auto">' +
      '<table class="tbl"><thead><tr><th style="width:26%">孩子</th><th class="num" style="width:10%">小红花</th><th class="num" style="width:10%">大红花</th>' +
      '<th class="num" style="width:10%">今日</th><th style="width:44%">最近一次</th></tr></thead><tbody>' +
      kids.slice().sort(function (a, b) { return S.balance(b.id) - S.balance(a.id); }).map(function (c) {
        var last = S.lastGain(c.id);
        var lastTxt = last ? U.relTime(last.at) + ' · ' + (last.reason || '') : '—';
        return '<tr data-k="' + c.id + '"><td><div class="row tight">' + av(c, 'sm') + '<span>' + esc(c.name) + '</span></div></td>' +
          '<td class="num">' + S.balance(c.id) + '</td><td class="num">' + S.bigOf(c.id) + '</td>' +
          '<td class="num">' + S.todayCount(c.id) + '</td>' +
          '<td class="small muted nowrap-cell" title="' + esc(lastTxt) + '">' + esc(lastTxt) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '</div>';

    $('#expCsv').onclick = function () {
      var rows = [['姓名', '年级', '小红花', '大红花', '今日', '最近理由']];
      S.activeChildren().forEach(function (c) {
        var last = S.lastGain(c.id);
        rows.push([c.name, S.curGrade().label, S.balance(c.id), S.bigOf(c.id),
          S.todayCount(c.id), last ? (last.reason || '') : '']);
      });
      var csv = '\ufeff' + rows.map(function (r) { return r.join(','); }).join('\r\n');
      U.download('红花明细_' + S.today() + '.csv', csv, 'text/csv;charset=utf-8');
      U.toast('已导出 CSV');
    };
    $('#expJson').onclick = function () {
      U.download('红花备份_' + S.today() + '.json', S.exportJSON());
      U.toast('已导出备份');
    };
    bseg(root, null, function (g) { A.grade = g; A.go('data'); });
    $$('[data-g]', root).forEach(function (b) {
      b.onclick = function () { A.give(b.dataset.g, 1, '表现好', [], function () { A.go('data'); }); };
    });
    $$('tr[data-k]', root).forEach(function (tr) {
      tr.onclick = function () { A.openKid(tr.dataset.k, function () { A.go('data'); }); };
    });
  };

  /* =========================================================
     孩子名册
     ========================================================= */
  A.pages.kids = function (root) {
    var kids = S.activeChildren(A.grade);
    function paint() { A.go('kids'); }

    root.innerHTML = head('孩子名册', kids.length + ' 人 · 停用的孩子保留全部历史，只是不再出现在树上',
      gseg(A.grade) +
      '<button class="btn primary" id="kAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加孩子</button>' +
      '<button class="btn ghost" id="kImportAv"><svg class="ic"><use href="#ic-camera"/></svg>导入头像文件夹</button>' +
      '<button class="btn ghost" id="kArch">停用的</button>' +
      '<input type="file" id="kAvDir" webkitdirectory directory multiple accept="image/*" hidden>');

    root.innerHTML += '<div class="panel"><div class="p-b" style="padding:8px 8px">' +
      '<table class="tbl"><thead><tr><th>孩子</th><th>年级</th><th class="num">小红花</th><th class="num">大红花</th>' +
      '<th>进度</th><th class="num">今日</th><th>签到</th><th style="width:152px"></th></tr></thead><tbody>' +
      kids.map(function (c) {
        var g = S.gradeOf(c), p = S.progressToNext(c.id);
        var a = S.attOne(c.id, S.today());
        return '<tr data-k="' + c.id + '">' +
          '<td><div class="row tight">' + av(c, 'sm') + '<span>' + esc(c.name) + '</span>' +
          (c.gender === 'b' ? '<span class="small muted">男</span>' : '<span class="small muted">女</span>') + '</div></td>' +
          '<td><span class="chip">' + g.label + '</span></td>' +
          '<td class="num">' + S.balance(c.id) + '</td><td class="num">' + p.big + '</td>' +
          '<td><div style="width:84px;height:8px;border-radius:3px;background:var(--paper2);overflow:hidden">' +
          '<i style="display:block;height:100%;width:' + p.pct + '%;background:' + c.color + '"></i></div>' +
          '<span class="small muted">' + p.have + '/' + p.need + '</span></td>' +
          '<td class="num">' + S.todayCount(c.id) + '</td>' +
          '<td>' + (a ? (a.status === 'leave' ? '<span class="chip">请假</span>' : a.status === 'late' ? '<span class="chip warn">迟到</span>' : '<span class="chip ok">在园</span>') : '<span class="muted">—</span>') + '</td>' +
          '<td><div class="row tight">' +
          '<button class="btn sm" data-give="' + c.id + '"><svg class="ic"><use href="#ic-flower"/></svg></button>' +
          '<button class="btn sm ghost" data-ed="' + c.id + '"><svg class="ic"><use href="#ic-edit"/></svg></button>' +
          '<button class="btn sm ghost" data-rm="' + c.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button>' +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div></div>';

    $('#kAdd').onclick = function () { editKid(null, paint); };
    /* 导入头像文件夹：按图片文件名匹配孩子姓名（如「张小明.jpg」「张小明_头像.png」都能匹配） */
    var kAvDir = $('#kAvDir', root);
    $('#kImportAv').onclick = function () { if (kAvDir) { kAvDir.value = ''; kAvDir.click(); } };
    if (kAvDir) kAvDir.onchange = function () {
      var files = Array.prototype.slice.call(kAvDir.files || []).filter(function (f) { return /^image\//.test(f.type || '') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name || ''); });
      if (!files.length) { U.toast('文件夹里没有找到图片', 'bad'); return; }
      var all = S.activeChildren();
      var tasks = [];
      files.forEach(function (f) {
        var base = (f.name || '').replace(/\.[^.]+$/, '').replace(/[_\-\s（(].*$/, '').trim();
        var hit = all.filter(function (c) { return c.name === base; })[0] ||
          all.filter(function (c) { return base.indexOf(c.name) >= 0; })[0] ||
          all.filter(function (c) { return (f.name || '').replace(/\.[^.]+$/, '').indexOf(c.name) >= 0; })[0];
        if (hit) tasks.push({ file: f, child: hit });
      });
      if (!tasks.length) { U.toast('图片文件名没有匹配到孩子姓名，请用「孩子姓名.jpg」命名', 'bad'); return; }
      var ok = 0, done = 0, miss = all.length - tasks.length;
      U.toast('匹配到 ' + tasks.length + ' 位小朋友，正在压缩头像…', 'ok');
      tasks.forEach(function (t) {
        var rd = new FileReader();
        rd.onload = function () {
          var img = new Image();
          img.onload = function () {
            try {
              var S0 = Math.min(img.width, img.height);
              var cv = document.createElement('canvas'); cv.width = cv.height = 256;
              cv.getContext('2d').drawImage(img, (img.width - S0) / 2, (img.height - S0) / 2, S0, S0, 0, 0, 256, 256);
              t.child.photo = cv.toDataURL('image/jpeg', 0.82); ok++;
            } catch (e) { }
            if (++done === tasks.length) {
              S.save();
              S.logOp('导入头像 · 匹配 ' + ok + ' 位幼儿');
              U.toast('已更新 ' + ok + ' 位幼儿头像' + (miss > 0 ? '，' + miss + ' 位未匹配（文件名需等于孩子姓名）' : ''), 'ok');
              paint();
            }
          };
          img.onerror = function () { if (++done === tasks.length) { S.save(); paint(); } };
          img.src = String(rd.result);
        };
        rd.onerror = function () { if (++done === tasks.length) { S.save(); paint(); } };
        rd.readAsDataURL(t.file);
      });
    };
    $('#kArch').onclick = function () {
      var off = S.db.children.filter(function (c) { return c.active === false; });
      U.modal({
        title: '已停用的孩子', icon: 'users',
        body: off.length ? '<div class="row tight">' + off.map(function (c) {
          return '<button class="btn sm" data-r="' + c.id + '">' + esc(c.name) + ' 恢复</button>';
        }).join('') + '</div>' : '<div class="small muted">没有</div>',
        buttons: [{ label: '关闭', cls: 'ghost' }],
        onMount: function (m) {
          $$('[data-r]', m).forEach(function (b) {
            b.onclick = function () { S.child(b.dataset.r).active = true; S.save(); U.close(); paint(); };
          });
        }
      });
    };
    bseg(root, null, function (g) { A.grade = g; paint(); });

    $$('tr[data-k]', root).forEach(function (tr) {
      tr.onclick = function (e) {
        if (e.target.closest('button')) return;
        A.openKid(tr.dataset.k, paint);
      };
    });
    $$('[data-give]', root).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); A.give(b.dataset.give, 1, '表现好', [], paint); };
    });
    $$('[data-ed]', root).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); editKid(S.child(b.dataset.ed), paint); };
    });
    $$('[data-rm]', root).forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var c = S.child(b.dataset.rm);
        U.confirm('停用 ' + c.name + '？', '不会被删除，' + S.balance(c.id) + ' 朵红花和全部记录都保留，只是不再出现在红花树上。',
          function () { c.active = false; S.save(); U.toast('已停用'); paint(); }, '停用');
      };
    });
  };

  function editKid(c, done) {
    var m = U.form({
      title: c ? '编辑孩子' : '添加孩子', icon: 'users',
      values: c || { grade: 'small', color: S.COLORS[Math.floor(Math.random() * S.COLORS.length)], gender: 'b' },
      fields: [
        { k: 'name', label: '姓名', req: true },
        { k: 'grade', label: '年级', type: 'select', options: [{ v: 'small', l: '小班' }, { v: 'mid', l: '中班' }, { v: 'big', l: '大班' }] },
        { k: 'gender', label: '性别', type: 'select', options: [{ v: 'b', l: '男' }, { v: 'g', l: '女' }] },
        { k: 'color', label: '花色', type: 'color', full: true, help: '红花树上这朵花的颜色' },
        { k: 'note', label: '备注', full: true, ph: '例：对花生过敏' }
      ],
      onSubmit: function (o) {
        if (c) { for (var k in o) c[k] = o[k]; }
        else {
          o.id = S.uid('c'); o.active = true; o.joinedAt = S.today(); o.photo = '';
          S.db.children.push(o);
        }
        S.save(); U.toast('已保存'); done && done();
      }
    });
    /* U.form 不支持自定义 body：表单打开后按 DOM 追加头像区（不动原有字段与提交逻辑） */
    if (c && m) {
      var grid = $('.fgrid', m);
      if (grid) {
        var box = document.createElement('div');
        box.className = 'kid-av-edit';
        box.innerHTML = '<span class="av ka-av" aria-hidden="true"></span>' +
          '<span class="ka-txt"><b>头像</b><small class="ka-hint">拍照或上传 · 人脸居中裁成方形</small></span>' +
          '<button type="button" class="btn ka-pic" data-av-pic>' +
          '<svg class="ic"><use href="#ic-camera"/></svg>拍照 / 上传</button>';
        grid.insertBefore(box, grid.firstChild);
        var avEl = $('.ka-av', box);
        function paintAv() {
          if (!avEl) return;
          avEl.textContent = '';
          if (c.color) avEl.style.background = c.color;
          var src = S.img(c.photo);
          if (src) { var im = document.createElement('img'); im.src = src; im.alt = ''; avEl.appendChild(im); }
          else avEl.textContent = (c.name || '').slice(-1);
        }
        paintAv();
        $('[data-av-pic]', box).onclick = function () {
          if (typeof A.openAvatarEditor !== 'function') { U.toast('头像编辑暂不可用', 'bad'); return; }
          A.openAvatarEditor(c.id, function () { paintAv(); done && done(); });
        };
      }
    }
  }
  A.editKid = editKid;

  /* ---------------- 孩子详情 ---------------- */
  A.openKid = function (id, after) {
    var c = S.child(id); if (!c) return;
    var g = S.gradeOf(c), p = S.progressToNext(c.id);
    var ls = S.ledgerOf(c.id).slice().sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; });
    var stat = S.tagStat(c.id);
    var arr = Object.keys(stat).map(function (k) { return { k: k, n: stat[k] }; }).sort(function (a, b) { return b.n - a.n; });
    var maxS = arr.length ? arr[0].n : 1;
    var duties = S.db.dutyLog.filter(function (d) { return d.childId === id && d.status === 'done'; });

    var R = 40, C = 2 * Math.PI * R;
    var ring = '<div class="prog-ring"><svg width="92" height="92" viewBox="0 0 92 92">' +
      '<circle cx="46" cy="46" r="' + R + '" fill="none" stroke="#EFE8DD" stroke-width="8"/>' +
      '<circle cx="46" cy="46" r="' + R + '" fill="none" stroke="' + c.color + '" stroke-width="8" stroke-linecap="round" ' +
      'stroke-dasharray="' + (C * p.pct / 100) + ' ' + C + '"/></svg>' +
      '<div class="txt"><b>' + p.have + '</b><small>/ ' + p.need + ' 朵</small></div></div>';

    var body =
      '<div class="kd-head">' + av(c, 'lg') +
      '<div style="flex:1"><div style="font-size:19px;font-weight:600">' + esc(c.name) + '</div>' +
      '<div class="small muted">' + g.label + ' · ' + (c.gender === 'b' ? '男孩' : '女孩') + ' · 共 ' + S.balance(c.id) + ' 朵小红花 = ' + p.big + ' 朵大红花</div>' +
      (c.note ? '<div class="chip warn mt8">' + esc(c.note) + '</div>' : '') + '</div>' + ring + '</div>' +

      '<div class="p-b tight small muted" style="border-top:1px solid var(--line2);border-bottom:1px solid var(--line2)">' +
      '再得 ' + (p.need - p.have) + ' 朵就能合成第 ' + (p.big + 1) + ' 朵大红花 · 今天已得 ' + S.todayCount(c.id) + ' 朵（' + g.label + '建议上限 ' + g.dailyLimit + '）</div>' +

      '<div class="grid2" style="gap:0">' +
      '<div style="padding:16px 16px;border-right:1px solid var(--line2)">' +
      '<div class="small muted" style="margin-bottom:8px">被肯定的地方</div>' +
      (arr.length ? '<div class="dist">' + arr.map(function (t) {
        return '<div class="d"><span style="width:72px">' + esc(S.tagName(t.k)) + '</span>' +
          '<span class="bar"><i style="width:' + Math.round(t.n / maxS * 100) + '%;background:' + S.tagColor(t.k) + '"></i></span>' +
          '<span style="width:28px;text-align:right">' + t.n + '</span></div>';
      }).join('') + '</div>' : '<div class="small muted">还没有</div>') +
      '<div class="small muted mt12">为班级做过：' +
      (duties.length ? duties.map(function (d) { var dd = S.duty(d.dutyId); return dd ? esc(dd.name) : ''; }).filter(Boolean).join('、') : '暂无') +
      '（共 ' + duties.length + ' 次）</div>' +
      '</div>' +
      '<div style="padding:16px 16px;max-height:300px;overflow:auto">' +
      '<div class="small muted" style="margin-bottom:8px">全部记录 · ' + ls.length + ' 条</div>' +
      '<div class="tl">' + (ls.length ? ls.slice(0, 40).map(function (l) {
        return '<div class="it' + (l.void ? ' void' : '') + '"><span class="tm">' + U.relTime(l.at) + '</span>' +
          '<span class="bd"><div class="rs">' + esc(l.reason || '表现好') + '</div>' +
          '<div class="mt">' + (l.tags || []).map(function (t) {
            return '<span class="chip" style="color:' + S.tagColor(t) + '">' + esc(S.tagName(t)) + '</span>';
          }).join('') + (l.void ? '<span class="chip bad">已撤销</span>' : '') + '</div></span>' +
          '<span class="dl" style="color:' + (l.delta < 0 ? 'var(--red-d)' : 'var(--ok)') + '">' + (l.delta > 0 ? '+' : '') + l.delta + '</span>' +
          (!l.void ? '<button class="btn sm ghost" data-v="' + l.id + '"><svg class="ic"><use href="#ic-undo"/></svg></button>' : '') +
          '</div>';
      }).join('') : '<div class="small muted">还没有记录</div>') + '</div>' +
      '</div></div>';

    U.modal({
      title: c.name, icon: 'flower', wide: true, body: body,
      buttons: [
        { label: '编辑', cls: 'ghost', keep: true, onClick: function () { U.close(); editKid(c, after || function () { }); } },
        { label: '关闭', cls: 'ghost' }
      ],
      noFocus: true,
      onMount: function (m) {
        $$('[data-v]', m).forEach(function (b) {
          b.onclick = function () {
            S.voidEntry(b.dataset.v); U.close(); U.toast('已撤销，红花已退回');
            after ? after() : A.go(A.route);
          };
        });
      }
    });
  };

  /* =========================================================
     设置
     ========================================================= */
  A.pages.setting = function (root) {
    /* 设置中心导航（v2.0.9 重排）：6 个分类按「带班 → 积分 → 保育 → 外观 → 系统 → 帮助」排列，
       每类下再按使用顺序排子项；全是独立页面的分类（保育与记录 / 帮助与关于）先显示卡片总览。 */
    var cats = [
      { k: 'class', n: '班级与成员', d: '班级名片 · 名册 · 大屏日常', ic: 'users', tabs: [
        ['class', '班级信息', '园所名片、学期年级与班级教师'],
        ['@kids', '孩子名册', '孩子资料、头像与停用管理'],
        ['@showcase', '大屏展示', '一日流程、合作目标与周计划导入'],
        ['@duty', '值日排班', '每周值日安排与人员轮换']
      ] },
      { k: 'score', n: '积分与规则', d: '红花规则 · 值日签到 · 数据', ic: 'star', tabs: [
        ['grade', '分年龄规则', '各年龄段的合成比、上限与兑现规则'],
        ['tag', '理由标签', '给小红花时可选的表扬理由'],
        ['duty', '值日项目', '值日任务清单与开放年级'],
        ['rule', '签到与值日', '签到奖励、值日确认与顺延规则'],
        ['@score', '小红花明细', '全部小红花流水与撤销记录'],
        ['@data', '班级数据', '近 7 天趋势、标签分布与关注提醒']
      ] },
      { k: 'care', n: '保育与记录', d: '晨检服药 · 缺勤 · 在园观察', ic: 'heart', tabs: [
        ['@careBoard', '保育看板', '全班健康、用药与缺勤一屏总览', 'chart'],
        ['@health', '晨检与体温', '每日晨检、体温与异常处理记录', 'heart'],
        ['@medicine', '服药委托', '家长委托、到园核对与喂药留痕', 'save'],
        ['@absence', '缺勤追踪', '病假症状细分与连续缺勤提醒', 'users'],
        ['@daily', '在园动态', '吃饭、午睡与备注，提交后家长可见', 'sun'],
        ['@observe', '观察速记', '一句话、照片与标签，汇总期末评语素材', 'edit']
      ] },
      { k: 'look', n: '外观与体验', d: '明暗主题 · 字体 · 自定义图标', ic: 'sun', tabs: [
        ['theme', '主题与外观', '明暗模式、主题风格、吉祥物与幸运元素'],
        ['font', '字体与字号', '界面字体与全站字号缩放'],
        ['icon', '自定义图标', '替换界面里显示的图标']
      ] },
      { k: 'system', n: '系统与数据', d: '启动公告 · 安全授权 · 存储备份', ic: 'shield', tabs: [
        ['launch', '启动与全屏', '开机自启、启动全屏与立即全屏'],
        ['guide', '公告与引导', '云端公告地址、自动公告与新手引导'],
        ['safe', '安全与授权', '管理密码、密保问题与教室端授权码'],
        ['store', '存储', '本地空间用量、照片保留与清理'],
        ['data', '备份与恢复', '导出备份、恢复数据与危险操作']
      ] },
      { k: 'help', n: '帮助与关于', d: '使用帮助与版本信息', ic: 'book', tabs: [
        ['@help', '使用帮助', '功能说明、常见问题与操作指引', 'book'],
        ['@about', '关于拾光', '版本信息、更新记录与操作日志', 'info']
      ] }
    ];
    function catByKey(k) {
      for (var i = 0; i < cats.length; i++) if (cats[i].k === k) return cats[i];
      return null;
    }
    function isPage(k) { return String(k || '').charAt(0) === '@'; }
    function internalOf(c) { return c.tabs.filter(function (t) { return !isPage(t[0]); }); }
    function findInternal(k) {
      if (!k || isPage(k)) return null;
      for (var i = 0; i < cats.length; i++) {
        for (var j = 0; j < cats[i].tabs.length; j++) {
          if (cats[i].tabs[j][0] === k) return { cat: cats[i], tab: cats[i].tabs[j] };
        }
      }
      return null;
    }
    function landingTab(c) {
      var ins = internalOf(c);
      if (!ins.length) return '';
      var last = (A.state.scatLast || {})[c.k];
      for (var i = 0; i < ins.length; i++) if (ins[i][0] === last) return last;
      return ins[0][0];
    }
    /* 礼品管理统一收口到「礼物屋」页（唯一入口），设置里不再重复一份礼品库 */
    var tab = A.state.stab || '';
    if (tab === 'gift' || tab === 'parent') tab = 'class';
    var hit = findInternal(tab), activeCat, activeTab;
    if (hit) { activeCat = hit.cat; activeTab = hit.tab[0]; }
    else { activeCat = catByKey(A.state.scat) || cats[0]; activeTab = landingTab(activeCat); }
    tab = activeTab;
    A.state.scat = activeCat.k;
    A.state.stab = tab;

    var catHtml = cats.map(function (c) {
      var on = c.k === activeCat.k;
      return '<button type="button" class="sh-cat' + (on ? ' on' : '') + '" data-cat="' + c.k + '" role="tab" aria-selected="' + on + '" title="' + esc(c.d) + '">' +
        '<span class="sh-cat-ic"><svg class="ic"><use href="#ic-' + c.ic + '"/></svg></span>' +
        '<span class="sh-cat-name">' + c.n + '</span></button>';
    }).join('');
    var itemHtml = activeCat.tabs.map(function (t) {
      var on = tab === t[0];
      return '<button type="button" class="sh-item' + (on ? ' on' : '') + '" data-tab="' + t[0] + '" role="tab" aria-selected="' + on + '" title="' + esc(t[2] || '') + '">' + t[1] + '</button>';
    }).join('');

    root.innerHTML = head('设置', '', '') +
      '<div class="set-hub">' +
        '<div class="sh-cats" role="tablist" aria-label="设置分类">' + catHtml + '</div>' +
        '<div class="sh-bar">' +
          '<div class="sh-desc"><svg class="ic"><use href="#ic-' + activeCat.ic + '"/></svg><span>' + esc(activeCat.d) + '</span></div>' +
          '<div class="sh-items" role="tablist" aria-label="' + esc(activeCat.n) + '">' + itemHtml + '</div>' +
        '</div>' +
      '</div>';

    var box = document.createElement('div');
    box.className = 'set-body';
    root.appendChild(box);
    var tempLogo = null;
    var tempRailLogo = null;

    $$('.sh-cat', root).forEach(function (b) {
      b.onclick = function () {
        var c = catByKey(b.dataset.cat); if (!c) return;
        A.state.scat = c.k;
        A.state.stab = landingTab(c);
        A.go('setting');
      };
    });
    $$('.sh-item', root).forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.tab;
        A.state.scat = activeCat.k;
        if (isPage(k)) {
          /* 独立页面：记住本类上次停留的设置页，返回设置中心时回到同一分类 */
          if (tab) { A.state.scatLast = A.state.scatLast || {}; A.state.scatLast[activeCat.k] = tab; }
          A.state.stab = landingTab(activeCat);
          A.go(k.slice(1)); return;
        }
        A.state.scatLast = A.state.scatLast || {};
        A.state.scatLast[activeCat.k] = k;
        A.state.stab = k; A.go('setting');
      };
    });

    function renderOverview(el) {
      el.innerHTML = '<div class="sh-cards">' + activeCat.tabs.map(function (t) {
        return '<button type="button" class="sh-card" data-go-tab="' + t[0] + '">' +
          '<span class="sh-card-ic"><svg class="ic"><use href="#ic-' + (t[3] || activeCat.ic) + '"/></svg></span>' +
          '<span class="sh-card-tx"><b>' + t[1] + '</b><span>' + esc(t[2] || '') + '</span></span>' +
          '<svg class="ic sh-card-arrow"><use href="#ic-next"/></svg></button>';
      }).join('') + '</div>';
      $$('[data-go-tab]', el).forEach(function (b) {
        b.onclick = function () {
          var k = b.dataset.goTab;
          A.state.scat = activeCat.k;
          if (isPage(k)) A.go(k.slice(1));
          else { A.state.stab = k; A.go('setting'); }
        };
      });
    }

    function render(el) {
      if (tab === 'class') el.innerHTML = tabClass();
      else if (tab === 'theme') el.innerHTML = tabTheme();
      else if (tab === 'font') el.innerHTML = tabFont();
      else if (tab === 'grade') el.innerHTML = tabGrade();
      else if (tab === 'tag') el.innerHTML = tabTag();
      else if (tab === 'duty') el.innerHTML = tabDuty();
      else if (tab === 'rule') el.innerHTML = tabRule();
      else if (tab === 'guide') el.innerHTML = tabGuide();
      else if (tab === 'launch') el.innerHTML = tabLaunch();
      else if (tab === 'safe') el.innerHTML = tabSafe();
      else if (tab === 'icon') el.innerHTML = tabIcon();
      else if (tab === 'store') el.innerHTML = tabStore();
      else el.innerHTML = tabData();
      bind(el);
    }
    if (tab) render(box); else renderOverview(box);
    function stay() {
      var main = document.getElementById('main'), sc = main ? main.scrollTop : 0;
      A.go('setting');
      var m2 = document.getElementById('main'); if (m2) m2.scrollTop = sc;
    }

    /* ---- 班级 ---- */
    function tabClass() {
      var m = S.db.meta, lv = S.curLevel();
      tempLogo = m.logo || '';
      tempRailLogo = S.db.config.kidRailLogo || 'app';
      var logoInner = tempLogo ? '<img src="' + esc(tempLogo) + '" alt="班级 logo">' : '<svg class="ic"><use href="#ic-redflowerBig"/></svg>';
      return '<div class="panel id-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-home"/></svg></span><h3>园所与班级名片</h3>' +
        '<div class="right"><button type="button" class="btn sm" id="clsSwitch" title="换一个班级（换班不迁移积分数据）">' +
        '<svg class="ic"><use href="#ic-users"/></svg>切换班级</button></div></div><div class="p-b">' +
        '<div class="id-edit-row">' +
        '<div class="id-logo-prev" id="idLogoPrev">' + logoInner + '</div>' +
        '<div class="id-logo-tip"><b>班级 Logo</b>' +
        '<div class="row mt8" style="gap:8px;flex-wrap:wrap">' +
        '<label class="btn sm" for="m_logoFile"><svg class="ic"><use href="#ic-camera"/></svg>上传 / 更换</label>' +
        '<input type="file" id="m_logoFile" accept="image/*" class="sr-file">' +
        '<button type="button" class="btn sm ghost" id="m_logoClr">清除 Logo</button></div></div></div>' +
        '<div class="field mt16"><label>侧边栏顶部 Logo</label>' +
        '<div class="row" id="railLogoPick" style="gap:8px;flex-wrap:wrap">' +
        '<button type="button" class="btn sm' + (tempRailLogo === 'app' ? ' primary' : '') + '" data-rail-logo="app">软件 Logo（默认）</button>' +
        '<button type="button" class="btn sm' + (tempRailLogo === 'class' ? ' primary' : '') + '" data-rail-logo="class">班级 Logo</button>' +
        '</div><div class="small muted mt8">默认显示拾光软件 Logo；选「班级 Logo」会使用上面的班级 Logo（未上传时自动回退软件 Logo）。</div></div>' +
        '<div class="fgrid mt16">' +
        '<div class="field"><label>园所名称</label><input class="inp" id="m_sc" value="' + esc(m.school || '') + '" placeholder="例：第三实验幼儿园"></div>' +
        '<div class="field"><label>班级名</label><input class="inp" id="m_cn" value="' + esc(m.className || '') + '" placeholder="例：太阳花班"></div>' +
        '<div class="field"><label>所在城市（用于天气）</label><div class="row" style="gap:8px">' +
          '<input class="inp" id="m_city" value="' + esc(m.city || '潍坊') + '" placeholder="例：潍坊">' +
          '<button type="button" class="btn sm ghost" id="m_geoBtn" title="用这台设备的位置校准天气（会申请一次定位权限）">定位</button>' +
          '</div></div>' +
        '<div class="field"><label>办园宗旨</label><input class="inp" id="m_motto" value="' + esc(m.motto || '') + '" placeholder="例：让每一朵小花都向阳开放"></div>' +
        '<div class="field"><label>教育理念</label><input class="inp" id="m_philo" value="' + esc(m.philosophy || '') + '" placeholder="例：在游戏中学习，在爱里成长"></div>' +
        '<div class="field"><label>班级特色 / 口号</label><input class="inp" id="m_feat" value="' + esc(m.feature || '') + '" placeholder="例：爱阅读 · 会分享 · 敢尝试"></div>' +
        '</div>' +
        '<div class="row mt12"><button class="btn primary" id="mSave"><svg class="ic"><use href="#ic-save"/></svg>保存班级名片</button></div>' +
        '</div></div>' +

        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-calendar"/></svg></span><h3>学期与本班规则</h3></div><div class="p-b">' +
        '<div class="fgrid">' +
        '<div class="field"><label>学期名</label><input class="inp" id="m_tn" value="' + esc(S.db.config.term.name) + '"></div>' +
        '<div class="field"><label>学期起始日</label><input class="inp" id="m_ts" type="date" value="' + esc(S.db.config.term.start || '') + '"></div>' +
        '</div>' +
        '<div class="row mt12">' +
        '<label class="small muted" style="min-width:64px">新学期结转</label>' +
        '<select class="sel" id="m_tc" style="width:192px">' +
        '<option value="keep"' + (S.db.config.term.carryOver !== false ? ' selected' : '') + '>保留红花，接着攒</option>' +
        '<option value="clear"' + (S.db.config.term.carryOver === false ? ' selected' : '') + '>流水留痕作废，余额归零</option>' +
        '</select><button class="btn" id="mRoll">开始新学期</button></div>' +
        '<div class="small muted mt8">「余额归零」不删除历史：旧流水整批作废并留痕，随时可查。执行前先导出备份。</div>' +
        '<div class="mt16"><label style="font-size:12px;color:var(--ink2);display:block;margin-bottom:8px">本班是哪个班</label>' +
        '<div class="row tight" id="lvPick">' + ['tuo', 'small', 'mid', 'big'].map(function (k) {
          var g = S.db.config.grades[k];
          return '<button class="btn' + (lv === k ? ' primary' : '') + '" data-lv="' + k + '">' +
            g.label + ' <span style="opacity:.7;font-size:11.5px">' + g.age + '</span></button>';
        }).join('') + '</div>' +
        '<div class="small muted mt8" id="lvNote">' + esc(S.curGrade().note) + '</div>' +
        '<div class="small mt8" style="color:var(--warn)">全系统按这个班走一套规则：合成比、每日上限、值日开放、礼品开放、荣誉折扣都会跟着变；托班 / 小班还会自动放大图标、减少文字。</div>' +
        '</div></div></div>' +
        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-users"/></svg></span><h3>班级教师</h3><div class="right"><button class="btn sm" id="tAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加教师</button></div></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>姓名</th><th>角色</th><th></th></tr></thead><tbody>' +
        S.db.teachers.map(function (t) {
          return '<tr><td>' + esc(t.name) + '</td><td class="small muted">' + esc(t.role || '') + '</td>' +
            '<td style="text-align:right"><button class="btn sm ghost" data-tdel="' + t.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 分年龄规则 ---- */
    function tabTheme() {
      var a = Theme.get(), m = S.db.meta || {};
      var modeLabels = [['light', '日间', '明亮清爽'], ['dark', '夜间', '柔和护眼'], ['auto', '跟随系统', '自动切换']];
      var mascotHtml = Theme.MASCOTS.map(function (mc) {
        var src = Theme.mascotSrc(a, mc.k);
        return '<button type="button" class="th-mascot-opt' + (a.mascot === mc.k ? ' on' : '') + '" data-mascot="' + mc.k + '">' +
          '<img src="' + esc(src) + '" alt=""><b>' + esc(mc.n) + '</b><span>' + esc(mc.d) + '</span></button>';
      }).join('');
      var zHtml = Theme.ZODIAC.map(function (z) {
        return '<button type="button" class="th-z-opt' + (a.luckyAnimal === z.k ? ' on' : '') + '" data-luckyanimal="' + z.k + '" title="' + z.word + '">' +
          '<img src="' + esc(Theme.zodiacSrc(z.k)) + '" alt=""><b>' + z.n + '</b><i>' + z.word + '</i></button>';
      }).join('');
      var symHtml = Theme.SYMBOLS.map(function (s) {
        return '<button type="button" class="th-sym-opt' + (a.luckySymbol === s.k ? ' on' : '') + '" data-symbol="' + s.k + '" title="' + s.n + '">' +
          '<svg class="ic"><use href="#ic-' + s.k + '"/></svg><span>' + s.n + '</span></button>';
      }).join('');
      var colorHtml = Theme.COLORS.map(function (c) {
        return '<button type="button" class="th-color' + (Theme.normalizeHex(a.luckyColor) === c ? ' on' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="幸运色 ' + c + '"></button>';
      }).join('');
      var presetHtml = Theme.PRESETS.map(function (p) {
        return '<button type="button" class="th-preset' + (a.preset === p.k ? ' on' : '') + '" data-preset="' + p.k + '" data-pk="' + p.k + '">' +
          '<span class="th-preset-art"><i></i><i></i><i></i></span><b>' + p.n + '</b><span>' + p.d + '</span></button>';
      }).join('');
      var zSel = '<option value="lucky">跟随幸运动物（' + Theme.zodiacInfo(a.luckyAnimal).n + '）</option>' +
        Theme.ZODIAC.map(function (z) { return '<option value="' + z.k + '"' + (a.zodiacBg === z.k ? ' selected' : '') + '>' + z.n + ' · ' + z.word + '背景</option>'; }).join('');
      return '<div class="theme-layout">' +
        '<div class="theme-controls">' +
        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sun"/></svg></span><h3>明暗模式</h3></div><div class="p-b">' +
        '<div class="th-modes">' + modeLabels.map(function (ml) {
          return '<button type="button" class="th-mode' + (a.mode === ml[0] ? ' on' : '') + '" data-mode="' + ml[0] + '"><b>' + ml[1] + '</b><span>' + ml[2] + '</span></button>';
        }).join('') + '</div></div></div>' +

        /* 玻璃：面板半透 + 背景模糊，四档，0 为关闭 */
        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sticker"/></svg></span><h3>磨砂玻璃</h3>' +
        '<div class="right"><span class="chip">' + (['关', '轻', '中', '重'][Math.max(0, Math.min(3, Theme.glass()))]) + '</span></div></div><div class="p-b">' +
        '<div class="th-modes th-glass">' + [['0', '关闭', '实心不透明'], ['1', '轻', '微微透出背景'], ['2', '中', '看得见天气'], ['3', '重', '背景完全透出']].map(function (g) {
          return '<button type="button" class="th-mode' + (Theme.glass() === +g[0] ? ' on' : '') + '" data-glass="' + g[0] + '"><b>' + g[1] + '</b><span>' + g[2] + '</span></button>';
        }).join('') + '</div></div></div>' +

        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sticker"/></svg></span><h3>主题风格</h3></div><div class="p-b">' +
        '<div class="th-presets">' + presetHtml + '</div></div></div>' +

        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-crown"/></svg></span><h3>幸运色</h3></div><div class="p-b">' +
        '<div class="th-colors">' + colorHtml + '</div>' +
        '<div class="row mt12"><label class="small muted" for="thColorCustom">自定义颜色</label>' +
        '<input type="color" id="thColorCustom" value="' + Theme.normalizeHex(a.luckyColor) + '">' +
        '<span class="small muted">当前 ' + Theme.normalizeHex(a.luckyColor) + '</span></div></div></div>' +

        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-heart"/></svg></span><h3>班级吉祥物</h3></div><div class="p-b">' +
        '<div class="th-mascots">' + mascotHtml + '</div>' +
        '<div class="th-custom-row' + (a.mascot === 'custom' ? ' on' : '') + '"><label class="btn sm" for="thMascotFile"><svg class="ic"><use href="#ic-camera"/></svg>上传自定义吉祥物</label>' +
        '<input type="file" id="thMascotFile" accept="image/*" class="sr-file">' +
        (a.mascotCustom ? '<button type="button" class="btn sm ghost" id="thMascotClr">清除自定义图片</button>' : '') +
        '</div></div></div>' +

        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-star"/></svg></span><h3>幸运动物与生肖背景</h3></div><div class="p-b">' +
        '<div class="th-zodiacs">' + zHtml + '</div>' +
        '<div class="field mt12"><label>大屏生肖动态背景</label><select class="sel" id="thZbg">' + zSel + '</select></div></div></div>' +

        '<div class="panel th-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-star"/></svg></span><h3>幸运符号与幸运词</h3></div><div class="p-b">' +
        '<div class="th-symbols">' + symHtml + '</div>' +
        '<div class="row mt12" style="align-items:flex-end"><div class="field" style="flex:1;max-width:360px"><label>幸运词 / 班级口号</label>' +
        '<input class="inp" id="thWord" maxlength="24" value="' + esc(a.luckyWord || '') + '" placeholder="例：每天进步一点点"></div>' +
        '<button type="button" class="btn primary" id="thWordSave"><svg class="ic"><use href="#ic-save"/></svg>保存幸运词</button></div>' +
        '</div></div>' +
        '<div class="row mt12"><button type="button" class="btn ghost" id="thReset"><svg class="ic"><use href="#ic-refresh"/></svg>恢复默认主题</button></div>' +
        '</div>' +

        '<aside class="theme-preview-col"><div class="th-preview" id="thPreview">' +
        '<div class="thp-sky"><span class="thp-sun"></span><span class="thp-cloud c1"></span><span class="thp-cloud c2"></span>' +
        '<span class="thp-star s1"></span><span class="thp-star s2"></span><span class="thp-star s3"></span></div>' +
        '<div class="thp-school">' + esc(m.school || '拾光幼儿园') + '</div>' +
        '<div class="thp-class">' + esc(m.className || '太阳花班') + '</div>' +
        '<div class="thp-mascot"><img src="' + esc(Theme.mascotSrc(a)) + '" alt=""></div>' +
        '<div class="thp-word"><svg class="ic"><use href="' + Theme.symbolIcon(a.luckySymbol) + '"/></svg>' + esc(a.luckyWord || '每天进步一点点') + '</div>' +
        '<div class="thp-meta"><span>' + (a.mode === 'dark' ? '夜间' : a.mode === 'auto' ? '跟随系统' : '日间') + '</span><span>' +
        (Theme.PRESETS.filter(function (p) { return p.k === a.preset; })[0] || {}).n + '</span><span>' +
        Theme.zodiacInfo(Theme.activeZodiacBg(a)).n + '年动态背景</span></div>' +
        '<div class="thp-btns"><span class="thp-btn">给小红花</span><span class="thp-btn ghost">看看礼物</span></div>' +
        '</div></aside></div>';
    }

    /* 字体：界面统一使用一套正规字族，允许教师整体切换，不再每页各写一套 */
    function tabFont() {
      var f = S.db.config.font || {};
      var cur = f.family || 'auto';
      var list = [
        ['auto', '系统默认', '跟随 Windows 的思源 / 微软雅黑，最稳'],
        ['yahei', '微软雅黑', '笔画清楚，投影和远看都稳'],
        ['source', '思源黑体', '开源正文体，字形匀称'],
        ['kai', '楷体', '带一点手写温度，适合低龄'],
        ['song', '宋体', '端正的衬线体，正式通知用']
      ];
      var scale = Number(f.scale || 1);
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-font"/></svg></span><h3>界面字体</h3></div><div class="p-b">' +
        '<div class="font-list">' + list.map(function (it) {
          return '<button type="button" class="font-item' + (cur === it[0] ? ' on' : '') + '" data-font="' + it[0] + '">' +
            '<b style="font-family:' + fontStack(it[0]) + '">' + it[1] + '</b><span>' + it[2] + '</span></button>';
        }).join('') + '</div>' +
        '<div class="row mt16 font-scale"><span class="small muted">字号缩放</span>' +
        '<input type="range" id="fontScale" min="0.9" max="1.2" step="0.05" value="' + scale + '">' +
        '<b id="fontScaleV">' + Math.round(scale * 100) + '%</b></div>' +
        '</div></div>';
    }

    function fontStack(k) {
      if (k === 'yahei') return '"Microsoft YaHei UI","Microsoft YaHei",sans-serif';
      if (k === 'source') return '"Source Han Sans SC","Noto Sans SC","Microsoft YaHei",sans-serif';
      if (k === 'kai') return '"KaiTi","STKaiti","Microsoft YaHei",serif';
      if (k === 'song') return '"SimSun","Songti SC","Microsoft YaHei",serif';
      return 'var(--font-ui)';
    }

    /* 启动与窗口：开机自启 + 启动即全屏（教室大屏习惯） */
    function tabLaunch() {
      var desktop = !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
      var bootFs = localStorage.getItem('sg_boot_fs') === '1';
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-screen"/></svg></span><h3>开机与全屏</h3></div><div class="p-b">' +
        '<div class="set-row"><div><b>开机自动启动</b><div class="small muted">开机后直接进入教室大屏，老师不用再找图标</div></div>' +
        '<label class="sw"><input type="checkbox" id="autoStart"' + (desktop ? '' : ' disabled') + '><i></i></label></div>' +
        '<div class="set-row"><div><b>启动后全屏显示</b><div class="small muted">教室大屏铺满整块屏幕，退出全屏按 F11 或点顶部按钮</div></div>' +
        '<label class="sw"><input type="checkbox" id="bootFs"' + (bootFs ? ' checked' : '') + (desktop ? '' : ' disabled') + '><i></i></label></div>' +
        (desktop ? '' : '<div class="small muted mt12">浏览器版没有开机自启与全屏权限，仅桌面安装版可用。</div>') +
        (desktop ? '<div class="row mt16"><button type="button" class="btn" id="fsNow"><svg class="ic"><use href="#ic-screen"/></svg>立即切换全屏</button></div>' : '') +
        '</div></div>';
    }

    function tabGrade() {
      var gs = S.db.config.grades;
      return '<div class="panel"><div class="p-h"><h3>三个年级各一套参数</h3></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>年级</th><th>合成比</th><th>每日上限</th><th>连点确认</th><th>当场兑现</th><th>荣誉折扣</th><th style="width:260px">这套规则的样子</th></tr></thead><tbody>' +
        ['tuo', 'small', 'mid', 'big'].map(function (k) {
          var g = gs[k];
          return '<tr><td><b>' + g.label + '</b><div class="small muted">' + g.age + '</div></td>' +
            '<td><input class="inp" data-gr="' + k + ':mergeRatio" type="number" value="' + g.mergeRatio + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td><input class="inp" data-gr="' + k + ':dailyLimit" type="number" value="' + g.dailyLimit + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td><label class="sw"><input type="checkbox" data-gr="' + k + ':tapConfirm"' + (g.tapConfirm ? ' checked' : '') + '><i></i></label></td>' +
            '<td><label class="sw"><input type="checkbox" data-gr="' + k + ':instantRedeem"' + (g.instantRedeem ? ' checked' : '') + '><i></i></label></td>' +
            '<td><input class="inp" data-gr="' + k + ':honorRatio" type="number" step="0.1" min="0.1" max="2" value="' + g.honorRatio + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td class="small muted wrap-cell">' + esc(g.note) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="row mt12"><button class="btn primary" id="gSave">保存</button></div>' +
        '</div></div>';
    }

    /* ---- 理由标签 ---- */
    function tabTag() {
      return '<div class="panel"><div class="p-h"><h3>理由标签</h3>' +
        '<div class="right"><button class="btn sm" id="tgAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加</button></div></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>名称</th><th>图标</th><th>颜色</th><th>适用年级</th><th></th></tr></thead><tbody>' +
        S.db.tags.map(function (t) {
          return '<tr><td><b>' + esc(t.name) + '</b></td>' +
            '<td><span style="color:' + t.color + ';font-size:17px"><svg class="ic"><use href="#ic-' + t.icon + '"/></svg></span></td>' +
            '<td><span class="chip" style="background:' + t.color + '22;color:' + t.color + '">' + t.color + '</span></td>' +
            '<td class="small muted">' + (t.grades || []).map(function (g) { return S.curGrade().label; }).join(' ') + '</td>' +
            '<td style="text-align:right;white-space:nowrap">' +
            '<button class="btn sm ghost" data-ted="' + t.id + '"><svg class="ic"><use href="#ic-edit"/></svg></button> ' +
            '<button class="btn sm ghost" data-tdel="' + t.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 值日项目 ---- */
    function tabDuty() {
      return '<div class="panel"><div class="p-h"><h3>值日项目</h3>' +
        '<div class="right"><button class="btn sm" id="dtAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加</button></div></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>顺序</th><th>项目</th><th>做什么</th><th>图标</th><th>开放年级</th><th></th></tr></thead><tbody>' +
        S.db.duties.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (d) {
          return '<tr><td>' + (d.order || '') + '</td><td><b>' + esc(d.name) + '</b></td>' +
            '<td class="small muted">' + esc(d.desc || '') + '</td>' +
            '<td><span style="font-size:17px;color:var(--warn)"><svg class="ic"><use href="#ic-' + d.icon + '"/></svg></span></td>' +
            '<td class="small">' + (d.grades || []).map(function (g) { return '<span class="chip">' + S.curGrade().label + '</span>'; }).join(' ') + '</td>' +
            '<td style="text-align:right;white-space:nowrap">' +
            '<button class="btn sm ghost" data-ded="' + d.id + '"><svg class="ic"><use href="#ic-edit"/></svg></button> ' +
            '<button class="btn sm ghost" data-ddel="' + d.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 礼品库 ---- */
    function tabGift() {
      return '<div class="panel"><div class="p-h"><h3>礼品与奖励</h3>' +
        '<div class="right"><button class="btn sm" id="gfAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加</button></div></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>名称</th><th>类型</th><th>价格</th><th>库存</th><th>周名额</th><th>兑现</th><th>年级</th><th></th></tr></thead><tbody>' +
        S.db.gifts.map(function (g) {
          var t = TYPE[g.type] || TYPE.item;
          return '<tr><td><b>' + esc(g.name) + '</b></td>' +
            '<td><span class="chip" style="background:' + t.bg + ';color:' + t.c + '">' + t.n + '</span></td>' +
            '<td class="num">' + g.costBig + ' 大红花</td>' +
            '<td class="num">' + (g.type === 'item' ? g.stock : '—') + '</td>' +
            '<td class="num">' + (g.weeklyLimit || '—') + '</td>' +
            '<td class="small muted">' + (g.fulfill === 'now' ? '当场' : '预约') + '</td>' +
            '<td class="small muted">' + (g.grades || []).map(function (x) { return S.db.config.grades[x].label; }).join(' ') + '</td>' +
            '<td style="text-align:right;white-space:nowrap">' +
            '<button class="btn sm ghost" data-ged="' + g.id + '"><svg class="ic"><use href="#ic-edit"/></svg></button> ' +
            '<button class="btn sm ghost" data-gdel="' + g.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 签到与值日规则 ---- */
    function tabRule() {
      var a = S.db.config.attendance, d = S.db.config.duty, sf = S.db.config.safety;
      return '<div class="grid2">' +
        '<div class="panel"><div class="p-h"><h3>签到</h3></div><div class="p-b">' +
        '<div class="fgrid">' +
        '<div class="field"><label>' + '早到截止时间' + '</label><input class="inp" id="a_eb" value="' + a.earlyBefore + '"></div>' +
        '<div class="field"><label>早到奖励（朵）</label><input class="inp" id="a_ep" type="number" value="' + a.earlyPoints + '"></div>' +
        '<div class="field"><label>一周全勤奖励（朵）</label><input class="inp" id="a_wb" type="number" value="' + a.weekBonus + '"></div>' +
        '</div>' +
        '<div class="mt16"><label style="font-size:12px;color:var(--ink2);display:block;margin-bottom:8px">连续到园奖励</label>' +
        '<div class="fgrid">' +
        '<div class="field"><label>连续 5 天（朵）</label><input class="inp" id="a_s5" type="number" value="' + ((a.streak || {})['5'] || 0) + '"></div>' +
        '<div class="field"><label>连续 10 天（朵）</label><input class="inp" id="a_s10" type="number" value="' + ((a.streak || {})['10'] || 0) + '"></div>' +
        '<div class="field"><label>连续 20 天（朵）</label><input class="inp" id="a_s20" type="number" value="' + ((a.streak || {})['20'] || 0) + '"></div>' +
        '</div>' +
        '</div>' +
        '<div class="mt12"><label class="sw"><input type="checkbox" id="a_ln"' + (a.lateNoPunish ? ' checked' : '') + '><i></i><span>迟到与请假不扣花</span></label></div>' +
        '<div class="row mt12"><button class="btn primary" id="aSave">保存</button></div>' +
        '</div></div>' +
        '<div class="panel"><div class="p-h"><h3>值日与操作</h3></div><div class="p-b">' +
        '<div class="fgrid">' +
        '<div class="field"><label>每项确认（朵）</label><input class="inp" id="d_pt" type="number" value="' + d.perTask + '"></div>' +
        '<div class="field"><label>全部完成再加（朵）</label><input class="inp" id="d_ab" type="number" value="' + d.allDoneBonus + '"></div>' +
        '<div class="field"><label>连点确认窗口（秒）</label><input class="inp" id="s_tw" type="number" value="' + sf.tapWindowSec + '"></div>' +
        '</div>' +
        '<div class="mt12"><label class="sw"><input type="checkbox" id="d_ar"' + (d.autoRoll ? ' checked' : '') + '><i></i><span>请假的孩子值日自动顺延</span></label></div>' +
        '<div class="row mt12"><button class="btn primary" id="dSave">保存</button></div>' +
        '</div></div></div>';
    }

    /* ---- 安全与设备 ---- */
    function tabSafe() {
      var devs = S.db.auth.devices || [];
      var sec = S.getSecurity ? S.getSecurity() : { question: '', hasAnswer: false };
      var pinOn = !!(S.pinEnabled && S.pinEnabled());
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-shield"/></svg></span><h3>管理密码</h3>' +
        '<div class="right"><span class="chip">' + (pinOn ? (S.pinNeedInit && S.pinNeedInit() ? '已启用 · 还没设置' : '已启用 · 密码保护中') : '当前未启用') + '</span></div></div>' +
        '<div class="p-b"><div class="safe-gate-row"><div><b>进入后台需要密码</b>' +
        '<div class="small muted">默认不启用。勾选后，从教室大屏或标题栏进入后台时都要先验证管理密码。</div></div>' +
        '<label class="sw sw-line"><input type="checkbox" id="pEnable"' + (pinOn ? ' checked' : '') + '><i></i><span>' +
        (pinOn ? '已开启' : '未开启') + '</span></label></div>' +
        '<div class="safe-note mt12"><svg class="ic"><use href="#ic-info"/></svg>' +
        '应急密码 <b>112233</b> 可在忘记密码时用于重置。' +
        (!pinOn ? '<br>密码验证当前关闭；下面的密码与密保设置会保留，重新勾选即可恢复。'
          : (S.pinNeedInit && S.pinNeedInit() ? '<br><b style="color:var(--warn)">已启用密码保护，但还没自定义管理密码；下次进入后台会先要求设置。</b>' : '')) + '</div>' +
        '<div class="fgrid mt16">' +
        '<div class="field"><label>现在的密码</label><input class="inp" id="p_old" type="password" inputmode="numeric" maxlength="12" autocomplete="off"></div>' +
        '<div class="field"><label>新密码（4–12 位数字）</label><input class="inp" id="p_new" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></div>' +
        '<div class="field"><label>再输一次新密码</label><input class="inp" id="p_new2" type="password" inputmode="numeric" maxlength="12" autocomplete="new-password"></div>' +
        '</div>' +
        '<div class="row mt12"><button class="btn primary" id="pSave"><svg class="ic"><use href="#ic-save"/></svg>修改管理密码</button></div>' +
        '</div></div>' +

        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-key"/></svg></span><h3>密保问题</h3>' +
        '<div class="right"><span class="small muted">' + (sec.hasAnswer ? '已设置：' + esc(sec.question) : '未设置 · 强烈建议设置') + '</span></div></div>' +
        '<div class="p-b">' +
        '<div class="fgrid mt12">' +
        '<div class="field"><label>密保问题</label><input class="inp" id="p_q" maxlength="40" value="' + esc(sec.question || '') + '" placeholder="例：我最喜欢的小动物是什么？"></div>' +
        '<div class="field"><label>密保答案</label><input class="inp" id="p_a" autocomplete="off" placeholder="' + (sec.hasAnswer ? '留空则保持原答案不变' : '填写答案') + '"></div>' +
        '</div>' +
        '<div class="row mt12"><button class="btn primary" id="pSecSave"><svg class="ic"><use href="#ic-save"/></svg>保存密保问题</button></div>' +
        '</div></div>' +

        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-screen"/></svg></span><h3>教室端授权码</h3></div><div class="p-b">' +
        '<div class="row" style="gap:24px">' +
        '<div><div class="small muted">当日码 · 仅今天有效</div>' +
        '<div class="codebox" id="codeDay">' + S.deviceCode(0) + '</div></div>' +
        '<div><div class="small muted">长期码 · 随时可用</div>' +
        '<div class="codebox" id="codeLong">' + S.deviceCode(null) + '</div></div>' +
        '</div>' +
        '<div class="mt16"><div class="small muted" style="margin-bottom:8px">已授权的设备</div>' +
        (devs.length ? '<table class="tbl"><thead><tr><th>名称</th><th>类型</th><th>授权时间</th><th>到期</th><th></th></tr></thead><tbody>' +
          devs.map(function (d) {
            return '<tr><td>' + esc(d.name) + '</td><td class="small muted">' + (d.kind === 'long' ? '长期码' : '当日码') + '</td>' +
              '<td class="small muted">' + U.cnDate((d.boundAt || '').slice(0, 10)) + '</td>' +
              '<td class="small muted">' + (d.expire ? U.cnDate(d.expire) : '长期') + '</td>' +
              '<td style="text-align:right"><button class="btn sm ghost" data-undev="' + d.id + '">解除</button></td></tr>';
          }).join('') + '</tbody></table>' : '<div class="small muted">还没有设备授权过</div>') +
        '</div></div></div>';
    }

    /* ---- 家长口令 ---- */
    function tabParent() {
      var kids = S.activeChildren();
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-parent"/></svg></span><h3>家长口令</h3>' +
        '<div class="right"><button class="btn sm ghost" id="ptPrint"><svg class="ic"><use href="#ic-print"/></svg>打印家长卡</button></div></div>' +
        '<div class="p-b small muted" style="padding-bottom:0">' +
        '每个孩子一个 6 位口令。家长在家长端输入后，<b>只能看到自己的孩子</b>：没有排名、没有别人、不显示班级任何他人的信息。' +
        '口令随时可换，换掉后旧的立即失效。</div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>孩子</th><th>口令</th><th style="width:192px"></th></tr></thead><tbody>' +
        kids.map(function (c) {
          return '<tr><td><div class="row tight">' + av(c, 'sm') + '<span>' + esc(c.name) + '</span></div></td>' +
            '<td><span class="codebox sm">' + esc(c.parentCode || '——') + '</span></td>' +
            '<td style="text-align:right;white-space:nowrap">' +
            '<button class="btn sm ghost" data-pcr="' + c.id + '">换一个</button> ' +
            '<button class="btn sm ghost" data-pcc="' + c.id + '">复制</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 图标与背景 ---- */
    function tabIcon() {
      /* 红花树已两端移除：原「红花树背景」上传设置同步下架（树背景不再有承载页面）。 */
      var custom = (S.db.ui && S.db.ui.icons) || {};
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sticker"/></svg></span><h3>图标</h3></div>' +
        '<div class="p-b"><div class="icongrid">' + U.ICON_NAMES.map(function (n) {
          return '<div class="icocell' + (custom[n] ? ' custom' : '') + '" data-ic="' + n + '">' +
            '<span class="ic" style="font-size:21px;color:var(--ink2)"><svg><use href="#ic-' + n + '"/></svg></span>' +
            '<span class="small muted">' + n + '</span></div>';
        }).join('') + '</div></div></div>';
    }

    /* ---- 存储 ---- */
    function fmtKB(n) {
      // localStorage 按 UTF-16 计，1 字符 ≈ 2 字节
      var b = n * 2;
      if (b > 1048576) return (b / 1048576).toFixed(2) + ' MB';
      return Math.round(b / 1024) + ' KB';
    }
    function tabStore() {
      var u = S.usage();
      var st = S.db.config.storage || {};
      var pct = Math.round(u.pct);
      var col = pct > 85 ? 'var(--warn,#C9502F)' : (pct > 60 ? 'var(--gold,#C98A3E)' : 'var(--ok,#5E9464)');
      var days = S.keepDays();
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-save"/></svg></span><h3>存储用量</h3></div>' +
        '<div class="p-b">' +
        '<div class="row" style="justify-content:space-between;align-items:baseline">' +
        '<span style="font-family:var(--title);font-size:26px">' + fmtKB(u.total) + '</span>' +
        '<span class="small muted">上限约 5 MB · 已用 ' + pct + '%</span></div>' +
        '<div style="height:8px;border-radius:6px;background:var(--paper2);overflow:hidden;margin:12px 0 8px">' +
        '<div style="height:100%;width:' + pct + '%;background:' + col + ';border-radius:6px;transition:width .4s"></div></div>' +
        '<div class="small muted" style="line-height:1.9">' +
        '记账与名册 <b>' + fmtKB(u.main) + '</b>　照片与背景 <b>' + fmtKB(u.media) + '</b>（' + u.count + ' 张）' +
        '</div>' +
        (pct > 70 ? '<div class="warn mt12" style="background:var(--gold-soft,#F6EEDC);border-color:#E3C27E">' +
          '空间吃紧。建议先「导出备份」，再清理照片。</div>' : '') +
        '</div></div>' +

        '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-camera"/></svg></span><h3>照片保留策略</h3></div>' +
        '<div class="p-b">' +
        '<div class="field"><label>签到照片保留天数（0 = 不保存照片，只记时间与方式）</label>' +
        '<input class="inp" id="st_days" type="number" min="0" max="30" value="' + days + '"></div>' +
        '<div class="row mt12"><button class="btn primary" id="st_save">保存</button>' +
        '<button class="btn" id="st_prune">立即清理过期照片</button></div>' +
        '</div></div>' +

        '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-trash"/></svg></span><h3>清理</h3></div>' +
        '<div class="p-b">' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<button class="btn" id="st_cp"><svg class="ic"><use href="#ic-camera"/></svg>删掉全部签到照片</button>' +
        '<button class="btn" id="st_ca"><svg class="ic"><use href="#ic-trash"/></svg>删掉全部照片（含头像/背景）</button>' +
        '</div>' +
        '</div></div>';
    }

    /* ---- 备份 ---- */
    function tabData() {
      var n = {
        c: S.db.children.length, l: S.db.ledger.length, a: S.db.attendance.length,
        d: S.db.dutyLog.length, r: S.db.redeems.length
      };
      var m = S.db.meta || {};
      return '<div class="backup-layout">' +
        '<div class="panel backup-hero"><div class="p-h"><span class="ic"><svg><use href="#ic-export"/></svg></span><h3>班级数据总览</h3>' +
        '<div class="right"><span class="chip">' + esc(m.school || '拾光') + ' · ' + esc(m.className || '班级') + '</span></div></div>' +
        '<div class="p-b"><div class="row">' +
        '<span class="chip">孩子 ' + n.c + '</span><span class="chip">流水 ' + n.l + '</span>' +
        '<span class="chip">签到 ' + n.a + '</span><span class="chip">值日 ' + n.d + '</span>' +
        '<span class="chip">兑换 ' + n.r + '</span></div></div></div>' +

        '<div class="backup-grid">' +
        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-export"/></svg></span><h3>导出数据</h3></div><div class="p-b">' +
        '<div class="bk-item bk-main"><div><b>完整数据包（推荐）</b><span>可在另一台电脑完整恢复。</span></div>' +
        '<button class="btn primary" id="bExp"><svg class="ic"><use href="#ic-export"/></svg>导出 .json</button></div>' +
        '<div class="bk-item"><div><b>幼儿名册</b><span>可用 Excel 打开。</span></div>' +
        '<button class="btn" id="bExpKids"><svg class="ic"><use href="#ic-export"/></svg>导出 .csv</button></div>' +
        '<div class="bk-item"><div><b>小红花流水</b><span>可用 Excel 打开。</span></div>' +
        '<button class="btn" id="bExpLedger"><svg class="ic"><use href="#ic-export"/></svg>导出 .csv</button></div>' +
        '</div></div>' +

        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-import"/></svg></span><h3>恢复数据</h3></div><div class="p-b">' +
        '<div class="bk-item bk-main"><div><b>从数据包恢复</b><span>选择旧电脑导出的 .json 文件，确认后覆盖当前数据。</span></div>' +
        '<button class="btn primary" id="bImp"><svg class="ic"><use href="#ic-import"/></svg>选择备份文件</button></div>' +
        '</div></div>' +

        '<div class="panel bk-danger"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>危险操作</h3></div>' +
        '<div class="p-b"><div class="row">' +
        '<button class="btn ghost" id="bSeed">重置为示例数据</button>' +
        '<button class="btn danger" id="bClr">清空全部数据</button>' +
        '</div></div></div></div>';
    }

    /* ---- 绑定（周计划导入已归到「班级与成员 › 大屏展示」页） ---- */

    /* ---- 公告与引导 ---- */
    function tabGuide() {
      var G = window.Guide;
      var g = G && G.cfg ? G.cfg() : { announceUrl: '', autoAnnounce: true, autoTour: true };
      var cache = null;
      try { cache = JSON.parse(localStorage.getItem('sg_ann_cache') || 'null'); } catch (e) { }
      var last = cache && cache._at ? new Date(cache._at) : null;
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>云端公告</h3>' +
        '<div class="right"><button class="btn sm" id="gAnnNow">立即打开</button></div></div><div class="p-b">' +
        '<div class="field"><label>公告 JSON 地址</label>' +
        '<input class="inp" id="gAnnUrl" value="' + esc(g.announceUrl || '') + '" placeholder="https://…/announce.json">' +
        '<div class="small muted" style="margin-top:4px">指向一个静态 JSON，改完云端文件后软件每分钟检查一次，有变化会立即弹出。留空则只显示内置公告。</div></div>' +
        '<label class="row mt12" style="gap:8px;align-items:center;cursor:pointer">' +
        '<input type="checkbox" id="gAutoAnn"' + (g.autoAnnounce !== false ? ' checked' : '') + '> 启动时自动弹新公告</label>' +
        '<label class="row mt8" style="gap:8px;align-items:center;cursor:pointer">' +
        '<input type="checkbox" id="gAutoTour"' + (g.autoTour !== false ? ' checked' : '') + '> 第一次使用时自动播放引导</label>' +
        '<div class="small muted mt8">上次拉取：' + (last ? esc(last.toLocaleString()) : '还没拉取过') +
        '；当前版本 ' + esc(cache && cache.version ? cache.version : '—') + '；共 ' + esc(String(cache && cache.items ? cache.items.length : 0)) + ' 条</div>' +
        '<div class="row mt16"><button class="btn primary" id="gSave"><svg class="ic"><use href="#ic-save"/></svg>保存设置</button>' +
        '<button class="btn" id="gTourNow"><svg class="ic"><use href="#ic-play"/></svg>立即播放引导</button>' +
        '<button class="btn ghost" id="gTourReset"><svg class="ic"><use href="#ic-refresh"/></svg>重置引导记录</button></div>' +
        '</div></div>' +
        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-book"/></svg></span><h3>公告 JSON 格式</h3></div><div class="p-b">' +
        '<pre class="help-code">{\n  "version": "2026-12-20-1",\n  "items": [\n    { "id": "a1", "title": "本周运动会", "body": "周五上午 9:00 开始，请穿运动鞋。", "date": "2026-12-20", "tag": "通知" }\n  ]\n}</pre>' +
        '<div class="small muted mt8">id 唯一即可；老师看过一次就记下来，再次打开不会重复弹。version 变了会重新检查内容。</div>' +
        '</div></div>';
    }

    function bindGuide(el) {
      var q = function (s) { return $(s, el); };
      if (q('#gSave')) q('#gSave').onclick = function () {
        var G = window.Guide;
        if (!G) { U.toast('公告模块没加载', 'bad'); return; }
        var g = G.cfg();
        g.announceUrl = (q('#gAnnUrl').value || '').trim();
        g.autoAnnounce = !!q('#gAutoAnn').checked;
        g.autoTour = !!q('#gAutoTour').checked;
        S.save();
        U.toast('已保存', 'good');
        if (G.loadAnnounce) G.loadAnnounce(true);
      };
      if (q('#gAnnNow')) q('#gAnnNow').onclick = function () {
        var G = window.Guide;
        if (G) G.loadAnnounce(true).then(function (d) { G.openAnnounce(d); });
      };
      if (q('#gTourNow')) q('#gTourNow').onclick = function () {
        if (window.Guide) { A.go('overview'); setTimeout(function () { Guide.startTour(null, true); }, 500); }
      };
      if (q('#gTourReset')) q('#gTourReset').onclick = function () {
        if (window.Guide && Guide.resetTour) { Guide.resetTour(); U.toast('已重置，下次启动会重新引导', 'good'); }
      };
    }

    function bind(el) {
      var q = function (s) { return $(s, el); };
      bindGuide(el);      /* 换班：走 roles.js 的选班页（与教室大屏同一套流程），选完回后台刷新 */
      if (q('#clsSwitch')) q('#clsSwitch').onclick = function () {
        if (window.Roles && Roles.classPick) {
          Roles.classPick(function () { A.go('setting'); });
        } else U.toast('请先从教室大屏进入后再换班', 'bad');
      };
      if (q('#mSave')) q('#mSave').onclick = function () {
        S.db.meta.className = q('#m_cn').value.trim() || '班级';
        S.db.meta.school = q('#m_sc').value.trim();
        S.db.meta.city = q('#m_city') ? q('#m_city').value.trim() : (S.db.meta.city || '潍坊');
        S.db.meta.motto = q('#m_motto') ? q('#m_motto').value.trim() : '';
        S.db.meta.philosophy = q('#m_philo') ? q('#m_philo').value.trim() : '';
        S.db.meta.feature = q('#m_feat') ? q('#m_feat').value.trim() : '';
        if (tempLogo != null) S.db.meta.logo = tempLogo;
        S.db.config.kidRailLogo = tempRailLogo || S.db.config.kidRailLogo || 'app';
        S.db.config.term.name = q('#m_tn').value.trim();
        S.db.config.term.start = q('#m_ts').value || S.today();
        S.db.config.term.carryOver = q('#m_tc').value !== 'clear';
        var r = S.save();
        if (r && r.ok === false) { U.toast('保存失败：本地空间不足，请先清理照片', 'bad'); return; }
        if (window.Theme) Theme.apply();
        if (window.Ambient && Ambient.refresh) Ambient.refresh();
        if (window.SG && SG.kidRail && SG.kidRail.refreshLogo) SG.kidRail.refreshLogo();
        A.go('setting');
      };
      $$('[data-rail-logo]', el).forEach(function (b) {
        b.onclick = function () {
          tempRailLogo = b.dataset.railLogo === 'class' ? 'class' : 'app';
          $$('[data-rail-logo]', el).forEach(function (x) { x.classList.toggle('primary', x === b); });
        };
      });
      if (q('#m_logoFile')) {
        q('#m_logoFile').onchange = function () {
          var f = this.files && this.files[0]; if (!f) return;
          Theme.imageFileToDataURL(f, function (err, url) {
            if (err) { U.toast('图片读取失败：' + (err.message || ''), 'bad'); return; }
            tempLogo = url;
            q('#idLogoPrev').innerHTML = '<img src="' + url + '" alt="班级 logo">';
          }, 192);
        };
      }
      if (q('#m_logoClr')) q('#m_logoClr').onclick = function () {
        tempLogo = '';
        q('#idLogoPrev').innerHTML = '<svg class="ic"><use href="#ic-redflowerBig"/></svg>';
      };

      /* ---- 主题与外观 ---- */
      function applyThemePatch(patch) {
        Theme.save(patch);
        stay();
      }
      if (tab === 'theme') {
        $$('[data-mode]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ mode: b.dataset.mode }); }; });
        $$('[data-glass]', el).forEach(function (b) {
          b.onclick = function () { Theme.glass(+b.dataset.glass); stay(); };
        });
        $$('[data-preset]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ preset: b.dataset.preset }); }; });
        $$('[data-color]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ luckyColor: b.dataset.color }); }; });
        if (q('#thColorCustom')) q('#thColorCustom').onchange = function () { applyThemePatch({ luckyColor: this.value }); };
        $$('[data-mascot]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ mascot: b.dataset.mascot }); }; });
        $$('[data-luckyanimal]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ luckyAnimal: b.dataset.luckyanimal }); }; });
        $$('[data-symbol]', el).forEach(function (b) { b.onclick = function () { applyThemePatch({ luckySymbol: b.dataset.symbol }); }; });
        if (q('#thZbg')) q('#thZbg').onchange = function () { applyThemePatch({ zodiacBg: this.value }); };
        if (q('#thWordSave')) q('#thWordSave').onclick = function () {
          applyThemePatch({ luckyWord: q('#thWord').value.trim() || '每天进步一点点' });
        };
        if (q('#thMascotFile')) q('#thMascotFile').onchange = function () {
          var f = this.files && this.files[0]; if (!f) return;
          Theme.imageFileToDataURL(f, function (err, url) {
            if (err) { U.toast('图片读取失败：' + (err.message || ''), 'bad'); return; }
            applyThemePatch({ mascot: 'custom', mascotCustom: url });
          }, 200);
        };
        if (q('#thMascotClr')) q('#thMascotClr').onclick = function () { applyThemePatch({ mascot: 'lucky', mascotCustom: '' }); };
        if (q('#thReset')) q('#thReset').onclick = function () {
          U.confirm('恢复默认主题', '会恢复默认明暗、主题风格、幸运色、吉祥物、幸运动物与符号；不会改班级名片和数据。', function () {
            Theme.reset(); stay();
          }, '恢复默认');
        };
      }

      /* ---- 启动与窗口 ---- */
      if (tab === 'launch') {
        var inv = function (cmd, args) {
          try { return window.__TAURI_INTERNALS__.invoke(cmd, args || {}); }
          catch (e) { return Promise.reject(e); }
        };
        var asw = q('#autoStart');
        if (asw) {
          inv('get_autostart').then(function (on) { asw.checked = !!on; }, function () { });
          asw.onchange = function () {
            var want = asw.checked;
            inv('set_autostart', { enable: want }).then(function (ok) {
              if (ok === false) { asw.checked = !want; U.toast('写入开机启动失败，请检查系统权限', 'bad'); return; }
              U.toast(want ? '已设为开机自动启动' : '已取消开机自动启动', 'ok');
            }, function (e) {
              asw.checked = !want;
              U.toast('设置失败：' + (e && e.message ? e.message : e), 'bad');
            });
          };
        }
        var bf = q('#bootFs');
        if (bf) bf.onchange = function () {
          try { localStorage.setItem('sg_boot_fs', bf.checked ? '1' : '0'); } catch (e) { }
          U.toast(bf.checked ? '启动后将自动全屏' : '启动后保持窗口模式', 'ok');
        };
        var fn2 = q('#fsNow');
        if (fn2) fn2.onclick = function () {
          inv('is_fullscreen').then(function (on) {
            return inv('set_fullscreen', { on: !on });
          }).then(function (on) { U.toast(on ? '已全屏，按 F11 可退出' : '已退出全屏', 'ok'); }, function () {
            U.toast('当前窗口不支持全屏切换', 'warn');
          });
        };
      }
      /* ---- 字体 ---- */
      if (tab === 'font') {
        $$('[data-font]', el).forEach(function (b) {
          b.onclick = function () {
            S.db.config.font = Object.assign({}, S.db.config.font, { family: b.dataset.font });
            S.save();
            if (window.Theme && Theme.applyFont) Theme.applyFont();
            stay();
          };
        });
        var fs = q('#fontScale');
        if (fs) {
          fs.oninput = function () {
            var v = q('#fontScaleV'); if (v) v.textContent = Math.round(fs.value * 100) + '%';
            S.db.config.font = Object.assign({}, S.db.config.font, { scale: Number(fs.value) });
            if (window.Theme && Theme.applyFont) Theme.applyFont();
          };
          fs.onchange = function () { S.save(); stay(); };
        }
      }
      if (q('#mRoll')) q('#mRoll').onclick = function () {
        var mode = q('#m_tc').value;
        U.confirm(mode === 'clear' ? '开始新学期：余额归零' : '开始新学期：保留红花',
          mode === 'clear'
            ? '本学期所有流水会整批作废并留痕，孩子红花归零，历史仍可查。<b>强烈建议先导出备份。</b>'
            : '只更新学期起始日，孩子名下的红花全部保留。',
          function () {
            var r = S.rolloverTerm(mode);
            U.toast(mode === 'clear' ? '已作废 ' + r.voided + ' 笔流水，历史可查' : '新学期已开始，红花已结转', 'ok');
            A.go('setting');
          }, '开始新学期');
      };
      if (q('#tAdd')) q('#tAdd').onclick = function () {
        U.form({
          title: '添加教师', fields: [
            { k: 'name', label: '姓名', req: true },
            { k: 'role', label: '角色', ph: '主班 / 配班 / 保育' }
          ], onSubmit: function (o) { o.id = S.uid('t'); S.db.teachers.push(o); S.save(); A.go('setting'); }
        });
      };
      $$('[data-tdel]', el).forEach(function (b) {
        b.onclick = function () {
          var id = b.dataset.tdel;
          if (id === 't1') { U.toast('默认教师不能删', 'bad'); return; }
          S.db.teachers = S.db.teachers.filter(function (t) { return t.id !== id; });
          S.save(); A.go('setting');
        };
      });
      if (q('#gSave')) q('#gSave').onclick = function () {
        $$('[data-gr]', el).forEach(function (inp) {
          var p = inp.dataset.gr.split(':');
          var g = S.db.config.grades[p[0]];
          if (inp.type === 'checkbox') g[p[1]] = inp.checked;
          else g[p[1]] = Number(inp.value);
        });
        S.save(); U.toast('规则已更新'); A.go('setting');
      };
      if (q('#tgAdd')) q('#tgAdd').onclick = function () { editTag(null); };
      $$('[data-ted]', el).forEach(function (b) {
        b.onclick = function () { editTag(S.db.tags.filter(function (t) { return t.id === b.dataset.ted; })[0]); };
      });
      $$('[data-del]', el).forEach(function () { });
      $$('[data-2del]', el).forEach(function () { });
      $$('[data-ddel]', el).forEach(function (b) {
        b.onclick = function () {
          U.confirm('删除值日项目', '历史记录会保留，但项目不再出现。', function () {
            S.db.duties = S.db.duties.filter(function (d) { return d.id !== b.dataset.ddel; });
            S.save(); A.go('setting');
          }, '删除');
        };
      });
      $$('[data-ded]', el).forEach(function (b) {
        b.onclick = function () { editDuty2(S.db.duties.filter(function (d) { return d.id === b.dataset.ded; })[0]); };
      });
      if (q('#dtAdd')) q('#dtAdd').onclick = function () { editDuty2(null); };
      if (q('#gfAdd')) q('#gfAdd').onclick = function () { editGift(null, function () { A.go('setting'); }); };
      $$('[data-ged]', el).forEach(function (b) {
        b.onclick = function () { editGift(S.gift(b.dataset.ged), function () { A.go('setting'); }); };
      });
      $$('[data-gdel]', el).forEach(function (b) {
        b.onclick = function () {
          U.confirm('删除礼品', '已兑换的记录会保留。', function () {
            S.db.gifts = S.db.gifts.filter(function (g) { return g.id !== b.dataset.gdel; });
            S.save(); A.go('setting');
          }, '删除');
        };
      });
      if (q('#aSave')) q('#aSave').onclick = function () {
        var a = S.db.config.attendance;
        a.earlyBefore = q('#a_eb').value.trim(); a.earlyPoints = +q('#a_ep').value; a.weekBonus = +q('#a_wb').value;
        a.lateNoPunish = q('#a_ln').checked;
        a.streak = { '5': +q('#a_s5').value, '10': +q('#a_s10').value, '20': +q('#a_s20').value };
        S.save(); U.toast('已保存'); A.go('setting');
      };
      if (q('#dSave')) q('#dSave').onclick = function () {
        var d = S.db.config.duty;
        d.perTask = +q('#d_pt').value; d.allDoneBonus = +q('#d_ab').value; d.autoRoll = q('#d_ar').checked;
        S.db.config.safety.tapWindowSec = +q('#s_tw').value;
        S.save(); U.toast('已保存'); A.go('setting');
      };
      if (q('#bExp')) q('#bExp').onclick = function () {
        U.download('拾光完整数据包_' + (S.db.meta.className || '班级') + '_' + S.today() + '.json', S.exportJSON());
        U.toast('完整数据包已导出', 'ok');
      };
      if (q('#bExpKids')) q('#bExpKids').onclick = function () {
        U.download('幼儿名册_' + S.today() + '.csv', S.exportChildrenCSV());
        U.toast('幼儿名册已导出', 'ok');
      };
      if (q('#bExpLedger')) q('#bExpLedger').onclick = function () {
        U.download('小红花流水_' + S.today() + '.csv', S.exportLedgerCSV());
        U.toast('小红花流水已导出', 'ok');
      };
      if (q('#bImp')) q('#bImp').onclick = function () {
        U.pickFile(function (txt) {
          var sum;
          try { sum = S.backupSummary(txt); }
          catch (e) { U.toast('导入失败：' + e.message, 'bad'); return; }
          U.confirm('确认恢复这份数据？',
            '备份来自：<b>' + esc(sum.school || '未填写园所') + ' · ' + esc(sum.className || '班级') + '</b><br>' +
            '孩子 <b>' + sum.children + '</b> 人 · 小红花流水 <b>' + sum.ledger + '</b> 条 · 签到 <b>' + sum.attendance + '</b> 条 · 兑换 <b>' + sum.redeems + '</b> 条' +
            (sum.hasMedia ? ' · 含照片' : ' · 不含照片') + '<br><br>' +
            '<span style="color:var(--warn)">当前电脑上的全部数据会被这份备份覆盖，建议先导出一份当前备份。</span>',
            function () {
              try {
                S.importJSON(txt);
                if (window.Theme) Theme.apply();
                if (window.Ambient && Ambient.refresh) Ambient.refresh();
                U.toast('数据已恢复', 'ok');
                A.go('setting');
              } catch (e) { U.toast('导入失败：' + e.message, 'bad'); }
            }, '覆盖并恢复');
        }, '.json,application/json');
      };
      if (q('#bSeed')) q('#bSeed').onclick = function () {
        U.confirm('重置为示例数据', '当前所有数据会被示例数据覆盖。', function () {
          S.reset(); if (window.Theme) Theme.apply(); U.toast('已重置'); A.go('setting');
        }, '重置');
      };
      if (q('#bClr')) q('#bClr').onclick = function () {
        U.confirm('清空全部数据', '孩子、流水、签到、兑换全部删除，不可恢复。建议先导出备份。', function () {
          S.db.children = []; S.db.ledger = []; S.db.attendance = []; S.db.dutyLog = []; S.db.redeems = [];
          S.save(); U.toast('已清空'); A.go('setting');
        }, '确认清空');
      };

      /* 班级类型 */
      $$('#lvPick [data-lv]', el).forEach(function (b) {
        b.onclick = function () {
          S.setLevel(b.dataset.lv);
          var g = S.curGrade();
          U.toast('已切换为' + g.label + '：' + g.mergeRatio + ' 朵合 1 朵大红花，每日上限 ' + g.dailyLimit, 'ok');
          A.go('setting');
        };
      });
      /* 管理密码 */
      if (q('#pEnable')) q('#pEnable').onchange = function () {
        var on = this.checked;
        S.setPinEnabled(on);
        U.toast(on
          ? (S.pinNeedInit && S.pinNeedInit() ? '已开启密码保护，下次进入后台会先让你设置密码' : '已开启，进入后台需要验证管理密码')
          : '已关闭，进入后台不再验证密码', on ? 'ok' : '');
        A.go('setting');
      };
      if (q('#pSave')) q('#pSave').onclick = function () {
        var o = q('#p_old').value.trim(), n = q('#p_new').value.trim(), n2 = q('#p_new2').value.trim();
        if (!n) { U.toast('新密码不能为空', 'bad'); return; }
        if (n !== n2) { U.toast('两次输入的新密码不一样', 'bad'); return; }
        var r = S.setPin(o, n);
        if (r === true) r = { ok: true };
        if (!r || !r.ok) { U.toast((r && r.msg) || '原密码不对', 'bad'); return; }
        U.toast('管理密码已修改', 'ok'); A.go('setting');
      };
      if (q('#pSecSave')) q('#pSecSave').onclick = function () {
        var qq = q('#p_q').value.trim(), aa = q('#p_a').value.trim();
        var secNow = S.getSecurity ? S.getSecurity() : {};
        if (!qq) { U.toast('请填写密保问题', 'bad'); return; }
        if (!aa) {
          if (!secNow.hasAnswer) { U.toast('请填写密保答案', 'bad'); return; }
          if (secNow.question !== qq) { U.toast('修改问题需要同时填写新答案', 'bad'); return; }
          U.toast('没有变化', 'ok'); return;
        }
        var sr = S.setSecurity(qq, aa);
        if (!sr.ok) { U.toast(sr.msg, 'bad'); return; }
        U.toast('密保问题已保存', 'ok'); A.go('setting');
      };
      /* 设备管理 */
      $$('[data-undev]', el).forEach(function (b) {
        b.onclick = function () {
          U.confirm('解除这台设备', '解除后，那台设备必须重新授权才能进入教室端。', function () {
            S.unbindDevice(b.dataset.undev); U.toast('已解除'); A.go('setting');
          }, '解除');
        };
      });
      /* 家长口令 */
      $$('[data-pcr]', el).forEach(function (b) {
        b.onclick = function () {
          var code = S.resetParentCode(b.dataset.pcr);
          U.toast('新口令：' + code, 'ok'); A.go('setting');
        };
      });
      $$('[data-pcc]', el).forEach(function (b) {
        b.onclick = function () {
          var c = S.child(b.dataset.pcc);
          if (navigator.clipboard) navigator.clipboard.writeText(c.parentCode)
            .then(function () { U.toast('已复制 ' + c.parentCode); });
          else U.toast('口令：' + c.parentCode);
        };
      });
      if (q('#ptPrint')) q('#ptPrint').onclick = function () { window.print(); };
      /* ---- 存储 ---- */
      if (q('#st_save')) q('#st_save').onclick = function () {
        S.db.config.storage = S.db.config.storage || {};
        var d = Math.max(0, Math.min(30, +q('#st_days').value || 0));
        S.db.config.storage.keepPhotoDays = d;
        S.save();
        var n = S.pruneAttPhoto();
        U.toast('已保存 · 清理了 ' + n + ' 张过期照片', 'ok'); A.go('setting');
      };
      if (q('#st_prune')) q('#st_prune').onclick = function () {
        var n = S.pruneAttPhoto();
        U.toast(n ? '已清理 ' + n + ' 张' : '没有过期照片', 'ok'); A.go('setting');
      };
      if (q('#st_cp')) q('#st_cp').onclick = function () {
        U.confirm('删掉全部签到留痕照片？签到记录本身（时间、方式）会完整保留。', function () {
          var n = S.clearMedia('photo');
          U.toast('已删除 ' + n + ' 张', 'ok'); A.go('setting');
        }, '确认删除');
      };
      if (q('#st_ca')) q('#st_ca').onclick = function () {
        U.confirm('删掉全部照片（签到留痕 + 头像 + 背景图）？积分与记录不受影响。', function () {
          var n = S.clearMedia('all');
          S.save(); U.toast('已删除 ' + n + ' 张', 'ok'); A.go('setting');
        }, '确认删除');
      };
      /* 图标替换 */
      $$('[data-ic]', el).forEach(function (cell) {
        cell.onclick = function () {
          var n = cell.dataset.ic;
          var cur = ((S.db.ui || {}).icons || {})[n] || '';
          U.modal({
            title: '替换图标 · ' + n, icon: n,
            body: '<div class="small muted">把 iconfont.cn 或 remixicon.com 上复制的 SVG 代码粘进来，' +
              '整段 &lt;svg&gt;…&lt;/svg&gt; 即可，不用改样式。</div>' +
              '<textarea class="ta mt12" id="icCode" spellcheck="false" ' +
              'style="min-height:120px;font-family:ui-monospace,Consolas,monospace;font-size:12px" ' +
              'placeholder=\'<svg viewBox="0 0 24 24"><path d="..."/></svg>\'>' + esc(cur) + '</textarea>' +
              '<div class="row mt12"><button class="btn sm" id="icPrev">预览</button>' +
              '<button class="btn sm ghost" id="icClear">恢复默认</button></div>' +
              '<div id="icOut" class="mt12 row" style="gap:12px"></div>',
            buttons: [{ label: '取消', cls: 'ghost' }, {
              label: '保存', cls: 'primary', onClick: function (m) {
                var code = ($('#icCode', m).value || '').trim();
                if (!code || code.charAt(0) !== '<') { U.toast('请粘贴完整的 SVG 代码', 'bad'); return false; }
                U.setCustomIcon(n, code); U.toast('已替换 ' + n, 'ok'); A.go('setting');
              }
            }],
            onMount: function (m) {
              var pv = $('#icPrev', m);
              if (pv) pv.onclick = function () {
                var out = $('#icOut', m);
                out.innerHTML = '<span style="font-size:34px;color:var(--ink)">' + ($('#icCode', m).value || '') + '</span>' +
                  '<span class="small muted">上面就是它在界面里的样子</span>';
              };
              var cl = $('#icClear', m);
              if (cl) cl.onclick = function () {
                U.clearCustomIcon(n); U.close(); U.toast('已恢复默认'); A.go('setting');
              };
            }
          });
        };
      });
    }

    function editTag(t) {
      U.form({
        title: t ? '编辑标签' : '新增标签', icon: 'heart',
        values: t || { color: '#C97C7E', icon: 'heart', grades: ['tuo', 'small', 'mid', 'big'] },
        fields: [
          { k: 'name', label: '名称', req: true, ph: '例：乐于助人' },
          { k: 'icon', label: '图标', type: 'icon', full: true },
          { k: 'color', label: '颜色', type: 'color', full: true },
          { k: 'grades', label: '适用年级', type: 'grades', full: true, help: '小班用不到的标签就不显示，减少老师选择负担' }
        ],
        onSubmit: function (o) {
          if (t) { for (var k in o) t[k] = o[k]; }
          else { o.id = S.uid('tg'); S.db.tags.push(o); }
          S.save(); A.go('setting');
        }
      });
    }
    function editDuty2(d) {
      U.form({
        title: d ? '编辑值日项目' : '新增值日项目', icon: 'broom',
        values: d || { icon: 'broom', order: S.db.duties.length + 1, grades: ['mid', 'big'] },
        fields: [
          { k: 'name', label: '名称', req: true },
          { k: 'desc', label: '做什么', full: true },
          { k: 'icon', label: '图标', type: 'icon', full: true },
          { k: 'order', label: '排序', type: 'number' },
          { k: 'grades', label: '开放年级', type: 'grades', full: true }
        ],
        onSubmit: function (o) {
          if (d) { for (var k in o) d[k] = o[k]; }
          else { o.id = S.uid('d'); S.db.duties.push(o); }
          S.save(); A.go('setting');
        }
      });
    }
  };

  /* =========================================================
     关于拾光 · 三端只读页（作者 / 版本 / 检测更新 / 运行日志）
     不放任何孩子数据；除「清空日志」外全部只读。
     ========================================================= */
  /* 更新源：GitHub / Gitee 匿名 releases API 都能直连，两个源并行拉取；
     同版本优先 Gitee 安装包（国内稳定），GitHub 兜底。 */
  var UPDATE_SRC = [
    { name: 'GitHub', api: 'https://api.github.com/repos/nucma/shiguang-kindergarten/releases/latest',
      list: 'https://api.github.com/repos/nucma/shiguang-kindergarten/releases?per_page=30&page=1',
      repo: 'https://github.com/nucma/shiguang-kindergarten', timeout: 6000 },
    { name: 'Gitee', api: 'https://gitee.com/api/v5/repos/nucma/shiguang-kindergarten/releases/latest',
      list: 'https://gitee.com/api/v5/repos/nucma/shiguang-kindergarten/releases?per_page=30&page=1',
      repo: 'https://gitee.com/nucma/shiguang-kindergarten', timeout: 4000 }
  ];
  var UPDATE_TIMEOUT = 8000;

  // 桌面壳识别：只有 Tauri v2 注入的 invoke 可用才算桌面版。
  function isDesktop() {
    return !!(window.__TAURI_INTERNALS__ && typeof window.__TAURI_INTERNALS__.invoke === 'function');
  }
  function tauriInvoke(cmd, args) {
    return window.__TAURI_INTERNALS__.invoke(cmd, args || {});
  }
  function errText(e) {
    return String((e && (e.message || e.error)) || e || '未知原因');
  }
  function dirOf(p) {
    var s = String(p || ''), i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    return i > 0 ? s.slice(0, i) : s;
  }
  // 桌面下载只读轮询：切页 / 关窗时停表，避免定时器泄漏。
  var DESKTOP_POLL_MS = 400, DESKTOP_POLL_MAX = 600000;
  var updPoll = { timer: null, busy: false, deadline: 0, startedAt: 0, gen: 0, obs: null };
  function stopUpdPoll() {
    updPoll.gen++;
    if (updPoll.timer) { clearInterval(updPoll.timer); updPoll.timer = null; }
    updPoll.busy = false;
    if (updPoll.obs) { try { updPoll.obs.disconnect(); } catch (e) { } updPoll.obs = null; }
  }
  // 更新日志里单版本下载的进度轮询：与主更新轮询分开，进度只回写对应版本的下载按钮。
  var logPoll = { timer: null, busy: false, deadline: 0, startedAt: 0, gen: 0 };
  function stopLogPoll() {
    logPoll.gen++;
    if (logPoll.timer) { clearInterval(logPoll.timer); logPoll.timer = null; }
    logPoll.busy = false;
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', function () { stopUpdPoll(); stopLogPoll(); });
  }

  function verParts(v) {
    return String(v || '').trim().replace(/^v/i, '').split(/[.\-_]/).map(function (x) {
      return parseInt(x, 10) || 0;
    });
  }
  function verCmp(a, b) {
    var x = verParts(a), y = verParts(b), n = Math.max(x.length, y.length);
    for (var i = 0; i < n; i++) {
      var p = x[i] || 0, q = y[i] || 0;
      if (p !== q) return p > q ? 1 : -1;
    }
    return 0;
  }
  function fetchRelease(url, ms) {
    if (typeof window.fetch !== 'function') return Promise.reject(new Error('no fetch'));
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || UPDATE_TIMEOUT);
    var opt = { headers: { Accept: 'application/json' } };
    if (ctl) opt.signal = ctl.signal;
    return window.fetch(url, opt).then(function (res) {
      if (!res || !res.ok) throw new Error('HTTP ' + ((res && res.status) || 'error'));
      return res.json();
    }).then(function (data) {
      clearTimeout(timer); return data;
    }, function (err) {
      clearTimeout(timer); throw err;
    });
  }
  // 安装包资产：GitHub assets[].browser_download_url；Gitee 兼容 browser_download_url / html_url
  function pickInstaller(assets) {    if (!Array.isArray(assets) || !assets.length) return null;
    var hits = assets.filter(function (a) {
      return a && /\.(exe|msi)$/i.test(String(a.name || ''));
    });
    if (!hits.length) return null;
    // 优先 .exe（Windows 安装包），其次 .msi
    hits.sort(function (a, b) {
      function score(x) {
        var n = String(x.name || '').toLowerCase();
        if (/(setup|install|安装)/.test(n) && /\.exe$/.test(n)) return 0;   // 安装器优先
        if (/\.exe$/.test(n)) return 1;
        return 2;                                                          // .msi 最后
      }
      var d = score(a) - score(b);
      if (d) return d;
      return (Number(b.size) || 0) - (Number(a.size) || 0);                // 同类取体积大的（完整包）
    });
    for (var i = 0; i < hits.length; i++) {
      var a = hits[i];
      var url = a.browser_download_url || a.html_url || '';
      if (!url) continue;
      return { name: String(a.name), url: String(url), size: Number(a.size) || 0 };
    }
    return null;
  }

  /* —— 历史版本清单 ——
     需求：更新日志里每个版本都要能直接下载"那一个版本"的安装包。
     两个源各拉一页 releases（30 条），按 tag 去重合并，版本号降序。
     网络不通时返回空数组，界面给一句"暂时没拉到历史版本"，不抛错。 */
  function normRelease(d, srcName) {
    if (!d || !d.tag_name) return null;
    var asset = pickInstaller(d.assets);
    return {
      tag: String(d.tag_name),
      name: String(d.name || d.tag_name),
      date: String(d.published_at || d.created_at || '').slice(0, 10),
      notes: String(d.body || '').trim(),
      page: String(d.html_url || ''),
      asset: asset ? { name: asset.name, url: asset.url, size: asset.size } : null,
      src: srcName
    };
  }
  /* 本地版本史：远端 Release 没建全时（或断网）也要让「更新日志」有东西可看。
     远端同版本存在时以远端为准（可带安装包资产），这里只补缺失的版本。 */
  var LOCAL_LOG = [
    { tag: 'v2.0.11', date: '2026-12-22', notes: '修复关于页检测更新在开机自检下载进行中时误报「下载失败：已有下载任务进行中」：现在自动接上已开始的下载并继续显示进度，同一安装包已下载完成时直接复用 · 下载器补上连接 / 读取 / 总超时，20 秒无进度允许新任务接管，旧任务不再回写状态或与新任务抢临时文件', page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.11' },
    { tag: 'v2.0.10', date: '2026-12-22', notes: '全站界面与交互大修：侧栏常驻并可收窄，窄栏为圆形转盘时钟，顶部搜索找功能、底部集中全屏与明暗胶囊，logo 可在设置里更换 · 前台后台合并为设置中心，统一视觉与标题栏，帮助与关于改为下拉菜单 · 大屏把送花、表扬、点名合成一页，卡片直接操作，显示小红花与大红花、签到与值日入口 · 值日安排改为周表，分组补洗牌动画，礼物屋补插画与库存、可直接兑换，抽签改为立体老虎机与抓娃娃机 · 放大一日生活流程并加转弯引导线，计时工具替换倒计时，抽签结果避开侧栏居中 · 更新日志下载进度写在按钮内，关于页版本号不再重复 · 合并窗口缩放期间的花影与动画，调整窗口大小时内容跟随不再滞后', page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.10' },
    { tag: 'v2.0.9', date: '2026-12-20', notes: '打开软件自动检查更新并后台下载 · 更新提示只列当前版本说明 · 公告每天首次打开弹一次，可整周跳过 · 全站滚动条统一成细条 · 修复侧栏分组标高、截图时标题栏消失、公告混入更新日志、后台悬浮条挡按钮、标题栏拖不动、首次启动弹定位、帮助页标题重复' },
    { tag: 'v2.0.8', date: '2026-12-20', notes: '修复侧栏组名溢出 · 公告只放真正的公告 · 标题栏可拖动 · 定位改为点击后才申请权限 · 帮助页去掉重复标题' },
    { tag: 'v2.0.7', date: '2026-12-20', notes: '界面收敛成一套设计语言：间距一律 4 的倍数，边框统一 1 像素发丝线，圆角按层级同心（外 16 / 内 12 / 控件 8 / 胶囊），去掉框中框与跑马灯色带 · 全站滚动条换成同一种细圆条（明暗自适应） · 各处标题栏加页面搜索，名册、明细、值日表、记录页都能就地过滤 · 值日周表直接显示头像，不再只是名字 · 「连续 3 天没被点名」改成一行装下：天数、头像、名字、班级、花朵数，挤不下才换行 · 全班被肯定的进度条统一轨道宽度 · 表格小标题居中 · 侧栏图标与文字严格对齐，收起后只留居中图标 · 字体可换（系统 / 微软雅黑 / 思源黑体 / 楷体 / 宋体）并支持字号缩放 · 移除全部语音播报 · 删除喝水打卡 · 天气按真实定位取实时数据 · 检测更新改为拉版本列表取最高版本（修好 2.0.2 检测不到更新） · 倒计时可预设常用时长、可命名、可配背景音乐 · 支持开机自启并直接进教室大屏 · 安装程序与软件同一套视觉，运行程序的勾选只留在最后一屏', asset: { name: 'shiguang-setup-v2.0.7.exe', url: 'https://github.com/nucma/shiguang-kindergarten/releases/download/v2.0.7/shiguang-setup-v2.0.7.exe' }, page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.7' },
    { tag: 'v2.0.6', date: '2026-12-20', notes: '大屏「总览 / 点名 / 表扬」合并成一页，顶部三个胶囊随手互转 · 底栏从 9 格收到 7 格，点名表扬不再各占一格 · 礼物屋在大屏上直接选小朋友兑换，扣花即记账 · 分组补上洗牌飞散动画，重排看得见 · 后台不再播报，也不再重复大屏的玩法，只留名册、补录、值日排班与系统设置 · 大屏切班收进后台，开机不再先填选班表 · 去掉卡片上的空心圈，没数据就不占位 · 顶栏点阵钟缩到与日期同档', asset: { name: 'shiguang-setup-v2.0.6.exe', url: 'https://github.com/nucma/shiguang-kindergarten/releases/download/v2.0.6/shiguang-setup-v2.0.6.exe' }, page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.6' },
    { tag: 'v2.0.5', date: '2026-12-20', notes: '关于页去掉首块多余的彩虹条 · 公告改为云端托管，改一次所有教室同步 · 检测更新按源分别计时，源不通不再整体干等 · 语音默认关闭，抽签只念「抽到某某啦」 · 补齐胶囊圆角变量，间距统一为 4 的倍数 · 安装脚本补 UTF-8 BOM，中文不再乱码', page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.5' },
    { tag: 'v2.0.4', date: '2026-12-20', notes: '顶栏与底栏收成单行浮动工具条 · 磨砂玻璃四档可调可关 · 关于页更新日志（每版带安装包下载） · 侧栏选中态改为浅底加左红条 · 窄窗折叠把手回到文档流', page: 'https://github.com/nucma/shiguang-kindergarten/releases/tag/v2.0.4' },
    { tag: 'v2.0.3', date: '2026-12-19', notes: '导航移入标题栏 · 天气驱动动态背景 · 关于页瘦身，移除「关于拾光」重复块 · 日志按钮不再跳回顶部（开发版本，未单独出安装包）' },
    { tag: 'v2.0.2', date: '2026-12-19', notes: '底栏常驻与折叠 · 点名与表扬合并 · 独立倒计时页 · 幼儿卡通动效与 5×7 点阵时钟' },
    { tag: 'v2.0.1', date: '2026-12-19', notes: '布局遮挡修复 · 幼儿插画清单与流程 · 多合作目标 · 侧栏多彩图标' }
  ];
  function mergeLocalLog(list) {
    var out = Array.isArray(list) ? list.slice() : [];
    var byTag = {};
    out.forEach(function (r) { byTag[String(r.tag).replace(/^v/i, '')] = r; });
    LOCAL_LOG.forEach(function (l) {
      var k = l.tag.replace(/^v/i, '');
      var hit = byTag[k];
      if (!hit) {
        var rel = { tag: l.tag, date: l.date, notes: l.notes, asset: null, page: '', src: '' };
        byTag[k] = rel; out.push(rel);
      } else {
        if (!hit.notes) hit.notes = l.notes;
        if (!hit.date) hit.date = l.date;
      }
    });
    out.sort(function (a, b) { return verCmp(b.tag, a.tag); });
    return out;
  }
  function fetchReleaseList() {
    var jobs = UPDATE_SRC.map(function (s) {
      return fetchRelease(s.list, s.timeout).then(function (arr) {
        return (Array.isArray(arr) ? arr : []).map(function (d) { return normRelease(d, s.name); })
          .filter(Boolean);
      }, function () { return []; });
    });
    return Promise.all(jobs).then(function (groups) {
      var seen = {}, out = [];
      groups.forEach(function (list) {
        list.forEach(function (r) {
          var key = r.tag.replace(/^v/i, '');
          var hit = seen[key];
          if (!hit) { seen[key] = r; out.push(r); return; }
          /* 同一版本两边都有：优先 Gitee 的安装包（国内直连稳定），没有再保留已有的；两边都没有则保留先取到的那条 */
          var preferNew = r.asset && (!hit.asset || (r.src === 'Gitee' && hit.src !== 'Gitee'));
          if (preferNew) { hit.asset = r.asset; hit.src = r.src; }
          if (!hit.notes && r.notes) hit.notes = r.notes;
          if (!hit.page && r.page) hit.page = r.page;
        });
      });
      out.sort(function (a, b) { return verCmp(b.tag, a.tag); });
      return mergeLocalLog(out);
    });
  }
  function relNotes(txt) {
    var s = String(txt || '').replace(/\r/g, '')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/\*\*/g, '')
      .replace(/`{1,3}/g, '')
      .replace(/^\s*[-*+]\s+/gm, '· ');
    if (s.length > 420) s = s.slice(0, 420) + '…';
    return esc(s).replace(/\n/g, '<br>');
  }
  function updLogHTML(list, curVer) {
    if (!list || !list.length) {
      return '<div class="about-empty">暂时没拉到历史版本。可能是网络不通，或仓库里还没发布过版本。</div>';
    }
    var cv = String(curVer || '').replace(/^v/i, '');
    return list.map(function (r) {
      var isCur = r.tag.replace(/^v/i, '') === cv;
      return '<article class="upd-rel' + (isCur ? ' cur' : '') + '">' +
        '<div class="upd-rel-h"><b>' + esc(r.tag) + '</b>' +
        (isCur ? '<span class="chip on">当前版本</span>' : '') +
        (r.asset ? '<span class="chip">' + esc(r.src) + '</span>' : '') +
        '<time>' + esc(r.date) + '</time></div>' +
        (r.notes ? '<div class="upd-rel-b">' + relNotes(r.notes) + '</div>' : '') +
        '<div class="upd-rel-f">' +
        (r.asset ? logDlBtnHTML(r) : (isDesktop()
          ? '<button type="button" class="btn sm ghost" data-upd-act="open-local">' +
            '<svg class="ic"><use href="#ic-save"/></svg>本机安装包目录</button>'
          : '<span class="small muted">网页版请到发布页下载</span>')) +
        (r.page ? '<a class="btn sm ghost" href="' + esc(r.page) + '" target="_blank" rel="noopener">发布说明</a>' : '') +
        '</div></article>';
    }).join('');
  }

  // 更新日志里单个安装包的下载状态：桌面端点击后走 Rust 下载，进度 / 完成 / 失败都直接回写按钮文案。
  function logDlBtnParts(r) {
    var a = r.asset, dl = A.state && A.state.aboutLogDl;
    var hit = !!(dl && dl.tag === r.tag && dl.assetName === a.name);
    var p = { cls: 'upd-dl', ico: 'ic-save', label: '下载 ' + a.name, title: '下载 ' + a.name, pct: null, busy: false, disabled: false };
    if (hit && dl.state === 'downloading') {
      var pct = Math.max(0, Math.min(100, Math.round(Number(dl.percent) || 0)));
      p.cls += ' is-run';
      p.ico = 'ic-refresh';
      p.label = '下载中 ' + pct + '%';
      p.title = '正在下载 ' + a.name + ' · ' + pct + '%';
      p.pct = pct;
      p.busy = true;
    } else if (hit && dl.state === 'done') {
      p.cls += ' is-done';
      p.ico = 'ic-check';
      p.label = '已下载';
      p.title = '已下载：' + a.name + (dl.path ? ' → ' + dl.path : '') + '（点击打开更新目录）';
      p.pct = 100;
    } else if (hit && dl.state === 'error') {
      p.cls += ' is-err';
      p.ico = 'ic-refresh';
      p.label = '下载失败，重试';
      p.title = '下载失败：' + (dl.error || '未知原因') + '（点击重试）';
    }
    if (dl && dl.state === 'downloading' && !hit) p.disabled = true;
    return p;
  }
  function logDlBtnHTML(r) {
    var a = r.asset;
    if (!isDesktop()) {
      return '<a class="btn sm" href="' + esc(a.url) + '" target="_blank" rel="noopener" download>' +
        '<svg class="ic"><use href="#ic-save"/></svg>下载 ' + esc(a.name) + '</a>';
    }
    var p = logDlBtnParts(r);
    return '<button type="button" class="btn sm ' + p.cls + '" data-upd-act="log-download" data-tag="' + esc(r.tag) +
      '" data-asset="' + esc(a.name) + '" title="' + esc(p.title) + '"' +
      (p.busy ? ' aria-busy="true"' : '') + (p.disabled ? ' disabled' : '') + '>' +
      '<svg class="ic"><use href="#' + p.ico + '"/></svg><span class="upd-dl-txt">' + esc(p.label) + '</span></button>';
  }

  // 双源冗余：先 Gitee（国内可直连），失败 / 无可下载资产再 GitHub；返回最高版本 + 一个可用安装包
  /* v2.0.7：不再只信 /releases/latest。旧做法在「跳号发版」（2.0.3 没发、latest 停在旧版）时
     会误判成「已是最新」，2.0.2 就是这样检测不到更新的。改成拉 releases 列表自己取最高版本。 */
  function pickTopRelease(data, srcName) {
    var arr = Array.isArray(data) ? data : (data && data.tag_name ? [data] : []);
    var best = null;
    arr.forEach(function (d) {
      if (!d || !d.tag_name) return;
      if (d.draft) return;
      if (!best || verCmp(d.tag_name, best.tag_name) > 0) best = d;
    });
    if (!best) return null;
    return {
      tag: String(best.tag_name),
      href: best.html_url || '',
      src: srcName,
      data: best
    };
  }
  /* v2.0.10：两个源并行查，不再「GitHub 超时才轮到 Gitee」；谁先给到更高版本用谁，
     同一版本哪边有安装包用哪边。延迟从最坏 10 秒降到最慢一个源的超时。 */
  function tryUpdate() {
    var jobs = UPDATE_SRC.map(function (src) {
      var url = src.list || src.api;
      return fetchRelease(url, Math.min(src.timeout || 6000, 5000)).then(function (data) {
        var top = pickTopRelease(data, src.name);
        return top ? { src: src, top: top } : null;
      }, function () { return null; });
    });
    return Promise.all(jobs).then(function (list) {
      var best = null, asset = null;
      list.forEach(function (x) {
        if (!x) return;
        if (!best || verCmp(x.top.tag, best.top.tag) > 0) best = x;
      });
      if (!best) return Promise.reject(new Error('all sources failed'));
      /* 安装包：同版本优先 Gitee（国内直连稳定，更新日志和检测更新都走它），GitHub 兜底 */
      var same = list.filter(function (x) { return x && verCmp(x.top.tag, best.top.tag) === 0; });
      same.sort(function (a, b) { return (a.src.name === 'Gitee' ? 0 : 1) - (b.src.name === 'Gitee' ? 0 : 1); });
      for (var i = 0; i < same.length; i++) {
        var a = pickInstaller(same[i].top.data.assets);
        if (a) { a.src = same[i].src.name; asset = a; break; }
      }
      if (!asset) {
        var a2 = pickInstaller(best.top.data.assets);
        if (a2) { a2.src = best.src.name; asset = a2; }
      }
      return {
        release: { tag: best.top.tag, href: best.top.href || best.src.repo, src: best.src.name },
        asset: asset
      };
    });
  }
  // 桌面专属渲染：真实进度 + 用户手动确认安装。网页版状态不带 desktop 标记，
  // 因此下面 updHTML 的原有分支逐字保留，输出与桌面改造前完全一致。
  function updHTMLDesktop(st) {
    if (st.state === 'checking') return '<i class="about-dot busy"></i>正在检测最新版本…';
    if (st.state === 'latest') return '<i class="about-dot ok"></i>已是最新版本';
    if (st.state === 'downloading') {
      var pct = Math.max(0, Math.min(100, Math.round(Number(st.percent) || 0)));
      return '<i class="about-dot busy"></i>正在下载 ' + pct + '%…' +
        '<span class="small muted">' + esc(st.asset ? st.asset.name : '') + '</span>' +
        '<span class="about-upd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" ' +
        'aria-valuenow="' + pct + '" aria-label="下载进度"><i style="width:' + pct + '%"></i></span>';
    }
    if (st.state === 'downloaded') {
      var dir = dirOf(st.path);
      return '<i class="about-dot ok"></i>新版本 <b>' + esc(st.tag || '') + '</b> 的安装包已下载到更新目录' +
        '<div class="about-upd-tip ok">安装包：<b>' + esc(st.asset ? st.asset.name : '') + '</b><br>' +
        '保存位置：<b>' + esc(dir) + '</b><br>' +
        '应用不会自动安装；请点「立即安装」，系统弹出提示（UAC）时点「是」。</div>' +
        '<div class="row about-src about-upd-acts">' +
        '<button type="button" class="btn primary" data-upd-act="install"><svg class="ic"><use href="#ic-play"/></svg>立即安装</button>' +
        '<button type="button" class="btn" data-upd-act="open-dir"><svg class="ic"><use href="#ic-save"/></svg>打开目录</button>' +
        '</div>';
    }
    if (st.state === 'download_error') return '<i class="about-dot bad"></i>下载失败：' + esc(st.text || '未知原因') +
      '<div class="about-upd-tip bad">可点「重新下载」重试，或手动打开下方仓库链接下载安装包。</div>' +
      (st.asset ? '<button type="button" class="btn sm" data-upd-act="download"><svg class="ic"><use href="#ic-save"/></svg>重新下载</button>' : '');
    if (st.state === 'new') {
      var head = '<i class="about-dot new"></i>发现新版本 <b>' + esc(st.tag || '') + '</b>';
      if (st.asset) return head + ' · 即将开始下载…';
      return head + '<div class="about-upd-tip">仓库暂未提供可下载安装包，请手动打开下方仓库链接查看并下载。</div>';
    }
    if (st.state === 'error') return '<i class="about-dot bad"></i>' + esc(st.text || '检测失败');
    return '<i class="about-dot idle"></i>尚未检测更新';
  }
  function updHTML(st) {
    if (st && st.desktop) return updHTMLDesktop(st);
    if (st.state === 'checking') return '<i class="about-dot busy"></i>正在检测最新版本…';
    if (st.state === 'latest') return '<i class="about-dot ok"></i>已是最新版本';
    if (st.state === 'downloading') return '<i class="about-dot busy"></i>正在下载安装包 <b>' +
      esc(st.asset ? st.asset.name : '') + '</b>…' +
      '<span class="small muted">浏览器会把安装包保存到默认下载目录</span>';
    if (st.state === 'downloaded') return '<i class="about-dot ok"></i>新版本 <b>' + esc(st.tag || '') +
      '</b> 的安装包已开始下载' +
      '<div class="about-upd-tip ok">已发起下载：<b>' + esc(st.asset ? st.asset.name : '') +
      '</b>。请到浏览器「下载」目录找到它，<b>双击安装包手动安装</b>；安装时系统会弹出提示（UAC），请点「是」。如果浏览器没有自动下载而是打开了新页面，请在新页面手动下载。应用不会自动运行或安装任何程序。</div>' +
      (st.asset ? '<button type="button" class="btn sm" data-upd-act="download"><svg class="ic"><use href="#ic-save"/></svg>重新下载</button>' : '');
    if (st.state === 'download_error') return '<i class="about-dot bad"></i>下载失败：' + esc(st.text || '未知原因') +
      '<div class="about-upd-tip bad">可点「重新下载」重试，或手动打开下方仓库链接下载安装包。</div>' +
      (st.asset ? '<button type="button" class="btn sm" data-upd-act="download"><svg class="ic"><use href="#ic-save"/></svg>重新下载</button>' : '');
    if (st.state === 'new') {
      var head = '<i class="about-dot new"></i>发现新版本 <b>' + esc(st.tag || '') + '</b>';
      if (st.asset) return head + ' · 即将开始下载…';
      return head + '<div class="about-upd-tip">仓库暂未提供可下载安装包，请手动打开下方仓库链接查看并下载。</div>';
    }
    if (st.state === 'error') return '<i class="about-dot bad"></i>' + esc(st.text || '检测失败');
    return '<i class="about-dot idle"></i>尚未检测更新';
  }
  function logStamp(t) {
    var s = String(t || '');
    return s.length >= 16 ? s.slice(0, 10) + ' ' + s.slice(11, 16) : s;
  }
  function logHTML(kind) {
    var rows = S.runlog().filter(function (x) { return (kind === 'err') ? x.k === 'err' : x.k === 'op'; });
    if (!rows.length) return '<div class="about-empty">' + (kind === 'err' ? '还没有错误记录，很好。' : '还没有操作记录。给花、签到、排班后会出现在这里。') + '</div>';
    return rows.slice().reverse().map(function (x) {
      return '<div class="log-row' + (x.k === 'err' ? ' err' : '') + '">' +
        '<time datetime="' + esc(x.t || '') + '">' + esc(logStamp(x.t)) + '</time>' +
        '<span class="log-msg">' + esc(String(x.m || '').replace(/\s*v\d+\.\d+\.\d+/gi, '')) + '</span></div>';
    }).join('');
  }

  A.pages.about = function (root) {
    var v = window.APP_VERSION || App.VERSION || 'v2.0.2';
    if (!A.state.aboutUpdate) A.state.aboutUpdate = { state: 'idle' };
    if (!A.state.aboutTab) A.state.aboutTab = 'op';
    var tab = A.state.aboutTab, st = A.state.aboutUpdate;
    var backIcon = A.role === 'parent' ? 'parent' : A.role === 'classroom' ? 'screen' : 'home';

    var ap = (window.Theme && Theme.get) ? Theme.get() : {};
    var appMark = '<img class="about-app-mark-img" src="assets/brand/img/logo-128.png" alt="拾光标志" loading="lazy" decoding="async">';
    var presetName = ((window.Theme ? Theme.PRESETS : []).filter(function (p) { return p.k === ap.preset; })[0] || {}).n || '晴空乐园';

    /* 关于页顶部不再重复一层「关于拾光 / 关于这款软件本身 + 返回」：
       标题与返回都已经在应用标题栏，这里直接进内容。 */
    root.innerHTML = '<div class="about-wrap about-v3 about-soft">' +
      '<section class="panel about-hero about-hero-v3">' +
      '<div class="ab-hero-left"><span class="about-brand about-app-mark">' + appMark + '</span>' +
      '<div><span class="ab-eyebrow">拾光工作室 · 幼儿园班级工作台</span>' +
      '<h2>拾光</h2>' +
      '<p>拾起每一次被肯定的光 · 让班级管理更轻、更有趣</p></div></div>' +
      '<div class="ab-hero-right"><span class="chip about-ver">' + esc(v) + '</span></div>' +
      '<div class="ab-hero-chips"><span><svg class="ic"><use href="#ic-screen"/></svg>教室大屏 + 大屏后台</span>' +
      '<span><svg class="ic"><use href="#ic-shield"/></svg>数据只保存在本机</span></div>' +
      '<div class="ab-update" id="abUpdateBox"><div class="p-h"><span class="ic"><svg class="ic"><use href="#ic-refresh"/></svg></span>' +
      '<h3>检测在线更新</h3><div class="right"><span class="small muted">Gitee 优先 · GitHub 备用</span></div></div><div class="p-b">' +
      '<div class="about-upd-state" id="updState" role="status" aria-live="polite">' + updHTML(st) + '</div>' +
      '<div class="row about-src">' +
      '<button class="btn primary" id="updCheck"><svg class="ic"><use href="#ic-refresh"/></svg>检测更新</button>' +
      '<button class="btn" id="updLogBtn"><svg class="ic"><use href="#ic-book"/></svg>更新日志</button>' +
      '<a class="btn" href="' + UPDATE_SRC[1].repo + '" target="_blank" rel="noopener">GitHub 仓库</a>' +
      '<a class="btn" href="' + UPDATE_SRC[0].repo + '" target="_blank" rel="noopener">Gitee 仓库</a></div>' +
      '<div class="upd-log" id="updLog" hidden><div class="upd-log-head"><b>历史版本</b>' +
      '<span class="small muted">每个版本都能直接下载对应安装包</span>' +
      '<button class="btn sm ghost" id="updLogReload"><svg class="ic"><use href="#ic-refresh"/></svg>重新拉取</button></div>' +
      '<div class="upd-log-list" id="updLogList"><div class="about-empty">正在读取版本列表…</div></div></div>' +
      '</div></div>' +
      '</section>' +

      '<div class="about-grid about-grid-v3 about-grid-soft">' +
      '<section class="panel about-card"><div class="p-h"><span class="ic"><svg class="ic"><use href="#ic-info"/></svg></span>' +
      '<h3>软件与作者</h3></div><div class="p-b about-kv">' +
      '<div><span>软件名称</span><b>拾光 · 幼儿园班级工作台</b></div>' +
      '<div><span>作者</span><b>李晓静&陈虎飞</b></div>' +
      '<div><span>构建日期</span><b>' + esc(A.BUILD_DATE || '') + '</b></div>' +
      '<div><span>运行模式</span><b>单机本地运行 · 可离线使用</b></div>' +
      '</div></section>' +

      '<section class="panel about-card"><div class="p-h"><span class="ic"><svg class="ic"><use href="#ic-star"/></svg></span>' +
      '<h3>功能一览</h3></div><div class="p-b about-feature-list">' +
      '<span class="chip"><svg class="ic"><use href="#ic-flower"/></svg>小红花与表扬</span>' +
      '<span class="chip"><svg class="ic"><use href="#ic-group"/></svg>抽签与分组</span>' +
      '<span class="chip"><svg class="ic"><use href="#ic-timer"/></svg>倒计时</span>' +
      '<span class="chip"><svg class="ic"><use href="#ic-calendar"/></svg>点名与值日</span>' +
      '<span class="chip"><svg class="ic"><use href="#ic-gift"/></svg>礼物屋</span>' +
      '<span class="chip"><svg class="ic"><use href="#ic-cog"/></svg>主题与语音</span>' +
      '<div class="small muted" style="margin-top:10px">当前皮肤：' + esc(presetName) + ' · ' +
      (ap.mode === 'dark' ? '夜间' : ap.mode === 'auto' ? '跟随系统' : '日间') + '。班级名称、标志、宗旨与幸运元素请在「设置」里修改。</div>' +
      '</div></section>' +

      '<section class="panel about-card ab-mascot-card"><div class="p-h"><span class="ic"><svg class="ic"><use href="#ic-heart"/></svg></span>' +
      '<h3>认识光芽小拾</h3></div><div class="p-b about-mascot">' +
      '<img class="about-mascot-img" src="assets/brand/img/mascot-256.png" alt="吉祥物光芽小拾" loading="lazy" decoding="async">' +
      '<div class="about-mascot-txt"><b>光芽小拾</b>' +
      '<p>抱着小红花的小光芽，是拾光里的小精灵。谁被表扬、谁换到了礼物、谁被抽中，它都会跳出来一起高兴。</p>' +
      '<span class="chip"><svg class="ic"><use href="#ic-flower"/></svg>每给一朵花，它都会蹦出来</span>' +
      '</div></div></section>' +
      '</div>' +

      '<section class="panel about-logs"><div class="p-h"><span class="ic"><svg class="ic"><use href="#ic-warn"/></svg></span>' +
      '<h3>运行日志</h3><div class="right"><span class="small muted">本机保留最新 200 条</span>' +
      '<button class="btn sm danger" id="logClear"><svg class="ic"><use href="#ic-trash"/></svg>清空日志</button></div></div>' +
      '<div class="p-b"><div class="about-logtabs" id="logTabs">' +
      '<button type="button" data-log="op"' + (tab === 'op' ? ' class="on"' : '') + '>操作日志</button>' +
      '<button type="button" data-log="err"' + (tab === 'err' ? ' class="on"' : '') + '>错误日志</button>' +
      '</div><div class="about-loglist" id="logList" role="log" aria-live="polite">' + logHTML(tab) + '</div>' +
      '</div></section></div>';

    var ae1 = $('#aboutEditId', root);
    if (ae1) ae1.onclick = function () { A.state.stab = 'class'; A.go('setting'); };
    var ae2 = $('#aboutEditTheme', root);
    if (ae2) ae2.onclick = function () { A.state.stab = 'theme'; A.go('setting'); };

    var abBtn = $('#aboutBack', root);
    if (abBtn) abBtn.onclick = function () {
      document.body.classList.remove('about-open');
      if (window.Roles) {
        if (A.role === 'classroom') Roles.start('classroom');
        else if (A.role === 'parent') Roles.start('parent');
        else Roles.start('teacher');
      } else A.go('overview');
    };
    /* 日志标签只换列表，不重渲染整页：重渲染会把滚动位置打回页顶，
       长日志里想对照后面几条时体验极差。 */
    $$('#logTabs button', root).forEach(function (b) {
      b.onclick = function () {
        A.state.aboutTab = b.dataset.log;
        $$('#logTabs button', root).forEach(function (x) { x.classList.toggle('on', x === b); });
        var list = $('#logList', root);
        if (list) list.innerHTML = logHTML(b.dataset.log);
      };
    });
    /* 更新日志：点开才去拉清单，避免每次进关于页都打两个 API */
    var updLogBox = $('#updLog', root), updLogList = $('#updLogList', root);
    if (updLogBox && updLogList) {
      var loadRel = function (force) {
        if (!force && updLogList.dataset.done === '1') return;
        updLogList.dataset.done = '';
        updLogList.innerHTML = '<div class="about-empty">正在读取版本列表…</div>';
        fetchReleaseList().then(function (list) {
          A.state.aboutRels = list;
          updLogList.dataset.done = '1';
          updLogList.innerHTML = updLogHTML(list, window.APP_VERSION || App.VERSION);
          paintLogDl();
          bindLogDl();
          /* 没有远端资产的版本走「打开安装包目录」——安装包就在本机更新目录里 */
          Array.prototype.forEach.call(updLogList.querySelectorAll('[data-upd-act="open-local"]'), function (btn) {
            btn.onclick = function () { openDesktopDir(); };
          });
        });
      };
      var lgBtn = $('#updLogBtn', root);
      if (lgBtn) lgBtn.onclick = function () {
        updLogBox.hidden = !updLogBox.hidden;
        if (!updLogBox.hidden) loadRel(false);
      };
      var lgRe = $('#updLogReload', root);
      if (lgRe) lgRe.onclick = function () { loadRel(true); };
    }
    $('#logClear').onclick = function () {
      U.confirm('清空运行日志', '操作日志和错误日志都会删除，且不可恢复。孩子与积分数据不受影响。', function () {
        S.clearRunlog(); A.state.aboutTab = 'op';
        A.go('about'); U.toast('运行日志已清空', 'ok');
      }, '清空');
    };
    function bindUpd() {
      var box = $('#updState'), cur = A.state.aboutUpdate;      if (!box || !cur || !cur.asset) return;
      var again = box.querySelector('[data-upd-act="download"]');
      if (again) again.onclick = function () { startDownload(cur.asset, cur.tag, cur.href); };
      // 桌面壳下重试走 Rust 下载链路；安装 / 打开目录按钮只在桌面渲染出现。
      if (again && isDesktop()) again.onclick = function () { startDesktopDownload(cur.asset, cur.tag, cur.href); };
      var inst = box.querySelector('[data-upd-act="install"]');
      if (inst) inst.onclick = function () { installDesktop(cur.path); };
      var open = box.querySelector('[data-upd-act="open-dir"]');
      if (open) open.onclick = function () { openDesktopDir(); };
    }
    // 只刷新更新日志里的下载按钮，不重绘整个版本列表（保留滚动位置和展开状态）。
    function paintLogDl() {
      var box = $('#updLogList');
      if (!box) return;
      var rels = A.state.aboutRels || [];
      Array.prototype.forEach.call(box.querySelectorAll('[data-upd-act="log-download"]'), function (btn) {
        var rel = null;
        for (var i = 0; i < rels.length; i++) if (rels[i].tag === btn.dataset.tag) { rel = rels[i]; break; }
        if (!rel || !rel.asset) return;
        var p = logDlBtnParts(rel);
        btn.className = 'btn sm ' + p.cls;
        btn.disabled = !!p.disabled;
        btn.title = p.title;
        if (p.busy) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
        btn.innerHTML = '<svg class="ic"><use href="#' + p.ico + '"/></svg><span class="upd-dl-txt">' + esc(p.label) + '</span>';
        if (p.pct == null) btn.style.removeProperty('--upd-pct');
        else btn.style.setProperty('--upd-pct', p.pct + '%');
      });
    }
    function bindLogDl() {
      if (!updLogList) return;
      Array.prototype.forEach.call(updLogList.querySelectorAll('[data-upd-act="log-download"]'), function (btn) {
        btn.onclick = function () {
          var rels = A.state.aboutRels || [], rel = null;
          for (var i = 0; i < rels.length; i++) if (rels[i].tag === btn.dataset.tag) { rel = rels[i]; break; }
          if (!rel || !rel.asset) return;
          var dl = A.state.aboutLogDl;
          var same = dl && dl.tag === rel.tag && dl.assetName === rel.asset.name;
          if (same && dl.state === 'downloading') return;
          if (same && dl.state === 'done') { openDesktopDir(); return; }
          startLogDownload(rel);
        };
      });
    }
    function setState(next) {
      A.state.aboutUpdate = next;
      var box = $('#updState'), btn = $('#updCheck');
      if (box) box.innerHTML = updHTML(next);
      if (btn) btn.disabled = (next.state === 'checking' || next.state === 'downloading');
      bindUpd();
    }
    // 桌面操作后当场刷新日志面板，让埋点可见（网页版链路不调用）
    function refreshLog() {
      var list = $('#logList');
      if (list) list.innerHTML = logHTML(A.state.aboutTab || 'op');
    }
    // 浏览器沙箱不允许静默指定本地路径，也不允许自动运行 exe：
    // 用 <a download> 把安装包交给浏览器默认下载目录；跨源 download 属性可能被忽略而打开新页，
    // 因此 target=_blank 保证不覆盖当前应用界面，并在文案里提示手动下载。
    function startDownload(asset, tag, href) {
      setState({ state: 'downloading', tag: tag, href: href, asset: asset, src: asset.src });
      S.logOp('在线更新 · 开始下载 ' + asset.name);
      var a = document.createElement('a');
      a.href = asset.url; a.download = asset.name; a.target = '_blank'; a.rel = 'noopener';
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      var ok = true;
      try {
        if (typeof a.click === 'function') a.click();
        else a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      } catch (e) { ok = false; }
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      if (!ok) {
        S.logOp('在线更新 · 下载失败 · 浏览器拒绝下载请求');
        setState({ state: 'download_error', tag: tag, href: href, asset: asset,
          text: '浏览器未能发起下载，请手动打开仓库下载' });
        return;
      }
      // 原生下载由浏览器接管，页面无法读取完成事件；交给浏览器后即提示手动安装。
      setTimeout(function () {
        var cur = A.state.aboutUpdate;
        if (cur && cur.state === 'downloading' && cur.asset && cur.asset.name === asset.name) {
          S.logOp('在线更新 · 下载成功（已提交浏览器）' + asset.name);
          setState({ state: 'downloaded', tag: tag, href: href, asset: asset, src: asset.src });
        }
      }, 900);
    }

    /* —— 桌面壳专属链路：Rust 后端下载到 update 目录，前端只读真实进度 ——
       网页版永远不会进入这里；不自动安装，「立即安装」必须由用户点击。 */
    function desktopFail(gen, text, asset, tag, href) {
      if (gen !== updPoll.gen) return;
      stopUpdPoll();
      S.logOp('在线更新 · 下载失败 · ' + text);
      refreshLog();
      setState({ state: 'download_error', desktop: true, tag: tag, href: href,
        asset: asset, src: asset.src, text: text });
    }
    function desktopPoll(gen, asset, tag, href) {
      if (gen !== updPoll.gen || updPoll.busy) return;
      if (Date.now() > updPoll.deadline) {
        desktopFail(gen, '下载超时（超过 10 分钟未完成）', asset, tag, href);
        return;
      }
      updPoll.busy = true;
      tauriInvoke('download_status').then(function (s) {
        updPoll.busy = false;
        if (gen !== updPoll.gen) return;
        s = s || {};
        // 刚重新发起下载时后端可能残留上一次的 error，给一个短暂宽限期再判失败。
        if (s.state === 'error') {
          if (Date.now() - updPoll.startedAt < 1200) return;
          desktopFail(gen, errText(s.error), asset, tag, href);
          return;
        }
        if (s.state === 'done') {
          stopUpdPoll();
          S.logOp('在线更新 · 下载完成 ' + asset.name);
          refreshLog();
          setState({ state: 'downloaded', desktop: true, tag: tag, href: href, asset: asset,
            src: asset.src, percent: 100, path: String(s.path || '') });
          return;
        }
        var pct = Math.max(0, Math.min(100, Math.round(Number(s.percent) || 0)));
        var cur = A.state.aboutUpdate;
        if (!cur || cur.state !== 'downloading' || cur.percent !== pct) {
          setState({ state: 'downloading', desktop: true, tag: tag, href: href,
            asset: asset, src: asset.src, percent: pct });
        }
      }, function () {
        updPoll.busy = false;   // 单次轮询失败不判死，由总超时兜底
      });
    }
    function beginDesktopPoll(asset, tag, href) {
      var gen = updPoll.gen;
      updPoll.startedAt = Date.now();
      updPoll.deadline = updPoll.startedAt + DESKTOP_POLL_MAX;
      if (typeof MutationObserver === 'function') {
        updPoll.obs = new MutationObserver(function () {
          if (!document.getElementById('updState')) stopUpdPoll();
        });
        updPoll.obs.observe(document.body, { childList: true, subtree: true });
      }
      updPoll.timer = setInterval(function () { desktopPoll(gen, asset, tag, href); }, DESKTOP_POLL_MS);
      desktopPoll(gen, asset, tag, href);
    }
    function startDesktopDownload(asset, tag, href) {
      stopUpdPoll();
      var gen = updPoll.gen;
      setState({ state: 'downloading', desktop: true, tag: tag, href: href,
        asset: asset, src: asset.src, percent: 0 });
      function launch() {
        if (gen !== updPoll.gen) return;
        S.logOp('在线更新 · 开始下载 ' + asset.name);
        refreshLog();
        tauriInvoke('download_update', { url: asset.url, filename: asset.name }).then(function (ok) {
          if (gen !== updPoll.gen) return;
          if (ok === false) { desktopFail(gen, '桌面版未能启动下载', asset, tag, href); return; }
          beginDesktopPoll(asset, tag, href);
        }, function (e) {
          if (gen !== updPoll.gen) return;
          var msg = errText(e);
          // 后端确实有下载在跑（例如开机自检自动下载）：不报错，直接接着轮询它的进度。
          // 若旧任务已经卡死，后端会在 20 秒无进度后允许新任务接管，所以这里仍走 download_update 而不是干等。
          if (/已有下载任务进行中/.test(msg)) {
            S.logOp('在线更新 · 沿用正在进行的下载 ' + asset.name);
            refreshLog();
            beginDesktopPoll(asset, tag, href);
            return;
          }
          desktopFail(gen, msg, asset, tag, href);
        });
      }
      // 开机自检已经下好同一个安装包时，直接把「已下载」状态接过来，不再重复下载 20 多 MB。
      tauriInvoke('download_status').then(function (s) {
        if (gen !== updPoll.gen) return;
        s = s || {};
        var doneName = String(s.path || '').split(/[\\/]/).pop();
        if (s.state === 'done' && doneName && doneName.toLowerCase() === String(asset.name).toLowerCase()) {
          stopUpdPoll();
          S.logOp('在线更新 · 下载完成 ' + asset.name);
          refreshLog();
          setState({ state: 'downloaded', desktop: true, tag: tag, href: href, asset: asset,
            src: asset.src, percent: 100, path: String(s.path || '') });
          return;
        }
        launch();
      }, function () { launch(); });
    }
    function installDesktop(path) {
      if (!path) { U.toast('安装包路径不可用，请打开目录手动安装', 'bad'); return; }
      tauriInvoke('install_update', { path: path }).then(function (ok) {
        if (ok === false) { U.toast('安装程序启动失败，请打开目录手动运行', 'bad'); return; }
        S.logOp('在线更新 · 已启动安装程序（等待 UAC 确认）');
        refreshLog();
        U.toast('安装程序已启动，请在 UAC 弹窗点「是」', 'ok');
      }, function (e) {
        S.logOp('在线更新 · 安装程序启动失败 · ' + errText(e));
        refreshLog();
        U.toast('安装程序启动失败，请打开目录手动运行', 'bad');
      });
    }
    function openDesktopDir() {
      tauriInvoke('open_update_dir').then(function (ok) {
        if (ok === false) { U.toast('打开更新目录失败', 'bad'); return; }
        S.logOp('在线更新 · 已打开更新目录');
        refreshLog();
        U.toast('已打开更新目录', 'ok');
      }, function (e) {
        S.logOp('在线更新 · 打开目录失败 · ' + errText(e));
        refreshLog();
        U.toast('打开更新目录失败', 'bad');
      });
    }

    /* —— 更新日志单版本下载：同样走 Rust 下载队列，状态直接显示在被点击的下载按钮中 —— */
    function logDlFail(gen, text, rel) {
      if (gen !== logPoll.gen) return;
      stopLogPoll();
      var name = rel && rel.asset ? rel.asset.name : '';
      A.state.aboutLogDl = { tag: rel ? rel.tag : '', assetName: name, url: '', state: 'error', percent: 0, error: text };
      S.logOp('在线更新 · 下载失败 · ' + text);
      refreshLog();
      paintLogDl();
      U.toast('下载失败：' + text, 'bad');
    }
    function logPollTick(gen, tag, assetName) {
      if (gen !== logPoll.gen || logPoll.busy) return;
      if (!document.getElementById('updLogList')) { stopLogPoll(); return; }
      if (Date.now() > logPoll.deadline) {
        logDlFail(gen, '下载超时（超过 10 分钟未完成）', { tag: tag, asset: { name: assetName } });
        return;
      }
      logPoll.busy = true;
      tauriInvoke('download_status').then(function (s) {
        logPoll.busy = false;
        if (gen !== logPoll.gen) return;
        s = s || {};
        if (s.state === 'error') {
          if (Date.now() - logPoll.startedAt < 1200) return;
          logDlFail(gen, errText(s.error), { tag: tag, asset: { name: assetName } });
          return;
        }
        if (s.state === 'done') {
          stopLogPoll();
          A.state.aboutLogDl = { tag: tag, assetName: assetName, url: '', state: 'done', percent: 100, path: String(s.path || '') };
          S.logOp('在线更新 · 下载完成 ' + assetName);
          refreshLog();
          paintLogDl();
          return;
        }
        var pct = Math.max(0, Math.min(100, Math.round(Number(s.percent) || 0)));
        var dl = A.state.aboutLogDl;
        if (dl && dl.tag === tag && dl.assetName === assetName && dl.state === 'downloading' && dl.percent !== pct) {
          dl.percent = pct;
          paintLogDl();
        }
      }, function () {
        logPoll.busy = false;   // 单次轮询失败不判死，由总超时兜底
      });
    }
    function beginLogPoll(gen, tag, assetName) {
      logPoll.startedAt = Date.now();
      logPoll.deadline = logPoll.startedAt + DESKTOP_POLL_MAX;
      if (logPoll.timer) { clearInterval(logPoll.timer); logPoll.timer = null; }
      logPoll.timer = setInterval(function () { logPollTick(gen, tag, assetName); }, DESKTOP_POLL_MS);
      logPollTick(gen, tag, assetName);
    }
    function startLogDownload(rel) {
      var a = rel.asset;
      if (!a || !isDesktop()) return;
      var mainDl = A.state.aboutUpdate;
      if (mainDl && mainDl.state === 'downloading') {
        U.toast('已有下载任务进行中，请等待完成', 'warn');
        return;
      }
      stopLogPoll();
      var gen = ++logPoll.gen;
      A.state.aboutLogDl = { tag: rel.tag, assetName: a.name, url: a.url, state: 'downloading', percent: 0 };
      paintLogDl();
      function launch() {
        if (gen !== logPoll.gen) return;
        S.logOp('在线更新 · 开始下载 ' + a.name);
        refreshLog();
        tauriInvoke('download_update', { url: a.url, filename: a.name }).then(function (ok) {
          if (gen !== logPoll.gen) return;
          if (ok === false) { logDlFail(gen, '桌面版未能启动下载', rel); return; }
          beginLogPoll(gen, rel.tag, a.name);
        }, function (e) {
          if (gen !== logPoll.gen) return;
          var msg = errText(e);
          if (/已有下载任务进行中/.test(msg)) {
            logPoll.gen++;
            A.state.aboutLogDl = null;
            paintLogDl();
            U.toast('已有下载任务进行中，请等待完成', 'warn');
            return;
          }
          logDlFail(gen, msg, rel);
        });
      }
      // 同一版本后端已完成时直接标完成；真正发起下载仍交给 download_update（卡死任务可被后端接管）。
      tauriInvoke('download_status').then(function (s) {
        if (gen !== logPoll.gen) return;
        s = s || {};
        var doneName = String(s.path || '').split(/[\\/]/).pop();
        if (s.state === 'done' && doneName && doneName.toLowerCase() === String(a.name).toLowerCase()) {
          stopLogPoll();
          A.state.aboutLogDl = { tag: rel.tag, assetName: a.name, url: '', state: 'done', percent: 100, path: String(s.path || '') };
          S.logOp('在线更新 · 下载完成 ' + a.name);
          refreshLog();
          paintLogDl();
          return;
        }
        launch();
      }, function () { launch(); });
    }

    // 从其它页面返回关于页时若仍在下载，重启只读轮询，不重复发起下载。
    if (isDesktop() && st && st.desktop && st.state === 'downloading' && st.asset && !updPoll.timer) {
      beginDesktopPoll(st.asset, st.tag, st.href);
    }
    if (isDesktop() && A.state.aboutLogDl && A.state.aboutLogDl.state === 'downloading' && !logPoll.timer) {
      beginLogPoll(logPoll.gen, A.state.aboutLogDl.tag, A.state.aboutLogDl.assetName);
    }
    bindUpd();
    $('#updCheck').onclick = function () {
      var cur = A.state.aboutUpdate;
      if (cur && (cur.state === 'checking' || cur.state === 'downloading')) return;
      var ldl = A.state.aboutLogDl;
      if (ldl && ldl.state === 'downloading') { U.toast('已有下载任务进行中，请等待完成', 'warn'); return; }
      setState({ state: 'checking' });
      tryUpdate(0).then(function (r) {
        var rel = r.release;
        if (verCmp(rel.tag, v) <= 0) {
          S.logOp('检测更新 · 已是最新版本');
          setState({ state: 'latest', version: v });
          return;
        }
        S.logOp('检测更新 · 发现新版本 ' + rel.tag);
        if (!r.asset) {
          S.logOp('在线更新 · 仓库暂未提供安装包 ' + rel.tag);
          setState({ state: 'new', tag: rel.tag, href: rel.href, src: rel.src });
          return;
        }
        setState({ state: 'new', tag: rel.tag, href: rel.href, src: r.asset.src, asset: r.asset });
        setTimeout(function () {
          var s = A.state.aboutUpdate;
          if (s && s.state === 'new' && s.asset) {
            if (isDesktop()) startDesktopDownload(r.asset, rel.tag, rel.href);
            else startDownload(r.asset, rel.tag, rel.href);
          }
        }, 500);
      }, function (err) {
        var http = /^HTTP/.test((err && err.message) || '');
        var text = http
          ? '暂时取不到版本信息，请手动打开仓库查看'
          : '当前环境不允许联网检测，请手动打开仓库查看';
        S.logOp('检测更新失败 · ' + text);
        setState({ state: 'error', text: text });
      });
    };
  };
})();
