import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// https://vitejs.dev/config/
export default defineConfig({
    // Set base path for GitHub Pages (repo: magic-shop)
    base: '/magic-shop/',
    plugins: [react()],
    server: {
        open: true
    }
});
