# FlowDesk — Stage 1

A configurable business workflow management platform. Stage 1 establishes the full-stack foundation only; the physical ERD, domain models, migrations and seed data come in Stage 2.

## Prerequisites

- Node.js 22 LTS (22.12 or later within major 22), npm, Git
- Docker Engine/Desktop with the Docker Compose v2 plugin, running
- Ports 3000, 5173, and 5432 available on localhost

## Setup (from this directory)

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm install
npm run db:up
npm run db:generate
```

The first installation creates `package-lock.json`. Commit it; subsequent installations and CI should use `npm ci`. Do not commit `.env` files or generated Prisma client code. All Compose credentials are for local development only. If port 5432 is occupied, change the host port in `compose.yaml` and the port in `backend/.env` together.

Run the API and frontend in two separate terminals:

```bash
npm run dev:api
```

```bash
npm run dev:web
```

Open http://localhost:5173. Swagger: http://localhost:3000/api/docs. API: http://localhost:3000/api/health?verbose=true.

## Verification

```bash
npm run lint
npm run build
npm test
npm run test:integration
npx playwright install chromium
npm run test:e2e
```

If Chromium needs system libraries, use `npx playwright install --with-deps chromium`. Playwright starts the app servers itself if they are not running. PostgreSQL must already be running. Integration tests connect to the configured real development database but do not modify any data.

Check invalid input with `curl -i 'http://localhost:3000/api/health?verbose=wrong'` (400). Test failure and recovery by running `docker compose stop postgres`, refreshing the health page (503), and running `npm run db:up` then retrying. Normal shutdown: `npm run db:down` (keeps the database volume). Avoid `docker compose down -v` unless you intend to delete the database.

## Structure

- `backend/src/app.module.ts`: module wiring
- `backend/src/prisma`: reusable database provider
- `backend/src/health`: controller, service and DTOs
- `backend/prisma`: schema and later migrations
- `frontend/src/api`: HTTP client
- `frontend/src/pages`: temporary diagnostic screen
- `e2e`: browser tests
- `.github/workflows/ci.yml`: lint, build and test workflow

The API uses a real `SELECT CURRENT_TIMESTAMP` through Prisma. No fake tables or domain records are created. Nest's default global exception filter provides consistent HTTP errors; a database outage is mapped to HTTP 503. Validation rejects unknown query parameters. CORS is restricted to the configured frontend origin. The local API and database are not exposed to the network. Authentication, CSRF, tenant isolation, and production HTTPS are not implemented yet.

## Verification status

Source authored and statically reviewed. Package installation, generated Prisma code, runtime build, database and browser tests were not run in the authoring sandbox because npm DNS/network and Docker were unavailable. Run all commands locally before marking Stage 1 complete. Direct dependencies are pinned; the transitive dependency lockfile must be generated locally. Run `npm audit` and review findings before production deployment.
