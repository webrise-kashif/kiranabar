import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { EmailWordingPage } from "./EmailWordingPage";

const DEFAULTS = [
  ["ORDER_PLACED", "We've received your order {order}", "Thank you for your order, {name}!"],
  ["ORDER_CONFIRMED", "Your order {order} is confirmed", "Your order is confirmed, {name}"],
  ["ORDER_SHIPPED", "Your order {order} is on its way", "Your order is on its way, {name}"],
  ["ORDER_DELIVERED", "Your order {order} has been delivered", "Delivered, {name}"],
  ["ORDER_CANCELLED", "Your order {order} has been cancelled", "Cancelled, {name}"],
  ["REVIEW_REMINDER", "How's your order {order}?", "How's your order?"],
  ["REFUND_SENT", "Your refund for order {order} is on its way", "Refund sent, {name}"],
].map(([kind, subject, heading]) => ({
  kind,
  subject,
  heading,
  message: `The ${kind} message.`,
  isDefault: true,
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/settings/emails"]}>
      <EmailWordingPage />
    </MemoryRouter>,
  );
}

/** One email's card, found by its name. */
const card = async (name: string) => within(await screen.findByRole("region", { name }));

describe("EmailWordingPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists each customer email with its current wording and when it's sent", async () => {
    mockFetchRoutes({ "GET /settings/emails": () => jsonResponse({ data: DEFAULTS }) });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Customer emails" })).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("region")
        .map((region) => within(region).getByRole("heading", { level: 3 }).textContent),
    ).toEqual([
      "Order confirmation",
      "Order confirmed",
      "Order shipped",
      "Order delivered",
      "Order cancelled",
      "Review reminder",
      "Refund sent",
    ]);
    const shipped = await card("Order shipped");
    expect(shipped.getByText("Sent when you mark an order shipped.")).toBeInTheDocument();
    expect(shipped.getByLabelText("Subject")).toHaveValue("Your order {order} is on its way");
    expect(shipped.getByLabelText("Heading")).toHaveValue("Your order is on its way, {name}");
    expect(shipped.getByLabelText("Message")).toHaveValue("The ORDER_SHIPPED message.");
    expect(shipped.getByText("Default")).toBeInTheDocument();
    expect(
      screen.getByText(/\{order\} for the order number and \{name\} for the customer's name/),
    ).toBeInTheDocument();
  });

  it("previews the subject as a customer would see it", async () => {
    mockFetchRoutes({ "GET /settings/emails": () => jsonResponse({ data: DEFAULTS }) });
    renderPage();
    const shipped = await card("Order shipped");

    expect(shipped.getByText("Your order #1A2B3C4D is on its way")).toBeInTheDocument();
    await userEvent.clear(shipped.getByLabelText("Subject"));
    await userEvent.type(shipped.getByLabelText("Subject"), "Hi {{name}");

    expect(shipped.getByText("Hi Ayesha Khan")).toBeInTheDocument();
  });

  it("saves one email's wording", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "GET /settings/emails": () => jsonResponse({ data: DEFAULTS }),
      "PUT /settings/emails/ORDER_SHIPPED": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({
          data: { kind: "ORDER_SHIPPED", isDefault: false, ...(sent as object) },
        });
      },
    });
    renderPage();
    const shipped = await card("Order shipped");

    await userEvent.clear(shipped.getByLabelText("Subject"));
    await userEvent.type(shipped.getByLabelText("Subject"), "On its way: {{order}");
    await userEvent.click(shipped.getByRole("button", { name: "Save" }));

    expect(await shipped.findByRole("status")).toHaveTextContent("Saved.");
    expect(sent).toEqual({
      subject: "On its way: {order}",
      heading: "Your order is on its way, {name}",
      message: "The ORDER_SHIPPED message.",
    });
    expect(shipped.getByText("Customised")).toBeInTheDocument();
  });

  it("explains what's wrong instead of saving wording a customer must never see", async () => {
    mockFetchRoutes({ "GET /settings/emails": () => jsonResponse({ data: DEFAULTS }) });
    renderPage();
    const shipped = await card("Order shipped");

    await userEvent.clear(shipped.getByLabelText("Subject"));
    await userEvent.type(shipped.getByLabelText("Subject"), "Order {{ordr}");
    await userEvent.click(shipped.getByRole("button", { name: "Save" }));

    expect(shipped.getByText("Use only {order} and {name}")).toBeInTheDocument();
    expect(shipped.getByLabelText("Subject")).toHaveAttribute("aria-invalid", "true");
    const methods = vi.mocked(fetch).mock.calls.map(([, init]) => init?.method ?? "GET");
    expect(methods).not.toContain("PUT");
  });

  it("puts a customised email back to the default wording", async () => {
    const customised = DEFAULTS.map((email) =>
      email.kind === "ORDER_SHIPPED"
        ? { ...email, subject: "On its way: {order}", isDefault: false }
        : email,
    );
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    mockFetchRoutes({
      "GET /settings/emails": () => jsonResponse({ data: customised }),
      "DELETE /settings/emails/ORDER_SHIPPED": () => jsonResponse({ data: DEFAULTS[2] }),
    });
    renderPage();
    const shipped = await card("Order shipped");
    expect(shipped.getByText("Customised")).toBeInTheDocument();
    // Only a customised email can be reset.
    expect(
      (await card("Order confirmed")).queryByRole("button", { name: "Reset to default" }),
    ).toBeNull();

    await userEvent.click(shipped.getByRole("button", { name: "Reset to default" }));

    expect(confirm).toHaveBeenCalled();
    expect(await shipped.findByRole("status")).toHaveTextContent("Back to the default wording.");
    expect(shipped.getByLabelText("Subject")).toHaveValue("Your order {order} is on its way");
    expect(shipped.getByText("Default")).toBeInTheDocument();
    expect(shipped.queryByRole("button", { name: "Reset to default" })).toBeNull();
  });
});
