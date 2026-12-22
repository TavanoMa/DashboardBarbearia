// Cache dos relatórios do AppBarber por loja e por mês.
//
// Cada página financeira precisa de 12 meses de comandas e agendamentos. Sem
// cache, cada abertura de página faria ~24 chamadas ao AppBarber — lento e um
// padrão de uso que chama atenção. Mês fechado quase não muda (cache de 3
// dias); o mês corrente é refeito a cada 10 minutos.
//
// Produção: Vercel KV. Dev sem KV: memória do processo.

const TTL_FECHADO_S = 3 * 24 * 60 * 60;
const TTL_CORRENTE_S = 10 * 60;

const kvDisponivel = () => !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
const memoria = new Map<string, { expira: number; valor: unknown }>();

export const chaveCache = (loja: string, tipo: string, mes: string) => `ab-cache:${loja}:${tipo}:${mes}`;

async function ler<T>(chave: string): Promise<T | null> {
  if (!kvDisponivel()) {
    const item = memoria.get(chave);
    if (!item || item.expira < Date.now()) return null;
    return item.valor as T;
  }
  try {
    const { kv } = await import("@vercel/kv");
    return await kv.get<T>(chave);
  } catch {
    return null;
  }
}

async function gravar(chave: string, valor: unknown, ttlS: number): Promise<void> {
  if (!kvDisponivel()) {
    memoria.set(chave, { expira: Date.now() + ttlS * 1000, valor });
    return;
  }
  try {
    const { kv } = await import("@vercel/kv");
    await kv.set(chave, valor, { ex: ttlS });
  } catch {
    // cache é otimização: falhar ao gravar não pode derrubar a página
  }
}

/**
 * Devolve o valor do cache ou executa `buscar` e guarda. Resultado vazio do
 * mês corrente não é guardado (pode ser sessão caída momentaneamente); vazio
 * de mês fechado também não, pelo mesmo motivo.
 */
export async function comCache<T extends unknown[]>(
  chave: string,
  mesFechado: boolean,
  buscar: () => Promise<T>
): Promise<T> {
  const salvo = await ler<T>(chave);
  if (salvo) return salvo;
  const valor = await buscar();
  if (valor.length > 0) await gravar(chave, valor, mesFechado ? TTL_FECHADO_S : TTL_CORRENTE_S);
  return valor;
}
