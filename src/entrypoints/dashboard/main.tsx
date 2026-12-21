import React from 'react';
import ReactDOM from 'react-dom/client';
import '@/styles/app.css';
import { App } from '@/components/App';
import { DockyardErrorBoundary } from '@/components/ui/DockyardErrorBoundary';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DockyardErrorBoundary scope="dashboard">
      <App />
    </DockyardErrorBoundary>
  </React.StrictMode>,
);
