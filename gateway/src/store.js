// 鏈下密文儲存：以鏈上承諾當檔名（內容定址）。不需要資料庫：
// 版本表以鏈上為準，Gateway 依鏈上承諾找檔案，再重算雜湊核對。
import fs from "node:fs";
import path from "node:path";
import { assertBytes32, commitmentOf } from "./crypto.js";

export class BlobStore {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
  }

  #file(commitment) {
    return path.join(this.dir, `${assertBytes32(commitment, "commitment")}.bin`);
  }

  /** 存入密文，回傳它的承諾（= 檔名）。 */
  put(blob) {
    const commitment = commitmentOf(blob);
    fs.writeFileSync(this.#file(commitment), blob);
    return commitment;
  }

  get(commitment) {
    const file = this.#file(commitment);
    return fs.existsSync(file) ? fs.readFileSync(file) : null;
  }

  isTampered(commitment) {
    return fs.existsSync(`${this.#file(commitment)}.orig`);
  }

  /** Demo 用：翻轉密文最後一個 byte 模擬竄改，原檔備份成 .orig。 */
  tamper(commitment) {
    const file = this.#file(commitment);
    const blob = this.get(commitment);
    if (!blob) return false;
    if (!this.isTampered(commitment)) fs.copyFileSync(file, `${file}.orig`);
    blob[blob.length - 1] ^= 0xff;
    fs.writeFileSync(file, blob);
    return true;
  }

  /** Demo 用：還原竄改前的檔案。 */
  restore(commitment) {
    const file = this.#file(commitment);
    if (!this.isTampered(commitment)) return false;
    fs.renameSync(`${file}.orig`, file);
    return true;
  }
}
