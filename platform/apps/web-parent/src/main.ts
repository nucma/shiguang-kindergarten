import { createApp } from 'vue';
import '@hhf/ui/tokens.css';
import { mountSprite } from '@hhf/icons';
import App from './App.vue';

mountSprite();
/** 真实 scope 由 GET /api/v1/parent/scope 每次重算下发，前端只读渲染、不判权限、不缓存为授权依据 */
createApp(App).mount('#app');
