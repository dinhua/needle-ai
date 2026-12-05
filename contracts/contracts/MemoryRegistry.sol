// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @title NEEDLE AI MemoryRegistry
/// @notice 只記錄「記憶版本承諾」與「Agent 授權狀態」。記憶本身加密存放在鏈下，永不上鏈。
/// @dev ME Network EVM 測試網不支援 PUSH0 指令：必須以 evmVersion = "paris" 編譯（見 hardhat.config.js）。
///
/// 流程：
///   1. 控制者第一次 commitVersion(id, 0, c) 即註冊身分並成為控制者，版本變成 1。
///   2. 之後每次更新都要帶 expectedVersion（樂觀併發控制），避免兩個 Agent 互相覆蓋。
///   3. 控制者用 grantAccess / revokeAccess 管理 Agent 的 READ / WRITE 權限。
///   4. Gateway 交付記憶前呼叫 hasAccess 與 getCommitment，核對授權與鏈下負載雜湊。
///
/// 注意：撤權只影響「之後」的存取，無法讓已取得明文的 Agent 忘記內容。
contract MemoryRegistry {
    uint8 public constant SCOPE_READ = 1;
    uint8 public constant SCOPE_WRITE = 2;
    uint64 public constant NO_EXPIRY = type(uint64).max;

    struct Identity {
        address controller; // 20 bytes ┐
        uint32 version; //      4 bytes ├─ 同一個 storage slot
        uint64 updatedAt; //    8 bytes ┘
        bytes32 commitment;
    }

    mapping(bytes32 => Identity) private _identities;
    /// identityId => version => commitment（保留歷史，讓 Gateway 驗證舊版本）
    mapping(bytes32 => mapping(uint32 => bytes32)) private _history;
    /// identityId => agent => scope => expiresAt（0 代表沒有授權）
    mapping(bytes32 => mapping(address => mapping(uint8 => uint64))) private _grants;

    event IdentityRegistered(bytes32 indexed identityId, address indexed controller);
    event MemoryCommitted(
        bytes32 indexed identityId,
        uint32 indexed version,
        bytes32 commitment,
        bytes32 previousCommitment,
        address indexed updater
    );
    event AccessGranted(bytes32 indexed identityId, address indexed agent, uint8 scope, uint64 expiresAt);
    event AccessRevoked(bytes32 indexed identityId, address indexed agent, uint8 scope);

    error EmptyIdentityId();
    error EmptyCommitment();
    error UnknownIdentity(bytes32 identityId);
    error NotController(bytes32 identityId, address caller);
    error NotAuthorizedWriter(bytes32 identityId, address caller);
    error VersionMismatch(bytes32 identityId, uint32 expected, uint32 actual);
    error InvalidScope(uint8 scope);
    error InvalidAgent();
    error InvalidExpiry(uint64 expiresAt);

    modifier onlyController(bytes32 identityId) {
        address controller = _identities[identityId].controller;
        if (controller == address(0)) revert UnknownIdentity(identityId);
        if (msg.sender != controller) revert NotController(identityId, msg.sender);
        _;
    }

    // ───────────────────────────── 寫入 ─────────────────────────────

    /// @notice 登記新的記憶版本。身分尚未存在時，呼叫者成為控制者（expectedVersion 須為 0）。
    /// @param identityId 外部身分 ID；建議 keccak256(abi.encode(controller, label))，避免與他人衝突。
    /// @param expectedVersion 呼叫者認為的目前版本；不符即拒絕，避免併發覆蓋。
    /// @param commitment 鏈下「加密後」版本負載的雜湊，不可是明文的雜湊。
    function commitVersion(bytes32 identityId, uint32 expectedVersion, bytes32 commitment)
        external
        returns (uint32 newVersion)
    {
        if (identityId == bytes32(0)) revert EmptyIdentityId();
        if (commitment == bytes32(0)) revert EmptyCommitment();

        Identity storage id = _identities[identityId];
        if (id.controller == address(0)) {
            id.controller = msg.sender;
            emit IdentityRegistered(identityId, msg.sender);
        } else if (msg.sender != id.controller && !_isActive(identityId, msg.sender, SCOPE_WRITE)) {
            revert NotAuthorizedWriter(identityId, msg.sender);
        }
        if (id.version != expectedVersion) revert VersionMismatch(identityId, expectedVersion, id.version);

        bytes32 previous = id.commitment;
        newVersion = id.version + 1;
        id.version = newVersion;
        id.commitment = commitment;
        id.updatedAt = uint64(block.timestamp);
        _history[identityId][newVersion] = commitment;

        emit MemoryCommitted(identityId, newVersion, commitment, previous, msg.sender);
    }

    /// @notice 授予 Agent 權限。expiresAt 傳 0 代表不過期。
    function grantAccess(bytes32 identityId, address agent, uint8 scope, uint64 expiresAt)
        external
        onlyController(identityId)
    {
        _requireValidScope(scope);
        if (agent == address(0)) revert InvalidAgent();
        uint64 expiry = expiresAt == 0 ? NO_EXPIRY : expiresAt;
        if (expiry <= block.timestamp) revert InvalidExpiry(expiresAt);

        _grants[identityId][agent][scope] = expiry;
        emit AccessGranted(identityId, agent, scope, expiry);
    }

    /// @notice 撤回 Agent 權限：只阻止之後的新存取。
    function revokeAccess(bytes32 identityId, address agent, uint8 scope) external onlyController(identityId) {
        _requireValidScope(scope);
        delete _grants[identityId][agent][scope];
        emit AccessRevoked(identityId, agent, scope);
    }

    // ───────────────────────────── 查詢 ─────────────────────────────

    function getVersion(bytes32 identityId)
        external
        view
        returns (uint32 version, bytes32 commitment, uint64 updatedAt, address controller)
    {
        Identity storage id = _identities[identityId];
        return (id.version, id.commitment, id.updatedAt, id.controller);
    }

    /// @notice 取得指定版本的承諾；不存在時回傳 0。
    function getCommitment(bytes32 identityId, uint32 version) external view returns (bytes32) {
        return _history[identityId][version];
    }

    /// @notice 控制者永遠有權限；其他地址看授權是否存在且未過期。
    /// @dev 這只是鏈上狀態。Gateway 仍必須驗證請求者的簽章，確認對方真的持有這個地址。
    function hasAccess(bytes32 identityId, address agent, uint8 scope) external view returns (bool) {
        if (scope != SCOPE_READ && scope != SCOPE_WRITE) return false;
        address controller = _identities[identityId].controller;
        if (controller == address(0)) return false;
        if (agent == controller) return true;
        return _isActive(identityId, agent, scope);
    }

    /// @notice 授權到期時間；0 代表沒有授權，NO_EXPIRY 代表不過期。
    function accessExpiry(bytes32 identityId, address agent, uint8 scope) external view returns (uint64) {
        return _grants[identityId][agent][scope];
    }

    // ───────────────────────────── 內部 ─────────────────────────────

    function _isActive(bytes32 identityId, address agent, uint8 scope) private view returns (bool) {
        return _grants[identityId][agent][scope] > block.timestamp;
    }

    function _requireValidScope(uint8 scope) private pure {
        if (scope != SCOPE_READ && scope != SCOPE_WRITE) revert InvalidScope(scope);
    }
}
