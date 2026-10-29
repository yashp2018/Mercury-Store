export type Locale = "en" | "hi" | "gu";

type Tpl = { title: string; body: string };
type TplSet = Record<Locale, Tpl>;

/**
 * Notification texts in English, Hindi and Gujarati.
 * Placeholders: {name}. Keep bodies under ~300 characters so they also work as SMS.
 */
export const TEMPLATES = {
  OTP: {
    en: { title: "OTP", body: "{code} is your Mercury Alliance OTP. It expires in 5 minutes. Do not share it with anyone." },
    hi: { title: "OTP", body: "{code} आपका मर्करी एलायंस OTP है। यह 5 मिनट में समाप्त हो जाएगा। इसे किसी के साथ साझा न करें।" },
    gu: { title: "OTP", body: "{code} તમારો મર્ક્યુરી એલાયન્સ OTP છે. તે 5 મિનિટમાં સમાપ્ત થશે. તેને કોઈની સાથે શેર કરશો નહીં." },
  },
  WELCOME: {
    en: { title: "Welcome to Mercury Alliance", body: "Your ID is {code}. Book your scooter to activate it." },
    hi: { title: "मर्करी एलायंस में आपका स्वागत है", body: "आपकी आईडी {code} है। इसे सक्रिय करने के लिए अपनी स्कूटी बुक करें।" },
    gu: { title: "મર્ક્યુરી એલાયન્સમાં આપનું સ્વાગત છે", body: "તમારી આઈડી {code} છે. તેને સક્રિય કરવા માટે તમારી સ્કૂટી બુક કરો." },
  },
  BOOKING_CONFIRMED: {
    en: { title: "Booking confirmed", body: "Booking {bookingNo} for {model} is confirmed. You can cancel for a full refund until {until}." },
    hi: { title: "बुकिंग की पुष्टि हुई", body: "{model} के लिए बुकिंग {bookingNo} की पुष्टि हो गई है। आप {until} तक पूरा रिफंड लेकर रद्द कर सकते हैं।" },
    gu: { title: "બુકિંગની પુષ્ટિ થઈ", body: "{model} માટે બુકિંગ {bookingNo} ની પુષ્ટિ થઈ છે. તમે {until} સુધી સંપૂર્ણ રિફંડ સાથે રદ કરી શકો છો." },
  },
  COOLING_OFF_ENDING: {
    en: { title: "Cancellation window ends tomorrow", body: "Booking {bookingNo} can be cancelled for a full refund until {until}. After that it is placed in the network." },
    hi: { title: "रद्द करने की अवधि कल समाप्त", body: "बुकिंग {bookingNo} को {until} तक पूरे रिफंड के साथ रद्द किया जा सकता है। उसके बाद इसे नेटवर्क में रखा जाएगा।" },
    gu: { title: "રદ કરવાનો સમય આવતીકાલે પૂરો", body: "બુકિંગ {bookingNo} ને {until} સુધી સંપૂર્ણ રિફંડ સાથે રદ કરી શકાય છે. ત્યાર બાદ તેને નેટવર્કમાં મૂકવામાં આવશે." },
  },
  BOOKING_CANCELLED: {
    en: { title: "Booking cancelled", body: "Booking {bookingNo} is cancelled. A refund of {amount} has been started." },
    hi: { title: "बुकिंग रद्द", body: "बुकिंग {bookingNo} रद्द कर दी गई है। {amount} का रिफंड शुरू कर दिया गया है।" },
    gu: { title: "બુકિંગ રદ", body: "બુકિંગ {bookingNo} રદ કરવામાં આવ્યું છે. {amount} નું રિફંડ શરૂ કરવામાં આવ્યું છે." },
  },
  PLACED: {
    en: { title: "You are placed in the network", body: "ID {code} is now placed in Team {team} of your sponsor's network. Your referral links are active." },
    hi: { title: "आप नेटवर्क में स्थापित हो गए", body: "आईडी {code} अब आपके स्पॉन्सर के नेटवर्क की टीम {team} में स्थापित है। आपकी रेफरल लिंक सक्रिय हैं।" },
    gu: { title: "તમે નેટવર્કમાં ગોઠવાઈ ગયા", body: "આઈડી {code} હવે તમારા સ્પોન્સરના નેટવર્કની ટીમ {team} માં ગોઠવાઈ છે. તમારી રેફરલ લિંક સક્રિય છે." },
  },
  NEW_DIRECT: {
    en: { title: "New direct referral placed", body: "{name} ({code}) is placed in your Team {team}." },
    hi: { title: "नया डायरेक्ट रेफरल स्थापित", body: "{name} ({code}) आपकी टीम {team} में स्थापित हुए हैं।" },
    gu: { title: "નવો ડાયરેક્ટ રેફરલ ગોઠવાયો", body: "{name} ({code}) તમારી ટીમ {team} માં ગોઠવાયા છે." },
  },
  INCOME_CREDITED: {
    en: { title: "Income credited", body: "{amount} credited for {date}." },
    hi: { title: "आय जमा हुई", body: "{date} के लिए {amount} जमा किए गए।" },
    gu: { title: "આવક જમા થઈ", body: "{date} માટે {amount} જમા કરવામાં આવ્યા." },
  },
  AWARD: {
    en: { title: "Lifetime award achieved", body: "You reached level {level} ({left}:{right}). Reward: {reward}." },
    hi: { title: "लाइफटाइम अवार्ड प्राप्त", body: "आपने लेवल {level} ({left}:{right}) प्राप्त किया। इनाम: {reward}।" },
    gu: { title: "લાઇફટાઇમ એવોર્ડ પ્રાપ્ત", body: "તમે લેવલ {level} ({left}:{right}) પ્રાપ્ત કર્યું. ઇનામ: {reward}." },
  },
  SCOOTER_ACHIEVED: {
    en: { title: "You achieved your scooter", body: "Your balance of {amount} is waived. We are arranging delivery within {days} days." },
    hi: { title: "आपने अपनी स्कूटी प्राप्त कर ली", body: "आपकी {amount} की बकाया राशि माफ कर दी गई है। हम {days} दिनों में डिलीवरी की व्यवस्था कर रहे हैं।" },
    gu: { title: "તમે તમારી સ્કૂટી મેળવી લીધી", body: "તમારી {amount} ની બાકી રકમ માફ કરવામાં આવી છે. અમે {days} દિવસમાં ડિલિવરીની વ્યવસ્થા કરી રહ્યા છીએ." },
  },
  FULLY_PAID: {
    en: { title: "Fully paid", body: "Booking {bookingNo} is fully paid. We are arranging your delivery." },
    hi: { title: "पूरा भुगतान हो गया", body: "बुकिंग {bookingNo} का पूरा भुगतान हो गया है। हम आपकी डिलीवरी की व्यवस्था कर रहे हैं।" },
    gu: { title: "સંપૂર્ણ ચુકવણી થઈ", body: "બુકિંગ {bookingNo} ની સંપૂર્ણ ચુકવણી થઈ ગઈ છે. અમે તમારી ડિલિવરીની વ્યવસ્થા કરી રહ્યા છીએ." },
  },
  PAYMENT_RECEIVED: {
    en: { title: "Payment received", body: "{amount} received for booking {bookingNo}. Receipt {receiptNo}." },
    hi: { title: "भुगतान प्राप्त हुआ", body: "बुकिंग {bookingNo} के लिए {amount} प्राप्त हुए। रसीद {receiptNo}।" },
    gu: { title: "ચુકવણી મળી", body: "બુકિંગ {bookingNo} માટે {amount} મળ્યા. રસીદ {receiptNo}." },
  },
  PAYMENT_REJECTED: {
    en: { title: "Payment not approved", body: "Your payment of {amount} was not approved: {reason}." },
    hi: { title: "भुगतान स्वीकृत नहीं हुआ", body: "आपका {amount} का भुगतान स्वीकृत नहीं हुआ: {reason}।" },
    gu: { title: "ચુકવણી મંજૂર ન થઈ", body: "તમારી {amount} ની ચુકવણી મંજૂર થઈ નથી: {reason}." },
  },
  DELIVERY_STATUS: {
    en: { title: "Delivery update", body: "Order {orderNo}: {status}." },
    hi: { title: "डिलीवरी अपडेट", body: "ऑर्डर {orderNo}: {status}।" },
    gu: { title: "ડિલિવરી અપડેટ", body: "ઓર્ડર {orderNo}: {status}." },
  },
  DELIVERY_OTP: {
    en: { title: "Delivery code", body: "Share {code} with the outlet only when you receive your scooter. Order {orderNo}." },
    hi: { title: "डिलीवरी कोड", body: "अपनी स्कूटी मिलने पर ही {code} आउटलेट के साथ साझा करें। ऑर्डर {orderNo}।" },
    gu: { title: "ડિલિવરી કોડ", body: "તમારી સ્કૂટી મળે ત્યારે જ {code} આઉટલેટ સાથે શેર કરો. ઓર્ડર {orderNo}." },
  },
  PAYOUT_PAID: {
    en: { title: "Payout sent", body: "{amount} sent to your bank account ending {last4}. UTR {utr}." },
    hi: { title: "भुगतान भेजा गया", body: "{amount} आपके बैंक खाते (अंत {last4}) में भेजे गए। UTR {utr}।" },
    gu: { title: "ચુકવણી મોકલાઈ", body: "{amount} તમારા બેંક ખાતા (અંત {last4}) માં મોકલાયા. UTR {utr}." },
  },
  PAYOUT_FAILED: {
    en: { title: "Payout failed", body: "{amount} could not be sent and is back in your wallet. Check your bank details." },
    hi: { title: "भुगतान विफल", body: "{amount} नहीं भेजे जा सके और आपके वॉलेट में वापस हैं। अपने बैंक विवरण जांचें।" },
    gu: { title: "ચુકવણી નિષ્ફળ", body: "{amount} મોકલી શકાયા નથી અને તમારા વૉલેટમાં પાછા છે. તમારી બેંક વિગતો તપાસો." },
  },
  KYC_APPROVED: {
    en: { title: "KYC approved", body: "Your KYC is approved. Payouts will go to your verified bank account." },
    hi: { title: "KYC स्वीकृत", body: "आपका KYC स्वीकृत हो गया है। भुगतान आपके सत्यापित बैंक खाते में जाएगा।" },
    gu: { title: "KYC મંજૂર", body: "તમારું KYC મંજૂર થયું છે. ચુકવણી તમારા ચકાસાયેલ બેંક ખાતામાં જશે." },
  },
  KYC_REJECTED: {
    en: { title: "KYC needs changes", body: "Your KYC was not approved: {reason}. Please upload again." },
    hi: { title: "KYC में बदलाव चाहिए", body: "आपका KYC स्वीकृत नहीं हुआ: {reason}। कृपया फिर से अपलोड करें।" },
    gu: { title: "KYC માં ફેરફાર જરૂરી", body: "તમારું KYC મંજૂર થયું નથી: {reason}. કૃપા કરીને ફરીથી અપલોડ કરો." },
  },
  BALANCE_REMINDER: {
    en: { title: "Balance reminder", body: "Booking {bookingNo}: pay the balance of {amount} by {deadline}, or reach {target} direct referrals." },
    hi: { title: "बकाया राशि अनुस्मारक", body: "बुकिंग {bookingNo}: {deadline} तक {amount} की बकाया राशि चुकाएं, या {target} डायरेक्ट रेफरल पूरे करें।" },
    gu: { title: "બાકી રકમ રિમાઇન્ડર", body: "બુકિંગ {bookingNo}: {deadline} સુધીમાં {amount} ની બાકી રકમ ચૂકવો, અથવા {target} ડાયરેક્ટ રેફરલ પૂર્ણ કરો." },
  },
  LAPSED: {
    en: { title: "Booking lapsed", body: "Booking {bookingNo} passed its deadline. Income is paused until you pay the balance, or you can request a refund." },
    hi: { title: "बुकिंग समाप्त", body: "बुकिंग {bookingNo} की समय सीमा बीत गई। बकाया चुकाने तक आय रुकी रहेगी, या आप रिफंड का अनुरोध कर सकते हैं।" },
    gu: { title: "બુકિંગ સમાપ્ત", body: "બુકિંગ {bookingNo} ની સમયમર્યાદા પૂરી થઈ. બાકી રકમ ચૂકવો ત્યાં સુધી આવક અટકશે, અથવા તમે રિફંડની વિનંતી કરી શકો છો." },
  },
  EXTENSION_GRANTED: {
    en: { title: "Deadline extended", body: "Booking {bookingNo} now has until {deadline} to pay the balance." },
    hi: { title: "समय सीमा बढ़ाई गई", body: "बुकिंग {bookingNo} की बकाया राशि अब {deadline} तक चुकाई जा सकती है।" },
    gu: { title: "સમયમર્યાદા વધારવામાં આવી", body: "બુકિંગ {bookingNo} ની બાકી રકમ હવે {deadline} સુધી ચૂકવી શકાય છે." },
  },
  REFUND_REQUESTED: {
    en: { title: "Refund requested", body: "A refund of {amount} for booking {bookingNo} is being processed. Your ID is now inactive." },
    hi: { title: "रिफंड का अनुरोध", body: "बुकिंग {bookingNo} के लिए {amount} का रिफंड प्रक्रिया में है। आपकी आईडी अब निष्क्रिय है।" },
    gu: { title: "રિફંડની વિનંતી", body: "બુકિંગ {bookingNo} માટે {amount} નું રિફંડ પ્રક્રિયામાં છે. તમારી આઈડી હવે નિષ્ક્રિય છે." },
  },
  SPONSOR_REASSIGNED: {
    en: { title: "Sponsor updated", body: "Your sponsor is now {sponsor} because your original sponsor did not activate in time." },
    hi: { title: "स्पॉन्सर बदला गया", body: "आपके मूल स्पॉन्सर समय पर सक्रिय नहीं हुए, इसलिए अब आपके स्पॉन्सर {sponsor} हैं।" },
    gu: { title: "સ્પોન્સર બદલાયા", body: "તમારા મૂળ સ્પોન્સર સમયસર સક્રિય ન થયા, તેથી હવે તમારા સ્પોન્સર {sponsor} છે." },
  },
  REFERRAL_MOVED: {
    en: { title: "Referral moved", body: "{name} ({code}) waited 60 days for your activation and has moved to {sponsor}." },
    hi: { title: "रेफरल स्थानांतरित", body: "{name} ({code}) ने आपकी सक्रियता के लिए 60 दिन प्रतीक्षा की और अब {sponsor} के पास चले गए हैं।" },
    gu: { title: "રેફરલ ખસેડાયો", body: "{name} ({code}) એ તમારી સક્રિયતા માટે 60 દિવસ રાહ જોઈ અને હવે {sponsor} પાસે ગયા છે." },
  },
  TICKET_REPLY: {
    en: { title: "Support replied", body: "Ticket {ticketNo} has a new reply." },
    hi: { title: "सहायता का उत्तर", body: "टिकट {ticketNo} पर नया उत्तर आया है।" },
    gu: { title: "સહાયનો જવાબ", body: "ટિકિટ {ticketNo} પર નવો જવાબ આવ્યો છે." },
  },
  OUTLET_DELIVERY_ASSIGNED: {
    en: { title: "New delivery assigned", body: "Order {orderNo} for {name} ({pincode}) is assigned to your outlet. Due {due}." },
    hi: { title: "नई डिलीवरी सौंपी गई", body: "{name} ({pincode}) का ऑर्डर {orderNo} आपके आउटलेट को सौंपा गया है। नियत तिथि {due}।" },
    gu: { title: "નવી ડિલિવરી સોંપાઈ", body: "{name} ({pincode}) નો ઓર્ડર {orderNo} તમારા આઉટલેટને સોંપાયો છે. નિયત તારીખ {due}." },
  },
  OUTLET_APPROVED: {
    en: { title: "Outlet application approved", body: "Your {type} application is approved. Log in with this mobile number to continue." },
    hi: { title: "आउटलेट आवेदन स्वीकृत", body: "आपका {type} आवेदन स्वीकृत हो गया है। जारी रखने के लिए इसी मोबाइल नंबर से लॉग इन करें।" },
    gu: { title: "આઉટલેટ અરજી મંજૂર", body: "તમારી {type} અરજી મંજૂર થઈ છે. ચાલુ રાખવા આ જ મોબાઇલ નંબરથી લોગ ઇન કરો." },
  },
} satisfies Record<string, TplSet>;

export type TemplateKind = keyof typeof TEMPLATES;

export function renderTemplate(kind: TemplateKind, locale: Locale, vars: Record<string, string | number>): Tpl {
  const set = TEMPLATES[kind] as TplSet;
  const tpl = set[locale] ?? set.en;
  const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === undefined ? `{${k}}` : String(vars[k])));
  return { title: fill(tpl.title), body: fill(tpl.body) };
}
