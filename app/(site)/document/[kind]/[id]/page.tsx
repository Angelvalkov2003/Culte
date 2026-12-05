import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { loadDocumentView } from "@/lib/sales/documents";
import { SaleDocument } from "@/components/site/sale-document";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Документ за продажба", robots: { index: false, follow: false } };

export default async function DocumentPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if ((kind !== "order" && kind !== "booking") || !z.uuid().safeParse(id).success) notFound();
  const view = await loadDocumentView(kind, id);
  if (!view) notFound();
  return (
    <div className="container-page max-w-3xl pt-16 pb-16">
      <SaleDocument v={view} />
    </div>
  );
}
