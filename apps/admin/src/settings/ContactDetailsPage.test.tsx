import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { ContactDetailsPage } from "./ContactDetailsPage";

const CONTACT = {
  phone: "+923344695252",
  whatsapp: "+923344695252",
  email: "kiranabarofficial@gmail.com",
  location: "Islamabad, Pakistan",
  hours: "Monday to Saturday, 7:00 AM – 5:00 PM",
};

describe("ContactDetailsPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows how shoppers reach the store now", async () => {
    mockFetchRoutes({ "GET /settings/contact": () => jsonResponse({ data: CONTACT }) });

    render(<ContactDetailsPage />);

    expect(await screen.findByLabelText(/^Phone/)).toHaveValue("+923344695252");
    expect(screen.getByLabelText(/^WhatsApp number/)).toHaveValue("+923344695252");
    expect(screen.getByLabelText(/^Email/)).toHaveValue("kiranabarofficial@gmail.com");
    expect(screen.getByLabelText(/^Location/)).toHaveValue("Islamabad, Pakistan");
    expect(screen.getByLabelText(/^Opening hours/)).toHaveValue(
      "Monday to Saturday, 7:00 AM – 5:00 PM",
    );
    // Where they appear, so staff know what a change touches.
    expect(
      screen.getByText(/footer, the Contact page, the policies and every email/),
    ).toBeVisible();
  });

  it("saves new details, numbers however they're typed", async () => {
    let sent: unknown;
    mockFetchRoutes({
      "GET /settings/contact": () => jsonResponse({ data: CONTACT }),
      "PUT /settings/contact": (init) => {
        sent = JSON.parse(init?.body as string);
        return jsonResponse({ data: { ...CONTACT, phone: "+923001112222", hours: "Every day" } });
      },
    });
    render(<ContactDetailsPage />);
    const user = userEvent.setup();

    const phone = await screen.findByLabelText(/^Phone/);
    await user.clear(phone);
    await user.type(phone, "0300 1112222");
    await user.clear(screen.getByLabelText(/^Opening hours/));
    await user.type(screen.getByLabelText(/^Opening hours/), "Every day");
    await user.click(screen.getByRole("button", { name: "Save contact details" }));

    expect(sent).toEqual({ ...CONTACT, phone: "+923001112222", hours: "Every day" });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Saved. The store and new emails use them now.",
    );
    expect(screen.getByLabelText(/^Phone/)).toHaveValue("+923001112222");
  });

  it("says what's wrong without saving", async () => {
    const put = vi.fn();
    mockFetchRoutes({
      "GET /settings/contact": () => jsonResponse({ data: CONTACT }),
      "PUT /settings/contact": () => {
        put();
        return jsonResponse({ data: CONTACT });
      },
    });
    render(<ContactDetailsPage />);
    const user = userEvent.setup();

    const whatsapp = await screen.findByLabelText(/^WhatsApp number/);
    await user.clear(whatsapp);
    await user.type(whatsapp, "051 1234567");
    await user.clear(screen.getByLabelText(/^Location/));
    await user.click(screen.getByRole("button", { name: "Save contact details" }));

    expect(await screen.findByText(/Enter a Pakistani mobile number/)).toBeVisible();
    expect(screen.getByText("Enter where the store is")).toBeVisible();
    expect(put).not.toHaveBeenCalled();
  });

  it("says when the details can't be loaded", async () => {
    mockFetchRoutes({
      "GET /settings/contact": () =>
        jsonResponse({ error: { code: "INTERNAL", message: "Something went wrong" } }, 500),
    });

    render(<ContactDetailsPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });
});
