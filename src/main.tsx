import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import './styles/extra.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
// Service Worker 由 vite-plugin-pwa 自动注入的 registerSW.js 注册（自动适配 GitHub Pages 子路径）
