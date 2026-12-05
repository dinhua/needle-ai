// 任務交接（Task Handoff）：NEEDLE 這次唯一的記憶格式。
// Agent A 提出、使用者確認後才加密寫入；Agent B 讀這份就能接續工作。
import { ValidationError } from "./errors.js";

export const HANDOFF_SCHEMA = "needle.task-handoff/v1";
export const HANDOFF_STATUSES = ["not_started", "in_progress", "blocked", "done"];
const MAX_TEXT = 500;
const MAX_ITEMS = 30;
const MAX_JSON_BYTES = 16 * 1024;

function text(value, field, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new ValidationError(`${field} 必填`);
    return "";
  }
  if (typeof value !== "string") throw new ValidationError(`${field} 必須是文字`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new ValidationError(`${field} 必填`);
  if (trimmed.length > MAX_TEXT) throw new ValidationError(`${field} 不可超過 ${MAX_TEXT} 字`);
  return trimmed;
}

function list(value, field, mapItem) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${field} 必須是陣列`);
  if (value.length > MAX_ITEMS) throw new ValidationError(`${field} 最多 ${MAX_ITEMS} 項`);
  return value.map((item, i) => mapItem(item, `${field}[${i}]`)).filter((item) => item !== "");
}

/**
 * 驗證並正規化交接內容。
 * @param {object} input  { task_id?, goal, status?, completed?, next_action, blockers?, decisions? }
 * @param {object} meta   { agent, now? }
 */
export function normalizeHandoff(input, { agent, now = new Date() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("handoff 必須是物件");
  }
  const status = input.status ?? "in_progress";
  if (!HANDOFF_STATUSES.includes(status)) {
    throw new ValidationError(`status 必須是 ${HANDOFF_STATUSES.join(" / ")} 其中之一`);
  }

  const handoff = {
    schema: HANDOFF_SCHEMA,
    task_id: text(input.task_id, "task_id") || "task-001",
    goal: text(input.goal, "goal", { required: true }),
    status,
    completed: list(input.completed, "completed", (item, f) => text(item, f)),
    next_action: text(input.next_action, "next_action", { required: true }),
    blockers: list(input.blockers, "blockers", (item, f) => text(item, f)),
    decisions: list(input.decisions, "decisions", (item, f) => {
      if (!item || typeof item !== "object") throw new ValidationError(`${f} 必須是 { decision, reason }`);
      return { decision: text(item.decision, `${f}.decision`, { required: true }), reason: text(item.reason, `${f}.reason`) };
    }),
    last_agent: text(agent, "agent") || "unknown",
    confirmed_by_user: true,
    updated_at: now.toISOString(),
  };

  if (Buffer.byteLength(JSON.stringify(handoff)) > MAX_JSON_BYTES) {
    throw new ValidationError(`handoff 太大（上限 ${MAX_JSON_BYTES / 1024} KB）`);
  }
  return handoff;
}
