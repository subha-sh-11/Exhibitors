# Cine Exhibitors: website

The office website, and the server the phone app (`rep-app`) talks to. It covers:

- **Distributors and bookings**: who supplies each movie, which theatres it plays at, on what terms, the
  film hire that comes to, and what's been paid.
- **Shows**: each show's tickets, canteen, parking and other income, sent from the app as soon as it ends.
- **Bank**: accounts and cash in hand, with each day's opening and closing balance.

## Run it on this PC

You need Node 20 or newer (22.18 for `npm test` and the sample data) and a PostgreSQL database of its own.

1. Make an empty database: `createdb cine_exhibitors`
2. Copy `.env.example` to `.env.local` and fill it in. Nobody can sign in until `ADMIN_PASSWORD` and
   `AUTH_SECRET` are set.
3. `npm install`
4. For the sample data: `npm run sample-data`
5. `npm run dev`, then open http://localhost:3200

### The sample data

Everyone who loads it gets the same 4 theatres, 6 movies, 4 distributors, 9 bookings, 300 shows, bank accounts and
payments. 13 shows are waiting for approval and 1 is sent back, so each role has something to do.

| Sign in on | Usernames | Password |
|---|---|---|
| Website | `admin`, `manager`, `accountant`, `viewer` | Your own `ADMIN_PASSWORD` |
| Phone app, with "Use a password" | `representative`, `representative2`, `representative3` | Your own `ADMIN_PASSWORD` |

- The shows are from 4 to 16 December 2026. If a page looks empty, choose those dates.
- It only fills an empty database. `npm run sample-data -- --reset` **deletes everything in the database** and loads it
  again. It only works on a database on your own computer.
- It's for trying things out. Don't load it into the database the business uses.

## Where things go

| Folder | What's in it | May use |
|---|---|---|
| `src/app` | The addresses: office pages in `admin/`, the API in `api/`. Routes are a few lines that check the right and call the backend. | Everything |
| `src/backend` | Everything that runs on the server: the database, signing in, and one file for each subject. | `shared` |
| `src/frontend` | The parts pages are made of, in a folder for each subject. `common/` has the ones used everywhere. | `shared`, and types from `backend` |
| `src/shared` | Rules both sides follow, such as GST, film hire and roles, with their tests. | Nothing else |

The sample data and the script that loads it are in `sample-data`.

`npm run lint` refuses an import that breaks the last column. A page never calls the backend itself: it loads
from the API with `useApi` and saves with `api`, as the phone app does with its own routes.

Inside `src/backend`:

- `core/`: the database (`db.ts`), every table (`tables.ts`), reading what was sent (`input.ts`), and `Problem`, an
  error whose message the person sees.
- `access/`: sign-ins, passwords and who is signed in.
- `http.ts`: what every route uses: `answer`, `readBody`, `requireRight`.
- `shows/`: `rep.ts` for the phone app, `office.ts` for the website, `common.ts` for both.

### Add something new

To add expenses, for example:

1. Table: add it to `src/backend/core/tables.ts`. A new column on an old table is an `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
2. Rules: put any sums the page also shows in `src/shared/expenses.ts`, with a test beside it.
3. Server: `src/backend/expenses.ts` reads and saves them.
4. Route: `src/app/api/expenses/route.ts` asks for a right with `requireRight`, then calls the backend.
5. Page: `src/app/admin/(money)/expenses/page.tsx`, with its forms and tables in `src/frontend/expenses/`. The folder in
   brackets decides who can open it and isn't part of the address.
6. Menu: add it to `src/frontend/common/Sidebar.tsx`.
7. `npm run check` runs the type check, lint and tests.

The Shows page is in `admin/canteen-parking`, its address from before tickets were added.

## Set it up

1. **Theatres**: add each theatre, its screens, usual prices (seat classes too), parking spaces and show timings.
2. **Team**: add a representative for each theatre, with the phone number they'll sign in with. Add the number they
   call for help too.
3. **Movies**: add the movie with its release date. Set its own prices where they differ from the usual ones.
4. **Distributors**: add who supplies the movie.
5. **Bookings**: choose the distributor, movie, theatres, dates and terms.
6. **Bank**: add each account with its opening balance, and link the theatres whose collections go into it.

Representatives can then sign in on the app and enter shows. They arrive under **Shows** to
approve or send back, and the open page picks up new ones every minute.

A movie with no booking can be entered at every theatre. Once it has one, representatives can enter it
only at its booked theatres, on the booked days.

## Who does what

| Role | Signs in on | Does |
|---|---|---|
| Admin | Website | Everything, and adds office people. The owner's own sign-in is in `.env.local`. |
| Manager | Website | Theatres, movies, representatives, distributors and bookings. Approves shows or sends them back. |
| Accountant | Website | Pays distributors, enters DCR figures, keeps the bank. Sees bookings but can't change them. |
| View only | Website | Sees the dashboard, shows and movies. |
| Representative | Phone app | Sends each show from their own theatres. |

A show goes from the representative to whoever approves it, and back with a note if something's wrong. The note
is at the top of the representative's Today screen, whichever day the show was. On the website, the dashboard
lists what's waiting for the person signed in.

The roles and their rights are in `src/shared/roles.ts`. Each route asks for a right with `requireRight`, and the
menu, the buttons and the table on the Team page come from the same list. A changed role or a removed person
counts from their next click, and a new password signs them out.

## Tickets

Ticket prices include GST. A ticket of up to ₹100 before GST (₹105 with it) carries 5%, and a dearer one
18%. The rule is `ticketGstRate` in `src/shared/lines.ts`.

A booking's collection for a day is what its shows' tickets add up to, approved or not, so film hire
moves as soon as a show is sent. If the theatre's DCR differs, the admin or accountant can type that day's figure on the
booking, which is used instead.

## How film hire is worked out

Nett is the gross less the GST in it. Weeks run from the booking's first day.

| Deal | The distributor gets |
|---|---|
| Share of nett | Each week's percentage of the nett. The last one carries on for later weeks. |
| ...with a minimum guarantee | The guarantee from the first day, then only the share above it. |
| Theatre rent | The nett less the rent for the days with a collection. A week's rent is split over 7 days. |
| Fixed hire | One amount for the run. |

GST on the hire is added at the booking's own rate. A payment and the TDS on it both reduce the balance.
Changing a booking's terms works its hire out again from the first day. Payments are cancelled, not
deleted, and every change is listed on the distributor's page. View-only people and representatives don't see any of this.

The rules are in `src/shared/deals.ts`. `npm test` checks them.

## How the bank balances work

Only the opening balance is stored. Every other balance is that plus the money in and out since, so a
corrected show or a cancelled payment puts every later balance right. A day opens with what the day before
closed at. Four things move an account:

- **Shows** at the theatres linked to it: everything the show collected, on the show's day.
- **Distributor payments** recorded with that account. TDS isn't included, since it isn't paid to them.
- **Transfers** between two accounts, such as banking cash.
- **Money in or out** typed on the account's page, such as a salary or a bank charge.

## What a new show's prices start at

The office's price: the movie's own price at that theatre, else its price for every theatre, else the
theatre's usual price. If that movie was charged something newer at that theatre, that's used instead.
The rule is `startingLines` in `src/shared/lines.ts`.

## Before going live

- Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `AUTH_SECRET`.
- On Vercel, set the project's root directory to `website`.
- Connect an SMS provider in `requestCode` (`src/backend/reps.ts`), then turn `REP_DEV_CODES` off.
- Put the website's address in `rep-app/eas.json`, so the installed app can find it.
