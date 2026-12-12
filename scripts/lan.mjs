import { networkInterfaces } from "node:os";
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";

const ips = Object.values(networkInterfaces())
  .flat()
  .filter(
    (a) =>
      a.family === "IPv4" &&
      !a.internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
  )
  .map((a) => a.address);
const key = process.env.LAN_KEY ?? ".lan/key.pem";
const cert = process.env.LAN_CERT ?? ".lan/cert.pem";
const tls =
  !process.argv.includes("--http") && existsSync(key) && existsSync(cert);
const port = process.env.PORT ?? "3000";
const args = ["dev", "-H", "0.0.0.0", "-p", port];
const identity = tls ? new X509Certificate(readFileSync(cert)) : null;
if (tls) {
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
  "0.0.0.0 で全IPv4インターフェースに公開します。信頼するLANでのみ使用してください。",
);
for (const ip of ips) {
  console.log(
    (tls ? "https" : "http") + "://" + ip + ":" + port,
    identity && !identity.checkIP(ip) ? "（証明書の対象外）" : "",
  );
}
if (!tls)
  console.log(
    "スマホのカメラにはHTTPSが必要です。npm run cert:lan -- <LANのIPv4> で証明書を準備してください。",
  );
const result = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", ...args],
  { stdio: "inherit", env: { ...process.env, STUDIO_LAN_IPS: ips.join(",") } },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
