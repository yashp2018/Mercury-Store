import type { I18nText, ProductColour, ProductSpec } from "@/lib/db/schema";

const t = (en: string, hi: string, gu: string): I18nText => ({ en, hi, gu });

export const DLX = {
  slug: "dlx",
  name: "DLX",
  pricePaise: 1_35_000 * 100,
  tagline: t(
    "80–90 km on a charge, built for Indian roads",
    "एक चार्ज में 80–90 किमी, भारतीय सड़कों के लिए बनी",
    "એક ચાર્જમાં 80–90 કિમી, ભારતીય રસ્તાઓ માટે બનેલી",
  ),
  description: t(
    "The DLX is our everyday e-scooter: a lithium battery with smart BMS, disc brakes, keyless start and a reverse gear for tight parking. It carries up to 280 kg and covers 80–90 km on a full charge, so a week of city errands costs a few units of electricity instead of litres of petrol.",
    "DLX हमारी रोज़मर्रा की ई-स्कूटी है: स्मार्ट BMS के साथ लिथियम बैटरी, डिस्क ब्रेक, बिना चाबी स्टार्ट और तंग पार्किंग के लिए रिवर्स गियर। यह 280 किग्रा तक भार उठाती है और पूरे चार्ज में 80–90 किमी चलती है, इसलिए शहर के हफ्ते भर के काम लीटरों पेट्रोल की जगह कुछ यूनिट बिजली में हो जाते हैं।",
    "DLX અમારી રોજિંદી ઈ-સ્કૂટી છે: સ્માર્ટ BMS સાથે લિથિયમ બેટરી, ડિસ્ક બ્રેક, ચાવી વગર સ્ટાર્ટ અને સાંકડા પાર્કિંગ માટે રિવર્સ ગિયર. તે 280 કિગ્રા સુધી વજન ઉપાડે છે અને પૂરા ચાર્જમાં 80–90 કિમી ચાલે છે, તેથી શહેરનાં અઠવાડિયાનાં કામ લિટર પેટ્રોલને બદલે થોડા યુનિટ વીજળીમાં થઈ જાય છે.",
  ),
  specs: [
    { label: t("Range per charge", "प्रति चार्ज रेंज", "પ્રતિ ચાર્જ રેન્જ"), value: t("80–90 km", "80–90 किमी", "80–90 કિમી") },
    { label: t("Charging time", "चार्जिंग समय", "ચાર્જિંગ સમય"), value: t("About 5 hours", "लगभग 5 घंटे", "આશરે 5 કલાક") },
    {
      label: t("Battery", "बैटरी", "બેટરી"),
      value: t("Lithium with smart BMS", "स्मार्ट BMS के साथ लिथियम", "સ્માર્ટ BMS સાથે લિથિયમ"),
    },
    { label: t("Load capacity", "भार क्षमता", "ભાર ક્ષમતા"), value: t("280 kg", "280 किग्रा", "280 કિગ્રા") },
    { label: t("Vehicle weight", "वाहन का वजन", "વાહનનું વજન"), value: t("100 kg", "100 किग्रा", "100 કિગ્રા") },
    { label: t("Tyres", "टायर", "ટાયર"), value: t("Tubeless", "ट्यूबलेस", "ટ્યુબલેસ") },
    { label: t("Brakes", "ब्रेक", "બ્રેક"), value: t("Disc brakes", "डिस्क ब्रेक", "ડિસ્ક બ્રેક") },
    { label: t("Start", "स्टार्ट", "સ્ટાર્ટ"), value: t("Keyless", "चाबी रहित", "ચાવી વગર") },
    { label: t("Reverse gear", "रिवर्स गियर", "રિવર્સ ગિયર"), value: t("Yes", "हां", "હા") },
    { label: t("Gear modes", "गियर मोड", "ગિયર મોડ"), value: t("1 – 2 – 3", "1 – 2 – 3", "1 – 2 – 3") },
    { label: t("Battery warranty", "बैटरी वारंटी", "બેટરી વોરંટી"), value: t("3 years", "3 वर्ष", "3 વર્ષ") },
    {
      label: t("Motor & controller warranty", "मोटर और कंट्रोलर वारंटी", "મોટર અને કંટ્રોલર વોરંટી"),
      value: t("1 year", "1 वर्ष", "1 વર્ષ"),
    },
  ] satisfies ProductSpec[],
  colours: [
    { key: "sky-blue", name: t("Sky blue", "आसमानी", "આસમાની"), hex: "#9FD3E3", image: "/images/dlx-sky-blue-small.png" },
    { key: "red", name: t("Red", "लाल", "લાલ"), hex: "#C8161D", image: "/images/dlx-red-small.png" },
    { key: "grey", name: t("Grey", "ग्रे", "ગ્રે"), hex: "#6E7178", image: "/images/dlx-grey-small.png" },
    { key: "white", name: t("White", "सफेद", "સફેદ"), hex: "#F1F1EE", image: "/images/dlx-white-small.png" },
  ] satisfies ProductColour[],
  images: ["/images/dlx-red.png", "/images/lineup.png"],
};
