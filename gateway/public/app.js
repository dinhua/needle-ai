// NEEDLE AI Demo 畫面：MetaMask 簽交易，Gateway 加密與驗證，兩個 Agent 經由交接區接力。
import { BrowserProvider, Contract, JsonRpcProvider, formatEther } from "/vendor/ethers.js";

const $ = (id) => document.getElementById(id);
const short = (hex, head = 6, tail = 4) => (hex ? `${hex.slice(0, head)}…${hex.slice(-tail)}` : "");
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, reducedMotion ? 0 : ms));

const CHECKS = ["agent", "authorization", "version", "storage", "integrity", "decryption"];
const CHECK_NAMES = { agent: "身分", authorization: "授權", version: "版本", storage: "密文", integrity: "雜湊", decryption: "解密" };
const STATUS_TEXT = { in_progress: "進行中", blocked: "卡住", done: "已完成", not_started: "未開始" };

const state = {
  config: null,
  account: null,
  registry: null,
  label: localStorage.getItem("needle.label"),
  identityId: null,
  chain: null,
  draft: null,
  draftMeta: null,
  draftCommitted: false,
  flags: JSON.parse(localStorage.getItem("needle.flags") || "{}"),
  txs: [],
  busy: new Set(),
};

// 錢包：window.ethereum，或用 EIP-6963 公告自己的錢包擴充功能（優先 MetaMask）
let ethereum = window.ethereum ?? null;
let ethereumIsMetaMask = Boolean(window.ethereum?.isMetaMask);
addEventListener("eip6963:announceProvider", (event) => {
  const { info, provider } = event.detail ?? {};
  if (!provider) return;
  const isMetaMask = info?.rdns === "io.metamask";
  if (ethereum && (ethereumIsMetaMask || !isMetaMask) && ethereum !== provider) return;
  const first = !ethereum;
  ethereum = provider;
  ethereumIsMetaMask = isMetaMask;
  if (first && state.config) walletReady();
});
dispatchEvent(new Event("eip6963:requestProvider"));

const saveFlags = () => localStorage.setItem("needle.flags", JSON.stringify(state.flags));
const txKey = () => `needle.txs:${state.label}`;
const saveTxs = () => localStorage.setItem(txKey(), JSON.stringify(state.txs));
function loadTxs() {
  try {
    state.txs = JSON.parse(localStorage.getItem(txKey()) || "[]").map((t) => ({ ...t, time: new Date(t.time) }));
  } catch {
    state.txs = [];
  }
  renderTxs();
  state.txs.filter((t) => !t.url).forEach((t) => lookupExplorer(t));
}

