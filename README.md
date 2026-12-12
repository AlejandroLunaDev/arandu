<p align="center">
  <img src=".github/readme/banner.png" alt="arandu: orientação vocacional com inteligência artificial" width="100%">
</p>

<p align="center">
  <a href="https://aranduvocacional.com"><img src="https://img.shields.io/badge/site-aranduvocacional.com-9B72CF?style=flat-square&labelColor=09090D" alt="Site: aranduvocacional.com"></a>
  <img src="https://img.shields.io/badge/Hack%20Brasil-2026-D99A32?style=flat-square&labelColor=09090D" alt="Hack Brasil 2026">
  <img src="https://img.shields.io/badge/trilha-Acesso%20%C3%A0%20educa%C3%A7%C3%A3o-F1EBDD?style=flat-square&labelColor=09090D" alt="Trilha: Acesso à educação">
  <a href="https://github.com/AlejandroLunaDev/arandu/actions/workflows/ci.yml"><img src="https://github.com/AlejandroLunaDev/arandu/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/AlejandroLunaDev/arandu/actions/workflows/codeql.yml"><img src="https://github.com/AlejandroLunaDev/arandu/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
</p>

<p align="center">
  <a href="https://aranduvocacional.com"><img src=".github/readme/quarto.webp" alt="O quarto do Arandu no site: a TV, o neon, as estantes de livros, o sofá e o gato andando" width="100%"></a>
</p>

O **Arandu** é um app de orientação vocacional com inteligência artificial para quem está escolhendo um curso superior no Brasil, em qualquer momento da vida. Quem acompanha é o próprio Arandu, um gato preto curioso e honesto. "Arandu" vem do guarani e quer dizer **sabedoria**.

## O problema

