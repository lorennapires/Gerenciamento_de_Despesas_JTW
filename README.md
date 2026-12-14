# Sistema de Controle Financeiro Mensal com JWT

Aplicação web full stack para registro e acompanhamento de despesas e proventos mensais, desenvolvida com Node.js e Express no backend e React com TypeScript no frontend. O sistema conta com autenticação via JSON Web Token (JWT), hash de senhas e isolamento completo dos dados por usuário autenticado.

## Funcionalidades

- **Autenticação:** Cadastro de usuários com senha criptografada (`bcryptjs`) e login com geração de token JWT (`HS256`) com prazo de expiração.
- **Gerenciamento Financeiro (CRUD):** Criação, listagem, edição e exclusão de lançamentos do tipo **provento** ou **despesa**.
- **Controle de Acesso:** Cada usuário acessa, edita e exclui apenas os próprios registros; o proprietário é identificado automaticamente pelo token JWT no backend.
- **Resumo Mensal e Filtros:** Cálculo automático de total de proventos, total de despesas e saldo (incluindo saldo negativo), com filtros por mês e por tipo de lançamento.

## Tecnologias Utilizadas

- **Backend:** Node.js, Express, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Frontend:** React, TypeScript, Vite, Axios

## Estrutura de Pastas

```text
login-jwt/
├── backend/
│   ├── src/
│   │   └── index.js
│   ├── .env.example
│   ├── .gitignore
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api.ts
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── index.html
│   └── package.json
└── README.md
```

## Pré-requisitos

- [Node.js](https://nodejs.org/) (versão 18 ou superior)
- npm (instalado junto com o Node.js)

## Instruções de Execução

Para rodar o projeto localmente, utilize **dois terminais** (um para o backend e outro para o frontend).

### 1. Configurar e iniciar o Backend

1. Acesse a pasta `backend` e instale as dependências:
   ```bash
   cd backend
   npm install
   ```

2. Crie um arquivo `.env` na pasta `backend` (você pode copiar o `.env.example`):
   ```env
   PORT=3333
   JWT_SECRET=cole_aqui_a_chave_gerada_no_passo_seguinte
   WEB_ORIGIN=http://localhost:5173
   ```

3. Gere uma chave secreta segura de pelo menos 32 caracteres no terminal e cole após `JWT_SECRET=` no `.env`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

4. Inicie o servidor da API:
   ```bash
   npm run dev
   ```
   O backend ficará em execução em `http://localhost:3333`.

### 2. Configurar e iniciar o Frontend

1. Em um segundo terminal, acesse a pasta `frontend` e instale as dependências:
   ```bash
   cd frontend
   npm install
   ```

2. Inicie a aplicação web na porta `5173`:
   ```bash
   npx vite --port 5173 --strictPort
   ```
   *(Caso utilize PowerShell com `npm run dev`, execute `npm run dev "--" --port 5173 --strictPort`)*.

3. Abra o navegador e acesse:
   ```text
   http://localhost:5173
   ```

## Endpoints da API

### Rotas Públicas
| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/cadastro` | Cadastra um novo usuário (`nome`, `email`, `senha`). |
| `POST` | `/api/login` | Valida as credenciais e retorna o `token` JWT e os dados públicos do usuário. |

### Rotas Protegidas *(exigem cabeçalho `Authorization: Bearer TOKEN`)*
| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/api/perfil` | Retorna os dados do usuário autenticado. |
| `POST` | `/api/lancamentos` | Cria um lançamento (`descricao`, `tipo`, `valor`, `categoria`, `data`). |
| `GET` | `/api/lancamentos` | Lista os lançamentos do usuário. Aceita query params `?mes=AAAA-MM`, `?tipo=provento\|despesa` e `?categoria=...`. |
| `GET` | `/api/resumo` | Retorna `totalProventos`, `totalDespesas` e `saldo` do usuário. Aceita query param `?mes=AAAA-MM`. |
| `PUT` | `/api/lancamentos/:id` | Atualiza um lançamento pertencente ao usuário autenticado. |
| `DELETE` | `/api/lancamentos/:id` | Exclui um lançamento pertencente ao usuário autenticado. |

## Roteiro de Testes no Postman

1. **Cadastro e Login do Usuário 1:** Envie `POST /api/cadastro` e `POST /api/login` para obter o primeiro token JWT.
2. **Operações Financeiras:** Com o token em *Authorization → Bearer Token*, crie lançamentos via `POST /api/lancamentos`, consulte a listagem em `GET /api/lancamentos`, verifique o cálculo em `GET /api/resumo?mes=2026-12` e teste edições com `PUT /api/lancamentos/:id`.
3. **Teste de Isolamento entre Usuários:** Cadastre e faça login com um segundo usuário. Com o novo token, envie `GET /api/lancamentos` (deve retornar `[]`) e tente alterar ou excluir (`PUT` ou `DELETE`) um `id` pertencente ao primeiro usuário — a API bloqueará a operação retornando `404 Not Found`.
