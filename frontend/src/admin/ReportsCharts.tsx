import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { motion, useReducedMotion } from "motion/react";
import { EmptyState } from "../components/ui";
import { label, money } from "../lib/format";

interface ReportsChartsProps {
  mode: "operations" | "finance";
  byService?: Record<string, number>;
  byStatus?: Record<string, number>;
  revenueByService?: Record<string, number>;
}

function chartData(values: Record<string, number> = {}) {
  return Object.entries(values).map(([key, value]) => ({ name: label(key), value }));
}

function ChartCard({
  title,
  values,
  seriesName,
  fill,
  currency = false,
}: {
  title: string;
  values: Record<string, number>;
  seriesName: string;
  fill: string;
  currency?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const data = chartData(values);
  return (
    <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28 }} className="cs-panel p-5">
      <h2 className="font-display font-bold">{title}</h2>
      {data.length === 0 ? (
        <EmptyState title="No data for this period" description="There are no records to display in this reporting period." />
      ) : (
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e7ed" />
              <XAxis dataKey="name" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
              <YAxis allowDecimals={!currency} fontSize={11} tickFormatter={currency ? (value: number) => `${value}` : undefined} />
              <Tooltip formatter={currency ? (value: number) => money(value) : undefined} />
              <Legend />
              <Bar dataKey="value" name={seriesName} fill={fill} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </motion.section>
  );
}

export default function ReportsCharts({ mode, byService = {}, byStatus = {}, revenueByService = {} }: ReportsChartsProps) {
  if (mode === "finance") {
    return (
      <ChartCard
        title="Invoice value by service"
        values={revenueByService}
        seriesName="Invoice total"
        fill="#8b6b3f"
        currency
      />
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ChartCard title="Requests by service" values={byService} seriesName="Requests" fill="#276b56" />
      <ChartCard title="Requests by status" values={byStatus} seriesName="Requests" fill="#3f6f9c" />
    </div>
  );
}
