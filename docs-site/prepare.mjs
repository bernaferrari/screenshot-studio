import { guideBundle } from "../scripts/guide-bundle.mjs";
import { cp, mkdir, readFile, writeFile, rm } from "node:fs/promises";

const sections = {
  "Get started": {
    setup: [
      "Set up a project",
      "Import screenshots, choose a platform and configure your first gallery.",
    ],
    editor: [
      "Use the editor",
      "Arrange cards, edit copy and preview your listing at store size.",
    ],
  },
  "Capture and publish": {
    capture: [
      "Capture screens",
      "Record a repeatable tour of your app on Android or iOS.",
    ],
    "languages-and-export": [
      "Languages and export",
      "Localize your cards and render store assets for each language.",
    ],
  },
  Design: {
    playbook: [
      "Design playbook",
      "Choose a sequence, write headlines and make each screen easy to read.",
    ],
    themes: [
      "Themes",
      "Choose a built-in look or create your own with CSS and JavaScript.",
    ],
    icons: ["App icons", "Create app icons and export them at platform sizes."],
  },
  Development: {
    agents: [
      "AI agents",
      "Connect your coding assistant to the studio and review the images it produces.",
    ],
    development: ["Contributing", "Build and test Screenshot Studio locally."],
  },
};

for (const dir of ["content", "public"]) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir);
}
// Only publish the landing assets, never local Vercel configuration.
for (const file of [
  "index.html",
  "site.js",
  "style.css",
  "images",
  "icon.svg",
  "icon-180.png",
  "icon-48.png",
  "icon-512.png",
  "robots.txt",
]) {
  await cp("../landing/" + file, "public/" + file, { recursive: true });
}
// Preserve previously shared image URLs without tracking duplicate files.
await cp("../docs/images/hero.jpg", "public/images/share.jpg");
await cp("../landing/images/gallery.webp", "public/images/galleryfinal.webp");
const index = await readFile("../llms.txt", "utf8");
await writeFile("public/llms.txt", index
  .replaceAll("](studio/llms-full.txt)", "](/llms-full.txt)")
  .replace(/\]\((studio\/|themes\/|README.md)/g, "](https://unpkg.com/screenshot-studio/$1"));
await cp("../skills/store-screenshots/SKILL.md", "public/skills/store-screenshots/SKILL.md");
await mkdir("public/docs");
await cp("quick-start.mdx", "content/index.mdx");
const pages = ["index"];
const routes = ["/", "/docs/"];
for (const [section, guides] of Object.entries(sections)) {
  pages.push("---" + section + "---");
  for (const [slug, [title, description]] of Object.entries(guides)) {
    const raw = await readFile("../docs/" + slug + ".md", "utf8");
    await writeFile("public/docs/" + slug + ".md", raw);
    for (const [, file] of raw.matchAll(/<img src="images\/([^"]+)"/g)) {
      await cp("../docs/images/" + file, "public/guide-images/" + file);
    }
    const body = raw
      .replace(/^# .+\n/, "")
      .replace(
        /<p align="center">\s*<img src="images\/([^"]+)" width="[^"]+" alt="([^"]+)">\s*<\/p>/g,
        "![$2](/guide-images/$1)",
      )
      .replace(/\]\(([\w-]+)\.md(?=[)#])/g, "](/docs/$1/")
      .replaceAll("](../llms.txt)", "](/llms.txt)")
      .replaceAll("](https://unpkg.com/screenshot-studio/studio/llms-full.txt)", "](/llms-full.txt)")
      .replaceAll("](../skills/", "](/skills/");
    await writeFile(
      "content/" + slug + ".md",
      "---\ntitle: " +
        title +
        "\ndescription: " +
        description +
        "\n---\n" +
        body,
    );
    pages.push(slug);
    routes.push("/docs/" + slug + "/");
  }
}
await writeFile("public/llms-full.txt", guideBundle());
await writeFile("content/meta.json", JSON.stringify({ pages }));
const sitemap = await readFile("../landing/sitemap.xml", "utf8");
await writeFile(
  "public/sitemap.xml",
  sitemap.replace(
    /<url>[\s\S]+?<\/url>/,
    routes
      .map(
        (route) =>
          "<url><loc>https://screenshot-studio-free.vercel.app" +
          route +
          "</loc></url>",
      )
      .join("\n  "),
  ),
);
