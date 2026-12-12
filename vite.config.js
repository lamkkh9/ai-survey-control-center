import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0', // Lắng nghe tất cả địa chỉ IP trong mạng
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:80', // Chuyển tiếp API sang backend cổng 80
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
