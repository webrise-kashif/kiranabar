import { Injectable, NotFoundException } from "@nestjs/common";
import type { EmailLogDetail, EmailLogEntry, PaginatedResult } from "@kiranabar/types";
import type { EmailLogQuery } from "@kiranabar/validation";
import type { EmailLog } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { EmailMessage } from "./email.service";

export type EmailStatus = "SENT" | "SAVED" | "FAILED" | "NOT_SENT";

/**
 * A guest's order link carries a one-time access token, which the
 * database otherwise only holds hashed -- so the log never stores it.
 */
const hideTokens = (body: string) => body.replace(/([?&]token=)[^&"'\s<>]+/g, "$1[hidden]");

function toEntry(row: Omit<EmailLog, "html" | "text">): EmailLogEntry {
  return {
    id: row.id,
    to: row.to,
    subject: row.subject,
    kind: row.kind,
    orderId: row.orderId,
    status: row.status,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The admin's log of every email the store tried to send (see EmailService). */
@Injectable()
export class EmailLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(message: EmailMessage, status: EmailStatus, error?: string): Promise<void> {
    await this.prisma.emailLog.create({
      data: {
        to: message.to,
        subject: message.subject,
        kind: message.kind ?? null,
        orderId: message.orderId ?? null,
        status,
        error: error ?? null,
        html: hideTokens(message.html),
        text: hideTokens(message.text),
      },
    });
  }

  async list(query: EmailLogQuery): Promise<PaginatedResult<EmailLogEntry>> {
    const { page, pageSize, status, orderId } = query;
    const where = { ...(status ? { status } : {}), ...(orderId ? { orderId } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.emailLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        omit: { html: true, text: true },
      }),
      this.prisma.emailLog.count({ where }),
    ]);
    return { items: rows.map(toEntry), total, page, pageSize };
  }

  async get(id: string): Promise<EmailLogDetail> {
    const row = await this.prisma.emailLog.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Email not found");
    return { ...toEntry(row), html: row.html, text: row.text };
  }
}
