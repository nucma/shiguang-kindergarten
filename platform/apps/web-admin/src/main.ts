import { createApp } from 'vue';
import '@hhf/ui/tokens.css';
import { mountSprite } from '@hhf/icons';
import App from './App.vue';

mountSprite();
createApp(App).mount('#app');
