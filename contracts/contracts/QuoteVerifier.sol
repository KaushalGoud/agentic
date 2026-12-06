// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

contract QuoteVerifier {
    using ECDSA for bytes32;

    function quoteHash(bytes32 policyId, address guardian, uint64 premium, uint64 expiry, bytes32 nonce) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(policyId, guardian, premium, expiry, nonce));
    }

    function recover(bytes32 hash, bytes calldata sig) external pure returns (address) {
        return MessageHashUtils.toEthSignedMessageHash(hash).recover(sig);
    }
}
