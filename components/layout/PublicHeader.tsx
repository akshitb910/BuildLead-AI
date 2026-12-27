import BrandMark from "@/components/ui/BrandMark";
import Link from "next/link";

export default function PublicHeader({
  isSignedIn = false,
}: {
  isSignedIn?: boolean;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#263247]/80 bg-[#080B14]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <BrandMark href="/" />

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-sm font-medium text-[#A1AEC2] md:flex"
        >
          <Link
            href="/#how-it-works"
            className="transition-colors duration-150 hover:text-[#F1F5F9]"
          >
            Product
          </Link>
          <Link
            href="/pricing"
            className="transition-colors duration-150 hover:text-[#F1F5F9]"
          >
            Pricing
          </Link>
          <Link
            href="/download"
            className="transition-colors duration-150 hover:text-[#F1F5F9]"
          >
            Android App
          </Link>
          <Link
            href="/contact"
            className="transition-colors duration-150 hover:text-[#F1F5F9]"
          >
            Contact
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href={isSignedIn ? "/dashboard" : "/login"}
            className="rounded-lg px-3 py-2 text-sm font-medium text-[#A1AEC2] transition-colors duration-150 hover:bg-[#151D2E] hover:text-[#F1F5F9]"
          >
            {isSignedIn ? "Workspace" : "Sign In"}
          </Link>
          <Link
            href={isSignedIn ? "/dashboard" : "/login"}
            className="btn-primary px-4 py-2 text-sm"
          >
            {isSignedIn ? "Open Dashboard" : "Start Free"}
          </Link>
        </div>
      </div>
    </header>
  );
}
