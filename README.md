# Cine Exhibitors

For a company that runs theatres: the movies distributors give it, what each show collects, what it owes, and
what cash each theatre should have left.

| Folder | What it is |
|---|---|
| [website](website/README.md) | The admin website and the server. Pages are in `src/frontend` and `src/app/admin`, the server in `src/backend`. |
| [phone-app](phone-app/README.md) | The phone app managers send their theatres' shows from, and admins approve them on. It calls the website's `/api/app` routes. |
| [docs](docs) | The first product requirements and role guide. They're from before there were only two roles, so parts are out of date. |

```
phone app ──> website/src/app/api/app ──┐
                                        ├──> website/src/backend ──> PostgreSQL
admin pages ──> website/src/app/api ────┘
```

There are two roles:

- **Admin**: the website and the phone app. Does everything: theatres, movies, prices, managers, distributors,
  cash books, approving shows, each day's Excel report, and reports by state, region, theatre or movie.
- **Manager**: the phone app only, for the theatres an admin gives them. After each show they type the tickets sold
  in each seat class, and one total each for canteen, parking and other income, how much of it was paid online, and if the
  show was in 3D. They also enter money that goes out, in the theatre's cash book, and keep each canteen's stock in its canteen book.

The pages and the server are one Next.js project, so there is one thing to run and one to put online, and
sign-in works without extra setup. The code is still kept apart: see "Where things go" in the
[website's README](website/README.md#where-things-go) before adding anything.

## Run it

1. Website: `cd website`, `npm install`, `npm run dev`, then open http://localhost:3200. The first time, set up its
   database and `.env.local` as its README says. `npm run sample-data` fills it with theatres, movies and shows to try.
2. Phone app: `cd phone-app`, `npm install`, `npx expo start`, then press `w`.
