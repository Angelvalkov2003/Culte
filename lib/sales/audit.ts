import "server-only";
import { db } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/settings";
import { fmt, sofiaToDate } from "@/lib/time";
import { round2 } from "@/lib/format";
import { SITE_URL } from "@/lib/site-url";
import type { Booking, Order } from "@/lib/types";
import { bookingLines, docNumber, orderLines, orderRef, type SaleDocumentRow, type SaleLine } from "@/lib/sales/documents";

/**
 * Стандартизиран одиторски файл (чл. 52т, ал. 2 и Приложение № 38 Н-18) — за всеки месец, до 15-о число на следващия.
 * Структура по XSD на НАП (dec_audit.xsd): <audit> с поръчките, по които е извършена доставка през месеца,
 * и върнатите суми. Търговецът не е регистриран по ДДС → ставка 0, ДДС 0. Суми в евро.
 */

/** Stripe = доставчик на платежни услуги (виртуален ПОС на ДПУ, плащанията постъпват по сметка при него). */
const STRIPE_PROC_ID = "IE513174 Stripe Payments Europe Limited";

const PAYM = { card: 4, cod: 3 } as const; // 4 = чрез ДПУ, 3 = наложен платеж с ППП
const R_PAYM_CARD = 2;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n2 = (x: number) => round2(x).toFixed(2);
const day = (d: string) => fmt(d, "yyyy-MM-dd");

interface Entry { ref: string; orderDate: string; doc: SaleDocumentRow; lines: SaleLine[]; total: number }
interface Refund { ref: string; amount: number; date: string }

function monthRange(year: number, month: number) {
  const mm = String(month).padStart(2, "0");
  const from = sofiaToDate(`${year}-${mm}-01`, "00:00");
  const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  return { from: from.toISOString(), to: sofiaToDate(next, "00:00").toISOString() };
}

const inRange = (d: string | null | undefined, r: { from: string; to: string }) =>
  !!d && new Date(d) >= new Date(r.from) && new Date(d) < new Date(r.to);

export async function collectAudit(year: number, month: number) {
  const r = monthRange(year, month);
  const { data: docsData, error } = await db().from("sale_documents").select("*").order("number");
  if (error) throw new Error(error.message);
  const docs = (docsData ?? []) as SaleDocumentRow[];
  const orderIds = docs.filter((d) => d.order_id).map((d) => d.order_id!) as string[];
  const bookingIds = docs.filter((d) => d.booking_id).map((d) => d.booking_id!) as string[];

  const [{ data: ordersData }, { data: bookingsData }] = await Promise.all([
    orderIds.length ? db().from("orders").select("*, order_items(*)").in("id", orderIds) : Promise.resolve({ data: [] }),
    bookingIds.length ? db().from("bookings").select("*, booking_services(*)").in("id", bookingIds) : Promise.resolve({ data: [] }),
  ]);
  const orders = new Map(((ordersData ?? []) as Order[]).map((o) => [o.id, o]));
  const bookings = new Map(((bookingsData ?? []) as Booking[]).map((b) => [b.id, b]));

  const entries: Entry[] = [];
  const refunds: Refund[] = [];

  for (const doc of docs) {
    if (doc.order_id) {
      const o = orders.get(doc.order_id);
      if (!o) continue;
      // Доставка на стоката = изпращане (или предаване при вземане от салона)
      const delivered = ["shipped", "delivered"].includes(o.status) && !o.refund_id;
      const deliveryDate = o.shipped_at ?? (o.status === "delivered" ? doc.issued_at : null);
      if (delivered && inRange(deliveryDate, r)) {
        entries.push({ ref: orderRef("order", o.number), orderDate: o.created_at, doc, lines: orderLines(o), total: Number(o.total) });
      }
      if (o.refund_id && inRange(o.refunded_at, r)) refunds.push({ ref: orderRef("order", o.number), amount: Number(o.total), date: o.refunded_at! });
    } else if (doc.booking_id) {
      const b = bookings.get(doc.booking_id);
      if (!b) continue;
      // Услугата е извършена в деня на часа
      if (["confirmed", "completed"].includes(b.status) && !b.refund_id && inRange(b.start_at, r)) {
        entries.push({ ref: orderRef("booking", b.number), orderDate: b.created_at, doc, lines: bookingLines(b), total: Number(b.deposit_amount) });
      }
      if (b.refund_id && inRange(b.refunded_at, r)) refunds.push({ ref: orderRef("booking", b.number), amount: Number(b.deposit_amount), date: b.refunded_at! });
    }
  }
  return { entries, refunds };
}

