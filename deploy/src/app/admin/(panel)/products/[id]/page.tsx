import { notFound } from "next/navigation";
import { Card, CardBody, PageHeader } from "@/components/ui";
import { raw } from "@/lib/db";
import type { ProductColour, ProductSpec } from "@/lib/db/schema";
import { requireAdmin } from "@/server/auth";
import type { Product } from "@/server/data";
import { ProductForm } from "./product-form";

export const metadata = { title: "Edit model" };

export default async function ProductEdit({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin("products");
  const idParam = (await params).id;
  const p = idParam === "new" ? null : await raw.one<Product>("select * from products where id = $1", [Number(idParam)]);
  if (idParam !== "new" && !p) notFound();
  const tri = (x?: { en: string; hi?: string; gu?: string }) => [x?.en ?? "", x?.hi ?? "", x?.gu ?? ""].join(" | ");
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title={p ? `Edit ${p.name}` : "Add a model"} back={{ href: "/admin/products", label: "Products" }} />
      <Card>
        <CardBody>
          <ProductForm
            p={{
              id: p?.id ?? null,
              slug: p?.slug ?? "",
              name: p?.name ?? "",
              price: p ? String(p.price_paise / 100) : "",
              tagline: tri(p?.tagline),
              description_en: p?.description.en ?? "",
              description_hi: p?.description.hi ?? "",
              description_gu: p?.description.gu ?? "",
              specs: (p?.specs ?? []).map((s: ProductSpec) => `${tri(s.label)} => ${tri(s.value)}`).join("\n"),
              colours: (p?.colours ?? []).map((c: ProductColour) => [c.key, c.name.en, c.name.hi ?? "", c.name.gu ?? "", c.hex, c.image ?? ""].join(" | ")).join("\n"),
              images: (p?.images ?? []).join("\n"),
              active: p?.active ?? true,
              sortOrder: 0,
            }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
