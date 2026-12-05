# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS in `public/`, served by the existing Express 5 Gateway on `http://localhost:3000`; MetaMask in the browser signs every chain transaction. (Inferred from the existing codebase; the user did not answer the stack question.)

## Users

- Primary operator: the project owner, demoing live to MetaEarth BEACON hackathon judges on Demo Day (2026-12-24) or in a recorded video. *Inferred — the user skipped this question.*
- Audience: hackathon judges in the 「AI與信任基礎設施」 track who judge 「以實際使用為準」 and must see real ME Network testnet evidence.

## Product Purpose

NEEDLE AI lets a different AI agent pick up where another one left off, without the user re-explaining. A confirmed Task Handoff is encrypted and stored off-chain; ME Network records each version's commitment and who is allowed to read it. Success: Agent B answers 「我們做到哪裡？」 with facts that exist only in Agent A's confirmed handoff, and every read is gated by on-chain checks.

## Positioning

Memory that belongs to the user, not to a model or platform: the chain holds the version commitment and the grant/revoke state, the content stays encrypted off-chain, and the Gateway refuses to hand memory to an agent unless six checks pass (agent known, on-chain grant, on-chain version, blob present, hash equals commitment, AES-GCM decrypt bound to identity).

## Operating Context

- One screen, operated on a laptop in front of judges: Agent A column, Agent B column, control console.
- Demo script (3 minutes): Agent A proposes a handoff → user approves → encrypt + commit V1 on chain → grant Agent B → Agent B answers 「我們做到哪裡？」 → revoke → read refused → tamper the off-chain blob → integrity check fails.
- Each wallet action is a MetaMask popup; each confirmed transaction links to the ME Network explorer (Cosmos tx hash).
- Agent A runs on the user's ChatGPT Plus via the local Codex CLI (~10 s per reply). Agent B is planned for Gemini; until a key exists it falls back to ChatGPT and the screen must say so honestly.

## Capabilities and Constraints

- Chain: ME Network EVM testnet, chainId 400; MemoryRegistry at 0x11acF3ACC0dD03b1AfD2CCBAE2E0F75E23Da7bde.
- Memory is a single Task Handoff JSON (goal, status, completed, next_action, blockers, decisions).
- Agents are identified by name only; the Gateway does not verify agent signatures (deliberate MVP scope).
- Gateway binds 127.0.0.1 only; the Gateway holds the encryption key.
- Revoke blocks future reads; it does not make an agent forget what it already read.
- Cut from scope: vector search, MCP server, export, version diff. ME ID integration is deferred, not cut.
- Submission deadline 2026-12-06 23:59 (UTC+8).

## Brand Commitments

- Name: NEEDLE AI. No logo or brand assets exist yet.
- Interface language: Traditional Chinese; product names (MetaMask, Agent, ME Network) stay in their original form. *Inferred — the user writes in Traditional Chinese and cannot read English.*

## Evidence on Hand

- Real testnet transactions: deployment and two full commit/grant/revoke runs, listed in `../contracts/README.md`; Gateway end-to-end run passed 10/10 (`npm run e2e`).
- No customers, testimonials, benchmarks, or user numbers exist; never invent them.
- Demo content must be fictional (proposal rule R17); no real private memory, keys, or secrets on screen.

## Product Principles

1. Prove, don't claim: every trust statement on screen is backed by a check result or a clickable on-chain transaction.
2. The user stays in control: nothing is saved, shared, or revoked without the user's own wallet signature.
3. Honest limits: fallbacks, slow steps, and MVP shortcuts are labeled, never hidden.
4. One story in three minutes: the screen follows the demo script order so judges never wonder where to look.
