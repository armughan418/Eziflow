import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import App from './App';
import { queryClient } from './api/queryClient';
import { AuthProvider } from './features/auth/AuthContext.jsx';
import './index.css';
const rootElement = document.getElementById('root');
if (!rootElement)
    throw new Error('Root element is missing');
createRoot(rootElement).render(<StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <App />
          <Toaster position="top-right" richColors/>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>);
