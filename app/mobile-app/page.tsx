import { redirect } from "next/navigation";

export default function MobileAppRedirectPage() {
  redirect("/login");
}
