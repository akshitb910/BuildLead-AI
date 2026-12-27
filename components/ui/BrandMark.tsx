import Link from "next/link";

export default function BrandMark({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5 text-[#F1F5F9] transition-opacity hover:opacity-95"
    >
      <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#5B8CFF] via-[#4F7DF3] to-[#8B5CF6] text-xs font-bold tracking-tight text-white shadow-[0_0_20px_-4px_rgba(91,140,255,0.65)] ring-1 ring-white/15">
        BL
      </span>
      {!compact && (
        <span className="text-[15px] font-semibold tracking-tight text-[#F1F5F9]">
          BuildLead{" "}
          <span className="bg-gradient-to-r from-[#5B8CFF] to-[#38BDF8] bg-clip-text text-transparent">
            AI
          </span>
        </span>
      )}
    </Link>
  );
}
