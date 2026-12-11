import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the client runs on Vite (port 5173) and forwards API calls
// to the Node server (port 8787), so the browser only ever talks to one origin.
export default defineConfig({
  plugins: [react()],
  build: {
    // Two pages: the learner app, and the moderator console (moderator.html), which is a separate
    // entry so learners never download its code. duo.html is development-only and left out.
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        moderator: fileURLToPath(new URL('./moderator.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url)), // account tracker, also separate
      },
    },
  },
  server: {
    port: 5173,
    host: true, // also listen on the local network, so a phone on the same Wi-Fi can open it
    proxy: {
      '/api': 'http://localhost:8787',
      '/socket.io': { target: 'http://localhost:8787', ws: true },
    },
  },
});
