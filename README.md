# OnDuty

AI agent that handles routine work for dev teams. It listens to Slack, GitHub and Jira, and asks a human before any important action.

> Status: early development. The app skeleton, the database and the job queue are in place; the features below are planned.

## Roadmap

- [ ] Signed, deduplicated webhooks with retries (GitHub, Slack)
- [ ] Pull request summaries in Slack
- [ ] Jira issues created from Slack messages
- [ ] Human approval before important actions
- [ ] Cost, duration and status recorded for every run
- [ ] MCP server
- [ ] Evals
- [ ] Dashboard
- [ ] Daily report

## Stack

In use: Node.js, TypeScript, Next.js, Zod, PostgreSQL with pgmq, Drizzle, Docker, Vitest.

Planned: Claude API, MCP SDK.

## Getting started

Requires Node.js 22.13 or newer and Docker.

```bash
npm install
cp .env.example .env.local
npm run db:up
npm run db:migrate
npm run dev
```

Open http://localhost:3000. The health check is at `/api/health`.

PostgreSQL listens on `127.0.0.1:5436`. Its data is kept in a Docker volume, so it survives `npm run db:down`. The credentials in `compose.yaml` and `.env.example` are for local development only.

To run the production image together with the database:

```bash
docker compose --profile app up -d --build --wait
```

## Background jobs

Jobs are stored in PostgreSQL with pgmq and processed by a separate process:

```bash
npm run worker
```

A failed job is retried after 10, 20, 40 and 80 seconds. After the fifth failed attempt it moves to the `jobs_dead` queue together with the error. A job can run more than once if the worker stops halfway, so handlers must be safe to repeat.

## Scripts

| Command               | What it does                                |
| --------------------- | ------------------------------------------- |
| `npm run dev`         | Start the dev server                        |
| `npm run build`       | Production build                            |
| `npm run worker`      | Process background jobs                     |
| `npm run check`       | Formatting, lint, types and unit tests      |
| `npm run format`      | Format all files                            |
| `npm run db:up`       | Start PostgreSQL and wait until it is ready |
| `npm run db:down`     | Stop PostgreSQL and keep its data           |
| `npm run db:generate` | Generate a migration from the schema        |
| `npm run db:migrate`  | Apply migrations                            |
| `npm run test:db`     | Test migrations in a temporary database     |
