import { useSyncExternalStore } from 'react';
const mq = matchMedia('(prefers-color-scheme: dark)'), ouvintes = new Set();
let escolha = null;
try { escolha = localStorage.getItem('tema'); } catch { /* sem armazenamento */ }
const atual = () => escolha || (mq.matches ? 'dark' : 'light');
const aplicar = () => { document.documentElement.classList.remove('light', 'dark'); if (escolha) document.documentElement.classList.add(escolha); ouvintes.forEach((f) => f()); };
mq.addEventListener('change', aplicar);
aplicar();
const trocar = () => { escolha = atual() === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('tema', escolha); } catch { /* vale só nesta visita */ } aplicar(); };
export const useTema = () => [useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, atual), trocar];
