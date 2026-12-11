import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountTracker } from './AccountTracker.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountTracker />
  </StrictMode>,
);
