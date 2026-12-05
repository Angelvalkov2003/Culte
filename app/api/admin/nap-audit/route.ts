import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { buildAuditXml, toWindows1251 } from "@/lib/sales/audit";

export const dynamic = "force-dynamic";

// Само за админ (proxy + проверка тук). ?month=2026-12 → XML файл за НАП (Windows-1251).
export async function GET(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const m = /^(\d{4})-(\d{2})$/.exec(req.nextUrl.searchParams.get("month") ?? "");
  const year = Number(m?.[1]);
  const month = Number(m?.[2]);
  if (!m || month < 1 || month > 12 || year < 2020) return NextResponse.json({ error: "Невалиден месец" }, { status: 400 });
  try {
    const { xml } = await buildAuditXml(year, month);
    const body = toWindows1251(xml);
    return new NextResponse(new Blob([body as BlobPart]), {
      headers: {
        "Content-Type": "application/xml; charset=windows-1251",
        "Content-Disposition": `attachment; filename="audit_${year}_${String(month).padStart(2, "0")}.xml"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return new NextResponse(e instanceof Error ? e.message : String(e), { status: 422, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
