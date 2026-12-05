// 這次 Demo 的兩個 Agent。模型與 API 之後在 Agent Adapter 接上。
import { agentAddressOf } from "./chain.js";

export const AGENTS = Object.freeze(
  Object.fromEntries(
    [
      ["agent-a", "Agent A（記錄者）"],
      ["agent-b", "Agent B（接手者）"],
    ].map(([name, label]) => [name, Object.freeze({ name, label, address: agentAddressOf(name) })])
  )
);
