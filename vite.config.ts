import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Fallback raisonnable si VITE_PUBLIC_URL n'est pas défini : en dev on prend
  // localhost (Facebook ne fera pas d'aperçu mais le bouton reste fonctionnel) ;
  // en build, on injecte un placeholder visible pour rappeler au déployeur
  // qu'il doit configurer son URL publique.
  const publicUrl = env.VITE_PUBLIC_URL || (mode === 'production' ? 'https://geocaching-trizac.example' : 'http://localhost:5173');

  return {
    server: {
      port: 5173
    },
    preview: {
      port: 4173
    },
    define: {
      'import.meta.env.VITE_PUBLIC_URL': JSON.stringify(publicUrl)
    },
    build: {
      target: 'es2022',
      sourcemap: false,
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks: {
            leaflet: ['leaflet']
          }
        }
      }
    },
    plugins: [
      {
        name: 'html-public-url',
        transformIndexHtml(html) {
          // Vite remplace `%VITE_*%` dans index.html à partir des env vars du
          // process. Si la var manque, on injecte ici notre fallback pour
          // éviter de laisser `%VITE_PUBLIC_URL%` littéral dans l'HTML servi.
          return html.replaceAll('%VITE_PUBLIC_URL%', publicUrl);
        }
      }
    ]
  };
});
