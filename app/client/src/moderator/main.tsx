/* Entry point of the moderator console page (moderator.html). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ModeratorConsole } from './ModeratorConsole.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ModeratorConsole />
  </StrictMode>,
);
