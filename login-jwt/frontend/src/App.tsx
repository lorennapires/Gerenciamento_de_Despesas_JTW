import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { api } from './api';

interface Usuario {
  id: string;
  nome: string;
  email: string;
}

interface Lancamento {
  id: string;
  usuarioId: string;
  descricao: string;
  tipo: 'provento' | 'despesa';
  valor: number;
  categoria: string;
  data: string;
}

interface Resumo {
  mes: string;
  totalProventos: number;
  totalDespesas: number;
  saldo: number;
}

function formatarMoeda(valor: number) {
  return valor.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function mesAtualISO() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  return `${ano}-${mes}`;
}

function dataHojeISO() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export default function App() {
  // Estados de autenticação
  const [modoAuth, setModoAuth] = useState<'login' | 'cadastro'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');

  const [token, setToken] = useState('');
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  // Estados de feedback
  const [mensagem, setMensagem] = useState('');
  const [tipoMensagem, setTipoMensagem] = useState<'sucesso' | 'erro'>('sucesso');
  const [carregando, setCarregando] = useState(false);

  // Estados do formulário de lançamento
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState<'provento' | 'despesa'>('despesa');
  const [valor, setValor] = useState('');
  const [categoria, setCategoria] = useState('');
  const [data, setData] = useState(dataHojeISO());

  // Estados de filtros e listagem
  const [filtroMes, setFiltroMes] = useState(mesAtualISO());
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'provento' | 'despesa'>('todos');
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [resumo, setResumo] = useState<Resumo>({
    mes: mesAtualISO(),
    totalProventos: 0,
    totalDespesas: 0,
    saldo: 0,
  });

  function notificar(texto: string, status: 'sucesso' | 'erro') {
    setMensagem(texto);
    setTipoMensagem(status);
  }

  function tratarErroApi(erro: unknown, mensagemPadrao: string) {
    if (axios.isAxiosError(erro)) {
      if (erro.response?.status === 401) {
        setToken('');
        setUsuario(null);
        setModoAuth('login');
        notificar(
          erro.response?.data?.mensagem || 'Sessão expirada. Faça login novamente.',
          'erro'
        );
        return;
      }

      notificar(erro.response?.data?.mensagem || mensagemPadrao, 'erro');
      return;
    }

    notificar('Ocorreu um erro inesperado.', 'erro');
  }

  function alternarModoAuth() {
    setModoAuth((atual) => (atual === 'login' ? 'cadastro' : 'login'));
    setSenha('');
    setMensagem('');
  }

  async function enviarAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensagem('');
    setCarregando(true);

    try {
      if (modoAuth === 'cadastro') {
        await api.post('/api/cadastro', { nome, email, senha });
        setModoAuth('login');
        setNome('');
        setSenha('');
        notificar('Cadastro realizado com sucesso! Faça login para continuar.', 'sucesso');
      } else {
        const resposta = await api.post<{ token: string; usuario: Usuario }>('/api/login', {
          email,
          senha,
        });

        setToken(resposta.data.token);
        setUsuario(resposta.data.usuario);
        setSenha('');
        setMensagem('');
      }
    } catch (erro) {
      tratarErroApi(erro, 'Não foi possível conectar ao servidor.');
    } finally {
      setCarregando(false);
    }
  }

  async function carregarDadosFinanceiros() {
    if (!token) return;

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const paramsLancamentos: Record<string, string> = {};
      const paramsResumo: Record<string, string> = {};

      if (filtroMes) {
        paramsLancamentos.mes = filtroMes;
        paramsResumo.mes = filtroMes;
      }

      if (filtroTipo !== 'todos') {
        paramsLancamentos.tipo = filtroTipo;
      }

      const [resLancamentos, resResumo] = await Promise.all([
        api.get<Lancamento[]>('/api/lancamentos', { headers, params: paramsLancamentos }),
        api.get<Resumo>('/api/resumo', { headers, params: paramsResumo }),
      ]);

      setLancamentos(resLancamentos.data);
      setResumo(resResumo.data);
    } catch (erro) {
      tratarErroApi(erro, 'Erro ao carregar lançamentos.');
    }
  }

  useEffect(() => {
    if (token) {
      carregarDadosFinanceiros();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, filtroMes, filtroTipo]);

  function limparFormularioLancamento() {
    setEditandoId(null);
    setDescricao('');
    setTipo('despesa');
    setValor('');
    setCategoria('');
    setData(dataHojeISO());
  }

  function iniciarEdicao(item: Lancamento) {
    setEditandoId(item.id);
    setDescricao(item.descricao);
    setTipo(item.tipo);
    setValor(String(item.valor));
    setCategoria(item.categoria);
    setData(item.data);
    setMensagem('');
  }

  async function salvarLancamento(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMensagem('');
    setCarregando(true);

    try {
      const headers = { Authorization: `Bearer ${token}` };
      const payload = {
        descricao,
        tipo,
        valor: Number(valor),
        categoria,
        data,
      };

      if (editandoId) {
        await api.put(`/api/lancamentos/${editandoId}`, payload, { headers });
        notificar('Lançamento atualizado com sucesso!', 'sucesso');
      } else {
        await api.post('/api/lancamentos', payload, { headers });
        notificar('Lançamento registrado com sucesso!', 'sucesso');
      }

      limparFormularioLancamento();
      await carregarDadosFinanceiros();
    } catch (erro) {
      tratarErroApi(erro, 'Não foi possível salvar o lançamento.');
    } finally {
      setCarregando(false);
    }
  }

  async function excluirLancamento(item: Lancamento) {
    const confirmou = window.confirm(
      `Deseja realmente excluir "${item.descricao}" (${formatarMoeda(item.valor)})?`
    );

    if (!confirmou) return;

    setMensagem('');
    setCarregando(true);

    try {
      await api.delete(`/api/lancamentos/${item.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (editandoId === item.id) {
        limparFormularioLancamento();
      }

      notificar('Lançamento excluído com sucesso.', 'sucesso');
      await carregarDadosFinanceiros();
    } catch (erro) {
      tratarErroApi(erro, 'Não foi possível excluir o lançamento.');
    } finally {
      setCarregando(false);
    }
  }

  function sair() {
    setToken('');
    setUsuario(null);
    setLancamentos([]);
    limparFormularioLancamento();
    setModoAuth('login');
    notificar('Você saiu da sua conta.', 'sucesso');
  }

  if (!token) {
    return (
      <main className="card-auth">
        <h1>Controle Financeiro</h1>
        <h2>{modoAuth === 'login' ? 'Entrar na conta' : 'Criar nova conta'}</h2>

        <form onSubmit={enviarAuth}>
          {modoAuth === 'cadastro' && (
            <>
              <label htmlFor="nome">Nome</label>
              <input
                id="nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                minLength={2}
                maxLength={100}
                disabled={carregando}
                required
              />
            </>
          )}

          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={200}
            disabled={carregando}
            required
          />

          <label htmlFor="senha">Senha</label>
          <input
            id="senha"
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            minLength={modoAuth === 'cadastro' ? 8 : undefined}
            disabled={carregando}
            required
          />

          <button type="submit" disabled={carregando}>
            {carregando ? 'Aguarde...' : modoAuth === 'login' ? 'Entrar' : 'Cadastrar'}
          </button>
        </form>

        <button
          type="button"
          className="secundario"
          onClick={alternarModoAuth}
          disabled={carregando}
        >
          {modoAuth === 'login' ? 'Não tenho conta' : 'Já tenho conta'}
        </button>

        {mensagem && (
          <p role="status" className={`alerta ${tipoMensagem}`}>
            {mensagem}
          </p>
        )}
      </main>
    );
  }

  return (
    <main className="container">
      <header className="topo">
        <div>
          <h1>Controle Financeiro Mensal</h1>
          <p className="subtitulo">
            Olá, <strong>{usuario?.nome}</strong> ({usuario?.email})
          </p>
        </div>
        <button type="button" className="secundario btn-sair" onClick={sair}>
          Sair
        </button>
      </header>

      {mensagem && (
        <p role="status" className={`alerta ${tipoMensagem}`}>
          {mensagem}
        </p>
      )}

      {/* Resumo Mensal */}
      <section className="resumo-grid">
        <div className="resumo-card provento">
          <span>Proventos</span>
          <strong>{formatarMoeda(resumo.totalProventos)}</strong>
        </div>
        <div className="resumo-card despesa">
          <span>Despesas</span>
          <strong>{formatarMoeda(resumo.totalDespesas)}</strong>
        </div>
        <div className={`resumo-card ${resumo.saldo < 0 ? 'negativo' : 'positivo'}`}>
          <span>Saldo ({filtroMes || 'Geral'})</span>
          <strong>{formatarMoeda(resumo.saldo)}</strong>
        </div>
      </section>

      {/* Formulário de Cadastro / Edição */}
      <section className="painel">
        <h2>{editandoId ? 'Editar lançamento' : 'Novo lançamento'}</h2>

        <form onSubmit={salvarLancamento} className="form-grid">
          <div>
            <label htmlFor="descricao">Descrição</label>
            <input
              id="descricao"
              placeholder="Ex: Salário, Supermercado..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              minLength={2}
              maxLength={150}
              disabled={carregando}
              required
            />
          </div>

          <div>
            <label htmlFor="tipo">Tipo</label>
            <select
              id="tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as 'provento' | 'despesa')}
              disabled={carregando}
            >
              <option value="despesa">Despesa</option>
              <option value="provento">Provento</option>
            </select>
          </div>

          <div>
            <label htmlFor="valor">Valor (R$)</label>
            <input
              id="valor"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0,00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              disabled={carregando}
              required
            />
          </div>

          <div>
            <label htmlFor="categoria">Categoria</label>
            <input
              id="categoria"
              placeholder="Ex: Alimentação, Salário..."
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              minLength={2}
              maxLength={60}
              disabled={carregando}
              required
            />
          </div>

          <div>
            <label htmlFor="data">Data</label>
            <input
              id="data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
              disabled={carregando}
              required
            />
          </div>

          <div className="acoes-form">
            <button type="submit" disabled={carregando}>
              {carregando
                ? 'Salvando...'
                : editandoId
                  ? 'Salvar alterações'
                  : 'Adicionar'}
            </button>

            {editandoId && (
              <button
                type="button"
                className="secundario"
                onClick={limparFormularioLancamento}
                disabled={carregando}
              >
                Cancelar
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Filtros e Tabela de Lançamentos */}
      <section className="painel">
        <div className="filtros-barra">
          <h2>Meus lançamentos</h2>

          <div className="filtros-controles">
            <div>
              <label htmlFor="filtroMes">Mês</label>
              <input
                id="filtroMes"
                type="month"
                value={filtroMes}
                onChange={(e) => setFiltroMes(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="filtroTipo">Tipo</label>
              <select
                id="filtroTipo"
                value={filtroTipo}
                onChange={(e) =>
                  setFiltroTipo(e.target.value as 'todos' | 'provento' | 'despesa')
                }
              >
                <option value="todos">Todos</option>
                <option value="provento">Proventos</option>
                <option value="despesa">Despesas</option>
              </select>
            </div>

            {filtroMes && (
              <button
                type="button"
                className="secundario btn-limpar"
                onClick={() => setFiltroMes('')}
              >
                Ver todos os meses
              </button>
            )}
          </div>
        </div>

        {lancamentos.length === 0 ? (
          <p className="vazio">Nenhum lançamento encontrado para este filtro.</p>
        ) : (
          <div className="tabela-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th>Categoria</th>
                  <th>Tipo</th>
                  <th>Valor</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {lancamentos.map((item) => (
                  <tr key={item.id}>
                    <td>{item.data.split('-').reverse().join('/')}</td>
                    <td>{item.descricao}</td>
                    <td>{item.categoria}</td>
                    <td>
                      <span className={`badge ${item.tipo}`}>
                        {item.tipo === 'provento' ? 'Provento' : 'Despesa'}
                      </span>
                    </td>
                    <td className={item.tipo === 'provento' ? 'texto-verde' : 'texto-vermelho'}>
                      {item.tipo === 'despesa' ? '- ' : '+ '}
                      {formatarMoeda(item.valor)}
                    </td>
                    <td className="acoes-tabela">
                      <button
                        type="button"
                        className="btn-pequeno"
                        onClick={() => iniciarEdicao(item)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn-pequeno perigo"
                        onClick={() => excluirLancamento(item)}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}