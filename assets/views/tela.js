// Cadastro de Produtos: mesma aparência (topo/layout/tabela) da Análise de
// Preço de Venda, mesmos filtros, com BASE SEPARADA (cadastro_produtos).
// Editar/Excluir mexem só nessa base, nunca em produtos.
import { sb, listar, listarTudo, contar, atualizar, excluir } from '../api.js?v=20270101b';
import * as ui from '../ui.js?v=20261226i';
import { novaDescricao, regraCadastro, statusCorrecao } from './nova-descricao.js?v=20261230a';

const esc = ui.esc;

// Busca por termos separados por espaço ou % (ex.: coca%kuat, acucar%estrela):
// cada termo precisa aparecer, em qualquer ordem e com ou sem acento.
const VARIANTES = { a:'aáàâãä', e:'eéèêë', i:'iíìîï', o:'oóòôõö', u:'uúùûü', c:'cç', n:'nñ' };
const termosBusca = (t) => String(t || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const padraoTermo = (termo) =>
  [...termo].map((ch) => VARIANTES[ch] ? `[${VARIANTES[ch]}]` : ch).join('');

// Aba Regras: regra única da NOVA DESCRIÇÃO (aprovada em 30/12/2026),
// no mesmo modelo da aba Regras da Análise de Preço de Venda.
const REGRAS = [
  {
    numero: '01',
    titulo: 'Regra única — todos os produtos',
    corpo: `
      <p><b>NOVA DESCRIÇÃO</b> = O que é (produto) + Marca + Gramatura +
        Complemento.</p>
      <ul>
        <li>Vale para <b>todos</b> os produtos, inclusive HORTIFRUTI com
          marca — inclusive marca genérica do cadastro, como CEASA, CHINA
          e FRIGORIFICO (ex.: REPOLHO VERDE KG, marca CEASA, vira
          REPOLHO CEASA KG VERDE).</li>
        <li>O que é é o produto, e pode ter mais de uma palavra
          (ex.: LEITE CONDENSADO é o produto e pode não ter complemento).</li>
        <li>A marca vem do cadastro (Marca/Marca fabricante) e é retirada de
          onde estiver na descrição atual, voltando depois do produto
          (ex.: ARROZ BLUE VALE BRANCO 1KG vira ARROZ BLUE VALE 1KG BRANCO).</li>
        <li>UN/KG é a própria gramatura: não vai UN/KG separado no fim. Sem
          gramatura na descrição e unidade KG, o KG entra como gramatura;
          unidade UN fica sem gramatura.</li>
      </ul>`,
  },
];

const REGRAS_OBSERVACOES = `
  <ul>
    <li>É uma <b>regra única</b> para todos os produtos. A primeira coluna
      da tabela (REGRA) mostra 01 em todas as linhas; clicar no botão abre
      esta aba na regra.</li>
    <li>Separação produto x complemento (critério híbrido): o produto é o
      que vem <b>antes da marca</b> na descrição atual e o complemento é o
      que vem <b>depois da marca/gramatura</b>. Com a marca no fim, se o
      nome da família/subcategoria casar como início mais curto, ele é o
      produto e o restante vira complemento (ex.: LEITE CONDENSADO
      INTEGRAL 395G ITALAC vira LEITE CONDENSADO ITALAC 395G INTEGRAL).
      Com a marca fora da descrição ou no início, o produto é o nome da
      família/subcategoria se casar como início; senão, a primeira palavra,
      e o restante é o complemento.</li>
    <li>Gramatura reconhecida na descrição: 1KG, 1,6KG, 85G, 350ML, 2L,
      3LT, 100MT, 12X350ML, C/8UN etc. (vale a última ocorrência).</li>
    <li>Se a Nova Descrição já estiver gravada no produto (edição manual),
      ela é mostrada como está; a regra vale para a sugestão calculada.</li>
    <li>O <b>STATUS</b> é automático: <b>CORRIGIDO</b> quando a Descrição
      é igual à Nova Descrição exibida e <b>NÃO CORRIGIDO</b> quando são
      diferentes.</li>
  </ul>`;

export async function render(raiz, ctx) {
  ctx.setTitulo('Cadastro de Produtos');

  const TAMANHO = 100;
  const TABELA = 'cadastro_produtos';
  const TABELA_EANS = 'cadastro_produtos_eans';
  const podeEditar = ctx.pode('produtos', 'editar');
  const podeExcluir = ctx.pode('produtos', 'excluir');

  const [categorias, subcategorias, familias, marcas] = await Promise.all([
    listar('arm_categorias', { ordem: 'descricao' }),
    listar('arm_subcategorias', { ordem: 'descricao' }),
    listarTudo('arm_familias', { ordem: 'descricao' }),
    listarTudo('arm_marcas', { ordem: 'descricao' }),
  ]);

  let carregados = [];
  let total = 0;
  let termoSku = '';
  let termoEan = '';
  let termoDescricao = '';
  let termoMarca = '';
  let situacao = 'ativo';   // ativo | inativo | todos
  let categoriaFiltro = '';
  let subcategoriaFiltro = '';
  let familiaFiltro = '';
  const categoriaPorId = new Map((categorias || []).map((c) => [c.id, c.descricao]));
  const subcategoriaPorId = new Map((subcategorias || []).map((s) => [s.id, s.descricao]));
  const familiaPorId = new Map((familias || []).map((f) => [f.id, f.descricao]));
  const comCategoria = (p) => ({
    ...p,
    categoria_descricao: categoriaPorId.get(p.categoria_id) || '',
    subcategoria_descricao: subcategoriaPorId.get(p.subcategoria_id) || '',
    familia_descricao: familiaPorId.get(p.familia_id) || '',
  });

  function linhaDe(p0) {
    const p = comCategoria(p0);
    const regra = String(regraCadastro(p)).padStart(2, '0');
    const nova = p.nova_descricao || novaDescricao(p);
    const status = statusCorrecao(p.descricao, nova);
    const familia = p.familia_descricao || '';
    return `
    <tr>
      <td class="col-marcar"><div style="display:flex;flex-direction:column;align-items:center;gap:2px"><button type="button" class="marcar" data-regra-linha="${regra}" title="Regra ${regra}">${regra}</button></div></td>
      <td class="mono"><strong>${esc(p.sku)}</strong><br><span class="sub">${esc(p.ean || '—')}</span></td>
      <td>${esc(p.categoria_descricao || '—')}</td>
      <td>${esc(p.subcategoria_descricao || '—')}</td>
      <td>${esc(p.descricao)}${familia ? `<br><span class="sub">${esc(familia)}</span>` : ''}</td>
      <td>${esc(p.unidade)}</td>
      <td>${esc(p.arm_marcas?.descricao || p.marca_fabricante || '—')}</td>
      <td>${esc(p.tipo_produto || 'ÚNICO')}</td>
      <td><span class="badge ${status === 'CORRIGIDO' ? 'badge-verde' : 'badge-vermelho'}">${esc(status)}</span></td>
      <td>${esc(nova)}</td>
      <td class="acoes">
        ${podeEditar ? `<button type="button" class="botao-pequeno" data-editar="${esc(p.id)}">Editar</button>` : ''}
        ${podeExcluir ? `<button type="button" class="botao-pequeno botao-perigo" data-excluir="${esc(p.id)}">Excluir</button>` : ''}
      </td>
    </tr>`;
  }

  const opcoesFiltro = (itens) => '<option value="">Todas</option>'
    + (itens || []).map((i) => `<option value="${esc(i.id)}">${esc(i.descricao)}</option>`).join('');

  raiz.innerHTML = `
    <div class="abas-filtro" role="tablist">
      <button type="button" class="aba-filtro ativa" data-aba="basicos" role="tab" aria-selected="true">Dados Básicos</button>
      <button type="button" class="aba-filtro" data-aba="regras" role="tab" aria-selected="false">Regras</button>
      <button type="button" class="aba-filtro" data-aba="categoria" role="tab" aria-selected="false">Categoria</button>
    </div>
    <div id="painel-regras" class="oculto">
      <div class="cartao">
        <div class="cartao-topo">
          <h2>Regras da NOVA DESCRIÇÃO</h2>
        </div>
        <div class="linha-acoes" style="flex-wrap:wrap;margin-bottom:14px">
          <button type="button" class="botao-pequeno" data-regra="geral">Observações gerais</button>
          ${REGRAS.map((r) => `<button type="button" class="botao-pequeno"
            data-regra="${r.numero}">Regra ${r.numero}</button>`).join('')}
        </div>
        <div id="regra-conteudo"></div>
      </div>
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
        <label class="campo"><span>SKU</span>
          <input type="search" id="filtro-sku" placeholder="SKU exato"></label>
        <label class="campo"><span>EAN</span>
          <input type="search" id="filtro-ean" placeholder="EAN exato"></label>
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
        ${podeEditar ? `<div class="campo"><span>&nbsp;</span>
          <button type="button" class="botao-primario" id="atualizar-base"
            title="Atualiza a base do Cadastro de Produtos a partir do projeto Produtos, incluindo o TIPO">Atualizar</button></div>` : ''}
      </div>
      <p class="sub" id="atualizar-resultado" style="margin:8px 2px 0"></p>
      <div class="tabela-rolagem"><table id="tabela" class="tabela-relatorio">
        <thead><tr><th>Regra</th><th>SKU / EAN</th><th>Categoria</th><th>Subcategoria</th><th>Descrição</th><th>Un.</th>
          <th>Marca</th><th>Tipo</th><th>Status</th><th title="Ordenado por Família e Nova Descrição, de A a Z">Nova Descrição ↑</th><th></th></tr></thead>
        <tbody><tr><td colspan="11" class="carregando">Carregando…</td></tr></tbody>
      </table></div>
      <div class="linha-acoes" style="margin-top:12px;justify-content:center">
        <button type="button" class="botao-pequeno" id="mais" hidden>Carregar mais</button>
      </div>
    </div>
    </div>`;

  const corpoTabela = raiz.querySelector('#tabela tbody');
  const rotuloTotal = raiz.querySelector('#total');
  const botaoMais = raiz.querySelector('#mais');
  const filtroSku = raiz.querySelector('#filtro-sku');
  const filtroEan = raiz.querySelector('#filtro-ean');
  const filtroDescricao = raiz.querySelector('#filtro-descricao');
  const filtroMarca = raiz.querySelector('#filtro-marca');
  const selSituacao = raiz.querySelector('#situacao');
  const selCategoria = raiz.querySelector('#filtro-categoria');
  const selSubcategoria = raiz.querySelector('#filtro-subcategoria');
  const campoFamilia = raiz.querySelector('#filtro-familia');
  const listaFamilias = raiz.querySelector('#lista-familias');

  const subcategoriasFiltradas = () => (subcategorias || [])
    .filter((s) => !categoriaFiltro || s.categoria_id === categoriaFiltro);
  const familiasFiltradas = () => (familias || []).filter((f) => {
    if (subcategoriaFiltro) return f.subcategoria_id === subcategoriaFiltro;
    if (categoriaFiltro) return f.categoria_id === categoriaFiltro;
    return true;
  });
  function atualizarOpcoesCategoria() {
    selSubcategoria.innerHTML = opcoesFiltro(subcategoriasFiltradas());
    selSubcategoria.value = subcategoriaFiltro;
    listaFamilias.innerHTML = familiasFiltradas()
      .map((f) => `<option value="${esc(f.descricao)}"></option>`).join('');
  }
  atualizarOpcoesCategoria();
  const regraConteudo = raiz.querySelector('#regra-conteudo');
  function mostrarRegra(chave) {
    for (const b of raiz.querySelectorAll('[data-regra]')) {
      const ativa = b.dataset.regra === chave;
      b.classList.toggle('botao-primario', ativa);
      b.classList.toggle('botao-pequeno', !ativa);
    }
    if (chave === 'geral') {
      regraConteudo.innerHTML = `<h3>Observações gerais</h3>${REGRAS_OBSERVACOES}`;
      return;
    }
    const regra = REGRAS.find((r) => r.numero === chave);
    regraConteudo.innerHTML = regra ? `<h3>${esc(regra.titulo)}</h3>${regra.corpo}` : '';
  }
  for (const b of raiz.querySelectorAll('[data-regra]')) {
    b.addEventListener('click', () => mostrarRegra(b.dataset.regra));
  }
  mostrarRegra('geral');

  function ativarAba(aba) {
    for (const x of raiz.querySelectorAll('.aba-filtro')) {
      x.classList.toggle('ativa', x.dataset.aba === aba);
      x.setAttribute('aria-selected', x.dataset.aba === aba ? 'true' : 'false');
    }
    raiz.querySelector('#painel-basicos').classList.toggle('oculto', aba !== 'basicos');
    raiz.querySelector('#painel-regras').classList.toggle('oculto', aba !== 'regras');
    raiz.querySelector('#painel-categoria').classList.toggle('oculto', aba !== 'categoria');
  }
  for (const b of raiz.querySelectorAll('.aba-filtro')) {
    b.addEventListener('click', () => ativarAba(b.dataset.aba));
  }

  const chaveOrdem = (t) => String(t || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toUpperCase();
  function desenhar() {
    const ordenados = [...carregados].sort((a, b) => {
      const pa = comCategoria(a); const pb = comCategoria(b);
      const fam = chaveOrdem(pa.familia_descricao || '\uffff')
        .localeCompare(chaveOrdem(pb.familia_descricao || '\uffff'), 'pt-BR');
      if (fam) return fam;
      const novaA = a.nova_descricao || novaDescricao(pa);
      const novaB = b.nova_descricao || novaDescricao(pb);
      return chaveOrdem(novaA).localeCompare(chaveOrdem(novaB), 'pt-BR', { numeric: true })
        || String(a.sku).localeCompare(String(b.sku), 'pt-BR', { numeric: true });
    });
    corpoTabela.innerHTML = ordenados.length
      ? ordenados.map(linhaDe).join('')
      : `<tr><td colspan="11" class="vazio">${
        (termoSku || termoEan || termoDescricao || termoMarca) ? 'Nenhum produto encontrado para esse filtro.' : 'Nenhum produto cadastrado.'
      }</td></tr>`;
    rotuloTotal.textContent = total;
    botaoMais.hidden = carregados.length >= total;
    botaoMais.textContent = `Carregar mais (${carregados.length} de ${total})`;
    ligarAcoes();
  }

  let buscaId = 0;
  let semColunaTipo = false; // true se o SQL do TIPO ainda não foi rodado
  async function buscar(resetar) {
    const id = ++buscaId;
    if (resetar) carregados = [];

    const opcoes = {
      select: 'id, sku, ean, descricao, unidade, ativo, categoria_id, subcategoria_id, familia_id, marca_id, marca_fabricante, nova_descricao, status_correcao'
        + (semColunaTipo ? '' : ', tipo_produto, sku_pai') + ', arm_marcas(descricao), arm_familias(descricao)',
      // Família A-Z (sem família por último), depois produtos A-Z.
      ordens: [
        { campo: 'arm_familias(descricao)', asc: true, nullsFirst: false },
        { campo: 'descricao', asc: true },
        { campo: 'sku', asc: true },
      ],
      limite: TAMANHO,
      offset: carregados.length,
    };
    opcoes.orGrupos = [];
    const limpar = (t) => t.replace(/[%_,()\\]/g, ' ').trim();
    const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // SKU e EAN separados e exatos: digitar 250 não traz EAN contendo 250.
    if (termoEan) {
      let grupo = `ean.eq.${termoEan}`;
      // EANs secundários: acha o produto pelo EAN adicional exato
      try {
        const { data: secundarios } = await sb.from(TABELA_EANS)
          .select('produto_id').eq('ean', termoEan).limit(100);
        const ids = [...new Set((secundarios || []).map((r) => r.produto_id))];
        if (ids.length) grupo += `,id.in.(${ids.join(',')})`;
      } catch (_) { /* sem EANs secundários, busca segue pelo principal */ }
      opcoes.orGrupos.push(grupo);
    }
    if (termoDescricao) {
      const padroes = termosBusca(termoDescricao).map(padraoTermo);
      if (padroes.length) opcoes.imatch = { descricao: padroes };
    }
    if (termoMarca) {
      for (const t of termosBusca(termoMarca)) {
        const ids = (marcas || [])
          .filter((m) => semAcento(m.descricao || '').toLowerCase().includes(t))
          .map((m) => m.id);
        opcoes.orGrupos.push(ids.length
          ? `marca_id.in.(${ids.join(',')}),marca_fabricante.imatch.${padraoTermo(t)}`
          : `marca_fabricante.imatch.${padraoTermo(t)}`);
      }
    }
    opcoes.eq = {};
    if (termoSku) opcoes.eq.sku = termoSku;
    if (situacao !== 'todos') opcoes.eq.ativo = situacao === 'ativo';
    if (categoriaFiltro) opcoes.eq.categoria_id = categoriaFiltro;
    if (subcategoriaFiltro) opcoes.eq.subcategoria_id = subcategoriaFiltro;
    if (familiaFiltro) {
      const ids = familiasFiltradas()
        .filter((f) => (f.descricao || '').toLowerCase().includes(familiaFiltro.toLowerCase()))
        .map((f) => f.id);
      opcoes.in = ['familia_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']];
    }

    try {
      corpoTabela.innerHTML = '<tr><td colspan="11" class="carregando">Carregando…</td></tr>';
      const itens = await listar(TABELA, opcoes);
      if (id !== buscaId) return;
      carregados = resetar ? itens : carregados.concat(itens);
      const filtrosContagem = {};
      if (opcoes.orGrupos?.length) filtrosContagem.orGrupos = opcoes.orGrupos;
      if (opcoes.imatch) filtrosContagem.imatch = opcoes.imatch;
      filtrosContagem.eq = { ...opcoes.eq };
      if (opcoes.in) filtrosContagem.in = opcoes.in;
      total = await contar(TABELA, filtrosContagem);
      if (id !== buscaId) return;
      desenhar();
    } catch (erro) {
      if (id !== buscaId) return;
      if (!semColunaTipo && /tipo_produto|sku_pai/.test(erro.message || '')) {
        semColunaTipo = true;
        return buscar(resetar);
      }
      corpoTabela.innerHTML = `<tr><td colspan="11" class="vazio">${esc(erro.message)}</td></tr>`;
    }
  }


  function ligarAcoes() {
    for (const b of corpoTabela.querySelectorAll('[data-regra-linha]')) {
      b.addEventListener('click', () => {
        ativarAba('regras');
        mostrarRegra(b.dataset.regraLinha);
      });
    }
    for (const b of corpoTabela.querySelectorAll('[data-editar]')) {
      b.addEventListener('click', () => {
        const produto = carregados.find((p) => p.id === b.dataset.editar);
        if (produto) abrirFormulario(produto);
      });
    }
    for (const b of corpoTabela.querySelectorAll('[data-excluir]')) {
      b.addEventListener('click', async () => {
        const produto = carregados.find((p) => p.id === b.dataset.excluir);
        const nome = produto ? `${produto.sku} - ${produto.descricao}` : 'este produto';
        if (!window.confirm(`Excluir ${nome} do Cadastro de Produtos?`)) return;
        try {
          await excluir(TABELA, b.dataset.excluir);
          ui.toast('Produto excluído do Cadastro de Produtos.');
          buscar(true);
        } catch (erro) { ui.toast(erro.message, 'erro'); }
      });
    }
  }

  function abrirFormulario(registro) {
    const opcoesMarca = '<option value="">Sem marca</option>' + (marcas || [])
      .map((m) => `<option value="${esc(m.id)}" ${m.id === registro.marca_id ? 'selected' : ''}>${esc(m.descricao)}</option>`)
      .join('');
    const { fechar, corpo } = ui.modal({
      titulo: 'Editar produto',
      largura: '760px',
      corpo: `
        <form id="form-cadastro-produto">
          <div class="grade grade-2">
            ${ui.campoTexto('SKU', 'sku', registro.sku, { obrigatorio: true })}
            ${ui.campoTexto('EAN', 'ean', registro.ean || '')}
            ${ui.campoTexto('Descrição', 'descricao', registro.descricao, { obrigatorio: true })}
            ${ui.campoTexto('Unidade', 'unidade', registro.unidade || 'UN', { obrigatorio: true })}
            <label class="campo"><span>Marca</span>
              <select name="marca_id">${opcoesMarca}</select></label>
            ${ui.campoTexto('Marca fabricante', 'marca_fabricante', registro.marca_fabricante || '')}
            <label class="campo"><span>Status (automático)</span>
              <input type="text" readonly
                value="${esc(statusCorrecao(registro.descricao, registro.nova_descricao || novaDescricao(comCategoria(registro))))}"></label>
          </div>
          <label class="campo"><span>Nova Descrição</span>
            <input type="text" name="nova_descricao"
              value="${esc(registro.nova_descricao || novaDescricao(comCategoria(registro)))}"></label>
          <label class="campo" style="display:flex;gap:8px;align-items:center">
            <input type="checkbox" name="ativo" ${registro.ativo === false ? '' : 'checked'}>
            <span>Ativo</span></label>
          <div class="linha-acoes" style="margin-top:14px;justify-content:flex-end;gap:8px">
            <button type="button" class="botao-pequeno" id="cancelar-edicao">Cancelar</button>
            <button type="submit" class="botao-primario">Salvar</button>
          </div>
        </form>`,
    });
    corpo.querySelector('#cancelar-edicao').addEventListener('click', fechar);
    corpo.querySelector('#form-cadastro-produto').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = ui.dadosDoForm(ev.target);
      const botao = ev.target.querySelector('button[type="submit"]');
      botao.disabled = true;
      botao.textContent = 'Salvando…';
      try {
        const marcaSelecionada = (marcas || []).find((m) => m.id === d.marca_id);
        const novaEfetiva = d.nova_descricao || novaDescricao(comCategoria({
          ...registro,
          descricao: d.descricao,
          unidade: d.unidade || 'UN',
          marca_id: d.marca_id || null,
          marca_fabricante: d.marca_fabricante || null,
          arm_marcas: marcaSelecionada ? { descricao: marcaSelecionada.descricao } : null,
        }));
        await atualizar(TABELA, registro.id, {
          sku: d.sku,
          ean: d.ean || null,
          descricao: d.descricao,
          unidade: d.unidade || 'UN',
          marca_id: d.marca_id || null,
          marca_fabricante: d.marca_fabricante || null,
          nova_descricao: d.nova_descricao || null,
          status_correcao: statusCorrecao(d.descricao, novaEfetiva),
          ativo: !!corpo.querySelector('[name="ativo"]').checked,
          atualizado_em: new Date().toISOString(),
        });
        fechar();
        ui.toast('Produto atualizado no Cadastro de Produtos.');
        buscar(true);
      } catch (erro) {
        ui.toast(erro.message, 'erro');
        botao.disabled = false;
        botao.textContent = 'Salvar';
      }
    });
  }

  botaoMais.addEventListener('click', () => {
    botaoMais.disabled = true;
    buscar(false).finally(() => { botaoMais.disabled = false; });
  });
  selSituacao.addEventListener('change', () => { situacao = selSituacao.value; buscar(true); });

  const botaoAtualizar = raiz.querySelector('#atualizar-base');
  if (botaoAtualizar) {
    botaoAtualizar.addEventListener('click', async () => {
      if (!window.confirm('Atualizar a base do Cadastro de Produtos a partir do projeto Produtos?\n\n'
        + 'Entram os produtos novos e os dados são atualizados (incluindo o TIPO). '
        + 'A Nova Descrição editada manualmente é preservada.')) return;
      const resultado = raiz.querySelector('#atualizar-resultado');
      botaoAtualizar.disabled = true;
      botaoAtualizar.textContent = 'Atualizando…';
      try {
        const { data, error } = await sb.rpc('atualizar_cadastro_produtos');
        if (error) throw error;
        const r = data || {};
        const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');
        const texto = `Base atualizada a partir de Produtos: ${fmt(r.inseridos)} novo(s), `
          + `${fmt(r.atualizados)} atualizado(s), ${fmt(r.eans_sincronizados)} EAN(s) secundário(s). `
          + `Cadastro com ${fmt(r.total_cadastro)} produto(s), ${fmt(r.ativos)} ativo(s), `
          + `${fmt(r.pai)} PAI e ${fmt(r.filho)} FILHO.`;
        if (resultado) resultado.textContent = texto;
        ui.toast('Cadastro de Produtos atualizado a partir de Produtos.');
        semColunaTipo = false;
        await buscar(true);
      } catch (erro) {
        const texto = /atualizar_cadastro_produtos|tipo_produto|sku_pai/.test(erro.message || '')
          ? 'A atualização ainda não está ativa na base: rode o SQL cadastro-atualizar-tipo.sql no Supabase e tente de novo.'
          : erro.message;
        if (resultado) resultado.textContent = texto;
        ui.toast(texto, 'erro');
      } finally {
        botaoAtualizar.disabled = false;
        botaoAtualizar.textContent = 'Atualizar';
      }
    });
  }
  selCategoria.addEventListener('change', () => {
    categoriaFiltro = selCategoria.value;
    subcategoriaFiltro = '';
    familiaFiltro = '';
    campoFamilia.value = '';
    atualizarOpcoesCategoria();
    buscar(true);
  });
  selSubcategoria.addEventListener('change', () => {
    subcategoriaFiltro = selSubcategoria.value;
    familiaFiltro = '';
    campoFamilia.value = '';
    atualizarOpcoesCategoria();
    buscar(true);
  });
  campoFamilia.addEventListener('change', () => { familiaFiltro = campoFamilia.value.trim(); buscar(true); });

  let temporizador = null;
  const aoDigitar = () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      termoSku = filtroSku.value.trim();
      termoEan = filtroEan.value.trim();
      termoDescricao = filtroDescricao.value.trim();
      termoMarca = filtroMarca.value.trim();
      buscar(true);
    }, 350);
  };
  filtroSku.addEventListener('input', aoDigitar);
  filtroEan.addEventListener('input', aoDigitar);
  filtroDescricao.addEventListener('input', aoDigitar);
  filtroMarca.addEventListener('input', aoDigitar);

  await buscar(true);
}
