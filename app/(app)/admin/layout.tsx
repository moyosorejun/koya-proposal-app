// The admin area (D62) sits on a slightly darker page, with a band naming it, so an admin always
// knows they are in the site console and not in the sales workspace.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#ebe9e2]">
      <div className="border-b border-line-strong bg-[#e2e0d8] px-5 py-2 text-[12.5px] font-semibold tracking-[0.04em] text-soft uppercase sm:px-10">Admin console · site, people and health</div>
      {children}
    </div>
  );
}
