import { useAuth } from "../lib/auth";
import { PageHeader } from "../components/ui";
import { label } from "../lib/format";

const capabilities = [
  { area: "Service queues & projects", roles: ["admin", "super_admin", "manager", "staff"] },
  { area: "Client & staff accounts", roles: ["admin", "super_admin", "manager"] },
  { area: "Quotations & invoices", roles: ["admin", "super_admin", "manager"] },
  { area: "Payments & refunds", roles: ["admin", "super_admin"] },
  { area: "SMS approval & sending", roles: ["admin"] },
  { area: "Audit logs & settings", roles: ["admin", "super_admin"] },
  { area: "Operations reports", roles: ["admin", "super_admin", "manager"] },
];

export default function Permissions() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader eyebrow="Operations center" title="Permissions" description="Navigation visibility by role. The backend is the authority for every request." />
      <div className="cs-panel overflow-x-auto">
        <table className="cs-table">
          <thead><tr><th className="cs-th">Area</th><th className="cs-th">Roles with access</th></tr></thead>
          <tbody>
            {capabilities.map((item) => (
              <tr key={item.area}>
                <td className="cs-td font-medium">{item.area}</td>
                <td className="cs-td">{item.roles.map((role) => label(role)).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-muted">Signed in as: <strong>{user?.name}</strong> ({label(user?.role)}). Hidden navigation does not grant access; backend role checks still apply to all API calls.</p>
    </>
  );
}
