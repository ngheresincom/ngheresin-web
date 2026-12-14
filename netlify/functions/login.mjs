import { json, fail, makeSession, loginWithGoogle, sendLoginCode, checkLoginCode, httpError } from "../lib/dang-ky.mjs";

// Đăng nhập: { google } – vé Google; { email } – gửi mã; { email, code } – kiểm tra mã.
export default async (req) => {
  if (req.method !== "POST") return json({ error: "Dùng POST" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    let email;
    if (body.google) email = await loginWithGoogle(body.google);
    else if (body.email && body.code) email = await checkLoginCode(body.email, body.code);
    else if (body.email) {
      await sendLoginCode(body.email);
      return json({ sent: true });
    } else throw httpError(400, "Thiếu thông tin đăng nhập");
    return json({ email, session: await makeSession(email) });
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: "/api/login" };
