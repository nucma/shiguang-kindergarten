/**
 * RoleGate · 三角色分包入口守卫（骨架）
 * 前端只按后端下发的身份清单隐藏入口（无权限身份隐藏而非置灰）；真正鉴权在服务端。
 * 系统管理员(3)、设备身份、主班岗位标记都不进自然人切换菜单。
 */
import { defineComponent, h } from 'vue';
import { View, Text } from '@tarojs/components';

export interface RoleItem {
  role: 'parent' | 'teacher' | 'principal';
  level: 0 | 1 | 2;
  label: string;
  path: string;
}

export default defineComponent({
  name: 'RoleGate',
  props: {
    identities: { type: Array, required: true },
  },
  setup(props) {
    return () => h(View, { className: 'view' },
      (props.identities as RoleItem[]).map((item) => h(
        View,
        { key: item.role, className: 'card' },
        [h(Text, { className: 'h1' }, item.label), h(Text, { className: 'muted' }, `级别 ${item.level}`)],
      )),
    );
  },
});
