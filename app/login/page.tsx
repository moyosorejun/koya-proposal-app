import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Koya Proposals" };

// No sign-up link: accounts are created by an admin in Supabase (public sign-up is off).
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-16">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">Koya Proposals</h1>
        <p className="mt-1 mb-6 text-sm text-zinc-600">Sign in with your Koya Talent account.</p>
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading...</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
