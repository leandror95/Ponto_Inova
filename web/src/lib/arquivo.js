import { demo } from '#api';

/** Salva um arquivo no aparelho. Na demonstração publicada, a página pede ao Claude para salvar. */
export async function salvar(blob, nome) {
  const d = demo && window.claude?.use ? await Promise.race([window.claude.use('downloads'), new Promise((ok) => setTimeout(ok, 8000, null))]) : null;
  if (d) {
    try { await d.save({ filename: nome, data: blob }); return true; } catch (e) {
      if (e?.code === 'declined') return false;
      throw new Error(e?.code === 'rate_limited' ? 'Há um download aguardando sua confirmação. Tente de novo em instantes.' : 'Esta visualização não permite salvar arquivos. Abra a demonstração no navegador do computador.');
    }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
export const salvarCsv = (s, nome) => salvar(new Blob([`\ufeff${s}`], { type: 'text/csv' }), nome);