async function api(method, route, body) {
  const res = await fetch(route, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function setMsg(id, text, tone = "") {
  const el = $(id);
  el.dataset.tone = tone;
  el.innerHTML = text ? `${tone === "error" ? icon("warn") : ""}${escapeHtml(text)}` : "";
}

function walletError(error) {
  const code = error?.code ?? error?.info?.error?.code;
  if (code === "ACTION_REJECTED" || code === 4001) return "你在 MetaMask 取消了這個動作";
  const text = `${error?.shortMessage || ""} ${error?.message || ""}`;
  if (/insufficient funds/i.test(text)) return "錢包沒有足夠的 MEC 付手續費，請先到水龍頭領測試幣";
  if (/VersionMismatch/i.test(text)) return "鏈上版本已經變了，請重新整理交接再保存";
  if (/NotController/i.test(text)) return "這個身分不是由目前的錢包建立的，請開新身分";
  if (/nonce|replacement|already known/i.test(text)) return "錢包還有一筆交易在處理中，等幾秒再按一次";
  if (/coalesce|timeout|network|fetch|ECONN|socket|-32603/i.test(text) || code === "UNKNOWN_ERROR" || code === "NETWORK_ERROR" || code === "TIMEOUT")
    return "測試網暫時沒有回應，交易沒有送出；等幾秒再按一次";
  return error?.shortMessage || error?.message || "發生未知錯誤";
}

// ── 忙碌狀態 ───────────────────────────────────────────────

async function busy(key, button, label, fn) {
  if (state.busy.has(key)) return;
  state.busy.add(key);
  const original = button?.innerHTML;
  if (button) {
    button.setAttribute("aria-busy", "true");
    button.disabled = true;
    button.innerHTML = `${icon("spin")}${escapeHtml(label)}`;
  }
  try {
    return await fn();
  } finally {
    state.busy.delete(key);
    if (button) {
      button.removeAttribute("aria-busy");
      button.innerHTML = original;
    }
    render();
  }
}

// ── 初始化 ─────────────────────────────────────────────────

async function init() {
  const { data } = await api("GET", "/api/config");
  state.config = data;
  $("r-contract").textContent = short(data.registryAddress, 8, 6);
  $("r-contract").title = data.registryAddress;
  renderModel("a-model", data.agents["agent-a"].model);
  renderModel("b-model", data.agents["agent-b"].model);

  const reader = new JsonRpcProvider(data.rpcUrl, data.chainId, { staticNetwork: true });
  const tick = async () => {
    try {
      const n = await reader.getBlockNumber();
      $("net").dataset.state = "ok";
      $("net-block").textContent = `區塊 #${n.toLocaleString("en-US")}`;
    } catch {
      $("net").dataset.state = "down";
      $("net-block").textContent = "連不上節點";
    }
  };
  tick();
  setInterval(tick, 6000);

  if (ethereum) await walletReady();
  else {
    const btn = $("wallet-connect");
    btn.textContent = "沒有偵測到 MetaMask";
    btn.disabled = true;
    setMsg("z-msg", "這個瀏覽器沒有 MetaMask。請安裝 MetaMask 擴充功能後重新整理。", "error");
  }
  render();
}

async function walletReady() {
  const btn = $("wallet-connect");
  btn.textContent = "連接 MetaMask";
  btn.disabled = false;
  setMsg("z-msg", "");
  ethereum.on?.("accountsChanged", () => location.reload());
  ethereum.on?.("chainChanged", () => location.reload());
  const accounts = await ethereum.request({ method: "eth_accounts" }).catch(() => []);
  if (accounts.length) await connect({ silent: true }).catch(() => {});
  render();
}

function renderModel(id, m) {
  if (!m) return ($(id).textContent = "未設定模型");
  const name = m.model ? ` <code>${escapeHtml(m.model)}</code>` : "";
  const fallback = m.fallback ? `<span class="fallback">${icon("warn")}${escapeHtml(m.fallback)}</span>` : "";
  $(id).innerHTML = `<b>${escapeHtml(m.label)}</b><span>${escapeHtml(m.company)}${name}</span>${fallback}`;
}

// ── 錢包 ───────────────────────────────────────────────────

async function ensureChain() {
  const c = state.config;
  try {
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: c.chainIdHex }] });
  } catch (error) {
    const code = error?.code ?? error?.data?.originalError?.code;
    if (code !== 4902) throw error;
    await ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: c.chainIdHex,
          chainName: c.chainName,
          nativeCurrency: c.nativeCurrency,
          rpcUrls: [c.rpcUrl],
          blockExplorerUrls: ["https://www.explorer-testnet.me"],
        },
      ],
    });
  }
}

async function connect({ silent = false } = {}) {
  if (!silent) await ethereum.request({ method: "eth_requestAccounts" });
  const chainId = await ethereum.request({ method: "eth_chainId" });
  if (chainId !== state.config.chainIdHex) {
    if (silent) return;
    await ensureChain();
  }
  const provider = new BrowserProvider(ethereum);
  const signer = await provider.getSigner();
  state.account = await signer.getAddress();
  state.registry = new Contract(state.config.registryAddress, state.config.registryAbi, signer);
  state.provider = provider;

  if (!state.label || !state.label.startsWith(`${state.config.defaultLabel}:`)) {
    state.label = `${state.config.defaultLabel}:${Date.now().toString(36)}`;
    localStorage.setItem("needle.label", state.label);
  }
  loadTxs();
  await loadIdentity();
  await refreshBalance();
}

async function loadIdentity() {
  const { data } = await api("GET", `/api/identity/${state.account}?label=${encodeURIComponent(state.label)}`);
  state.identityId = data.identityId;
  await refreshState();
}

async function refreshState() {
  if (!state.identityId) return;
  const { ok, data } = await api("GET", `/api/state/${state.identityId}`);
  if (ok) state.chain = data;
  render();
}

