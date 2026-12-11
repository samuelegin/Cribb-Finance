import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dev-only twin of the vercel.json rewrite: same-origin route to GnoSwap's price API (used if direct browser access is blocked).
  server: { proxy: { '/gnoswap-api/prices': { target: 'https://api.gnoswap.io', changeOrigin: true, rewrite: () => '/v1/tokens/prices?grade=ORACLE' } } },
})
