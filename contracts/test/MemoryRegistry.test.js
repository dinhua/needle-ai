const { expect } = require("chai");
const { ethers, artifacts } = require("hardhat");
const { time, loadFixture } = require("@nomicfoundation/hardhat-network-helpers");

const READ = 1;
const WRITE = 2;
const NO_EXPIRY = 2n ** 64n - 1n;

const idOf = (controller, label) =>
  ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["address", "string"], [controller, label]));
const commitmentOf = (text) => ethers.keccak256(ethers.toUtf8Bytes(text));

describe("MemoryRegistry", function () {
  async function deploy() {
    const [user, agentA, agentB, stranger] = await ethers.getSigners();
    const registry = await ethers.deployContract("MemoryRegistry");
    const identityId = idOf(user.address, "needle:demo:001");
    return { registry, user, agentA, agentB, stranger, identityId };
  }

  async function deployWithV1() {
    const ctx = await deploy();
    await ctx.registry.connect(ctx.user).commitVersion(ctx.identityId, 0, commitmentOf("ciphertext-v1"));
    return ctx;
  }

  describe("commitVersion", function () {
    it("第一次提交即註冊身分，呼叫者成為控制者，版本為 1", async function () {
      const { registry, user, identityId } = await loadFixture(deploy);
      const c1 = commitmentOf("ciphertext-v1");

      await expect(registry.commitVersion(identityId, 0, c1))
        .to.emit(registry, "IdentityRegistered")
        .withArgs(identityId, user.address)
        .and.to.emit(registry, "MemoryCommitted")
        .withArgs(identityId, 1, c1, ethers.ZeroHash, user.address);

      const [version, commitment, updatedAt, controller] = await registry.getVersion(identityId);
      expect(version).to.equal(1);
      expect(commitment).to.equal(c1);
      expect(updatedAt).to.equal(await time.latest());
      expect(controller).to.equal(user.address);
      expect(await registry.getCommitment(identityId, 1)).to.equal(c1);
    });

    it("V2 會帶上前一版承諾，歷史版本仍可查", async function () {
      const { registry, user, identityId } = await loadFixture(deployWithV1);
      const c1 = commitmentOf("ciphertext-v1");
      const c2 = commitmentOf("ciphertext-v2");

      await expect(registry.commitVersion(identityId, 1, c2))
        .to.emit(registry, "MemoryCommitted")
        .withArgs(identityId, 2, c2, c1, user.address);

      expect(await registry.getCommitment(identityId, 1)).to.equal(c1);
      expect(await registry.getCommitment(identityId, 2)).to.equal(c2);
      expect(await registry.getCommitment(identityId, 3)).to.equal(ethers.ZeroHash);
    });

    it("expectedVersion 不符時拒絕（防止併發覆蓋）", async function () {
      const { registry, identityId } = await loadFixture(deployWithV1);
      await expect(registry.commitVersion(identityId, 0, commitmentOf("stale")))
        .to.be.revertedWithCustomError(registry, "VersionMismatch")
        .withArgs(identityId, 0, 1);
    });

    it("新身分的第一次提交 expectedVersion 必須是 0", async function () {
      const { registry, identityId } = await loadFixture(deploy);
      await expect(registry.commitVersion(identityId, 5, commitmentOf("x")))
        .to.be.revertedWithCustomError(registry, "VersionMismatch")
        .withArgs(identityId, 5, 0);
    });

    it("沒有 WRITE 權限的人不能更新別人的身分", async function () {
      const { registry, stranger, identityId } = await loadFixture(deployWithV1);
      await expect(registry.connect(stranger).commitVersion(identityId, 1, commitmentOf("evil")))
        .to.be.revertedWithCustomError(registry, "NotAuthorizedWriter")
        .withArgs(identityId, stranger.address);
    });

    it("有 WRITE 權限的 Agent 可以更新，撤權後不行", async function () {
      const { registry, user, agentA, identityId } = await loadFixture(deployWithV1);
      await registry.connect(user).grantAccess(identityId, agentA.address, WRITE, 0);

      const c2 = commitmentOf("ciphertext-v2-by-agent-a");
      await expect(registry.connect(agentA).commitVersion(identityId, 1, c2))
        .to.emit(registry, "MemoryCommitted")
        .withArgs(identityId, 2, c2, commitmentOf("ciphertext-v1"), agentA.address);

      await registry.connect(user).revokeAccess(identityId, agentA.address, WRITE);
      await expect(
        registry.connect(agentA).commitVersion(identityId, 2, commitmentOf("v3"))
      ).to.be.revertedWithCustomError(registry, "NotAuthorizedWriter");
    });

    it("只有 READ 權限的 Agent 不能寫入", async function () {
      const { registry, user, agentB, identityId } = await loadFixture(deployWithV1);
      await registry.connect(user).grantAccess(identityId, agentB.address, READ, 0);
      await expect(
        registry.connect(agentB).commitVersion(identityId, 1, commitmentOf("v2"))
      ).to.be.revertedWithCustomError(registry, "NotAuthorizedWriter");
    });

    it("拒絕空的 identityId 與空的承諾", async function () {
      const { registry, identityId } = await loadFixture(deploy);
      await expect(
        registry.commitVersion(ethers.ZeroHash, 0, commitmentOf("x"))
      ).to.be.revertedWithCustomError(registry, "EmptyIdentityId");
      await expect(
        registry.commitVersion(identityId, 0, ethers.ZeroHash)
      ).to.be.revertedWithCustomError(registry, "EmptyCommitment");
    });
  });

  describe("grantAccess / revokeAccess / hasAccess", function () {
    it("授權前沒有權限，授權後有，撤權後又沒有", async function () {
      const { registry, user, agentB, identityId } = await loadFixture(deployWithV1);
      expect(await registry.hasAccess(identityId, agentB.address, READ)).to.equal(false);

      await expect(registry.connect(user).grantAccess(identityId, agentB.address, READ, 0))
        .to.emit(registry, "AccessGranted")
        .withArgs(identityId, agentB.address, READ, NO_EXPIRY);
      expect(await registry.hasAccess(identityId, agentB.address, READ)).to.equal(true);
      expect(await registry.hasAccess(identityId, agentB.address, WRITE)).to.equal(false);
      expect(await registry.accessExpiry(identityId, agentB.address, READ)).to.equal(NO_EXPIRY);

      await expect(registry.connect(user).revokeAccess(identityId, agentB.address, READ))
        .to.emit(registry, "AccessRevoked")
        .withArgs(identityId, agentB.address, READ);
      expect(await registry.hasAccess(identityId, agentB.address, READ)).to.equal(false);
      expect(await registry.accessExpiry(identityId, agentB.address, READ)).to.equal(0);
    });

    it("授權到期後自動失效", async function () {
      const { registry, user, agentB, identityId } = await loadFixture(deployWithV1);
      const expiresAt = (await time.latest()) + 3600;
      await registry.connect(user).grantAccess(identityId, agentB.address, READ, expiresAt);
      expect(await registry.hasAccess(identityId, agentB.address, READ)).to.equal(true);

      await time.increaseTo(expiresAt);
      expect(await registry.hasAccess(identityId, agentB.address, READ)).to.equal(false);
    });

    it("控制者永遠有權限；未註冊的身分沒有人有權限", async function () {
      const { registry, user, identityId } = await loadFixture(deployWithV1);
      expect(await registry.hasAccess(identityId, user.address, READ)).to.equal(true);
      expect(await registry.hasAccess(identityId, user.address, WRITE)).to.equal(true);
      const unknown = idOf(user.address, "never-registered");
      expect(await registry.hasAccess(unknown, user.address, READ)).to.equal(false);
    });

    it("不合法的 scope 查詢回傳 false", async function () {
      const { registry, user, identityId } = await loadFixture(deployWithV1);
      expect(await registry.hasAccess(identityId, user.address, 3)).to.equal(false);
    });

    it("只有控制者能授權與撤權", async function () {
      const { registry, stranger, agentB, identityId } = await loadFixture(deployWithV1);
      await expect(registry.connect(stranger).grantAccess(identityId, agentB.address, READ, 0))
        .to.be.revertedWithCustomError(registry, "NotController")
        .withArgs(identityId, stranger.address);
      await expect(
        registry.connect(stranger).revokeAccess(identityId, agentB.address, READ)
      ).to.be.revertedWithCustomError(registry, "NotController");
    });

    it("未註冊的身分不能授權", async function () {
      const { registry, user, agentB } = await loadFixture(deploy);
      const unknown = idOf(user.address, "never-registered");
      await expect(registry.grantAccess(unknown, agentB.address, READ, 0))
        .to.be.revertedWithCustomError(registry, "UnknownIdentity")
        .withArgs(unknown);
    });

    it("拒絕不合法的 scope、零地址與已過期的時間", async function () {
      const { registry, agentB, identityId } = await loadFixture(deployWithV1);
      await expect(registry.grantAccess(identityId, agentB.address, 0, 0))
        .to.be.revertedWithCustomError(registry, "InvalidScope")
        .withArgs(0);
      await expect(registry.revokeAccess(identityId, agentB.address, 9))
        .to.be.revertedWithCustomError(registry, "InvalidScope")
        .withArgs(9);
      await expect(
        registry.grantAccess(identityId, ethers.ZeroAddress, READ, 0)
      ).to.be.revertedWithCustomError(registry, "InvalidAgent");
      const past = await time.latest();
      await expect(registry.grantAccess(identityId, agentB.address, READ, past))
        .to.be.revertedWithCustomError(registry, "InvalidExpiry")
        .withArgs(past);
    });
  });

  describe("ME Network 相容性", function () {
    it("0x ↔ me1 地址轉換（以測試網上實測為同一帳戶的地址對驗證）", function () {
      const { toMeAddress, toEvmAddress } = require("../scripts/lib/me");
      const evm = "0x2d1600f4b4d06f376eb5f51d48ef97d84dddb5b2";
      const me = "me195tqpa956phnwm4475w53muhmpxamddjsvtlwj";
      expect(toMeAddress(evm)).to.equal(me);
      expect(toEvmAddress(me)).to.equal(ethers.getAddress(evm));
    });

    it("編譯出的位元組碼不含 PUSH0（ME Network EVM 會拒絕）", async function () {
      const { bytecode, deployedBytecode } = await artifacts.readArtifact("MemoryRegistry");
      for (const code of [bytecode, deployedBytecode]) {
        expect(findPush0(code), "發現 PUSH0：請確認 evmVersion 是 paris").to.equal(-1);
      }
    });
  });
});

/** 逐一走訪 opcode（跳過 PUSH 資料與結尾的 metadata），回傳第一個 PUSH0 的位置，沒有則回傳 -1。 */
function findPush0(hex) {
  const bytes = ethers.getBytes(hex);
  const metadataLength = (bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1];
  const end = bytes.length - metadataLength - 2;
  for (let i = 0; i < end; i++) {
    const op = bytes[i];
    if (op === 0x5f) return i;
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f; // PUSH1..PUSH32 的資料
  }
  return -1;
}