async function refreshBalance() {
  if (!state.account) return;
  const wei = await state.provider.getBalance(state.account);
  const mec = Number(formatEther(wei));
  $("wallet-bal").textContent = `${mec.toFixed(mec < 10 ? 3 : 1)} MEC`;
  const hint = $("wallet-hint");
  if (mec < 0.01) {
    hint.dataset.tone = "warn";
    hint.textContent = "餘額不夠付手續費。複製上面的 me1 地址，到水龍頭領 MEC（每天 2 MEC）。";
  } else {
    hint.dataset.tone = "";
    hint.textContent = "me1 地址和 0x 地址是同一個帳戶，餘額共用。";
  }
}

function newIdentity() {
  state.label = `${state.config.defaultLabel}:${Date.now().toString(36)}`;
  localStorage.setItem("needle.label", state.label);
  state.flags = {};
  saveFlags();
  state.draft = null;
  state.draftCommitted = false;
  state.txs = [];
  saveTxs();
  resetZone();
  $("b-answer").innerHTML = `<p class="empty">新的身分還沒有任何記憶。從第 1 步重新開始。</p>`;
  renderDraft();
  renderTxs();
  loadIdentity();
}

// ── 鏈上交易 ───────────────────────────────────────────────

async function sendTx(action, txPromise) {
  const tx = await txPromise;
  const row = { time: new Date(), action, hash: tx.hash, block: null, url: null };
  state.txs.unshift(row);
  saveTxs();
  renderTxs(row);
  const receipt = await tx.wait();
  row.block = receipt.blockNumber;
  saveTxs();
  renderTxs();
  lookupExplorer(row);
  refreshBalance();
  return receipt;
}

async function lookupExplorer(row, attempt = 0) {
  const { ok, data } = await api("GET", `/api/explorer/${row.hash}`);
  if (ok && data.explorerUrl) {
    row.url = data.explorerUrl;
    saveTxs();
    renderTxs();
  } else if (attempt < 6) {
    setTimeout(() => lookupExplorer(row, attempt + 1), 4000);
  } else {
    row.url = "unavailable";
    renderTxs();
  }
}

// ── Agent A ────────────────────────────────────────────────

async function propose() {
  setMsg("a-msg", "");
  setMsg("a-commit-msg", "");
  const model = state.config.agents["agent-a"].model;
  await busy("propose", $("a-propose"), `${model?.label ?? "Agent A"} 整理中…`, async () => {
    setMsg("a-msg", `${model?.label ?? "模型"} 正在整理，通常需要 10 秒左右。`);
    const { ok, data } = await api("POST", "/api/agent/propose", { conversation: $("a-conversation").value });
    if (!ok) return setMsg("a-msg", data.message || "Agent A 沒有回應，請再試一次", "error");
    state.draft = data.draft;
    state.draftMeta = data;
    state.draftCommitted = false;
    setMsg("a-msg", "");
    renderDraft();
  });
}

function renderDraft() {
  const box = $("a-draft");
  const d = state.draft;
  if (!d) {
    box.innerHTML = `<h3>交接草稿</h3><p class="empty">Agent A 會把上面的對話整理成交接草稿。草稿要你確認，才會加密並上鏈。</p>`;
    return;
  }
  const list = (items) =>
    items.length ? `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>` : `<span class="empty">無</span>`;
  const m = state.draftMeta?.model;
  const meta = m ? `${escapeHtml(m.label)}${m.model ? ` · ${escapeHtml(m.model)}` : ""} · ${(state.draftMeta.ms / 1000).toFixed(1)} 秒` : "";
  box.innerHTML = `
    <h3>交接草稿<span class="sub">${state.draftCommitted ? "已加密上鏈" : meta}</span></h3>
    <dl>
      <dt>目標</dt><dd>${escapeHtml(d.goal)}</dd>
      <dt>狀態</dt><dd><span class="status-tag">${STATUS_TEXT[d.status] ?? escapeHtml(d.status)}</span></dd>
      <dt>已完成</dt><dd>${list(d.completed)}</dd>
      <dt>下一步</dt><dd class="next-action">${escapeHtml(d.next_action)}</dd>
      <dt>卡關</dt><dd>${list(d.blockers)}</dd>
      <dt>決定</dt><dd>${list(d.decisions.map((x) => (x.reason ? `${x.decision}（${x.reason}）` : x.decision)))}</dd>
    </dl>`;
}

