import { afterEach, describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { POST as loginHandler } from "./login/route";
import { POST as logoutHandler } from "./logout/route";
import { POST as refreshHandler } from "./refresh/route";

const originalFetch = globalThis.fetch;

function createMockJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  ).toString("base64url");
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${data}.mock-sig`;
}

describe("Auth API Route Handlers", () => {
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("POST /api/auth/login rejects empty credentials with 400", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "", password: "" }),
    });

    const res = await loginHandler(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("Debes ingresar tu usuario y contraseña");
  });

  it("POST /api/auth/login rejects invalid credentials with 401", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: "invalid_grant",
          error_description: "Invalid user credentials",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "hpaucarc",
        password: "wrong-password",
      }),
    });

    const res = await loginHandler(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toBe("Credenciales institucionales incorrectas.");
  });

  it("POST /api/auth/login rejects unauthorized roles (e.g. ALUMNO) with 403", async () => {
    const mockAccessToken = createMockJwt({
      sub: "student-sub",
      preferred_username: "student.user",
      email: "student.user@unmsm.edu.pe",
      roles: ["ALUMNO", "offline_access"],
      resource_access: {
        account: {
          roles: ["manage-account"],
        },
      },
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          access_token: mockAccessToken,
          refresh_token: "mock-refresh",
          token_type: "Bearer",
          expires_in: 300,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "student.user",
        password: "student-password",
      }),
    });

    const res = await loginHandler(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toContain(
      "Su usuario student.user no cuenta con un rol habilitado para el sistema. Si cree que se trata de un error, comuníquese con soporte.",
    );
  });

  it("POST /api/auth/logout sets expired cookie", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
    });

    const res = await logoutHandler(req);
    expect(res.status).toBe(200);
    const cookie = res.cookies.get(SESSION_COOKIE_NAME);
    expect(cookie?.value).toBe("");
    expect(cookie?.maxAge).toBe(0);
  });

  it("POST /api/auth/refresh rejects when no session cookie exists with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/refresh", {
      method: "POST",
    });

    const res = await refreshHandler(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toContain("No hay sesión activa");
  });

  it("POST /api/auth/refresh rejects when session cookie is invalid or tampered with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/auth/refresh", {
      method: "POST",
      headers: {
        Cookie: `${SESSION_COOKIE_NAME}=corrupted-token-payload`,
      },
    });

    const res = await refreshHandler(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error).toContain("Sesión inválida o expirada");
  });
});
