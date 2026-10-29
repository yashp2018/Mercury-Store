import { CopyButton } from "@/components/forms";
import { StatusBadge } from "@/components/status";
import { Card, CardHeader, EmptyState, PageHeader, Stat, Table, Td, Th } from "@/components/ui";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { revealPin } from "@/lib/services/pins";
import { requireOutlet } from "@/server/auth";
import { getI18n } from "@/server/i18n";
import { PinSaleForm } from "./pin-sale";

export const metadata = { title: "Activation PINs" };

export default async function OutletPins() {
  const { outlet } = await requireOutlet();
  const { t } = await getI18n();
  const pins = await raw.q<{ id: number; code_enc: string; last4: string; value_paise: number; status: string; sold_to_mobile: string | null; sold_at: Date | null; used_at: Date | null; member_code: string | null }>(
    `select a.id, a.code_enc, a.last4, a.value_paise, a.status, a.sold_to_mobile, a.sold_at, a.used_at, m.code as member_code
     from activation_pins a left join members m on m.id = a.used_by_member_id
     where a.outlet_id = $1
     -- Sold PINs waiting to be handed over come first (newest sale on top), then those ready to sell, then used ones.
     order by case when a.status = 'ASSIGNED' and a.sold_to_mobile is not null then 0 when a.status = 'ASSIGNED' then 1 else 2 end,
              a.sold_at desc nulls last, a.used_at desc nulls last, a.id
     limit 300`,
    [outlet.id],
  );
  const available = pins.filter((p) => p.status === "ASSIGNED" && !p.sold_to_mobile).length;
  const sold = pins.filter((p) => p.status === "ASSIGNED" && p.sold_to_mobile).length;
  const used = pins.filter((p) => p.status === "USED").length;
  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Activation PINs")}
        description={t("For customers who pay the booking amount in cash at your outlet. Collect the amount and record their mobile number: the PIN then appears here for you to give them. Only that number can use it when booking.")}
      />
      <div className="grid grid-cols-3 gap-3">
        <Stat label={t("Ready to sell")} value={available} />
        <Stat label={t("Sold, not used yet")} value={sold} tone="saffron" />
        <Stat label={t("Used for bookings")} value={used} tone="leaf" />
      </div>
      <Card>
        <CardHeader title={t("Your PINs")} />
        {pins.length === 0 ? (
          <div className="p-5"><EmptyState title={t("No PINs yet")}>{t("PINs are issued to your outlet by the Mercury Alliance team.")}</EmptyState></div>
        ) : (
          <Table>
            <thead><tr><Th>{t("PIN")}</Th><Th align="right">{t("Value")}</Th><Th>{t("Status")}</Th><Th>{t("Customer")}</Th></tr></thead>
            <tbody>
              {pins.map((p) => {
                // The code is shown only once the sale is recorded, so it is handed over together with the buyer's number.
                const code = p.status === "ASSIGNED" && p.sold_to_mobile ? revealPin(p.code_enc) : null;
                return (
                  <tr key={p.id}>
                    <Td>
                      {code ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-[17px] font-bold tracking-wider">{code}</span>
                          <CopyButton text={code} />
                        </div>
                      ) : (
                        <span className="text-muted">••••-••••-{p.last4}</span>
                      )}
                    </Td>
                    <Td align="right">{formatINR(p.value_paise)}</Td>
                    <Td><StatusBadge kind="pin" status={p.status === "ASSIGNED" ? (p.sold_to_mobile ? "SOLD" : "AVAILABLE") : p.status} t={t} /></Td>
                    <Td>
                      {p.status === "USED" ? (
                        <span>{t("Booked by {code}", { code: p.member_code ?? "" })}<div className="text-[13px] text-muted">{fmtDateTime(p.used_at)}</div></span>
                      ) : p.sold_to_mobile ? (
                        <span>{t("Sold to ******{last4}", { last4: p.sold_to_mobile.slice(-4) })}<div className="text-[13px] text-muted">{fmtDateTime(p.sold_at)}</div></span>
                      ) : p.status === "ASSIGNED" ? (
                        <PinSaleForm pinId={p.id} />
                      ) : (
                        "—"
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
