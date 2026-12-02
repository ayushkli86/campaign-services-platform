import { lazy, Suspense, useState } from "react";
import { useAuth } from "../lib/auth";
import { useApiQuery } from "../lib/query";
import { label, money } from "../lib/format";
import type { FinanceReport, OperationsReport } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { PageHeader, StatCard } from "../components/ui";

const ReportsCharts = lazy(() => import("./ReportsCharts"));

export default function Reports() {
  const [period, setPeriod] = useState("30d");
  const { user } = useAuth();
  const isFinanceAllowed = user?.role === "admin" || user?.role === "super_admin";
  const operations = useApiQuery<OperationsReport>(["admin", "reports", "operations", period], "/admin/reports/operations", { period });
  const finance = useApiQuery<FinanceReport>(
    ["admin", "reports", "finance", period], "/admin/reports/finance", { period }, isFinanceAllowed,
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Reports"
        description="Track service demand, completion and financial performance over your selected reporting period."
        actions={
          <select className="cs-input max-w-36" value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Reporting period">
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        }
      />
      <QueryPanel query={operations}>
        {(data) => (
          <section className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <StatCard label="Requests in period" value={data.total_requests} hint={label(data.period)} />
              <StatCard label="Completed" value={data.completed} />
              <StatCard label="Period" value={`${data.from.slice(0, 10)} → ${data.to.slice(0, 10)}`} />
            </div>
            <Suspense fallback={<div className="cs-panel p-5 text-sm text-muted">Loading charts…</div>}>
              <ReportsCharts mode="operations" byService={data.by_service} byStatus={data.by_status} />
            </Suspense>
          </section>
        )}
      </QueryPanel>

      {isFinanceAllowed && (
        <div className="mt-6">
          <QueryPanel query={finance}>
            {(data) => (
              <section className="grid gap-5">
                <div className="grid gap-4 sm:grid-cols-4">
                  <StatCard label="Payments received" value={money(data.payments_received)} />
                  <StatCard label="Refunds" value={money(data.refunds)} />
                  <StatCard label="Net received" value={money(data.net_received)} />
                  <StatCard label="Outstanding" value={money(data.outstanding)} hint="Current balance across all invoices" />
                </div>
                <div>
                  <p className="mb-3 text-xs text-muted">Invoices issued within the selected reporting period.</p>
                  <Suspense fallback={<div className="cs-panel p-5 text-sm text-muted">Loading chart…</div>}>
                    <ReportsCharts mode="finance" revenueByService={data.revenue_by_service} />
                  </Suspense>
                </div>
              </section>
            )}
          </QueryPanel>
        </div>
      )}
    </>
  );
}
