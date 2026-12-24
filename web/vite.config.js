import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
const r = (p) => fileURLToPath(new URL(p, import.meta.url));

// Modo "demo": o mesmo aplicativo com o serviço rodando dentro do navegador.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    root: r('.'), base: './',
    plugins: [react(), tailwind(), { name: 'html', transformIndexHtml: { order: 'post', handler: (h) => h.replace(/ crossorigin/g, '').replace('<!--meta-->', demo ? '<meta name="claude:search" content="Demonstração de uma suíte de RH em React com três apps: Ponto, Folha e Pessoas. O colaborador registra o ponto em um anel de progresso da jornada, vê espelho, banco de horas e holerites e pede folgas. Gestor e RH acompanham a equipe, montam escalas, fecham o ponto e calculam folha, 13º, férias e rescisão.">' : '') } }],
    resolve: { alias: { html2canvas: r('./src/lib/vazio.js'), dompurify: r('./src/lib/vazio.js'), canvg: r('./src/lib/vazio.js'), '#api': r(demo ? './src/lib/api-demo.js' : './src/lib/api.js'), '#core': r('../core'), '@': r('./src') } },
    build: { outDir: r(demo ? '../dist/demo' : '../dist/app'), emptyOutDir: true, chunkSizeWarningLimit: 900, modulePreload: { polyfill: false } },
    server: { proxy: { '/api': 'http://localhost:3000' }, fs: { allow: [r('..')] } },
  };
});
