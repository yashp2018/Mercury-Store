import { Alert, Badge, Card, CardBody, CardHeader, KV, PageHeader } from "@/components/ui";
import { clockOffsetMs, demoMode, now } from "@/lib/clock";
import { raw } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { razorpayEnabled } from "@/lib/integrations/razorpay";
import { requireAdmin } from "@/server/auth";
import { ClockForm, RunJobs, SimulateForm } from "./tool-forms";

export const metadata = { title: "Tools" };

export default async function ToolsPage() {
  await requireAdmin("tools");
  const [at, offset, hb] = await Promise.all([now(), clockOffsetMs(), raw.one<{ value: { realTime: string; appTime: string }; updated_at: Date }>("select value, updated_at from app_state where key = 'worker_heartbeat'")]);
  const on = (v: boolean, yes: string, no: string) => <Badge tone={v ? "green" : "orange"}>{v ? yes : no}</Badge>;
  return (
    <div className="space-y-6">
      <PageHeader title="Tools" description="System status, and demo helpers for trying the plan end to end." />
      <Card>
        <CardHeader title="System status" />
        <CardBody>
          <KV
            items={[
              ["Application time", fmtDateTime(at)],
              ["Background worker", hb ? `Last ran ${fmtDateTime(hb.updated_at)}` : "Has not run yet"],
              ["Demo mode", on(!demoMode(), "Off (production)", "On: OTPs shown on screen, demo payments allowed")],
              ["Online payments", on(razorpayEnabled(), "Razorpay connected", "Not connected: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET")],
              ["SMS", on(process.env.SMS_PROVIDER === "msg91", "MSG91 connected", "Messages are only logged: set SMS_PROVIDER=msg91")],
              ["Bank verification", on(process.env.PENNY_DROP_PROVIDER === "razorpay", "RazorpayX penny drop", "Demo verification")],
              ["File storage", process.env.STORAGE_DRIVER === "s3" ? `S3 bucket ${process.env.S3_BUCKET}` : "Local disk (./storage)"],
            ]}
          />
          <div className="mt-5"><RunJobs /></div>
        </CardBody>
      </Card>
      {demoMode() ? (
        <>
          <Card>
            <CardHeader title="Demo clock" description={`Moves the application's time forward so you can watch cooling-off end, placement and midnight closings. Current offset: ${Math.round(offset / 3_600_000)} hours.`} />
            <CardBody className="space-y-3">
              <Alert tone="warn">Use this only on a demo database. Time cannot be moved back once days are closed.</Alert>
              <ClockForm />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Simulate bookings" description="Registers people under a sponsor and confirms their bookings with demo payments." />
            <CardBody><SimulateForm /></CardBody>
          </Card>
        </>
      ) : null}
    </div>
  );
}
