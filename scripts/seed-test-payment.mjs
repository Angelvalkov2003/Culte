import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    }),
);

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: cats, error: cErr } = await sb
  .from("categories")
  .select("id,slug,name")
  .eq("is_active", true)
  .order("sort_order")
  .limit(5);
if (cErr) throw cErr;
const catId = cats?.[0]?.id ?? null;

const { data: product, error: pErr } = await sb
  .from("products")
  .upsert(
    {
      name: "ТЕСТ плащане 1 €",
      slug: "test-payment-1-eur",
      description:
        "Тестов продукт за Stripe. Избери „Вземане от салона“, за да платиш точно 1 €.",
      safety_info: "Тестов артикул — само за проверка на плащане.",
      manufacturer: "Culte",
      price: 1.0,
      stock: 50,
      is_active: true,
      sort_order: 0,
      category_id: catId,
      image_public_id: null,
    },
    { onConflict: "slug" },
  )
  .select("id,name,slug,price,stock")
  .single();
if (pErr) throw pErr;

// Remove previous test services with the same name so re-runs stay clean.
await sb.from("services").delete().eq("name", "ТЕСТ плащане 2 €");

const { data: service, error: sErr } = await sb
  .from("services")
  .insert({
    size: "small",
    group_name: "extra",
    name: "ТЕСТ плащане 2 €",
    description: "Тестова процедура за Stripe капаро — точно 2 €.",
    includes: "",
    breeds: "",
    duration_min: 15,
    duration_max: 15,
    price_from: 2.0,
    price_to: 2.0,
    deposit: 2.0,
    is_addon: false,
    addon_allowed: false,
    is_active: true,
    sort_order: 0,
  })
  .select("id,name,size,price_from,deposit,duration_min")
  .single();
if (sErr) throw sErr;

console.log(
  JSON.stringify(
    {
      category: cats?.[0]?.name ?? null,
      product,
      service,
      tips: {
        shop: "/products/test-payment-1-eur + вземане от салона",
        booking: "/booking -> под 5 кг -> ТЕСТ плащане 2 €",
      },
    },
    null,
    2,
  ),
);
