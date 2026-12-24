# OnDuty

AI agent that handles routine work for dev teams. It listens to Slack, GitHub and Jira, and asks a human before any important action.

> Status: early development. The app skeleton is in place; the features below are planned.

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

In use: Node.js, TypeScript, Next.js, Zod, Vitest.

Planned: Claude API, MCP SDK, PostgreSQL with pgmq, Docker.

## Getting started

Requires Node.js 22.13 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The health check is at `/api/health`.

## Scripts

| Command          | What it does                      |
| ---------------- | --------------------------------- |
| `npm run dev`    | Start the dev server              |
| `npm run build`  | Production build                  |
| `npm run check`  | Formatting, lint, types and tests |
| `npm run format` | Format all files                  |
