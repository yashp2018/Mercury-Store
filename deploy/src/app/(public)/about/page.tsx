import { getCompany } from "@/server/data";
import { getI18n } from "@/server/i18n";

export const metadata = { title: "About us", description: "Mercury Alliance is a Make in India e-scooter company from Vadodara, Gujarat." };

export default async function AboutPage() {
  const { t } = await getI18n();
  const company = await getCompany();
  const values = [
    { name: t("Innovation"), body: t("Seeking better ways to do business.") },
    { name: t("Consistency"), body: t("A reliable, high-quality level of service, every time.") },
    { name: t("Adaptability"), body: t("Adapting to each customer's needs.") },
    { name: t("Growth for partners"), body: t("Profitable growth for the outlets and members who work with us.") },
    { name: t("Locally international"), body: t("Local service backed by international expertise.") },
  ];
  return (
    <div>
      <section className="bg-peach/50">
        <div className="mx-auto max-w-4xl px-4 py-14">
          <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-bold">{t("About Mercury Alliance")}</h1>
          <p className="mt-4 text-[18px] text-ink/85">
            {t("Mercury Alliance welcomes every well-wisher and vehicle owner. We provide complete, end-to-end electric scooters that meet approved government standards at the lowest possible price, and we are committed to building a sustainable, reliable EV dealer network across the country. Honesty is our policy, and the full satisfaction of our customers is our aim.")}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12">
        <figure className="rounded-3xl border border-line p-6 sm:p-8">
          <blockquote lang="hi" className="text-[18px] leading-relaxed text-ink">
            मरकरी एलायंस सभी वाहन धारकों का हार्दिक अभिनंदन करती है। हम सरकार के मानक मापदंडों के अनुसार हर एक बिजली चालित वाहन को न्यूनतम दर पर उपलब्ध कराने की सुगम व्यवस्था के लिए तत्पर हैं। मरकरी एलायंस पूरे देश में डीलर नेटवर्क के विस्तार के लिए वचनबद्ध है और उसे स्थायित्व प्रदान करने के लिए कृतसंकल्पित है। &ldquo;सेवा परमो धर्म&rdquo; के सिद्धांत के तहत सभी ग्राहकों को पूर्ण पारदर्शिता से सेवा प्रदान करना ही हमारा अंतिम लक्ष्य है।
          </blockquote>
          <figcaption className="mt-4 text-[15px] font-semibold text-muted">{t("From the desk of the Managing Director")}</figcaption>
        </figure>

        <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-2">
          <section>
            <h2 className="text-2xl font-bold">{t("Mission")}</h2>
            <p className="mt-3 text-[17px] text-ink/85">
              {t("To give India a ride that does not cost the planet. Our DLX covers up to 90 km on a full charge of about 5 hours. Under the guidance of our founder, {founder}, we are committed to conserving the environment and to zero carbon emission. We are a Make in India company and we believe in Indian two-wheelers built for Indian roads: inexpensive to run and needing very little maintenance.", {
                founder: company.founder,
              })}
            </p>
          </section>
          <section>
            <h2 className="text-2xl font-bold">{t("Vision")}</h2>
            <p className="mt-3 text-[17px] text-ink/85">
              {t("To bring electric vehicles to the homes of small and middle-income families across India, and to offer a pollution-free alternative to rising petrol and diesel prices, as a service to the nation.")}
            </p>
          </section>
        </div>

        <section className="mt-12">
          <h2 className="text-2xl font-bold">{t("Our values")}</h2>
          <dl className="mt-5 divide-y divide-line border-y border-line">
            {values.map((v) => (
              <div key={v.name} className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-[220px_1fr]">
                <dt className="font-display font-bold text-brand">{v.name}</dt>
                <dd className="text-ink/85">{v.body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </section>
    </div>
  );
}
