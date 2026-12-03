// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PriceOracle {
    uint256 public price; // collateral USD price scaled by 1e6
    uint256 public updatedAt;
    address public owner;

    event PriceUpdated(uint256 price, uint256 updatedAt);

    constructor(uint256 initialPrice) {
        owner = msg.sender;
        price = initialPrice;
        updatedAt = block.timestamp;
        emit PriceUpdated(initialPrice, block.timestamp);
    }

    function setPrice(uint256 newPrice) external {
        require(msg.sender == owner, "not owner");
        price = newPrice;
        updatedAt = block.timestamp;
        emit PriceUpdated(newPrice, block.timestamp);
    }

    function isFresh(uint256 maxAge) external view returns (bool) {
        return block.timestamp - updatedAt <= maxAge;
    }
}
