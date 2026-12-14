/**
 * 主包启动页（骨架）：角色入口跳转 + 账号安全入口，不承载业务。
 * 身份清单由 GET /api/v1/me/identities 下发；此页按"用户已登录"占位，真实实现按清单显示可用入口。
 * 系统管理员(3)不出现在任何入口菜单（D7）。
 */
import { defineComponent, h, onMounted } from 'vue';
import { View, Text, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { needBindingFlag, clearNeedBinding } from '../../api/binding';

const roles = [
  { label: '家长端', path: '/pages/parent/index', hint: '只读 · 仅自己孩子', icon: 'heart' },
  { label: '教师端', path: '/pages/teacher/index', hint: '本班加分与保教', icon: 'users' },
  { label: '管理端', path: '/pages/admin/index', hint: '园所级 · 巡检审批', icon: 'shield' },
];

export default defineComponent({
  name: 'EntryPage',
  setup() {
    function go(path: string) {
      Taro.navigateTo({ url: path });
    }

    // 模拟登录返回位（真实微信登录尚未接入）：
    // 真实接入示例：if (loginRes.needBinding === true) markNeedBinding()（在 api/binding 中导出）
    // 页面挂载后读一次性标记并跳转；读过即清，用户「暂不绑定」返回后不再自动弹出，入口卡片始终保留。
    onMounted(() => {
      if (needBindingFlag()) {
        clearNeedBinding();
        Taro.navigateTo({ url: '/pages/binding/index' });
      }
    });

    return () => h(
      View,
      { className: 'view' },
      [
        h(View, { className: 'card' }, [
          h(Text, { className: 'h1' }, '红花树'),
          h(Text, { className: 'muted' }, '选择身份入口（示意） · 真实入口按后端下发清单渲染'),
        ]),
        ...roles.map((r) => h(
          Button,
          { key: r.path, className: 'card', onClick: () => go(r.path) },
          [
            h(View, { className: 'row' }, [
              h(Text, { className: 'h1' }, r.label),
              h(Text, { className: 'muted' }, r.hint),
            ]),
          ],
        )),
        h(Button, { className: 'card bind-entry', onClick: () => go('/pages/binding/index') }, [
          h(View, { className: 'entry-body' }, [
            h(Text, { className: 'h1' }, '账号与安全 · 绑定手机号或邮箱'),
            h(Text, { className: 'muted' }, '两种方式任选其一，可稍后再绑定'),
          ]),
        ]),
      ],
    );
  },
});
