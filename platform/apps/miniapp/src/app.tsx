/**
 * Taro3 + Vue3 应用入口（骨架）。
 * 职责：全局样式 token、启动日志；不做静默登录续期、不缓存授权结果。
 * 真实身份由后端 GET /api/v1/me/identities 下发；口令家长入口无身份切换控件。
 */
import { createApp } from 'vue';
import './app.css';

const App = {
  setup() {
    return {};
  },
};

const app = createApp(App);
app.mount();

export default App;
