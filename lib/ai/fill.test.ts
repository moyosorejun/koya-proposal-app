import { describe, expect, it } from "vitest";
import { cleanFill, dateInDocument } from "./fill";

const doc = `DISCOVERY CALL NOTES
Client: Sarah Ogunleye, Head of People
Company: Harbourline Hotels
Client email: koyaops+client@gmail.com
Date of call: 30 December 2026
Salesperson: Jordan Ellis
Budget $12,000, agreed fee $9,800.`;

describe("cleanFill keeps client details only when the document states them (D63)", () => {
  it("keeps names, email, company and date found in the document", () => {
    const r = cleanFill(
      { client_name: "Sarah Ogunleye", client_email: "koyaops+client@gmail.com", company_name: "Harbourline Hotels", date_of_call: "2026-12-30", salesperson_name: "Jordan Ellis", estimated_pricing: "$9,800 fixed fee" },
      doc,
      "2027-01-01",
    );
    expect(r.dropped).toEqual([]);
    expect(r.fields).toMatchObject({ client_name: "Sarah Ogunleye", client_email: "koyaops+client@gmail.com", date_of_call: "2026-12-30", estimated_pricing: "$9,800 fixed fee" });
  });
  it("drops a name, email or date the model made up", () => {
    const r = cleanFill({ client_name: "Sarah Smith", client_email: "sarah@harbourline.com", company_name: "Harbourline Hotels Ltd", date_of_call: "2026-12-29", salesperson_name: "Jordan Ellis" }, doc, "2027-01-01");
    expect(r.dropped.sort()).toEqual(["client_email", "client_name", "company_name", "date_of_call"]);
    expect(r.fields).toEqual({ salesperson_name: "Jordan Ellis" });
  });
  it("drops a future or impossible date, and empty or TBD values", () => {
    const r = cleanFill({ client_name: "Amaka Obi", company_name: "Lumen", salesperson_name: "Jordan", date_of_call: "2027-02-30", proposed_timeline: "TBD", project_scope: "" }, "Amaka Obi of Lumen met Jordan. Call on 30 February 2027", "2027-01-01");
    expect(r.dropped).toEqual(["client_email", "date_of_call"]);
    expect(r.fields).toEqual({ client_name: "Amaka Obi", company_name: "Lumen", salesperson_name: "Jordan" });
  });
});

describe("dateInDocument", () => {
  it("finds the common ways a date is written", () => {
    expect(dateInDocument("2026-12-30", "Call: 30/12/2026")).toBe(true);
    expect(dateInDocument("2026-12-30", "on the 30th of December 2026")).toBe(true);
    expect(dateInDocument("2026-12-30", "December 30, 2026")).toBe(true);
    expect(dateInDocument("2026-12-30", "Dec 30 2026")).toBe(true);
    expect(dateInDocument("2026-12-30", "29 December 2026")).toBe(false);
  });
});
