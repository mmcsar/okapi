import { tmpdir } from "os";
import path from "path";

/** En production serverless, /var/task est en lecture seule : on écrit dans le tmp. */
export function okapiDataDir(...parts: string[]) {
  const root =
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
      ? path.join(tmpdir(), "okapi-data")
      : path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
  return parts.length ? path.join(root, ...parts) : root;
}

export function okapiDataFile(name: string) {
  return path.join(okapiDataDir(), name);
}
