import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/page";
import components from "fumadocs-ui/mdx";
import { notFound } from "next/navigation";
import { source } from "../../../lib/source";

type Props = { params: Promise<{ slug?: string[] }> };

export function generateStaticParams() {
  return source.generateParams();
}

async function getGuide({ params }: Props) {
  return source.getPage((await params).slug) ?? notFound();
}

export async function generateMetadata(props: Props) {
  const page = await getGuide(props);
  const title = page.data.title + " · Screenshot Studio Docs";
  const description = page.data.description;
  const url = page.url + "/";
  const images = ["/images/screenshot-studio.jpg"];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, images, type: "article" },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function Guide(props: Props) {
  const { data } = await getGuide(props);
  const Body = data.body;
  return (
    <DocsPage toc={data.toc}>
      <DocsTitle>{data.title}</DocsTitle>
      <DocsDescription>{data.description}</DocsDescription>
      <DocsBody>
        <Body components={components} />
      </DocsBody>
    </DocsPage>
  );
}
