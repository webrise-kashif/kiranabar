import type { PublicUser, UserRole } from "@kiranabar/types";
import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/auth-context";
import { Field } from "../components/Field";
import { Badge, type BadgeTone } from "../components/Badge";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { usePaginatedList } from "../lib/use-paginated-list";
import { inputClass } from "../lib/ui";
import { changeUserRole } from "./api";

const ROLE_OPTIONS: UserRole[] = ["CUSTOMER", "ADMIN", "SUPER_ADMIN"];
const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: "Customer",
  ADMIN: "Admin",
  SUPER_ADMIN: "Super admin",
};
const ROLE_TONES: Record<UserRole, BadgeTone> = {
  CUSTOMER: "gray",
  ADMIN: "blue",
  SUPER_ADMIN: "purple",
};
/** "an Admin", "a Super admin", "a Customer". */
const withArticle = (role: UserRole) => `${role === "ADMIN" ? "an" : "a"} ${ROLE_LABELS[role]}`;
const PAGE_SIZE = 20;

/** Read-only "customer visibility" for ADMIN; SUPER_ADMIN additionally gets role management. */
export function UsersListPage() {
  const { user: currentUser } = useAuth();
  const canChangeRoles = currentUser?.role === "SUPER_ADMIN";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<UserRole | "">("");
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleStatus, setRoleStatus] = useState<string | null>(null);
  // Roles saved here, shown before the list is next loaded.
  const [roles, setRoles] = useState<Record<string, UserRole>>({});
  // The row whose role is being picked, and the pick.
  const [editing, setEditing] = useState<{ id: string; role: UserRole } | null>(null);

  const { data, loading, error } = usePaginatedList<PublicUser>("/users", {
    page,
    pageSize: PAGE_SIZE,
    search: search.trim() || undefined,
    role: role || undefined,
  });

  /**
   * Asks first, then saves; the API enforces the rules (not your own role,
   * always one Super admin) and its reason is shown as is. The row shows
   * the saved role straight away.
   */
  async function saveRole(user: PublicUser, role: UserRole, question: string, done: string) {
    if (!window.confirm(question)) return;
    setRoleError(null);
    setRoleStatus(null);
    try {
      const saved = await changeUserRole(user.id, role);
      setRoles((current) => ({ ...current, [user.id]: saved.role }));
      setEditing(null);
      setRoleStatus(done);
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : "Failed to change role");
    }
  }

  return (
    <>
      <PageHeader title="Customers" />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
        }}
        className="mb-4 flex flex-wrap items-end gap-4"
      >
        <div className="w-full sm:w-72">
          <Field label="Search" htmlFor="user-search">
            {/* Accounts hold no phone number; the API matches the numbers they ordered with. */}
            <input
              id="user-search"
              type="search"
              placeholder="Email or mobile number"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="w-48">
          <Field label="Role" htmlFor="user-role">
            <select
              id="user-role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value as UserRole | "");
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">All</option>
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {ROLE_LABELS[option]}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </form>

      {roleStatus && (
        <p role="status" className="mb-4 text-sm text-green-700">
          {roleStatus}
        </p>
      )}
      {roleError && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {roleError}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {data && (
        <>
          <Table>
            <TableHead>
              <tr>
                <Th>Email</Th>
                <Th>Role</Th>
                <Th>Joined</Th>
                <Th />
              </tr>
            </TableHead>
            <TableBody>
              {data.items.map((user) => {
                const shownRole = roles[user.id] ?? user.role;
                const isMe = user.id === currentUser?.id;
                const isStaff = shownRole !== "CUSTOMER";
                const picking = editing?.id === user.id ? editing : null;
                return (
                  <Tr key={user.id}>
                    <Td className="font-medium text-gray-900">
                      {user.email}
                      {isMe && (
                        <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600">
                          You
                        </span>
                      )}
                    </Td>
                    <Td>
                      {picking ? (
                        <select
                          aria-label={`New role for ${user.email}`}
                          value={picking.role}
                          onChange={(event) =>
                            setEditing({ id: user.id, role: event.target.value as UserRole })
                          }
                          className={`${inputClass} w-40`}
                        >
                          {ROLE_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {ROLE_LABELS[option]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Badge tone={ROLE_TONES[shownRole]}>{ROLE_LABELS[shownRole]}</Badge>
                      )}
                    </Td>
                    <Td>{new Date(user.createdAt).toLocaleDateString()}</Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/orders?userId=${user.id}`}
                          className="mr-2 text-primary hover:text-primary-dark"
                        >
                          View orders
                        </Link>
                        {/* Only a Super admin manages roles -- never their own. */}
                        {canChangeRoles &&
                          !isMe &&
                          (picking ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={picking.role === shownRole}
                                onClick={() =>
                                  void saveRole(
                                    user,
                                    picking.role,
                                    `Make ${user.email} ${withArticle(picking.role)}?`,
                                    `${user.email} is now ${withArticle(picking.role)}.`,
                                  )
                                }
                              >
                                Save
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setEditing(null)}
                              >
                                Cancel
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setEditing({ id: user.id, role: shownRole })}
                              >
                                Change role
                              </Button>
                              {isStaff && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="danger"
                                  onClick={() =>
                                    void saveRole(
                                      user,
                                      "CUSTOMER",
                                      `Remove ${user.email}'s staff access? They'll become a customer; their account and orders stay.`,
                                      `${user.email} can no longer use the admin — they're a customer now.`,
                                    )
                                  }
                                >
                                  Remove staff access
                                </Button>
                              )}
                            </>
                          ))}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
          {data.items.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">
              {search.trim() || role ? "No accounts match your search." : "No customers found."}
            </p>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