Escolher um curso é difícil, e errar custa caro. Em 2024, **24,8%** dos estudantes de cursos presenciais deixaram o curso, e **41,6%** no ensino a distância ([Semesp](https://www.semesp.org.br/mapa/edicao-16/brasil/)). De quem entrou em 2015, só **39%** se formou em dez anos ([INEP](https://download.inep.gov.br/publicacoes/institucionais/avaliacoes_e_exames_da_educacao_superior/resumo_tecnico_do_censo_da_educacao_superior_2024.pdf)).

Escolhe-se pelo nome da profissão, sem nunca ter experimentado o que se estuda.

## A solução

**Experimentar antes de escolher.**

<table>
  <tr>
    <td align="center" width="33%"><img src="apps/web/public/img/app/conhecer.webp" alt="O Arandu conversa com uma pessoa nova: ela responde do seu jeito e ele pergunta o que a prende" width="220"></td>
    <td align="center" width="33%"><img src="apps/web/public/img/app/opcoes.webp" alt="O gato vai até a Biblioteca, onde as matérias do 1º semestre de Jornalismo são livros numa estante" width="220"></td>
    <td align="center" width="33%"><img src="apps/web/public/img/app/experimentar.webp" alt="O Caminho: uma torre de gato com os capítulos de uma matéria" width="220"></td>
  </tr>
  <tr>
    <td valign="top"><b>1 · Conhecer você.</b> O Arandu conversa com você, do seu jeito, escrevendo ou falando.</td>
    <td valign="top"><b>2 · Matérias reais.</b> Cada curso abre com as matérias do primeiro semestre.</td>
    <td valign="top"><b>3 · Experimentar.</b> Capítulos curtos de uma matéria de verdade, no Caminho.</td>
  </tr>
</table>

A decisão é sua: continuar, experimentar outro curso ou voltar a um que já testou. Cada dado tem fonte pública, e quando um dado não existe, ele não aparece.

## Dá vontade de voltar

<table>
  <tr>
    <td align="center" width="33%"><img src="apps/web/public/img/app/sonho.webp" alt="Um toque na almofada do sofá e o Arandu dorme; no sonho dele, uma conversa de verdade" width="220"></td>
    <td align="center" width="33%"><img src="apps/web/public/img/app/loja.webp" alt="A Loja: a oferta da semana, caixas e itens comprados com peixinhos e patinhas" width="220"></td>
    <td align="center" width="33%"><img src="apps/web/public/img/app/liga.webp" alt="A Liga Calouro: a tabela, com o gato de cada participante" width="220"></td>
  </tr>
  <tr>
    <td valign="top"><b>Conversar no sonho.</b> Um toque na almofada e o Arandu dorme: no sonho dele, vocês conversam. Ele lembra do que você contou.</td>
    <td valign="top"><b>A Loja.</b> Peixinhos e patinhas viram caixas surpresa e itens.</td>
    <td valign="top"><b>A Liga.</b> Quem aprende ganha sabedoria e sobe de liga.</td>
  </tr>
</table>

<p align="center"><img src="apps/web/public/img/app/ligas.webp" alt="O Arandu em cada uma das seis ligas, de Calouro a Sábio, cada vez mais bem vestido" width="100%"></p>
<p align="center">Calouro, Veterano, Monitor, Mestre, Filósofo e Sábio: o Arandu se veste melhor a cada liga.</p>

**Feito com dados reais:** 540+ instituições e 7.800+ cursos de São Paulo ([INEP](https://download.inep.gov.br/microdados/microdados_censo_da_educacao_superior_2024.zip)), 66 mil+ matérias das grades de 24 instituições e 2 mil+ fontes públicas citadas.

## Estado

Em desenvolvimento para o **Hack Brasil 2026**, na trilha Acesso à educação.

- ✅ O site, [aranduvocacional.com](https://aranduvocacional.com): o quarto do Arandu em 3D, com os livros dos cursos.
- ✅ O app: a conversa de entrada, a Biblioteca, o Caminho com os dois primeiros capítulos de cada matéria dos cursos da demo, a Loja, a Liga e a conversa no sonho.
- ✅ Os dados e a API que conversa com a pessoa e lembra dela.
- 🛠️ Mais cursos e capítulos.

## Para desenvolver

Monorepo Turborepo com workspaces do npm ([ADR 0003](docs/adr/0003-backend-architecture-and-monorepo.md)).

| Pasta | O que é |
|---|---|
| `apps/web` | O site em Next.js, na Vercel ([ADR 0001](docs/adr/0001-web-landing-stack-and-architecture.md)) |
| `apps/api` | A API em NestJS, a única porta para os dados, no Render |
| `apps/engine` | O motor de dados em Python, que mantém os dados públicos atualizados |
| `packages/contracts` | Os tipos das respostas da API ([ADR 0004](docs/adr/0004-profession-book-contract-and-ingestion-scope.md)) |
| `packages/db-types` | Os tipos derivados do esquema do banco |
| `supabase/` | Migrations e testes do banco |

```sh
npm install           # todos os workspaces
npm run dev           # o site e a API
npm run check         # build, typecheck, lint e testes; rode antes de cada merge; o GitHub Actions roda o mesmo a cada push
```

### Rodar localmente

Precisa de Node 24 (`.nvmrc`), Python 3.12+ para o motor de dados e um projeto Supabase.

1. `npm install`: instala os workspaces e liga os hooks de git (`.githooks`).
2. Copie cada `.env.example` para o seu arquivo, com os valores do seu projeto; nenhum `.env` é commitado:
   - `apps/api/.env.example` → `apps/api/.env`: banco (`DATABASE_URL`), Supabase Auth, `JWT_SECRET`, `INTERNAL_API_SECRET` e `OPENROUTER_API_KEY` (o modelo de IA). A API sobe em `http://localhost:3917`.
   - `apps/web/.env.example` → `apps/web/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:3917`, o mesmo `INTERNAL_API_SECRET` da API e um `SESSION_COOKIE_SECRET` (`openssl rand -base64 32`).
   - `.env.example` → `.env`: os valores do Supabase CLI e do motor de dados.
3. O esquema: `npx supabase link --project-ref <ref>` e `npx supabase db push` aplicam `supabase/migrations`.
4. Os dados: `pip install -e apps/engine`, e `python -m engine all` (lê `DATABASE_URL`) carrega as fontes públicas.
5. `npm run dev` sobe o site em `http://localhost:3000` e a API. Só para ver o site, basta o passo 2 da web apontando `NEXT_PUBLIC_API_URL` para a API de produção: os livros da estante são públicos.

As variáveis de ambiente. A API valida as suas com zod ao subir (`apps/api/src/core/config/env.ts`) e não sobe se faltar uma obrigatória:

| Variável | App | Obrigatória | Para quê | Como obter |
|---|---|---|---|---|
| `DATABASE_URL` | API, motor | sim | Postgres do Supabase (session pooler, porta 5432) | Supabase → Connect |
| `SUPABASE_URL` | API | sim | O Supabase Auth prova a identidade Google | Supabase → Settings → API |
| `SUPABASE_PUBLISHABLE_KEY` | API | sim | Chave pública (`sb_publishable_...`) enviada com o token | Supabase → Settings → API keys |
| `JWT_SECRET` | API | sim, ≥ 32 caracteres | Assina os tokens de acesso da API | `openssl rand -base64 48` |
| `INTERNAL_API_SECRET` | API e web | sim, ≥ 32 caracteres, o mesmo valor nas duas | A API só atende o servidor da web | `openssl rand -base64 48` |
| `OPENROUTER_API_KEY` | API | sim | O modelo de IA do Arandu | openrouter.ai → Keys |
| `OPENROUTER_MODELS` | API | não (padrão: Haiku 5.5) | Até 3 modelos: o primeiro responde, os outros são reserva | |
| `CORS_ORIGINS` | API | não (padrão: `http://localhost:3000`) | Origens que podem ler os livros públicos (só GET) | |
| `PORT` | API | não | Porta da API (`3917` no exemplo) | |
| `FIRECRAWL_API_KEY` | API, motor | não | Baixa as páginas citadas pelas fontes | firecrawl.dev |
| `SIGNUP_NOTIFY_URL` | API | não | Webhook do Discord avisado a cada conta nova | |
| `TEST_DATABASE_URL` | testes da API | não | Banco com as migrations para os testes de integração; sem ele, eles pulam | |
| `NEXT_PUBLIC_API_URL` | web | sim | Endereço da API | `http://localhost:3917` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | web | sim | O login com Google | Os mesmos da API |
| `SESSION_COOKIE_SECRET` | web | sim | Sela o cookie de sessão | `openssl rand -base64 32` |
| `NEXT_PUBLIC_VIDEO_URL` | web | não | O vídeo na TV da landing | Um link do YouTube |
| `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `SUPABASE_POOLER_HOST` | Supabase CLI, motor | para `db push` e o motor | O projeto Supabase | Supabase → Settings |

Os testes usam valores falsos de propósito (`dummy`, `'j'.repeat(32)`): nenhum segredo real vive no repositório. Veja [SECURITY.md](SECURITY.md).

### Deploy

Nesta ordem, cada passo depende do anterior:

1. **Supabase**: `npx supabase db push` aplica as migrations, e `python -m engine all` carrega os dados públicos.
2. **API no Render**: o Blueprint `render.yaml` cria o serviço a partir de `apps/api/Dockerfile` e pede `DATABASE_URL`, `OPENROUTER_API_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `INTERNAL_API_SECRET` e `CORS_ORIGINS` (o domínio da web); `JWT_SECRET` é gerado pelo Render. Se faltar uma variável, a API não sobe e o log diz qual; `npm run env:check` faz a mesma validação antes, com o `apps/api/.env` ou as variáveis do ambiente.
3. **Web na Vercel** (`apps/web`), com `NEXT_PUBLIC_API_URL` (o endereço da API), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, o mesmo `INTERNAL_API_SECRET` da API e `SESSION_COOKIE_SECRET`. O build lê os livros públicos da API, então ela precisa estar no ar antes.

Depois, cada push em `main` publica a produção e cada push em `dev` o ambiente de desenvolvimento.

| Parte | Produção (`main`) | Desenvolvimento (`dev`) |
|---|---|---|
| `apps/web` (Vercel) | [aranduvocacional.com](https://aranduvocacional.com) | prévias |
| `apps/api` (Render) | `arandu-api-prod` | `arandu-api` |
| Banco (Supabase) | `npx supabase db push` antes de mergear uma migration | |

## Quem fez

[Alejandro Luna](https://alejandrolunadev.site/es).

## Licença

[Apache 2.0](LICENSE).
