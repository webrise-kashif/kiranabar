import type { PublicUser } from "@kiranabar/types";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { UserMenu } from "./UserMenu";

const ADMIN: PublicUser = {
  id: "u1",
  email: "admin@example.com",
  role: "ADMIN",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function renderMenu(user: PublicUser = ADMIN, onLogout = vi.fn()) {
  render(
    <div>
      <p>Elsewhere on the page</p>
      <UserMenu user={user} onLogout={onLogout} />
    </div>,
  );
  return { onLogout, button: screen.getByRole("button", { name: /admin@example.com/ }) };
}

describe("UserMenu", () => {
  it("shows who's signed in as an avatar and email, with the menu closed", () => {
    const { button } = renderMenu();

    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveTextContent("A");
    expect(button).toHaveTextContent("admin@example.com");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens to say who's signed in, with their role, and a way to log out", async () => {
    const { button } = renderMenu();

    await userEvent.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu");
    expect(menu).toHaveTextContent("Signed in as");
    expect(menu).toHaveTextContent("admin@example.com");
    expect(menu).toHaveTextContent("Admin");
    const logOut = within(menu).getByRole("menuitem", { name: "Log out" });
    // Ready to use from the keyboard.
    expect(logOut).toHaveFocus();
  });

  it("names a super admin's role", async () => {
    const { button } = renderMenu({ ...ADMIN, role: "SUPER_ADMIN" });

    await userEvent.click(button);

    expect(screen.getByRole("menu")).toHaveTextContent("Super admin");
  });

  it("logs out from the menu", async () => {
    const { button, onLogout } = renderMenu();

    await userEvent.click(button);
    await userEvent.click(screen.getByRole("menuitem", { name: "Log out" }));

    expect(onLogout).toHaveBeenCalledOnce();
  });

  it("closes on Escape, putting focus back on the button", async () => {
    const { button } = renderMenu();

    await userEvent.click(button);
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("closes when clicking elsewhere", async () => {
    const { button } = renderMenu();

    await userEvent.click(button);
    await userEvent.click(screen.getByText("Elsewhere on the page"));

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes when the button is clicked again", async () => {
    const { button } = renderMenu();

    await userEvent.click(button);
    await userEvent.click(button);

    expect(screen.queryByRole("menu")).toBeNull();
  });
});
