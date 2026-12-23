// Comunicação com o servidor. A demonstração troca só este arquivo.
export const demo = false;
export async function api(acao, params = {}) {
  let r;
  try {
    r = await fetch(`api/${acao}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
  } catch { throw Object.assign(new Error('Sem conexão com o servidor. Nada foi registrado; tente novamente.'), { status: 0 }); }
  const b = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(b?.erro || 'Não foi possível concluir.'), { status: r.status });
  return b;
}
