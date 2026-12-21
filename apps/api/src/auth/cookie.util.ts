import type { CookieOptions, Request } from "express";
import type { AppConfigService } from "../config/app-config.service";
import { parseDurationMs } from "./duration.util";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";

/**
 * Which browser app is calling: the Admin Portal sends `X-Client-App:
 * admin`; anything else is the Web Store. Both call the same API, so a
 * browser keeps one set of cookies for both -- each app gets cookies of its
 * own, so signing in or out of one never touches the other. Only which
 * cookie is read changes: a session still has to be valid and every route
 * still checks the user's role, so the header grants nothing.
 */
export type ClientApp = "store" | "admin";
export const CLIENT_APP_HEADER = "x-client-app";

export function clientAppOf(req: Request): ClientApp {
  return req.headers[CLIENT_APP_HEADER] === "admin" ? "admin" : "store";
}

/** The access/refresh cookie names for one app's session. */
export function authCookieNames(app: ClientApp): { access: string; refresh: string } {
  return app === "admin"
    ? { access: `admin_${ACCESS_TOKEN_COOKIE}`, refresh: `admin_${REFRESH_TOKEN_COOKIE}` }
    : { access: ACCESS_TOKEN_COOKIE, refresh: REFRESH_TOKEN_COOKIE };
}

/**
 * Needed on every request, so scoped to the whole API.
 */
export function buildAccessTokenCookieOptions(config: AppConfigService): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: parseDurationMs(config.auth.accessTokenTtl),
  };
}

/**
 * Only ever read by /api/v1/auth/refresh and /api/v1/auth/logout -- scoping
 * the cookie's path away from every other route reduces its exposure (e.g.
 * to an XSS-triggered request against an unrelated endpoint).
 */
export function buildRefreshTokenCookieOptions(config: AppConfigService): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    path: "/api/v1/auth",
    maxAge: parseDurationMs(config.auth.refreshTokenTtl),
  };
}
