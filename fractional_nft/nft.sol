// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "https://raw.githubusercontent.com/OpenZeppelin/openzeppelin-contracts/v4.9.3/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "https://raw.githubusercontent.com/OpenZeppelin/openzeppelin-contracts/v4.9.3/contracts/access/Ownable.sol";

contract FractionalNFT is ERC721URIStorage, Ownable {
    uint256 public nextTokenId;
    uint256 public constant MAX_SHARES = 1000; // 100% = 1000 shares

    struct FractionalOwnership {
        uint256 totalShares; 
        mapping(address => uint256) shares;
    }

    mapping(uint256 => FractionalOwnership) public nftShares;

    constructor() ERC721("FractionalNFT", "FNFT") {}

    // Mint NFT with metadata URI (IPFS link)
    function mint(string memory tokenURI_) external {
        uint256 tokenId = nextTokenId;
        _mint(msg.sender, tokenId);
        _setTokenURI(tokenId, tokenURI_);

        nftShares[tokenId].totalShares = MAX_SHARES;
        nftShares[tokenId].shares[msg.sender] = MAX_SHARES;

        nextTokenId++;
    }

    function buyShares(uint256 tokenId, address from, uint256 shareAmount) external payable {
        require(_exists(tokenId), "NFT does not exist");
        require(nftShares[tokenId].shares[from] >= shareAmount, "Not enough shares to sell");
        require(msg.value >= shareAmount, "Insufficient payment");

        nftShares[tokenId].shares[from] -= shareAmount;
        nftShares[tokenId].shares[msg.sender] += shareAmount;

        payable(from).transfer(msg.value);
    }

    function transferShares(uint256 tokenId, address to, uint256 shareAmount) external {
        require(_exists(tokenId), "NFT does not exist");
        require(nftShares[tokenId].shares[msg.sender] >= shareAmount, "Not enough shares to transfer");

        nftShares[tokenId].shares[msg.sender] -= shareAmount;
        nftShares[tokenId].shares[to] += shareAmount;
    }

    function getShares(uint256 tokenId, address owner) external view returns (uint256) {
        return nftShares[tokenId].shares[owner];
    }
}
