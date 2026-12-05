"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-md border border-line px-4 py-2 text-sm hover:bg-sand">
      Принтирай / запази като PDF
    </button>
  );
}
