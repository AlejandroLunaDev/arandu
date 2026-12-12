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

| Parte | Produção (`main`) | Desenvolvimento (`dev`) |
|---|---|---|
| `apps/web` (Vercel) | [aranduvocacional.com](https://aranduvocacional.com) | prévias |
| `apps/api` (Render) | `arandu-api-prod` | `arandu-api` |
| Banco (Supabase) | `npx supabase db push` antes de mergear uma migration | |

## Quem fez

[Alejandro Luna](https://alejandrolunadev.site/es).

## Licença

[Apache 2.0](LICENSE).
