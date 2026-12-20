import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../auth/auth-context";
import { jsonResponse, mockFetchRoutes } from "../test/mock-fetch";
import { UsersListPage } from "./UsersListPage";

const CUSTOMER = {
  id: "u1",
  email: "customer@example.com",
  role: "CUSTOMER",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function renderAs(role: "ADMIN" | "SUPER_ADMIN") {
  return render(
    <AuthContext.Provider
      value={{
        user: { id: "me", email: "staff@example.com", role, createdAt: "now" },
        loading: false,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <MemoryRouter>
        <UsersListPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("UsersListPage", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const STAFF = { id: "u2", email: "staff@shop.pk", role: "ADMIN", createdAt: CUSTOMER.createdAt };
  const ME = { id: "me", email: "staff@example.com", role: "SUPER_ADMIN", createdAt: "now" };
  const list = (items: unknown[]) => () =>
    jsonResponse({ data: { items, total: items.length, page: 1, pageSize: 20 } });
  /** The role sent by each PATCH /users/:id/role call. */
  const sentRoles = () =>
    vi
      .mocked(fetch)
      .mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
      .map(([url, init]) => [
        String(url).split("/users/")[1]!.split("/")[0],
        (JSON.parse((init as RequestInit).body as string) as { role: string }).role,
      ]);
  const row = async (email: string) =>
    within((await screen.findByText(email)).closest("tr") as HTMLElement);

  it("shows each role as a badge, without role management for an Admin", async () => {
    mockFetchRoutes({ "GET /users": list([CUSTOMER, STAFF]) });

    renderAs("ADMIN");

    expect((await row("customer@example.com")).getByText("Customer")).toBeInTheDocument();
    expect((await row("staff@shop.pk")).getByText("Admin")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Change role|Remove staff access/ })).toBeNull();
  });

  it("marks a Super admin's own row as theirs, with nothing to change there", async () => {
    mockFetchRoutes({ "GET /users": list([ME, CUSTOMER]) });

    renderAs("SUPER_ADMIN");

    const mine = await row("staff@example.com");
    expect(mine.getByText("You")).toBeInTheDocument();
    expect(mine.queryByRole("button")).toBeNull();
  });

  it("changes someone's role after asking, and shows it", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    mockFetchRoutes({
      "GET /users": list([CUSTOMER]),
      "PATCH /users/u1/role": () => jsonResponse({ data: { ...CUSTOMER, role: "ADMIN" } }),
    });
    renderAs("SUPER_ADMIN");
    const user = userEvent.setup();

    await user.click(
      (await row("customer@example.com")).getByRole("button", { name: "Change role" }),
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "New role for customer@example.com" }),
      "Admin",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(confirm).toHaveBeenCalledWith("Make customer@example.com an Admin?");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "customer@example.com is now an Admin.",
    );
    expect(sentRoles()).toEqual([["u1", "ADMIN"]]);
    expect((await row("customer@example.com")).getByText("Admin")).toBeInTheDocument();
  });

  it("removes someone's staff access after asking, leaving them a customer", async () => {
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    mockFetchRoutes({
      "GET /users": list([STAFF]),
      "PATCH /users/u2/role": () => jsonResponse({ data: { ...STAFF, role: "CUSTOMER" } }),
    });
    renderAs("SUPER_ADMIN");

    await userEvent.click(
      (await row("staff@shop.pk")).getByRole("button", { name: "Remove staff access" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "staff@shop.pk can no longer use the admin — they're a customer now.",
    );
    expect(sentRoles()).toEqual([["u2", "CUSTOMER"]]);
    // A customer has no staff access to remove.
    expect(
      (await row("staff@shop.pk")).queryByRole("button", { name: "Remove staff access" }),
    ).toBeNull();
  });

  it("does nothing when the Super admin thinks better of it", async () => {
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );
    mockFetchRoutes({ "GET /users": list([STAFF]) });
    renderAs("SUPER_ADMIN");

    await userEvent.click(
      (await row("staff@shop.pk")).getByRole("button", { name: "Remove staff access" }),
    );

    expect(sentRoles()).toEqual([]);
  });

  it("shows why a change was refused", async () => {
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    mockFetchRoutes({
      "GET /users": list([{ ...STAFF, role: "SUPER_ADMIN" }]),
      "PATCH /users/u2/role": () =>
        jsonResponse(
          {
            error: {
              code: "CONFLICT",
              message:
                "Kiranabar needs at least one Super admin — make someone else a Super admin first.",
            },
          },
          409,
        ),
    });
    renderAs("SUPER_ADMIN");

    await userEvent.click(
      (await row("staff@shop.pk")).getByRole("button", { name: "Remove staff access" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Kiranabar needs at least one Super admin",
    );
  });

  /** Answers every list request with CUSTOMER; returns the queries asked for. */
  function mockUsers() {
    const queries: URLSearchParams[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        queries.push(new URL(String(input)).searchParams);
        return Promise.resolve(
          jsonResponse({ data: { items: [CUSTOMER], total: 1, page: 1, pageSize: 20 } }),
        );
      }),
    );
    return queries;
  }

  it("searches accounts by email or a mobile number they ordered with", async () => {
    const queries = mockUsers();
    renderAs("ADMIN");
    await screen.findByText("customer@example.com");

    const search = screen.getByLabelText("Search");
    expect(search).toHaveAttribute("placeholder", "Email or mobile number");
    await userEvent.type(search, "0300 1234567");

    await waitFor(() => expect(queries.at(-1)?.get("search")).toBe("0300 1234567"));
  });

  it("narrows the list to one role", async () => {
    const queries = mockUsers();
    renderAs("ADMIN");
    await screen.findByText("customer@example.com");

    await userEvent.selectOptions(screen.getByLabelText("Role"), "Admin");

    await waitFor(() => expect(queries.at(-1)?.get("role")).toBe("ADMIN"));
  });

  it("says when nothing matches the search", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(jsonResponse({ data: { items: [], total: 0, page: 1, pageSize: 20 } })),
      ),
    );
    renderAs("ADMIN");

    await userEvent.type(await screen.findByLabelText("Search"), "nobody");

    expect(await screen.findByText("No accounts match your search.")).toBeInTheDocument();
  });
});