async function commit() {
  setMsg("a-msg", "");
  setMsg("a-commit-msg", "");
  await busy("commit", $("a-commit"), "等待錢包簽名…", async () => {
    try {
      const prep = await api("POST", "/api/memory/prepare", { identityId: state.identityId, agent: "agent-a", handoff: state.draft });
      if (!prep.ok) return setMsg("a-commit-msg", prep.data.message || "加密保存失敗", "error");
      const { expectedVersion, commitment } = prep.data;
      $("a-commit").innerHTML = `${icon("spin")}上鏈中…`;
      await sendTx(`保存記憶 V${expectedVersion + 1}`, state.registry.commitVersion(state.identityId, expectedVersion, commitment));
      state.draftCommitted = true;
      state.flags = { ...state.flags, answered: false, tamperChecked: false, revokeChecked: false };
      saveFlags();
      renderDraft();
      await refreshState();
    } catch (error) {
      setMsg("a-commit-msg", walletError(error), "error");
    }
  });
}

// ── 交接區：使用者控制 ─────────────────────────────────────

async function setAccess(grant) {
  setMsg("z-msg", "");
  const agentB = state.config.agents["agent-b"].address;
  const button = grant ? $("z-grant") : $("z-revoke");
  await busy("access", button, "等待錢包簽名…", async () => {
    try {
      const tx = grant
        ? state.registry.grantAccess(state.identityId, agentB, state.config.scopes.READ, 0)
        : state.registry.revokeAccess(state.identityId, agentB, state.config.scopes.READ);
      button.innerHTML = `${icon("spin")}上鏈中…`;
      await sendTx(grant ? "授權 Agent B 讀取" : "撤銷 Agent B 讀取", tx);
      if (grant) state.flags.everGranted = true;
      else state.flags.revokedAt = Date.now();
      saveFlags();
      await refreshState();
      setMsg("z-msg", grant ? "Agent B 已取得讀取權，現在可以請它接手。" : "已撤銷。Agent B 之後的讀取都會被拒絕。", "ok");
    } catch (error) {
      setMsg("z-msg", walletError(error), "error");
    }
  });
}

async function setTampered(tamper) {
  setMsg("z-msg", "");
  const button = tamper ? $("z-tamper") : $("z-restore");
  await busy("tamper", button, tamper ? "竄改中…" : "還原中…", async () => {
    const { ok, data } = await api("POST", tamper ? "/api/demo/tamper" : "/api/demo/restore", { identityId: state.identityId });
    if (!ok) return setMsg("z-msg", data.message || "操作失敗", "error");
    if (tamper) state.flags.tamperedAt = Date.now();
    saveFlags();
    await refreshState();
    setMsg("z-msg", tamper ? "已改掉鏈下密文的最後一個位元組（示範）。鏈上承諾沒變。" : "密文已還原成原本的內容。");
  });
}

// ── 棒子穿過六道檢查（招牌動作）────────────────────────────

function markerEls() {
  return CHECKS.map((c) => document.querySelector(`.marker[data-check="${c}"]`));
}

function setMarker(el, s, text, skipped = false) {
  el.dataset.state = s;
  el.toggleAttribute("data-skipped", skipped);
  const iconName = { idle: "dot", running: "spin", pass: "check", fail: "cross" }[s];
  el.querySelector(".m-icon").innerHTML = `<svg aria-hidden="true"><use href="#i-${iconName}"/></svg>`;
  el.querySelector(".m-state").textContent = text;
  if (!reducedMotion) {
    el.classList.remove("flip");
    void el.offsetWidth;
    el.classList.add("flip");
  }
}

function batonTo(position) {
  // position：-1 在 A 手上，0–5 在第幾道檢查，6 交到 B 手上。用百分比定位，任何寬度都對得上檢查點。
  const left =
    position < 0
      ? "0px"
      : position >= CHECKS.length
        ? "calc(100% - var(--baton-w))"
        : `calc(${(((position + 0.5) / CHECKS.length) * 100).toFixed(3)}% - var(--baton-w) / 2)`;
  $("baton").style.left = left;
}

function resetZone(text = "Agent B 要讀記憶時，棒子必須通過這六道檢查，才會交到 B 手上。") {
  markerEls().forEach((m) => setMarker(m, "idle", "待驗"));
  const baton = $("baton");
  baton.dataset.state = state.chain?.version ? "ready" : "empty";
  batonTo(-1);
  const v = $("verdict");
  v.dataset.tone = "";
  v.textContent = text;
}

