# Cine Exhibitors: phone app

Theatre representatives enter each show's canteen sales, parking and other income. It talks to the
website in `../website`, so start that first.

## Try it

1. Start the website (see its README). It runs on port 3200.
2. `npm install`
3. `npx expo start`, then press `w` for the browser. Or scan the code with Expo Go on a phone that's on
   the same Wi-Fi as this PC.
4. Sign in with a phone number the office has added under Team, or with the username and password set there.

The app looks for the website on this PC. To use another address, copy `.env.example`
to `.env` and set it there.

## Make the Android app

1. In `eas.json`, replace `https://SET-THE-EXHIBITORS-WEBSITE-ADDRESS` with the live website's address.
   The number representatives call is set on the website, under Team. To build one in for when none is set,
   add `EXPO_PUBLIC_SUPPORT_PHONE` next to the address.
2. `npx eas-cli@latest init` to make this app its own project. Don't link it to the distribution app's project.
3. `npx eas-cli@latest build --platform android --profile apk`

Updates without reinstalling are off until you run `npx eas-cli@latest update:configure` and build again.

## Check a change

`npx tsc --noEmit` and `npx expo lint`
