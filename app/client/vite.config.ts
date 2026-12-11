import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the client runs on Vite (port 5173) and forwards API calls
// to the Node server (port 8787), so the browser only ever talks to one origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // also listen on the local network, so a phone on the same Wi-Fi can open it
    proxy: {
      '/api': 'http://localhost:8787',
      '/socket.io': { target: 'http://localhost:8787', ws: true },
    },
  },
});
