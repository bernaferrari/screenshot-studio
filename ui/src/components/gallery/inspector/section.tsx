import type { ReactNode } from "react";

/** One titled part of the inspector. */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 border-b px-5 py-5 last:border-b-0">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold">
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
