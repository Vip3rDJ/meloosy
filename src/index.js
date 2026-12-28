const encoder = new TextEncoder();
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const CODE_MINUTES = 10;

function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...extraHeaders } });
}
function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
function toHex(bytes) { return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
function fromBytes(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
async function sha256(value) { return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(value))); }
async function derivePassword(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g).map((x) => parseInt(x, 16)));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const entry = raw.split(";").map((x) => x.trim()).find((x) => x.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}
function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `meloosy_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;
}
function validEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254; }
function isAdult(dateString) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString || "")) return false;
  const date = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateString) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - date.getUTCFullYear();
  const beforeBirthday = today.getUTCMonth() < date.getUTCMonth() || (today.getUTCMonth() === date.getUTCMonth() && today.getUTCDate() < date.getUTCDate());
  if (beforeBirthday) age--;
  return age >= 18;
}
async function readJson(request) {
  if (!(request.headers.get("content-type") || "").includes("application/json")) return null;
  try { return await request.json(); } catch { return null; }
}
async function getUser(request, env) {
  const token = cookieValue(request, "meloosy_session");
  if (!token) return null;
  const tokenHash = await sha256(token);
  return env.DB.prepare(`SELECT u.id, u.email, u.email_verified_at, p.alias, p.birth_year, p.connection_intent
    FROM sessions s JOIN auth_users u ON u.id = s.user_id
    LEFT JOIN profiles p ON p.id = u.id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.email_verified_at IS NOT NULL`).bind(tokenHash, new Date().toISOString()).first();
}
async function createSession(userId, env) {
  const token = fromBytes(randomBytes(32));
  const tokenHash = await sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), userId, tokenHash, expiresAt).run();
  return token;
}
async function sendVerificationEmail(email, code, env) {
  if (!env.RESEND_API_KEY) throw new Error("email_not_configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Meloosy <onboarding@resend.dev>",
      to: [email],
      subject: "Tu código de verificación de Meloosy",
      text: `Tu código de verificación de Meloosy es: ${code}. Caduca en ${CODE_MINUTES} minutos. Si no has solicitado esta cuenta, ignora este correo.`
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`resend_error_${response.status}: ${detail.slice(0, 300)}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ ok: true, app: "Meloosy", backend: "connected", database: "connected", stage: "auth_foundation" });
      } catch { return json({ ok: false, app: "Meloosy", backend: "connected", database: "error" }, 503); }
    }

    if (url.pathname === "/api/auth/register" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return json({ error: "Solicitud no válida." }, 400);
      const email = String(body.email || "").trim().toLowerCase();
      const alias = String(body.alias || "").trim();
      const password = String(body.password || "");
      const birthDate = String(body.birthDate || "");
      if (!validEmail(email)) return json({ error: "Introduce un correo electrónico válido." }, 400);
      if (!/^[\p{L}\p{N}_. -]{2,24}$/u.test(alias)) return json({ error: "El alias debe tener entre 2 y 24 caracteres." }, 400);
      if (password.length < 10 || password.length > 128) return json({ error: "La contraseña debe tener entre 10 y 128 caracteres." }, 400);
      if (!isAdult(birthDate)) return json({ error: "Meloosy es para mayores de 18 años. Comprueba tu fecha de nacimiento." }, 400);
      const existing = await env.DB.prepare("SELECT id, email_verified_at FROM auth_users WHERE email = ?").bind(email).first();
      if (existing?.email_verified_at) return json({ error: "Este correo ya tiene una cuenta. Inicia sesión." }, 409);
      const userId = existing?.id || crypto.randomUUID();
      const salt = toHex(randomBytes(16));
      const passwordHash = await derivePassword(password, salt);
      const birthYear = Number(birthDate.slice(0, 4));
      try {
        if (existing) {
          await env.DB.prepare("UPDATE auth_users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(passwordHash, salt, userId).run();
          await env.DB.prepare("UPDATE profiles SET alias = ?, birth_year = ? WHERE id = ?").bind(alias, birthYear, userId).run();
        } else {
          await env.DB.batch([
            env.DB.prepare("INSERT INTO auth_users (id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)").bind(userId, email, passwordHash, salt),
            env.DB.prepare("INSERT INTO profiles (id, alias, birth_year) VALUES (?, ?, ?)").bind(userId, alias, birthYear)
          ]);
        }
      } catch (error) {
        if (String(error).includes("idx_profiles_alias_nocase")) return json({ error: "Ese alias ya está en uso. Prueba otro." }, 409);
        return json({ error: "No se ha podido crear la cuenta. Comprueba los datos e inténtalo de nuevo." }, 500);
      }
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
      const codeHash = await sha256(`${userId}:${code}`);
      const expiresAt = new Date(Date.now() + CODE_MINUTES * 60 * 1000).toISOString();
      await env.DB.prepare("DELETE FROM email_verification_codes WHERE user_id = ?").bind(userId).run();
      await env.DB.prepare("INSERT INTO email_verification_codes (id, user_id, code_hash, expires_at) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), userId, codeHash, expiresAt).run();
      try { await sendVerificationEmail(email, code, env); }
      catch (error) {
        console.error("Verification email failed", error.message);
        return json({ error: "La cuenta se ha guardado, pero no se ha podido enviar el correo. Revisa la configuración de Resend y vuelve a intentarlo." }, 502);
      }
      return json({ ok: true, message: "Te hemos enviado un código de verificación." }, 201);
    }

    if (url.pathname === "/api/auth/verify" && request.method === "POST") {
      const body = await readJson(request);
      const email = String(body?.email || "").trim().toLowerCase();
      const code = String(body?.code || "").trim();
      if (!validEmail(email) || !/^\d{6}$/.test(code)) return json({ error: "Introduce el correo y el código de seis cifras." }, 400);
      const user = await env.DB.prepare("SELECT id FROM auth_users WHERE email = ?").bind(email).first();
      if (!user) return json({ error: "Código no válido o caducado." }, 400);
      const record = await env.DB.prepare("SELECT id, code_hash, expires_at, attempts FROM email_verification_codes WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
      if (!record || record.attempts >= 5 || record.expires_at <= new Date().toISOString() || record.code_hash !== await sha256(`${user.id}:${code}`)) {
        if (record && record.attempts < 5) await env.DB.prepare("UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = ?").bind(record.id).run();
        return json({ error: "Código no válido o caducado." }, 400);
      }
      await env.DB.batch([
        env.DB.prepare("UPDATE auth_users SET email_verified_at = ? WHERE id = ?").bind(new Date().toISOString(), user.id),
        env.DB.prepare("DELETE FROM email_verification_codes WHERE user_id = ?").bind(user.id)
      ]);
      const token = await createSession(user.id, env);
      return json({ ok: true, message: "Correo verificado. ¡Bienvenido a Meloosy!" }, 200, { "Set-Cookie": sessionCookie(token) });
    }

    if (url.pathname === "/api/auth/login" && request.method === "POST") {
      const body = await readJson(request);
      const email = String(body?.email || "").trim().toLowerCase();
      const password = String(body?.password || "");
      if (!validEmail(email) || !password) return json({ error: "Introduce tu correo y contraseña." }, 400);
      const user = await env.DB.prepare("SELECT id, password_hash, password_salt, email_verified_at FROM auth_users WHERE email = ?").bind(email).first();
      if (!user || await derivePassword(password, user.password_salt) !== user.password_hash) return json({ error: "Correo o contraseña incorrectos." }, 401);
      if (!user.email_verified_at) return json({ error: "Debes verificar tu correo antes de iniciar sesión." }, 403);
      const token = await createSession(user.id, env);
      return json({ ok: true, message: "Sesión iniciada." }, 200, { "Set-Cookie": sessionCookie(token) });
    }

    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      const token = cookieValue(request, "meloosy_session");
      if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
      return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
    }

    if (url.pathname === "/api/auth/me" && request.method === "GET") {
      const user = await getUser(request, env);
      return user ? json({ authenticated: true, user }) : json({ authenticated: false });
    }

    return env.ASSETS.fetch(request);
  }
};
