/**
 * Campos que mudaram entre o que está salvo e o que veio do formulário.
 * Listas de "conjunto" (ex.: áreas temáticas, marcadas por caixas de seleção em ordem fixa) são comparadas
 * sem considerar a ordem — salvar sem mexer em nada não pode contar como alteração (e travar o campo).
 */
export function changedFields<T extends Record<string, unknown>>(next: T, current: Record<string, unknown>, unordered: readonly string[] = []): string[] {
  const normalize = (key: string, v: unknown) => (unordered.includes(key) && Array.isArray(v) ? [...v].map(String).sort() : v ?? null);
  return Object.keys(next).filter((k) => JSON.stringify(normalize(k, next[k])) !== JSON.stringify(normalize(k, current[k])));
}
