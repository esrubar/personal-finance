import { StrictMode } from 'react';
import { ConfigProvider } from 'antd';
import { antdLocale } from './config/locale.ts';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { AuthProvider } from './context/AuthProvider.tsx';
import { reloadOnStaleChunk } from './utils/reloadOnStaleChunk.ts';

reloadOnStaleChunk();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={antdLocale}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ConfigProvider>
  </StrictMode>
);
