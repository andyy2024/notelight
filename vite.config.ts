import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] }), tailwindcss()],
  clearScreen: false, // keeps Rust errors visible under `tauri dev`
  server: {
    port: 1420, // Tauri expects this exact port
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: { chunkSizeWarningLimit: 8000 }, // Verovio
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
})
