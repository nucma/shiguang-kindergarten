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

    root.innerHTML = head('兑换台', '礼品按大红花定价，各班合成比不同，实际难度自动不同',
      gseg(A.grade) +
      '<select class="sel" id="gk" style="width:132px">' + kids.map(function (k) {
        return '<option value="' + k.id + '"' + (k.id === cur ? ' selected' : '') + '>' + esc(k.name) + ' · ' + S.balance(k.id) + ' 朵</option>';
      }).join('') + '</select>' +
      '<button class="btn" id="gAdd"><svg class="ic"><use href="#ic-plus"/></svg>加礼品</button>');

    if (!c) { root.innerHTML += '<div class="empty">先在名册里添加孩子</div>'; return; }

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
        '<div class="row"><span class="ico" style="background:' + t.bg + ';color:' + t.c + '">' +
        '<svg class="ic"><use href="#ic-' + g.icon + '"/></svg></span>' +
        '<span class="chip" style="background:' + t.bg + ';color:' + t.c + '">' + t.n + '</span>' +
        (!open ? '<span class="chip bad">' + g0.label + '未开放</span>' : '') +
        (stockOut ? '<span class="chip bad">缺货</span>' : '') +
        (weekFull ? '<span class="chip warn">本周满</span>' : '') +
        '</div>' +
        '<div><div class="nm">' + esc(g.name) + '</div>' +
        '<div class="price"><b>' + g.costBig + '</b> 朵大红花' +
        (honorCut ? '<span class="chip warn" style="margin-left:4px">' + g0.label + '折扣</span>' : '') + '</div>' +
        '<div class="small muted">= ' + cost + ' 朵小红花' + (g.weeklyLimit ? ' · 每周 ' + g.weeklyLimit + ' 个名额' : '') +
        (g.type === 'item' ? ' · 库存 ' + g.stock : '') + '</div></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="small muted">' + (bal >= cost ? '可以换了' : '还差 ' + (cost - bal) + ' 朵') + '</div>' +
        '<button class="btn sm primary" data-go' + (can ? '' : ' disabled') + '>兑换</button>' +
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
    var instant = S.curGrade().instantRedeem !== false && g.fulfill === 'now';
    U.modal({
      title: '确认兑换', icon: 'gift',
      body: '<div class="row" style="gap:16px">' + av(c, 'lg') +
        '<div><div style="font-size:16px;font-weight:600">' + esc(c.name) + ' 兑换 ' + esc(g.name) + '</div>' +
        '<div class="small muted">扣 ' + cost + ' 朵小红花（' + g.costBig + ' 朵大红花）· 剩余 ' +
        (S.balance(cid) - cost) + ' 朵</div></div></div>' +
        (!instant ? '<div class="small muted mt12">这是一张<b>预约券</b>：现在扣花，兑现时再标记为已完成。</div>' : ''),
      buttons: [
        { label: '再想想', cls: 'ghost' },
        {
          label: '确认兑换', cls: 'primary', onClick: function () {
            var r = S.redeem(cid, gid);
            if (!r.ok) { U.toast(r.msg, 'bad'); return false; }
            U.toast('兑换成功，扣 ' + cost + ' 朵小红花' + (r.rec.instant ? '，当场兑现' : '，已记入待兑现'), 'ok');
            after && after();
            coupon(c, g, r.rec);
          }
        }
      ]
    });
  }

  /* 兑换券底部的大红花：直接内联路径 + 明确宽高，不靠 <use> 引 sprite / 父级 font-size：
     <use> 在打印、另存 PDF 或部分内核里会被裁掉半朵，内联后各端尺寸一致 */
  function couponFlower(size) {
    var p = (window.ICONS && window.ICONS.flowerBig) || '';
    var open = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true" style="display:block;overflow:visible">';
    if (!p) return open + '<use href="#ic-flowerBig"/></svg>';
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
      values: g || { type: 'item', costBig: 3, stock: 10, weeklyLimit: 0, fulfill: 'now', grades: ['tuo', 'small', 'mid', 'big'], icon: 'gift' },
      fields: [
        { k: 'name', label: '名称', req: true, ph: '例：当小班长一天' },
        { k: 'type', label: '类型', type: 'select', options: [{ v: 'item', l: '实物（有库存）' }, { v: 'honor', l: '荣誉（成本 0）' }, { v: 'activity', l: '活动' }] },
        { k: 'costBig', label: '价格（朵大红花）', type: 'number', min: 1, req: true, help: '各班按合成比自动折算成小红花' },
        { k: 'stock', label: '库存', type: 'number', help: '荣誉类填 0 表示不限' },
        { k: 'weeklyLimit', label: '每周名额', type: 'number', help: '0 = 不限。荣誉类一定要限额' },
        { k: 'fulfill', label: '兑现方式', type: 'select', options: [{ v: 'now', l: '当场给' }, { v: 'later', l: '预约券（延后兑现）' }] },
        { k: 'icon', label: '图标', type: 'icon', full: true },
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
      '<div class="small muted mt12">期末写成长档案时，这一栏直接就是素材。</div></div></div>' +
      '</div>' +

      '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-warn"/></svg></span><h3>连续 3 天没被点名</h3>' +
      '<div class="right"><span class="small muted">' + zero.length + ' 人</span></div></div><div class="p-b">' +
      (zero.length ? '<div class="tl">' + zero.map(function (z) {
        return '<div class="it"><span class="tm">' + (z.days == null ? '从未' : z.days + ' 天') + '</span>' + av(z.child, 'sm') +
          '<span class="bd"><div class="rs">' + esc(z.child.name) + '</div>' +
          '<div class="mt"><span class="chip">' + S.curGrade().label + '</span>' +
          '<span class="muted">共 ' + S.balance(z.child.id) + ' 朵</span></div></span>' +
          '<button class="btn sm" data-g="' + z.child.id + '">给一朵</button></div>';
      }).join('') + '</div>' : '<div class="small muted">没有，很好。</div>') +
      '<div class="small muted mt12">安静的孩子最容易一年下来一次都没被叫到名字。这份名单是红花系统最值钱的输出。</div>' +
      '</div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-users"/></svg></span><h3>明细</h3>' +
      '<div class="right"><span class="small muted">' + kids.length + ' 人</span></div></div>' +
      '<div class="p-b" style="padding:8px 8px;max-height:420px;overflow:auto">' +
      '<table class="tbl"><thead><tr><th>孩子</th><th>年级</th><th class="num">小红花</th><th class="num">大红花</th>' +
      '<th class="num">今日</th><th>最近一次</th></tr></thead><tbody>' +
      kids.slice().sort(function (a, b) { return S.balance(b.id) - S.balance(a.id); }).map(function (c) {
        var last = S.lastGain(c.id);
        return '<tr data-k="' + c.id + '"><td><div class="row tight">' + av(c, 'sm') + '<span>' + esc(c.name) + '</span></div></td>' +
          '<td><span class="chip">' + S.curGrade().label + '</span></td>' +
          '<td class="num">' + S.balance(c.id) + '</td><td class="num">' + S.bigOf(c.id) + '</td>' +
          '<td class="num">' + S.todayCount(c.id) + '</td>' +
          '<td class="small muted">' + (last ? U.relTime(last.at) + ' · ' + esc(last.reason || '') : '—') + '</td></tr>';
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
      '<button class="btn ghost" id="kArch">停用的</button>');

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
    U.form({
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
    var tab = A.state.stab || 'class';
    var tabs = [['class', '班级'], ['grade', '分年龄规则'], ['tag', '理由标签'], ['duty', '值日项目'],
    ['gift', '礼品库'], ['rule', '签到与值日'], ['safe', '安全与设备'], ['parent', '家长口令'],
    ['icon', '图标与背景'], ['store', '存储'], ['data', '备份']];

    root.innerHTML = head('设置', '所有内容都能改 · 改完立即生效', '');
    root.innerHTML += '<div class="row" style="margin-bottom:16px">' + tabs.map(function (t) {
      return '<button class="btn sm' + (tab === t[0] ? ' primary' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';

    var box = document.createElement('div');
    root.appendChild(box);
    $$('[data-tab]', root).forEach(function (b) {
      b.onclick = function () { A.state.stab = b.dataset.tab; A.go('setting'); };
    });
    render(box);

    function render(el) {
      if (tab === 'class') el.innerHTML = tabClass();
      else if (tab === 'grade') el.innerHTML = tabGrade();
      else if (tab === 'tag') el.innerHTML = tabTag();
      else if (tab === 'duty') el.innerHTML = tabDuty();
      else if (tab === 'gift') el.innerHTML = tabGift();
      else if (tab === 'rule') el.innerHTML = tabRule();
      else if (tab === 'safe') el.innerHTML = tabSafe();
      else if (tab === 'parent') el.innerHTML = tabParent();
      else if (tab === 'icon') el.innerHTML = tabIcon();
      else if (tab === 'store') el.innerHTML = tabStore();
      else el.innerHTML = tabData();
      bind(el);
    }

    /* ---- 班级 ---- */
    function tabClass() {
      var m = S.db.meta, lv = S.curLevel();
      return '<div class="panel"><div class="p-h"><h3>班级信息</h3></div><div class="p-b">' +
        '<div class="fgrid">' +
        '<div class="field"><label>班级名</label><input class="inp" id="m_cn" value="' + esc(m.className) + '"></div>' +
        '<div class="field"><label>园所</label><input class="inp" id="m_sc" value="' + esc(m.school || '') + '"></div>' +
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
        '<div class="small mt8" style="color:var(--warn)">全系统按这个班走一套规则：合成比、每日上限、值日开放、礼品开放、荣誉折扣都会跟着变。</div>' +
        '</div>' +
        '<div class="row mt12"><button class="btn primary" id="mSave">保存</button>' +
        '<span class="small muted">班级名会显示在红花树的木牌上</span></div>' +
        '</div></div>' +
        '<div class="panel"><div class="p-h"><h3>教师</h3><div class="right"><button class="btn sm" id="tAdd">添加</button></div></div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>姓名</th><th>角色</th><th></th></tr></thead><tbody>' +
        S.db.teachers.map(function (t) {
          return '<tr><td>' + esc(t.name) + '</td><td class="small muted">' + esc(t.role || '') + '</td>' +
            '<td style="text-align:right"><button class="btn sm ghost" data-tdel="' + t.id + '"><svg class="ic"><use href="#ic-trash"/></svg></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    /* ---- 分年龄规则 ---- */
    function tabGrade() {
      var gs = S.db.config.grades;
      return '<div class="panel"><div class="p-h"><h3>三个年级各一套参数</h3></div>' +
        '<div class="p-b small muted" style="padding-bottom:0">合成比 = 几朵小红花换一朵大红花。这是全系统唯一需要按年龄调的数字，它一改，所有礼品的实际难度跟着变。</div>' +
        '<div class="p-b"><table class="tbl"><thead><tr><th>年级</th><th>合成比</th><th>每日上限</th><th>连点确认</th><th>当场兑现</th><th>荣誉折扣</th><th></th></tr></thead><tbody>' +
        ['tuo', 'small', 'mid', 'big'].map(function (k) {
          var g = gs[k];
          return '<tr><td><b>' + g.label + '</b><div class="small muted">' + g.age + '</div></td>' +
            '<td><input class="inp" data-gr="' + k + ':mergeRatio" type="number" value="' + g.mergeRatio + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td><input class="inp" data-gr="' + k + ':dailyLimit" type="number" value="' + g.dailyLimit + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td><label class="sw"><input type="checkbox" data-gr="' + k + ':tapConfirm"' + (g.tapConfirm ? ' checked' : '') + '><i></i></label></td>' +
            '<td><label class="sw"><input type="checkbox" data-gr="' + k + ':instantRedeem"' + (g.instantRedeem ? ' checked' : '') + '><i></i></label></td>' +
            '<td><input class="inp" data-gr="' + k + ':honorRatio" type="number" step="0.1" min="0.1" max="2" value="' + g.honorRatio + '" style="width:60px;min-height:32px;padding:4px 8px"></td>' +
            '<td class="small muted" style="max-width:220px">' + esc(g.note) + '</td></tr>';
        }).join('') + '</tbody></table>' +
        '<div class="row mt12"><button class="btn primary" id="gSave">保存</button>' +
        '<span class="small muted">每日上限只在超过时提醒，不阻止老师加分</span></div>' +
        '</div></div>';
    }

    /* ---- 理由标签 ---- */
    function tabTag() {
      return '<div class="panel"><div class="p-h"><h3>理由标签</h3>' +
        '<div class="right"><button class="btn sm" id="tgAdd"><svg class="ic"><use href="#ic-plus"/></svg>添加</button></div></div>' +
        '<div class="p-b small muted" style="padding-bottom:0">每次加花都打一个标签。期末这一点点麻烦，换回来的是现成的成长档案。</div>' +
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
        }).join('') + '</tbody></table></div>' +
        '<div class="p-b tight small muted" style="border-top:1px solid var(--line2)">' +
        '当前四项：收发餐巾纸、收小毛巾（小班起）· 擦桌子（中班起）· 扫地（大班起）。' +
        '想让小班也扫地，直接在上面勾选。</div></div>';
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
        }).join('') + '</tbody></table></div>' +
        '<div class="p-b tight small muted" style="border-top:1px solid var(--line2)">' +
        '价格统一用<b>大红花</b>标，系统按各年级合成比自动折算。荣誉类建议务必设周名额。</div></div>';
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
        '<div class="small muted mt8">连续天数每到一档就发一次；同一档同一个孩子不会重复发。填 0 表示这一档不给。' +
        '结算在签到页点「结算今日奖励」，或打开签到页时自动结算昨天。</div>' +
        '</div>' +
        '<div class="mt12"><label class="sw"><input type="checkbox" id="a_ln"' + (a.lateNoPunish ? ' checked' : '') + '><i></i><span>迟到与请假不扣花</span></label></div>' +
        '<div class="row mt12"><button class="btn primary" id="aSave">保存</button></div>' +
        '<div class="small muted mt8">说明：早到与全勤的花由系统自动结算，不需要老师手动加。</div>' +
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
      return '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-lock"/></svg></span><h3>教师口令</h3></div>' +
        '<div class="p-b"><div class="fgrid">' +
        '<div class="field"><label>现在的口令</label><input class="inp" id="p_old" type="password" autocomplete="off"></div>' +
        '<div class="field"><label>新口令</label><input class="inp" id="p_new" type="password" autocomplete="off"></div>' +
        '</div>' +
        '<div class="row mt12"><button class="btn primary" id="pSave">修改口令</button>' +
        '<span class="small muted">教师端是唯一能看到全班数据、能改规则的一端。默认 1234 请尽快换掉。</span></div>' +
        '</div></div>' +

        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-screen"/></svg></span><h3>教室端授权码</h3>' +
        '<div class="right"><span class="small muted">只给教室里那台设备</span></div></div>' +
        '<div class="p-b">' +
        '<div class="row" style="gap:24px">' +
        '<div><div class="small muted">当日码 · 仅今天有效</div>' +
        '<div class="codebox" id="codeDay">' + S.deviceCode(0) + '</div></div>' +
        '<div><div class="small muted">长期码 · 随时可用</div>' +
        '<div class="codebox" id="codeLong">' + S.deviceCode(null) + '</div></div>' +
        '</div>' +
        '<div class="small muted mt12">在教室那台设备上打开「教室端」，输入任意一个码、给设备起个名，即完成授权。' +
        '授权后可用 180 天。设备丢了、换新机器，在这里解除绑定，那台机器就进不去了。</div>' +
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
        '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-sticker"/></svg></span><h3>图标</h3>' +
        '<div class="right"><span class="small muted">共 ' + U.ICON_NAMES.length + ' 个 · 点任意一个可替换</span></div></div>' +
        '<div class="p-b"><div class="icongrid">' + U.ICON_NAMES.map(function (n) {
          return '<div class="icocell' + (custom[n] ? ' custom' : '') + '" data-ic="' + n + '">' +
            '<span class="ic" style="font-size:21px;color:var(--ink2)"><svg><use href="#ic-' + n + '"/></svg></span>' +
            '<span class="small muted">' + n + '</span></div>';
        }).join('') + '</div></div>' +
        '<div class="p-b small muted" style="border-top:1px solid var(--line2);line-height:1.8">' +
        '现在这套默认是 <b>Remix Icon 4.5</b>（Apache 2.0，已内置在本机，离线可用）。<br>' +
        '想换成 iconfont.cn 的图标：在 iconfont 选中图标 → 复制 SVG 代码 → 点上面任意一个格子 → 粘贴保存，立刻生效。' +
        '带绿点的表示已经被替换过。</div></div>';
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
        '记账与名册 <b>' + fmtKB(u.main) + '</b>　照片与背景 <b>' + fmtKB(u.media) + '</b>（' + u.count + ' 张，其中签到留痕 ' + u.photos + ' 张）<br>' +
        '照片存在独立的图片库里：<b>写满了只会丢照片，记账数据永远能保存</b>。' +
        '</div>' +
        (pct > 70 ? '<div class="warn mt12" style="background:var(--gold-soft,#F6EEDC);border-color:#E3C27E">' +
          '空间吃紧。建议先「导出备份」，再清理照片。</div>' : '') +
        '</div></div>' +

        '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-camera"/></svg></span><h3>照片保留策略</h3></div>' +
        '<div class="p-b">' +
        '<div class="field"><label>签到照片保留天数（0 = 不保存照片，只记时间与方式）</label>' +
        '<input class="inp" id="st_days" type="number" min="0" max="30" value="' + days + '"></div>' +
        '<div class="small muted mt8" style="line-height:1.8">' +
        '摄像头签到拍的留痕照是最占空间的东西。设成 3 天足够回溯争议，设成 0 则完全不占空间。<br>' +
        '照片尺寸已压到 160px / 质量 0.55，单张约 15 KB。</div>' +
        '<div class="row mt12"><button class="btn primary" id="st_save">保存</button>' +
        '<button class="btn" id="st_prune">立即清理过期照片</button></div>' +
        '</div></div>' +

        '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-trash"/></svg></span><h3>清理</h3></div>' +
        '<div class="p-b">' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' +
        '<button class="btn" id="st_cp"><svg class="ic"><use href="#ic-camera"/></svg>删掉全部签到照片</button>' +
        '<button class="btn" id="st_ca"><svg class="ic"><use href="#ic-trash"/></svg>删掉全部照片（含头像/背景）</button>' +
        '</div>' +
        '<div class="small muted mt8">只删图片，不动任何积分与记录。删掉后头像自动回退成姓名末字。</div>' +
        '</div></div>';
    }

    /* ---- 备份 ---- */
    function tabData() {
      var n = {
        c: S.db.children.length, l: S.db.ledger.length, a: S.db.attendance.length,
        d: S.db.dutyLog.length, r: S.db.redeems.length
      };
      return '<div class="panel"><div class="p-h"><h3>数据</h3></div><div class="p-b">' +
        '<div class="row">' +
        '<span class="chip">孩子 ' + n.c + '</span><span class="chip">流水 ' + n.l + '</span>' +
        '<span class="chip">签到 ' + n.a + '</span><span class="chip">值日 ' + n.d + '</span>' +
        '<span class="chip">兑换 ' + n.r + '</span></div>' +
        '<div class="small muted mt12">全部数据存在这台设备的浏览器里，不上传任何服务器。' +
        '换设备或重装系统前，务必导出备份。</div>' +
        '<div class="row mt16">' +
        '<button class="btn primary" id="bExp"><svg class="ic"><use href="#ic-export"/></svg>导出备份</button>' +
        '<button class="btn" id="bImp"><svg class="ic"><use href="#ic-import"/></svg>导入备份</button>' +
        '<button class="btn ghost" id="bSeed">重置为示例数据</button>' +
        '<button class="btn danger" id="bClr">清空全部</button>' +
        '</div></div></div>';
    }

    /* ---- 绑定 ---- */
    function bind(el) {
      var q = function (s) { return $(s, el); };
      if (q('#mSave')) q('#mSave').onclick = function () {
        S.db.meta.className = q('#m_cn').value.trim() || '班级';
        S.db.meta.school = q('#m_sc').value.trim();
        S.db.config.term.name = q('#m_tn').value.trim();
        S.db.config.term.start = q('#m_ts').value || S.today();
        S.db.config.term.carryOver = q('#m_tc').value !== 'clear';
        S.save(); U.toast('已保存'); A.go('setting');
      };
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
        U.download('红花备份_' + S.today() + '.json', S.exportJSON());
      };
      if (q('#bImp')) q('#bImp').onclick = function () {
        U.pickFile(function (txt) {
          try { S.importJSON(txt); U.toast('导入成功', 'ok'); A.go('tree'); }
          catch (e) { U.toast('导入失败：' + e.message, 'bad'); }
        });
      };
      if (q('#bSeed')) q('#bSeed').onclick = function () {
        U.confirm('重置为示例数据', '当前所有数据会被示例数据覆盖。', function () {
          S.reset(); U.toast('已重置'); A.go('tree');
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
      /* 教师口令 */
      if (q('#pSave')) q('#pSave').onclick = function () {
        var o = q('#p_old').value.trim(), n = q('#p_new').value.trim();
        if (!n) { U.toast('新口令不能为空', 'bad'); return; }
        if (!S.setPin(o, n)) { U.toast('原口令不对', 'bad'); return; }
        U.toast('口令已修改', 'ok'); A.go('setting');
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
     关于 / 版本 / 检测更新 / 运行日志
     ========================================================= */
  A.pages.about = function (root) {
    var VER = A.VERSION || '1.0.0', BUILD = A.BUILD_DATE || '', AUTHOR = A.AUTHOR || '';
    var VER_KEY = 'sg_app_version';
    var installed = '1.0.0';
    try { installed = localStorage.getItem(VER_KEY) || '1.0.0'; } catch (e) {}

    var CHANGELOG = [
      { v: '1.2.0', d: '2026-12-16', items: ['全屏倒计时改成跑道上的十二生肖：小动物随剩余时间向前跑，到终点蹦跳撒花', '十二生肖头像可点选切换并记住选择（兔/虎/龙/鼠/牛/蛇/马/羊/猴/鸡/狗/猪）', '倒计时支持暂停、±30 秒、暗色主题'] },
      { v: '1.1.0', d: '2026-12-15', items: ['在园动态改为一人一卡片 + 草稿提交（防点错）', '教室大屏免验证进入，首次选年级段、可手动切换', '移除心情/交接班/物品代管', '各页排版与无障碍优化'] },
      { v: '1.0.0', d: '2026-12-01', items: ['幼儿视图大脸墙、积分明细、班级工作台首版'] }
    ];
    function fmt(t) {
      var d = new Date(t);
      function p(n) { return n < 10 ? '0' + n : '' + n; }
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    }
    function logsHTML() {
      var logs = A.logs ? A.logs() : [];
      if (!logs.length) return '<div class="small muted">还没有运行日志。</div>';
      return '<div class="ab-log">' + logs.slice(0, 60).map(function (l) {
        return '<div class="ab-log-row"><span class="ab-log-t">' + fmt(l.t) + '</span>' +
          '<span class="ab-log-a">' + esc(l.action) + '</span>' +
          '<span class="ab-log-d">' + esc(l.detail || '') + '</span></div>';
      }).join('') + '</div>';
    }

    root.innerHTML = head('关于', '应用信息 · 版本与运行日志', '') +
      '<div class="grid2">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>应用信息</h3></div>' +
      '<div class="p-b"><div class="ab-hero">' +
      '<div class="ab-logo"><svg class="ic"><use href="#ic-flowerBig"/></svg></div>' +
      '<div><div class="ab-title">拾光 · 幼儿园班级工作台</div>' +
      '<div class="ab-sub">拾起每一次被肯定的光</div></div></div>' +
      '<table class="ab-info">' +
      '<tr><td>作者</td><td>' + esc(AUTHOR) + '</td></tr>' +
      '<tr><td>当前版本</td><td>v' + esc(VER) + '</td></tr>' +
      '<tr><td>构建日期</td><td>' + esc(BUILD) + '</td></tr>' +
      '<tr><td>本地安装版本</td><td>v' + esc(installed) + '</td></tr>' +
      '<tr><td>数据存储</td><td>本机浏览器 localStorage</td></tr>' +
      '</table></div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-refresh"/></svg></span><h3>检测更新</h3></div>' +
      '<div class="p-b"><div id="abUpdate">' +
      '<div class="small muted">对比本机版本与当前应用版本，查看更新内容。</div>' +
      '</div><button class="btn primary mt12" id="abCheck"><svg class="ic"><use href="#ic-refresh"/></svg>检测更新</button>' +
      '<div class="ab-changelog mt16">' + CHANGELOG.map(function (c) {
        return '<div class="ab-cl"><div class="ab-cl-h">v' + esc(c.v) + ' <span class="muted">' + esc(c.d) + '</span></div>' +
          '<ul>' + c.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>';
      }).join('') + '</div></div></div></div>' +

      '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-timer"/></svg></span><h3>运行日志</h3>' +
      '<div class="right"><button class="btn sm ghost" id="abClearLog">清空日志</button></div></div>' +
      '<div class="p-b"><div id="abLogs">' + logsHTML() + '</div>' +
      '<div class="small muted mt8">记录最近 ' + (A.LOG_MAX || 200) + ' 条页面切换与关键操作，仅存本机。</div></div></div>';

    $('#abCheck').onclick = function () {
      var box = $('#abUpdate');
      if (installed === VER) {
        box.innerHTML = '<div class="ab-ok"><svg class="ic"><use href="#ic-check"/></svg> 已是最新版本 v' + esc(VER) + '</div>';
      } else {
        box.innerHTML = '<div class="ab-new">发现新版本 v' + esc(VER) + '（本机 v' + esc(installed) + '）<br>' +
          '<span class="small muted">当前应用已是最新代码，点击可将本机版本标记更新。</span></div>' +
          '<button class="btn sm mt8" id="abMark">标记为已更新</button>';
        var mark = $('#abMark');
        if (mark) mark.onclick = function () {
          try { localStorage.setItem(VER_KEY, VER); } catch (e) {}
          A.go('about');
        };
      }
      if (A.log) A.log('检测更新', installed + ' → ' + VER);
    };
    $('#abClearLog').onclick = function () {
      U.confirm('清空运行日志', '清空后不可恢复。', function () {
        if (A.clearLogs) A.clearLogs();
        if (A.log) A.log('系统', '运行日志已清空');
        A.go('about');
      }, '清空');
    };
  };
})();
