// 記憶加密：AES-256-GCM，每份負載用新的隨機 IV，並以 identityId 作為附加驗證資料（AAD），
// 讓密文綁定在特定身分上：同一份密文搬到別的身分底下會解密失敗。
//
// 負載格式：[格式版本 1 byte][IV 12 bytes][驗證標籤 16 bytes][密文]
// 鏈上承諾 = keccak256(整個負載)。對密文雜湊，不洩漏明文，也無法用字典猜測。
import crypto from "node:crypto";
import { keccak256 } from "ethers";
import { ValidationError } from "./errors.js";

const FORMAT_VERSION = 1;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const HEADER_LENGTH = 1 + IV_LENGTH + TAG_LENGTH;

export function parseKey(hex) {
  const key = Buffer.from(String(hex || "").replace(/^0x/, ""), "hex");
  if (key.length !== 32) throw new Error("GATEWAY_KEY 必須是 32 bytes（64 個十六進位字元）。請執行 npm run setup。");
  return key;
}

export function assertBytes32(value, name = "identityId") {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new ValidationError(`${name} 必須是 0x 開頭的 32 bytes 十六進位字串`);
  }
  return value.toLowerCase();
}

const aadOf = (identityId) => Buffer.from(assertBytes32(identityId).slice(2), "hex");

export function encryptBlob(key, identityId, plaintext) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aadOf(identityId));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.from([FORMAT_VERSION]), iv, cipher.getAuthTag(), ciphertext]);
}

/** 解密並驗證 GCM 標籤；金鑰、身分或內容不符都會丟出錯誤。 */
export function decryptBlob(key, identityId, blob) {
  if (blob.length < HEADER_LENGTH || blob[0] !== FORMAT_VERSION) throw new Error("不支援的密文格式");
  const iv = blob.subarray(1, 1 + IV_LENGTH);
  const tag = blob.subarray(1 + IV_LENGTH, HEADER_LENGTH);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(aadOf(identityId));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(blob.subarray(HEADER_LENGTH)), decipher.final()]);
}

export const commitmentOf = (blob) => keccak256(blob);
