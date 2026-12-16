import { HomeLink } from "./home-link";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { source } from "../../lib/source";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <DocsLayout
      tree={source.pageTree}
      slots={{ navTitle: HomeLink }}
      githubUrl="https://github.com/bernaferrari/screenshot-studio"
      themeSwitch={{ mode: "light-dark" }}
    >
      {children}
    </DocsLayout>
  );
}
