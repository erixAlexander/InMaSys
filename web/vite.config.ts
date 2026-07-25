import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

const resolvePath = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolvePath('./src'),
      // El modelo de dominio vive fuera de web/: se comparte con las functions.
      '@shared': resolvePath('../shared'),
    },
    // zod se resuelve desde la raiz del repo (lo importa /shared). Sin dedupe,
    // el bundle podria acabar con dos copias del mismo paquete.
    dedupe: ['zod', 'react', 'react-dom'],
  },
  server: {
    port: 5173,
    // Sin esto, si el 5173 esta ocupado Vite se muda a otro puerto sin avisar:
    // acabas mirando una instancia vieja mientras la nueva corre en otro sitio.
    // Mejor un error claro que un servidor fantasma.
    strictPort: true,
    fs: {
      // Necesario para servir /shared, que esta por encima de la raiz de Vite.
      allow: ['..'],
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // Firebase pesa: separarlo hace que su chunk se cachee entre despliegues
        // en vez de reinvalidarse cada vez que cambia el codigo de la app.
        manualChunks: {
          'firebase-core': ['firebase/app', 'firebase/auth'],
          'firebase-data': ['firebase/firestore', 'firebase/functions'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
});
