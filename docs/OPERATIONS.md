# Daily and weekly routine

What your team does in the admin panel, and when. Each role sees only its own menus:

| Role | Can do |
|---|---|
| **Finance** | Payments, refunds, payouts, PINs, reports; cancel a booking in its cancellation window; grant an extension |
| **Operations** | KYC, outlets, deliveries, stock, products; correct a member's name, mobile, PAN and email; block a member; grant an extension |
| **Support** | Tickets and content; look up members and bookings and view a member's portal read-only (for 30 minutes at a time) |
| **Super Admin** | Everything, including moving a member to another sponsor, wallet adjustments, plan settings, staff accounts, the audit log and tools |

Staff see only the documents their role needs: KYC papers for Operations, payment proofs for Finance, ticket attachments for Support. Login OTPs and delivery codes are never shown in the admin panel.

## Every morning (about 15 minutes)

1. **Dashboard.** Check the "Needs attention" list and that there is no warning about the worker or a failed closing.
2. **Daily closing** (Finance or Operations). Yesterday's closing should show *Completed* with its totals. If it failed, the error is shown; fix the cause and press *Retry*.
3. **Payment approvals** (Finance). For each bank transfer or outlet collection, find the amount and UTR in the bank statement, then *Approve*. If it is not in the statement, *Reject* with a clear reason; the member is told by SMS.
4. **KYC review** (Operations). Open each document. Approve only when the PAN and Aadhaar are readable and the names match. If the bank account was not verified automatically, compare the account number, IFSC and name shown with the cheque or passbook photo and tick the box before approving. Otherwise send it back with what to fix.
5. **Refunds** (Finance). Gateway refunds go out automatically. Bank refunds (lapsed bookings, transfers) are listed here: pay them from the bank, then record the UTR.
6. **Support.** Reply to tickets older than a day. Members are promised a first reply within 48 hours.

## Deliveries (Operations, daily)

- **Deliveries** lists every open order with its outlet and target date. Overdue orders are marked. Call the outlet, or reassign the order to another outlet.
- At handover the outlet enters the customer's 6-digit delivery code. After 5 wrong codes the code stops working; the outlet (or you) sends the customer a new one from the order page.
- **Stock** shows scooters at each outlet and in transit. Dispatch factory stock to the warehouse here; outlets confirm receipt themselves.
- **Outlets**: approve new applications, record the investment received to activate an outlet, set its parent outlet and the pincodes it serves, and tick the onboarding checklist.

## Every week

| Day | Who | What |
|---|---|---|
| Monday morning | automatic | After Sunday's closing the worker creates the payout batch: TDS deducted, lines for every wallet above ₹500 with approved KYC |
| Monday–Tuesday | Finance | **Payouts** → open the batch. *Hold* any line you want to check first: held lines are left out of the bank file until you release them. *Cancel* returns the amount to the wallet. |
| Tuesday | Finance | *Export NEFT file* and upload it to your bank's bulk-payment portal |
| Wednesday | Finance | When the bank confirms, upload its result file (Reference, UTR, Status, Reason). Paid lines notify members with the UTR; failed lines go back to the wallet. |

## Every quarter

- **Reports → TDS** gives gross income and TDS by PAN for the quarter, for your CA to file Form 26Q and issue Form 16A.
- Deposit the TDS deducted by the 7th of the following month (your CA will confirm the due dates).

## Changing the plan

**Plan settings** (Super Admin). Each change asks for an "effective from" date and a note. Closings before that date keep the old values. The audit log records who changed what. Tell members before any change takes effect, and update the business plan wording if needed; the business plan page reads the current numbers automatically.

## Demo clock (demo mode only)

**Tools** can move the clock forward and simulate joins, so staff can practise approvals, closings and payouts on a copy of the system. It is switched off when `DEMO_MODE=false`.
