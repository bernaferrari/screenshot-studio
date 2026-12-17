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
  const alt =
    "Screenshot Studio with five store screenshots for QuietGuard, WiFi Weakspot, Calcula, Keepout, and Wordkeep.";
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: "Screenshot Studio",
      images: [
        {
          url: "/images/screenshot-studio.jpg?v=2",
          width: 1200,
          height: 630,
          alt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: "/images/screenshot-studio-x.jpg?v=2", alt }],
    },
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
