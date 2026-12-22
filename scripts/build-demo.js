// Gera dist/: demonstração estática, sem servidor.
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const r = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
rmSync(r('dist'), { recursive: true, force: true });
mkdirSync(r('dist'));
cpSync(r('public'), r('dist'), { recursive: true });
cpSync(r('core'), r('dist/core'), { recursive: true });
cpSync(r('scripts/demo-api.js'), r('dist/api.js'));
const meta = '<meta name="claude:search" content="Demonstração de um sistema de controle de ponto com autoatendimento. O colaborador registra entrada e saída, vê espelho, banco de horas e escala, e pede folgas e ajustes. Gestor e RH aprovam pedidos, montam escalas, veem alertas da CLT, ajustam regras e fecham o mês. Visual de cartão de ponto amarelo com carimbo azul.">';
writeFileSync(r('dist/index.html'), readFileSync(r('public/index.html'), 'utf8').replace('</title>', `</title>\n${meta}`));
console.log('dist/ pronto');
