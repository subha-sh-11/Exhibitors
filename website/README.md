# Cine Exhibitors: website

The admin website, and the server the phone app (`phone-app`) talks to. It covers:

- **Distributors**: who supplies the movies, with their contact details. Bookings, film hire and payments
  to distributors are switched off for now, until it's clear how the exhibitors handle them.
- **Shows**: each show's tickets, canteen, parking and other income, sent from the app as soon as it ends.
- **Daily report**: an Excel file for each day, with a row for every show at every theatre.
- **Reports**: what the shows collected between any two dates, by state, region, theatre or movie.
- **Cash book**: one for each theatre, with the cash that came in, the money that went out, and what should be left.

## Run it on this PC

You need Node 20 or newer (22.18 for `npm test` and the sample data) and a PostgreSQL database of its own.

1. Make an empty database: `createdb cine_exhibitors`
2. Copy `.env.example` to `.env.local` and fill it in. Nobody can sign in until `ADMIN_PASSWORD` and
   `AUTH_SECRET` are set.
3. `npm install`
4. For the sample data: `npm run sample-data`
5. `npm run dev`, then open http://localhost:3200

### The sample data

Everyone who loads it gets the same 7 theatres across the four regions, 7 movies, 6 distributors,
668 shows, and each theatre's cash book. 41 shows are waiting for approval and 1 is sent back, so both roles have something to do.

| Role | Sign in on | Username | Password |
|---|---|---|---|
| Admin | Website and phone app | `admin` | Your own `ADMIN_PASSWORD` |
| Manager | Phone app | `manager`, and `manager2` to `manager6` | Your own `ADMIN_PASSWORD` |
| Manager | Phone app, with "Use my phone number" | `9000000001` | With `APP_DEV_CODES=true`, the app shows a code |

- The shows are from 4 December 2026 to the morning of 21 December 2026. If a page looks empty, choose those dates.
- It only fills an empty database. `npm run sample-data -- --reset` **deletes everything in the database** and loads it
  again. It only works on a database on your own computer.
- It's for trying things out. Don't load it into the database the business uses.

### Adding the theatres from the centres list

On the Theatres page, **Import from Excel** reads the newest sheet of the centres list, says what it would add, and
adds it when you press Add. From the command line, `npm run import-theatres -- "<the .xls file>" --check` does the
same check, and without `--check` it adds them. A theatre already there, by name and centre, is left as it is, so
importing again is safe.

- The file doesn't say which region its theatres are in, so choose it when importing, or give `--region "Kurnool"`.
- Each theatre gets its screens, seats, classes and ticket rates. The file's first list is multiplexes, even one with a
  single screen so far; the second is single screens.
- The file has rates but no class names, so they're named highest first: Recliner, Premium, Classic, Economy and
  Budget at a multiplex, and Balcony, First class, Second class and Third class at a single screen.
- `--sheet "<name>"` reads another sheet. The list starts in Hyderabad until a `DIST :` row; `--first-district` changes that.
- It lists the theatres that are in the file twice and rows it left out, such as a "MORNING SHOWS" price.
- The spreadsheet stays on your computer: `.xls` and `.xlsx` files are kept out of git.

## Where things go

| Folder | What's in it | May use |
|---|---|---|
| `src/app` | The addresses: the pages in `admin/`, the API in `api/`. Routes are a few lines that check the right and call the backend. | Everything |
| `src/backend` | Everything that runs on the server: the database, signing in, and one file for each subject. | `shared` |
| `src/frontend` | The parts pages are made of, in a folder for each subject. `common/` has the ones used everywhere. | `shared`, and types from `backend` |
| `src/shared` | Rules both sides follow, such as GST, the cash book and roles, with their tests. | Nothing else |

The sample data and the script that loads it are in `sample-data`.

`npm run lint` refuses an import that breaks the last column. A page never calls the backend itself: it loads
from the API with `useApi` and saves with `api`, as the phone app does with its own routes.

Inside `src/backend`:

- `core/`: the database (`db.ts`), every table (`tables.ts`), reading what was sent (`input.ts`), and `Problem`, an
  error whose message the person sees.
- `access/`: sign-ins, passwords and who is signed in.
- `http.ts`: what every route uses: `answer`, `readBody`, `requireAdmin`.
- `shows/`: `phone.ts` for the phone app, `office.ts` for the website, `save.ts` and `common.ts` for both.

