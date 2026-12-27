// Shell: login, layout e rota única.
import { sb, sair, sessao, meuPerfil, entrar, minhasPermissoes } from './api.js?v=20261226g';
import { SISTEMA } from './config.js?v=20261226g';
import * as ui from './ui.js?v=20261226g';
import * as tela from './views/tela.js?v=20261226g';
import * as dashboard from './views/dashboard.js?v=20261226g';

const app = document.getElementById('app');
let perfil = null;

const ROTULOS = {
  admin_sistema: 'Administrador do Sistema',
  administrador: 'Administrador',
  leitura: 'Leitura',
  fornecedor: 'Fornecedor',
  armazenados: 'Armazenados',
};

function telaLogin(mensagem = '') {
  app.innerHTML = `
    <div class="tela-login">
      <form class="cartao-login" id="form-login">
        <div class="marca"><span class="marca-icone">▣</span>${ui.esc(SISTEMA)}</div>
        <h1>Entrar</h1>
        <p class="sub">Acesso com CPF/CNPJ e senha.</p>
        ${mensagem ? `<div class="erro">${ui.esc(mensagem)}</div>` : ''}
        <label class="campo"><span>CPF/CNPJ ou e-mail</span>
          <input name="documento" autocomplete="username" required autofocus></label>
        <label class="campo"><span>Senha</span>
          <input name="senha" type="password" autocomplete="current-password" required></label>
        <button class="botao-primario" style="width:100%" type="submit">Entrar</button>
      </form>
    </div>`;

  const form = document.getElementById('form-login');
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const botao = form.querySelector('button');
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    try {
      await entrar(form.documento.value, form.senha.value);
      perfil = await meuPerfil();
      if (!perfil) throw new Error('Sua conta não tem perfil de usuário.');
      perfil.permissoes = await minhasPermissoes();
      iniciarApp();
    } catch (erro) {
      await sair();
      telaLogin(erro.message);
    }
  });
}

function iniciarApp() {
  // Mesmo topo da Análise de Preço de Venda: barra escura, item ativo azul,
  // usuário e Sair à direita (sem sidebar).
  app.innerHTML = `
    <div class="topo-app">
      <header class="topo-nav">
        <div class="topo-marca">
          <span class="topo-icone">▦</span>
          <span>${ui.esc(SISTEMA)}</span>
        </div>
        <nav class="topo-menu">
          <a class="topo-item" data-rota="dashboard" href="#/dashboard">
            <span class="icone">▦</span>Dashboard</a>
          <a class="topo-item" data-rota="cadastro-de-produtos" href="#/cadastro-de-produtos">
            <span class="icone">▤</span>${ui.esc(SISTEMA)}</a>
        </nav>
        <div class="topo-usuario">
          <span>${ui.esc(perfil.nome)}</span>
          <button type="button" id="sair">Sair</button>
        </div>
      </header>
      <main id="view" class="topo-conteudo">
        <div class="carregando">Carregando…</div>
      </main>
    </div>`;

  document.getElementById('sair').addEventListener('click', async () => {
    await sair();
    perfil = null;
    telaLogin('Você saiu.');
  });

  window.addEventListener('hashchange', navegar);
  navegar();
}

async function navegar() {
  const raiz = document.getElementById('view');
  if (!raiz) return;

  const ctx = {
    perfil,
    pode: (modulo, acao) => {
      const p = perfil.permissoes || {};
      if (p.admin) return true;
      const m = p[modulo];
      return !!(m && m[acao]);
    },
    irPara: (hash) => { location.hash = hash; },
    recarregar: () => navegar(),
    setTitulo: (texto) => {
      document.title = `${texto} · ${SISTEMA}`;
    },
  };

  raiz.innerHTML = '<div class="carregando">Carregando…</div>';

  // Igual ao Produtos: abre no Dashboard; a lista fica em Cadastro de Produtos.
  const rota = location.hash.replace('#/', '') === 'cadastro-de-produtos'
    ? 'cadastro-de-produtos' : 'dashboard';
  for (const item of document.querySelectorAll('.topo-item[data-rota]')) {
    item.classList.toggle('ativo', item.dataset.rota === rota);
  }

  try {
    return await (rota === 'dashboard' ? dashboard : tela).render(raiz, ctx);
  } catch (erro) {
    raiz.innerHTML = `<div class="cartao"><h2>Não foi possível carregar</h2>
      <p class="sub">${ui.esc(erro.message)}</p></div>`;
  }
}

sb.auth.onAuthStateChange((evento) => {
  if (evento === 'SIGNED_OUT' && perfil) {
    perfil = null;
    telaLogin('Sessão encerrada.');
  }
});

(async function iniciar() {
  try {
    const s = await sessao();
    if (!s) return telaLogin();
    perfil = await meuPerfil();
    if (!perfil) {
      await sair();
      return telaLogin('Sua conta não tem perfil de usuário.');
    }
    perfil.permissoes = await minhasPermissoes();
    iniciarApp();
  } catch (erro) {
    telaLogin(erro.message);
  }
})();
