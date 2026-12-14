/**
 * 小程序·家长端分包（骨架）—— 只读、仅自己孩子
 * 硬红线：无身份切换控件、无配置入口、无他人/汇总/排名、无写操作（DECISIONS §3）。
 * 模块关→入口不渲染；敏感项关→字段降级；切孩子免重验但先清旧缓存、留审计。
 * 三集合（晨检/服药/缺勤）按需读，非实时 watch，各自骨架/空/失败态。
 */
import { defineComponent, h, ref } from 'vue';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';

export default defineComponent({
  name: 'ParentPage',
  setup() {
    const childName = ref('陈奕礼');
    const loading = ref(false);
    const careError = ref(false);

    function switchChild() {
      Taro.showToast({ title: '切换孩子（演示）', icon: 'none' });
      // 真实实现：先清旧 childId 缓存 → 重算 scope → 再拉数据，禁止闪现上一个孩子记录
    }

    return () => h(View, { className: 'view' }, [
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '红花树 · 家长'),
        h(View, { className: 'row', onClick: switchChild }, [
          h(Text, { className: 'muted' }, `当前孩子：${childName.value}（切换免验证）`),
        ]),
      ]),
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '我的红花'),
        h(Text, { className: 'muted' }, '6 朵 · 已合成大红花 1 朵 · 兑换记录 1 笔'),
      ]),
      h(View, { className: 'card' }, [
        h(Text, { className: 'h1' }, '今日保教'),
        h(Text, { className: 'muted' }, loading.value ? '读取中…' : (careError.value ? '没读到，点重试' : '已晨检 · 今日有服药安排 · 正常到园')),
      ]),
      h(Text, { className: 'muted' }, '只读 · 仅本人孩子 · 无身份切换与设置入口'),
    ]);
  },
});
