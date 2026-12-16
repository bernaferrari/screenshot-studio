import { copyFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const { projectId, orgId } = JSON.parse(
  readFileSync("../landing/.vercel/project.json", "utf8"),
);
copyFileSync("vercel.json", "out/vercel.json");
execFileSync("vercel", ["deploy", "--prod", "--yes", "--archive=tgz"], {
  cwd: "out",
  env: { ...process.env, VERCEL_PROJECT_ID: projectId, VERCEL_ORG_ID: orgId },
  stdio: "inherit",
});
