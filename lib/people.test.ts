import { describe, expect, it } from "vitest";
import { newPersonSchema, roleChangeBlocked } from "./people";

describe("newPersonSchema", () => {
  it("accepts a complete person and lower-cases the email", () => {
    const r = newPersonSchema.safeParse({ fullName: " Tunde Bakare ", email: "KoyaOps+Approver2@gmail.com", role: "approver", password: "temporary-pass-1" });
    expect(r.success && r.data).toEqual({ fullName: "Tunde Bakare", email: "koyaops+approver2@gmail.com", role: "approver", password: "temporary-pass-1" });
  });
  it("refuses a missing name, a bad email, an unknown role and a short password", () => {
    const r = newPersonSchema.safeParse({ fullName: " ", email: "nope", role: "owner", password: "short" });
    expect(r.success).toBe(false);
    const fields = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["fullName", "email", "role", "password"]));
  });
});

describe("roleChangeBlocked", () => {
  it("never lets an admin change their own role", () => {
    expect(roleChangeBlocked("a", "a", "admin", "salesperson")).toMatch(/own role/);
  });
  it("refuses an unknown person and a change to the same role", () => {
    expect(roleChangeBlocked("a", "b", null, "approver")).toMatch(/not found/);
    expect(roleChangeBlocked("a", "b", "approver", "approver")).toMatch(/already an? approver/);
  });
  it("allows a change for someone else", () => {
    expect(roleChangeBlocked("a", "b", "salesperson", "approver")).toBeNull();
  });
});
