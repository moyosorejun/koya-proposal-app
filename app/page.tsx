import { redirect } from "next/navigation";

// The home page simply opens the proposals list (proxy.ts sends signed-out visitors to /login).
export default function Home() {
  redirect("/proposals");
}
