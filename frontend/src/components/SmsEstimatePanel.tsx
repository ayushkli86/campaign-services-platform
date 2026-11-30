import { dateText, money } from "../lib/format";
import type { SmsEstimate } from "../lib/types";
import { StatCard } from "./ui";

type Props = {
  estimate: SmsEstimate | null | undefined;
  requestedSendAt?: string | null;
  title?: string;
  note?: string;
};

/** Shared, read-only view of the server-calculated SMS estimate. */
export function SmsEstimatePanel({
  estimate,
  requestedSendAt,
  title = "SMS estimate",
  note = "Estimate only. It is not an accepted quotation, and nothing is sent automatically.",
}: Props) {
  if (!estimate) return null;

  return (
    <section className="cs-panel p-5" aria-label={title}>
      <h2 className="font-display font-bold">{title}</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total characters" value={estimate.characters} hint={`${estimate.letters} letters`} />
        <StatCard label="Total words" value={estimate.words} hint={`${estimate.nepali_words} Nepali words`} />
        <StatCard label="SMS units" value={estimate.units} hint={`${estimate.encoding} · ${estimate.single_sms_units} per message`} />
        <StatCard label="Messages per recipient" value={estimate.credits_per_recipient} hint={`${estimate.consecutive_sms_units} units after the first`} />
      </div>
      <div className="mt-3 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Valid recipients" value={estimate.valid_count} hint={`${estimate.invalid_count} invalid · ${estimate.duplicate_count} duplicates`} />
        <StatCard label="Total SMS credits" value={estimate.estimated_credits} hint="Valid recipients × messages per recipient" />
        <StatCard label="Per SMS time" value={`${estimate.seconds_per_sms}s`} hint={`${estimate.send_rate_per_minute} messages/min · estimate`} />
        <StatCard label="Estimated send time" value={`${estimate.estimated_minutes} min`} hint="Requires explicit administrator approval" />
      </div>
      <div className="mt-3 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Rate per credit" value={money(estimate.rate_npr, estimate.currency)} />
        <StatCard label="Subtotal" value={money(estimate.subtotal_npr, estimate.currency)} />
        <StatCard label="Fee + tax" value={money(estimate.service_fee_npr + estimate.tax_npr, estimate.currency)} hint={`${estimate.tax_percent}% tax · fee ${money(estimate.service_fee_npr, estimate.currency)}`} />
        <StatCard label="Estimated total" value={money(estimate.total_npr, estimate.currency)} hint="Shown on submission; not charged automatically" />
      </div>
      {requestedSendAt && (
        <p className="mt-4 text-sm text-muted">
          Requested send time: <strong className="text-ink">{dateText(requestedSendAt)}</strong>
        </p>
      )}
      <p className="mt-3 text-xs text-muted">{note}</p>
    </section>
  );
}
