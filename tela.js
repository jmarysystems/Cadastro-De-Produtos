// Cadastro de Produtos: mesma aparência e mesmos filtros do projeto
// Produtos, sem Dashboard. Lista SKU, EAN, descrição e UN. do cadastro
// e a Nova Descrição sugerida pela regra 1 (nova-descricao.js).
import { sb, listar, listarTudo, contar } from '../api.js?v=20261226a';
import * as ui from '../ui.js?v=20261226a';
import { novaDescricao } from './nova-descricao.js?v=20261226a';

const esc = ui.esc;

export async function render(raiz, ctx) {
  ctx.setTitulo('Cadastro de Produtos');

  const TAMANHO = 100;

  const [categorias, subcategorias, familias, marcas] = await Promise.all([
    listar('arm_categorias', { ordem: 'descricao' }),
    listar('arm_subcategorias', { ordem: 'descricao' }),
    listarTudo('arm_familias', { ordem: 'descricao' }),
    listarTudo('arm_marcas', { ordem: 'descricao' }),
  ]);

  let carregados = [];
  let total = 0;
  let termoSkuEan = '';
  let termoDescricao = '';
  let termoMarca = '';
  let situacao = 'ativo';   // ativo | inativo | todos
  let categoriaFiltro = '';
  let subcategoriaFiltro = '';
  let familiaFiltro = '';

  function linhaDe(p) {
    return `
    <tr>
      <td class="mono">${esc(p.sku)}</td>
      <td class="mono">${esc(p.ean || '—')}</td>
      <td>${esc(p.descricao)}</td>
      <td>${esc(p.unidade)}</td>
      <td>${esc(novaDescricao(p))}</td>
    </tr>`;
  }

  const opcoesFiltro = (itens) => '<option value="">Todas</option>'
    + (itens || []).map((i) => `<option value="${esc(i.id)}">${esc(i.descricao)}</option>`).join('');

  raiz.innerHTML = `
    <style>
      .abas-produtos{display:flex;gap:8px;margin-bottom:12px}
      .aba-produtos{border:0;border-radius:8px;padding:8px 18px;background:#e8edf3;color:#17202a;cursor:pointer;font-weight:600}
      .aba-produtos.ativa{background:#1450c8;color:#fff}
      .oculto{display:none}
    </style>
    <div class="abas-produtos" role="tablist">
      <button type="button" class="aba-produtos ativa" data-aba="basicos" role="tab" aria-selected="true">Dados Básicos</button>
      <button type="button" class="aba-produtos" data-aba="categoria" role="tab" aria-selected="false">Categoria</button>
    </div>
    <div id="painel-categoria" class="oculto">
      <div class="cartao" style="margin-bottom:16px">
        <div class="grade grade-3" style="max-width:1200px">
          <label class="campo"><span>Categoria</span>
            <select id="filtro-categoria">${opcoesFiltro(categorias)}</select></label>
          <label class="campo"><span>Subcategoria</span>
            <select id="filtro-subcategoria">${opcoesFiltro(subcategorias)}</select></label>
          <label class="campo"><span>Família</span>
            <input type="search" id="filtro-familia" list="lista-familias" placeholder="digite ou escolha">
            <datalist id="lista-familias">${(familias || []).map((f) => `<option value="${esc(f.descricao)}"></option>`).join('')}</datalist></label>
        </div>
        <p class="sub" style="margin:8px 2px 0">Estes filtros valem para a tabela da aba Dados Básicos.</p>
      </div>
    </div>
    <div id="painel-basicos">
    <div class="cartao">
      <div class="cartao-topo">
        <h2><span id="total">0</span> produto(s)</h2>
      </div>
      <div class="grade grade-3">
        <label class="campo"><span>SKU/EAN</span>
          <input type="search" id="filtro-sku-ean" placeholder="Digite o SKU ou EAN"></label>
        <label class="campo"><span>Descrição do Produto</span>
          <input type="search" id="filtro-descricao" placeholder="Digite a descrição do produto"></label>
        <label class="campo"><span>Marca</span>
          <input type="search" id="filtro-marca" placeholder="Digite a marca"></label>
        <label class="campo"><span>Situação</span>
          <select id="situacao">
            <option value="ativo" selected>Ativos</option>
            <option value="inativo">Inativos</option>
            <option value="todos">Todos</option>
          </select></label>
      </div>
      <div class="tabela-rolagem"><table id="tabela">
        <thead><tr><th>SKU</th><th>EAN</th><th>Descrição</th><th>Un.</th>
          <th>Nova Descrição</th></tr></thead>
        <tbody><tr><td colspan="5" class="carregando">Carregando…</td></tr></tbody>
      </table></div>
      <div class="linha-acoes" style="margin-top:12px;justify-content:center">
        <button type="button" class="botao-pequeno" id="mais" hidden>Carregar mais</button>
      </div>
    </div>
    </div>`;

  const corpoTabela = raiz.querySelector('#tabela tbody');
  const rotuloTotal = raiz.querySelector('#total');
  const botaoMais = raiz.querySelector('#mais');
  const filtroSkuEan = raiz.querySelector('#filtro-sku-ean');
  const filtroDescricao = raiz.querySelector('#filtro-descricao');
  const filtroMarca = raiz.querySelector('#filtro-marca');
  const selSituacao = raiz.querySelector('#situacao');
  const selCategoria = raiz.querySelector('#filtro-categoria');
  const selSubcategoria = raiz.querySelector('#filtro-subcategoria');
  const campoFamilia = raiz.querySelector('#filtro-familia');
  for (const b of raiz.querySelectorAll('.aba-produtos')) {
    b.addEventListener('click', () => {
      for (const x of raiz.querySelectorAll('.aba-produtos')) {
        x.classList.toggle('ativa', x === b);
        x.setAttribute('aria-selected', x === b ? 'true' : 'false');
      }
      raiz.querySelector('#painel-basicos').classList.toggle('oculto', b.dataset.aba !== 'basicos');
      raiz.querySelector('#painel-categoria').classList.toggle('oculto', b.dataset.aba !== 'categoria');
    });
  }

  function desenhar() {
    corpoTabela.innerHTML = carregados.length
      ? carregados.map(linhaDe).join('')
      : `<tr><td colspan="5" class="vazio">${
        (termoSkuEan || termoDescricao || termoMarca) ? 'Nenhum produto encontrado para esse filtro.' : 'Nenhum produto cadastrado.'
      }</td></tr>`;
    rotuloTotal.textContent = total;
    botaoMais.hidden = carregados.length >= total;
    botaoMais.textContent = `Carregar mais (${carregados.length} de ${total})`;
  }

  let buscaId = 0;
  async function buscar(resetar) {
    const id = ++buscaId;
    if (resetar) carregados = [];

    const opcoes = {
      select: 'id, sku, ean, descricao, unidade, ativo, marca_fabricante, arm_marcas(descricao)',
      ordem: 'sku',
      limite: TAMANHO,
      offset: carregados.length,
    };
    opcoes.orGrupos = [];
    const limpar = (t) => t.replace(/[%_,()\\]/g, ' ').trim();
    const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (termoSkuEan) {
      const t = limpar(termoSkuEan);
      if (t) {
        let grupo = `sku.ilike.%${t}%,ean.ilike.%${t}%`;
        try {
          const { data: secundarios } = await sb.from('produto_eans')
            .select('produto_id').ilike('ean', `%${t}%`).limit(100);
          const ids = [...new Set((secundarios || []).map((r) => r.produto_id))];
          if (ids.length) grupo += `,id.in.(${ids.join(',')})`;
        } catch (_) { /* sem produto_eans, busca segue pelo principal */ }
        opcoes.orGrupos.push(grupo);
      }
    }
    if (termoDescricao) {
      const t = limpar(semAcento(termoDescricao));
      if (t) opcoes.ilike = { descricao: t };
    }
    if (termoMarca) {
      const t = limpar(semAcento(termoMarca));
      if (t) {
        const ids = (marcas || [])
          .filter((m) => semAcento(m.descricao || '').toLowerCase().includes(t.toLowerCase()))
          .map((m) => m.id);
        opcoes.orGrupos.push(ids.length
          ? `marca_id.in.(${ids.join(',')}),marca_fabricante.ilike.%${t}%`
          : `marca_fabricante.ilike.%${t}%`);
      }
    }
    opcoes.eq = {};
    if (situacao !== 'todos') opcoes.eq.ativo = situacao === 'ativo';
    if (categoriaFiltro) opcoes.eq.categoria_id = categoriaFiltro;
    if (subcategoriaFiltro) opcoes.eq.subcategoria_id = subcategoriaFiltro;
    if (familiaFiltro) {
      const ids = (familias || [])
        .filter((f) => (f.descricao || '').toLowerCase().includes(familiaFiltro.toLowerCase()))
        .map((f) => f.id);
      opcoes.in = ['familia_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']];
    }

    try {
      corpoTabela.innerHTML = '<tr><td colspan="5" class="carregando">Carregando…</td></tr>';
      const itens = await listar('produtos', opcoes);
      if (id !== buscaId) return;
      carregados = resetar ? itens : carregados.concat(itens);
      const filtrosContagem = {};
      if (opcoes.orGrupos?.length) filtrosContagem.orGrupos = opcoes.orGrupos;
      if (opcoes.ilike) filtrosContagem.ilike = opcoes.ilike;
      filtrosContagem.eq = { ...opcoes.eq };
      if (opcoes.in) filtrosContagem.in = opcoes.in;
      total = await contar('produtos', filtrosContagem);
      if (id !== buscaId) return;
      desenhar();
    } catch (erro) {
      if (id !== buscaId) return;
      corpoTabela.innerHTML = `<tr><td colspan="5" class="vazio">${esc(erro.message)}</td></tr>`;
    }
  }

  botaoMais.addEventListener('click', () => {
    botaoMais.disabled = true;
    buscar(false).finally(() => { botaoMais.disabled = false; });
  });
  selSituacao.addEventListener('change', () => { situacao = selSituacao.value; buscar(true); });
  selCategoria.addEventListener('change', () => { categoriaFiltro = selCategoria.value; buscar(true); });
  selSubcategoria.addEventListener('change', () => { subcategoriaFiltro = selSubcategoria.value; buscar(true); });
  campoFamilia.addEventListener('change', () => { familiaFiltro = campoFamilia.value.trim(); buscar(true); });

  let temporizador = null;
  const aoDigitar = () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      termoSkuEan = filtroSkuEan.value.trim();
      termoDescricao = filtroDescricao.value.trim();
      termoMarca = filtroMarca.value.trim();
      buscar(true);
    }, 350);
  };
  filtroSkuEan.addEventListener('input', aoDigitar);
  filtroDescricao.addEventListener('input', aoDigitar);
  filtroMarca.addEventListener('input', aoDigitar);

  await buscar(true);
}
