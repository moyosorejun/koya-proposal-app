import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Initials } from "@/components/ui/person";
import { RefreshButton } from "@/components/ui/refresh-button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import { isRole, type PersonRole } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";
import { AddPersonForm, RoleForm } from "./people-controls";

export const metadata: Metadata = { title: "People | Koya Proposals" };

// D62: the admin adds people and sets their role. Admins only; every change is checked again on the server.
export default function PeoplePage() {
  return (
    <main className="mx-auto w-full max-w-[980px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">People</h1>
      <p className="mt-2 mb-7 max-w-2xl text-soft">
        Who can use the app and what they can do. Salespeople write proposals, approvers sign them off (never their own), and admins manage people and the Health page.
      </p>
      <Suspense fallback={<SkeletonRows rows={4} label="Loading people" />}>
        <People />
      </Suspense>
    </main>
  );
}

const ROLE_CHIP: Record<PersonRole, { tone: "neutral" | "success" | "attention"; label: string }> = {
  salesperson: { tone: "neutral", label: "Salesperson" },
  approver: { tone: "success", label: "Approver" },
  admin: { tone: "attention", label: "Admin" },
};

async function People() {
  const me = await requireAdmin();
  const db = createAdminClient();
  const [profiles, users] = await Promise.all([
    db.from("profiles").select("id, full_name, role, created_at").order("created_at", { ascending: true }),
    db.auth.admin.listUsers({ page: 1, perPage: 200 }).catch(() => ({ data: { users: [] }, error: new Error("unavailable") })),
  ]);

  const list =
    profiles.error || !profiles.data ? (
      <Alert title="The list of people could not be read." action={<RefreshButton />}>
        The database may be unreachable. Check the Health page, then refresh.
      </Alert>
    ) : (
      <ul>
        {profiles.data.map((p) => {
          const role: PersonRole = isRole(p.role) ? p.role : "salesperson";
          const email = users.data?.users.find((u) => u.id === p.id)?.email ?? "Email not available";
          const chip = ROLE_CHIP[role];
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
              <div className="flex min-w-0 items-center gap-3">
                <Initials name={p.full_name} role={role} />
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-ink">
                    {p.full_name} {p.id === me.id && <span className="font-normal text-faint">(you)</span>}
                  </p>
                  <p className="truncate text-[13px] text-soft">{email}</p>
                </div>
                <Chip tone={chip.tone}>{chip.label}</Chip>
              </div>
              <RoleForm id={p.id} role={role} isSelf={p.id === me.id} />
            </li>
          );
        })}
      </ul>
    );

  return (
    <div className="flex flex-col gap-5">
      <Card title={`Team${profiles.data ? ` (${profiles.data.length})` : ""}`}>{list}</Card>
      <Card title="Add a person">
        <p className="mb-4 text-[14px] text-soft">
          Creates their login and sets their role in one step. Give them the temporary password in person; it is never stored in the activity log.
        </p>
        <AddPersonForm />
      </Card>
    </div>
  );
}
