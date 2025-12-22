// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title OrbitCoin
/// @notice Confidential reward token used by the OrbitPad fundraiser
contract OrbitCoin is ERC7984, ZamaEthereumConfig, Ownable {
    address public minter;

    error UnauthorizedMinter(address caller);

    event MinterUpdated(address indexed newMinter);

    constructor() ERC7984("OrbitCoin", "ORBIT", "") Ownable(msg.sender) {
        minter = msg.sender;
    }

    modifier onlyMinter() {
        if (msg.sender != minter) {
            revert UnauthorizedMinter(msg.sender);
        }
        _;
    }

    /// @notice Updates the address allowed to mint new OrbitCoin
    function setMinter(address newMinter) external onlyOwner {
        minter = newMinter;
        emit MinterUpdated(newMinter);
    }

    /// @notice Mints tokens for a recipient using encrypted supply accounting
    /// @param to address receiving the tokens
    /// @param amount base units to mint (token uses 6 decimals)
    function mint(address to, uint64 amount) external onlyMinter returns (euint64 mintedAmount) {
        euint64 encryptedAmount = FHE.asEuint64(amount);
        return _mint(to, encryptedAmount);
    }
}
