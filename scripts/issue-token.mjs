import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const id = randomBytes(16).toString("hex");
const token =
  id +
  "." +
  createHmac("sha256", readFileSync(".invite-signing-key"))
    .update(id)
    .digest("hex");
writeFileSync(process.argv[2], token, { mode: 0o600, flag: "wx" });
