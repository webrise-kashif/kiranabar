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
  { to: "/settings", label: "Settings" },
];

/** The signed-in staff shell: sidebar nav, a topbar with the account menu, and the routed page via <Outlet />. */
export function AdminLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-60 shrink-0 flex-col bg-gray-900">
        <div className="flex h-16 items-center px-6">
          <Link to="/" aria-label="Kiranabar — dashboard">
            <Logo light />
          </Link>
        </div>
        <nav aria-label="Main" className="flex-1 px-3 py-4">
          <ul className="space-y-1">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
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

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-gray-200 bg-white px-6">
          <div />
          {user && <UserMenu user={user} onLogout={() => void logout()} />}
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
