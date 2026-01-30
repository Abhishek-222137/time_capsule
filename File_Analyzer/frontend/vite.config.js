import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss(),],
  server: {
    host: true, // Ye --host 0.0.0.0 wala kaam karta hai
    watch: {
      usePolling: true, // Ye line zaroori hai Docker ke liye
      interval:500
    },
  },
})
