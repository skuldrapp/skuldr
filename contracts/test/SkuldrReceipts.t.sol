// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SkuldrReceipts} from "../src/SkuldrReceipts.sol";

interface Vm {
    function prank(address) external;
    function expectRevert(bytes calldata) external;
}

contract SkuldrReceiptsTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    SkuldrReceipts r;
    address constant SEALER = address(0xA11CE);

    function setUp() public {
        r = new SkuldrReceipts(SEALER);
    }

    function _pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    function test_sealOnce() public {
        vm.prank(SEALER);
        r.seal(20789, bytes32(uint256(1)), 3);
        require(r.roots(20789) == bytes32(uint256(1)), "root not stored");
        vm.prank(SEALER);
        vm.expectRevert(abi.encodeWithSelector(SkuldrReceipts.AlreadySealed.selector, uint32(20789)));
        r.seal(20789, bytes32(uint256(2)), 3);
    }

    function test_onlySealer() public {
        vm.expectRevert(abi.encodeWithSelector(SkuldrReceipts.NotSealer.selector));
        r.seal(20789, bytes32(uint256(1)), 1);
    }

    function test_emptyRoot() public {
        vm.prank(SEALER);
        vm.expectRevert(abi.encodeWithSelector(SkuldrReceipts.EmptyRoot.selector));
        r.seal(20789, bytes32(0), 1);
    }

    function test_verifyThreeLeaves() public {
        bytes32 a = keccak256("a");
        bytes32 b = keccak256("b");
        bytes32 c = keccak256("c");
        bytes32 ab = _pair(a, b);
        bytes32 root = _pair(ab, c);
        vm.prank(SEALER);
        r.seal(1, root, 3);
        bytes32[] memory proofA = new bytes32[](2);
        proofA[0] = b;
        proofA[1] = c;
        require(r.verify(1, a, proofA), "a not verified");
        bytes32[] memory proofC = new bytes32[](1);
        proofC[0] = ab;
        require(r.verify(1, c, proofC), "c not verified");
        require(!r.verify(1, keccak256("d"), proofC), "d verified");
        require(!r.verify(2, c, proofC), "verified on an unsealed day");
    }

    function test_cannotReceiveFunds() public {
        (bool ok,) = address(r).call{value: 0}("");
        require(!ok, "accepted a plain call");
    }
}
