// Regras da Nova Descrição (documento Regras_Cadastro_de_Produto):
// Regra 01 — categoria HORTIFRUTI:
//   Produto + Complemento + Gramatura + UN/KG (sem marca).
// Regra 02 — demais produtos:
//   Produto + Complemento + Marca + Gramatura + UN/KG.
// A marca vem do cadastro (arm_marcas/marca_fabricante), a unidade do
// cadastro (KG/UN) e a gramatura é extraída da descrição atual; o que
// sobra da descrição, na ordem original, é produto + complemento.
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const limpar = (t) => semAcento(t).toUpperCase().replace(/\s+/g, ' ').trim();
const chave = (t) => limpar(t).replace(/[^A-Z0-9]/g, '');

// STATUS automático: CORRIGIDO somente quando a Descrição é igual à
// Nova Descrição exibida; qualquer diferença é NÃO CORRIGIDO. A comparação
// ignora acento, caixa e espaços repetidos, como a própria Nova Descrição.
export function statusCorrecao(descricao, nova) {
  const atual = limpar(descricao);
  const sugerida = limpar(nova);
  return atual && atual === sugerida ? 'CORRIGIDO' : 'NÃO CORRIGIDO';
}

export function regraCadastro(p) {
  const categoria = limpar(p?.categoria_descricao || p?.arm_categorias?.descricao || '');
  return categoria === 'HORTIFRUTI' ? 1 : 2;
}

export function novaDescricao(p) {
  const descricao = limpar(p?.descricao);
  if (!descricao) return '';
  const marca = limpar(p?.arm_marcas?.descricao || p?.marca_fabricante || '');
  let unidade = limpar(p?.unidade || 'UN');
  if (unidade === 'UND') unidade = 'UN';

  let resto = ` ${descricao} `;

  // Gramatura: 1KG, 1,6KG, 85G, 350ML, 2L, 3LT, 100MT, 12X350ML etc.
  // Vale a última ocorrência (a gramatura costuma fechar a descrição).
  const reGramatura = /\b(?:\d+\s?X\s?)?\d+(?:[.,]\d+)?\s?(?:KG|GR|MG|ML|LT|MT|CM|G|L|M)\b/g;
  let gramatura = '';
  let achado;
  let ultimo = null;
  while ((achado = reGramatura.exec(resto)) !== null) ultimo = achado;
  if (ultimo) {
    gramatura = ultimo[0].replace(/\s+/g, '');
    resto = `${resto.slice(0, ultimo.index)} ${resto.slice(ultimo.index + ultimo[0].length)}`;
  }

  // Marca: retira da descrição onde ela estiver (frase exata ou grudada,
  // ex.: marca "3 CORACOES" na descrição "3CORACOES").
  if (marca) {
    const frase = ` ${marca} `;
    if (resto.includes(frase)) {
      resto = resto.replace(frase, ' ');
    } else {
      const tokens = resto.trim().split(/\s+/).filter(Boolean);
      const alvo = chave(marca);
      const i = tokens.findIndex((t) => chave(t) === alvo);
      if (i >= 0) tokens.splice(i, 1);
      resto = ` ${tokens.join(' ')} `;
    }
  }

  // KG/UN solto na descrição sai: a unidade volta na posição da regra.
  resto = resto.replace(/\s(?:KG|UN|UND)\s/g, ' ');

  const produtoComplemento = resto.replace(/\s+/g, ' ').trim();
  const partes = [produtoComplemento || descricao,
    regraCadastro(p) === 2 ? marca : '', gramatura, unidade]
    .filter((x) => x && String(x).trim());
  return partes.join(' ').replace(/\s+/g, ' ').trim();
}
