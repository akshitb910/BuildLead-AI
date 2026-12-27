import BrandMark from "@/components/ui/BrandMark";
import Link from "next/link";

export default function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-[#263247]/80 bg-[#0A0F1B]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <BrandMark href="/" />
          <p className="mt-2.5 max-w-sm text-xs leading-5 text-[#718096]">
            AI-powered B2B project intelligence, product-to-project matching,
            and public contact research for manufacturers and suppliers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#A1AEC2]">
          <Link href="/pricing" className="transition-colors hover:text-[#F1F5F9]">
            Pricing
          </Link>
          <Link href="/download" className="transition-colors hover:text-[#F1F5F9]">
            Android App
          </Link>
          <Link href="/contact" className="transition-colors hover:text-[#F1F5F9]">
            Contact
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-[#F1F5F9]">
            Privacy
          </Link>
          <Link href="/terms" className="transition-colors hover:text-[#F1F5F9]">
            Terms
          </Link>
        </div>
      </div>
    </footer>
  );
}
