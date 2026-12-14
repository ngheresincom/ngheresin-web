import { json, env, mailEnabled } from "../lib/dang-ky.mjs";

export default async () => json({ googleClientId: env("GOOGLE_CLIENT_ID"), emailLogin: mailEnabled() });

export const config = { path: "/api/config" };
