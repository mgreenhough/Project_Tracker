import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/Project_Tracker/',
  test: {
    environment: 'jsdom',
    clearMocks: true,
  },
})