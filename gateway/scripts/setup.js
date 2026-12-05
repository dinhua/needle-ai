// 第一次使用：建立 gateway/.env，並產生一把新的記憶加密金鑰（不會顯示在畫面上）。
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../src/config.js";

const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) {
  console.log(".env 已存在，不會覆蓋。");
} else {
  const template = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const content = template.replace(/^GATEWAY_KEY=.*$/m, `GATEWAY_KEY=${crypto.randomBytes(32).toString("hex")}`);
  fs.writeFileSync(envFile, content, { mode: 0o600 });
  console.log("已建立 .env，並產生新的記憶加密金鑰。遺失這把金鑰，舊記憶就無法解密。");
}
