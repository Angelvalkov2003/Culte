import Link from "next/link";
import { formatEUR } from "@/lib/format";
import type { SaleDocumentView } from "@/lib/sales/documents";
import { PrintButton } from "@/components/site/print-button";

/** Четим документ за продажбата (чл. 52о Н-18) — показва се на екрана след плащането и на постоянен линк. */
export function SaleDocument({ v, link }: { v: SaleDocumentView; link?: string }) {
  const m = v.merchant;
  return (
    <section aria-label={v.title} className="sale-doc mt-10 rounded-md border border-line bg-white p-6 text-[14px] leading-6 text-espresso print:border-0 print:p-0">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <h2 className="text-xl font-semibold">{v.title}</h2>
          <p>№ {v.number} / {v.date} {v.time}</p>
          <p>Поръчка № {v.orderRef}</p>
          {v.doc.transaction_ref && <p>Референтен № на трансакцията: {v.doc.transaction_ref}</p>}
        </div>
        {v.qrSvg && (
          <div className="w-[96px] shrink-0" style={{ minWidth: "18mm" }} aria-label="QR код" dangerouslySetInnerHTML={{ __html: v.qrSvg }} />
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-espresso-soft">Търговец</p>
          <p>{m.name}, ЕИК {m.eik}</p>
          <p>{m.address}</p>
          <p>{[m.email, m.phone].filter(Boolean).join(" · ")}</p>
          {!m.vatRegistered && <p>Не е регистриран по ЗДДС</p>}
        </div>
        <div>
          <p className="text-espresso-soft">Клиент</p>
          <p>{v.customer}</p>
        </div>
      </div>

      <table className="mt-5 w-full text-left">
        <thead className="border-b border-line text-espresso-soft">
          <tr>
            <th className="py-1 font-normal">Стока / услуга</th>
            <th className="py-1 text-center font-normal">Гр.</th>
            <th className="py-1 text-right font-normal">К-во</th>
            <th className="py-1 text-right font-normal">Ед. цена</th>
            <th className="py-1 text-right font-normal">Стойност</th>
          </tr>
        </thead>
        <tbody>
          {v.lines.map((l, i) => (
            <tr key={i} className="border-b border-line/60">
              <td className="py-1 pr-2">{l.name}</td>
              <td className="py-1 text-center">{l.taxGroup}</td>
              <td className="py-1 text-right tabular-nums">{l.quantity}</td>
              <td className="py-1 text-right tabular-nums">{formatEUR(l.unitPrice)}</td>
              <td className="py-1 text-right tabular-nums">{formatEUR(l.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="pt-2 font-semibold">Обща сума за плащане</td>
            <td className="pt-2 text-right font-semibold tabular-nums">{formatEUR(v.total)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-3">Начин на плащане: {v.paymentLabel}</p>
      <p className="text-espresso-soft">Данъчна група А — продажби, за които не се начислява ДДС.</p>

      <div className="mt-5 flex flex-wrap items-center gap-4 print:hidden">
        <PrintButton />
        {link && (
          <Link href={link} className="text-terracotta underline underline-offset-4">
            Постоянен линк към документа
          </Link>
        )}
      </div>
    </section>
  );
}
