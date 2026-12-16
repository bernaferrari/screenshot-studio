# Screenshot Studio website

Run `npm ci` and `npm run build` in this directory. Serve `out/` with a static HTTP server to preview the complete site. For example, run `python3 -m http.server 8080 --directory out`.

Edit the landing page in `../landing/`, the quick start in `quick-start.mdx` and the guides in `../docs/`. Add new guide titles and descriptions to `prepare.mjs`. The build generates the sidebar, rewrites guide links, copies public assets and creates the sitemap. Restart `npm run dev` after changing the Markdown sources.

To publish both parts together, run `npm run deploy` here with the Vercel CLI signed in and `../landing/` linked to the Screenshot Studio project. Deploying the landing directory alone would remove the docs.
