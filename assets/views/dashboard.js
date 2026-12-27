// Dashboard do Cadastro de Produtos (mesmo modelo do Dashboard de Produtos):
// KPIs, rosca por categoria, resultado por categoria, insights e categorias
// com busca/ordenação, mais os dados do STATUS (CORRIGIDO / NÃO CORRIGIDO).
// Lê só a base separada (cadastro_produtos). Contagens via head count,
// sem baixar os produtos.
import { sb, listarTudo, traduzErro } from '../api.js?v=20261226h';
import * as ui from '../ui.js?v=20261226h';

const CORES = ['#2563eb', '#7c3aed', '#0891b2', '#d97706', '#059669', '#db2777',
  '#4f46e5', '#ea580c', '#0d9488', '#9333ea'];
const inteiro = (v) => (Number(v) || 0).toLocaleString('pt-BR');
const TABELA = 'cadastro_produtos';

async function contar(tabela, aplicar) {
  let q = sb.from(tabela).select('*', { count: 'exact', head: true });
  if (aplicar) q = aplicar(q);
  const { count, error } = await q;
  if (error) throw new Error(traduzErro(error));
  return count || 0;
}

export async function render(raiz, ctx) {
  ctx.setTitulo('Dashboard');
  raiz.innerHTML = '<div class="carregando">Carregando…</div>';
  // Se o usuário trocar de tela enquanto carrega, não escreve por cima.
  const aindaDashboard = () => {
    const rota = location.hash.replace('#/', '');
    return rota === '' || rota === 'dashboard';
  };

  let categorias, total, ativos, semCategoria, semEan, totalSub, totalFam;
  let corrigidos, naoCorrigidos, corrigidosAtivos, naoCorrigidosAtivos;
  try {
    [categorias, total, ativos, semCategoria, semEan, totalSub, totalFam,
      corrigidos, naoCorrigidos, corrigidosAtivos, naoCorrigidosAtivos] =
      await Promise.all([
        listarTudo('arm_categorias', { ordem: 'descricao' }),
        contar(TABELA),
        contar(TABELA, (q) => q.eq('ativo', true)),
        contar(TABELA, (q) => q.is('categoria_id', null)),
        contar(TABELA, (q) => q.is('ean', null)),
        contar('arm_subcategorias'),
        contar('arm_familias'),
        contar(TABELA, (q) => q.eq('status_correcao', 'CORRIGIDO')),
        contar(TABELA, (q) => q.eq('status_correcao', 'NÃO CORRIGIDO')),
        contar(TABELA, (q) => q.eq('ativo', true).eq('status_correcao', 'CORRIGIDO')),
        contar(TABELA, (q) => q.eq('ativo', true).eq('status_correcao', 'NÃO CORRIGIDO')),
      ]);
  } catch (erro) {
    if (!aindaDashboard()) return;
    raiz.innerHTML = `<div class="cartao"><h2>Dashboard</h2>
      <p class="vazio">Não foi possível carregar: ${ui.esc(erro.message)}</p></div>`;
    return;
  }
  if (!aindaDashboard()) return;

  const porCategoria = await Promise.all(categorias.map(async (c) => ({
    codigo: c.codigo_auxiliar || '',
    rotulo: c.descricao || 'SEM CATEGORIA',
    produtos: await contar(TABELA, (q) => q.eq('categoria_id', c.id)),
  })));
  if (!aindaDashboard()) return;
  if (semCategoria > 0) {
    porCategoria.push({ codigo: '', rotulo: 'SEM CATEGORIA', produtos: semCategoria });
  }
  porCategoria.sort((a, b) => b.produtos - a.produtos);

  const inativos = total - ativos;
  const corrigidosInativos = corrigidos - corrigidosAtivos;
  const naoCorrigidosInativos = naoCorrigidos - naoCorrigidosAtivos;
  const pct = (v) => (total > 0 ? (v / total) * 100 : 0);
  const pctAtivos = (v) => (ativos > 0 ? (v / ativos) * 100 : 0);
  const hoje = new Date().toLocaleDateString('pt-BR');

  // rosca: 6 maiores categorias + outras
  const topo = porCategoria.slice(0, 6);
  const outras = porCategoria.slice(6).reduce((s, c) => s + c.produtos, 0);
  const segmentos = topo.map((c, i) => ({ ...c, cor: CORES[i % CORES.length] }));
  if (outras > 0) segmentos.push({ rotulo: 'OUTRAS', produtos: outras, cor: '#94a3b8' });
  let acumulado = 0;
  const paradas = segmentos.map((s) => {
    const inicio = acumulado;
    acumulado += pct(s.produtos);
    return `${s.cor} ${inicio.toFixed(2)}% ${acumulado.toFixed(2)}%`;
  }).join(', ');

  // rosca do STATUS: verde corrigido, vermelho não corrigido
  const statusSegmentos = [
    { rotulo: 'CORRIGIDO', produtos: corrigidos, cor: '#059669' },
    { rotulo: 'NÃO CORRIGIDO', produtos: naoCorrigidos, cor: '#dc2626' },
  ];
  let acumuladoStatus = 0;
  const paradasStatus = statusSegmentos.map((s) => {
    const inicio = acumuladoStatus;
    acumuladoStatus += pct(s.produtos);
    return `${s.cor} ${inicio.toFixed(2)}% ${acumuladoStatus.toFixed(2)}%`;
  }).join(', ');

  const maxCategoria = Math.max(...porCategoria.map((c) => c.produtos), 1);
  const top4 = porCategoria.slice(0, 4);
  const somaTop4 = top4.reduce((s, c) => s + c.produtos, 0);
  const maior = porCategoria[0] || { rotulo: '—', produtos: 0 };
  const menor = [...porCategoria].filter((c) => c.produtos > 0).pop()
    || { rotulo: '—', produtos: 0 };

  const kpi = (rotulo, valor, sub, destaque = false) => `
    <div class="cartao ${destaque ? 'dash-kpi-destaque' : ''}">
      <div class="dash-kpi-rotulo">${rotulo}</div>
      <div class="dash-kpi-valor">${valor}</div>
      <div class="dash-kpi-sub">${sub}</div>
    </div>`;

  const rosca = (paradasRosca, centroValor, centroRotulo, legenda) => `
    <div class="dash-rosca-caixa">
      <div style="width:190px;height:190px;border-radius:50%;
                  background:conic-gradient(${paradasRosca});
                  display:flex;align-items:center;justify-content:center">
        <div style="width:118px;height:118px;border-radius:50%;background:var(--cartao,#fff);
                    display:flex;flex-direction:column;align-items:center;justify-content:center">
          <strong>${centroValor}</strong>
          <small class="sub">${centroRotulo}</small>
        </div>
      </div>
      <div class="dash-legenda">${legenda}</div>
    </div>`;

  raiz.innerHTML = `
    <div class="dash-cabecalho">
      <h1>Cadastro de Produtos</h1>
      <p class="sub">Claeck Supermercados · base separada do Cadastro de Produtos · posição de ${hoje}</p>
    </div>

    <div class="dash-grade dash-kpis">
      ${kpi('PRODUTOS CADASTRADOS', inteiro(total), 'produtos no cadastro')}
      ${kpi('ATIVOS', inteiro(ativos), `${ui.pct(pct(ativos))} do cadastro`, true)}
      ${kpi('INATIVOS', inteiro(inativos), `${ui.pct(pct(inativos))} do cadastro`)}
      ${kpi('CATEGORIAS', inteiro(categorias.length), 'seções cadastradas')}
      ${kpi('SUBCATEGORIAS', inteiro(totalSub), 'grupos cadastrados')}
      ${kpi('FAMÍLIAS', inteiro(totalFam), 'subgrupos cadastrados')}
    </div>

    <div class="dash-grade dash-kpis">
      ${kpi('STATUS: CORRIGIDO', inteiro(corrigidos), `${ui.pct(pct(corrigidos))} do cadastro`)}
      ${kpi('STATUS: NÃO CORRIGIDO', inteiro(naoCorrigidos), `${ui.pct(pct(naoCorrigidos))} do cadastro`)}
      ${kpi('CORRIGIDO (ATIVOS)', inteiro(corrigidosAtivos), `${ui.pct(pctAtivos(corrigidosAtivos))} dos ativos`)}
      ${kpi('NÃO CORRIGIDO (ATIVOS)', inteiro(naoCorrigidosAtivos), `${ui.pct(pctAtivos(naoCorrigidosAtivos))} dos ativos`)}
    </div>

    <div class="dash-grade dash-duas">
      <div class="cartao">
        <h2>Produtos por status</h2>
        ${rosca(paradasStatus, inteiro(total), 'produtos',
          statusSegmentos.map((s) => `<div><i style="background:${s.cor}"></i>
            ${ui.esc(s.rotulo)}<b>${ui.pct(pct(s.produtos))}</b></div>`).join(''))}
      </div>

      <div class="cartao" style="overflow-x:auto">
        <h2>Resultado por status</h2>
        <table class="dash-tabela">
          <thead><tr><th>STATUS</th><th class="num">PRODUTOS</th>
            <th class="num">ATIVOS</th><th class="num">INATIVOS</th>
            <th class="num">% DO CADASTRO</th><th></th></tr></thead>
          <tbody>
            <tr>
              <td><span class="badge badge-verde">CORRIGIDO</span></td>
              <td class="num">${inteiro(corrigidos)}</td>
              <td class="num">${inteiro(corrigidosAtivos)}</td>
              <td class="num">${inteiro(corrigidosInativos)}</td>
              <td class="num">${ui.pct(pct(corrigidos))}</td>
              <td class="dash-barra-cel"><div class="dash-barra">
                <i style="width:${pct(corrigidos).toFixed(1)}%;background:#059669"></i>
              </div></td></tr>
            <tr>
              <td><span class="badge badge-vermelho">NÃO CORRIGIDO</span></td>
              <td class="num">${inteiro(naoCorrigidos)}</td>
              <td class="num">${inteiro(naoCorrigidosAtivos)}</td>
              <td class="num">${inteiro(naoCorrigidosInativos)}</td>
              <td class="num">${ui.pct(pct(naoCorrigidos))}</td>
              <td class="dash-barra-cel"><div class="dash-barra">
                <i style="width:${pct(naoCorrigidos).toFixed(1)}%;background:#dc2626"></i>
              </div></td></tr>
          </tbody>
          <tfoot><tr><td>Total</td><td class="num">${inteiro(total)}</td>
            <td class="num">${inteiro(ativos)}</td>
            <td class="num">${inteiro(inativos)}</td>
            <td class="num">100,00%</td><td></td></tr></tfoot>
        </table>
      </div>
    </div>

    <div class="dash-grade dash-duas">
      <div class="cartao">
        <h2>Produtos por categoria</h2>
        ${rosca(paradas, inteiro(total), 'produtos',
          segmentos.map((s) => `<div><i style="background:${s.cor}"></i>
            ${ui.esc(s.rotulo)}<b>${ui.pct(pct(s.produtos))}</b></div>`).join(''))}
      </div>

      <div class="cartao" style="overflow-x:auto">
        <h2>Resultado por categoria</h2>
        <table class="dash-tabela">
          <thead><tr><th>CATEGORIA</th><th class="num">PRODUTOS</th>
            <th class="num">% DO CADASTRO</th><th></th></tr></thead>
          <tbody>
            ${porCategoria.map((c) => `<tr>
              <td>${c.codigo ? `${ui.esc(c.codigo)} - ` : ''}${ui.esc(c.rotulo)}</td>
              <td class="num">${inteiro(c.produtos)}</td>
              <td class="num">${ui.pct(pct(c.produtos))}</td>
              <td class="dash-barra-cel"><div class="dash-barra">
                <i style="width:${((c.produtos / maxCategoria) * 100).toFixed(1)}%"></i>
              </div></td></tr>`).join('')}
          </tbody>
          <tfoot><tr><td>Total</td><td class="num">${inteiro(total)}</td>
            <td class="num">100,00%</td><td></td></tr></tfoot>
        </table>
      </div>
    </div>

    <div class="dash-grade dash-insights">
      <div class="cartao dash-insight"><div class="dash-insight-icone">✓</div><div>
        <strong>Correção do cadastro (STATUS)</strong>
        <p>${inteiro(corrigidos)} produtos corrigidos (${ui.pct(pct(corrigidos))} do cadastro)
        e ${inteiro(naoCorrigidos)} não corrigidos (${ui.pct(pct(naoCorrigidos))}).
        Entre os ativos: ${inteiro(corrigidosAtivos)} corrigidos e
        ${inteiro(naoCorrigidosAtivos)} não corrigidos.</p>
      </div></div>
      <div class="cartao dash-insight"><div class="dash-insight-icone">◎</div><div>
        <strong>Concentração por categoria</strong>
        <p>As 4 maiores categorias (${top4.map((c) => ui.esc(c.rotulo)).join(', ')})
        somam ${ui.pct(pct(somaTop4))} do cadastro (${inteiro(somaTop4)} produtos).</p>
      </div></div>
      <div class="cartao dash-insight"><div class="dash-insight-icone">▦</div><div>
        <strong>Categoria em destaque</strong>
        <p>${ui.esc(maior.rotulo)} lidera com ${inteiro(maior.produtos)} produtos
        (${ui.pct(pct(maior.produtos))} do cadastro).</p>
      </div></div>
      <div class="cartao dash-insight"><div class="dash-insight-icone">☰</div><div>
        <strong>Cadastro sem classificação</strong>
        <p>${inteiro(semCategoria)} produtos sem categoria e ${inteiro(semEan)}
        sem EAN. Vale revisar para não ficarem fora dos relatórios.</p>
      </div></div>
      <div class="cartao dash-insight"><div class="dash-insight-icone">⚠</div><div>
        <strong>Menor categoria</strong>
        <p>${ui.esc(menor.rotulo)} tem só ${inteiro(menor.produtos)} produtos
        (${ui.pct(pct(menor.produtos))} do cadastro).</p>
      </div></div>
    </div>

    <div class="cartao dash-secao">
      <h2>Categorias <span class="dash-contagem">${porCategoria.length} categorias</span></h2>
      <div class="dash-ferramentas">
        <input id="dash-busca" type="search" placeholder="Buscar categoria…">
        <select id="dash-ordem">
          <option value="produtos">Ordenar: produtos</option>
          <option value="rotulo">Ordenar: nome</option>
        </select>
      </div>
      <div id="dash-categorias"></div>
    </div>`;

  const alvo = raiz.querySelector('#dash-categorias');
  const busca = raiz.querySelector('#dash-busca');
  const ordem = raiz.querySelector('#dash-ordem');

  function renderCategorias() {
    const termo = busca.value.trim().toLowerCase();
    const filtradas = porCategoria
      .filter((c) => !termo
        || `${c.codigo} ${c.rotulo}`.toLowerCase().includes(termo))
      .sort((a, b) => (ordem.value === 'rotulo'
        ? a.rotulo.localeCompare(b.rotulo)
        : b.produtos - a.produtos));
    alvo.innerHTML = filtradas.length ? filtradas.map((c) => `
      <div class="dash-linha">
        <div class="dash-linha-nome">${c.codigo ? `${ui.esc(c.codigo)} - ` : ''}${ui.esc(c.rotulo)}
          <small>${ui.pct(pct(c.produtos))} do cadastro</small></div>
        <div class="dash-barra"><i style="width:${((c.produtos / maxCategoria) * 100).toFixed(1)}%"></i></div>
        <div class="dash-linha-valor">${inteiro(c.produtos)}</div>
      </div>`).join('')
      : '<p class="vazio">Nenhuma categoria encontrada.</p>';
  }

  busca.addEventListener('input', renderCategorias);
  ordem.addEventListener('change', renderCategorias);
  renderCategorias();
}
