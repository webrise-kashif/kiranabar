import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { AuthContext } from "../auth/auth-context";
import { AdminLayout } from "./AdminLayout";

function renderLayout() {
  render(
    <AuthContext.Provider
      value={{
        user: {
          id: "u1",
          email: "admin@example.com",
          role: "ADMIN",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
        loading: false,
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AdminLayout />}>
            <Route index element={<h2>Dashboard page</h2>} />
            <Route path="/orders" element={<h2>Orders page</h2>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return screen.getByRole("button", { name: "Menu" });
}

// On a phone the sidebar is hidden (CSS); the menu button opens it over the page.
describe("AdminLayout on a small screen", () => {
  it("offers a menu button that controls the sidebar, closed to start", () => {
    const menu = renderLayout();

    expect(menu).toHaveAttribute("aria-expanded", "false");
    const sidebar = document.getElementById(menu.getAttribute("aria-controls")!)!;
    expect(sidebar).toContainElement(screen.getByRole("navigation", { name: "Main" }));
    expect(sidebar).toHaveAttribute("data-open", "false");
  });

  it("opens the sidebar, and closes it once a page is chosen", async () => {
    const menu = renderLayout();
    const sidebar = () => document.getElementById(menu.getAttribute("aria-controls")!)!;

    await userEvent.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    expect(sidebar()).toHaveAttribute("data-open", "true");

    await userEvent.click(
      within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", {
        name: "Orders",
      }),
    );
    expect(await screen.findByRole("heading", { name: "Orders page" })).toBeInTheDocument();
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(sidebar()).toHaveAttribute("data-open", "false");
  });

  it("closes on Escape, putting focus back on the menu button", async () => {
    const menu = renderLayout();

    await userEvent.click(menu);
    await userEvent.keyboard("{Escape}");

    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("closes when the dimmed page behind it is tapped", async () => {
    const menu = renderLayout();

    await userEvent.click(menu);
    await userEvent.click(screen.getByTestId("sidebar-backdrop"));

    expect(menu).toHaveAttribute("aria-expanded", "false");
  });
});
