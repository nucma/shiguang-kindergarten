/**
 * 小程序·管理端分包（骨架）—— 园长园所级
 * 契约：D1 代加须显式+审计+通知该班主班教师；D6 小程序只读预览，学期结转不在移动端执行。
 * 不该出现：学期结转执行、完整导出、口令明文、规则批量改（窄屏误操作）；只做查看+审批。
 * 可见性设置：全园默认、锁定、任意班覆盖（批量改建议网页端）。
 */
import { defineComponent, h } from 'vue';
import { View, Text } from '@tarojs/components';

export default defineComponent({
  name: 'AdminPage',
  setup() {
    return () => h(View, { className: 'view' }, [
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '园所概览 · 园长管理员'),
        h(Text, { className: 'muted' }, '跨班巡查 · 撤销/异常审批 · 全园默认与锁定'),
      ]),
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '待审批'),
        h(Text, { className: 'muted' }, '代加申请 0 条 · 异常撤销 0 条'),
      ]),
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '家长可见（全园）'),
        h(Text, { className: 'muted' }, '设全园默认 · 锁定四项敏感 · 任意班覆盖；批量改建议网页端'),
      ]),
      h(Text, { className: 'muted' }, '小程序只读预览 · 无结转执行 / 完整导出 / 口令明文 / 规则批量改'),
    ]);
  },
});
