import { execFileSync } from "node:child_process";
import { existsSync, unlinkSync, mkdirSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
const host = process.argv[2];
if (
  !Object.values(networkInterfaces())
    .flat()
    .some((a) => a.address === host && a.family === "IPv4" && !a.internal)
)
  throw Error("このPCのLAN IPv4アドレスを指定してください");
const bin = "C:/Program Files/Git/usr/bin/openssl.exe";
const openssl = (...args) =>
  execFileSync(existsSync(bin) ? bin : "openssl", args, { cwd: ".lan" });
mkdirSync(".lan", { recursive: true, mode: 0o700 });
if (["key.pem", "cert.pem", "ca.crt"].some((f) => existsSync(".lan/" + f)))
  throw Error("既存の .lan を退避してから再実行してください");
openssl("genrsa", "-out", "issuer.pem", "2048");
try {
  openssl(
    "req",
    "-new",
    "-x509",
    "-key",
    "issuer.pem",
    "-days",
    "30",
    "-subj",
    "/CN=File Studio Local Dev CA",
    "-addext",
    "basicConstraints=critical,CA:TRUE,pathlen:0",
    "-addext",
    "keyUsage=critical,keyCertSign,cRLSign",
    "-out",
    "ca.crt",
  );
  openssl(
    "req",
    "-new",
    "-nodes",
    "-newkey",
    "rsa:2048",
    "-keyout",
    "key.pem",
    "-subj",
    "/CN=" + host,
    "-out",
    "dev.csr",
  );
  writeFileSync(
    ".lan/ext.cnf",
    "subjectAltName=IP:" +
      host +
      "\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n",
  );
  openssl(
    "x509",
    "-req",
    "-in",
    "dev.csr",
    "-CA",
    "ca.crt",
    "-CAkey",
    "issuer.pem",
    "-set_serial",
    "1",
    "-days",
    "29",
    "-extfile",
    "ext.cnf",
    "-out",
    "cert.pem",
  );
} finally {
  unlinkSync(".lan/issuer.pem");
}
console.log(
  openssl(
    "verify",
    "-CAfile",
    "ca.crt",
    "-verify_ip",
    host,
    "cert.pem",
  ).toString(),
);
console.log(
  openssl(
    "x509",
    "-in",
    "ca.crt",
    "-noout",
    "-fingerprint",
    "-sha256",
  ).toString(),
);
