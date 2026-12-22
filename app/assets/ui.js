/* =========================================================
   ui.js · 通用界面组件
   ========================================================= */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function h(html) {
    var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild;
  }

  /* ---------------- 提示 ---------------- */
  /* 表单下拉：自定义组件（替代原生 select 的系统蓝菜单），标记逐字沿用站内 .pselect 的语义 */
  var CSEL_CHEV = '<svg class="csel-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var CSEL_TICK = '<svg class="csel-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function toast(msg, kind) {
    var box = $('#toasts');
    // 相同内容不重复堆叠，避免连续切换设置时刷屏。
    for (var i = 0; i < box.children.length; i++) {
      if (box.children[i].textContent === String(msg)) return;
    }
    var t = h('<div class="toast ' + (kind || '') + '">' + esc(msg) + '</div>');
    if (box.children.length >= 2) box.removeChild(box.firstElementChild);
    box.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .3s, transform .3s';
      t.style.opacity = '0'; t.style.transform = 'translateX(20px)';
      setTimeout(function () { t.remove(); }, 320);
    }, kind === 'bad' ? 3200 : 2200);
  }

  /* ---------------- 模态 ---------------- */
  var modalStack = [];
  /* closeModal(mask)：只关指定的那个弹窗（开二级弹窗时不能被外层误关）；
     不传参时关最上面一个（兼容既有 UI.close() 调用）。 */
  function closeModal(which) {
    var i = which ? modalStack.indexOf(which) : modalStack.length - 1;
    if (i < 0) return;
    var m = modalStack.splice(i, 1)[0];
    m._closed = true;
    if (m._outside) { document.removeEventListener('pointerdown', m._outside, true); m._outside = null; }
    var box = $('.modal', m);
    if (box && !box.classList.contains('closing')) {
      box.classList.add('closing');                   // 退场与入场同路径（契约 §4.4）
      setTimeout(function () { m.remove(); }, 200);
    } else if (!box) { m.remove(); }
    if (!modalStack.length) document.body.style.overflow = '';
  }
  function openModal(o) {
    var mask = h('<div class="mask"><div class="modal ' + (o.wide ? 'wide' : '') + ' ' + (o.className || '') + '">' +
      '<div class="mh">' + (o.icon ? '<span class="ic" style="font-size:17px;color:var(--ink3)"><svg><use href="#ic-' + o.icon + '"/></svg></span>' : '') +
      '<h3>' + esc(o.title || '') + '</h3>' +
      '<button class="btn ghost icon sm x" data-x>' +
      '<svg class="ic"><use href="#ic-close"/></svg></button></div>' +
      '<div class="mb">' + (o.body || '') + '</div>' +
      (o.buttons && o.buttons.length ? '<div class="mf"></div>' : '') +
      '</div></div>');
    var foot = $('.mf', mask);
    (o.buttons || []).forEach(function (b) {
      var btn = h('<button class="btn ' + (b.cls || '') + '">' + esc(b.label) + '</button>');
      btn.onclick = function () {
        if (mask._closed) return;                      // 关闭中不再响应，防连点重复提交
        if (!b.onClick || b.onClick(mask) !== false) { if (b.keep !== true) closeModal(mask); }
      };
      foot.appendChild(btn);
    });
    mask.addEventListener('mousedown', function (e) { if (e.target === mask) closeModal(mask); });
    /* 弹层本身不再铺满屏幕（WebView2 白屏问题），点卡片外面统一用文档级监听收起；
       自定义下拉的浮层挂在 body 上，必须放过，否则点选项会被当成"点外面"。 */
    mask._outside = function (e) {
      if (mask._closed) return;
      var t = e.target;
      if (!t || mask.contains(t)) return;
      if (t.closest && t.closest('.csel-list')) return;
      /* 弹窗不再有全屏遮罩挡着，点外面那一下要吃掉，别让底下的按钮跟着响应 */
      e.preventDefault(); e.stopPropagation();
      var swallow = function (ev) { ev.preventDefault(); ev.stopPropagation(); document.removeEventListener('click', swallow, true); };
      document.addEventListener('click', swallow, true);
      closeModal(mask);
    };
    setTimeout(function () {
      if (!mask._closed) document.addEventListener('pointerdown', mask._outside, true);
    }, 0);
    $('[data-x]', mask).onclick = function () { closeModal(mask); };
    $('#modalRoot').appendChild(mask);
    enhanceSelects(mask);
    modalStack.push(mask);
    document.body.style.overflow = 'hidden';
    if (o.onMount) o.onMount(mask);
    setTimeout(function () {
      var f = $('input:not([type="hidden"]),select,textarea,.csel-trigger', mask);
      if (f && !o.noFocus) f.focus();
    }, 30);
    return mask;
  }
  function confirmBox(title, msg, onYes, yesLabel) {
    openModal({
      title: title, icon: 'warn',
      body: '<div style="font-size:13.5px;line-height:1.75">' + msg + '</div>',
      buttons: [
        { label: '取消', cls: 'ghost' },
        { label: yesLabel || '确定', cls: 'danger', onClick: onYes }
      ]
    });
  }

  /* ---------------- 自定义下拉（.csel）交互 ----------------
     同一套交互供两处复用：
     1) openForm 的 select 字段：值写隐藏 input（沿用 #f_<k>.value 读取）；
     2) enhanceSelects() 增强页面/弹窗里的原生 select.sel：值写回 select 并派发 change，页面逻辑零改动。
     列表 position:fixed 贴触发器定位、空间不足向上翻，避免被 .mb 等滚动容器裁切。 */
  function initCSel(box, onPick) {
    var trigger = $('.csel-trigger', box), list = $('.csel-list', box);
    if (!trigger || !list || box._cselBound) return;
    box._cselBound = true;
    var opts = $$('[role="option"]', list);
    var label = $('.csel-label', box);

    function isOpen() { return box.classList.contains('open'); }
    function selOpt() { return $('[aria-selected="true"]', list); }

    function place() {
      var r = trigger.getBoundingClientRect();
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var gap = 4, margin = 8, want = 224;
      var below = vh - r.bottom - gap - margin;
      var above = r.top - gap - margin;
      var up = below < Math.min(want, 160) && above > below;
      var h = Math.max(96, Math.min(want, up ? above : below));
      var w = Math.max(120, Math.round(r.width));
      /* 先归零并压掉入场动画，量出 fixed 包含块在视口中的原点
         （.modal 的入场动画 fill 会使其成为 fixed 包含块，不能直接写视口坐标） */
      list.style.animation = 'none';
      list.style.position = 'fixed';
      list.style.width = w + 'px';
      list.style.maxHeight = Math.round(h) + 'px';
      list.style.left = '0px'; list.style.top = '0px'; list.style.bottom = 'auto';
      var base = list.getBoundingClientRect();
      var realH = Math.min(base.height, h);
      var left = Math.round(Math.max(margin, Math.min(r.left, vw - w - margin)));
      var top = up ? Math.round(Math.max(margin, r.top - gap - realH)) : Math.round(r.bottom + gap);
      list.style.left = (left - base.left) + 'px';
      list.style.top = (top - base.top) + 'px';
      list.style.animation = '';
    }

    function open() {
      if (isOpen()) return;
      box.classList.add('open');
      list.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      place();
      var s = selOpt() || opts[0];
      if (s) {
        list.scrollTop = Math.max(0, s.offsetTop - Math.max(0, (list.clientHeight - s.offsetHeight) / 2));
        try { s.focus({ preventScroll: true }); } catch (e) { s.focus(); }
      }
      box._onScroll = function (e) {
        if (e.target === list || (list.contains && list.contains(e.target))) return;
        close(false);
      };
      document.addEventListener('scroll', box._onScroll, true);
      box._onResize = function () { close(false); };
      window.addEventListener('resize', box._onResize);
      box._onOut = function (e) { if (!box.contains(e.target)) close(false); };
      document.addEventListener('mousedown', box._onOut, true);
    }

    function close(refocus) {
      if (!isOpen()) return;
      box.classList.remove('open');
      list.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      if (box._onScroll) { document.removeEventListener('scroll', box._onScroll, true); box._onScroll = null; }
      if (box._onResize) { window.removeEventListener('resize', box._onResize); box._onResize = null; }
      if (box._onOut) { document.removeEventListener('mousedown', box._onOut, true); box._onOut = null; }
      if (refocus) trigger.focus();
    }

    function choose(li) {
      if (!li) return;
      opts.forEach(function (o) {
        var on = o === li;
        o.setAttribute('aria-selected', String(on));
        o.classList.toggle('is-sel', on);
      });
      var t = li.querySelector('span');
      if (label && t) label.textContent = t.textContent;
      close(true);
      if (onPick) onPick(li.dataset.v, t ? t.textContent : '');
    }

    trigger.addEventListener('click', function () { if (isOpen()) close(true); else open(); });
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen()) open();
      } else if (e.key === 'Escape' && isOpen()) { e.preventDefault(); close(true); }
    });

    list.addEventListener('click', function (e) {
      var li = e.target.closest ? e.target.closest('[role="option"]') : null;
      if (li) choose(li);
    });
    list.addEventListener('keydown', function (e) {
      var i = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); opts[Math.min(opts.length - 1, i < 0 ? 0 : i + 1)].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); opts[i < 0 ? opts.length - 1 : Math.max(0, i - 1)].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(document.activeElement); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') { close(false); }
    });
  }

  function bindCSel(mask) {
    $$('.csel', mask).forEach(function (box) {
      var input = $('input[type="hidden"]', box);
      if (!input) return;
      initCSel(box, function (v) { input.value = v; });
    });
  }

  /* 把别的页面/弹窗里的原生 select.sel 渐进增强成同一套 .csel：
     原生 select 隐藏保留（id / value / onchange 照旧，选完派发 change），不改页面逻辑。 */
  function enhanceSelects(root) {
    $$('select.sel', root || document).forEach(function (sel) {
      if (sel._cselBox) return;
      var opts = $$('option', sel).map(function (o) {
        return { v: o.value, l: (o.textContent || '').trim() || (o.value === '' ? '未选择' : o.value) };
      });
      if (!opts.length) return;
      var cur = null;
      opts.forEach(function (o) { if (o.v === sel.value) cur = o; });
      if (!cur) cur = opts[0];
      var w = Math.round(sel.getBoundingClientRect().width || 0);
      /* 原生 select 宽度写死时，最长的选项可能被截断；用 canvas 量一遍选项文字，按需加宽 */
      try {
        var cs = getComputedStyle(sel);
        var cv = document.createElement('canvas').getContext('2d');
        if (cv) {
          cv.font = (cs.fontWeight || '400') + ' ' + (cs.fontSize || '14px') + ' ' + (cs.fontFamily || 'sans-serif');
          var maxW = 0;
          opts.forEach(function (o) { maxW = Math.max(maxW, cv.measureText(o.l).width); });
          /* 触发器要 文字+24(padding)+8(gap)+14(chev)+1(边)，列表要 文字+20(li padding)+8(gap)+14(勾)+8(ul padding)+1(边)，
             取大者（列表）再留 7px 余量（canvas 量字比实际排版略窄），避免最长选项被省略号吃掉 */
          w = Math.max(w, Math.ceil(maxW) + 58);
          if (window.innerWidth) w = Math.min(w, window.innerWidth - 24);
        }
      } catch (e) {}
      var box = h('<div class="csel csel-inline">' +
        '<button type="button" class="csel-trigger" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="csel-label">' + esc(cur.l) + '</span>' + CSEL_CHEV + '</button>' +
        '<ul class="csel-list" role="listbox" tabindex="-1" hidden>' +
        opts.map(function (o) {
          return '<li role="option" tabindex="-1" data-v="' + esc(o.v) + '" aria-selected="' + (o.v === cur.v) + '"' +
            (o.v === cur.v ? ' class="is-sel"' : '') + '><span>' + esc(o.l) + '</span>' + CSEL_TICK + '</li>';
        }).join('') + '</ul></div>');
      if (w > 0) box.style.width = w + 'px';
      var trg = $('.csel-trigger', box);
      if (sel.id) {
        trg.id = sel.id + '_trg';
        var lb = document.querySelector('label[for="' + sel.id + '"]');
        if (lb) lb.setAttribute('for', trg.id);
      }
      sel.style.display = 'none';
      sel.parentNode.insertBefore(box, sel);
      sel._cselBox = box;
      initCSel(box, function (v) {
        if (sel.value === v) return;
        sel.value = v;
        var ev;
        try { ev = new Event('change', { bubbles: true }); }
        catch (e) { ev = document.createEvent('Event'); ev.initEvent('change', true, true); }
        sel.dispatchEvent(ev);
      });
    });
  }

  /* ---------------- 表单弹窗 ---------------- */
  function openForm(o) {
    var vals = o.values || {};
    var body = '<div class="fgrid">';
    (o.fields || []).forEach(function (f) {
      var v = vals[f.k] != null ? vals[f.k] : (f.def != null ? f.def : '');
      var id = 'f_' + f.k;
      body += '<div class="field"' + (f.full ? ' style="grid-column:1/-1"' : '') + '>';
      body += '<label for="' + id + (f.type === 'select' ? '_trg' : '') + '">' + esc(f.label) + (f.req ? ' <span style="color:var(--red-d)">*</span>' : '') + '</label>';
      if (f.type === 'select') {
        var sopts = (f.options || []).map(function (op) {
          var val = op.v != null ? op.v : op, lb = op.l != null ? op.l : op;
          return { v: String(val), l: String(lb === '' ? '未选择' : lb) };
        });
        var cur = null;
        sopts.forEach(function (o) { if (o.v === String(v)) cur = o; });
        if (!cur) cur = sopts[0] || { v: '', l: '未选择' };
        body += '<div class="csel" data-k="' + esc(f.k) + '">' +
          '<button type="button" class="csel-trigger" id="' + id + '_trg" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id + '_list">' +
          '<span class="csel-label">' + esc(cur.l) + '</span>' + CSEL_CHEV + '</button>' +
          '<input type="hidden" id="' + id + '" value="' + esc(cur.v) + '">' +
          '<ul class="csel-list" id="' + id + '_list" role="listbox" aria-label="' + esc(f.label) + '" tabindex="-1" hidden>' +
          sopts.map(function (o, i) {
            return '<li role="option" id="' + id + '_o' + i + '" tabindex="-1" data-v="' + esc(o.v) + '" aria-selected="' + (o.v === cur.v) + '"' +
              (o.v === cur.v ? ' class="is-sel"' : '') + '><span>' + esc(o.l) + '</span>' + CSEL_TICK + '</li>';
          }).join('') + '</ul></div>';
      } else if (f.type === 'textarea') {
        body += '<textarea class="ta" id="' + id + '" placeholder="' + esc(f.ph || '') + '">' + esc(v) + '</textarea>';
      } else if (f.type === 'switch') {
        body += '<label class="sw" style="min-height:36px"><input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + '><i></i><span>' + esc(f.hint || '') + '</span></label>';
      } else if (f.type === 'color') {
        body += '<div class="row tight" id="' + id + '" data-color="' + esc(v) + '">' +
          Store.COLORS.map(function (c) {
            return '<button type="button" class="cbtn" data-c="' + c + '" style="width:28px;height:28px;border-radius:50%;background:' + c +
              ';border:2px solid ' + (c === v ? 'var(--ink)' : 'transparent') + '"></button>';
          }).join('') + '</div>';
      } else if (f.type === 'grades') {
        body += '<div class="row tight" id="' + id + '">' +
          ['small', 'mid', 'big'].map(function (g) {
            var on = (v || []).indexOf(g) >= 0;
            return '<button type="button" class="tagpick' + (on ? ' on' : '') + '" data-g="' + g + '">' +
              esc(Store.db.config.grades[g].label) + '</button>';
          }).join('') + '</div>';
      } else if (f.type === 'icon') {
        var list = o.iconList || ['flower', 'flowerBig', 'star', 'heart', 'sprout', 'sun', 'moon', 'crown', 'badge', 'book', 'bowl', 'flag', 'sticker', 'gift', 'tissue', 'towel', 'table', 'broom', 'pencil', 'water', 'timer', 'seat', 'users', 'home'];
        body += '<div class="row tight" id="' + id + '" style="max-height:132px;overflow:auto">' +
          list.map(function (n) {
            return '<button type="button" class="cbtn" data-i="' + n + '" title="' + n + '" style="width:32px;height:32px;border-radius:8px;border:1px solid ' +
              (n === v ? 'var(--red-d)' : 'var(--line)') + ';background:' + (n === v ? 'var(--red-soft)' : 'var(--paper)') +
              ';display:grid;place-items:center;font-size:17px;color:var(--ink2)"><svg class="ic"><use href="#ic-' + n + '"/></svg></button>';
          }).join('') + '</div>';
      } else if (f.type === 'giftpic') {
        var pics = (window.Store && Store.GIFT_PICS) || [];
        var curPic = (v && v !== 'auto') ? v : 'auto';
        body += '<div class="giftpic-pick" id="' + id + '" data-pic="' + esc(curPic) + '">' +
          '<button type="button" class="giftpic-opt' + (curPic === 'auto' ? ' on' : '') + '" data-gp="auto" title="按图标自动匹配">' +
          '<span class="gpp-pic gpp-auto"><svg class="ic"><use href="#ic-gift"/></svg></span><span class="gpp-nm">自动</span></button>' +
          pics.map(function (p) {
            return '<button type="button" class="giftpic-opt' + (curPic === p.k ? ' on' : '') + '" data-gp="' + esc(p.k) + '" title="' + esc(p.n) + '">' +
              '<span class="gpp-pic"><img src="' + esc(p.src) + '" alt="" loading="lazy" decoding="async"></span>' +
              '<span class="gpp-nm">' + esc(p.n) + '</span></button>';
          }).join('') + '</div>';
      } else {
        body += '<input class="inp" id="' + id + '" type="' + (f.type || 'text') + '"' +
          (f.type === 'number' ? ' min="' + (f.min != null ? f.min : 0) + '" max="' + (f.max || 999) + '"' : '') +
          ' value="' + esc(v) + '" placeholder="' + esc(f.ph || '') + '">';
      }
      if (f.help) body += '<div class="small muted">' + esc(f.help) + '</div>';
      body += '</div>';
    });
    body += '</div>';
    if (o.note) body += '<div class="small muted mt12" style="line-height:1.7">' + o.note + '</div>';

    var m = openModal({
      title: o.title, icon: o.icon, wide: o.wide, body: body,
      buttons: [
        { label: '取消', cls: 'ghost' },
        {
          label: o.okLabel || '保存', cls: 'primary', keep: true, onClick: function (mask) {
            var out = {};
            var bad = null;
            (o.fields || []).forEach(function (f) {
              var el = document.getElementById('f_' + f.k);
              if (!el) return;
              if (f.type === 'switch') out[f.k] = el.checked;
              else if (f.type === 'color') out[f.k] = el.dataset.color || Store.COLORS[0];
              else if (f.type === 'grades') {
                out[f.k] = $$('.tagpick.on', el).map(function (b) { return b.dataset.g; });
              } else if (f.type === 'icon') {
                var b = $('.cbtn[data-i][style*="border:1px solid var(--red-d)"]', el);
                out[f.k] = b ? b.dataset.i : (el.dataset.icon || v0(f));
              } else if (f.type === 'giftpic') {
                out[f.k] = el.dataset.pic || 'auto';
              } else if (f.type === 'number') {
                out[f.k] = Number(el.value || 0);
              } else out[f.k] = el.value.trim();
              if (f.req && !out[f.k] && out[f.k] !== 0) bad = bad || f.label;
            });
            if (bad) { toast('「' + bad + '」不能为空', 'bad'); return; }
            var r = o.onSubmit(out);
            if (r === false) return;
            closeModal(mask);
          }
        }
      ],
      onMount: function (mask) {
        bindCSel(mask);
        $$('.row[data-color], .row[id^=f_] .cbtn', mask).forEach(function () { });
        $$('[id^=f_]', mask).forEach(function (el) {
          if (el.id === 'f_') return;
          if (el.classList.contains('giftpic-pick')) {
            $$('.giftpic-opt', el).forEach(function (b) {
              b.onclick = function () {
                el.dataset.pic = b.dataset.gp;
                $$('.giftpic-opt', el).forEach(function (x) { x.classList.toggle('on', x === b); });
              };
            });
          }
          $$('.cbtn[data-c]', el).forEach(function (b) {
            b.onclick = function () {
              el.dataset.color = b.dataset.c;
              $$('.cbtn[data-c]', el).forEach(function (x) { x.style.borderColor = 'transparent'; });
              b.style.borderColor = 'var(--ink)';
            };
          });
          $$('.tagpick[data-g]', el).forEach(function (b) {
            b.onclick = function () { b.classList.toggle('on'); };
          });
          $$('.cbtn[data-i]', el).forEach(function (b) {
            b.onclick = function () {
              $$('.cbtn[data-i]', el).forEach(function (x) {
                x.style.borderColor = 'var(--line)'; x.style.background = 'var(--paper)';
              });
              b.style.borderColor = 'var(--red-d)'; b.style.background = 'var(--red-soft)';
              el.dataset.icon = b.dataset.i;
            };
          });
        });
      }
    });
    function v0(f) { return (o.values || {})[f.k] || ''; }
    return m;
  }

  /* ---------------- 日期 ---------------- */
  function cnDate(ds) {
    if (!ds) return '';
    var p = ds.split('-');
    return Number(p[1]) + '月' + Number(p[2]) + '日';
  }
  function weekday(ds) {
    var w = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return w[new Date(ds + 'T00:00:00').getDay()];
  }
  function relTime(isoStr) {
    if (!isoStr) return '';
    var d = new Date(isoStr), n = new Date();
    var diff = (n - d) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400 && d.getDate() === n.getDate()) return Store.pad(d.getHours()) + ':' + Store.pad(d.getMinutes());
    return cnDate(Store.iso(d).slice(0, 10));
  }

  /* =========================================================
     红花树
     ========================================================= */
  /* 圆润五瓣：椭圆花瓣 + 浅色花心，比尖角五角更像真花 */
  var PETALS = '<symbol id="ic-petal5" viewBox="0 0 100 100">' +
    '<g fill="currentColor">' +
    '<ellipse cx="50" cy="29" rx="14.5" ry="20.5"/>' +
    '<ellipse cx="50" cy="29" rx="14.5" ry="20.5" transform="rotate(72 50 50)"/>' +
    '<ellipse cx="50" cy="29" rx="14.5" ry="20.5" transform="rotate(144 50 50)"/>' +
    '<ellipse cx="50" cy="29" rx="14.5" ry="20.5" transform="rotate(216 50 50)"/>' +
    '<ellipse cx="50" cy="29" rx="14.5" ry="20.5" transform="rotate(288 50 50)"/>' +
    '</g>' +
    '<circle cx="50" cy="50" r="17.5" fill="#FFF7E9"/>' +
    '</symbol>';

  function injectPetals() {
    if ($('#ic-petal5')) return;
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
    s.innerHTML = PETALS;
    document.body.insertBefore(s, document.body.firstChild);
  }

  /** 向日葵螺旋分布到椭圆内，返回 viewBox 坐标点 */
  function layoutFlowers(n, cx, cy, rx, ry) {
    var pts = [], GA = 2.399963229728653;
    for (var i = 0; i < n; i++) {
      var r = Math.sqrt((i + 0.55) / n);
      var a = i * GA + 0.7;
      pts.push({ x: cx + rx * r * Math.cos(a), y: cy + ry * r * Math.sin(a), i: i });
    }
    // 最近邻距离（决定花朵尺寸上限）
    var mind = 1e9;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) {
      var dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < mind) mind = d;
    }
    if (!isFinite(mind)) mind = rx;
    // 按视觉重量排序：花朵越大越靠中间偏下（视觉重心稳定）
    pts.sort(function (p, q) { return p.y - q.y; });
    return { pts: pts, gap: mind };
  }

  /** 把任意自定义色映射到暖红系（保留深浅差异，不破坏"红花树"语义） */
  function warmRed(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#D48886';
    var n = parseInt(m[1], 16);
    var lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    var l = Math.round(64 + (lum - 0.5) * 16); // 56%–72%，抬高下限，深花也开得亮（契约 §4.2）
    return 'hsl(352 52% ' + l + '%)';          // 色相 -2、饱和 +6，少一点品红
  }

  /** 单朵花 HTML */
  function flowerHTML(c, opt) {
    opt = opt || {};
    var bal = Store.balance(c.id);
    var g = Store.gradeOf(c);
    var big = Math.floor(bal / g.mergeRatio);
    var left = bal % g.mergeRatio;
    var cls = 'flower';
    var col = warmRed(c.color);
    if (opt.leave) cls += ' leave';
    else if (left === 0 && bal > 0) cls += ' done';
    if (opt.sel) cls += ' sel';
    var ph = (window.Store && Store.img) ? Store.img(c.photo) : (c.photo || '');
    var core = ph
      ? '<img src="' + ph + '" alt="">'
      : esc(c.name.slice(-2));
    // --sz / --szm 由 stage 统一提供（app.js::fitTree），逐花不再内联第二套缩放（契约 §2.5）
    return '<button class="' + cls + '" style="left:' + opt.x.toFixed(2) + '%;top:' + opt.y.toFixed(2) +
      '%;--c:' + col + '" data-cid="' + c.id + '" title="' + esc(c.name) + ' · ' + bal + ' 朵">' +
      '<svg class="petals" viewBox="0 0 100 100"><use href="#ic-petal5"/></svg>' +
      '<span class="core">' + core + '</span>' +
      '<span class="nm"><b>' + esc(c.name) + '</b><i>' + bal + '</i></span>' +
      (big > 0 ? '<span class="big-badge" title="' + big + ' 朵大红花">' + big + '</span>' : '') +
      '</button>';
  }

  /** 钟表盘组件：给倒计时用。返回 SVG HTML，指针与进度弧带类名供 setClock 更新。
      size 为像素；progress=剩余比例(0~1)。纯 SVG，零依赖、零 emoji。 */
  function clockFace(size) {
    size = size || 56;
    var ticks = '';
    for (var i = 0; i < 12; i++) {
      var a = i * 30 * Math.PI / 180;
      var x1 = 50 + 41 * Math.sin(a), y1 = 50 - 41 * Math.cos(a);
      var x2 = 50 + 45 * Math.sin(a), y2 = 50 - 45 * Math.cos(a);
      ticks += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) +
        '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) +
        '" stroke="currentColor" stroke-width="' + (i % 3 === 0 ? 2.2 : 1) +
        '" opacity="' + (i % 3 === 0 ? .7 : .45) + '" stroke-linecap="round"/>';
    }
    return '<svg class="sg-clock" width="' + size + '" height="' + size + '" viewBox="0 0 100 100" ' +
      'fill="none" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="47" stroke="currentColor" stroke-width="2" opacity=".18"/>' +
      '<circle class="sg-clock-arc" cx="50" cy="50" r="47" stroke="currentColor" stroke-width="3.4" ' +
      'stroke-linecap="round" stroke-dasharray="295.3" stroke-dashoffset="0" ' +
      'transform="rotate(-90 50 50)" opacity=".9"/>' +
      ticks +
      '<line class="sg-clock-hour" x1="50" y1="50" x2="50" y2="30" stroke="currentColor" ' +
      'stroke-width="3.2" stroke-linecap="round"/>' +
      '<line class="sg-clock-min" x1="50" y1="50" x2="50" y2="19" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="50" cy="50" r="3" fill="currentColor"/>' +
      '</svg>';
  }

  /** 更新钟表盘：left 剩余秒、total 总秒。指针按剩余时间倒走，外圈弧表示剩余比例。 */
  function setClock(host, left, total) {
    if (!host) return;
    var arc = host.querySelector('.sg-clock-arc');
    var hr = host.querySelector('.sg-clock-hour');
    var mn = host.querySelector('.sg-clock-min');
    var C = 295.3;
    var p = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
    if (host) host.style.setProperty('--ring-p', String(p));
    if (arc) arc.setAttribute('stroke-dashoffset', String(-C * (1 - p)));
    // 分针：每秒走 6°，剩余越少越接近 12 点；时针随分钟联动
    if (mn) mn.setAttribute('transform', 'rotate(' + (left % 60) * 6 + ' 50 50)');
    if (hr) hr.setAttribute('transform', 'rotate(' + (left % 720) * 0.5 + ' 50 50)');
  }

  /** 大红花合成庆祝（夸张版：花瓣爆开 + 星光旋转 + 花朵弹跳 + 彩带） */
  function mergeFx(child, bigN, done) {
    var petals = '';
    for (var i = 0; i < 18; i++) {
      petals += '<i class="mfx-petal mfx-p' + (i % 4) + '" data-css="--a=' + (i * 20) + 'deg;--d=' + (0.55 + (i % 5) * 0.12) + 's"></i>';
    }
    var sparks = '';
    for (var j = 0; j < 12; j++) {
      sparks += '<i class="mfx-spark" data-css="--a=' + (j * 30 + 12) + 'deg;--r=' + (150 + (j % 4) * 34) + 'px;--dl=' + ((j % 3) * 0.08) + 's"></i>';
    }
    var fx = h('<div class="merge-fx mfx-v2" role="dialog" aria-label="' + esc(child.name) + '合成大红花">' +
      '<div class="mfx-rays"></div>' +
      '<div class="mfx-stage">' +
      '<div class="mfx-halo"></div><div class="mfx-halo h2"></div><div class="mfx-halo h3"></div>' +
      '<div class="mfx-petals">' + petals + '</div>' +
      '<div class="mfx-sparks">' + sparks + '</div>' +
      '<div class="mfx-big"><svg class="ic"><use href="#ic-redflowerBig"/></svg></div>' +
      '<div class="mfx-shine">+1</div>' +
      '</div>' +
      '<div class="mfx-copy">' +
      '<div class="mfx-name">' + esc(child.name) + '</div>' +
      '<div class="mfx-medal"><span>第 <b>' + bigN + '</b> 朵大红花</span></div>' +
      '<div class="mfx-tip">太厉害啦！去抱抱他，现在就去</div>' +
      '</div>' +
      '<div class="mfx-confetti">' + (function () { var s = ''; for (var k = 0; k < 26; k++) s += '<i class="mfx-c mfx-c' + (k % 6 + 1) + '" data-css="left=' + (4 + k * 3.6) + '%;--dl=' + ((k % 7) * 0.07) + 's"></i>'; return s; })() + '</div>' +
      '</div>');
    document.body.appendChild(fx);
    Array.prototype.forEach.call(fx.querySelectorAll('[data-css]'), function (el) {
      (el.getAttribute('data-css') || '').split(';').forEach(function (pair) {
        var kv = pair.split('='); if (kv.length < 2) return;
        el.style.setProperty(kv[0].trim(), kv.slice(1).join('=').trim());
      });
    });
    if (window.ClassroomMode && ClassroomMode.speak) {
      try { ClassroomMode.speak(child.name + '小朋友又凑够小红花啦，变成一朵大红花！太棒了！'); } catch (e) { }
    }
    if (window.Theme && Theme.celebrate) { try { Theme.celebrate({ type: 'flower' }); } catch (e) { } }
    function close() { if (fx.parentNode) fx.remove(); done && done(); }
    fx.onclick = close;
    setTimeout(close, 4200);
  }

  /* ---------------- 自定义图标（可粘贴 iconfont / Remix 的 SVG 代码） ---------------- */
  var ICON_NAMES = ['flower', 'flowerBig', 'tree', 'sprout', 'plant', 'leaf', 'star', 'heart', 'sun',
    'cloud', 'moon', 'plus', 'calendar', 'broom', 'wheel', 'group', 'gift', 'chart', 'cog', 'home',
    'users', 'timer', 'water', 'seat', 'play', 'tools', 'trophy', 'cake', 'tissue', 'towel',
    'table', 'sweep', 'crown', 'badge', 'book', 'bowl', 'flag', 'sticker', 'pencil', 'check', 'close',
    'edit', 'trash', 'undo', 'search', 'export', 'import', 'camera', 'scan', 'clock', 'warn', 'info',
    'save', 'refresh', 'prev', 'next', 'print', 'sort', 'lock', 'unlock', 'shield', 'eye', 'eyeoff',
    'phone', 'screen', 'pc', 'parent', 'qr', 'key', 'login', 'logout', 'wifi', 'device'];

  /** 把 db.ui.icons 里的自定义 SVG 注入到最前面，覆盖同名图标 */
  function injectCustom() {
    var old = document.getElementById('__customSprite');
    if (old) old.remove();
    var db = window.Store && Store.db;
    var m = (db && db.ui && db.ui.icons) || {};
    var keys = Object.keys(m);
    if (!keys.length) return;
    var s = '';
    keys.forEach(function (k) {
      var raw = m[k] || '';
      var mv = raw.match(/viewBox="([^"]+)"/);
      var vb = mv ? mv[1] : '0 0 24 24';
      var body = raw.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      body = body.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?xml[\s\S]*?\?>/g, '');
      if (!body.trim()) return;
      s += '<symbol id="ic-' + k + '" viewBox="' + vb + '">' + body + '</symbol>';
    });
    var d = document.createElement('div');
    d.id = '__customSprite';
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg">' + s + '</svg>';
    document.body.insertBefore(d, document.body.firstChild);
  }
  function setCustomIcon(name, code) {
    var db = Store.db; db.ui = db.ui || {}; db.ui.icons = db.ui.icons || {};
    db.ui.icons[name] = code; Store.save(); injectCustom();
  }
  function clearCustomIcon(name) {
    var db = Store.db;
    if (db.ui && db.ui.icons) { delete db.ui.icons[name]; Store.save(); }
    injectCustom();
  }

  /* ---------------- 其它 ---------------- */
  function download(name, text, mime) {
    var b = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  function pickFile(cb) {
    var i = document.createElement('input');
    i.type = 'file'; i.accept = '.json,application/json';
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { cb(String(r.result)); };
      r.readAsText(f, 'utf-8');
    };
    i.click();
  }
  function readImage(cb, maxW, q) {
    var i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    i.onchange = function () {
      var f = i.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var img = new Image();
        img.onload = function () {
          var mw = maxW || 160, sc = Math.min(1, mw / img.width);
          var cv = document.createElement('canvas');
          cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          cb(cv.toDataURL('image/jpeg', q || 0.72));
        };
        img.src = String(r.result);
      };
      r.readAsDataURL(f);
    };
    i.click();
  }

  window.UI = {
    $: $, $$: $$, esc: esc, h: h,
    toast: toast, modal: openModal, close: closeModal, confirm: confirmBox, form: openForm,
    enhanceSelects: enhanceSelects,
    cnDate: cnDate, weekday: weekday, relTime: relTime,
    injectPetals: injectPetals, layoutFlowers: layoutFlowers, flowerHTML: flowerHTML, mergeFx: mergeFx,
    clockFace: clockFace, setClock: setClock,
    download: download, pickFile: pickFile, readImage: readImage,
    injectCustom: injectCustom, setCustomIcon: setCustomIcon, clearCustomIcon: clearCustomIcon,
    ICON_NAMES: ICON_NAMES
  };
})();