### Add something new

To add expenses, for example:

1. Table: add it to `src/backend/core/tables.ts`. A new column on an old table is an `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
2. Rules: put any sums the page also shows in `src/shared/expenses.ts`, with a test beside it.
3. Server: `src/backend/expenses.ts` reads and saves them.
4. Route: `src/app/api/expenses/route.ts` starts with `requireAdmin`, then calls the backend.
5. Page: `src/app/admin/expenses/page.tsx`, with its forms and tables in `src/frontend/expenses/`.
6. Menu: add it to `src/frontend/common/Sidebar.tsx`.
7. `npm run check` runs the type check, lint and tests.

The Shows page is in `admin/canteen-parking`, its address from before tickets were added.

## Set it up

1. **Theatres**: add each theatre, its screens, seat classes with their usual ticket prices, and show timings.
2. **Managers**: add each manager with a username and password, or the mobile number they'll sign in with, and
   give them their theatres. Add the number they call for help on the same page.
3. **Movies**: add the movie with its release date. Set its own ticket prices where they differ from the usual ones.
4. **Distributors**: add who supplies the movies.

Managers can then sign in on the app and enter shows. They arrive under **Shows**, theatre by theatre, to
approve or send back, and the open page picks up new ones every minute.

A running movie can be entered at every theatre from its release date.

## Who does what

| Role | Signs in on | Does |
|---|---|---|
| Admin | Website and phone app | Everything. The owner's own sign-in is in `.env.local`; more admins are added on the Admins page. |
| Manager | Phone app | Sends each show from the theatres an admin gave them: tickets sold, and one total each for canteen, parking and other income, how much was paid online, and the money that went out. |

A theatre can have any number of managers, and a manager any number of theatres.

Every theatre is in one of four regions: Telangana, Andhra Pradesh, Kurnool or Eluru. The list is in
`src/shared/regions.ts`. Admins can look at the theatres, shows and daily report one region at a time.

A manager enters each show on each screen once it has started. Before that, they can only say it won't run.
Every show that has started with nothing entered, from the last 7 days, is at the top of the manager's Today as a card
with **Fill now**, oldest first, and the Today tab shows how many. The card opens the show's form with the movie the
screen played last, which they can change. A past day counts only from the theatre's first entered show, and not once
the day is closed. It's `showsToFill` in `src/backend/shows/phone.ts`.

A show goes from the manager to an admin, who approves it or sends it back with a note. The note is at the top of the
manager's Today screen, whichever day the show was. An admin finds what's waiting on the website's dashboard, and at
the top of Today on the phone. A show an admin enters waits for approval too.

The roles are in `src/shared/roles.ts`. Every route but signing in starts with `requireAdmin`, or with `phoneUser` for
the phone app. A removed person is signed out at their next click, and so is anyone whose password is changed.

Five wrong passwords in a row make an admin or a manager wait 10 minutes, on the website and the phone app. A new password
ends the wait. The owner's own sign-in in `.env.local` has no limit, so nobody can lock them out: give it a long password.

A database from when there were five roles is moved over when the website starts: representatives become managers and
keep their theatres, username and password. The old website manager, accountant and view-only sign-ins are removed.

## Tickets and GST

Every amount entered includes its GST. Half of it is SGST and half CGST.

| Collection | GST |
|---|---|
| Ticket of ₹105 or less, canteen | 5% |
| Ticket above ₹105, any ticket to a 3D show, parking | 18% |
| Maintenance charge, which is part of the ticket price | 18% |

The maintenance charge is ₹5 a ticket unless **Edit theatre** says otherwise. Each show keeps the charge it was
entered with. Other income has no GST worked out. The rules are in `src/shared/gst.ts`.

## The daily report

**Daily report** lists the days, and **Download Excel** makes that day's file from what's been entered so far,
approved or not. It follows the office's own sheet: tickets and value at each rate sold that day, maintenance charge
(mc), basic, GST, sharing, rent, canteen and parking. The SGST and CGST are on the right, then each show's
status. The sums are Excel formulas. The theatres are listed region by region, or choose one region for a file of its own.

- Shows nobody has entered are listed too, and their status says so.
- Rent is the theatre's own from **Edit theatre**. A week's rent is split over 7 days, then over the day's shows.
- Distributor Name, others-1, the sharing columns, Rep Batta and Publicity are left empty to fill in by hand.

The rows are made in `src/backend/daily-report/rows.ts` and the columns in `excel.ts` beside it.

## Reports

**Reports** adds up every show between two dates, one row per state, region, theatre or movie. Filters narrow it to
one state, region, theatre or movie. Opening a row shows what's inside it: a state's regions, a region's theatres, a
theatre's movies, or a movie's theatres. Back returns to the view before.

- Every show entered counts, approved or not, and the page says how many aren't approved yet.
- Telangana is one state. Andhra Pradesh, Kurnool and Eluru are counted in Andhra Pradesh: see `src/shared/regions.ts`.
- **Download Excel** gives a sheet for each view, on the same dates and filters. The totals are formulas.

The sums are in `src/backend/reports/sums.ts`, and the file in `excel.ts` beside it.

## Deleting a theatre or distributor

Delete only marks it, in `removed_at`. It leaves every list and the phone app, and nothing new can be entered
there. Its shows and managers are kept, so past reports don't change and Bring back restores it as it was.
`listTheatres()` leaves deleted ones out; a report on past days asks for `listTheatres({ withDeleted: true })`, and anything
that saves at a theatre starts with `openTheatre()`, which refuses a deleted one.

## How the cash book works

Every theatre has its own cash book. A day opens with the cash the day before closed at. What its shows took in cash is
added, money out is taken away, and the closing is the cash that should be at the theatre.

- **Money in** fills itself from the shows: tickets, canteen, parking and other income, less what was **paid online**. That
  is one number on each show, and it can't be more than the show collected. Shows count as soon as they're sent, approved or not.
- **Money out** has a day, an amount, what it was for and a note. The kinds are in `src/shared/cash.ts` and, for the app, in
  `phone-app/src/api.ts`. A manager enters it for their own theatres, going back 7 days, and an admin for any theatre and day.
  A manager can't change one an admin entered or corrected.
- Nothing is overwritten. Correcting or removing money out marks the old row, and the theatre's page lists it under
  Corrected or removed.

No balance is stored, so correcting a show or money out puts every later day right (`src/backend/cash-book/book.ts`). Admins
have every book on **Cash book**, and can download one as Excel for any dates. Managers have theirs on the app, from the
theatre's page. Paying a distributor from the office doesn't touch it.

A real theatre already has some cash on its first day. An admin types it once as **Starting cash** on the theatre's cash
book, and the first day opens with it. Until then it's ₹0. A database from when there were bank accounts keeps those tables, but
nothing reads them any more.

## The canteen book

Each theatre's canteen stock, item by item, day by day. It's a library of its own: the `exhibitor_canteen_items`,
`exhibitor_canteen_stock` and `exhibitor_canteen_purchases` tables, and `src/backend/canteen`. Nothing about shows, the cash
book or the reports reads them, and the canteen book reads nothing of theirs. The canteen total on each show and the cash
book's "Canteen stock" money out stay as they are.

- **Items** are the theatre's own list: a name, what it's counted in, and what one sells for. A manager adds them, or
  types a new one with a purchase.
- **Purchases** are what the canteen bought: the item, how many, what was paid for them all, and a description such as
  the shop or bill number.
- **Each day**, for each item: the **opening** is the day before's closing, **bought** is what that day's purchases add up
  to, then the manager types what was **sold** and **wasted**. What should be left works itself out. If the manager counts
  something else and types it as the **closing**, the count is kept and the difference shows as missing or extra.

No balance is stored (`src/shared/canteen.ts` works each day out from the first), so correcting an old day or purchase puts
every later day right. Sales are sold × the item's price on the day it was saved. A manager can go back 7 days; an admin any day.

Admins see every canteen on **Canteen**: by theatre, then one theatre by item and day by day, and an Excel file with sheets
by theatre, by item, stock by day, and purchases. Wastage, missing stock and stock left are valued at what each item cost:
all that was paid for it, over how many were bought.

## What a new show's ticket prices are

The movie's own price at that theatre, else its price for every theatre, else the theatre's usual price. Managers
can't change a price; an admin can, for one show, on the website. The rule is `startingTickets` in `src/shared/lines.ts`.

## Before going live

- Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `AUTH_SECRET`.
- On Vercel, set the project's root directory to `website`.
- Connect an SMS provider in `requestCode` (`src/backend/access/phone.ts`), then turn `APP_DEV_CODES` off.
- Put the website's address in `phone-app/eas.json`, so the installed app can find it.
