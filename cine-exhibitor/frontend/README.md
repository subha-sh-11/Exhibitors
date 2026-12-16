# Cine Exhibitors: website

The office website, and the server the phone app (`rep-app`) talks to. It covers canteen, parking
and other income for each show. There are no ticket prices or ticket submissions.

## Run it on this PC

You need Node 20 or newer and a PostgreSQL database of its own.

1. Make an empty database: `createdb cine_exhibitors`
2. Copy `.env.example` to `.env.local` and fill it in. Nobody can sign in until `ADMIN_PASSWORD` and
   `AUTH_SECRET` are set.
3. `npm install`
4. `npm run dev`, then open http://localhost:3200

## Set it up

1. **Theatres**: add each theatre, its screens, usual prices, parking spaces and show timings.
2. **Representatives**: add each person's phone number and choose their theatres.
3. **Movies**: add the movie with its release date. Set its own prices where they differ from the usual ones.

Representatives can then sign in on the app and enter shows. They arrive under **Canteen & parking**
to approve or send back.

## What a new show's prices start at

The office's price: the movie's own price at that theatre, else its price for every theatre, else the
theatre's usual price. If that movie was charged something newer at that theatre, that's used instead.
The rule is `startingLines` in `src/lib/exhibitor/lines.ts`.

## Before going live

- Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `AUTH_SECRET`.
- Connect an SMS provider in `requestCode` (`src/lib/exhibitor/reps.ts`), then turn `REP_DEV_CODES` off.
- Put the website's address in `rep-app/eas.json`, so the installed app can find it.
