/**
 * Default legal and help content, seeded into the CMS. Admins edit the live copies in
 * Admin → Content. Have a lawyer review these before launch.
 */
import type { Locale } from "@/lib/templates";

type Doc = { title: string; body: string };

export const TERMS_V1: Record<Locale, string> = {
  en: `## Free ID registration
Registration is free. Only one ID is allowed per PAN card, and you must be 18 or older.

## Booking
You activate your ID by booking an e-scooter with a booking amount of ₹15,000. No interest is paid on the booking amount; it is only for booking the e-scooter.

## Cancellation
You can cancel within 7 days of your booking payment for a full refund. Income linked to your booking starts only after these 7 days.

## Balance and deadline
Pay the remaining vehicle price and collect your vehicle within 12 months from the booking date. The company may grant one extension of up to 3 months. If the deadline passes, income on your ID is paused until you pay the balance in full. You may instead ask for a refund of the amount you paid, which deactivates your ID permanently.

## Scooter bonus
If you personally sponsor 9 direct referrals who book a scooter (in either team), the remaining balance on your own scooter is waived. Any balance you already paid is returned to your wallet. Only one vehicle can be achieved per ID, regardless of the number of direct or paired referrals.

## Sales Matching Bonus
₹1,500 is paid for each matched pair between Team A and Team B. The first pair is 2:1 or 1:2 and later pairs are 1:1. To earn pair income you must personally sponsor at least one active member in Team A and one in Team B. A maximum of 10 pairs is paid per day; pairs above this cap are not paid and not carried forward.

## Spill Matching Bonus
You receive 15% of the matching bonus earned by the members you personally sponsor.

## Lifetime Award-Reward
One-time rewards are given at the cumulative Team A : Team B milestones published in the business plan.

## Closing and payouts
Work is closed daily at midnight. The payout cutoff is weekly (Monday to Sunday) and transfers are made on Wednesdays to your KYC-verified bank account. The minimum payout is ₹500. TDS is deducted from income as per government regulations.

## Delivery
A vehicle earned through the scooter bonus is delivered within one week of the achievement through the nearest outlet. Achievers in rural areas collect the vehicle from the nearest company store. Achievers accept the colour selected or available with the company.

## Warranty
Warranty is governed solely by the e-scooter manufacturer's terms: battery 3 years, motor and controller 1 year.

## Conduct
Members must not promise income to anyone or misrepresent the company, its products or this plan. Use only company-approved material when you share Mercury Alliance with others.

## Disputes
In case of any dispute, the courts at Baroda (Vadodara), Gujarat have jurisdiction.`,
  hi: `## मुफ्त आईडी पंजीकरण
पंजीकरण मुफ्त है। एक पैन कार्ड पर केवल एक आईडी की अनुमति है, और आपकी आयु 18 वर्ष या उससे अधिक होनी चाहिए।

## बुकिंग
₹15,000 की बुकिंग राशि से ई-स्कूटी बुक करके आप अपनी आईडी सक्रिय करते हैं। बुकिंग राशि पर कोई ब्याज नहीं दिया जाता; यह केवल ई-स्कूटी की बुकिंग के लिए है।

## रद्द करना
बुकिंग भुगतान के 7 दिनों के भीतर आप पूरा रिफंड लेकर बुकिंग रद्द कर सकते हैं। आपकी बुकिंग से जुड़ी आय इन 7 दिनों के बाद ही शुरू होती है।

## बकाया राशि और समय सीमा
बुकिंग की तारीख से 12 महीनों के भीतर वाहन की शेष राशि चुकाएं और वाहन प्राप्त करें। कंपनी अधिकतम 3 महीने का एक विस्तार दे सकती है। समय सीमा बीतने पर पूरी बकाया राशि चुकाने तक आपकी आईडी की आय रुकी रहेगी। इसके बजाय आप चुकाई गई राशि का रिफंड मांग सकते हैं, जिससे आपकी आईडी स्थायी रूप से निष्क्रिय हो जाएगी।

## स्कूटी बोनस
यदि आप व्यक्तिगत रूप से 9 डायरेक्ट रेफरल स्पॉन्सर करते हैं जो स्कूटी बुक करते हैं (किसी भी टीम में), तो आपकी अपनी स्कूटी की बकाया राशि माफ कर दी जाती है। जो बकाया आप पहले ही चुका चुके हैं, वह आपके वॉलेट में लौटा दिया जाता है। डायरेक्ट या पेयर्ड रेफरल की संख्या चाहे जितनी हो, एक आईडी पर केवल एक वाहन मिल सकता है।

## सेल्स मैचिंग बोनस
टीम ए और टीम बी के बीच हर मिलान जोड़ी पर ₹1,500 दिए जाते हैं। पहली जोड़ी 2:1 या 1:2 और बाद की जोड़ियां 1:1 होती हैं। जोड़ी आय के लिए आपको टीम ए और टीम बी दोनों में कम से कम एक सक्रिय सदस्य व्यक्तिगत रूप से स्पॉन्सर करना होगा। प्रतिदिन अधिकतम 10 जोड़ियों का भुगतान होता है; इससे अधिक जोड़ियों का न भुगतान होता है, न वे आगे जुड़ती हैं।

## स्पिल मैचिंग बोनस
आपके द्वारा व्यक्तिगत रूप से स्पॉन्सर किए गए सदस्यों को मिले मैचिंग बोनस का 15% आपको मिलता है।

## लाइफटाइम अवार्ड-रिवॉर्ड
बिज़नेस प्लान में प्रकाशित टीम ए : टीम बी के संचयी लक्ष्यों पर एक बार के पुरस्कार दिए जाते हैं।

## क्लोज़िंग और भुगतान
काम की क्लोज़िंग हर दिन मध्यरात्रि को होती है। भुगतान कटऑफ साप्ताहिक (सोमवार से रविवार) है और बुधवार को आपके KYC सत्यापित बैंक खाते में राशि भेजी जाती है। न्यूनतम भुगतान ₹500 है। सरकारी नियमों के अनुसार आय से TDS काटा जाता है।

## डिलीवरी
स्कूटी बोनस से मिला वाहन उपलब्धि के एक सप्ताह के भीतर निकटतम आउटलेट से दिया जाता है। ग्रामीण क्षेत्र के विजेता निकटतम कंपनी स्टोर से वाहन प्राप्त करेंगे। विजेताओं को कंपनी द्वारा चुना गया या उपलब्ध रंग स्वीकार करना होगा।

## वारंटी
वारंटी केवल ई-स्कूटी निर्माता की शर्तों के अनुसार होगी: बैटरी 3 वर्ष, मोटर और कंट्रोलर 1 वर्ष।

## आचरण
सदस्य किसी को भी आय का वादा नहीं करेंगे और कंपनी, उसके उत्पादों या इस प्लान के बारे में गलत जानकारी नहीं देंगे। मर्करी एलायंस के बारे में बताते समय केवल कंपनी द्वारा स्वीकृत सामग्री का उपयोग करें।

## विवाद
किसी भी विवाद की स्थिति में बड़ौदा (वडोदरा), गुजरात के न्यायालय का क्षेत्राधिकार होगा।`,
  gu: `## મફત આઈડી નોંધણી
નોંધણી મફત છે. એક પાન કાર્ડ પર માત્ર એક આઈડીની મંજૂરી છે, અને તમારી ઉંમર 18 વર્ષ કે તેથી વધુ હોવી જોઈએ.

## બુકિંગ
₹15,000 ની બુકિંગ રકમથી ઈ-સ્કૂટી બુક કરીને તમે તમારી આઈડી સક્રિય કરો છો. બુકિંગ રકમ પર કોઈ વ્યાજ ચૂકવવામાં આવતું નથી; તે ફક્ત ઈ-સ્કૂટીના બુકિંગ માટે છે.

## રદ કરવું
બુકિંગ ચુકવણીના 7 દિવસમાં તમે સંપૂર્ણ રિફંડ સાથે બુકિંગ રદ કરી શકો છો. તમારા બુકિંગ સાથે જોડાયેલી આવક આ 7 દિવસ પછી જ શરૂ થાય છે.

## બાકી રકમ અને સમયમર્યાદા
બુકિંગની તારીખથી 12 મહિનામાં વાહનની બાકી રકમ ચૂકવો અને વાહન મેળવો. કંપની વધુમાં વધુ 3 મહિનાનું એક એક્સ્ટેન્શન આપી શકે છે. સમયમર્યાદા પૂરી થયા પછી સંપૂર્ણ બાકી રકમ ચૂકવો ત્યાં સુધી તમારી આઈડીની આવક અટકી રહેશે. તેના બદલે તમે ચૂકવેલી રકમનું રિફંડ માગી શકો છો, જેનાથી તમારી આઈડી કાયમ માટે નિષ્ક્રિય થઈ જશે.

## સ્કૂટી બોનસ
જો તમે વ્યક્તિગત રીતે 9 ડાયરેક્ટ રેફરલ સ્પોન્સર કરો જે સ્કૂટી બુક કરે (કોઈ પણ ટીમમાં), તો તમારી પોતાની સ્કૂટીની બાકી રકમ માફ કરવામાં આવે છે. તમે પહેલેથી ચૂકવેલી બાકી રકમ તમારા વૉલેટમાં પાછી આપવામાં આવે છે. ડાયરેક્ટ કે પેયર્ડ રેફરલની સંખ્યા ગમે તેટલી હોય, એક આઈડી પર માત્ર એક વાહન મળી શકે છે.

## સેલ્સ મેચિંગ બોનસ
ટીમ એ અને ટીમ બી વચ્ચેની દરેક મેચ થયેલી જોડી પર ₹1,500 ચૂકવવામાં આવે છે. પહેલી જોડી 2:1 અથવા 1:2 અને પછીની જોડીઓ 1:1 હોય છે. જોડી આવક માટે તમારે ટીમ એ અને ટીમ બી બંનેમાં ઓછામાં ઓછો એક સક્રિય સભ્ય વ્યક્તિગત રીતે સ્પોન્સર કરવો પડશે. દરરોજ વધુમાં વધુ 10 જોડીઓની ચુકવણી થાય છે; તેથી વધુ જોડીઓની ન ચુકવણી થાય છે, ન તે આગળ ઉમેરાય છે.

## સ્પિલ મેચિંગ બોનસ
તમે વ્યક્તિગત રીતે સ્પોન્સર કરેલા સભ્યોને મળેલા મેચિંગ બોનસના 15% તમને મળે છે.

## લાઇફટાઇમ એવોર્ડ-રિવોર્ડ
બિઝનેસ પ્લાનમાં પ્રકાશિત ટીમ એ : ટીમ બી ના સંચિત લક્ષ્યો પર એક વખતના ઇનામ આપવામાં આવે છે.

## ક્લોઝિંગ અને ચુકવણી
કામનું ક્લોઝિંગ દરરોજ મધ્યરાત્રિએ થાય છે. ચુકવણી કટઑફ સાપ્તાહિક (સોમવારથી રવિવાર) છે અને બુધવારે તમારા KYC ચકાસાયેલ બેંક ખાતામાં રકમ મોકલવામાં આવે છે. ન્યૂનતમ ચુકવણી ₹500 છે. સરકારી નિયમો મુજબ આવકમાંથી TDS કાપવામાં આવે છે.

## ડિલિવરી
સ્કૂટી બોનસથી મળેલું વાહન સિદ્ધિના એક અઠવાડિયામાં નજીકના આઉટલેટ દ્વારા આપવામાં આવે છે. ગ્રામીણ વિસ્તારના વિજેતાઓ નજીકના કંપની સ્ટોરમાંથી વાહન મેળવશે. વિજેતાઓએ કંપની દ્વારા પસંદ કરેલો અથવા ઉપલબ્ધ રંગ સ્વીકારવાનો રહેશે.

## વોરંટી
વોરંટી ફક્ત ઈ-સ્કૂટી ઉત્પાદકની શરતો મુજબ રહેશે: બેટરી 3 વર્ષ, મોટર અને કંટ્રોલર 1 વર્ષ.

## આચરણ
સભ્યો કોઈને પણ આવકનું વચન આપશે નહીં અને કંપની, તેના ઉત્પાદનો કે આ પ્લાન વિશે ખોટી માહિતી આપશે નહીં. મર્ક્યુરી એલાયન્સ વિશે જણાવતી વખતે ફક્ત કંપની દ્વારા મંજૂર સામગ્રીનો ઉપયોગ કરો.

## વિવાદ
કોઈ પણ વિવાદના કિસ્સામાં બરોડા (વડોદરા), ગુજરાતની અદાલતોનું અધિકારક્ષેત્ર રહેશે.`,
};

