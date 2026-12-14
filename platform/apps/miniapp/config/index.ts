/**
 * Taro 3 编译配置（Vue3）。
 * 硬约束：主包 ≤ 2MB、总包 ≤ 20MB（wechat-miniprogram.md / SPEC §1.2）。
 * 三角色按分包加载：家长 / 教师 / 管理；主包只放公共入口与共享组件，业务页全部进分包。
 * 图片一律走云存储签名 URL，不进包体；setData 控制 <256KB，列表用 key + 虚拟滚动。
 */
import type { Config } from '@tarojs/taro';

const config: Config = {
  projectName: 'hhf-kindergarten',
  date: '2026-12-10',
  designWidth: 750,
  deviceRatio: { 640: 2.34 / 2, 750: 1, 828: 1.81 / 2 },
  sourceRoot: 'src',
  outputRoot: 'dist',
  plugins: [],
  defineConstants: {},
  copy: { patterns: [], options: {} },
  framework: 'vue3',
  compiler: 'vite',
  mini: {
    // 主包≤2MB：公共组件仅保留骨架，页面下沉分包；超限会在构建时中断校验（后续接 CI）
    postcss: { pxtransform: { enable: true, config: {} } },
    optimizeMainPackage: { enable: true },
  },
  h5: {},
};

export default config;