async function runBaton(checks) {
  const els = markerEls();
  const baton = $("baton");
  baton.dataset.state = "ready";
  for (let i = 0; i < CHECKS.length; i++) {
    const result = checks.find((c) => c.check === CHECKS[i]);
    if (!result) {
      setMarker(els[i], "idle", "待驗", true);
      continue;
    }
    batonTo(i);
    await sleep(170);
    if (result.ok) {
      setMarker(els[i], "pass", "通過");
      await sleep(120);
    } else {
      setMarker(els[i], "fail", "失敗");
      for (let j = i + 1; j < CHECKS.length; j++) setMarker(els[j], "idle", "待驗", true);
      baton.dataset.state = "dropped";
      const v = $("verdict");
      v.dataset.tone = "fail";
      const detail = String(result.detail ?? "").replace(/0x[0-9a-fA-F]{40,}/g, (h) => short(h, 8, 6));
      v.innerHTML = `${icon("cross")}停在「${CHECK_NAMES[CHECKS[i]]}」：${escapeHtml(detail)}`;
      return false;
    }
  }
  batonTo(CHECKS.length);
  await sleep(200);
  baton.dataset.state = "handed";
  const v = $("verdict");
  v.dataset.tone = "pass";
  v.innerHTML = `${icon("check")}六道檢查全部通過，V${state.chain?.version ?? ""} 的交接已交到 Agent B 手上。`;
  return true;
}

// ── Agent B ────────────────────────────────────────────────

async function ask() {
  setMsg("b-msg", "");
  setMsg("z-msg", "");
  const question = $("b-question").value.trim() || "我們做到哪裡？";
  const model = state.config.agents["agent-b"].model;
  await busy("ask", $("b-ask"), "B 讀取中…", async () => {
    markerEls().forEach((m) => setMarker(m, "running", "驗證中"));
    batonTo(-1);
    $("baton").dataset.state = "ready";
    const v = $("verdict");
    v.dataset.tone = "";
    v.textContent = "Gateway 正在向 ME Network 查授權與版本，並比對鏈下密文。";
    $("b-answer").innerHTML = `<p class="thinking">${icon("spin")}通過驗證後，由 ${escapeHtml(model?.label ?? "模型")} 讀交接並回答（約 10 秒）</p>`;

    const { status, data } = await api("POST", "/api/agent/answer", { identityId: state.identityId, question });
    const checks = data.checks ?? [];
    if (!checks.length) {
      resetZone();
      $("b-answer").innerHTML = `<p class="empty">沒有拿到回答。</p>`;
      return setMsg("b-msg", data.message || `Gateway 回應錯誤（${status}）`, "error");
    }
    await runBaton(checks);
    renderAnswer(data, question);

    // B 曾經成功接手之後：密文被竄改而被擋 → 第 5 步完成；沒有授權而被擋（撤權）→ 第 6 步完成
    if (data.code === "INTEGRITY_FAILED" && state.flags.answered) state.flags.tamperChecked = true;
    if (data.code === "NOT_AUTHORIZED" && state.flags.answered) state.flags.revokeChecked = true;
    if (data.answered) state.flags.answered = true;
    saveFlags();
  });
}

function renderAnswer(data, question) {
  const box = $("b-answer");
  if (data.answered) {
    const m = data.model;
    box.innerHTML = `
      <p class="q">問：${escapeHtml(question)}</p>
      <blockquote>${escapeHtml(data.answer)}</blockquote>
      <p class="meta">根據交接 V${data.version} · ${escapeHtml(m.label)}${m.model ? ` <code>${escapeHtml(m.model)}</code>` : ""} · ${(data.ms / 1000).toFixed(1)} 秒</p>`;
  } else if (data.checks) {
    box.innerHTML = `
      <p class="q">問：${escapeHtml(question)}</p>
      <p class="refused">${icon("lock")}Gateway 沒有交出記憶</p>
      <p>Agent B 拿不到交接，所以不回答，也不會亂猜。原因在交接區。</p>`;
  }
}

// ── 畫面狀態與「下一步」──────────────────────────────────

