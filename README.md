# Cine Exhibitors

For a company that runs theatres: the movies distributors give it, what each show collects, what it owes, and
its bank.

| Folder | What it is |
|---|---|
| [website](website/README.md) | The office website and the server. Pages are in `src/frontend` and `src/app/admin`, the server in `src/backend`. |
| [rep-app](rep-app/README.md) | The phone app theatre representatives send their shows from. It calls the website's `/api/rep` routes. |
| [docs](docs) | The product requirements, and a [guide to every role](docs/Cine-Exhibitors-Every-Role-Step-by-Step.pdf) for showing the platform to someone new. |

```
phone app ──> website/src/app/api/rep ──┐
                                        ├──> website/src/backend ──> PostgreSQL
office pages ──> website/src/app/api ───┘
```

The pages and the server are one Next.js project, so there is one thing to run and one to put online, and
sign-in works without extra setup. The code is still kept apart: see "Where things go" in the
[website's README](website/README.md#where-things-go) before adding anything.

## Run it

1. Website: `cd website`, `npm install`, `npm run dev`, then open http://localhost:3200. The first time, set up its
   database and `.env.local` as its README says. `npm run sample-data` fills it with theatres, movies and shows to try.
2. Phone app: `cd rep-app`, `npm install`, `npx expo start`, then press `w`.
