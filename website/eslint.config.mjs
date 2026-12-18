import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

// Which folder may use which. The README's "Where things go" says why.
const FROM = { app: "**/app/**", backend: "**/backend/**", frontend: "**/frontend/**" };
const never = (folder, message) => ({ group: [FROM[folder]], message });
const typesOnly = (folder, message) => ({ ...never(folder, message), allowTypeImports: true });
const folder = (files, patterns, paths = []) => ({
  files,
  rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns, paths }] },
});

const folders = [
  folder(
    ["src/shared/**"],
    ["app", "backend", "frontend"].map((f) => never(f, "Shared rules run everywhere, so they can't use the other folders.")),
    ["pg", "crypto", "react", "next"].map((name) => ({ name, message: "Shared rules run everywhere, so they use no packages." }))
  ),
  folder(["src/backend/**"], [
    never("app", "The backend doesn't know about pages or routes."),
    never("frontend", "The backend doesn't use screen code. A rule both need goes in src/shared."),
  ]),
  folder(["src/frontend/**"], [
    never("app", "Pages use the frontend, not the other way round."),
    typesOnly("backend", "Screens get data through the API (useApi). Only types may come from the backend."),
  ]),
  folder(["src/app/**/page.tsx"], [
    typesOnly("backend", "Pages get data through the API (useApi). Only types may come from the backend."),
  ]),
  folder(["src/app/api/**"], [
    never("frontend", "Routes don't use screen code."),
    { group: ["**/backend/core/db", "**/backend/core/pool"], message: "Routes don't touch the database. Put that in src/backend." },
  ]),
];

const eslintConfig = [
  // Include next/typescript so the @typescript-eslint/* rules are defined —
  // otherwise the inline `eslint-disable @typescript-eslint/no-explicit-any`
  // comments error with "Definition for rule ... was not found" and fail builds.
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "react/no-unescaped-entities": "off",
    },
  },
  ...folders,
];

export default eslintConfig;
