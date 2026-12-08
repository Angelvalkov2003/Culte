"use server";

import { z } from "zod";
import { adminAction, f } from "@/lib/admin/action";
import { db } from "@/lib/supabase/admin";

const list = z.string().transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean));
const url = z.union([z.literal(""), z.url("Невалиден линк.")]);

const schema = z.object({
  business_name: f.req("Име", 80),
  slogan: f.text(200),
  address: f.req("Адрес", 200),
  phone: f.req("Телефон", 40),
  instagram_url: url,
  facebook_url: url,
  tiktok_url: url,
  map_url: url,
  team: list,
  cosmetics: list,
  deposit_percent: f.int("Капаро %", 0, 100),
  slot_step_min: f.int("Стъпка", 5, 120),
  min_lead_hours: f.int("Минимум часове напред", 0, 240),
  max_days_ahead: f.int("Максимум дни напред", 1, 365),
  hold_minutes: f.int("Задържане", 30, 1440),
  company_name: f.text(200),
  company_eik: z.string().trim().regex(/^(\d{9}|\d{13})?$/, "ЕИК трябва да е 9 или 13 цифри.").default(""),
  company_vat: f.text(20),
  company_address: f.text(300),
  company_email: z.union([z.literal(""), z.email("Невалиден имейл на търговеца.")]).default(""),
  vat_registered: f.bool(),
  // Уникалният номер на е-магазина (напр. RF…), не входящият № на уведомлението (той е с кирилица и 12 знака)
  nap_eshop_number: z
    .string()
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9]{0,10}$/, "Номерът на е-магазина от НАП е до 10 латински букви/цифри (започва с RF). Входящият № на уведомлението не е този номер."))
    .default(""),
});

export const saveSettings = adminAction(schema, async (d) => {
  const rows = Object.entries(d).map(([key, value]) => ({ key, value }));
  const { error } = await db().from("settings").upsert(rows, { onConflict: "key", ignoreDuplicates: false });
  if (error) throw new Error(error.message);
  return "Настройките са запазени.";
}, ["/"]);
