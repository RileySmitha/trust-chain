// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * TrustChain — On-chain product rating & trust system using Zama FHEVM
 *
 * Design goals (per Requirement.md):
 * - Product can be NFT/ERC-1155/contract/service/registered hash identifier.
 * - Users can submit encrypted rating (1..5 or 0..100), optional IPFS hash for comment.
 * - Only eligible user can rate (hook for future ownership/interaction checks).
 * - Users can update or revoke their rating; history is observable via events.
 * - Aggregations (sum, count) are stored as encrypted values; client decrypts via FHEVM userDecrypt.
 *
 * IMPORTANT: Follow FHEVM pattern from official example FHECounter:
 * - Accept inputs as externalEuint32 with input proof then convert via FHE.fromExternal.
 * - After state updates, call FHE.allowThis and FHE.allow(msg.sender) on modified encrypted values.
 * - Expose getters returning encrypted handles; front-end performs userDecrypt with EIP-712 signature.
 */
contract TrustChain is SepoliaConfig {
    struct Product {
        // Encrypted aggregations
        euint32 sumRatings;      // rating sum (e.g., 0..100 scale)
        euint32 totalRatings;    // number of ratings
        // Clear-text metadata hash (e.g., IPFS content id) for product registration
        bytes32 metaHash;
        bool exists;
    }

    // rating stored per user per product id
    struct UserRating {
        euint32 value; // encrypted rating value
        bool exists;
    }

    // Product identifier design:
    // For flexibility, callers provide a 32-byte productId derived off-chain.
    // Examples:
    // - keccak256(abi.encodePacked("ERC721", nftAddress, tokenId))
    // - keccak256(abi.encodePacked("SERVICE", contractAddress))
    // - keccak256(abi.encodePacked("HASH", offchainHash))
    mapping(bytes32 => Product) private _products;
    mapping(bytes32 => mapping(address => UserRating)) private _userRatings;

    event ProductRegistered(bytes32 indexed productId, bytes32 metaHash);
    event Rated(bytes32 indexed productId, address indexed user, euint32 value);
    event RatingUpdated(bytes32 indexed productId, address indexed user, euint32 oldValue, euint32 newValue);
    event RatingRevoked(bytes32 indexed productId, address indexed user, euint32 oldValue);

    /////////////////
    // Product API  //
    /////////////////

    function registerProduct(bytes32 productId, bytes32 metaHash) external {
        require(!_products[productId].exists, "Product already exists");
        _products[productId].exists = true;
        _products[productId].metaHash = metaHash;
        // sumRatings and totalRatings default to 0 (encrypted zero by default value)
        emit ProductRegistered(productId, metaHash);
    }

    function productExists(bytes32 productId) external view returns (bool) {
        return _products[productId].exists;
    }

    function getProductMetaHash(bytes32 productId) external view returns (bytes32) {
        require(_products[productId].exists, "Unknown product");
        return _products[productId].metaHash;
    }

    ///////////////////////////
    // Encrypted View Getters //
    ///////////////////////////

    function getProductSum(bytes32 productId) external view returns (euint32) {
        require(_products[productId].exists, "Unknown product");
        return _products[productId].sumRatings;
    }

    function getProductCount(bytes32 productId) external view returns (euint32) {
        require(_products[productId].exists, "Unknown product");
        return _products[productId].totalRatings;
    }

    function getUserRating(bytes32 productId, address user) external view returns (euint32) {
        require(_products[productId].exists, "Unknown product");
        return _userRatings[productId][user].value;
    }

    ///////////////////////////
    // Rating Write Operations
    ///////////////////////////

    // Hook for future ownership/eligibility checks. For now, allow all.
    function _checkEligibility(bytes32 /*productId*/, address /*user*/) internal view virtual returns (bool) {
        return true;
    }

    /**
     * Submit a rating for a product. Value is encrypted off-chain and verified on-chain via inputProof.
     * If user rated before, call updateRating instead.
     */
    function rate(
        bytes32 productId,
        externalEuint32 inputRating,
        bytes calldata inputProof
    ) external {
        require(_products[productId].exists, "Unknown product");
        require(!_userRatings[productId][msg.sender].exists, "Already rated; use updateRating");
        require(_checkEligibility(productId, msg.sender), "Not eligible");

        euint32 rating = FHE.fromExternal(inputRating, inputProof);

        Product storage p = _products[productId];
        UserRating storage ur = _userRatings[productId][msg.sender];

        // p.sumRatings += rating; p.totalRatings += 1
        p.sumRatings = FHE.add(p.sumRatings, rating);
        p.totalRatings = FHE.add(p.totalRatings, FHE.asEuint32(1));

        ur.value = rating;
        ur.exists = true;

        // Grant read permission to the contract and caller for updated ciphertexts
        FHE.allowThis(p.sumRatings);
        FHE.allow(p.sumRatings, msg.sender);
        FHE.allowThis(p.totalRatings);
        FHE.allow(p.totalRatings, msg.sender);
        FHE.allow(ur.value, msg.sender);

        emit Rated(productId, msg.sender, rating);
    }

    /**
     * Update an existing rating. Adjust aggregations by removing old and adding new.
     */
    function updateRating(
        bytes32 productId,
        externalEuint32 inputNewRating,
        bytes calldata inputProof
    ) external {
        require(_products[productId].exists, "Unknown product");
        require(_userRatings[productId][msg.sender].exists, "No rating yet");
        require(_checkEligibility(productId, msg.sender), "Not eligible");

        euint32 newRating = FHE.fromExternal(inputNewRating, inputProof);

        Product storage p = _products[productId];
        UserRating storage ur = _userRatings[productId][msg.sender];
        euint32 oldRating = ur.value;

        // sum = sum - old + new
        p.sumRatings = FHE.sub(p.sumRatings, oldRating);
        p.sumRatings = FHE.add(p.sumRatings, newRating);
        ur.value = newRating;

        FHE.allowThis(p.sumRatings);
        FHE.allow(p.sumRatings, msg.sender);
        FHE.allow(ur.value, msg.sender);

        emit RatingUpdated(productId, msg.sender, oldRating, newRating);
    }

    /**
     * Revoke a rating: remove user contribution.
     */
    function revokeRating(bytes32 productId) external {
        require(_products[productId].exists, "Unknown product");
        require(_userRatings[productId][msg.sender].exists, "No rating to revoke");
        require(_checkEligibility(productId, msg.sender), "Not eligible");

        Product storage p = _products[productId];
        UserRating storage ur = _userRatings[productId][msg.sender];
        euint32 oldRating = ur.value;

        // sum -= old; count -= 1
        p.sumRatings = FHE.sub(p.sumRatings, oldRating);
        p.totalRatings = FHE.sub(p.totalRatings, FHE.asEuint32(1));

        // clear user rating
        delete _userRatings[productId][msg.sender];

        FHE.allowThis(p.sumRatings);
        FHE.allow(p.sumRatings, msg.sender);
        FHE.allowThis(p.totalRatings);
        FHE.allow(p.totalRatings, msg.sender);

        emit RatingRevoked(productId, msg.sender, oldRating);
    }
}