function currentStep() {
  if (!state.account) return 0;
  const v = state.chain?.version ?? 0;
  const bRead = Boolean(state.chain?.access?.["agent-b"]?.read);
  const f = state.flags;
  if (v === 0 && !state.draft) return 1;
  if (state.draft && !state.draftCommitted) return 2;
  if (!bRead && !f.answered && !f.revokedAt) return 3;
  if (!f.answered) return 4;
  if (!f.tamperChecked || state.chain?.versions?.at(-1)?.tampered) return 5;
  if (!f.revokeChecked) return 6;
  return 7;
}

function nextButton(step) {
  const tampered = Boolean(state.chain?.versions?.at(-1)?.tampered);
  const bRead = Boolean(state.chain?.access?.["agent-b"]?.read);
  switch (step) {
    case 0: return $("wallet-connect");
    case 1: return $("a-propose");
    case 2: return $("a-commit");
    case 3: return $("z-grant");
    case 4: return $("b-ask");
    case 5: return !tampered ? null : state.flags.tamperChecked ? $("z-restore") : $("b-ask");
    case 6: return bRead ? $("z-revoke") : $("b-ask");
    default: return tampered ? $("z-restore") : null;
  }
}

function render() {
  const c = state.chain;
  const connected = Boolean(state.account);
  const v = c?.version ?? 0;
  const latest = c?.versions?.at(-1);
  const bAccess = c?.access?.["agent-b"];
  const tampered = Boolean(latest?.tampered);

  // 錢包
  $("wallet-connect").hidden = connected;
  $("wallet-menu").hidden = !connected;
  if (connected) {
    $("wallet-short").textContent = short(state.account);
    $("wallet-evm").textContent = state.account;
    $("wallet-me1").textContent = toMe1(state.account);
  }

  // 身分
  $("z-new-identity").hidden = !connected;
  $("z-identity").innerHTML = state.identityId
    ? `身分 <code>${escapeHtml(state.label)}</code> · <code title="${state.identityId}">${short(state.identityId, 8, 4)}</code>`
    : "連接錢包後建立身分";

  // 棒子上的版本
  $("baton-label").textContent = v ? `V${v}` : "";
  const baton = $("baton");
  if (!baton.dataset.state || baton.dataset.state === "empty" || baton.dataset.state === "ready") {
    baton.dataset.state = v ? "ready" : "empty";
  }

  // 使用者控制
  const access = $("z-access");
  if (bAccess?.read) {
    access.dataset.tone = "on";
    access.innerHTML = `${icon("check")}已授權`;
  } else {
    access.dataset.tone = "off";
    access.innerHTML = `${icon("lock")}未授權`;
  }
  $("z-grant").hidden = Boolean(bAccess?.read);
  $("z-revoke").hidden = !bAccess?.read;
  $("z-grant").disabled = !connected || v === 0 || state.busy.has("access");
  $("z-revoke").disabled = !connected || state.busy.has("access");

  $("z-commitment").textContent = c?.commitment ? short(c.commitment, 10, 8) : "尚未上鏈";
  $("z-commitment").title = c?.commitment ?? "";

  const blob = $("z-blob");
  if (!latest) {
    blob.dataset.tone = "off";
    blob.textContent = "—";
  } else if (tampered || latest.intact === false) {
    blob.dataset.tone = "bad";
    blob.innerHTML = `${icon("warn")}已被竄改（示範）`;
  } else if (!latest.stored) {
    blob.dataset.tone = "bad";
    blob.innerHTML = `${icon("warn")}這台電腦沒有這個版本的密文`;
  } else {
    blob.dataset.tone = "on";
    blob.innerHTML = `${icon("check")}完整，與鏈上承諾相符`;
  }
  $("z-tamper").hidden = tampered;
  $("z-restore").hidden = !tampered;
  $("z-tamper").disabled = !connected || v === 0 || !state.config?.demoMode;
  $("z-restore").disabled = !connected;

  // Agent 按鈕
  $("a-propose").disabled = state.busy.has("propose");
  $("a-conversation").classList.toggle("is-compact", Boolean(state.draft) && !state.draftCommitted);
  $("a-commit-row").hidden = !state.draft || state.draftCommitted;
  $("a-commit").disabled = !connected || state.busy.has("commit");
  $("b-ask").disabled = !connected || v === 0 || state.busy.has("ask");

  // 劇本步驟與「下一步」按鈕
  const step = currentStep();
  document.querySelectorAll("#steps li").forEach((li) => {
    const n = Number(li.dataset.step);
    const s = step > n ? "done" : step === n ? "current" : "";
    li.dataset.state = s;
    li.querySelector(".num").innerHTML = s === "done" ? icon("check") : String(n);
    if (s === "current") li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
  document.querySelectorAll(".is-next").forEach((b) => b.classList.remove("is-next"));
  const next = nextButton(step);
  if (next && !next.hidden && !next.disabled) next.classList.add("is-next");
  if (step === 5 && !tampered && !$("z-tamper").disabled) $("z-tamper").classList.add("is-next");
}

function renderTxs(fresh) {
  const body = $("tx-body");
  if (!state.txs.length) {
    body.innerHTML = `<tr class="tx-empty"><td colspan="5">還沒有鏈上紀錄。從第 2 步開始，每筆交易都會列在這裡。</td></tr>`;
    return;
  }
  body.innerHTML = state.txs
    .map((t) => {
      const time = t.time.toLocaleTimeString("zh-TW", { hour12: false });
      const block = t.block ? `#${t.block.toLocaleString("en-US")}` : `<span class="tx-pending">確認中</span>`;
      const link =
        t.url && t.url !== "unavailable"
          ? `<a class="link" href="${escapeHtml(t.url)}" target="_blank" rel="noopener">區塊瀏覽器${icon("ext")}</a>`
          : t.url === "unavailable"
            ? `<span class="tx-pending">瀏覽器尚未收錄</span>`
            : `<span class="tx-pending">${t.block ? "查詢中" : "—"}</span>`;
      return `<tr class="${t === fresh ? "is-new" : ""}"><td>${time}</td><td>${escapeHtml(t.action)}</td><td>${block}</td><td><code title="${t.hash}">${short(t.hash, 10, 6)}</code></td><td>${link}</td></tr>`;
    })
    .join("");
}

// ── me1 地址（bech32，與 0x 同一組 20 bytes）──────────────

const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
function toMe1(address) {
  const hrp = "me";
  const bytes = address.slice(2).match(/../g).map((h) => parseInt(h, 16));
  const data = [];
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      data.push((acc >> bits) & 31);
    }
  }
  if (bits > 0) data.push((acc << (5 - bits)) & 31);
  const polymod = (values) => {
    const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    let chk = 1;
    for (const v of values) {
      const top = chk >> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ v;
      for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= G[i];
    }
    return chk;
  };
  const expand = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat(0, [...hrp].map((c) => c.charCodeAt(0) & 31));
  const mod = polymod([...expand, ...data, 0, 0, 0, 0, 0, 0]) ^ 1;
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (mod >> (5 * (5 - i))) & 31);
  return `${hrp}1${[...data, ...checksum].map((d) => BECH32[d]).join("")}`;
}

