/**
 * 绑定手机号或邮箱（主包页面，轻量，无分包依赖）。
 * 两种方式任选其一；「暂不绑定」可跳过但入口保留。
 * 验证码按钮调用真实发送端点；倒计时只在成功响应后启动，失败就地提示且保留已填内容。
 */
import { defineComponent, h, ref, onUnmounted } from 'vue';
import { View, Text, Button, Input } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { bindPhone, bindEmail, sendBindingCode, clearNeedBinding, BindingError } from '../../api/binding';

type Mode = 'phone' | 'email';
type InputEvent = { detail: { value: string } };

const COUNTDOWN_SECONDS = 60;

export default defineComponent({
  name: 'BindingPage',

  setup() {
    const mode = ref<Mode>('phone');
    const phone = ref('');
    const email = ref('');
    const phoneOtp = ref('');
    const emailCode = ref('');
    const error = ref('');
    const submitting = ref(false);
    const sending = ref(false);
    const countdown = ref(0);
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    function stopCountdown() {
      if (countdownTimer !== null) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
    }

    function startCountdown() {
      stopCountdown();
      countdown.value = COUNTDOWN_SECONDS; // 成功后立即显示 60s，随后每秒递减到 0
      countdownTimer = setInterval(() => {
        countdown.value -= 1;
        if (countdown.value <= 0) {
          countdown.value = 0;
          stopCountdown();
        }
      }, 1000);
    }

    onUnmounted(() => {
      disposed = true; // 晚到的发送响应只静默，不再弹 toast 或起定时器
      stopCountdown();
    });

    async function sendCode() {
      if (sending.value || submitting.value || countdown.value > 0) return;

      const isPhone = mode.value === 'phone';
      const contact = (isPhone ? phone.value : email.value).trim();
      // 边界校验：空或格式明显错就地提示，不发请求，已填内容保留。
      if (isPhone && !/^1\d{10}$/.test(contact)) {
        error.value = '请输入手机号';
        return;
      }
      if (!isPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        error.value = '请输入邮箱';
        return;
      }

      error.value = '';
      sending.value = true;
      try {
        await sendBindingCode(isPhone ? 'phone' : 'email', contact);
        if (disposed) return;
        Taro.showToast({ title: '验证码已发送', icon: 'none' });
        startCountdown();
      } catch (e) {
        error.value = e instanceof BindingError ? e.message : '发送失败，请稍后再试';
      } finally {
        sending.value = false;
      }
    }

    function switchMode(next: Mode) {
      mode.value = next;
      error.value = '';
      stopCountdown();
      countdown.value = 0;
    }

    function backToEntry() {
      Taro.navigateBack({ fail: () => Taro.redirectTo({ url: '/pages/index/index' }) });
    }

    async function confirm() {
      if (submitting.value) return;
      error.value = '';

      const isPhone = mode.value === 'phone';
      const contact = (isPhone ? phone.value : email.value).trim();
      const otp = (isPhone ? phoneOtp.value : emailCode.value).trim();

      // 边界校验只在表单入口做；命中即就地提示，不清空已填内容。
      if (isPhone && !/^1\d{10}$/.test(contact)) {
        error.value = '请输入 11 位手机号';
        return;
      }
      if (!isPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        error.value = '请输入正确的邮箱地址';
        return;
      }
      if (!/^\d{6}$/.test(otp)) {
        error.value = '请输入 6 位验证码';
        return;
      }

      submitting.value = true;
      try {
        if (isPhone) {
          await bindPhone(contact, otp);
        } else {
          await bindEmail(contact, otp);
        }
        clearNeedBinding();
        backToEntry();
      } catch (e) {
        error.value = e instanceof BindingError ? e.message : '绑定失败，请稍后再试';
      } finally {
        submitting.value = false;
      }
    }

    function contactField() {
      const isPhone = mode.value === 'phone';
      return h(View, { className: 'field' }, [
        h(Text, { className: 'field-label' }, isPhone ? '手机号' : '邮箱'),
        h(Input, {
          className: 'input',
          value: isPhone ? phone.value : email.value,
          type: isPhone ? 'number' : 'text',
          placeholder: isPhone ? '请输入手机号' : '请输入邮箱',
          maxlength: isPhone ? 11 : 60,
          disabled: submitting.value,
          onInput: (e: InputEvent) => {
            if (isPhone) phone.value = e.detail.value;
            else email.value = e.detail.value;
          },
        }),
      ]);
    }

    function codeField() {
      return h(View, { className: 'field' }, [
        h(Text, { className: 'field-label' }, '验证码'),
        h(View, { className: 'row code-row' }, [
          h(Input, {
            className: 'input code-input',
            value: mode.value === 'phone' ? phoneOtp.value : emailCode.value,
            type: 'number',
            placeholder: '6 位验证码',
            maxlength: 6,
            disabled: submitting.value,
            onInput: (e: InputEvent) => {
              if (mode.value === 'phone') phoneOtp.value = e.detail.value;
              else emailCode.value = e.detail.value;
            },
          }),
          h(Button, {
            className: 'btn-ghost',
            disabled: submitting.value || sending.value || countdown.value > 0,
            onClick: sendCode,
          }, countdown.value > 0 ? `重新获取(${countdown.value}s)` : '获取验证码'),
        ]),
      ]);
    }

    return () => h(View, { className: 'view bind-page' }, [
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '绑定手机号或邮箱'),
        h(Text, { className: 'muted bind-desc' }, '绑定后可用于找回账号，两种方式任选其一'),
      ]),
      h(View, { className: 'bind-tabs' }, [
        h(Button, {
          className: mode.value === 'phone' ? 'bind-tab is-active' : 'bind-tab',
          onClick: () => switchMode('phone'),
        }, '手机号'),
        h(Button, {
          className: mode.value === 'email' ? 'bind-tab is-active' : 'bind-tab',
          onClick: () => switchMode('email'),
        }, '邮箱'),
      ]),
      h(View, { className: 'card' }, [
        contactField(),
        codeField(),
        ...(error.value ? [h(Text, { className: 'err' }, error.value)] : []),
        h(Button, {
          className: 'btn-primary',
          disabled: submitting.value,
          onClick: confirm,
        }, submitting.value ? '绑定中…' : '确认绑定'),
        h(Button, {
          className: 'btn-secondary',
          disabled: submitting.value,
          onClick: backToEntry,
        }, '暂不绑定'),
      ]),
    ]);
  },
});
