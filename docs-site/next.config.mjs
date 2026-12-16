import { createMDX } from "fumadocs-mdx/next";

export default createMDX()({
  output: "export",
  outputFileTracingRoot: import.meta.dirname,
  trailingSlash: true,
  images: { unoptimized: true },
});
