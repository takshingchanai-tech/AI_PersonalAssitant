import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/health': 'http://localhost:8001',
      '/chat': 'http://localhost:8001',
      '/notes': 'http://localhost:8001',
      '/tasks': 'http://localhost:8001',
      '/calendar': 'http://localhost:8001',
      '/websites': 'http://localhost:8001',
    },
  },
})
