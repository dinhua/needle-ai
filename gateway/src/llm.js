// 模型轉接：每個 Agent 背後接哪一家的模型。
//   codex   用電腦上的 Codex（以 ChatGPT 帳號登入，例如 Plus），不需要 API 金鑰
//   gemini / grok / groq / openai   OpenAI 相容的 chat/completions API，需要金鑰
// 金鑰只從 gateway/.env 讀，不會回傳給前端。
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PROVIDERS = Object.freeze({
  codex: { label: "ChatGPT", company: "OpenAI", via: "Codex（ChatGPT 帳號）" },
  gemini: {
    label: "Gemini",
    company: "Google",
    via: "Gemini API",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    defaultModel: "gemini-3.1-flash-lite",
  },
  grok: {
    label: "Grok",
    company: "xAI",
    via: "Grok API",
    baseUrl: "https://api.x.ai/v1",
    keyEnv: "XAI_API_KEY",
    modelEnv: "XAI_MODEL",
    defaultModel: "grok-4.7",
    // grok-4.7 預設會想很久（high）；Demo 要快，預設 low（這個模型不能完全關掉思考）
    extraBody: (env) => ({ reasoning_effort: env.XAI_REASONING_EFFORT || "low" }),
  },
  groq: {
    label: "Groq",
    company: "Groq",
    via: "Groq API",
    baseUrl: "https://api.groq.com/openai/v1",
    keyEnv: "GROQ_API_KEY",
    modelEnv: "GROQ_MODEL",
    defaultModel: "llama-3.3-70b-versatile",
  },
  openai: {
    label: "OpenAI API",
    company: "OpenAI",
    via: "OpenAI API",
    baseUrl: "https://api.openai.com/v1",
    keyEnv: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    defaultModel: "gpt-5-mini",
  },
});

