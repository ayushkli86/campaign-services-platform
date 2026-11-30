import { useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useAuth } from "../lib/auth";
import { useApiQuery } from "../lib/query";
import { label, money } from "../lib/format";
import type { FinanceReport, OperationsReport } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader, StatCard } from "../components/ui";

function chartData(values: Record<string, number>) {
  return Object.entries(values).map(([key, value]) => ({ name: label(key), value }));
}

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
        description="Charts use only values returned by the reports API."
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
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Requests in period" value={data.total_requests} hint={label(data.period)} />
              <StatCard label="Completed" value={data.completed} />
              <StatCard label="Period" value={`${data.from.slice(0, 10)} → ${data.to.slice(0, 10)}`} />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="cs-panel p-5">
                <h2 className="font-display font-bold">Requests by service</h2>
                {chartData(data.by_service).length === 0 ? (
                  <EmptyState title="No request data" description="There are no requests in this period." />
                ) : (
                  <div className="mt-4 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData(data.by_service)} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e7ed" />
                        <XAxis dataKey="name" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="value" name="Requests" fill="#276b56" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
              <div className="cs-panel p-5">
                <h2 className="font-display font-bold">Requests by status</h2>
                {chartData(data.by_status).length === 0 ? (
                  <EmptyState title="No request data" description="There are no requests in this period." />
                ) : (
                  <div className="mt-4 h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData(data.by_status)} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e7ed" />
                        <XAxis dataKey="name" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                        <YAxis allowDecimals={false} fontSize={11} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="value" name="Requests" fill="#3f6f9c" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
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
                  <StatCard label="Outstanding" value={money(data.outstanding)} />
                </div>
                <div className="cs-panel p-5">
                  <h2 className="font-display font-bold">Invoice value by service</h2>
                  {chartData(data.revenue_by_service).length === 0 ? (
                    <EmptyState title="No invoice data" description="No invoices have been issued for requests in the selected data set." />
                  ) : (
                    <div className="mt-4 h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData(data.revenue_by_service)} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e7ed" />
                          <XAxis dataKey="name" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                          <YAxis fontSize={11} tickFormatter={(value: number) => `${value}`} />
                          <Tooltip formatter={(value: number) => money(value)} />
                          <Legend />
                          <Bar dataKey="value" name="Invoice total" fill="#8b6b3f" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </section>
            )}
          </QueryPanel>
        </div>
      )}
    </>
  );
}
