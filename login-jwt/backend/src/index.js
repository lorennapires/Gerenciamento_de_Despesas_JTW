require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');

const app = express();

const PORT = Number(process.env.PORT) || 3333;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('Configure JWT_SECRET no arquivo .env.');
}

app.use(cors({
  origin: process.env.WEB_ORIGIN,
}));

app.use(express.json());

const usuarios = [];
const lancamentos = [];

function dadosPublicos(usuario) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
  };
}

function autenticar(request, response, next) {
  const authorization = request.headers.authorization;
  const partes = authorization?.split(' ');

  if (
    !partes ||
    partes.length !== 2 ||
    partes[0] !== 'Bearer' ||
    !partes[1]
  ) {
    return response.status(401).json({
      mensagem: 'Envie um token de autenticação.',
    });
  }

  try {
    const payload = jwt.verify(
      partes[1],
      JWT_SECRET,
      { algorithms: ['HS256'] }
    );

    const usuario = usuarios.find(
      (item) => item.id === payload.sub
    );

    if (!usuario) {
      return response.status(401).json({
        mensagem: 'Usuário não encontrado. Faça login novamente.',
      });
    }

    request.usuario = usuario;
  } catch {
    return response.status(401).json({
      mensagem: 'Token inválido ou expirado.',
    });
  }

  return next();
}

function validarLancamento(body) {
  const { descricao, tipo, valor, categoria, data } = body ?? {};

  if (typeof descricao !== 'string' || descricao.trim().length < 2 || descricao.trim().length > 150) {
    return { erro: 'Informe uma descrição entre 2 e 150 caracteres.' };
  }

  if (tipo !== 'despesa' && tipo !== 'provento') {
    return { erro: 'O tipo deve ser "despesa" ou "provento".' };
  }

  const valorNumerico = Number(valor);
  if (!Number.isFinite(valorNumerico) || valorNumerico <= 0) {
    return { erro: 'O valor deve ser um número positivo maior que zero.' };
  }

  if (typeof categoria !== 'string' || categoria.trim().length < 2 || categoria.trim().length > 60) {
    return { erro: 'Informe uma categoria válida (entre 2 e 60 caracteres).' };
  }

  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return { erro: 'Informe uma data válida no formato AAAA-MM-DD.' };
  }

  return {
    dados: {
      descricao: descricao.trim(),
      tipo,
      valor: Number(valorNumerico.toFixed(2)),
      categoria: categoria.trim(),
      data,
    },
  };
}

// --- ROTAS DE AUTENTICAÇÃO ---

app.post('/api/cadastro', async (request, response) => {
  const { nome, email, senha } = request.body ?? {};

  if (typeof nome !== 'string' || nome.trim().length < 2 || nome.trim().length > 100) {
    return response.status(400).json({
      mensagem: 'Informe um nome entre 2 e 100 caracteres.',
    });
  }

  if (
    typeof email !== 'string' ||
    email.trim().length > 200 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  ) {
    return response.status(400).json({
      mensagem: 'Informe um e-mail válido.',
    });
  }

  if (typeof senha !== 'string' || senha.length < 8 || Buffer.byteLength(senha, 'utf8') > 72) {
    return response.status(400).json({
      mensagem: 'A senha deve ter pelo menos 8 caracteres e até 72 bytes.',
    });
  }

  const emailNormalizado = email.trim().toLowerCase();

  if (usuarios.some((u) => u.email === emailNormalizado)) {
    return response.status(409).json({
      mensagem: 'Este e-mail já está cadastrado.',
    });
  }

  const senhaHash = await bcrypt.hash(senha, 10);

  if (usuarios.some((u) => u.email === emailNormalizado)) {
    return response.status(409).json({
      mensagem: 'Este e-mail já está cadastrado.',
    });
  }

  const usuario = {
    id: randomUUID(),
    nome: nome.trim(),
    email: emailNormalizado,
    senhaHash,
  };

  usuarios.push(usuario);

  return response.status(201).json(dadosPublicos(usuario));
});

app.post('/api/login', async (request, response) => {
  const { email, senha } = request.body ?? {};

  if (
    typeof email !== 'string' ||
    typeof senha !== 'string' ||
    !email.trim() ||
    !senha ||
    Buffer.byteLength(senha, 'utf8') > 72
  ) {
    return response.status(400).json({
      mensagem: 'Informe e-mail e senha válidos.',
    });
  }

  const usuario = usuarios.find(
    (item) => item.email === email.trim().toLowerCase()
  );

  if (!usuario) {
    return response.status(401).json({
      mensagem: 'E-mail ou senha inválidos.',
    });
  }

  const senhaCorreta = await bcrypt.compare(senha, usuario.senhaHash);

  if (!senhaCorreta) {
    return response.status(401).json({
      mensagem: 'E-mail ou senha inválidos.',
    });
  }

  const token = jwt.sign(
    {},
    JWT_SECRET,
    {
      subject: usuario.id,
      algorithm: 'HS256',
      expiresIn: '15m',
    }
  );

  return response.json({
    token,
    usuario: dadosPublicos(usuario),
  });
});

