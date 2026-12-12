/* Entry point of the admin account tracker page (admin.html). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountTracker } from './AccountTracker.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountTracker />
  </StrictMode>,
);
