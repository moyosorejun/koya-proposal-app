import { BrandMark } from "@/components/ui/icons";

// E32: a wrong token shows a plain, polite page that says nothing about any proposal.
export default function ProposalNotFound() {
  return (
    <main className="flex flex-1 items-center justify-center bg-page px-5 py-20">
      <div className="max-w-md text-center">
        <p className="inline-flex items-center gap-2 text-[15px] font-bold text-ink">
          <BrandMark className="text-primary" /> Koya Talent
        </p>
        <h1 className="mt-5 font-serif text-[28px] font-medium text-ink">We could not find this proposal</h1>
        <p className="mt-2 text-soft">Check that the link is complete, or reply to the email you received and we will help.</p>
      </div>
    </main>
  );
}
