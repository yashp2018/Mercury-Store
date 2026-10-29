import { afterEach, describe, expect, it } from "vitest";
import { parseId, parsePage } from "@/lib/ids";
import { redactedBody, smsTemplateId } from "@/lib/outbox";

describe("SMS template choice (DLT)", () => {
  afterEach(() => {
    delete process.env.MSG91_TEMPLATES;
  });

  it("uses the member's language when registered, else the plain kind", () => {
    process.env.MSG91_TEMPLATES = JSON.stringify({ OTP: "otp-en", "OTP:gu": "otp-gu" });
    expect(smsTemplateId("OTP", "gu")).toBe("otp-gu");
    expect(smsTemplateId("OTP", "hi")).toBe("otp-en");
    expect(smsTemplateId("OTP", null)).toBe("otp-en");
  });

  it("returns nothing for kinds without a template or a broken setting", () => {
    process.env.MSG91_TEMPLATES = JSON.stringify({ OTP: "otp-en" });
    expect(smsTemplateId("WELCOME", "en")).toBeUndefined();
    expect(smsTemplateId(null, "en")).toBeUndefined();
    process.env.MSG91_TEMPLATES = "{not json";
    expect(smsTemplateId("OTP", "en")).toBeUndefined();
  });
});

describe("one-time codes in the admin message log", () => {
  it("hides login OTPs and delivery codes, and nothing else", () => {
    expect(redactedBody({ body: "482913 is your Mercury Alliance OTP.", template: "OTP", vars: { code: "482913" } })).toBe("•••••• is your Mercury Alliance OTP.");
    expect(
      redactedBody({ body: "Delivery code: Share 120045 with the outlet. Order DO0000012.", template: "DELIVERY_OTP", vars: { code: "120045", orderNo: "DO0000012" } }),
    ).toBe("Delivery code: Share •••••• with the outlet. Order DO0000012.");
    // A stored message whose variables were lost still has any 6-digit number hidden.
    expect(redactedBody({ body: "OTP 556677 for login", template: "OTP", vars: null })).toBe("OTP •••••• for login");
    const welcome = "Welcome to Mercury Alliance: Your ID is MA0000123.";
    expect(redactedBody({ body: welcome, template: "WELCOME", vars: { code: "MA0000123" } })).toBe(welcome);
  });
});

describe("ids from URLs and forms", () => {
  it("accepts only whole numbers that fit the database", () => {
    expect(parseId("42")).toBe(42);
    expect(parseId(" 7 ")).toBe(7);
    for (const bad of ["", "0", "-1", "1.5", "1e3", "abc", "2147483648", "99999999999", null, undefined]) expect(parseId(bad)).toBeNull();
    expect(parsePage("1e21")).toBe(1);
    expect(parsePage("3")).toBe(3);
    expect(parsePage("999999999")).toBe(100_000);
  });
});
