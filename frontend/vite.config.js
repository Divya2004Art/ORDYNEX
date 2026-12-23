
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,
    strictPort: true,

    proxy: {
      '/order-api': {
        target: 'http://127.0.0.1:8083',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/order-api/, ''),
      },

      '/inventory-api': {
        target: 'http://127.0.0.1:8081',
        changeOrigin: true,
        rewrite: (path) =>
          path.replace(/^\/inventory-api/, ''),
      },
    },
  },
})

