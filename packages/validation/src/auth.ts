import { z } from "zod";
import { paginationQuerySchema } from "./pagination";

/**
 * Shared between the backend's registration/login DTOs and the frontend
 * forms that collect this input -- one source of truth for what a valid
 * email/password looks like.
 */
export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address");

/**
 * Length-only, no forced complexity rules (uppercase/number/symbol) --
 * follows current NIST 800-63B guidance that length matters more than
 * composition rules, which mostly just push users toward predictable
 * substitutions. 128 caps hashing cost on an intentionally long input.
 */
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  // Intentionally not re-validated against passwordSchema's rules here --
  // an existing password that predates a rule change must still be able to
  // log in. Only presence is required.
  password: z.string().min(1, "Password is required"),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** "Forgot password?": where to send the reset link. */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/**
 * Choosing a new password from the emailed link. The new password follows
 * the same rules as registering; the token is the link's (64 hex
 * characters today -- the cap only stops oversized input).
 */
export const resetPasswordSchema = z.object({
  token: z.string().min(1, "This reset link is incomplete").max(200),
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Sent by mobile clients (which have no cookie jar) to identify which refresh token to revoke/rotate. */
export const refreshTokenBodySchema = z.object({
  refreshToken: z.string().min(1).optional(),
});
export type RefreshTokenBody = z.infer<typeof refreshTokenBodySchema>;

export const userRoleSchema = z.enum(["CUSTOMER", "ADMIN", "SUPER_ADMIN"]);

/**
 * The staff's list of accounts: a search (an email, or part of one, or a
 * mobile number the account has ordered with -- the API decides how to
 * match) and a role. A blank search is no search.
 */
export const listUsersQuerySchema = paginationQuerySchema.extend({
  search: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || undefined)
    .optional(),
  role: userRoleSchema.optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const changeUserRoleSchema = z.object({
  role: userRoleSchema,
});
export type ChangeUserRoleInput = z.infer<typeof changeUserRoleSchema>;
