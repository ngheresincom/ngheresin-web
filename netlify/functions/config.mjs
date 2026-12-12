import { json, env } from "../lib/course.mjs";

export default async () => json({ googleClientId: env("GOOGLE_CLIENT_ID") });

export const config = { path: "/api/config" };
