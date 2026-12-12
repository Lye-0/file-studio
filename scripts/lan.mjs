import { networkInterfaces } from "node:os";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const ips = Object.values(networkInterfaces())
  .flat()
  .filter(
    (a) =>
      a.family === "IPv4" &&
      !a.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
  )
  .map((a) => a.address);
const host =
  process.argv.slice(2).find((arg) => !arg.startsWith("--")) ??
  (ips.length === 1 ? ips[0] : undefined);
if (!ips.includes(host)) {
  console.error("利用するLANのIPを指定してください。候補", ips);
  process.exit(1);
}
const tls = !process.argv.includes("--http");
const port = process.env.PORT ?? "3000";
const args = ["dev", "-H", host, "-p", port];
if (tls) {
  const key = process.env.LAN_KEY ?? join(".lan", "key.pem");
  const cert = process.env.LAN_CERT ?? join(".lan", "cert.pem");
  if (!existsSync(key) || !existsSync(cert))
    throw Error(
      "先に npm run cert:lan -- " +
        host +
        " を実行するか LAN_KEY と LAN_CERT を指定してください",
    );
  args.push(
    "--experimental-https",
    "--experimental-https-key",
    key,
    "--experimental-https-cert",
    cert,
  );
}
await import("./sync-ffmpeg.mjs");
await import("./sync-vips.mjs");
await import("./sync-pdf.mjs");
console.log(
  "信頼するLANでのみ使用してください。",
  (tls ? "https" : "http") + "://" + host + ":" + port,
);
const result = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", ...args],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