export async function buildAuditXml(year: number, month: number): Promise<{ xml: string; orders: number; refunds: number }> {
  const s = await getSettings();
  const eik = s.company_eik.trim();
  const eshop = (s.nap_eshop_number ?? "").trim();
  if (!eik) throw new Error("Попълнете ЕИК на търговеца в Настройки.");
  if (!eshop) throw new Error("Попълнете уникалния номер на е-магазина от НАП в Настройки.");

  const { entries, refunds } = await collectAudit(year, month);
  if (!entries.length) throw new Error("Няма доставени поръчки за този месец — XSD схемата на НАП изисква поне една поръчка.");

  const domain = new URL(SITE_URL).hostname;
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="WINDOWS-1251"?>`);
  out.push(`<audit>`);
  out.push(`  <eik>${esc(eik)}</eik>`);
  out.push(`  <e_shop_n>${esc(eshop)}</e_shop_n>`);
  out.push(`  <domain_name>${esc(domain)}</domain_name>`);
  out.push(`  <e_shop_type>1</e_shop_type>`);
  out.push(`  <creation_date>${fmt(new Date(), "yyyy-MM-dd")}</creation_date>`);
  out.push(`  <mon>${String(month).padStart(2, "0")}</mon>`);
  out.push(`  <god>${year}</god>`);
  out.push(`  <order>`);
  for (const e of entries) {
    const card = e.doc.payment === "card";
    const total = round2(e.lines.reduce((a, l) => a + l.total, 0));
    out.push(`    <orderenum>`);
    out.push(`      <ord_n>${esc(e.ref)}</ord_n>`);
    out.push(`      <ord_d>${day(e.orderDate)}</ord_d>`);
    out.push(`      <doc_n>${docNumber(e.doc.number)}</doc_n>`);
    out.push(`      <doc_date>${day(e.doc.issued_at)}</doc_date>`);
    out.push(`      <art>`);
    for (const l of e.lines) {
      out.push(`        <artenum>`);
      out.push(`          <art_name>${esc(l.name.slice(0, 200))}</art_name>`);
      out.push(`          <art_quant>${n2(l.quantity)}</art_quant>`);
      out.push(`          <art_price>${n2(l.unitPrice)}</art_price>`);
      out.push(`          <art_vat_rate>0</art_vat_rate>`);
      out.push(`          <art_vat>0.00</art_vat>`);
      out.push(`          <art_sum>${n2(l.total)}</art_sum>`);
      out.push(`        </artenum>`);
    }
    out.push(`      </art>`);
    out.push(`      <ord_total1>${n2(total)}</ord_total1>`);
    out.push(`      <ord_disc>0.00</ord_disc>`);
    out.push(`      <ord_vat>0.00</ord_vat>`);
    out.push(`      <ord_total2>${n2(total)}</ord_total2>`);
    out.push(`      <paym>${card ? PAYM.card : PAYM.cod}</paym>`);
    if (card) {
      out.push(`      <trans_n>${esc(e.doc.transaction_ref)}</trans_n>`);
      out.push(`      <proc_id>${esc(STRIPE_PROC_ID)}</proc_id>`);
    }
    out.push(`    </orderenum>`);
  }
  out.push(`  </order>`);
  if (refunds.length) {
    out.push(`  <r_ord>${refunds.length}</r_ord>`);
    out.push(`  <rorder>`);
    for (const r of refunds) {
      out.push(`    <rorderenum>`);
      out.push(`      <r_ord_n>${esc(r.ref)}</r_ord_n>`);
      out.push(`      <r_amount>${n2(r.amount)}</r_amount>`);
      out.push(`      <r_date>${day(r.date)}</r_date>`);
      out.push(`      <r_paym>${R_PAYM_CARD}</r_paym>`);
      out.push(`    </rorderenum>`);
    }
    out.push(`  </rorder>`);
    out.push(`  <r_total>${n2(refunds.reduce((a, r) => a + r.amount, 0))}</r_total>`);
  }
  out.push(`</audit>`);
  return { xml: out.join("\r\n") + "\r\n", orders: entries.length, refunds: refunds.length };
}

/** Кодиране в Windows-1251 (кодировката на официалната схема и примера на НАП). */
export function toWindows1251(text: string): Uint8Array {
  const special: Record<string, number> = { "Ё": 0xa8, "ё": 0xb8, "№": 0xb9, "„": 0x84, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97, "«": 0xab, "»": 0xbb, "€": 0x88, "Ѝ": 0xc8, "ѝ": 0xe8 };
  const out = new Uint8Array(text.length);
  let i = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out[i++] = c;
    else if (c >= 0x410 && c <= 0x44f) out[i++] = c - 0x410 + 0xc0;
    else out[i++] = special[ch] ?? 0x3f; // „?“ за символ извън кодовата таблица
  }
  return out.slice(0, i);
}
