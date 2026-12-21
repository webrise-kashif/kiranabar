import { createHash, randomBytes } from "node:crypto";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { AppConfigService } from "../config/app-config.service";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";
import { StoreContactService } from "../settings/store-contact.service";
import { PasswordService } from "./password.service";
import { passwordResetEmail } from "./password-reset-email";
import { RefreshTokenService } from "./refresh-token.service";

/** How long an emailed link works. */
const LINK_LIFETIME_MS = 60 * 60_000;
/** The least time between two emails to the same account. */
const RESEND_WAIT_MS = 2 * 60_000;

const INVALID_LINK = "This reset link has expired or was already used. Ask for a new one.";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * "Forgot password?": emails a one-hour, single-use link, and sets the new
 * password from it. Like refresh tokens, only a hash of the link's token is
 * stored. Asking never says whether an account exists. See
 * docs/authentication.md's "Password reset".
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly email: EmailService,
    private readonly storeContact: StoreContactService,
    private readonly config: AppConfigService,
  ) {}

  /**
   * Sends a link to the account with this email, if there is one and none
   * was sent in the last few minutes (so the form can't flood an inbox).
   * Never fails for the caller: an email that couldn't be sent is in the
   * admin's email log.
   */
  async request(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, role: true },
    });
    if (!user) return;

    const recent = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, createdAt: { gte: new Date(Date.now() - RESEND_WAIT_MS) } },
      select: { id: true },
    });
    if (recent) return;

    const token = randomBytes(32).toString("hex");
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hash(token),
        expiresAt: new Date(Date.now() + LINK_LIFETIME_MS),
      },
    });

    // Staff choose their new password in the admin; customers in the store.
    const staff = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
    const base = staff ? this.config.adminUrl : this.config.storeUrl;
    try {
      await this.email.send(
        passwordResetEmail({
          to: user.email,
          resetUrl: `${base}/reset-password?token=${token}`,
          storeUrl: this.config.storeUrl,
          contact: await this.storeContact.get(),
        }),
      );
    } catch (error) {
      this.logger.warn(`Couldn't send the password reset email: ${String(error)}`);
    }
  }

  /**
   * Sets the account's new password from a link, once. Using a link closes
   * every other open link the account has and signs it out everywhere.
   */
  async reset(token: string, password: string): Promise<void> {
    const link = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hash(token) },
    });
    if (!link || link.usedAt || link.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(INVALID_LINK);
    }

    const passwordHash = await this.passwords.hash(password);

    // The check above read a snapshot; two uses of the same link both pass
    // it. The conditional claim decides the winner (see RefreshTokenService's
    // rotate): the loser waits on the row lock, then matches nothing.
    const changed = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: link.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return false;

      await tx.user.update({ where: { id: link.userId }, data: { passwordHash } });
      await tx.passwordResetToken.updateMany({
        where: { userId: link.userId, usedAt: null },
        data: { usedAt: now },
      });
      return true;
    });
    if (!changed) throw new BadRequestException(INVALID_LINK);

    // Whoever knew the old password is signed out too.
    await this.refreshTokens.revokeAllForUser(link.userId);
  }
}
