# Mercury Alliance plan rules, as built

This is exactly what the software does. Every number in **bold** is a setting in **Admin → Plan settings** and can be changed with an "effective from" date; a change applies to closings on and after that date and never rewrites history. The automated tests in `tests/engine.test.ts` check each rule below.

## 1. Joining

- Registering an ID is free. One ID per PAN card and per mobile number. Members must be 18 or older and accept the current terms and conditions (each acceptance is stored with its version, date and IP address).
- A new member joins through a sponsor's link for **Team A** or **Team B**, or types the sponsor's ID (they then join the sponsor's chosen default team). Without a sponsor, the company ID is the sponsor.
- The ID becomes **ACTIVE** when the booking amount of **₹15,000** is paid: online (Razorpay), by bank transfer or UPI with a receipt (finance approves it), or with an activation PIN bought at an outlet.
- One booking, and so one scooter, per ID.

## 2. The cancellation window and placement

- For **7 days** after the booking payment is confirmed, the member can cancel and get everything back. Gateway payments are refunded to the card or UPI; others by bank transfer from finance. The ID returns to FREE.
- When the 7 days end, the booking is locked and the member is placed in the tree:
  - at the very bottom of the **outer edge** of the sponsor's chosen team (the extreme left of Team A, or the extreme right of Team B), below everything already there;
  - in the order their windows ended, so placement is fair and repeatable.
- If the sponsor has not been placed yet (has not booked, or is still in their own window), the new member waits and is placed right after the sponsor. If the sponsor is still not placed after **60 days**, the member moves to the nearest placed person above the sponsor, who becomes their sponsor. Both people are told.
- A booking starts **counting** for the people above it at the moment it is locked (the "commission trigger"; it can be changed to "when fully paid").

## 3. The scooter: balance or E-Scooty Bonus

- The DLX costs **₹1,35,000**. After the booking amount, **₹1,20,000** is due within **12 months**, in instalments of at least **₹1,000**. Reminders go out at **9, 11 and 12 months**. An admin may grant **one** extension of **3 months**.
- **E-Scooty Bonus:** when **9** of the member's personal referrals are counted (in either team, any mix), the whole balance is waived at the next midnight closing. Anything already paid towards the balance is credited back to the wallet. Deactivated referrals do not count. A member who has already paid in full does not also get the bonus.
- When the balance is paid in full or waived, a delivery order is created and assigned to an outlet by the member's pincode (Easy Outlet, then Smart Showroom, then the district, then the state). The delivery target is **7 days**.
- If the deadline passes with a balance due, the booking **lapses** and the member's income is paused (pairs formed meanwhile are forfeited, not stored). Paying the full balance reactivates the ID. Alternatively the member may ask for a refund of everything paid; the ID is then deactivated for good, and income already paid is not taken back.

## 4. Sales Matching Bonus

Every midnight the closing adds the day's newly counted bookings to each person above them: to their Team A count if the booking is in their left team, Team B if in their right team.

- A **pair** is one booking in Team A matched with one in Team B. It pays **₹1,500**.
- The **first pair** needs **2:1 or 1:2** (two on one side, one on the other). After that every pair is 1:1.
- Pairs are paid only after the member has at least **1** counted personal referral in **each** team. Until then bookings keep accumulating.
- At most **10** pairs a day are paid (₹15,000). Pairs above the cap are **flushed**: not paid and not carried forward.
- Unmatched bookings carry forward with no time limit.
- Only ACTIVE IDs are paid. For a lapsed or blocked ID, pairs formed that day are forfeited.

**Example** (Team A : Team B new bookings per day, member already qualified)

| Day | New A : B | Paid pairs | Income | Carry A : B |
|---|---|---|---|---|
| 1 | 2 : 1 | 1 (first pair, 2:1) | ₹1,500 | 0 : 0 |
| 2 | 3 : 3 | 3 | ₹4,500 | 0 : 0 |
| 3 | 15 : 12 | 10 (12 formed, 2 flushed) | ₹15,000 | 3 : 0 |
| 4 | 1 : 4 | 4 | ₹6,000 | 0 : 0 |

## 5. Spill Matching Bonus

- Each member receives **15%** of the Sales Matching Bonus actually paid that day to the people they personally sponsored (first level only).
- Paid only while the member's own ID is ACTIVE. It is not limited by the member's own daily pair cap.

## 6. Lifetime Award-Reward

One-time rewards when the member's total counted bookings reach both numbers. Totals are cumulative from the day the member joined. Each level is given once; a member who jumps past several levels gets each of them. A lapsed member gets missed levels after reactivation.

| Level | Team A : Team B | Reward |
|---|---|---|
| 1 | 10 : 10 | ₹5,000 |
| 2 | 35 : 35 | ₹10,000 |
| 3 | 85 : 85 | ₹20,000 |
| 4 | 175 : 175 | ₹50,000 |
| 5 | 500 : 500 | ₹1,00,000 |
| 6 | 1,000 : 1,000 | ₹2,50,000 |
| 7 | 2,000 : 2,000 | ₹4,00,000 |
| 8 | 5,000 : 5,000 | ₹10,00,000 |
| 9 | 15,000 : 15,000 | ₹25,00,000 |
| 10 | 30,000 : 30,000 | ₹50,00,000 |
| 11 | 1,00,000 : 1,00,000 | ₹1,00,00,000 |

A level can instead be a physical reward (for example a trip or a car); it then appears in Admin → Awards for dispatch.

## 7. Midnight closing

- Runs every night just after midnight India time for the day that ended, in this order: final placements, lapses, new counts, matching, spill, awards, scooter bonuses, notifications.
- Each day closes exactly once. If the server was down, the missed days are closed one by one in order, each with its own daily cap.
- Every credit is written once (idempotent), so a retried closing never pays twice. Admin → Daily closing shows each day's totals and a per-member CSV.

## 8. Wallet and weekly payouts

- Income goes to the member's wallet. Weeks run **Monday to Sunday**.
- After Sunday's closing, the payout batch is created: **TDS** is deducted on the week's taxable income (placeholder **2%** on each income type, to be confirmed by your CA), an optional **admin charge** (0% today), and every wallet with at least **₹500**, approved KYC and a verified bank account gets a payout line. Smaller balances roll over.
- Finance exports the NEFT file on Tuesday, the bank pays on **Wednesday**, and finance uploads the bank's result file. Paid lines notify the member with the UTR; failed lines return the money to the wallet.
- Changing a bank account sends KYC back for review and holds the next payout for 48 hours.

## 9. Outlets

| Outlet | Investment | Earns per scooter delivered |
|---|---|---|
| Easy Outlet | ₹5 lakh | **₹4,000** for its own deliveries |
| Smart Showroom | ₹10 lakh | **₹6,000** for its own deliveries, plus **₹2,000** for each delivery by its Easy Outlets |
| Warehouse Outlet | ₹50 lakh | **₹1,000** for each delivery in its network |

- Commission is credited when the outlet completes the handover in its portal: the customer's 6-digit delivery code, a photo of the customer with the scooter, the signed delivery note and the tax invoice.
- Outlets are paid weekly with the same TDS, minimum and KYC rules as members.
- Stock moves Factory → Warehouse → Smart Showroom → Easy Outlet; every scooter is tracked by chassis number and each move is confirmed by the receiving outlet.
- Outlets can record balance payments made at their counter (finance confirms them after the money reaches the company) and sell activation PINs for the booking amount. The outlet records the buyer's mobile number first; the PIN code then appears in its portal, and only that mobile number can use it.

## 10. Other settings

| Setting | Default |
|---|---|
| Delivery target after the bonus | 7 days |
| Support: first reply / resolution | 48 hours / 30 days |
| Pre-launch banner on the website | Off |