export const CMS_DEFAULTS: Record<string, Record<Locale, Doc>> = {
  "refund-policy": {
    en: {
      title: "Refund and cancellation policy",
      body: `## Cancelling a booking
You can cancel your booking from **My vehicle** within 7 days of paying the booking amount. Everything you paid on that booking is refunded in full.

- Online payments are refunded to the original payment method, usually within 5–7 working days.
- Bank transfers, activation PINs and outlet payments are refunded to your bank account by our finance team.

## After the 7 days
A booking cannot be cancelled after the cancellation window. If your booking passes its 12-month deadline without the balance being paid, you can request a refund of everything you paid. This deactivates your ID permanently; income already paid to you is not taken back.

## Scooter bonus
If you reach the scooter bonus after paying part of the balance, the balance you paid is credited back to your wallet and paid out with your next weekly payout.

## Duplicate or excess payments
If you pay twice by mistake, or pay more than the balance due, the extra amount is refunded automatically.

## Questions
Raise a ticket from **Support** in your account, or contact our grievance officer.`,
    },
    hi: {
      title: "रिफंड और रद्दीकरण नीति",
      body: `## बुकिंग रद्द करना
बुकिंग राशि के भुगतान के 7 दिनों के भीतर आप **मेरा वाहन** से अपनी बुकिंग रद्द कर सकते हैं। उस बुकिंग पर चुकाई गई पूरी राशि लौटाई जाती है।

- ऑनलाइन भुगतान मूल भुगतान माध्यम में, आमतौर पर 5–7 कार्य दिवसों में लौटाए जाते हैं।
- बैंक ट्रांसफर, एक्टिवेशन पिन और आउटलेट भुगतान हमारी वित्त टीम द्वारा आपके बैंक खाते में लौटाए जाते हैं।

## 7 दिनों के बाद
रद्द करने की अवधि के बाद बुकिंग रद्द नहीं की जा सकती। यदि बकाया चुकाए बिना आपकी बुकिंग की 12 महीने की समय सीमा बीत जाती है, तो आप चुकाई गई पूरी राशि का रिफंड मांग सकते हैं। इससे आपकी आईडी स्थायी रूप से निष्क्रिय हो जाती है; आपको पहले दी गई आय वापस नहीं ली जाती।

## स्कूटी बोनस
यदि बकाया का कुछ हिस्सा चुकाने के बाद आप स्कूटी बोनस प्राप्त करते हैं, तो चुकाई गई बकाया राशि आपके वॉलेट में लौटा दी जाती है और अगले साप्ताहिक भुगतान के साथ भेजी जाती है।

## दोहरा या अतिरिक्त भुगतान
गलती से दो बार भुगतान करने या बकाया से अधिक भुगतान करने पर अतिरिक्त राशि अपने आप लौटा दी जाती है।

## प्रश्न
अपने खाते में **सहायता** से टिकट बनाएं, या हमारे शिकायत अधिकारी से संपर्क करें।`,
    },
    gu: {
      title: "રિફંડ અને રદ કરવાની નીતિ",
      body: `## બુકિંગ રદ કરવું
બુકિંગ રકમની ચુકવણીના 7 દિવસમાં તમે **મારું વાહન** માંથી તમારું બુકિંગ રદ કરી શકો છો. તે બુકિંગ પર ચૂકવેલી સંપૂર્ણ રકમ પાછી આપવામાં આવે છે.

- ઓનલાઇન ચુકવણી મૂળ ચુકવણી માધ્યમમાં, સામાન્ય રીતે 5–7 કાર્યકારી દિવસમાં પાછી આપવામાં આવે છે.
- બેંક ટ્રાન્સફર, એક્ટિવેશન પિન અને આઉટલેટ ચુકવણી અમારી ફાઇનાન્સ ટીમ દ્વારા તમારા બેંક ખાતામાં પાછી આપવામાં આવે છે.

## 7 દિવસ પછી
રદ કરવાની મુદત પછી બુકિંગ રદ કરી શકાતું નથી. જો બાકી રકમ ચૂકવ્યા વિના તમારા બુકિંગની 12 મહિનાની સમયમર્યાદા પૂરી થાય, તો તમે ચૂકવેલી સંપૂર્ણ રકમનું રિફંડ માગી શકો છો. તેનાથી તમારી આઈડી કાયમ માટે નિષ્ક્રિય થાય છે; તમને પહેલાં ચૂકવાયેલી આવક પાછી લેવામાં આવતી નથી.

## સ્કૂટી બોનસ
જો બાકી રકમનો અમુક ભાગ ચૂકવ્યા પછી તમે સ્કૂટી બોનસ મેળવો, તો ચૂકવેલી બાકી રકમ તમારા વૉલેટમાં પાછી જમા થાય છે અને આગામી સાપ્તાહિક ચુકવણી સાથે મોકલાય છે.

## બેવડી અથવા વધારાની ચુકવણી
ભૂલથી બે વાર ચુકવણી કરો અથવા બાકી કરતાં વધુ ચૂકવો, તો વધારાની રકમ આપમેળે પાછી આપવામાં આવે છે.

## પ્રશ્નો
તમારા ખાતામાં **સહાય** માંથી ટિકિટ બનાવો, અથવા અમારા ફરિયાદ અધિકારીનો સંપર્ક કરો.`,
    },
  },
  "privacy-policy": {
    en: {
      title: "Privacy policy",
      body: `## What we collect
Name, mobile number, email, date of birth, address, PAN, Aadhaar, bank account details, nominee details and the documents you upload for KYC. We also keep records of your bookings, payments, referrals and income.

## Why we collect it
To verify your identity, process bookings and refunds, calculate and pay income, deduct and report TDS, deliver your vehicle and answer your questions.

## How we protect it
All personal data is stored and processed in India. Aadhaar and bank account numbers are encrypted and shown only in masked form. Uploaded documents are stored privately and opened only by authorised staff.

## Who we share it with
Only with the services needed to run your account: the payment gateway, SMS and WhatsApp providers, banks for payouts, the outlet delivering your vehicle, and government authorities where the law requires it. We do not sell your data.

## Your choices
You can view and correct your details from **Profile** and **KYC**. To ask a question or make a complaint about your data, contact our grievance officer.`,
    },
    hi: {
      title: "गोपनीयता नीति",
      body: `## हम क्या जानकारी लेते हैं
नाम, मोबाइल नंबर, ईमेल, जन्म तिथि, पता, पैन, आधार, बैंक खाता विवरण, नॉमिनी विवरण और KYC के लिए आपके द्वारा अपलोड किए गए दस्तावेज़। हम आपकी बुकिंग, भुगतान, रेफरल और आय का रिकॉर्ड भी रखते हैं।

## हम यह जानकारी क्यों लेते हैं
आपकी पहचान सत्यापित करने, बुकिंग और रिफंड करने, आय की गणना और भुगतान करने, TDS काटने और रिपोर्ट करने, आपका वाहन देने और आपके प्रश्नों का उत्तर देने के लिए।

## हम इसे कैसे सुरक्षित रखते हैं
सारी व्यक्तिगत जानकारी भारत में ही संग्रहीत और संसाधित की जाती है। आधार और बैंक खाता नंबर एन्क्रिप्ट किए जाते हैं और केवल छिपे रूप में दिखाए जाते हैं। अपलोड किए गए दस्तावेज़ निजी रूप से रखे जाते हैं और केवल अधिकृत कर्मचारी ही उन्हें खोलते हैं।

## हम इसे किसके साथ साझा करते हैं
केवल आपके खाते को चलाने के लिए ज़रूरी सेवाओं के साथ: पेमेंट गेटवे, SMS और व्हाट्सऐप प्रदाता, भुगतान के लिए बैंक, आपका वाहन देने वाला आउटलेट, और कानून के अनुसार आवश्यक होने पर सरकारी प्राधिकरण। हम आपकी जानकारी नहीं बेचते।

## आपके विकल्प
आप **प्रोफ़ाइल** और **KYC** से अपना विवरण देख और सुधार सकते हैं। अपनी जानकारी के बारे में प्रश्न या शिकायत के लिए हमारे शिकायत अधिकारी से संपर्क करें।`,
    },
    gu: {
      title: "ગોપનીયતા નીતિ",
      body: `## અમે શું માહિતી લઈએ છીએ
નામ, મોબાઇલ નંબર, ઇમેઇલ, જન્મ તારીખ, સરનામું, પાન, આધાર, બેંક ખાતાની વિગતો, નોમિનીની વિગતો અને KYC માટે તમે અપલોડ કરેલા દસ્તાવેજો. અમે તમારા બુકિંગ, ચુકવણી, રેફરલ અને આવકનો રેકોર્ડ પણ રાખીએ છીએ.

## અમે આ માહિતી શા માટે લઈએ છીએ
તમારી ઓળખ ચકાસવા, બુકિંગ અને રિફંડ કરવા, આવકની ગણતરી અને ચુકવણી કરવા, TDS કાપવા અને રિપોર્ટ કરવા, તમારું વાહન પહોંચાડવા અને તમારા પ્રશ્નોના જવાબ આપવા માટે.

## અમે તેને કેવી રીતે સુરક્ષિત રાખીએ છીએ
તમામ વ્યક્તિગત માહિતી ભારતમાં જ સંગ્રહિત અને પ્રક્રિયા કરવામાં આવે છે. આધાર અને બેંક ખાતા નંબર એન્ક્રિપ્ટ કરવામાં આવે છે અને ફક્ત છુપાવેલા રૂપમાં દર્શાવવામાં આવે છે. અપલોડ કરેલા દસ્તાવેજો ખાનગી રીતે રાખવામાં આવે છે અને ફક્ત અધિકૃત કર્મચારીઓ જ તેને ખોલે છે.

## અમે તે કોની સાથે શેર કરીએ છીએ
ફક્ત તમારું ખાતું ચલાવવા માટે જરૂરી સેવાઓ સાથે: પેમેન્ટ ગેટવે, SMS અને વૉટ્સઍપ પ્રદાતાઓ, ચુકવણી માટે બેંકો, તમારું વાહન પહોંચાડનાર આઉટલેટ, અને કાયદા મુજબ જરૂરી હોય ત્યારે સરકારી સત્તાવાળાઓ. અમે તમારી માહિતી વેચતા નથી.

## તમારા વિકલ્પો
તમે **પ્રોફાઇલ** અને **KYC** માંથી તમારી વિગતો જોઈ અને સુધારી શકો છો. તમારી માહિતી વિશે પ્રશ્ન કે ફરિયાદ માટે અમારા ફરિયાદ અધિકારીનો સંપર્ક કરો.`,
    },
  },
  grievance: {
    en: {
      title: "Grievance redressal",
      body: `## How to raise a complaint
1. Members: raise a ticket from **Support** in your account. You get a ticket number straight away.
2. Everyone else: write to our grievance officer using the details below.
3. We acknowledge every complaint within 48 hours and resolve it within 30 days.
4. If you are not satisfied, you can also approach the National Consumer Helpline (1915).

## Grievance officer
Name, address, email and phone are listed below and are updated by the company from the admin panel.`,
    },
    hi: {
      title: "शिकायत निवारण",
      body: `## शिकायत कैसे दर्ज करें
1. सदस्य: अपने खाते में **सहायता** से टिकट बनाएं। आपको तुरंत टिकट नंबर मिल जाता है।
2. अन्य सभी: नीचे दिए गए विवरण पर हमारे शिकायत अधिकारी को लिखें।
3. हम हर शिकायत की प्राप्ति 48 घंटों में स्वीकार करते हैं और 30 दिनों में उसका समाधान करते हैं।
4. संतुष्ट न होने पर आप राष्ट्रीय उपभोक्ता हेल्पलाइन (1915) से भी संपर्क कर सकते हैं।

## शिकायत अधिकारी
नाम, पता, ईमेल और फोन नीचे दिए गए हैं और कंपनी इन्हें एडमिन पैनल से अपडेट करती है।`,
    },
    gu: {
      title: "ફરિયાદ નિવારણ",
      body: `## ફરિયાદ કેવી રીતે નોંધાવવી
1. સભ્યો: તમારા ખાતામાં **સહાય** માંથી ટિકિટ બનાવો. તમને તરત જ ટિકિટ નંબર મળી જાય છે.
2. અન્ય તમામ: નીચે આપેલી વિગતો પર અમારા ફરિયાદ અધિકારીને લખો.
3. અમે દરેક ફરિયાદની પ્રાપ્તિ 48 કલાકમાં સ્વીકારીએ છીએ અને 30 દિવસમાં તેનું નિરાકરણ કરીએ છીએ.
4. સંતોષ ન થાય તો તમે રાષ્ટ્રીય ગ્રાહક હેલ્પલાઇન (1915) નો પણ સંપર્ક કરી શકો છો.

## ફરિયાદ અધિકારી
નામ, સરનામું, ઇમેઇલ અને ફોન નીચે આપેલા છે અને કંપની તેને એડમિન પેનલમાંથી અપડેટ કરે છે.`,
    },
  },
  faqs: {
    en: {
      title: "Frequently asked questions",
      body: `## What does the ₹15,000 booking amount cover?
It books your DLX e-scooter and activates your ID. It is part of the vehicle price, so it is adjusted against the full price when you pay the balance. No interest is paid on it.

## Can I cancel my booking?
Yes, within 7 days of paying the booking amount, for a full refund. After 7 days the booking cannot be cancelled.

## How can I get the scooter without paying the balance?
Personally sponsor 9 people who book a scooter, in either team. Your balance is then waived and the scooter is delivered within a week.

## When do I need to pay the balance?
Within 12 months of your booking. You can pay online in instalments of ₹1,000 or more, or at an outlet.

## How is the matching bonus calculated?
Each matched pair of bookings between your Team A and Team B pays ₹1,500. The first pair needs 2:1 or 1:2, later pairs are 1:1, and at most 10 pairs are paid per day.

## When are payouts made?
Income is closed every midnight. Each Monday–Sunday week is paid on the following Wednesday to your verified bank account, after TDS.

## What do I need for KYC?
Your PAN card, both sides of your Aadhaar card, and a cancelled cheque or passbook page for the bank account in your name.

## Where will I collect my scooter?
From the Mercury Alliance outlet nearest to your pincode. Some areas can get home delivery.

## What warranty does the DLX have?
Battery 3 years, motor and controller 1 year, as per the manufacturer's terms.`,
    },
    hi: {
      title: "अक्सर पूछे जाने वाले प्रश्न",
      body: `## ₹15,000 की बुकिंग राशि में क्या शामिल है?
यह आपकी DLX ई-स्कूटी बुक करती है और आपकी आईडी सक्रिय करती है। यह वाहन की कीमत का हिस्सा है, इसलिए बकाया चुकाते समय यह पूरी कीमत में समायोजित हो जाती है। इस पर कोई ब्याज नहीं दिया जाता।

## क्या मैं अपनी बुकिंग रद्द कर सकता हूं?
हां, बुकिंग राशि चुकाने के 7 दिनों के भीतर, पूरे रिफंड के साथ। 7 दिनों के बाद बुकिंग रद्द नहीं की जा सकती।

## बकाया चुकाए बिना स्कूटी कैसे मिल सकती है?
किसी भी टीम में व्यक्तिगत रूप से 9 ऐसे लोगों को स्पॉन्सर करें जो स्कूटी बुक करें। तब आपका बकाया माफ हो जाता है और एक सप्ताह में स्कूटी दी जाती है।

## बकाया राशि कब चुकानी है?
बुकिंग के 12 महीनों के भीतर। आप ₹1,000 या उससे अधिक की किश्तों में ऑनलाइन, या आउटलेट पर भुगतान कर सकते हैं।

## मैचिंग बोनस की गणना कैसे होती है?
आपकी टीम ए और टीम बी के बीच हर मिलान जोड़ी पर ₹1,500 मिलते हैं। पहली जोड़ी के लिए 2:1 या 1:2 चाहिए, बाद की जोड़ियां 1:1 होती हैं, और प्रतिदिन अधिकतम 10 जोड़ियों का भुगतान होता है।

## भुगतान कब होता है?
हर मध्यरात्रि आय की क्लोज़िंग होती है। हर सोमवार–रविवार सप्ताह का भुगतान अगले बुधवार को TDS के बाद आपके सत्यापित बैंक खाते में होता है।

## KYC के लिए क्या चाहिए?
आपका पैन कार्ड, आधार कार्ड के दोनों तरफ, और आपके नाम के बैंक खाते का कैंसिल चेक या पासबुक पेज।

## मैं अपनी स्कूटी कहां से लूंगा?
आपके पिनकोड के सबसे नज़दीकी मर्करी एलायंस आउटलेट से। कुछ क्षेत्रों में होम डिलीवरी भी मिल सकती है।

## DLX पर क्या वारंटी है?
निर्माता की शर्तों के अनुसार बैटरी 3 वर्ष, मोटर और कंट्रोलर 1 वर्ष।`,
    },
    gu: {
      title: "વારંવાર પૂછાતા પ્રશ્નો",
      body: `## ₹15,000 ની બુકિંગ રકમમાં શું આવે છે?
તે તમારી DLX ઈ-સ્કૂટી બુક કરે છે અને તમારી આઈડી સક્રિય કરે છે. તે વાહનની કિંમતનો ભાગ છે, તેથી બાકી રકમ ચૂકવતી વખતે તે સંપૂર્ણ કિંમતમાં સમાયોજિત થાય છે. તેના પર કોઈ વ્યાજ ચૂકવાતું નથી.

## શું હું મારું બુકિંગ રદ કરી શકું?
હા, બુકિંગ રકમ ચૂકવ્યાના 7 દિવસમાં, સંપૂર્ણ રિફંડ સાથે. 7 દિવસ પછી બુકિંગ રદ કરી શકાતું નથી.

## બાકી રકમ ચૂકવ્યા વિના સ્કૂટી કેવી રીતે મળી શકે?
કોઈ પણ ટીમમાં વ્યક્તિગત રીતે એવા 9 લોકોને સ્પોન્સર કરો જે સ્કૂટી બુક કરે. ત્યારે તમારી બાકી રકમ માફ થાય છે અને એક અઠવાડિયામાં સ્કૂટી આપવામાં આવે છે.

## બાકી રકમ ક્યારે ચૂકવવાની છે?
બુકિંગના 12 મહિનામાં. તમે ₹1,000 કે તેથી વધુના હપ્તામાં ઓનલાઇન, અથવા આઉટલેટ પર ચુકવણી કરી શકો છો.

## મેચિંગ બોનસની ગણતરી કેવી રીતે થાય છે?
તમારી ટીમ એ અને ટીમ બી વચ્ચેની દરેક મેચ થયેલી જોડી પર ₹1,500 મળે છે. પહેલી જોડી માટે 2:1 અથવા 1:2 જોઈએ, પછીની જોડીઓ 1:1 હોય છે, અને દરરોજ વધુમાં વધુ 10 જોડીઓની ચુકવણી થાય છે.

## ચુકવણી ક્યારે થાય છે?
દરેક મધ્યરાત્રિએ આવકનું ક્લોઝિંગ થાય છે. દરેક સોમવાર–રવિવાર અઠવાડિયાની ચુકવણી આગામી બુધવારે TDS પછી તમારા ચકાસાયેલ બેંક ખાતામાં થાય છે.

## KYC માટે શું જોઈએ?
તમારું પાન કાર્ડ, આધાર કાર્ડની બંને બાજુ, અને તમારા નામના બેંક ખાતાનો રદ કરેલો ચેક અથવા પાસબુક પેજ.

## હું મારી સ્કૂટી ક્યાંથી લઈશ?
તમારા પિનકોડની સૌથી નજીકના મર્ક્યુરી એલાયન્સ આઉટલેટમાંથી. કેટલાક વિસ્તારોમાં હોમ ડિલિવરી પણ મળી શકે છે.

## DLX પર કઈ વોરંટી છે?
ઉત્પાદકની શરતો મુજબ બેટરી 3 વર્ષ, મોટર અને કંટ્રોલર 1 વર્ષ.`,
    },
  },
};

export type CompanyProfile = {
  legalName: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  cin: string;
  gstin: string;
  grievanceName: string;
  grievanceEmail: string;
  grievancePhone: string;
  founder: string;
  payeeName: string;
  payeeBank: string;
  payeeAccount: string;
  payeeIfsc: string;
  payeeUpi: string;
};

export const DEFAULT_COMPANY: CompanyProfile = {
  legalName: "Mercury Alliance",
  address: "",
  city: "Vadodara",
  state: "Gujarat",
  phone: "",
  email: "",
  cin: "",
  gstin: "",
  grievanceName: "",
  grievanceEmail: "",
  grievancePhone: "",
  founder: "Mr. Jayesh Thakkar",
  payeeName: "",
  payeeBank: "",
  payeeAccount: "",
  payeeIfsc: "",
  payeeUpi: "",
};
