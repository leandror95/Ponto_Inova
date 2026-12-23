// Gera dist/: demonstração estática, sem servidor.
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const r = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
rmSync(r('dist'), { recursive: true, force: true });
mkdirSync(r('dist'));
cpSync(r('public'), r('dist'), { recursive: true });
cpSync(r('core'), r('dist/core'), { recursive: true });
cpSync(r('scripts/demo-api.js'), r('dist/api.js'));
const meta = '<meta name="claude:search" content="Demonstração de uma suíte de RH com três apps: Ponto, Folha e Pessoas. O colaborador registra o ponto, vê espelho, banco de horas e holerites e pede folgas. Gestor e RH acompanham a equipe, montam escalas, fecham o ponto e calculam folha, 13º, férias e rescisão. Visual de cartão de ponto amarelo com carimbo azul.">';
writeFileSync(r('dist/index.html'), readFileSync(r('public/index.html'), 'utf8').replace('</title>', `</title>\n${meta}`));
console.log('dist/ pronto');