export class ModelError extends Error {
  constructor(message, { status = 502, code = "MODEL_ERROR" } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * 依設定決定 Agent 用哪個模型。需要金鑰的供應商沒填金鑰時，改用 Codex，並記下原因讓畫面標示。
 * @returns {{provider: string, label: string, company: string, via: string, model: string|null, fallback: string|null}}
 */
export function resolveModel(wanted, env = process.env) {
  const id = (wanted || "codex").toLowerCase();
  const spec = PROVIDERS[id];
  if (!spec) throw new Error(`不支援的模型供應商：${wanted}（可用：${Object.keys(PROVIDERS).join("、")}）`);
  if (spec.keyEnv && !env[spec.keyEnv]) {
    return { ...describe("codex", null), fallback: `${spec.label} 尚未設定金鑰，暫用 ChatGPT` };
  }
  return describe(id, spec.modelEnv ? env[spec.modelEnv] || spec.defaultModel : env.CODEX_MODEL || null);
}

function describe(id, model) {
  const { label, company, via } = PROVIDERS[id];
  return { provider: id, label, company, via, model, fallback: null };
}

/** 建立呼叫模型的函式：complete({ system, user, schema? }) → { text, model } */
export function createModelClient(resolved, { env = process.env, fetchImpl = fetch, codexRunner = runCodex } = {}) {
  if (resolved.provider === "codex") {
    return {
      ...resolved,
      complete: ({ system, user, schema }) => codexRunner({ prompt: `${system}\n\n${user}`, schema, model: resolved.model }),
    };
  }
  const spec = PROVIDERS[resolved.provider];
  return {
    ...resolved,
    complete: async ({ system, user, schema }) => {
      const timeoutMs = 45_000;
      const res = await fetchImpl(`${spec.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${env[spec.keyEnv]}` },
        body: JSON.stringify({
          model: resolved.model,
          messages: [
            { role: "system", content: schema ? `${system}\n只輸出 JSON，不要加任何其他文字。` : system },
            { role: "user", content: user },
          ],
          ...(schema ? { response_format: { type: "json_object" } } : {}),
          ...(spec.extraBody ? spec.extraBody(env) : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      }).catch((error) => {
        if (error?.name === "TimeoutError" || error?.name === "AbortError")
          throw new ModelError(`${spec.label} 超過 ${timeoutMs / 1000} 秒沒有回應，可能暫時忙碌，請再試一次`, { status: 504, code: "MODEL_TIMEOUT" });
        throw new ModelError(`連不上 ${spec.label}：${error?.message || error}`, { status: 502 });
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        // OpenAI／Gemini 是 { error: { message } }；xAI 是 { code, error: "文字" }
        const raw = body?.error?.message || body?.[0]?.error?.message || (typeof body?.error === "string" ? body.error : null);
        const detail = /credits|spending limit/i.test(raw || "")
          ? `帳戶沒有 API 額度或已達每月上限，請到供應商後台儲值或提高上限（${raw}）`
          : raw || `HTTP ${res.status}`;
        throw new ModelError(`${spec.label} 回應錯誤：${detail}`, { status: res.status === 429 ? 429 : 502 });
      }
      const text = body?.choices?.[0]?.message?.content;
      if (!text) throw new ModelError(`${spec.label} 沒有回傳內容`);
      return { text, model: body.model || resolved.model };
    },
  };
}

// ── Codex ────────────────────────────────────────────────────────────────

let codexBinPromise;

/** 找 codex 執行檔：CODEX_BIN → Windows 的 Codex App 內附版本 → PATH 上的 codex。 */
export function findCodexBin(env = process.env) {
  if (env.CODEX_BIN) return Promise.resolve(env.CODEX_BIN);
  codexBinPromise ??= new Promise((resolve) => {
    if (process.platform !== "win32") return resolve("codex");
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "(Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation"],
      { windowsHide: true, timeout: 20_000 },
      (error, stdout) => {
        const exe = !error && stdout.trim() ? path.join(stdout.trim(), "app", "resources", "codex.exe") : null;
        resolve(exe && fs.existsSync(exe) ? exe : "codex");
      }
    );
  });
  return codexBinPromise;
}

// Codex 是會寫程式的 Agent。這裡只要它回答文字：關掉執行指令、瀏覽器、外掛等工具，
// 不讀使用者的 Codex 設定，在空資料夾、唯讀沙箱裡跑，也不留下對話紀錄。
const CODEX_DISABLED_FEATURES = [
  "shell_tool",
  "unified_exec",
  "browser_use",
  "browser_use_external",
  "computer_use",
  "apps",
  "plugins",
  "image_generation",
  "view_image",
  "skill_search",
  "tool_suggest",
  "sleep_tool",
];

let codexWorkdir;
const workdir = () => (codexWorkdir ??= fs.mkdtempSync(path.join(os.tmpdir(), "needle-codex-")));

export async function runCodex({ prompt, schema, model, timeoutMs = 150_000 }) {
  const bin = await findCodexBin();
  const args = [
    "exec",
    "--skip-git-repo-check",
    "--ephemeral",
    "--ignore-user-config",
    "--ignore-rules",
    "--sandbox",
    "read-only",
    "--color",
    "never",
    "-C",
    workdir(),
    "-c",
    'model_reasoning_effort="low"',
    "-c",
    'web_search="disabled"',
    ...CODEX_DISABLED_FEATURES.flatMap((f) => ["--disable", f]),
  ];
  if (model) args.push("-m", model);
  if (schema) {
    const schemaFile = path.join(workdir(), `schema-${process.pid}-${Date.now()}.json`);
    fs.writeFileSync(schemaFile, JSON.stringify(schema));
    args.push("--output-schema", schemaFile);
  }
  args.push("-");

  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, args, { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    } catch (error) {
      return reject(codexMissing(error));
    }
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new ModelError(`ChatGPT（Codex）超過 ${timeoutMs / 1000} 秒沒有回應`, { status: 504, code: "MODEL_TIMEOUT" }));
    }, timeoutMs);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(codexMissing(error));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const usedModel = stderr.match(/^model:\s*(.+)$/m)?.[1]?.trim() || model || null;
      if (code !== 0 || !stdout.trim()) {
        const tail = stderr.trim().split(/\r?\n/).slice(-3).join(" ");
        const hint = /login|auth|sign in|401/i.test(stderr) ? "（請先打開 Codex 用 ChatGPT 帳號登入）" : "";
        return reject(new ModelError(`ChatGPT（Codex）執行失敗${hint}：${tail || `結束碼 ${code}`}`));
      }
      resolve({ text: stdout.trim(), model: usedModel });
    });
    child.stdin.end(prompt, "utf8");
  });
}

function codexMissing(error) {
  return new ModelError(`找不到 Codex（${error.code || error.message}）。請安裝 Codex 並用 ChatGPT 帳號登入，或在 .env 設定 CODEX_BIN`, {
    code: "CODEX_NOT_FOUND",
  });
}
