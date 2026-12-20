import { NavLink, Outlet } from "react-router";

const TABS = [
  { to: "/settings", label: "Delivery & payment" },
  { to: "/settings/emails", label: "Customer emails" },
  { to: "/settings/contact", label: "Contact details" },
];

/** The settings pages, with tabs to move between them. */
export function SettingsLayout() {
  return (
    <>
      <nav aria-label="Settings" className="mb-6 border-b border-gray-200">
        <ul className="-mb-px flex gap-6">
          {TABS.map((tab) => (
            <li key={tab.to}>
              <NavLink
                to={tab.to}
                end
                className={({ isActive }) =>
                  `inline-block border-b-2 px-1 pb-3 text-sm font-medium ${
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                  }`
                }
              >
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </>
  );
}