// ── 事件 ───────────────────────────────────────────────────

$("wallet-connect").addEventListener("click", () =>
  busy("connect", $("wallet-connect"), "連接中…", async () => {
    try {
      await connect();
      setMsg("z-msg", "");
    } catch (error) {
      setMsg("z-msg", walletError(error), "error");
    }
  })
);
$("a-propose").addEventListener("click", propose);
$("a-commit").addEventListener("click", commit);
$("z-grant").addEventListener("click", () => setAccess(true));
$("z-revoke").addEventListener("click", () => setAccess(false));
$("z-tamper").addEventListener("click", () => setTampered(true));
$("z-restore").addEventListener("click", () => setTampered(false));
$("z-new-identity").addEventListener("click", newIdentity);
$("b-ask").addEventListener("click", ask);
$("b-question").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !$("b-ask").disabled) ask();
});
document.querySelectorAll("[data-copy]").forEach((btn) =>
  btn.addEventListener("click", async () => {
    await navigator.clipboard.writeText($(btn.dataset.copy).textContent);
    btn.innerHTML = icon("check");
    setTimeout(() => (btn.innerHTML = icon("copy")), 1200);
  })
);
document.addEventListener("click", (e) => {
  const menu = $("wallet-menu");
  if (menu.open && !menu.contains(e.target)) menu.open = false;
});

export { toMe1 };

init().catch((error) => setMsg("z-msg", `載入失敗：${error.message}`, "error"));
