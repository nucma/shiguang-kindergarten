/**
 * 小程序·教师端分包（骨架）—— 本班移动工作台
 * 契约：D8 合并后教师含原班主任四项本班写权；可见性设置只改本班未锁定项。
 * 不该出现：学期结转执行、完整备份导出、家长口令批量管理、设备码明文、跨班数据（园长身份才可见）。
 */
import { defineComponent, h, ref } from 'vue';
import { View, Text } from '@tarojs/components';

export default defineComponent({
  name: 'TeacherPage',
  setup() {
    const view = ref<'tree' | 'settings'>('tree');
    return () => h(View, { className: 'view' }, [
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '教师工作台 · 太阳花班'),
        h(Text, { className: 'muted' }, '本班数据范围 · 身份由后端下发，可切园长/家长'),
      ]),
      h(View, { className: 'card', onClick: () => { view.value = view.value === 'tree' ? 'settings' : 'tree'; } }, [
        h(Text, { className: 'h1' }, view.value === 'tree' ? '红花树 · 本班孩子' : '设置 · 家长可见'),
        h(Text, { className: 'muted' }, view.value === 'tree'
          ? '移动加分 · 签到 · 晨检 · 缺勤 · 观察速记 · 随机抽人'
          : '本班开关（仅未锁定项）；锁定项显示「园所已锁定」不可改'),
      ]),
      h(Text, { className: 'muted' }, '无学期结转执行 / 完整导出 / 口令批量管理 / 设备码明文'),
    ]);
  },
});
