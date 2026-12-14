/**
 * 小程序全局配置：主包只放启动页 + 绑定页（绑定页轻量、登录后即用）；家长/教师/管理三角色全部走分包（主包≤2MB）。
 * 分包 preload：家长端只预加载家长分包，避免把教师/管理代码塞进常用路径。
 */
export default defineAppConfig({
  pages: ['pages/index/index', 'pages/binding/index'],
  subPackages: [
    { root: 'pages/parent', pages: ['index'] },
    { root: 'pages/teacher', pages: ['index'] },
    { root: 'pages/admin', pages: ['index'] },
  ],
  window: {
    navigationBarTitleText: '红花树',
    navigationBarBackgroundColor: '#FFFCF8',
    navigationBarTextStyle: 'black',
    backgroundColor: '#FAF7F3',
  },
  style: 'v2',
  lazyCodeLoading: 'requiredComponents',
});
