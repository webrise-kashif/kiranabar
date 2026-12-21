import { describe, expect, it } from "vitest";
import {
  EMAIL_KINDS,
  emailKindSchema,
  emailLogQuerySchema,
  emailWordingSchema,
} from "./email-wording";

const WORDING = {
  subject: "Your order {order} is on its way",
  heading: "On its way, {name}!",
  message: "Keep your phone on.\n\nThe courier may call first.",
};

const errorsFor = (input: unknown) => {
  const result = emailWordingSchema.safeParse(input);
  return result.success ? {} : result.error.flatten().fieldErrors;
};

describe("emailKindSchema", () => {
  it("accepts each customer email the store sends", () => {
    expect(EMAIL_KINDS).toEqual([
      "ORDER_PLACED",
      "ORDER_CONFIRMED",
      "ORDER_SHIPPED",
      "ORDER_DELIVERED",
      "ORDER_CANCELLED",
      "REVIEW_REMINDER",
      "REFUND_SENT",
    ]);
    for (const kind of EMAIL_KINDS) expect(emailKindSchema.parse(kind)).toBe(kind);
  });

  it("rejects anything else", () => {
    expect(emailKindSchema.safeParse("NEW_ORDER_TO_STORE").success).toBe(false);
  });
});

describe("emailWordingSchema", () => {
  it("accepts a subject, heading and message using {order} and {name}", () => {
    expect(emailWordingSchema.parse(WORDING)).toEqual(WORDING);
  });

  it("trims each part", () => {
    expect(
      emailWordingSchema.parse({ subject: "  Hi  ", heading: " Hello ", message: "\n Text \n" }),
    ).toEqual({ subject: "Hi", heading: "Hello", message: "Text" });
  });

  it("requires every part", () => {
    expect(errorsFor({ subject: " ", heading: "", message: "  " })).toEqual({
      subject: ["Enter a subject"],
      heading: ["Enter a heading"],
      message: ["Enter a message"],
    });
  });

  it("keeps the subject and heading to one line (a line break in a subject could forge email headers)", () => {
    expect(errorsFor({ ...WORDING, subject: "Hi\r\nBcc: x@example.com" }).subject).toEqual([
      "Keep it to one line",
    ]);
    expect(errorsFor({ ...WORDING, heading: "Hi\nthere" }).heading).toEqual([
      "Keep it to one line",
    ]);
  });

  it("rejects placeholders other than {order} and {name}, so a typo never reaches a customer", () => {
    expect(errorsFor({ ...WORDING, subject: "Order {ordr}" }).subject).toEqual([
      "Use only {order} and {name}",
    ]);
    expect(errorsFor({ ...WORDING, message: "Hi {customer}" }).message).toEqual([
      "Use only {order} and {name}",
    ]);
  });

  it("limits the length of each part", () => {
    const errors = errorsFor({
      subject: "x".repeat(151),
      heading: "x".repeat(151),
      message: "x".repeat(2001),
    });
    expect(errors.subject).toEqual(["Keep it to 150 characters or fewer"]);
    expect(errors.heading).toEqual(["Keep it to 150 characters or fewer"]);
    expect(errors.message).toEqual(["Keep it to 2000 characters or fewer"]);
  });
});

describe("emailLogQuerySchema", () => {
  it("pages through the log, optionally one result or one order's emails", () => {
    const order = "01938a4b-0000-7000-8000-000000000001";
    expect(emailLogQuerySchema.parse({ status: "FAILED", orderId: order })).toEqual({
      page: 1,
      pageSize: 20,
      status: "FAILED",
      orderId: order,
    });
    expect(emailLogQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it("filters to the emails saved to a file instead of sent", () => {
    expect(emailLogQuerySchema.parse({ status: "SAVED" })).toMatchObject({ status: "SAVED" });
  });

  it("rejects an unknown result and an order id that isn't one", () => {
    expect(emailLogQuerySchema.safeParse({ status: "BOUNCED" }).success).toBe(false);
    expect(emailLogQuerySchema.safeParse({ orderId: "nope" }).success).toBe(false);
  });
});
