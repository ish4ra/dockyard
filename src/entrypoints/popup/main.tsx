import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/styles/app.css';
import { PopupApp } from '@/components/PopupApp';
import { DockyardErrorBoundary } from '@/components/ui/DockyardErrorBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DockyardErrorBoundary scope="popup" compact>
      <PopupApp />
    </DockyardErrorBoundary>
  </React.StrictMode>,
);
