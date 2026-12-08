import Link from "next/link";
import { PageHeader, Panel } from "@/components/admin/ui";
import { formatEUR } from "@/lib/format";
import { fmt, todaySofia } from "@/lib/time";
import { collectAudit } from "@/lib/sales/audit";
import { docNumber } from "@/lib/sales/documents";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "НАП отчет" };
export const dynamic = "force-dynamic";

function prevMonth(): string {
  const [y, m] = todaySofia().split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export default async function NapPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : prevMonth();
  const [year, mon] = month.split("-").map(Number);
  const [{ entries, refunds }, settings] = await Promise.all([collectAudit(year, mon), getSettings()]);
  const missing = [!settings.company_eik && "ЕИК", !settings.nap_eshop_number && "уникален номер на е-магазина от НАП"].filter(Boolean);

  return (
    <>
      <PageHeader title="НАП — одиторски файл">
        Всеки месец до 15-о число: изтеглете XML за предходния месец и го подайте в портала на НАП с КЕП.
      </PageHeader>

      <div className="space-y-6">
      <Panel title="Месец">
        <form className="flex flex-wrap items-end gap-3" method="get">
          <input type="month" name="month" defaultValue={month} className="rounded-md border border-line px-3 py-2" />
          <button className="rounded-md border border-line px-4 py-2 text-sm hover:bg-sand">Покажи</button>
          {entries.length > 0 && !missing.length && (
            <a href={`/api/admin/nap-audit?month=${month}`} className="rounded-md bg-espresso px-4 py-2 text-sm text-cream">
              Изтегли XML за {month}
            </a>
          )}
        </form>
        {missing.length > 0 && (
          <p className="mt-3 text-sm text-danger">
            Попълнете в <Link href="/admin/settings" className="underline">Настройки → Търговец</Link>: {missing.join(", ")}. След това тук се появява бутонът за XML.
          </p>
        )}
        {!entries.length && <p className="mt-3 text-sm text-espresso-soft">Няма доставени поръчки/услуги с документ за този месец.</p>}
      </Panel>

      {entries.length > 0 && (
        <Panel title={`Поръчки в отчета (${entries.length})`}>
          <ul className="divide-y divide-line text-sm">
            {entries.map((e) => (
              <li key={e.doc.number} className="flex justify-between gap-4 py-2">
                <span>{e.ref} · док. № {docNumber(e.doc.number)} от {fmt(e.doc.issued_at, "dd.MM.yyyy")} · {e.doc.payment === "card" ? "карта" : "наложен платеж"}</span>
                <span className="tabular-nums">{formatEUR(e.total)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {refunds.length > 0 && (
        <Panel title={`Върнати суми (${refunds.length})`}>
          <ul className="divide-y divide-line text-sm">
            {refunds.map((r) => (
              <li key={r.ref} className="flex justify-between gap-4 py-2">
                <span>{r.ref} · {fmt(r.date, "dd.MM.yyyy")}</span>
                <span className="tabular-nums">{formatEUR(r.amount)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      </div>
    </>
  );
}
