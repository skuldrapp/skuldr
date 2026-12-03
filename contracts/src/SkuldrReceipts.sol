// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title Skuldr receipts
/// @notice One Merkle root per UTC day over every Skuldr agent receipt of that day (paper
///         trading). Each root is written once by the sealer and can never be changed.
///         The contract has no payable function, so it cannot hold funds.
contract SkuldrReceipts {
    /// @notice The only address that may write roots
    address public immutable sealer;

    /// @notice Root for a day, keyed by whole days since 1970-01-01 UTC
    mapping(uint32 => bytes32) public roots;

    event Sealed(uint32 indexed day, bytes32 root, uint32 receipts);

    error NotSealer();
    error AlreadySealed(uint32 day);
    error EmptyRoot();

    constructor(address sealer_) {
        sealer = sealer_;
    }

    /// @notice Write a day's root. Reverts if the day already has one.
    function seal(uint32 day, bytes32 root, uint32 receipts) external {
        if (msg.sender != sealer) revert NotSealer();
        if (root == bytes32(0)) revert EmptyRoot();
        if (roots[day] != bytes32(0)) revert AlreadySealed(day);
        roots[day] = root;
        emit Sealed(day, root, receipts);
    }

    /// @notice True if `leaf` is in the day's root. The tree hashes each pair in sorted order.
    function verify(uint32 day, bytes32 leaf, bytes32[] calldata proof) external view returns (bool) {
        bytes32 h = leaf;
        for (uint256 i; i < proof.length; ++i) {
            bytes32 p = proof[i];
            h = h < p ? keccak256(abi.encodePacked(h, p)) : keccak256(abi.encodePacked(p, h));
        }
        return h != bytes32(0) && h == roots[day];
    }
}
