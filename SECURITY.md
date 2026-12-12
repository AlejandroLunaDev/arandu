# Security

## Reporting a vulnerability

Please do not put the details of a vulnerability in a public issue. Open an issue titled "Security contact", with no
details, and the maintainer ([AlejandroLunaDev](https://github.com/AlejandroLunaDev)) will answer with a private
channel. Expect a first reply within a few days.

## How the project keeps secrets out

- No `.env` file is committed: `.gitignore` ignores `.env*`, and only the `.env.example` files, with empty values, are
  in the repository.
- The values in tests are fake on purpose (`dummy`, `'j'.repeat(32)`, `127.0.0.1:1`): they exist only to satisfy the
  environment's validation, and nothing in a test reaches a real database, Supabase or OpenRouter.
- The API validates its environment with zod when it starts (`apps/api/src/core/config/env.ts`) and refuses to start
  when a required variable is missing or too short: secrets need at least 32 characters.

## How the code is defended

- The browser never holds an API credential: the web's server keeps the session in a sealed, `httpOnly` cookie and
  calls the API with a shared server secret (ADR-0005). The API is the only door to the database (ADR-0003).
- Every request body is validated, and JSON bodies over 20 kb are refused. Error responses never carry a stack trace.
- Web and API send `X-Content-Type-Options: nosniff`, `X-Frame-Options` and a `Referrer-Policy`; the API hides
  `X-Powered-By`.

## Automated checks

On every push and pull request to `main` and `dev`, GitHub Actions runs:

- `ci.yml`: typecheck, lint, unit and end-to-end tests, build, and `npm audit` of the production dependencies, which
  fails on a high or critical vulnerability;
- `codeql.yml`: CodeQL's `security-extended` queries over TypeScript and Python, also weekly.

Dependabot opens weekly update pull requests for npm, pip and GitHub Actions.
