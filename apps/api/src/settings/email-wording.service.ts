import { Injectable, Logger } from "@nestjs/common";
import type { EmailKind, EmailWording, EmailWordingSetting } from "@kiranabar/types";
import { EMAIL_KINDS } from "@kiranabar/validation";
import { PrismaService } from "../prisma/prisma.service";
import { DEFAULT_EMAIL_WORDING } from "./email-wording";

const pick = ({ subject, heading, message }: EmailWording): EmailWording => ({
  subject,
  heading,
  message,
});

/**
 * The wording of the customer emails: staff's where they've changed it,
 * the defaults otherwise. The emails themselves add the order's details,
 * buttons and the store's contact details around it.
 */
@Injectable()
export class EmailWordingService {
  private readonly logger = new Logger(EmailWordingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<EmailWordingSetting[]> {
    const rows = await this.prisma.emailWording.findMany();
    const changed = new Map(rows.map((row) => [row.kind, pick(row)]));
    return EMAIL_KINDS.map((kind) => {
      const wording = changed.get(kind);
      return { kind, isDefault: !wording, ...(wording ?? DEFAULT_EMAIL_WORDING[kind]) };
    });
  }

  async update(kind: EmailKind, input: EmailWording): Promise<EmailWordingSetting> {
    const wording = pick(input);
    const row = await this.prisma.emailWording.upsert({
      where: { kind },
      create: { kind, ...wording },
      update: wording,
    });
    return { kind, isDefault: false, ...pick(row) };
  }

  async reset(kind: EmailKind): Promise<EmailWordingSetting> {
    await this.prisma.emailWording.deleteMany({ where: { kind } });
    return { kind, isDefault: true, ...DEFAULT_EMAIL_WORDING[kind] };
  }

  /**
   * The wording to send. Never fails: if staff's wording can't be loaded,
   * the default is used, so the customer still gets their email.
   */
  async forKind(kind: EmailKind): Promise<EmailWording> {
    try {
      const row = await this.prisma.emailWording.findUnique({ where: { kind } });
      return row ? pick(row) : DEFAULT_EMAIL_WORDING[kind];
    } catch (error) {
      this.logger.warn(
        `Couldn't load the ${kind} email wording, using the default: ${String(error)}`,
      );
      return DEFAULT_EMAIL_WORDING[kind];
    }
  }
}
