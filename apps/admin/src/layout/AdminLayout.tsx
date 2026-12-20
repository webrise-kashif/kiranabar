import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../auth/auth-context";
import { Logo } from "../components/Logo";
import { UserMenu } from "./UserMenu";

const NAV_LINKS = [
  // `end`: only the dashboard itself, not every page under "/".
  { to: "/", label: "Dashboard", end: true },
  { to: "/products", label: "Products" },
  { to: "/collections", label: "Collections" },
  { to: "/slides", label: "Slideshow" },
  { to: "/orders", label: "Orders" },
  { to: "/reviews", label: "Reviews" },
  { to: "/users", label: "Users" },
  { to: "/emails", label: "Emails" },
  { to: "/settings", label: "Settings" },
];

/**
 * The signed-in staff shell: sidebar nav, a topbar with the account menu,
 * and the routed page via <Outlet />. From `lg` up the sidebar is always
 * there; below it (phones, small tablets) it's hidden, and the topbar's
 * menu button slides it in over the page -- closed again by choosing a
 * page, tapping the dimmed page behind it, or Escape.
 */
export function AdminLayout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="flex min-h-screen bg-gray-50">
      {open && (
        // Decorative: tapping it closes the sidebar (Escape does too).
        <div
          data-testid="sidebar-backdrop"
          aria-hidden="true"
          onClick={close}
          className="fixed inset-0 z-30 bg-gray-900/50 lg:hidden"
        />
      )}
      <aside
        id="admin-sidebar"
        data-open={open}
        className={`w-60 shrink-0 flex-col bg-gray-900 lg:static lg:flex ${
          open ? "fixed inset-y-0 left-0 z-40 flex shadow-xl" : "hidden"
        }`}
      >
        <div className="flex h-16 items-center px-6">
          <Link to="/" aria-label="Kiranabar — dashboard" onClick={close}>
            <Logo light />
          </Link>
        </div>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
                  onClick={close}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-gray-800 text-white"
                        : "text-gray-300 hover:bg-gray-800 hover:text-white"
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      {/* min-w-0: a wide table scrolls inside its card instead of widening the page. */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 lg:invisible">
            <button
              ref={menuButton}
              type="button"
              aria-label="Menu"
              aria-expanded={open}
              aria-controls="admin-sidebar"
              onClick={() => setOpen((current) => !current)}
              className="-ml-2 cursor-pointer rounded-md p-2 text-gray-600 hover:bg-gray-100 lg:hidden"
            >
              <svg
                aria-hidden="true"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.5}
                className="h-6 w-6"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            </button>
            <Link to="/" aria-hidden="true" tabIndex={-1} className="lg:hidden">
              <Logo />
            </Link>
          </div>
          {user && <UserMenu user={user} onLogout={() => void logout()} />}
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
