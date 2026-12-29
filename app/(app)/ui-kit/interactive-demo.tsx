"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { useToast } from "@/components/ui/toast";

/** The parts of the UI kit that need a browser: fields, dialog and toasts. */
export function InteractiveDemo() {
  const [open, setOpen] = useState(false);
  const toast = useToast();

  return (
    <>
      <Card title="Fields">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Client name" name="demo_client_name" requiredNote defaultValue="Ada Obi" />
          <Field label="Client email" name="demo_client_email" requiredNote defaultValue="ada@" error="Enter a valid email address, like name@company.com." />
          <Field
            multiline
            label="Project scope"
            name="demo_scope"
            limit={120}
            hint="What the client wants built or delivered."
            defaultValue="Hire three senior engineers for the payments team within one quarter, plus an onboarding plan."
          />
          <PasswordField label="Password" name="demo_password" />
        </div>
      </Card>

      <Card title="Dialog and toasts">
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
          <Button variant="secondary" onClick={() => toast.show("Approved")}>
            Success toast
          </Button>
          <Button variant="secondary" onClick={() => toast.show("Could not send: the email server refused the login. Retry is ready.", "error")}>
            Error toast (stays)
          </Button>
        </div>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Generate with gaps marked?"
          description="Pricing and timeline are missing. Fill them in, or generate with gaps marked."
          actions={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Fill them in
              </Button>
              <Button onClick={() => setOpen(false)}>Generate with gaps</Button>
            </>
          }
        />
      </Card>
    </>
  );
}
