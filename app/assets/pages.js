/* =========================================================
   pages.js · 签到 / 值日 / 随机选人 / 随机分组 / 工具箱
   ========================================================= */
(function () {
  var S = Store, U = UI, A = App, esc = UI.esc, $ = UI.$, $$ = UI.$$;
  var av = A.avatar, head = A.pageHead, gseg = A.gradeSeg, bseg = A.bindGradeSeg;

  /* =========================================================
     每日签到
     ========================================================= */
  A.pages.attend = function (root) {
    var date = A.state.date || S.today();
    var kids = S.activeChildren(A.grade);
    var acfg = S.db.config.attendance;
    var recs = {};
    S.attOf(date).forEach(function (a) { recs[a.childId] = a; });

    function paint() { A.go('attend'); }

    var THROAT = [['ok', '正常'], ['red', '咽红'], ['red2', '咽红已告知'], ['other', '其他']];
    var HAND = [['ok', '正常'], ['rash', '有疹'], ['cut', '有破损']];
    var STLABEL = { none: '未到', ok: '到园', late: '迟到', leave: '请假' };
    var ORDER = { none: 0, late: 1, leave: 2, ok: 3 };
    var CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

    function labelOf(list, v) {
      for (var i = 0; i < list.length; i++) if (list[i][0] === v) return list[i][1];
      return list[0][1];
    }
    function statusOf(r) {
      var s = r && r.status;
      return s === 'ok' || s === 'late' || s === 'leave' ? s : 'none';
    }
    function sub2Of(r, st) {
      return st === 'none' ? '待签到 · 晨检待填'
        : (r.method === 'face' ? '摄像头签到' : '手动签到') + (r.at ? ' · ' + r.at : '');
    }
    function setChipText(chip, text) {
      var ns = chip.childNodes;
      for (var i = 0; i < ns.length; i++) {
        if (ns[i].nodeType === 3) { ns[i].nodeValue = text; return; }
      }
      chip.appendChild(document.createTextNode(text));
    }
    function tempBad(v) {
      if (!v) return false;
      var n = Number(v);
      return !isFinite(n) || n < 35 || n > 42;
    }

    function subOf(c) {
      var inClass = c.ok + c.late;
      return U.cnDate(date) + ' ' + U.weekday(date) + ' · 在园 ' + inClass + ' 人 · 迟到 ' + c.late +
        ' · 请假 ' + c.leave + ' · 未到 ' + c.none;
    }
    function toolbarOf(n) {
      return '未到自动置顶 · 展开行可填晨检 · 摄像头签到 ' + n + ' 人';
    }
    var counts = { none: 0, ok: 0, late: 0, leave: 0 };
    var faceN = 0;
    kids.forEach(function (c) {
      var r = recs[c.id];
      counts[statusOf(r)]++;
      if (r && r.method === 'face') faceN++;
    });
    var inClass = counts.ok + counts.late;
    var sub = subOf(counts);

    var h = head('点名', sub,
      '<button class="btn ghost icon" id="dPrev" aria-label="前一天"><svg class="ic"><use href="#ic-sort"/></svg></button>' +
      '<button class="btn ghost sm" id="dToday">今天</button>' +
      '<button class="btn ghost icon" id="dNext" aria-label="后一天"><svg class="ic" style="transform:rotate(180deg)"><use href="#ic-sort"/></svg></button>' +
      gseg(A.grade) +
      '<button class="btn gold" id="dSettle"><svg class="ic"><use href="#ic-flower"/></svg>结算今日奖励</button>' +
      '<button class="btn primary" id="dCam"><svg class="ic"><use href="#ic-camera"/></svg>摄像头签到</button>');

    function pselectHTML(field, value, options, ariaLabel) {
      return '<div class="pselect" data-field="' + field + '" data-value="' + esc(value) + '">' +
        '<button type="button" class="pselect-trigger" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="pselect-label">' + esc(labelOf(options, value)) + '</span>' + CHEVRON + '</button>' +
        '<ul class="pselect-list" role="listbox" aria-label="' + esc(ariaLabel) + '">' +
        options.map(function (o) {
          return '<li role="presentation"><button type="button" role="option" data-value="' + o[0] + '" aria-selected="' +
            (o[0] === value) + '">' + esc(o[1]) + '</button></li>';
        }).join('') + '</ul></div>';
    }

    function rowHTML(c) {
      var r = recs[c.id];
      var st = statusOf(r);
      var name = esc(c.name);
      var sub2 = sub2Of(r, st);
      var alerts = [];
      if (r) {
        if (tempBad(r.temp)) alerts.push('体温 ' + r.temp + '℃');
        if (r.throat && r.throat !== 'ok') alerts.push(labelOf(THROAT, r.throat));
        if (r.hand && r.hand !== 'ok') alerts.push(labelOf(HAND, r.hand));
      }
      var photo = r && S.img(r.photo);
      var avatar = '<span class="av att-av" style="background:' + (c.color || 'var(--red)') + '">' +
        (photo ? '<img src="' + photo + '" alt="">' : esc(c.name.slice(-1))) + '</span>' +
        (r && r.method === 'face' ? '<span class="att-face" title="摄像头签到"><svg class="ic"><use href="#ic-scan"/></svg></span>' : '');
      return '<section class="att-row" data-cid="' + c.id + '">' +
        '<div class="att-main">' +
        '<span class="att-avatar">' + avatar + '</span>' +
        '<span class="att-name"><strong>' + name + '</strong><small>' + esc(sub2) + '</small></span>' +
        '<span class="att-status s-' + st + '"><i class="att-dot"></i>' + STLABEL[st] + '</span>' +
        '<span class="att-alert"' + (alerts.length ? '' : ' hidden') + '>' + esc(alerts.join(' · ')) + '</span>' +
        '<span class="att-stamp">' + (r && r.at ? r.at : '—') + '</span>' +
        '<span class="att-ops">' +
        '<button type="button" class="att-op' + (st === 'ok' ? ' on' : '') + '" data-st="ok" aria-label="' + name + '到园">到</button>' +
        '<button type="button" class="att-op late' + (st === 'late' ? ' on' : '') + '" data-st="late" aria-label="' + name + '迟到">迟</button>' +
        '<button type="button" class="att-op leave' + (st === 'leave' ? ' on' : '') + '" data-st="leave" aria-label="' + name + '请假">假</button>' +
        '</span>' +
        '<button type="button" class="att-expand" aria-expanded="false" aria-label="展开' + name + '的晨检记录">' + CHEVRON + '</button>' +
        '</div>' +
        '<div class="att-detail"><div class="att-detail-inner">' +
        '<div class="att-health">' +
        '<div class="att-field"><label for="t-' + c.id + '">体温 ℃</label>' +
        '<input id="t-' + c.id + '" class="att-inp" type="text" inputmode="decimal" data-f="temp" value="' + esc((r && r.temp) || '') + '" placeholder="36.5">' +
        '<span class="att-flag" hidden>体温需 35–42℃</span></div>' +
        '<div class="att-field"><label>咽部</label>' + pselectHTML('throat', (r && r.throat) || 'ok', THROAT, '咽部') + '</div>' +
        '<div class="att-field"><label>手部</label>' + pselectHTML('hand', (r && r.hand) || 'ok', HAND, '手部') + '</div>' +
        '</div>' +
        '<div class="att-actions">' +
        '<div class="att-field att-note"><label for="n-' + c.id + '">备注</label>' +
        '<input id="n-' + c.id + '" class="att-inp" type="text" data-f="note" value="' + esc((r && r.note) || '') + '" placeholder="选填，例：已告知家长"></div>' +
        '<button type="button" class="att-btn" data-act="normal">全部正常</button>' +
        '<button type="button" class="att-btn primary att-save" data-act="save">保存</button>' +
        '</div></div></div></section>';
    }

    var sorted = kids.slice().sort(function (a, b) {
      return ORDER[statusOf(recs[a.id])] - ORDER[statusOf(recs[b.id])] || a.name.localeCompare(b.name, 'zh');
    });

    root.innerHTML = h +
      '<div class="att-overview" aria-label="签到概览">' +
      '<div class="att-stat s-none"><b>' + counts.none + '</b><span>未到（优先处理）</span></div>' +
      '<div class="att-stat s-ok"><b>' + inClass + '</b><span>在园</span></div>' +
      '<div class="att-stat s-late"><b>' + counts.late + '</b><span>迟到</span></div>' +
      '<div class="att-stat s-leave"><b>' + counts.leave + '</b><span>请假</span></div>' +
      '</div>' +
      '<div class="att-toolbar"><h2>点名名册</h2>' +
      '<span>' + toolbarOf(faceN) + '</span></div>' +
      '<div class="att-roster">' + sorted.map(rowHTML).join('') + '</div>' +
      '<details class="att-rules"><summary>签到与奖励规则</summary><div class="att-rules-body">' +
      '<b>规则</b>：' + acfg.earlyBefore + ' 前到园 +' + acfg.earlyPoints +
      ' · 连续到园 ' + Object.keys(acfg.streak || {}).filter(function (k) { return acfg.streak[k] > 0; })
        .map(function (k) { return k + ' 天 +' + acfg.streak[k]; }).join('、') +
      ' · 一周全勤周五 +' + acfg.weekBonus +
      ' · 迟到和请假<b>不扣花</b>，只在签到表上如实记录 · 晨检异常不进红花系统，走保健室流程。<br>' +
      '这些花由系统结算，<b>不需要老师手动加</b>；同一项同一天不会重复发。点右上角「结算今日奖励」立即结算，' +
      '也可以等打开页面时自动补结算昨天。' +
      '</div></details>';

    $('#dPrev').onclick = function () { A.state.date = shift(date, -1); paint(); };
    $('#dNext').onclick = function () { A.state.date = shift(date, 1); paint(); };
    $('#dToday').onclick = function () { A.state.date = S.today(); paint(); };
    $('#dCam').onclick = function () { faceModal(paint); };
    $('#dSettle').onclick = function () {
      var r = S.settleAttendance(date);
      var rows = [].concat(
        r.early.map(function (x) { return '<div class="row"><span>' + esc(x.c.name) + '</span><span class="chip ok">早到 +' + x.n + '</span></div>'; }),
        r.streak.map(function (x) { return '<div class="row"><span>' + esc(x.c.name) + '</span><span class="chip">连续 ' + x.days + ' 天 +' + x.n + '</span></div>'; }),
        r.week.map(function (x) { return '<div class="row"><span>' + esc(x.c.name) + '</span><span class="chip warn">一周全勤 +' + x.n + '</span></div>'; })
      );
      U.modal({
        title: '结算结果', icon: 'flower',
        body: rows.length ? '<div style="display:flex;flex-direction:column;gap:8px">' + rows.join('') + '</div>' +
          '<div class="small muted mt12">共 ' + rows.length + ' 笔，已写进流水，可以在孩子详情里撤销。</div>'
          : '<div class="small muted">这一天没有要发的奖励（可能已经结算过，或还没到发放条件）。</div>',
        buttons: [{ label: '知道了', cls: 'primary', onClick: paint }]
      });
    };
    // 自动补结算昨天
    if (acfg.autoSettle) {
      var y = shift(S.today(), -1);
      var ywd = new Date(y + 'T00:00:00').getDay();
      if (ywd !== 0 && ywd !== 6 && !((S.db.ui || {}).settled || {})[y]) {
        var yr = S.settleAttendance(y);
        var n = yr.early.length + yr.streak.length + yr.week.length;
        if (n) U.toast('已补结算 ' + U.cnDate(y) + '：' + n + ' 笔自动奖励', 'ok');
      }
    }
    bseg(root, null, function (g) { A.grade = g; paint(); });

    function readRow(row) {
      return {
        temp: row.querySelector('[data-f="temp"]').value.trim(),
        throat: row.querySelector('.pselect[data-field="throat"]').dataset.value,
        hand: row.querySelector('.pselect[data-field="hand"]').dataset.value,
        note: row.querySelector('[data-f="note"]').value
      };
    }
    function refreshRow(row) {
      var v = readRow(row), alerts = [];
      if (tempBad(v.temp)) alerts.push('体温 ' + v.temp + '℃');
      if (v.throat !== 'ok') alerts.push(labelOf(THROAT, v.throat));
      if (v.hand !== 'ok') alerts.push(labelOf(HAND, v.hand));
      var chip = row.querySelector('.att-alert');
      chip.textContent = alerts.join(' · ');
      chip.hidden = !alerts.length;
      row.querySelector('.att-flag').hidden = !tempBad(v.temp);
    }
    // 状态按钮点击后的局部更新：只改变化的部分，不重建行、不动展开态
    function applyStatus(row, r) {
      var st = statusOf(r);
      var chip = row.querySelector('.att-status');
      chip.className = 'att-status s-' + st;
      setChipText(chip, STLABEL[st]);
      $$('[data-st]', row).forEach(function (b) {
        b.classList.toggle('on', b.dataset.st === st);
      });
      row.querySelector('.att-stamp').textContent = (r && r.at) ? r.at : '—';
      row.querySelector('.att-name small').textContent = sub2Of(r, st);
      var wrap = row.querySelector('.att-avatar');
      var face = wrap.querySelector('.att-face');
      if (r && r.method === 'face') {
        if (!face) {
          face = document.createElement('span');
          face.className = 'att-face';
          face.title = '摄像头签到';
          face.innerHTML = '<svg class="ic"><use href="#ic-scan"/></svg>';
          wrap.appendChild(face);
        }
      } else if (face) {
        face.parentNode.removeChild(face);
      }
      // 与 paint() 重建后的表单值保持一致，refreshRow 才能反映新的晨检数据
      row.querySelector('[data-f="temp"]').value = (r && r.temp) || '';
      $$('.pselect', row).forEach(function (box) {
        var field = box.dataset.field;
        var val = (r && r[field]) || 'ok';
        var opt = box.querySelector('[role="option"][data-value="' + val + '"]') ||
          box.querySelector('[role="option"][data-value="ok"]');
        if (opt) chooseOption(box, opt);
      });
      refreshRow(row);
    }
    function recalcStats() {
      counts = { none: 0, ok: 0, late: 0, leave: 0 };
      faceN = 0;
      kids.forEach(function (c) {
        var r = recs[c.id];
        counts[statusOf(r)]++;
        if (r && r.method === 'face') faceN++;
      });
      inClass = counts.ok + counts.late;
      sub = subOf(counts);
      root.querySelector('.att-stat.s-none b').textContent = counts.none;
      root.querySelector('.att-stat.s-ok b').textContent = inClass;
      root.querySelector('.att-stat.s-late b').textContent = counts.late;
      root.querySelector('.att-stat.s-leave b').textContent = counts.leave;
      root.querySelector('.phead .sub').textContent = sub;
      root.querySelector('.att-toolbar span').textContent = toolbarOf(faceN);
    }
    function reorderRoster() {
      var roster = root.querySelector('.att-roster');
      var byCid = {};
      $$('.att-row', roster).forEach(function (row) { byCid[row.dataset.cid] = row; });
      var want = kids.slice().sort(function (a, b) {
        return ORDER[statusOf(recs[a.id])] - ORDER[statusOf(recs[b.id])] || a.name.localeCompare(b.name, 'zh');
      });
      var anchor = null;
      for (var i = want.length - 1; i >= 0; i--) {
        var row = byCid[want[i].id];
        if (!row) continue;
        roster.insertBefore(row, anchor);
        anchor = row;
      }
    }
    function closeSelects(scope) {
      $$('.pselect.open', scope).forEach(function (box) {
        box.classList.remove('open');
        box.querySelector('.pselect-trigger').setAttribute('aria-expanded', 'false');
      });
    }
    function toggleSelect(box, scope) {
      var willOpen = !box.classList.contains('open');
      closeSelects(scope);
      box.classList.toggle('open', willOpen);
      box.querySelector('.pselect-trigger').setAttribute('aria-expanded', String(willOpen));
      return willOpen;
    }
    function chooseOption(box, opt) {
      box.dataset.value = opt.dataset.value;
      box.querySelector('.pselect-label').textContent = opt.textContent;
      $$('[role="option"]', box).forEach(function (b) { b.setAttribute('aria-selected', String(b === opt)); });
      box.classList.remove('open');
      box.querySelector('.pselect-trigger').setAttribute('aria-expanded', 'false');
    }
    function briefSaved(btn) {
      if (btn.dataset.saving) return;
      btn.dataset.saving = '1';
      btn.textContent = '已保存'; btn.classList.add('is-saved');
      setTimeout(function () {
        btn.textContent = '保存'; btn.classList.remove('is-saved'); delete btn.dataset.saving;
      }, 1600);
    }

    $$('.att-row', root).forEach(function (row) {
      var cid = row.dataset.cid;
      var name = (S.child(cid) || {}).name || '';

      $$('[data-st]', row).forEach(function (b) {
        b.onclick = function () {
          var st = b.dataset.st;
          if (st === 'leave') { S.setAtt(cid, date, { status: 'leave', at: '', method: 'manual' }); }
          else {
            S.setAtt(cid, date, {
              status: st, at: S.nowTime(), method: 'manual',
              temp: (S.attOne(cid, date) || {}).temp || '', throat: 'ok', hand: 'ok'
            });
          }
          recs[cid] = S.attOne(cid, date);
          applyStatus(row, recs[cid]);
          recalcStats();
          reorderRoster();
        };
      });
      A.press(row.querySelector('.att-main'), null, function () { A.openKid(cid, paint); });

      var expand = row.querySelector('.att-expand');
      var detail = row.querySelector('.att-detail');
      var readyTimer = null;
      function onDetailReady(e) {
        if (e.target !== detail || e.propertyName !== 'grid-template-rows') return;
        if (!row.classList.contains('open')) return;
        row.classList.add('detail-ready');
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        detail.removeEventListener('transitionend', onDetailReady);
      }
      expand.onclick = function () {
        var open = row.classList.toggle('open');
        expand.setAttribute('aria-expanded', String(open));
        expand.setAttribute('aria-label', (open ? '收起' : '展开') + esc(name) + '的晨检记录');
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        detail.removeEventListener('transitionend', onDetailReady);
        if (!open) { row.classList.remove('detail-ready'); return; }
        row.classList.remove('detail-ready');
        detail.addEventListener('transitionend', onDetailReady);
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          row.classList.add('detail-ready');
        } else {
          readyTimer = setTimeout(function () {
            readyTimer = null;
            if (row.classList.contains('open')) row.classList.add('detail-ready');
          }, 320);
        }
      };

      var temp = row.querySelector('[data-f="temp"]');
      temp.onblur = function () {
        var v = temp.value.trim(); temp.value = v;
        S.setAtt(cid, date, { temp: v });
        refreshRow(row);
      };
      var note = row.querySelector('[data-f="note"]');
      note.onchange = function () { S.setAtt(cid, date, { note: note.value }); };

      $$('.pselect', row).forEach(function (box) {
        var trigger = box.querySelector('.pselect-trigger');
        var opts = $$('[role="option"]', box);
        trigger.onclick = function () { toggleSelect(box, root); };
        trigger.onkeydown = function (e) {
          if (e.key === 'Escape') { closeSelects(root); return; }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!box.classList.contains('open')) toggleSelect(box, root);
            var current = opts.filter(function (o) { return o.getAttribute('aria-selected') === 'true'; })[0] || opts[0];
            var target = e.key === 'ArrowUp' ? opts[opts.length - 1] : current;
            target.focus();
          }
        };
        opts.forEach(function (opt, i) {
          opt.onclick = function () {
            var field = box.dataset.field, d = {};
            chooseOption(box, opt);
            d[field] = box.dataset.value;
            S.setAtt(cid, date, d);
            refreshRow(row);
          };
          opt.onkeydown = function (e) {
            if (e.key === 'Escape') { e.preventDefault(); closeSelects(root); trigger.focus(); }
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              var step = e.key === 'ArrowDown' ? 1 : opts.length - 1;
              opts[(i + step) % opts.length].focus();
            } else if (e.key === 'Home' || e.key === 'End') {
              e.preventDefault(); opts[e.key === 'Home' ? 0 : opts.length - 1].focus();
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault(); opt.click();
            }
          };
        });
      });

      $$('[data-act]', row).forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.act === 'normal') {
            temp.value = '36.5'; note.value = '';
            $$('.pselect', row).forEach(function (box) {
              var okOpt = box.querySelector('[role="option"][data-value="ok"]');
              if (okOpt) chooseOption(box, okOpt);
            });
            S.setAtt(cid, date, { temp: '36.5', throat: 'ok', hand: 'ok', note: '' });
            refreshRow(row);
          } else if (b.dataset.act === 'save') {
            S.setAtt(cid, date, readRow(row));
            refreshRow(row);
            briefSaved(b);
          }
        };
      });
    });
  };

  function shift(d, n) { return S.today(S.dateAdd(n, new Date(d + 'T00:00:00'))); }

  /* ---------------- 摄像头签到 ---------------- */
  function faceModal(done) {
    var hasFD = typeof window.FaceDetector === 'function';
    var body =
      '<div class="cam-wrap" style="max-width:520px;margin:0 auto">' +
      '<video id="camv" autoplay playsinline muted style="width:100%;display:block"></video>' +
      '<canvas id="camc" style="position:absolute;inset:0;width:100%;height:100%"></canvas>' +
      '<div class="cam-hint" id="camhint">正在启动摄像头…</div></div>' +
      '<div class="row mt12" style="justify-content:center">' +
      '<button class="btn primary" id="snap">拍一张</button>' +
      '<span class="small muted" id="fdstat">' + (hasFD ? '人脸检测：已启用' : '人脸检测：浏览器不支持，仅拍照') + '</span></div>' +
      '<div id="cand" class="mt16"></div>' +
      '<div class="small muted mt12" style="line-height:1.7;text-align:center">' +
      '本机不做人脸特征比对与云端上传。摄像头只做两件事：拍一张到园照留痕，以及把「还没签到」的孩子列出来让你一点确认。<br>' +
      '这样即使识别不准，也不会签错人——真正按下确认的始终是老师。</div>';

    var stream = null, detector = null, timer = null;
    var m = U.modal({
      title: '摄像头签到', icon: 'camera', wide: true, body: body,
      buttons: [{ label: '关闭', cls: 'ghost', onClick: stop }],
      onMount: function (mask) {
        var v = $('#camv', mask), cv = $('#camc', mask), hint = $('#camhint', mask);
        function fail() {
          $('#camhint', mask).innerHTML = '摄像头不可用（本机 / 无权限 / 非安全环境）。' +
            '<br>可以直接用左侧点名签到，功能完全一样。';
          $('#snap', mask).disabled = true;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { fail(); return; }
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 640 }, audio: false })
          .then(function (st) {
            stream = st; v.srcObject = st;
            v.onloadedmetadata = function () {
              cv.width = v.videoWidth; cv.height = v.videoHeight;
              hint.textContent = '把脸对准画面，点「拍一张」';
              if (hasFD) {
                try { detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }); } catch (e) { detector = null; }
                loop();
              }
              showCand();
            };
          }).catch(fail);

        function loop() {
          if (!detector || !v.videoWidth) return;
          detector.detect(v).then(function (faces) {
            var g = cv.getContext('2d');
            g.clearRect(0, 0, cv.width, cv.height);
            g.lineWidth = 3; g.strokeStyle = '#D9A441';
            faces.forEach(function (f) {
              var b = f.boundingBox;
              g.beginPath();
              g.ellipse(b.x + b.width / 2, b.y + b.height / 2, b.width * 0.62, b.height * 0.66, 0, 0, Math.PI * 2);
              g.stroke();
            });
            hint.textContent = faces.length ? '识别到 ' + faces.length + ' 张脸，点「拍一张」' : '没看到脸，再靠近一点';
          }).catch(function () { });
          timer = setTimeout(loop, 420);
        }

        $('#snap', mask).onclick = function () {
          var t = document.createElement('canvas');
          t.width = 160; t.height = Math.round(160 * (v.videoHeight || 480) / (v.videoWidth || 640));
          t.getContext('2d').drawImage(v, 0, 0, t.width, t.height);
          var data = t.toDataURL('image/jpeg', 0.55);
          var ph = $('#cand', mask);
          ph.innerHTML = '<div class="row" style="justify-content:center;gap:16px">' +
            '<img src="' + data + '" style="width:96px;border-radius:10px;border:1px solid var(--line)">' +
            '<div><div class="small muted">照片已留痕，请选择孩子</div>' +
            '<div class="row tight mt8" id="who"></div></div></div>';
          var un = S.activeChildren(A.grade).filter(function (c) {
            var a = S.attOne(c.id, S.today()); return !a || a.status === 'none';
          });
          if (!un.length) un = S.activeChildren(A.grade);
          var w = $('#who', ph);
          un.slice(0, 14).forEach(function (c) {
            var b = document.createElement('button');
            b.className = 'btn sm'; b.innerHTML = esc(c.name);
            b.onclick = function () {
              S.setAtt(c.id, S.today(), {
                status: 'ok', at: S.nowTime(), method: 'face', photo: S.putImage('a', data),
                temp: (S.attOne(c.id, S.today()) || {}).temp || '', throat: 'ok', hand: 'ok'
              });
              U.toast(c.name + ' 已签到（摄像头）', 'ok');
              stop(); U.close(); done && done();
            };
            w.appendChild(b);
          });
        };

        function showCand() { }
      }
    });

    function stop() {
      if (timer) clearTimeout(timer);
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
    }
    return m;
  }

  /* =========================================================
     班级值日
     ========================================================= */
  A.pages.duty = function (root) {
    var date = A.state.date || S.today();
    var kids = S.activeChildren(A.grade);
    var duties = S.db.duties.slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var log = {};
    S.dutyLogOf(date).forEach(function (d) { log[d.dutyId] = d; });
    var cfg = S.db.config.duty;

    function paint() { A.go('duty'); }

    var cards = duties.map(function (d) {
      var rec = log[d.id];
      var c = rec ? S.child(rec.childId) : null;
      var done = rec && rec.status === 'done';
      var can = kids.filter(function (k) { return (d.grades || []).indexOf(S.curLevel()) >= 0; });
      return '<div class="duty-card' + (done ? ' done' : '') + '" data-did="' + d.id + '">' +
        '<div class="lanyard"></div>' +
        '<div class="top"><span class="ico"><svg class="ic"><use href="#ic-' + d.icon + '"/></svg></span>' +
        '<div style="min-width:0"><div class="nm">' + esc(d.name) + '</div>' +
        '<div class="ds">' + esc(d.desc || '') + '</div></div></div>' +
        '<div class="body">' +
        (c ? '<div class="row tight" style="flex:1;min-width:0">' + av(c, 'sm') +
          '<span style="font-size:13px">' + esc(c.name) + '</span>' +
          (done ? '<span class="chip ok"><svg class="ic"><use href="#ic-check"/></svg>已确认</span>' : '') +
          '</div>' : '<div class="small muted" style="flex:1">今天还没安排</div>') +
        '<div class="row tight">' +
        '<button class="btn sm ghost" data-act="pick">换人</button>' +
        (c && !done ? '<button class="btn sm primary" data-act="ok">确认</button>' : '') +
        (done ? '<button class="btn sm ghost" data-act="undo"><svg class="ic"><use href="#ic-undo"/></svg>撤销</button>' : '') +
        '</div></div>' +
        '<div class="p-b tight small muted" style="border-top:1px solid var(--line2)">' +
        (d.grades || []).map(function (g) { return (S.db.config.grades[g] || {}).label || g; }).join(' · ') +
        ' · 确认后 +' + cfg.perTask + '</div>' +
        '</div>';
    }).join('');

    // 本周轮值
    var wk = S.weekKey(date);
    var weekDays = [];
    for (var i = 0; i < 5; i++) weekDays.push(S.today(S.dateAdd(i, new Date(wk + 'T00:00:00'))));
    var wrows = duties.map(function (d) {
      return '<tr><td style="white-space:nowrap">' + esc(d.name) + '</td>' + weekDays.map(function (ds) {
        var rec = S.dutyLogOf(ds).filter(function (x) { return x.dutyId === d.id; })[0];
        var c = rec ? S.child(rec.childId) : null;
        return '<td>' + (c ? '<span class="chip' + (rec.status === 'done' ? ' ok' : '') + '">' + esc(c.name) + '</span>' : '<span class="muted">—</span>') + '</td>';
      }).join('') + '</tr>';
    }).join('');

    var doneN = Object.keys(log).filter(function (k) { return log[k].status === 'done'; }).length;

    // 本周排班概览：岗位不足时明确告诉老师还剩几个孩子下周优先
    var st = rosterStats(date);
    var hint = st.slots < st.total
      ? '<div class="small muted mt8">本周岗位 ' + st.slots + ' 个（' + st.duties + ' 项 × 5 天），' +
        st.missing + ' 名小朋友下周优先；想全员轮到，可在设置里开放更多项目或年级。</div>'
      : st.leave
        ? '<div class="small muted mt8">本周 ' + st.leave + ' 名小朋友请假，不占位、不补排；已排 ' +
          st.covered + '/' + st.total + ' 人。</div>'
        : '<div class="small muted mt8">本周 ' + st.slots + ' 个岗位 / ' + st.total +
          ' 人，每人轮一次，下周自动换岗。</div>';

    root.innerHTML = head('班级值日', U.cnDate(date) + ' ' + U.weekday(date) + ' · 完成 ' + doneN + '/' + duties.length + ' 项',
      '<button class="btn ghost icon" id="dPrev"><svg class="ic"><use href="#ic-sort"/></svg></button>' +
      '<button class="btn ghost sm" id="dToday">今天</button>' +
      '<button class="btn ghost icon" id="dNext"><svg class="ic" style="transform:rotate(180deg)"><use href="#ic-sort"/></svg></button>' +
      gseg(A.grade) +
      '<button class="btn" id="dAuto"><svg class="ic"><use href="#ic-refresh"/></svg>自动排班</button>' +
      '<button class="btn" id="dAdd"><svg class="ic"><use href="#ic-plus"/></svg>加项目</button>');

    root.innerHTML += '<div class="panel duty-week-panel"><div class="p-h"><span class="ic"><svg><use href="#ic-calendar"/></svg></span><h3>本周轮值</h3>' +
      '<div class="right"><span class="small muted">换人、重排都会即时更新在这张表里 · 每周轮换</span>' +
      '<button class="btn sm ghost" id="dAuto2" style="margin-left:8px"><svg class="ic"><use href="#ic-refresh"/></svg>重新排本周</button></div></div>' +
      '<div class="p-b" style="padding:10px 12px"><div class="duty-week-scroll"><table class="tbl duty-week-tbl"><thead><tr><th>项目</th>' +
      weekDays.map(function (d) {
        return '<th' + (d === S.today() ? ' class="is-today"' : '') + '>' + U.weekday(d) + '<small>' + d.slice(5).replace('-', '/') + '</small></th>';
      }).join('') + '</tr></thead>' +
      '<tbody>' + wrows + '</tbody></table></div>' + hint + '</div></div>' +
      '<div class="duty-cards mt16">' + cards + '</div>' +
      '<div class="panel mt16"><div class="p-h"><span class="ic"><svg><use href="#ic-flower"/></svg></span><h3>红花规则</h3></div>' +
      '<div class="p-b small" style="line-height:1.85">' +
      '<div class="row"><span class="chip">每项确认 +' + cfg.perTask + '</span><span class="chip">全部完成再 +' + cfg.allDoneBonus + '</span></div>' +
      '<div class="muted mt8">今天的值日项目全做完的孩子，系统自动再加 ' + cfg.allDoneBonus + ' 朵。' +
      '值日不给「表现分」，给的是「为班级做过事」——期末报告里会单独列出来，这是可以写进成长档案的一栏。</div>' +
      '<div class="mt12"><b>为什么扫地没给小班</b><br><span class="muted">小班开放 ' +
      duties.filter(function (d) { return (d.grades || []).indexOf('small') >= 0; }).map(function (d) { return d.name; }).join('、') +
      '，其余从中班开始。项目开放年级在设置里能改。</span></div>' +
      '</div></div>';

    $('#dPrev').onclick = function () { A.state.date = shift(date, -1); paint(); };
    $('#dNext').onclick = function () { A.state.date = shift(date, 1); paint(); };
    $('#dToday').onclick = function () { A.state.date = S.today(); paint(); };
    $('#dAdd').onclick = function () { editDuty(null, paint); };
    var autoBtn = $('#dAuto2');
    if (autoBtn) autoBtn.onclick = function () { $('#dAuto').onclick(); };
    $('#dAuto').onclick = function () {
      var r = autoRoster(date);
      U.toast(r.full
        ? '已排本周 ' + r.covered + '/' + r.total + ' 人，全员轮到'
        : '岗位不足：本周排了 ' + r.covered + '/' + r.total + ' 人，' + r.missing + ' 人下周优先');
      paint();
    };
    bseg(root, null, function (g) { A.grade = g; paint(); });

    $$('.duty-card', root).forEach(function (cd) {
      var did = cd.dataset.did;
      $$('[data-act]', cd).forEach(function (b) {
        b.onclick = function () {
          var act = b.dataset.act;
          var d = S.duty(did);
          if (act === 'pick') {
            var can = S.activeChildren(A.grade).filter(function (k) { return (d.grades || []).indexOf(S.curLevel()) >= 0; });
            pickOne('选谁做「' + d.name + '」', can, function (c) {
              S.setDuty(c.id, did, date);
              S.logOp('安排值日 · ' + c.name + ' 做「' + d.name + '」（' + date + '）');
              paint();
            });
          } else if (act === 'ok') {
            var rec = S.dutyLogOf(date).filter(function (x) { return x.dutyId === did; })[0];
            if (!rec) return;
            S.confirmDuty(rec.id, true);
            S.logOp('确认值日 · ' + ((S.child(rec.childId) || {}).name || '幼儿') + '「' + d.name + '」完成');
            A.give(rec.childId, cfg.perTask, '值日：' + d.name, [], function () {
              // 全部完成奖
              var all = S.db.duties.every(function (x) {
                var r = S.dutyLogOf(date).filter(function (y) { return y.dutyId === x.id; })[0];
                return r && r.status === 'done';
              });
              if (all && S.db.duties.length) {
                var rs = S.dutyLogOf(date);
                A.give(rs[0].childId, cfg.allDoneBonus, '今天的值日全部完成', [], paint);
              } else paint();
            });
          } else if (act === 'undo') {
            var r2 = S.dutyLogOf(date).filter(function (x) { return x.dutyId === did; })[0];
            if (r2) {
              S.confirmDuty(r2.id, false);
              S.logOp('撤销值日 · ' + ((S.child(r2.childId) || {}).name || '幼儿') + '「' +
                ((S.duty(r2.dutyId) || {}).name || '值日') + '」');
            }
            paint();
          }
        };
      });
    });
  };

  function pickOne(title, list, cb) {
    var body = '<div class="row tight">' + list.map(function (c) {
      return '<button class="btn sm" data-id="' + c.id + '">' + esc(c.name) + '</button>';
    }).join('') + '</div>';
    U.modal({
      title: title, icon: 'users', body: body, buttons: [{ label: '取消', cls: 'ghost' }],
      onMount: function (mask) {
        $$('[data-id]', mask).forEach(function (b) {
          b.onclick = function () { cb(S.child(b.dataset.id)); U.close(); };
        });
      }
    });
  }
  A.pickOne = pickOne;

  function editDuty(d, done) {
    U.form({
      title: d ? '编辑值日项目' : '新增值日项目', icon: 'broom',
      values: d || { icon: 'broom', order: S.db.duties.length + 1, grades: ['mid', 'big'] },
      fields: [
        { k: 'name', label: '名称', req: true, ph: '例：擦桌子' },
        { k: 'desc', label: '做什么', ph: '一句话写清标准', full: true },
        { k: 'icon', label: '图标', type: 'icon', full: true },
        { k: 'order', label: '排序', type: 'number', def: 9 },
        { k: 'grades', label: '开放的年级', type: 'grades', full: true, help: '小班只开最轻的项目，扫地从大班开始' }
      ],
      onSubmit: function (o) {
        if (d) { for (var k in o) d[k] = o[k]; }
        else { o.id = S.uid('d'); S.db.duties.push(o); }
        S.save(); U.toast('已保存'); done && done();
      }
    });
  }

  /* ---------- 按周自动排班 ----------
     一周 = 周一至周五。所有未请假的孩子先各轮一次，岗位有富余才进第二轮。
     跨周换岗：上周做过同一项目的孩子降到最后才考虑。
     seed = 周一日期串，同一周重复点击结果完全一致，可复现、可验收。        */
  function seedHash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function seededShuffle(arr, seed) {
    var a = arr.slice(), x = seedHash(seed || '');
    function rnd() {
      x |= 0; x = (x + 0x6D2B79F5) | 0;
      var t = Math.imul(x ^ (x >>> 15), 1 | x);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /** 目标周的周一至周五日期串 */
  function weekDaysOf(date) {
    var wk = S.weekKey(date), out = [];
    for (var i = 0; i < 5; i++) out.push(S.today(S.dateAdd(i, new Date(wk + 'T00:00:00'))));
    return out;
  }
  /** 本周任一工作日请假 → 本周不排、不占位 */
  function leaveSetOfWeek(days) {
    var set = {};
    days.forEach(function (ds) {
      S.attOf(ds).forEach(function (a) { if (a.status === 'leave') set[a.childId] = true; });
    });
    return set;
  }
  /** 上周（周一至周五）每个孩子做过的项目：{ childId: { dutyId: true } } */
  function lastWeekDuties(date) {
    var mon = S.today(S.dateAdd(-7, new Date(S.weekKey(date) + 'T00:00:00'))), m = {};
    for (var i = 0; i < 5; i++) {
      var ds = S.today(S.dateAdd(i, new Date(mon + 'T00:00:00')));
      S.dutyLogOf(ds).forEach(function (r) { (m[r.childId] = m[r.childId] || {})[r.dutyId] = true; });
    }
    return m;
  }
  /** 当前年级开放的值日项目（沿用项目自带的 grades，支持老师自定义） */
  function openDuties() {
    var lv = S.curLevel();
    return S.db.duties.filter(function (d) { return (d.grades || []).indexOf(lv) >= 0; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  }
  /** 从当前 dutyLog 实时算覆盖：页面提示与点击 toast 共用同一口径 */
  function rosterStats(date) {
    var days = weekDaysOf(date), dsSet = {}, ids = {};
    days.forEach(function (d) { dsSet[d] = true; });
    var duties = openDuties();
    duties.forEach(function (d) { ids[d.id] = true; });
    var leave = leaveSetOfWeek(days);
    var pool = S.activeChildren().filter(function (c) { return !leave[c.id]; });
    var covered = {};
    S.db.dutyLog.forEach(function (r) {
      if (dsSet[r.date] && ids[r.dutyId] && S.child(r.childId)) covered[r.childId] = true;
    });
    var n = Object.keys(covered).length;
    return {
      wk: days[0], slots: days.length * duties.length, duties: duties.length,
      total: pool.length, covered: n, missing: Math.max(0, pool.length - n),
      full: pool.length === 0 || n >= pool.length,
      leave: Object.keys(leave).filter(function (id) { return S.child(id); }).length
    };
  }
  function autoRoster(date) {
    var days = weekDaysOf(date), wk = days[0];
    var duties = openDuties();
    var leave = leaveSetOfWeek(days);
    var pool = S.activeChildren().filter(function (c) { return !leave[c.id]; });
    var prev = lastWeekDuties(date);
    var order = seededShuffle(pool, wk);   // 洗牌顺序 = 同分时的固定优先顺序
    var cnt = {};
    order.forEach(function (c) { cnt[c.id] = 0; });

    // 已确认(done)的格子是已经落地的结果：锁定不覆盖，占用的孩子计入本周覆盖
    var locked = {}, dset = {};
    duties.forEach(function (d) { dset[d.id] = true; });
    days.forEach(function (ds) {
      S.dutyLogOf(ds).forEach(function (r) {
        if (r.status === 'done' && dset[r.dutyId]) {
          locked[r.dutyId + '|' + ds] = true;
          if (cnt[r.childId] != null) cnt[r.childId]++;
        }
      });
    });

    var slots = [];
    duties.forEach(function (d) {
      days.forEach(function (ds) { if (!locked[d.id + '|' + ds]) slots.push({ d: d, ds: ds }); });
    });

    slots.forEach(function (s) {
      if (!order.length) return;
      var min = Infinity;
      order.forEach(function (c) { if (cnt[c.id] < min) min = cnt[c.id]; });
      var tier = order.filter(function (c) { return cnt[c.id] === min; });
      // 优先上周没做过这一项的孩子；实在避不开才允许重复岗位
      var fresh = tier.filter(function (c) { return !(prev[c.id] && prev[c.id][s.d.id]); });
      var pick = (fresh.length ? fresh : tier)[0];
      if (!pick) return;
      cnt[pick.id]++;
      S.setDuty(pick.id, s.d.id, s.ds);
    });
    var stat = rosterStats(date);
    S.logOp('自动排班 · 本周 ' + stat.covered + '/' + stat.total + ' 人（' + weekDaysOf(date)[0] + ' 起）');
    return stat;
  }
  A.autoRoster = autoRoster;
  A.rosterStats = rosterStats;

  /* =========================================================
     随机选人
     ========================================================= */
  A.pages.pick = function (root) {
    var pool = A.state.pool || null;
    var kids = S.activeChildren(A.grade).filter(function (c) {
      var a = S.attOne(c.id, S.today()); return !a || a.status !== 'leave';
    });
    if (!pool) pool = kids.map(function (c) { return c.id; });
    var used = A.state.used || [];
    var avail = pool.filter(function (id) { return used.indexOf(id) < 0; });
    if (!avail.length && used.length) { used = []; avail = pool.slice(); A.state.used = []; U.toast('一轮结束，全部重新进池'); }

    function paint() { A.go('pick'); }

    var show = avail.slice();  // 矩阵覆盖全部可用孩子

    root.innerHTML = head('随机选人',
      '池里还有 ' + avail.length + ' 人 · 名字矩阵覆盖全部 · 抽过自动退出',
      gseg(A.grade) +
      '<button class="btn ghost" id="wReset"><svg class="ic"><use href="#ic-refresh"/></svg>重置</button>' +
      '<button class="btn ghost" id="wMode">' + (A.state.pmode === 'card' ? '转盘模式' : '抽卡模式') + '</button>');

    root.innerHTML += '<div class="grid2" style="grid-template-columns:1fr .8fr">' +
      '<div class="panel"><div class="p-b">' +
      (A.state.pmode === 'card' ? cardArea(show) :
        '<div class="pick-grid" id="pickGrid">' + show.map(function (id) {
          var c = S.child(id); if (!c) return '';
          return '<div class="pick-cell" data-pid="' + id + '">' +
            '<span class="pick-av">' + av(c) + '</span>' +
            '<span class="pick-nm">' + esc(c.name) + '</span></div>';
        }).join('') + '</div>' +
        '<div class="row mt16" style="justify-content:center">' +
        '<button class="btn primary big" id="go">' +
        '<svg class="ic"><use href="#ic-wheel"/></svg>随机抽人</button></div>') +
      '<div id="winner" class="mt16"></div>' +
      '</div></div>' +

      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-check"/></svg></span><h3>已抽到</h3>' +
      '<div class="right"><span class="small muted">' + used.length + '/' + pool.length + '</span></div></div>' +
      '<div class="p-b"><div class="picked-list">' +
      (used.length ? used.slice().reverse().map(function (id) {
        var c = S.child(id); if (!c) return '';
        var st = A.state.mark && A.state.mark[id];
        return '<div class="picked">' + av(c, 'sm') + '<span>' + esc(c.name) + '</span><span class="spacer"></span>' +
          '<button class="btn sm ghost" data-m="' + id + ':ok"' + (st === 'ok' ? ' style="color:var(--ok);border-color:#D8E6D9"' : '') + '>答对</button>' +
          '<button class="btn sm ghost" data-m="' + id + ':think"' + (st === 'think' ? ' style="color:var(--warn)"' : '') + '>再想想</button>' +
          '<button class="btn sm" data-g="' + id + '" title="给一朵小红花"><svg class="ic"><use href="#ic-flower"/></svg></button>' +
          '</div>';
      }).join('') : '<div class="small muted">还没抽过。举手的总是一批孩子，转盘的作用就是让老师不用选。</div>') +
      '</div></div>' +
      '<div class="p-b small muted" style="border-top:1px solid var(--line2)">' +
      '<b>抽签本身不给花。</b>回答问题值得表扬时，点花按钮从加分台给——参与不该奖励，答得好才奖励。</div>' +
      '</div></div>';

    function cardArea(list) {
      return '<div id="cardBox" style="min-height:220px;display:grid;place-items:center">' +
        '<div style="text-align:center">' +
        '<div style="width:152px;height:192px;border-radius:14px;border:1px solid var(--line);background:var(--paper2);display:grid;place-items:center;font-size:40px;color:var(--ink3)">' +
        '<svg class="ic"><use href="#ic-flower"/></svg></div>' +
        '<button class="btn primary big mt16" id="go">抽一张</button></div></div>';
    }

    bseg(root, null, function (g) { A.grade = g; A.state.pool = null; A.state.used = []; paint(); });
    $('#wReset').onclick = function () { A.state.used = []; A.state.pool = null; A.state.mark = {}; paint(); };
    $('#wMode').onclick = function () { A.state.pmode = A.state.pmode === 'card' ? 'wheel' : 'card'; paint(); };

    var go = $('#go', root);
    if (go) go.onclick = function () {
      if (!avail.length) return;
      if (A.state.pmode === 'card') {
        var idc = avail[Math.floor(Math.random() * avail.length)];
        var cc = S.child(idc);
        $('#cardBox').innerHTML = '<div style="text-align:center;animation:bloom .5s cubic-bezier(.3,1.4,.5,1)">' +
          '<div style="width:152px;height:192px;border-radius:14px;border:1px solid var(--line);background:var(--paper);display:grid;place-items:center;box-shadow:var(--shadow)">' +
          '<div>' + av(cc, 'lg') + '<div style="margin-top:8px;font-size:17px;font-weight:600">' + esc(cc.name) + '</div></div></div>' +
          '<div class="row mt16" style="justify-content:center"><button class="btn primary" id="again">再抽</button>' +
          '<button class="btn" id="keep">就是他</button></div></div>';
        $('#again').onclick = paint;
        $('#keep').onclick = function () { land(idc); };
      } else {
        // 矩阵滚动抽人：随机高亮在格子间跳动，逐渐减速，最后停在选中者
        var target = avail[Math.floor(Math.random() * avail.length)];
        var cells = $$('.pick-cell', root);
        var goBtn = $('#go', root); if (goBtn) goBtn.disabled = true;
        var rounds = 2, ticks = 0, total = rounds * show.length + show.indexOf(target);
        if (total < 0) total = rounds * show.length;
        var seq = [];
        for (var t = 0; t < total; t++) seq.push(show[t % show.length]);
        seq.push(target); // 最后定格
        var i = 0;
        function stepHighlight() {
          $$('.pick-cell.on', root).forEach(function (x) { x.classList.remove('on'); });
          var idNow = seq[i];
          var cell = $('.pick-cell[data-pid="' + idNow + '"]', root);
          if (cell) cell.classList.add('on');
          i++;
          if (i < seq.length) {
            // 先快后慢：间隔从 30ms 递增到 130ms（总时长约 2.6 秒）
            var p = i / seq.length;
            var delay = 30 + p * p * 100;
            setTimeout(stepHighlight, delay);
          } else {
            // 定格庆祝
            if (cell) { cell.classList.add('picked'); cell.classList.remove('on'); }
            A.state.winner = target;
            setTimeout(function () { land(target); }, 550);
          }
        }
        stepHighlight();
      }
    };

    function land(id) {
      if (used.indexOf(id) < 0) used.push(id);
      A.state.used = used; A.state.winner = id; A.state.spin = null;
      paint();
    }

    function renderWinner() {
      var w = $('#winner', root); if (!w) return;
      var id = A.state.winner;
      var c = id ? S.child(id) : null;
      if (!c) { w.innerHTML = ''; return; }
      w.innerHTML = '<div class="panel" style="border-color:#EBC7C8;background:var(--red-soft)">' +
        '<div class="p-b row" style="gap:12px">' + av(c, 'lg') +
        '<div><div style="font-size:19px;font-weight:600">' + esc(c.name) + '</div>' +
        '<div class="small muted">' + S.curGrade().label + ' · 今天已得 ' + S.todayCount(c.id) + ' 朵</div></div>' +
        '<span class="spacer"></span>' +
        '<button class="btn primary" id="wGive"><svg class="ic"><use href="#ic-flower"/></svg>给一朵</button>' +
        '<button class="btn ghost sm" id="wAgain">再抽一次</button>' +
        '</div></div>';
      $('#wGive', w).onclick = function () { A.give(id, 1, '回答得好', [], paint); };
      $('#wAgain', w).onclick = function () { A.state.winner = null; paint(); };
    }

    function paint2() {
      $$('[data-g]', root).forEach(function (b) {
        if (b.closest('#winner')) return;
        b.onclick = function () { A.give(b.dataset.g, 1, '回答得好', [], paint); };
      });
      $$('[data-m]', root).forEach(function (b) {
        b.onclick = function () {
          var p = b.dataset.m.split(':');
          A.state.mark = A.state.mark || {}; A.state.mark[p[0]] = p[1];
          paint();
        };
      });
      renderWinner();
    }
    paint2();
  };

  function wheelSVG(list, angle) {
    var n = Math.max(list.length, 1), R = 190, cx = 210, cy = 210;
    var step = 360 / n;
    var cols = ['#F6DFE0', '#FBEEDC', '#E4EFE3', '#E5EDF4', '#F0E8F2', '#F7E9E2', '#E9F0E8', '#EDE7F5', '#F5EEDF', '#E3EDEB', '#F6E3E6', '#EFEADC'];
    var s = '<svg viewBox="0 0 420 420" style="transform:rotate(' + angle + 'deg)">';
    for (var i = 0; i < n; i++) {
      var a0 = (-90 + i * step) * Math.PI / 180, a1 = (-90 + (i + 1) * step) * Math.PI / 180;
      var x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
      var x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
      var big = step > 180 ? 1 : 0;
      s += '<path d="M' + cx + ' ' + cy + 'L' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
        'A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'Z" fill="' + cols[i % cols.length] + '" stroke="#fff" stroke-width="2"/>';
      var am = (-90 + (i + 0.5) * step) * Math.PI / 180;
      var tx = cx + R * 0.60 * Math.cos(am), ty = cy + R * 0.60 * Math.sin(am);
      var deg = (-90 + (i + 0.5) * step);
      var flip = Math.cos(am) < 0 ? 180 : 0;
      var nm = (S.child(list[i]) || {}).name || '';
      s += '<text x="' + tx.toFixed(1) + '" y="' + ty.toFixed(1) + '" fill="#5C5348" font-size="15" font-family="sans-serif" ' +
        'text-anchor="middle" dominant-baseline="middle" transform="rotate(' + (deg + flip) + ' ' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ')">' +
        esc(nm) + '</text>';
    }
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="30" fill="#FFFCF8" stroke="#E9E1D6" stroke-width="2"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#C97C7E"/>';
    s += '</svg>';
    return s;
  }

  /* =========================================================
     随机分组
     ========================================================= */
  A.pages.group = function (root) {
    var kids = S.activeChildren(A.grade).filter(function (c) {
      var a = S.attOne(c.id, S.today()); return !a || a.status !== 'leave';
    });
    var g = A.state.group || {};
    var nGroup = A.state.nGroup || 5;
    var mode = A.state.gmode || 'random';
    var names = ['苹果组', '香蕉组', '草莓组', '西瓜组', '葡萄组', '桃子组', '橙子组', '樱桃组'];
    var icons = ['flower', 'star', 'heart', 'sun', 'leaf', 'moon', 'sprout', 'cloud'];

    function paint() { A.go('group'); }

    root.innerHTML = head('随机分组', kids.length + ' 人 · ' + nGroup + ' 组 · 按住名字可拖到别组（点一下即可移动）',
      '<select class="sel" id="gmode" style="width:120px">' +
      [['random', '纯随机'], ['mix', '男女均衡'], ['balance', '红花混合']].map(function (o) {
        return '<option value="' + o[0] + '"' + (mode === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>' +
      '<select class="sel" id="gn" style="width:96px">' +
      [2, 3, 4, 5, 6].map(function (n) { return '<option value="' + n + '"' + (n === nGroup ? ' selected' : '') + '>' + n + ' 组</option>'; }).join('') +
      '</select>' +
      '<button class="btn primary" id="gGo"><svg class="ic"><use href="#ic-refresh"/></svg>重新分</button>' +
      '<button class="btn ghost" id="gPrint"><svg class="ic"><use href="#ic-export"/></svg>打印</button>');

    var body = '';
    if (!Object.keys(g).length) {
      body = '<div class="empty"><img class="empty-mascot" src="assets/brand/img/mascot-128.png" alt="" loading="lazy" decoding="async">点「重新分」开始</div>';
    } else {
      body = '<div class="grp-cards">' + Object.keys(g).map(function (k, i) {
        return '<div class="grp' + (A.state.groupJust ? ' grp-pop' : '') + '" data-gi="' + i + '" data-gk="' + esc(k) + '">' +
          '<div class="gh"><span class="ic" style="color:' + ['#C97C7E', '#D9A441', '#8FB08F', '#8AA6BE', '#B08BB5'][i % 5] +
          '"><svg><use href="#ic-' + icons[i % icons.length] + '"/></svg></span><b>' + esc(names[i % names.length]) + '</b>' +
          '<span class="small muted">' + g[k].length + ' 人</span></div>' +
          '<div class="gb">' + g[k].map(function (id) {
            var c = S.child(id); if (!c) return '';
            return '<span class="m" data-id="' + id + '" style="cursor:grab">' + av(c, 'sm') + esc(c.name) + '</span>';
          }).join('') + '</div></div>';
      }).join('') + '</div>';
      A.state.groupJust = false;
    }

    root.innerHTML += '<div class="panel"><div class="p-b">' + body + '</div>' +
      '<div class="p-b tight small muted" style="border-top:1px solid var(--line2)">' +
      '<b>分组不给花。</b>但小组合作被表扬时，可以在加分台用批量模式整组给——同一批次号，错了能一次撤回。</div></div>';

    $('#gmode').onchange = function () { A.state.gmode = this.value; };
    $('#gn').onchange = function () { A.state.nGroup = +this.value; A.state.group = {}; paint(); };
    $('#gGo').onclick = function () {
      /* 分组过程动画：卡片快速洗牌，再落进各小组，吸引孩子注意 */
      var stage = document.createElement('div');
      stage.className = 'grp-shuffle';
      stage.setAttribute('aria-hidden', 'true');
      var pool = kids.slice(); shuffle(pool);
      stage.innerHTML = '<div class="grp-shuffle-inner"><div class="grp-shuffle-title"><svg class="ic"><use href="#ic-group"/></svg>正在分组…</div>' +
        '<div class="grp-shuffle-cards">' + pool.map(function (c, i) {
          return '<span class="gs-card" style="--i:' + i + '">' + av(c, 'sm') + '<b>' + esc(c.name) + '</b></span>';
        }).join('') + '</div></div>';
      document.body.appendChild(stage);
      if (window.ClassroomMode && ClassroomMode.speak) ClassroomMode.speak('开始分组啦，看看你会在哪一组？');
      setTimeout(function () {
        A.state.group = makeGroups(kids, nGroup, A.state.gmode || 'random');
        A.state.groupJust = true;
        stage.classList.add('out');
        setTimeout(function () { if (stage.parentNode) stage.remove(); paint(); }, 260);
      }, 1500);
    };
    $('#gPrint').onclick = function () { window.print(); };

    $$('.m[data-id]', root).forEach(function (el) {
      el.onclick = function () {
        var id = el.dataset.id;
        var keys = Object.keys(A.state.group);
        var cur = keys.filter(function (k) { return A.state.group[k].indexOf(id) >= 0; })[0];
        var i = keys.indexOf(cur);
        var next = keys[(i + 1) % keys.length];
        A.state.group[cur] = A.state.group[cur].filter(function (x) { return x !== id; });
        A.state.group[next].push(id);
        paint();
      };
      /* 拖拽换组：拖起孩子卡片放到任意组里 */
      el.setAttribute('draggable', 'true');
      el.ondragstart = function (e) {
        el.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', el.dataset.id); e.dataTransfer.effectAllowed = 'move'; } catch (err) { }
      };
      el.ondragend = function () { el.classList.remove('dragging'); };
    });
    $$('.grp', root).forEach(function (card) {
      card.ondragover = function (e) { e.preventDefault(); card.classList.add('drag-over'); };
      card.ondragleave = function () { card.classList.remove('drag-over'); };
      card.ondrop = function (e) {
        e.preventDefault(); card.classList.remove('drag-over');
        var id = ''; try { id = e.dataTransfer.getData('text/plain'); } catch (err) { }
        if (!id) return;
        var keys = Object.keys(A.state.group);
        var to = keys[+card.dataset.gi];
        if (!to) return;
        keys.forEach(function (k) { A.state.group[k] = A.state.group[k].filter(function (x) { return x !== id; }); });
        A.state.group[to].push(id);
        U.toast((S.child(id) || {}).name + ' 换到 ' + names[+card.dataset.gi % names.length] + ' 啦', 'ok');
        paint();
      };
    });
  };

  /* =========================================================
     倒计时（独立页）
     ========================================================= */
  A.pages.countdown = function (root) {
    var mins = [1, 2, 3, 5, 10, 15, 20, 30];
    var cards = mins.map(function (m, i) {
      var cols = ['coral', 'sun', 'mint', 'sky', 'grape', 'peach', 'berry', 'leaf'];
      return '<button type="button" class="cd-card cd-' + cols[i % cols.length] + '" data-cd="' + m + '">' +
        '<span class="cd-card-ico"><span class="cd-mini-ring"><svg viewBox="0 0 48 48" aria-hidden="true">' +
        '<circle cx="24" cy="26" r="17" class="cd-ring-bg"/><circle cx="24" cy="26" r="17" class="cd-ring-fg" stroke-dasharray="' +
        (107 * m / 30).toFixed(1) + ' 107"/><path d="M20 3h8M24 3v6M24 26l8-6" class="cd-hand"/></svg></span></span>' +
        '<b>' + m + '</b><small>分钟</small></button>';
    }).join('');
    root.innerHTML = '<div class="phead"><div><h1>倒计时</h1>' +
      '<div class="sub">点一个常用分钟直接开始，小动物会沿着跑道陪小朋友一起跑</div></div>' +
      '<div class="right"><span class="chip"><svg class="ic"><use href="#ic-timer"/></svg>全屏投影 · 最后 10 秒会响铃</span></div></div>' +
      '<div class="cd-grid" role="group" aria-label="选择倒计时时长">' + cards +
      '<div class="cd-card cd-custom">' +
      '<span class="cd-card-ico"><svg class="ic"><use href="#ic-edit"/></svg></span>' +
      '<b>自定义</b>' +
      '<div class="cd-custom-row"><input class="inp" id="cdCustomMin" type="number" min="1" max="180" inputmode="numeric" value="6" aria-label="自定义分钟数"><span>分钟</span>' +
      '<button type="button" class="btn primary sm" id="cdCustomGo">开始</button></div></div></div>' +
      '<div class="panel mt16"><div class="p-b cd-tip-row">' +
      '<span class="cd-tip-ico"><svg class="ic"><use href="#ic-star"/></svg></span>' +
      '<div><b>给小朋友的小提示</b><div class="small muted">倒计时开始后：空格暂停 / 继续，Esc 退出，点小动物可以换一只更喜欢的生肖陪跑。</div></div>' +
      '</div></div>';
    $$('[data-cd]', root).forEach(function (b) {
      b.onclick = function () { A.fullCountdown(+b.dataset.cd * 60, b.dataset.cd + ' 分钟'); };
    });
    var go = $('#cdCustomGo', root), inp = $('#cdCustomMin', root);
    function startCustom() {
      var m = parseFloat(inp && inp.value);
      if (!m || m <= 0) { U.toast('先填一个分钟数', 'bad'); if (inp) inp.focus(); return; }
      if (m > 180) m = 180;
      A.fullCountdown(Math.round(m * 60), Math.round(m) + ' 分钟');
    }
    if (go) go.onclick = startCustom;
    if (inp) inp.onkeydown = function (e) { if (e.key === 'Enter') startCustom(); };
  };

  function makeGroups(kids, n, mode) {
    var arr = kids.slice();
    if (mode === 'mix') {
      var b = arr.filter(function (c) { return c.gender === 'b'; });
      var g = arr.filter(function (c) { return c.gender === 'g'; });
      shuffle(b); shuffle(g);
      arr = [];
      while (b.length || g.length) { if (b.length) arr.push(b.shift()); if (g.length) arr.push(g.shift()); }
    } else if (mode === 'balance') {
      arr.sort(function (a, b) { return S.balance(b.id) - S.balance(a.id); });
    } else shuffle(arr);
    var out = {};
    for (var i = 0; i < n; i++) out['g' + i] = [];
    if (mode === 'balance') {
      var order = [];
      for (var r = 0; r < Math.ceil(arr.length / n); r++) {
        var seq = r % 2 ? Array.from({ length: n }, function (_, i) { return n - 1 - i; }) : Array.from({ length: n }, function (_, i) { return i; });
        seq.forEach(function (k) { if (arr[r * n + k]) order.push(arr[r * n + k]); });
      }
      order.forEach(function (c, i) { out['g' + (i % n)].push(c.id); });
    } else {
      arr.forEach(function (c, i) { out['g' + (i % n)].push(c.id); });
    }
    return out;
  }
  A.makeGroups = makeGroups;
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } }

  /* ---- 全屏倒计时：跑道上的十二生肖（小动物随剩余时间向前跑） ---- */
  var ZODIAC = [
    ['rat', '鼠'], ['ox', '牛'], ['tiger', '虎'], ['rabbit', '兔'],
    ['dragon', '龙'], ['snake', '蛇'], ['horse', '马'], ['goat', '羊'],
    ['monkey', '猴'], ['rooster', '鸡'], ['dog', '狗'], ['pig', '猪']
  ];
  function zodiacSrc(k) { return 'assets/zodiac/' + k + '.png'; }
  function zodiacSaved() {
    var k = null; try { k = localStorage.getItem('sg_zodiac_anim'); } catch (e) { }
    for (var i = 0; i < ZODIAC.length; i++) if (ZODIAC[i][0] === k) return k;
    return 'rabbit';
  }

  function fullscreenCountdown(total, label, io) {
    if (!total || total <= 0) { if (window.UI) UI.toast('先选一个时长'); return; }
    io = io || { beep: beep, chime: chime };
    var left = total, tmr = null, paused = false, ended = false, cur = zodiacSaved();
    var box = document.createElement('div');
    box.className = 'fsd zsc-' + cur;
    // CSP 安全：内联 style 会被桌面壳剥离，颜色走预定义类、位置/动画参数走 data-css + CSSOM 写回
    function hydrateFx(root) {
      UI.$$('[data-css]', root).forEach(function (el) {
        (el.getAttribute('data-css') || '').split(';').forEach(function (pair) {
          var kv = pair.split('='); if (kv.length < 2) return;
          var k = kv[0], v = kv.slice(1).join('=');
          if (k.indexOf('--') === 0) el.style.setProperty(k, v);
          else el.style[k] = v;
        });
      });
    }
    var flowers = '';
    for (var fi = 0; fi < 22; fi++) {
      flowers += '<i class="fsd-fc' + (fi % 4 + 1) + '" data-css="left=' + (2 + fi * 4.4).toFixed(2) +
        '%;bottom=' + ((fi * 37) % 17) + 'px"></i>';
    }
    var zparts = '';
    for (var zi = 0; zi < 14; zi++) zparts += '<i class="fz' + (zi % 5 + 1) + '"></i>';
    box.innerHTML =
      '<div class="fsd-scene" aria-hidden="true">' +
      '<div class="fsd-zsky"></div>' +
      '<div class="fsd-sun"></div>' +
      '<div class="fsd-cloud f1"></div><div class="fsd-cloud f2"></div><div class="fsd-cloud f3"></div>' +
      '<div class="fsd-far"></div><div class="fsd-hill h1"></div><div class="fsd-hill h2"></div>' +
      '<div class="fsd-ground"></div><img class="fsd-zanimal" id="fsdZAnimal" alt="" draggable="false">' +
      '<div class="fsd-zparts">' + zparts + '</div>' +
      '<div class="fsd-flowers">' + flowers + '</div>' +
      '</div>' +
      '<div class="fsd-head">' +
      '<div class="fsd-label">' + UI.esc(label || '倒计时') + '</div>' +
      '<div class="fsd-num" id="fsdNum"></div>' +
      '</div>' +
      '<div class="fsd-lane">' +
      '<div class="fsd-track">' +
      '<div class="fsd-track-fill" id="fsdTrack"></div>' +
      '<div class="fsd-finish"></div>' +
      '<div class="fsd-runner" id="fsdRunner" title="点我跳一跳"><div class="fsd-run-shadow"></div>' +
      '<div class="fsd-speed"><i></i><i></i><i></i></div>' +
      '<div class="fsd-run-hop"><img id="fsdSprite" alt="" draggable="false"></div>' +
      '<div class="fsd-dust"><i></i><i></i><i></i></div></div>' +
      '</div>' +
      '<div class="fsd-burst" id="fsdBurst"></div>' +
      '</div>' +
      '<div class="fsd-pick" id="fsdPick"></div>' +
      '<div class="fsd-bar">' +
      '<button class="btn" id="fsdPause">暂停</button>' +
      '<button class="btn ghost" data-add="30">+30 秒</button>' +
      '<button class="btn ghost" data-add="-30">−30 秒</button>' +
      '<button class="btn ghost" id="fsdTheme">暗色</button>' +
      '<button class="btn ghost" id="fsdExit">退出</button>' +
      '</div>' +
      '<div class="fsd-hint">空格 暂停 / 继续　·　Esc 退出　·　点小动物换一只跑</div>' +
      '<div class="fsd-confetti" id="fsdConfetti" aria-hidden="true"></div>';
    document.body.appendChild(box);
    hydrateFx(box);
    /* 不再自动进入浏览器全屏：全屏会闪一下窗口、还会顶掉教室大屏的底栏。
       计时器本身仍是铺满应用的大字画面，需要真全屏时点顶栏「全屏」即可。 */

    var numEl = box.querySelector('#fsdNum'), barEl = box.querySelector('#fsdTrack'),
      runEl = box.querySelector('#fsdRunner'), spriteEl = box.querySelector('#fsdSprite'),
      zanimalEl = box.querySelector('#fsdZAnimal'),
      burstEl = box.querySelector('#fsdBurst'), confEl = box.querySelector('#fsdConfetti'),
      pickEl = box.querySelector('#fsdPick');

    function setZodiac(k, save) {
      cur = k;
      if (save) { try { localStorage.setItem('sg_zodiac_anim', cur); } catch (e) { } }
      box.className = 'fsd zsc-' + cur + (paused ? ' paused' : '') + (ended ? ' done' : '') +
        (box.classList.contains('dark') ? ' dark' : '');
      spriteEl.src = zodiacSrc(cur); spriteEl.alt = cur;
      if (zanimalEl) { zanimalEl.src = zodiacSrc(cur); zanimalEl.alt = ''; }
      UI.$$('[data-z]', pickEl).forEach(function (x) { x.classList.toggle('on', x.dataset.z === cur); });
      // 换动物时小动物原地蹦一下，提醒小朋友看它
      runEl.classList.remove('swap'); void runEl.offsetWidth; runEl.classList.add('swap');
      setTimeout(function () { runEl.classList.remove('swap'); }, 650);
    }
    function drawPick() {
      pickEl.innerHTML = ZODIAC.map(function (z) {
        return '<button type="button" data-z="' + z[0] + '"' + (z[0] === cur ? ' class="on"' : '') +
          ' title="' + z[1] + '"><img src="' + zodiacSrc(z[0]) + '" alt="' + z[1] + '" draggable="false"><span>' + z[1] + '</span></button>';
      }).join('');
      UI.$$('[data-z]', pickEl).forEach(function (b) {
        b.onclick = function () { setZodiac(b.dataset.z, true); };
      });
    }
    drawPick();
    setZodiac(cur, false);
    runEl.onclick = function () {
      if (ended) return;
      runEl.classList.remove('hop'); void runEl.offsetWidth; runEl.classList.add('hop');
      setTimeout(function () { runEl.classList.remove('hop'); }, 700);
    };

    function fmt(s) {
      return (s < 0 ? '-' : '') + pad(Math.floor(Math.abs(s) / 60)) + ':' + pad(Math.abs(s) % 60);
    }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function draw() {
      var s = fmt(left);
      if (s !== numEl.getAttribute('data-s')) {
        // 分位翻入：DawnUI number-scrub 思路，每位的个位变化时重播翻入
        var prev = (numEl.getAttribute('data-s') || '').split('');
        numEl.innerHTML = s.split('').map(function (ch, i) {
          if (ch === ':') return '<span class="fsd-sep">:</span>';
          return '<span class="fsd-digit' + (prev[i] !== ch ? ' flip' : '') + '">' + ch + '</span>';
        }).join('');
        numEl.setAttribute('data-s', s);
      }
      var warn = left <= 30 && left > 0;
      numEl.classList.toggle('warn', warn);
      numEl.classList.toggle('flash', left <= 10 && left > 0);
      box.classList.toggle('warn', warn);
      var p = Math.max(0, Math.min(1, 1 - left / total));
      var pos = 5 + p * 95;                       // 进度 → 跑道上的百分比位置：起点 5%，到 00:00 正好抵达终点旗
      runEl.style.left = pos + '%';
      runEl.classList.toggle('warn', warn);
      barEl.style.width = pos + '%';
    }
    function tick() {
      if (paused || ended) return;
      left--; draw();
      if (left <= 0) end();
    }
    function burst() {
      // 从动物当前位置向上喷：短纸屑 + 长飘带 + 扩散光圈
      burstEl.style.left = runEl.style.left;
      function piece() {
        var ang = (-168 + Math.random() * 156) * Math.PI / 180;   // 全部朝上
        var dist = 90 + Math.random() * 190;
        return 'class="fsd-c' + ((Math.random() * 7) | 0) + 1 + '" data-css="--dx=' +
               (Math.cos(ang) * dist).toFixed(0) + 'px;--dy=' + (Math.sin(ang) * dist).toFixed(0) + 'px;' +
               '--rot=' + ((Math.random() * 900 - 450) | 0) + 'deg;animation-delay=' +
               (Math.random() * 160).toFixed(0) + 'ms;animation-duration=' +
               (1.2 + Math.random() * .7).toFixed(2) + 's"';
      }
      var h = '<span class="fsd-burst-ring"></span>';
      for (var i = 0; i < 38; i++) h += '<i ' + piece() + '></i>';
      for (var j = 0; j < 16; j++) h += '<b ' + piece() + '></b>';
      burstEl.innerHTML = h;
      hydrateFx(burstEl);
      setTimeout(function () { if (burstEl) burstEl.innerHTML = ''; }, 2400);

      // 满屏彩带：从屏幕上方随机位置落下，纸屑 + 飘带
      var rain = '';
      for (var k = 0; k < 90; k++) {
        rain += '<i class="fsd-c' + ((Math.random() * 7) | 0) + 1 + '" data-css="left=' + (Math.random() * 100).toFixed(2) +
          '%;--sz:' + (6 + Math.random() * 6).toFixed(0) + 'px;--sway:' + ((Math.random() * 180 - 90) | 0) + 'px;' +
          '--rot:' + ((Math.random() * 1080 - 540) | 0) + 'deg;--delay:' + (Math.random() * 900).toFixed(0) + 'ms;' +
          '--dur:' + (2.4 + Math.random() * 1.7).toFixed(2) + 's"></i>';
      }
      for (var m = 0; m < 30; m++) {
        rain += '<b class="fsd-c' + ((Math.random() * 7) | 0) + 1 + '" data-css="left=' + (Math.random() * 100).toFixed(2) +
          '%;--sway:' + ((Math.random() * 180 - 90) | 0) + 'px;' +
          '--rot:' + ((Math.random() * 1080 - 540) | 0) + 'deg;--delay:' + (Math.random() * 900).toFixed(0) + 'ms;' +
          '--dur:' + (2.6 + Math.random() * 1.8).toFixed(2) + 's"></b>';
      }
      confEl.innerHTML = rain;
      hydrateFx(confEl);
      setTimeout(function () { if (confEl) confEl.innerHTML = ''; }, 5200);
    }
    function end() {
      if (ended) return;
      ended = true; clearInterval(tmr); tmr = null;
      box.classList.add('done'); draw(); burst();
      io.chime(); setTimeout(function () { io.chime(); }, 1700);
    }
    draw(); tmr = setInterval(tick, 1000);

    function stopAll() {
      clearInterval(tmr); tmr = null; exitFS();
      if (box.parentNode) box.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) {
      if (e.key === 'Escape') stopAll();
      else if (e.key === ' ') { e.preventDefault(); var p = document.getElementById('fsdPause'); if (p) p.click(); }
    }
    document.getElementById('fsdExit').onclick = stopAll;
    document.getElementById('fsdPause').onclick = function () {
      paused = !paused;
      box.classList.toggle('paused', paused);
      this.textContent = paused ? '继续' : '暂停';
      this.className = paused ? 'btn primary' : 'btn';
    };
    document.getElementById('fsdTheme').onclick = function () {
      var dark = !box.classList.contains('dark');
      box.classList.toggle('dark', dark);
      this.textContent = dark ? '亮色' : '暗色';
    };
    UI.$$('[data-add]', box).forEach(function (b) {
      b.onclick = function () {
        left += +b.dataset.add;
        if (left > total) total = left;
        if (left < 0) left = 0;
        if (ended && left > 0) {
          ended = false; box.classList.remove('done'); burstEl.innerHTML = ''; confEl.innerHTML = '';
          numEl.classList.remove('flash'); numEl.removeAttribute('data-s');
          tmr = setInterval(tick, 1000);
        }
        draw();
      };
    });
    document.addEventListener('keydown', onKey);
  }

  function requestFS(el) {
    try {
      if (el.requestFullscreen) el.requestFullscreen().catch(function () { });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (e) { }
  }
  function exitFS() {
    try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () { }); } catch (e) { }
  }
  A.fullCountdown = function (sec, label) { fullscreenCountdown(sec, label, { beep: beep, chime: chime }); };

  /* =========================================================
     班级工具箱
     ========================================================= */
  function beep() {
    try {
      var ac = new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), g = ac.createGain();
      o.connect(g); g.connect(ac.destination);
      o.frequency.value = 880; g.gain.value = .12;
      o.start(); setTimeout(function () { o.stop(); ac.close(); }, 420);
    } catch (e) { }
  }
  function chime() {   // 结束时三声上扬铃，比单声更抓注意力
    try {
      var ac = new (window.AudioContext || window.webkitAudioContext)();
      [784, 988, 1175].forEach(function (f, i) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.connect(g); g.connect(ac.destination);
        o.frequency.value = f; g.gain.value = .14;
        var t0 = ac.currentTime + i * 0.22;
        o.start(t0); o.stop(t0 + 0.34);
      });
      setTimeout(function () { ac.close(); }, 1400);
    } catch (e) { }
  }

  A.fullCountdown = function (sec, label) { fullscreenCountdown(sec, label, { beep: beep, chime: chime }); };

  var toolsTmr = null;               // 工具箱计时器：全程唯一，页面重建（给花/撤销后 A.go('tools')）不清零
  /* 计时器状态提升到模块级：paint() 重建 DOM 时只按这里重绘，不重置 left/total */
  var toolsClock = { left: 300, total: 300, running: false, done: false, label: '', min: 0 };
  var WATER_MAX = 8;
  var WATER_REASON = '今天喝够了 8 杯水';

  /** 水位对应的 translateY：0 杯在杯底外（opacity 0），满杯再抬 4px 与杯口对齐 */
  function waterTy(n) {
    var h = Math.max(0, Math.min(WATER_MAX, n)) / WATER_MAX;
    return (1 - h) * 52 - (n >= WATER_MAX ? 4 : 0);
  }
  /** 当前水位处的杯内半宽，仅用于椭圆水面宽度；真正裁切由 clipPath 兜底 */
  function waterHalf(n) {
    var y = 58 - (Math.max(0, Math.min(WATER_MAX, n)) / WATER_MAX) * 52;
    if (y <= 48) return Math.max(0, 22 - (y - 6) / 21);
    return Math.max(0, 20 * Math.sqrt(Math.max(0, (58 - y) / 10)));
  }
  /** 胶囊旁的小花标识；flying=飞行动画期间的隐藏态 */
  function wcFlowerHTML(flying) {
    return '<span class="wc-flower' + (flying ? ' wc-flower-flying' : '') +
      '" title="今天已因喝水获得小红花" aria-label="今天已因喝水获得小红花">' +
      '<svg class="ic" aria-hidden="true"><use href="#ic-bloom"/></svg></span>';
  }
  /** 喝水卡：独立结构和类名，不套签到卡的 .att-card / .ok 天蓝顶条 */
  function waterCard(c, n, gotFlower) {
    var key = String(c.id).replace(/[^\w-]/g, '');
    var rx = (waterHalf(n) + 0.4).toFixed(2);
    return '<div class="water-card' + (n >= WATER_MAX ? ' full' : '') + '" data-w="' + esc(c.id) +
      '" role="button" tabindex="0" aria-label="' + esc(c.name) + '，' + n + '/' + WATER_MAX + ' 杯' +
      (n >= WATER_MAX ? '，已达标' : '') + (gotFlower ? '，今天已因喝水获得小红花' : '') +
      '，点击记一杯水，按回车或空格也可以">' +
      '<div class="wc-head"><span class="wc-head-left">' +
      '<span class="wc-who">' + av(c, 'sm') + '<span class="wc-name">' + esc(c.name) + '</span></span>' +
      (gotFlower ? wcFlowerHTML(!!(A.waterFlyFrom && String(A.waterFlyFrom.id) === String(c.id))) : '') +
      '</span>' +
      '<button class="wc-undo" type="button" data-wm="' + esc(c.id) + '" aria-label="撤销一杯水" title="撤销一杯">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M9 8 L5 12 L9 16"/><path d="M5 12 H14 a5 5 0 0 1 5 5"/></svg></button>' +
      '</div>' +
      '<div class="wc-cup"><svg class="wc-svg" viewBox="0 0 46 62" aria-hidden="true">' +
      '<defs><clipPath id="wclip-' + key + '"><path d="M1 6 L3 48 Q3 58 23 58 Q43 58 43 48 L45 6 A22 4 0 0 0 1 6 Z"/></clipPath>' +
      '<linearGradient class="wc-grad" id="wgrad-' + key + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%"/><stop offset="45%"/><stop offset="100%"/></linearGradient></defs>' +
      '<g clip-path="url(#wclip-' + key + ')"><g class="wc-water" style="transform:translateY(' + waterTy(n).toFixed(2) +
      'px);opacity:' + (n === 0 ? '0' : '1') + '">' +
      '<rect x="0" y="6" width="46" height="64" fill="url(#wgrad-' + key + ')"/>' +
      '<ellipse class="wc-wave" cx="19" cy="7" rx="' + rx + '" ry="2.6"/>' +
      '<ellipse class="wc-surface" cx="23" cy="6" rx="' + rx + '" ry="2.5"/></g></g>' +
      '<path class="wc-wall" d="M1 6 L3 48 Q3 58 23 58 Q43 58 43 48 L45 6"/>' +
      '<ellipse class="wc-rim" cx="23" cy="5" rx="22" ry="4"/></svg></div>' +
      '<div class="wc-foot"><span class="wc-count"><span class="wc-pre">今日喝水</span><strong class="wc-num t">' + n +
      '/8 杯</strong></span><span class="wc-badge">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 L10 18 L20 6"/></svg>' +
      '达标</span></div></div>';
  }

  A.pages.water = function (root) {
    var date = S.today();
    var ui = S.db.ui || (S.db.ui = {});
    var water = ui.water && ui.water[date] ? ui.water[date] : {};
    var kids = S.activeChildren(A.grade);

    function paint() { A.go('water'); }

    root.innerHTML = head('喝水打卡', '点卡片 +1 杯 · 右上角撤销钮可退回 · 喝满 8 杯 +1 朵 · ' + U.cnDate(date),
      gseg(A.grade) + '<button class="btn ghost" id="tReset"><svg class="ic"><use href="#ic-refresh"/></svg>清空今日</button>');

    /** 该孩子今天是否已因喝满水得过花（用于防重复发放 / 退回时撤销） */
    function todayWaterEntry(id) {
      return S.ledgerOf(id).filter(function (l) {
        return !l.void && !l.voided && l.reason === WATER_REASON && (l.at || '').slice(0, 10) === date;
      })[0] || null;
    }
    var wcards = kids.map(function (c) {
      return waterCard(c, water[c.id] || 0, !!todayWaterEntry(c.id));
    }).join('');

    var lowWater = kids.filter(function (c) { return (water[c.id] || 0) < 3; }).length;

    root.innerHTML += '<div class="tools-stack">' +
      '<div class="panel tools-water"><div class="p-h"><span class="ic"><svg><use href="#ic-water"/></svg></span><h3>喝水打卡</h3>' +
      '<div class="right"><span class="small muted">点卡片 +1 杯 · 右上角撤销钮可退回 · 喝满 8 杯 +1 朵</span></div></div>' +
      '<div class="p-b"><div class="water-grid">' + wcards + '</div>' +
      '<div class="small muted mt12">' + (lowWater ? '少于 3 杯的有 <b>' + lowWater + '</b> 人，' +
        kids.filter(function (c) { return (water[c.id] || 0) < 3; }).slice(0, 4).map(function (c) { return esc(c.name); }).join('、') + '。'
        : '全班都喝够了。') + '</div></div></div>' +



      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-info"/></svg></span><h3>为什么只有喝水给花</h3></div>' +
      '<div class="p-b small" style="line-height:1.85">' +
      '喝水是能靠自己完成的事，也最容易被忽略，所以给了 1 朵。<br>' +
      '计时、座位都<b>不产生红花</b>：' +
      '排队快、收拾快属于常规，如果什么都给花，红花就贬值了——孩子很快会发现"老师给花不值钱"。<br>' +
      '<span class="muted">这条原则在设置里可以改，但建议别改。</span></div></div>' +
      '</div>';

    bseg(root, null, function (g) { A.grade = g; paint(); });
    $('#tReset').onclick = function () {
      U.confirm('清空今日', '清空今天的喝水记录？同时撤销今天因喝满水发出的花', function () {
        /* 先撤花：否则水记录清了、红花还留在账上 */
        (S.db.ledger || []).filter(function (l) {
          return !l.void && !l.voided && l.reason === WATER_REASON && (l.at || '').slice(0, 10) === date;
        }).forEach(function (l) { S.voidEntry(l.id); });
        if (S.db.ui.water) delete S.db.ui.water[date];
        S.save(); paint();
      }, '清空');
    };

    /* 局部更新单个水杯：不重建整页，水位按 420ms 缓动涨到位；clipPath 保证不越界 */
    function updateCup(cd, n, instant) {
      n = Math.max(0, Math.min(WATER_MAX, n));
      var w = cd.querySelector('.wc-water');
      var rx = (waterHalf(n) + 0.4).toFixed(2);
      if (instant && w) w.style.transition = 'none';
      if (w) {
        w.style.transform = 'translateY(' + waterTy(n).toFixed(2) + 'px)';
        w.style.opacity = n === 0 ? '0' : '1';
      }
      var surf = cd.querySelector('.wc-surface'); if (surf) surf.setAttribute('rx', rx);
      var wave = cd.querySelector('.wc-wave'); if (wave) wave.setAttribute('rx', rx);
      cd.classList.toggle('full', n >= WATER_MAX);
      var num = cd.querySelector('.wc-num'); if (num) num.textContent = String(n) + '/' + WATER_MAX + ' 杯';
      var name = cd.querySelector('.wc-name');
      cd.setAttribute('aria-label', (name ? name.textContent : '') + '，' + n + '/' + WATER_MAX + ' 杯' +
        (n >= WATER_MAX ? '，已达标' : '') + (cd.querySelector('.wc-flower') ? '，今天已因喝水获得小红花' : '') +
        '，点击记一杯水，按回车或空格也可以');
      var undo = cd.querySelector('.wc-undo'); if (undo) undo.disabled = n <= 0;
      if (instant && w) { void w.getBoundingClientRect(); w.style.transition = ''; }
    }
    /** 只在当前卡片上增删小花标识，不重建页面 */
    function refreshFlower(cd, has, flying) {
      var head = cd && cd.querySelector('.wc-head-left'); if (!head) return;
      var old = cd.querySelector('.wc-flower');
      if (has && !old) head.insertAdjacentHTML('beforeend', wcFlowerHTML(!!flying));
      if (!has && old) old.remove();
    }
    function ripple(cd) {
      var w = cd.querySelector('.wc-water'); if (!w) return;
      w.classList.remove('ripple'); void w.getBoundingClientRect(); w.classList.add('ripple');
      clearTimeout(cd._waveTimer);
      cd._waveTimer = setTimeout(function () { w.classList.remove('ripple'); }, 700);
    }
    function addOne(cd) {
      var id = cd.dataset.w;
      ui.water = ui.water || {}; ui.water[date] = ui.water[date] || {};
      var n = (ui.water[date][id] || 0) + 1;
      if (n > WATER_MAX) n = 0;
      ui.water[date][id] = n;
      // 同一天只发一次：否则 8 杯归零后可以反复刷一朵
      var already = todayWaterEntry(id);
      if (n === WATER_MAX && !already) {
        var cupRect = cd.querySelector('.wc-cup').getBoundingClientRect();
        A.waterFlyFrom = { id: id, x: cupRect.left + cupRect.width / 2, y: cupRect.top + cupRect.height / 2 };
        updateCup(cd, n); ripple(cd);
        A.give(id, 1, WATER_REASON, [], function () {
          S.save(); refreshFlower(cd, true, true); updateCup(cd, n);
        });
      } else { S.save(); updateCup(cd, n); ripple(cd); }
    }
    $$('.water-grid [data-w]', root).forEach(function (cd) {
      cd.onclick = function (e) {
        if (e.target.closest('.wc-undo')) return;   // 撤销钮不冒泡到卡片
        addOne(cd);
      };
      cd.onkeydown = function (e) {
        if (e.target !== cd) return;                // 撤销钮上的按键不触发加杯
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault(); addOne(cd);
        }
      };
    });
    /* 撤回一杯：误点两次可以退回；退回后已发的那朵花自动撤销 */
    $$('.water-grid .wc-undo', root).forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var id = b.dataset.wm;
        ui.water = ui.water || {}; ui.water[date] = ui.water[date] || {};
        var n = (ui.water[date][id] || 0) - 1;
        if (n < 0) n = 0;
        ui.water[date][id] = n;
        // 退回后条件不成立 → 撤销今天发出去的那朵；每天最多一朵，不会误撤
        var got = todayWaterEntry(id);
        if (got) S.voidEntry(got.id);
        S.save();
        var cd = b.closest('[data-w]');
        updateCup(cd, n); ripple(cd);
        refreshFlower(cd, false); updateCup(cd, n);
        if (got) U.toast('已退回一杯，同时撤销了那朵花');
      };
      b.onkeydown = function (e) { e.stopPropagation(); };
    });
  };

  /* =========================================================
     班级工具箱（计时器等；喝水打卡已独立为 water 页）
     ========================================================= */
  A.pages.tools = function (root) {
    var date = S.today();

    root.innerHTML = head('班级工具箱', '计时器等课堂工具 · ' + U.cnDate(date), '');
    root.innerHTML += '<div class="grid2">' +
      '<div class="grid2 mt16">' +
      '<div class="panel"><div class="p-h"><span class="ic"><svg><use href="#ic-timer"/></svg></span><h3>计时器</h3>' +
      '<div class="right"><span class="small muted">选时长开始 · 可一键投影</span></div></div>' +
      '<div class="p-b">' +
      '<div class="tcard" id="tCard">' +
      '<div class="tcard-main">' +
      '<div class="tclock-face" id="tClock">' + UI.clockFace(72) + '</div>' +
      '<div class="tnum-wrap"><div class="tnum" id="tnum">05:00</div><div class="tstate" id="tState">选个时长开始</div></div>' +
      '</div>' +
      '<div class="ttrack"><div class="ttrack-fill" id="tTrack"></div></div>' +
      '<div class="t-group t-dur"><span class="t-label">时长</span><div class="t-btns">' +
      [[1, '1 分钟'], [3, '3 分钟'], [5, '5 分钟'], [10, '10 分钟'], [15, '15 分钟']].map(function (t) {
        return '<button class="btn sm" data-t="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div></div>' +
      '<div class="t-group t-scene"><span class="t-label">常用</span><div class="t-btns">' +
      [[2, '洗手'], [5, '收玩具'], [10, '户外活动'], [15, '午睡安抚'], [30, '自由活动']].map(function (t) {
        return '<button class="btn sm ghost" data-ft="' + t[0] + '">' + t[1] + ' ' + t[0] + '′</button>';
      }).join('') + '</div></div>' +
      '<div class="t-actions">' +
      '<button class="btn sm ghost" id="tStop">停</button>' +
      '<button class="btn sm primary" id="tFull"><svg class="ic"><use href="#ic-pc"/></svg>全屏倒计时</button>' +
      '</div>' +
      '<div class="t-tip">洗手、收玩具、排队都用它，结束会响铃。<b>全屏模式</b>给孩子看：大数字 + 小动物沿跑道跑，终点撒彩带；空格暂停 / Esc 退出 / 可临时加减 30 秒。</div>' +
      '</div></div></div>' +

      '</div>';

    /* 计时器：状态在模块级 toolsClock；A.go('tools') 重建 DOM 后只按状态重绘，不重置 */
    function paintClock(scope) {
      scope = scope || document;
      var left = Math.max(0, toolsClock.left), total = toolsClock.total;
      var el = scope.querySelector('#tnum');
      if (el) el.textContent = S.pad(Math.floor(left / 60)) + ':' + S.pad(left % 60);
      UI.setClock(scope.querySelector('#tClock'), left, total);
      var bar = scope.querySelector('#tTrack');
      if (bar) bar.style.width = (total > 0 ? Math.max(0, Math.min(1, left / total)) * 100 : 0) + '%';
      var card = scope.querySelector('#tCard');
      if (card) card.classList.toggle('warn', left <= 30 && left > 0);
    }
    function paintState(scope) {
      scope = scope || document;
      var state = scope.querySelector('#tState'), card = scope.querySelector('#tCard');
      if (card) card.classList.toggle('running', !!toolsClock.running);
      if (state) state.textContent = toolsClock.done ? '时间到'
        : toolsClock.running ? '计时中 · ' + toolsClock.label
          : (toolsClock.left > 0 && toolsClock.left < toolsClock.total ? '已暂停' : '选个时长开始');
      $$('#tCard [data-t]', scope).forEach(function (x) {
        x.classList.toggle('on', +x.dataset.t === toolsClock.min && toolsClock.running);
      });
    }
    function tick() {
      toolsClock.left--;
      if (toolsClock.left <= 0) {
        clearInterval(toolsTmr); toolsTmr = null;
        toolsClock.left = 0; toolsClock.running = false; toolsClock.done = true;
      }
      paintClock(); paintState();          // document 级选择器：不绑定旧 root
      if (toolsClock.done) { beep(); U.toast('时间到'); }
    }
    paintClock(root); paintState(root);
    $$('#tCard [data-t]', root).forEach(function (b) {
      b.onclick = function () {
        toolsClock.total = +b.dataset.t * 60; toolsClock.left = toolsClock.total;
        toolsClock.running = true; toolsClock.done = false;
        toolsClock.label = b.textContent.trim(); toolsClock.min = +b.dataset.t;
        clearInterval(toolsTmr);
        toolsTmr = setInterval(tick, 1000);
        paintClock(root); paintState(root);
      };
    });
    var st = $('#tStop', root); if (st) st.onclick = function () {
      clearInterval(toolsTmr); toolsTmr = null;
      toolsClock.running = false;
      paintState(root);
    };

    /* 全屏倒计时：上面选好时长后点这里投影到白板 */
    if ($('#tFull', root)) $('#tFull').onclick = function () {
      fullscreenCountdown(toolsClock.left, '时间到', { beep: beep, chime: chime });
    };
    $$('#tCard [data-ft]', root).forEach(function (b) {
      b.onclick = function () {
        fullscreenCountdown(+b.dataset.ft * 60, b.textContent.replace(/\s*\d+′$/, '').trim(),
          { beep: beep, chime: chime });
      };
    });

  };
})();
