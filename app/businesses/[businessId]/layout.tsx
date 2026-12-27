import type { ReactNode } from "react";

/**
 * Business workspace shell inheriting the unified BuildLead AI midnight dark canvas.
 */
export default function BusinessWorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="animate-page-in min-h-screen text-[#F1F5F9]">
      {children}
    </div>
  );
}
