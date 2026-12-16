"use client";

import type { ComponentProps } from "react";

// The landing page is static HTML outside the Next.js router.
export function HomeLink(props: ComponentProps<"a">) {
  return (
    <a {...props} href="/">
      <img src="/icon.svg" alt="" width={26} height={26} />
      Screenshot Studio
    </a>
  );
}
