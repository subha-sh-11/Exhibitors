# Cine Exhibitors: phone app

Managers enter each show at their theatres: the tickets sold, and one total each for canteen, parking and other
income. They also keep their theatres' cash books, by adding the money that goes out. Admins can do the same at every theatre, and approve shows or send them back. It talks to the website in
`../website`, so start that first.

## Try it

1. Start the website (see its README). It runs on port 3200.
2. `npm install`
3. `npx expo start`, then press `w` for the browser. Or scan the code with Expo Go on a phone that's on
   the same Wi-Fi as this PC.
4. Sign in as a manager with the username and password an admin set on the website's Managers page, or with the phone
   number they added there. An admin uses the same sign-in as on the website.

The app looks for the website on this PC. To use another address, copy `.env.example`
to `.env` and set it there.

## Make the Android app

1. `eas.json` has the live website's address, `https://d1l6juniwwhnc1.cloudfront.net`. Change it there if the website moves.
   The number managers call for help is set on the website, on the Managers page. To build one in for when none is set,
   add `EXPO_PUBLIC_SUPPORT_PHONE` next to the address.
2. `npx eas-cli@latest init` to make this app its own project. Don't link it to the distribution app's project.
3. `npx eas-cli@latest build --platform android --profile apk`

Updates without reinstalling are off until you run `npx eas-cli@latest update:configure` and build again.

## Check a change

`npx tsc --noEmit` and `npx expo lint`