app.get('/api/perfil', autenticar, (request, response) => {
  return response.json({
    mensagem: 'Você acessou uma rota protegida!',
    usuario: dadosPublicos(request.usuario),
  });
});

// --- ROTAS FINANCEIRAS PROTEGIDAS ---

app.post('/api/lancamentos', autenticar, (request, response) => {
  const validacao = validarLancamento(request.body);

  if (validacao.erro) {
    return response.status(400).json({ mensagem: validacao.erro });
  }

  const novoLancamento = {
    id: randomUUID(),
    usuarioId: request.usuario.id,
    ...validacao.dados,
  };

  lancamentos.push(novoLancamento);

  return response.status(201).json(novoLancamento);
});

app.get('/api/lancamentos', autenticar, (request, response) => {
  const { mes, tipo, categoria } = request.query;

  let resultados = lancamentos.filter(
    (item) => item.usuarioId === request.usuario.id
  );

  if (typeof mes === 'string' && /^\d{4}-\d{2}$/.test(mes)) {
    resultados = resultados.filter((item) => item.data.startsWith(mes));
  }

  if (tipo === 'despesa' || tipo === 'provento') {
    resultados = resultados.filter((item) => item.tipo === tipo);
  }

  if (typeof categoria === 'string' && categoria.trim()) {
    const termo = categoria.trim().toLowerCase();
    resultados = resultados.filter((item) =>
      item.categoria.toLowerCase().includes(termo)
    );
  }

  // Ordena da data mais recente para a mais antiga
  resultados.sort((a, b) => b.data.localeCompare(a.data));

  return response.json(resultados);
});

app.get('/api/resumo', autenticar, (request, response) => {
  const { mes } = request.query;

  let registros = lancamentos.filter(
    (item) => item.usuarioId === request.usuario.id
  );

  if (typeof mes === 'string' && /^\d{4}-\d{2}$/.test(mes)) {
    registros = registros.filter((item) => item.data.startsWith(mes));
  }

  const totalProventos = registros
    .filter((item) => item.tipo === 'provento')
    .reduce((soma, item) => soma + item.valor, 0);

  const totalDespesas = registros
    .filter((item) => item.tipo === 'despesa')
    .reduce((soma, item) => soma + item.valor, 0);

  const saldo = totalProventos - totalDespesas;

  return response.json({
    mes: typeof mes === 'string' && mes ? mes : 'todos',
    totalProventos: Number(totalProventos.toFixed(2)),
    totalDespesas: Number(totalDespesas.toFixed(2)),
    saldo: Number(saldo.toFixed(2)),
  });
});

app.put('/api/lancamentos/:id', autenticar, (request, response) => {
  const { id } = request.params;

  const indice = lancamentos.findIndex(
    (item) => item.id === id && item.usuarioId === request.usuario.id
  );

  if (indice === -1) {
    return response.status(404).json({
      mensagem: 'Lançamento não encontrado.',
    });
  }

  const validacao = validarLancamento(request.body);

  if (validacao.erro) {
    return response.status(400).json({ mensagem: validacao.erro });
  }

  lancamentos[indice] = {
    ...lancamentos[indice],
    ...validacao.dados,
  };

  return response.json(lancamentos[indice]);
});

app.delete('/api/lancamentos/:id', autenticar, (request, response) => {
  const { id } = request.params;

  const indice = lancamentos.findIndex(
    (item) => item.id === id && item.usuarioId === request.usuario.id
  );

  if (indice === -1) {
    return response.status(404).json({
      mensagem: 'Lançamento não encontrado.',
    });
  }

  lancamentos.splice(indice, 1);

  return response.status(204).send();
});

app.use((erro, request, response, next) => {
  if (erro.type === 'entity.parse.failed') {
    return response.status(400).json({
      mensagem: 'O corpo da requisição contém JSON inválido.',
    });
  }

  console.error('Erro interno na API:', erro);

  return response.status(500).json({
    mensagem: 'Erro interno no servidor.',
  });
});

app.listen(PORT, () => {
  console.log(`API em execução na porta ${PORT}`);
});