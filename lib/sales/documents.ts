import "server-only";
import QRCode from "qrcode";
import { db } from "@/lib/supabase/admin";
import { companyInfo, getSettings } from "@/lib/settings";
import { fmt } from "@/lib/time";
import { round2 } from "@/lib/format";
import type { Booking, Order } from "@/lib/types";

/**
 * Документ за регистриране на продажбата (чл. 52о Наредба Н-18) и документ при наложен платеж (чл. 3, ал. 1 / чл. 25, ал. 3).
 * Номерът е 10-разряден, нараства с 1 за всяка продажба (SQL issue_sale_document). Документите не се променят.
 * Търговецът не е регистриран по ДДС → данъчна група „А“.
 */

export interface SaleDocumentRow {
  number: number;
  kind: "order" | "booking";
  order_id: string | null;
  booking_id: string | null;
  payment: "card" | "cod";
  transaction_ref: string;
  total: number;
  issued_at: string;
}

export interface SaleLine {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  taxGroup: string;
}

export interface SaleDocumentView {
  doc: SaleDocumentRow;
  title: string;
  number: string;
  date: string;
  time: string;
  merchant: ReturnType<typeof companyInfo>;
  orderRef: string;
  customer: string;
  lines: SaleLine[];
  total: number;
  paymentLabel: string;
  eshopNumber: string;
  qrText: string | null;
  qrSvg: string | null;
}

export const docNumber = (n: number) => String(n).padStart(10, "0");
/** Уникален номер на клиентската поръчка (поръчки и резервации са в различни поредици). */
export const orderRef = (kind: "order" | "booking", n: number) => (kind === "order" ? `ORD-${n}` : `BKG-${n}`);

/** Платена с карта поръчка → документ при авторизацията. Наложен платеж → при изпращане. Идемпотентно. */
export async function issueOrderDocument(order: Order): Promise<SaleDocumentRow | null> {
  const card = order.payment_method === "stripe";
  if (card && !order.paid_at) return null;
  const { data, error } = await db().rpc("issue_sale_document", {
    p_kind: "order",
    p_id: order.id,
    p_payment: card ? "card" : "cod",
    p_transaction_ref: card ? (order.stripe_payment_intent_id ?? "") : "",
    p_total: order.total,
  });
  if (error) throw new Error(`issue_sale_document: ${error.message}`);
  return data as SaleDocumentRow;
}

/** Платено с карта капаро за резервация. Идемпотентно. */
export async function issueBookingDocument(booking: Booking): Promise<SaleDocumentRow | null> {
  if (!booking.deposit_paid || !(Number(booking.deposit_amount) > 0)) return null;
  const { data, error } = await db().rpc("issue_sale_document", {
    p_kind: "booking",
    p_id: booking.id,
    p_payment: "card",
    p_transaction_ref: booking.stripe_payment_intent_id ?? "",
    p_total: booking.deposit_amount,
  });
  if (error) throw new Error(`issue_sale_document: ${error.message}`);
  return data as SaleDocumentRow;
}

/** Не бива да спира плащането/изпращането, ако издаването се провали — грешката се логва и се опитва пак по-късно. */
export async function safeIssue(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    console.error("[sale-document]", e);
  }
}

export async function findDocument(kind: "order" | "booking", id: string): Promise<SaleDocumentRow | null> {
  const { data } = await db()
    .from("sale_documents")
    .select("*")
    .eq(kind === "order" ? "order_id" : "booking_id", id)
    .maybeSingle();
  return (data as SaleDocumentRow) ?? null;
}

export function orderLines(o: Order): SaleLine[] {
  const lines: SaleLine[] = (o.order_items ?? []).map((i) => ({
    name: i.name,
    quantity: i.quantity,
    unitPrice: Number(i.price),
    total: round2(Number(i.price) * i.quantity),
    taxGroup: "А",
  }));
  if (Number(o.shipping_price) > 0) {
    lines.push({ name: `Доставка: ${o.shipping_name}`, quantity: 1, unitPrice: Number(o.shipping_price), total: Number(o.shipping_price), taxGroup: "А" });
  }
  return lines;
}

export function bookingLines(b: Booking): SaleLine[] {
  const services = (b.booking_services ?? []).map((s) => s.name).join(", ");
  const amount = Number(b.deposit_amount);
  return [{
    name: `Капаро за груминг${services ? `: ${services}` : ""} (час ${fmt(b.start_at, "dd.MM.yyyy HH:mm")})`,
    quantity: 1,
    unitPrice: amount,
    total: amount,
    taxGroup: "А",
  }];
}

/** Данни за QR кода (Приложение № 18а): е-магазин*документ*поръчка*трансакция*дата*час*сума */
function qrPayload(eshop: string, doc: SaleDocumentRow, ref: string): string {
  return [eshop, docNumber(doc.number), ref, doc.transaction_ref, fmt(doc.issued_at, "yyyy-MM-dd"), fmt(doc.issued_at, "HH:mm:ss"), Number(doc.total).toFixed(2)].join("*");
}

export async function buildDocumentView(
  doc: SaleDocumentRow,
  source: { order?: Order; booking?: Booking },
): Promise<SaleDocumentView> {
  const settings = await getSettings();
  const merchant = companyInfo(settings);
  const eshop = (settings.nap_eshop_number ?? "").trim();
  const ref = orderRef(doc.kind, source.order?.number ?? source.booking?.number ?? 0);
  const card = doc.payment === "card";
  const qrText = card ? qrPayload(eshop, doc, ref) : null;
  const qrSvg = qrText ? await QRCode.toString(qrText, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) : null;
  return {
    doc,
    title: card ? "Документ за регистриране на продажбата" : "Документ за продажба",
    number: docNumber(doc.number),
    date: fmt(doc.issued_at, "dd.MM.yyyy"),
    time: fmt(doc.issued_at, "HH:mm:ss"),
    merchant,
    orderRef: ref,
    customer: source.order?.customer_name ?? source.booking?.customer_name ?? "",
    lines: source.order ? orderLines(source.order) : source.booking ? bookingLines(source.booking) : [],
    total: Number(doc.total),
    paymentLabel: card ? "Банкова карта (виртуален ПОС, Stripe)" : "Наложен платеж (пощенски паричен превод)",
    eshopNumber: eshop,
    qrText,
    qrSvg,
  };
}

/** Документ + поръчката/резервацията му за показване. null, ако още не е издаден. */
export async function loadDocumentView(kind: "order" | "booking", id: string): Promise<SaleDocumentView | null> {
  const doc = await findDocument(kind, id);
  if (!doc) return null;
  if (kind === "order") {
    const { data } = await db().from("orders").select("*, order_items(*)").eq("id", id).maybeSingle();
    return data ? buildDocumentView(doc, { order: data as Order }) : null;
  }
  const { data } = await db().from("bookings").select("*, booking_services(*)").eq("id", id).maybeSingle();
  return data ? buildDocumentView(doc, { booking: data as Booking }) : null;
}

/** Постоянен (неотгатваем — uuid) линк към документа. */
export const documentPath = (kind: "order" | "booking", id: string) => `/document/${kind}/${id}`;
