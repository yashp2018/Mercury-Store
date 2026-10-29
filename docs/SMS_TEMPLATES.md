# SMS templates (TRAI DLT)

In India an SMS reaches the customer only if its text matches a template your company has registered on a DLT portal (Jio, Vodafone Idea, Airtel, BSNL and others share the registry). The system sends each message kind through its own MSG91 template, so register one template per kind you want to send.

## Setting it up

1. Register your company (Principal Entity) and a sender ID (header), for example `MRCALL`, on a DLT portal.
2. For each message below, register a content template of type **Service Implicit** (the Transactional type is reserved for banks). Write the text the way you like, but keep one `{#var#}` for each variable listed.
3. Create a Flow in MSG91 for each approved template. Name the Flow's variables exactly as in the "Variables" column (`##code##`, `##bookingNo##` and so on).
4. Put the Flow IDs in `.env`:

   ```
   SMS_PROVIDER=msg91
   MSG91_AUTH_KEY=your-key
   MSG91_TEMPLATES={"OTP":"65f0aa…","BOOKING_CONFIRMED":"65f0ab…","PAYMENT_RECEIVED":"65f0ac…"}
   ```

5. For Hindi or Gujarati SMS, register the translated text as a separate Unicode template and add it with the language after the kind: `"OTP:hi"`, `"OTP:gu"`. Members receive their own language when it exists, and English otherwise.

A message kind without a template is not sent; it appears as **skipped** in Admin → Messages, so you can see what is still missing. In-app notifications are always shown in the member's account, whatever happens to the SMS.

Start with `OTP`: members and outlets cannot log in without it.

## Limits to keep in mind

- DLT allows at most 30 characters per variable. Keep rejection reasons for payments and KYC short in the admin panel; the full reason is always visible in the member's account.
- Add your brand name to every template, for example ending with "- Mercury Alliance".
- Promotional messages need separate templates, the promotional category and consent. The registration form records whether a member agreed to offers.

## Messages

| Kind | Sent when | Variables | Suggested text (English) |
|---|---|---|---|
| `OTP` | Login, registration and delivery tracking | `code` | {code} is your Mercury Alliance OTP. It expires in 5 minutes. Do not share it with anyone. |
| `WELCOME` | New ID created | `code` | Your ID is {code}. Book your scooter to activate it. |
| `BOOKING_CONFIRMED` | Booking amount received (also WhatsApp) | `bookingNo`, `model`, `until` | Booking {bookingNo} for {model} is confirmed. You can cancel for a full refund until {until}. |
| `BOOKING_CANCELLED` | Cancelled in the 7-day window | `bookingNo`, `amount` | Booking {bookingNo} is cancelled. A refund of {amount} has been started. |
| `PAYMENT_RECEIVED` | Balance payment confirmed | `amount`, `bookingNo`, `receiptNo` | {amount} received for booking {bookingNo}. Receipt {receiptNo}. |
| `PAYMENT_REJECTED` | Bank transfer or outlet payment not approved | `amount`, `reason` | Your payment of {amount} was not approved: {reason}. |
| `FULLY_PAID` | Balance fully paid | `bookingNo` | Booking {bookingNo} is fully paid. We are arranging your delivery. |
| `SCOOTER_ACHIEVED` | E-Scooty Bonus earned (also WhatsApp) | `amount`, `days` | Your balance of {amount} is waived. We are arranging delivery within {days} days. |
| `AWARD` | Lifetime award level reached | `level`, `left`, `right`, `reward` | You reached level {level} ({left}:{right}). Reward: {reward}. |
| `BALANCE_REMINDER` | 9, 11 and 12 months after booking (also WhatsApp) | `bookingNo`, `amount`, `deadline`, `target` | Booking {bookingNo}: pay the balance of {amount} by {deadline}, or reach {target} direct referrals. |
| `LAPSED` | Balance deadline passed | `bookingNo` | Booking {bookingNo} passed its deadline. Income is paused until you pay the balance, or you can request a refund. |
| `EXTENSION_GRANTED` | Admin extended the deadline | `bookingNo`, `deadline` | Booking {bookingNo} now has until {deadline} to pay the balance. |
| `REFUND_REQUESTED` | Refund of a lapsed booking requested | `amount`, `bookingNo` | A refund of {amount} for booking {bookingNo} is being processed. Your ID is now inactive. |
| `DELIVERY_STATUS` | Scooter ready for handover, and delivered | `orderNo`, `status` | Order {orderNo}: {status}. |
| `DELIVERY_OTP` | Handover code for the outlet | `code`, `orderNo` | Share {code} with the outlet only when you receive your scooter. Order {orderNo}. |
| `PAYOUT_PAID` | Weekly payout sent | `amount`, `last4`, `utr` | {amount} sent to your bank account ending {last4}. UTR {utr}. |
| `PAYOUT_FAILED` | Weekly payout returned by the bank | `amount` | {amount} could not be sent and is back in your wallet. Check your bank details. |
| `KYC_APPROVED` | KYC approved | none | Your KYC is approved. Payouts will go to your verified bank account. |
| `KYC_REJECTED` | KYC sent back | `reason` | Your KYC was not approved: {reason}. Please upload again. |
| `SPONSOR_REASSIGNED` | Sponsor changed after 60 days | `sponsor` | Your sponsor is now {sponsor} because your original sponsor did not activate in time. |
| `TICKET_REPLY` | Support replied | `ticketNo` | Ticket {ticketNo} has a new reply. |
| `OUTLET_DELIVERY_ASSIGNED` | New delivery order for an outlet | `orderNo`, `name`, `pincode`, `due` | Order {orderNo} for {name} ({pincode}) is assigned to your outlet. Due {due}. |
| `OUTLET_APPROVED` | Outlet application approved | `type` | Your {type} application is approved. Log in with this mobile number to continue. |

The same wording in Hindi and Gujarati is in `src/lib/templates.ts`. WhatsApp copies of three messages are queued too; they are logged until a WhatsApp Business provider is connected in `src/lib/outbox.ts`.
