import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { CheckoutSettingsPage } from "./CheckoutSettingsPage";

const SETTINGS = {
  shippingFee: "250.00",
  freeShippingThreshold: "5000.00",
  cashOnDeliveryLimit: null,
  autoConfirmTrusted: true,
};

describe("CheckoutSettingsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the current delivery and cash-on-delivery settings", async () => {
    mockFetchRoutes({ "GET /settings/checkout": () => jsonResponse({ data: SETTINGS }) });

    render(<CheckoutSettingsPage />);

    expect(await screen.findByLabelText(/^Delivery fee/)).toHaveValue("250.00");
    expect(screen.getByLabelText("Free delivery from")).toHaveValue("5000.00");
    expect(screen.getByLabelText("Cash-on-delivery limit")).toHaveValue("");
  });

  it("saves the settings, blank meaning switched off", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "GET /settings/checkout": () => jsonResponse({ data: SETTINGS }),
      "PUT /settings/checkout": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({
          data: {
            shippingFee: "200.00",
            freeShippingThreshold: null,
            cashOnDeliveryLimit: "30000.00",
            autoConfirmTrusted: true,
          },
        });
      },
    });
    render(<CheckoutSettingsPage />);
    const user = userEvent.setup();

    const fee = await screen.findByLabelText(/^Delivery fee/);
    await user.clear(fee);
    await user.type(fee, "200");
    await user.clear(screen.getByLabelText("Free delivery from"));
    await user.type(screen.getByLabelText("Cash-on-delivery limit"), "30000");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    expect(sent).toEqual({
      shippingFee: "200",
      freeShippingThreshold: null,
      cashOnDeliveryLimit: "30000",
      autoConfirmTrusted: true,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Settings saved.");
    expect(screen.getByLabelText("Cash-on-delivery limit")).toHaveValue("30000.00");
  });

  it("shows what's wrong without saving", async () => {
    const put = vi.fn();
    mockFetchRoutes({
      "GET /settings/checkout": () => jsonResponse({ data: SETTINGS }),
      "PUT /settings/checkout": () => {
        put();
        return jsonResponse({ data: SETTINGS });
      },
    });
    render(<CheckoutSettingsPage />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText("Cash-on-delivery limit"), "0");
    await user.clear(screen.getByLabelText(/^Delivery fee/));
    await user.type(screen.getByLabelText(/^Delivery fee/), "abc");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    expect(
      await screen.findByText("Must be a decimal amount with up to 2 decimal places"),
    ).toBeInTheDocument();
    expect(screen.getByText("Set a limit above zero, or leave it blank")).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
  });

  it("switches confirming returning customers automatically on and off", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "GET /settings/checkout": () => jsonResponse({ data: SETTINGS }),
      "PUT /settings/checkout": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({ data: { ...SETTINGS, autoConfirmTrusted: false } });
      },
    });
    render(<CheckoutSettingsPage />);
    const user = userEvent.setup();

    const toggle = await screen.findByRole("checkbox", {
      name: "Confirm returning customers automatically",
    });
    expect(toggle).toBeChecked();
    expect(toggle).toHaveAccessibleDescription(
      "No confirmation call for a mobile number with at least one delivered order and none refused or cancelled. Its orders are confirmed as soon as they're placed.",
    );
    await user.click(toggle);
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Settings saved.");
    expect(sent).toMatchObject({ autoConfirmTrusted: false });
    expect(toggle).not.toBeChecked();
  });
});
