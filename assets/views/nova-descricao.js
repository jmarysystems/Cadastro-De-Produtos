// Regra da Nova Descrição (aprovada em 30/12/2026, regra única):
//   NOVA DESCRIÇÃO = O que é (produto) + Marca + Gramatura + Complemento.
// Vale para todos os produtos, inclusive HORTIFRUTI com marca (inclusive
// marca genérica do cadastro, ex.: CEASA, CHINA, FRIGORIFICO). UN/KG é a
// própria gramatura: não vai UN/KG separado no fim; sem gramatura na
// descrição e unidade KG, o KG entra como gramatura; unidade UN fica sem
// gramatura. O produto pode ter mais de uma palavra (ex.: LEITE
// CONDENSADO) e pode não ter complemento.
//
// Critério híbrido de separação produto x complemento:
// 1. Posicional: produto = o que vem antes da marca na descrição atual;
//    complemento = o que vem depois da marca/gramatura.
// 2. Marca no fim: se o nome da família/subcategoria casar como prefixo
//    mais curto do bloco posicional, ele é o produto e o restante do
//    bloco vira complemento (LEITE CONDENSADO INTEGRAL 395G ITALAC ->
//    LEITE CONDENSADO ITALAC 395G INTEGRAL).
// 3. Marca fora da descrição ou no início: produto = nome da
//    família/subcategoria se casar como prefixo do restante (limpando
//    gramatura/faixa do nome cadastrado); senão, primeira palavra é o
//    produto e o restante é o complemento.
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const limpar = (t) => semAcento(t).toUpperCase().replace(/\s+/g, ' ').trim();
const chave = (t) => limpar(t).replace(/[^A-Z0-9]/g, '');
const tokensDe = (t) => limpar(t).split(/\s+/).filter(Boolean);

// STATUS automático: CORRIGIDO somente quando a Descrição é igual à
// Nova Descrição exibida; qualquer diferença é NÃO CORRIGIDO. A comparação
// ignora acento, caixa e espaços repetidos, como a própria Nova Descrição.
export function statusCorrecao(descricao, nova) {
  const atual = limpar(descricao);
  const sugerida = limpar(nova);
  return atual && atual === sugerida ? 'CORRIGIDO' : 'NÃO CORRIGIDO';
}

// Regra única para todos os produtos (a antiga exceção do HORTIFRUTI sem
// marca caiu em 30/12/2026). Mantido para a coluna REGRA da lista.
export function regraCadastro() {
  return 1;
}

// Gramatura: 1KG, 1,6KG, 85G, 350ML, 2L, 3LT, 100MT, 12X350ML, C/8UN etc.
// Vale a última ocorrência (a gramatura costuma fechar a descrição).
const RE_GRAMATURA = /\b(?:C\/)?(?:\d+\s?X\s?)?\d+(?:[.,]\d+)?\s?(?:KG|GR|MG|ML|LT|MT|CM|UND|UN|G|L|M)\b/g;

function extrairGramatura(descricao) {
  let ultimo = null;
  let achado;
  RE_GRAMATURA.lastIndex = 0;
  while ((achado = RE_GRAMATURA.exec(descricao)) !== null) ultimo = achado;
  if (!ultimo) return { gramatura: '', resto: descricao };
  const gramatura = ultimo[0].replace(/\s+/g, '');
  const resto = `${descricao.slice(0, ultimo.index)} ${descricao.slice(ultimo.index + ultimo[0].length)}`;
  return { gramatura, resto: resto.replace(/\s+/g, ' ').trim() };
}

// Nome de família/subcategoria limpo para casar como produto: retira
// gramatura e faixa (ex.: "SABAO EM PO 1,6KG" -> "SABAO EM PO";
// "MAIONESE 220G ATE 500G" -> "MAIONESE").
function nomeDicionario(nome) {
  const texto = limpar(nome);
  if (!texto) return [];
  RE_GRAMATURA.lastIndex = 0;
  const tokens = tokensDe(texto.replace(RE_GRAMATURA, ' '));
  const iAte = tokens.indexOf('ATE');
  return (iAte >= 0 ? tokens.slice(0, iAte) : tokens)
    .filter((t) => !['KG', 'UN', 'UND'].includes(t));
}

// Maior nome de família/subcategoria que é prefixo dos tokens dados.
// Com `maisCurto`, exige sobrar complemento depois do nome.
function casarDicionario(p, tokens, maisCurto = false) {
  const candidatos = [
    p?.familia_descricao || p?.arm_familias?.descricao || '',
    p?.subcategoria_descricao || p?.arm_subcategorias?.descricao || '',
  ].map(nomeDicionario).filter((t) => t.length);
  let melhor = null;
  for (const nome of candidatos) {
    if (nome.length > tokens.length) continue;
    if (maisCurto && nome.length >= tokens.length) continue;
    if (nome.every((t, i) => tokens[i] === t)
      && (!melhor || nome.length > melhor.length)) melhor = nome;
  }
  return melhor;
}

// Localiza a marca nos tokens: frase exata ou token grudado
// (ex.: marca "3 CORACOES" na descrição "3CORACOES").
function localizarMarca(tokens, marca) {
  if (!marca) return null;
  const marcaTokens = tokensDe(marca);
  for (let i = 0; i + marcaTokens.length <= tokens.length; i += 1) {
    if (marcaTokens.every((t, j) => tokens[i + j] === t)) {
      return { inicio: i, fim: i + marcaTokens.length };
    }
  }
  const alvo = chave(marca);
  const i = tokens.findIndex((t) => chave(t) === alvo);
  return i >= 0 ? { inicio: i, fim: i + 1 } : null;
}

const semSolto = (tokens) => tokens.filter((t) => !['KG', 'UN', 'UND'].includes(t));

export function novaDescricao(p) {
  const descricao = limpar(p?.descricao);
  if (!descricao) return '';
  const marca = limpar(p?.arm_marcas?.descricao || p?.marca_fabricante || '');
  let unidade = limpar(p?.unidade || 'UN');
  if (unidade === 'UND') unidade = 'UN';

  const extraida = extrairGramatura(descricao);
  // UN/KG é a gramatura: sem gramatura na descrição, KG entra como
  // gramatura e UN fica sem gramatura (nada de UN/KG solto no fim).
  const gramatura = extraida.gramatura || (unidade === 'KG' ? 'KG' : '');
  const tokens = semSolto(tokensDe(extraida.resto));

  let produto = [];
  let complemento = [];
  const posMarca = localizarMarca(tokens, marca);

  if (posMarca && posMarca.inicio > 0) {
    // Posicional: antes da marca é o produto, depois é o complemento.
    produto = tokens.slice(0, posMarca.inicio);
    complemento = tokens.slice(posMarca.fim);
    if (!complemento.length) {
      // Marca no fim: dicionário mais curto gera o complemento.
      const nome = casarDicionario(p, produto, true);
      if (nome) {
        complemento = produto.slice(nome.length);
        produto = nome;
      }
    }
  } else {
    // Marca fora da descrição ou no início: dicionário, senão 1ª palavra.
    const resto = posMarca ? tokens.slice(posMarca.fim) : tokens;
    const nome = casarDicionario(p, resto);
    if (nome) {
      produto = nome;
      complemento = resto.slice(nome.length);
    } else if (resto.length) {
      produto = resto.slice(0, 1);
      complemento = resto.slice(1);
    }
  }

  const partes = [produto.join(' ') || descricao, marca, gramatura,
    complemento.join(' ')].filter((x) => x && String(x).trim());
  return partes.join(' ').replace(/\s+/g, ' ').trim();
}
