import Link from "next/link";
import { Badge, buttonClass, Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { formatINR } from "@/lib/money";
import { requireAdmin } from "@/server/auth";
import { getProducts } from "@/server/data";

export const metadata = { title: "Products" };

export default async function ProductsPage() {
  await requireAdmin("products");
  const products = await getProducts(true);
  return (
    <div className="space-y-5">
      <PageHeader title="Products" description="Models shown on the website and offered at booking." actions={<Link href="/admin/products/new" className={buttonClass("primary", "sm")}>Add model</Link>} />
      <Card>
        <Table>
          <thead><tr><Th>Model</Th><Th align="right">Price</Th><Th>Colours</Th><Th>Status</Th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <Td><Link href={`/admin/products/${p.id}`} className="font-semibold text-brand underline">{p.name}</Link><div className="text-[13px] text-muted">/models/{p.slug}</div></Td>
                <Td align="right">{formatINR(p.price_paise)}</Td>
                <Td>{p.colours.map((c) => c.name.en).join(", ")}</Td>
                <Td>{p.active ? <Badge tone="green">On sale</Badge> : <Badge tone="grey">Hidden</Badge>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
