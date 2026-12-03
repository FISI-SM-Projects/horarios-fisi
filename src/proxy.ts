import {
  type NextFetchEvent,
  type NextRequest,
  NextResponse,
} from "next/server";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  unsealSession,
} from "@/lib/auth/session";

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/opengraph-image")
  );
}

export default async function proxy(
  request: NextRequest,
  _event: NextFetchEvent,
) {
  const { pathname } = request.nextUrl;

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await unsealSession(sessionCookie) : null;
  const isExpired = session
    ? session.expiresAt < Math.floor(Date.now() / 1000)
    : false;

  // Authenticated user with non-expired access token trying to access /sign-in
  // should be redirected to their role portal. If expired, clear the cookie and
  // allow /sign-in to avoid a redirect loop when refresh fails.
  if (pathname.startsWith("/sign-in")) {
    if (session && !isExpired) {
      const destination =
        session.user.role === "admin" || session.user.role === "direccion"
          ? "/direction"
          : "/teacher";
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = destination;
      return NextResponse.redirect(redirectUrl);
    }

    const response = NextResponse.next();
    if (sessionCookie) {
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        ...getSessionCookieOptions(),
        maxAge: 0,
      });
    }
    return response;
  }

  // Public routes allowed without authentication
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Protected route accessed without valid session -> redirect to /sign-in
  if (!session) {
    const signInUrl = request.nextUrl.clone();
    signInUrl.pathname = "/sign-in";
    const response = NextResponse.redirect(signInUrl);
    if (sessionCookie) {
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        ...getSessionCookieOptions(),
        maxAge: 0,
      });
    }
    return response;
  }

  if (
    session.user.role === "direccion" &&
    (pathname === "/teacher" || pathname.startsWith("/teacher/"))
  ) {
    const directionUrl = request.nextUrl.clone();
    directionUrl.pathname = "/direction";
    return NextResponse.redirect(directionUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
