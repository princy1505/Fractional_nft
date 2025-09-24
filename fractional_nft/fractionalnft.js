// app.js - for the FractionalNFT contract UI
// Make sure you set the CONTRACT_ADDRESS field in the UI input or paste it before using.

const providerGlobal = window.ethereum ? new ethers.BrowserProvider(window.ethereum) : null;
let provider = providerGlobal;
let signer = null;
let account = null;
let contract = null;

const abi = [
  "function mint(string tokenURI_) external",
  "function nextTokenId() view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function tokenURI(uint256) view returns (string)",
  "function buyShares(uint256 tokenId, address from, uint256 shareAmount) external payable",
  "function transferShares(uint256 tokenId, address to, uint256 shareAmount) external",
  "function getShares(uint256 tokenId, address owner) external view returns (uint256)"
];

const connectBtn = document.getElementById('connectBtn');
const switchBtn = document.getElementById('switchBtn');
const accountDiv = document.getElementById('account');

const mintBtn = document.getElementById('mintBtn');
const metadataURI = document.getElementById('metadataURI');
const mintMsg = document.getElementById('mintMsg');

const refreshBtn = document.getElementById('refreshBtn');
const nftListDiv = document.getElementById('nftList');
const contractAddressInput = document.getElementById('contractAddress');

const quickBuyBtn = document.getElementById('quickBuyBtn');
const quickTokenId = document.getElementById('quickTokenId');
const quickSeller = document.getElementById('quickSeller');
const quickShares = document.getElementById('quickShares');
const quickBuyMsg = document.getElementById('quickBuyMsg');

const tTokenId = document.getElementById('tTokenId');
const tTo = document.getElementById('tTo');
const tAmount = document.getElementById('tAmount');
const transferBtn = document.getElementById('transferBtn');

const cTokenId = document.getElementById('cTokenId');
const cAddr = document.getElementById('cAddr');
const checkBtn = document.getElementById('checkBtn');
const checkResult = document.getElementById('checkResult');

const buyModalEl = document.getElementById('buyModal');
const bsModal = new bootstrap.Modal(buyModalEl);
const modalTokenInfo = document.getElementById('modalTokenInfo');
const modalSeller = document.getElementById('modalSeller');
const modalShares = document.getElementById('modalShares');
const modalMsg = document.getElementById('modalMsg');
const modalBuyBtn = document.getElementById('modalBuyBtn');

let modalCurrentToken = null;

// HELPERS
function short(addr) {
  if (!addr) return '';
  return addr.slice(0,6)+'...'+addr.slice(-4);
}

async function connectWallet() {
  if (!window.ethereum) return alert('Install MetaMask');
  provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  signer = await provider.getSigner();
  account = await signer.getAddress();
  accountDiv.innerText = 'Connected: ' + account;
  connectBtn.innerText = 'Connected';
  // if contract address was provided, init contract
  const addr = contractAddressInput.value.trim();
  if (addr) initContract(addr);
}

async function switchAccount() {
  if (!window.ethereum) return alert('Install MetaMask');
  try {
    await provider.send("wallet_requestPermissions", [{
      eth_accounts: {}
    }]);
    signer = await provider.getSigner();
    account = await signer.getAddress();
    accountDiv.innerText = 'Connected: ' + account;
    connectBtn.innerText = 'Connected';
  } catch (e) {
    console.error(e);
    alert('Account switch rejected or failed.');
  }
}


function initContract(addr) {
  try {
    contract = new ethers.Contract(addr, abi, signer || provider);
    contractAddressInput.value = addr;
    refreshList();
  } catch (e) {
    console.error(e);
    alert('Invalid contract address / ABI mismatch');
  }
}

// UI events
connectBtn.onclick = connectWallet;
switchBtn.onclick = switchAccount;

contractAddressInput.onchange = () => {
  const addr = contractAddressInput.value.trim();
  if (addr) initContract(addr);
};


refreshBtn.onclick = refreshList;

async function refreshList() {
  nftListDiv.innerHTML = '<div class="small-muted">Loading...</div>';
  if (!contract) {
    nftListDiv.innerHTML = '<div class="small-muted">Set contract address above to load NFTs.</div>';
    return;
  }
  try {
    const nextIdBN = await contract.nextTokenId();
    const nextId = Number(nextIdBN);
    const cards = [];
    for (let id=0; id<nextId; id++) {
      try {
        const owner = await contract.ownerOf(id);
        if (owner.toLowerCase() !== (account || '').toLowerCase()) continue; // only show user's NFTs
        // try tokenURI
        let uri = null;
        try {
          uri = await contract.tokenURI(id);
        } catch (err) {
          uri = null;
        }
        cards.push({ id, owner, uri });
      } catch (err) {
        // ownerOf might revert for non-existing tokens - ignore
      }
    }

    if (cards.length === 0) {
      nftListDiv.innerHTML = '<div class="small-muted">No NFTs found for this account. Mint one!</div>';
      return;
    }

    // render cards
    let html = '';
    for (const c of cards) {
      const imgSrc = c.uri ? c.uri : 'https://via.placeholder.com/600x400?text=No+Image';
      html += `
        <div class="nft-card row align-items-center">
          <div class="col-md-4">
            <img src="${imgSrc}" onerror="this.src='https://via.placeholder.com/600x400?text=Invalid+Image'" class="nft-image" />
          </div>
          <div class="col-md-8">
            <h5>Token #${c.id}</h5>
            <div class="small-muted">Owner: ${short(c.owner)}</div>
            <p class="mt-2 small-muted">${c.uri ? `<a href="${c.uri}" target="_blank">View tokenURI</a>` : 'No tokenURI available'}</p>
            <div class="d-flex gap-2 mt-3">
              <button class="btn btn-sm btn-primary open-buy" data-id="${c.id}" data-owner="${c.owner}">Buy Shares</button>
              <button class="btn btn-sm btn-outline-secondary open-check" data-id="${c.id}">Check My Shares</button>
            </div>
            <div class="mt-2 small-muted" id="sharesInfo-${c.id}"></div>
          </div>
        </div>
      `;
    }
    nftListDiv.innerHTML = html;

    // attach listeners for buy and check buttons
    document.querySelectorAll('.open-buy').forEach(btn=>{
      btn.onclick = (e) => {
        const id = Number(btn.getAttribute('data-id'));
        const owner = btn.getAttribute('data-owner');
        openBuyModal(id, owner);
      };
    });
    document.querySelectorAll('.open-check').forEach(btn=>{
      btn.onclick = async () => {
        const id = Number(btn.getAttribute('data-id'));
        await doCheckShares(id, account);
      };
    });

  } catch (e) {
    console.error(e);
    nftListDiv.innerHTML = 'Error loading NFTs: ' + (e?.message || e);
  }
}

// BUY modal flow
function openBuyModal(tokenId, ownerAddr) {
  modalCurrentToken = tokenId;
  modalTokenInfo.innerText = `Token #${tokenId} — seller: ${short(ownerAddr)}`;
  modalSeller.value = ownerAddr;
  modalShares.value = '';
  modalMsg.innerText = '';
  bsModal.show();
}

modalBuyBtn.onclick = async () => {
  try {
    if (!contract) return alert('Contract not ready');
    const seller = modalSeller.value.trim();
    const shares = Number(modalShares.value.trim());
    if (!seller || !shares || shares <= 0) return modalMsg.innerText = 'Fill seller and shares';
    modalMsg.innerText = 'Sending buy transaction...';
    // price = 1 wei * shares
    const value = BigInt(shares) * BigInt(1);
    const tx = await contract.connect(signer).buyShares(modalCurrentToken, seller, shares, { value: value });
    const rcpt = await tx.wait();
    modalMsg.innerText = `Bought ${shares} shares. Tx: ${rcpt.transactionHash}`;
    bsModal.hide();
    setTimeout(()=>doCheckShares(modalCurrentToken, account), 900);
  } catch (e) {
    console.error(e);
    modalMsg.innerText = 'Error: ' + (e?.message || e);
  }
};

// QUICK BUY (side panel)
quickBuyBtn.onclick = async () => {
  try {
    if (!contract) return quickBuyMsg.innerText = 'Contract not set';
    const tid = Number(quickTokenId.value.trim());
    const seller = quickSeller.value.trim();
    const shares = Number(quickShares.value.trim());
    if (!tid && tid!==0) return quickBuyMsg.innerText = 'Token ID required';
    if (!seller) return quickBuyMsg.innerText = 'Seller required';
    if (!shares || shares<=0) return quickBuyMsg.innerText = 'Shares required';
    quickBuyMsg.innerText = 'Sending...';
    const value = BigInt(shares) * BigInt(1);
    const tx = await contract.connect(signer).buyShares(tid, seller, shares, { value: value });
    const rcpt = await tx.wait();
    quickBuyMsg.innerText = `Bought ${shares} shares. Tx: ${rcpt.transactionHash}`;
    setTimeout(()=>doCheckShares(tid, account), 900);
  } catch (e) {
    console.error(e);
    quickBuyMsg.innerText = 'Error: ' + (e?.message || e);
  }
};

// TRANSFER shares
transferBtn.onclick = async () => {
  try {
    if (!contract) return alert('Contract not set');
    const tid = Number(tTokenId.value.trim());
    const to = tTo.value.trim();
    const amt = Number(tAmount.value.trim());
    if (isNaN(tid) || !to || !amt) return alert('Fill fields');
    const tx = await contract.connect(signer).transferShares(tid, to, amt);
    const rcpt = await tx.wait();
    alert('Transfer done. Tx: ' + rcpt.transactionHash);
  } catch (e) {
    console.error(e);
    alert('Error: ' + (e?.message || e));
  }
};

// CHECK shares
checkBtn.onclick = async () => {
  const tid = Number(cTokenId.value.trim());
  const addr = cAddr.value.trim();
  if (isNaN(tid) || !addr) return alert('Fill token id and address');
  await doCheckShares(tid, addr);
};

async function doCheckShares(tokenId, addr) {
  try {
    if (!contract) return checkResult.innerText = 'Contract not set';
    const bal = await contract.getShares(tokenId, addr);
    const out = `Shares: ${bal.toString()}`;
    checkResult.innerText = out;
    const div = document.getElementById(`sharesInfo-${tokenId}`);
    if (div) div.innerText = out;
  } catch (e) {
    console.error(e);
    checkResult.innerText = 'Error: ' + (e?.message || e);
  }
}

// initialize from input if present on load
window.addEventListener('load', async () => {
  if (window.ethereum) {
    provider = new ethers.BrowserProvider(window.ethereum);
    // if user already connected, show account
    try {
      const accounts = await provider.send("eth_accounts", []);
      if (accounts && accounts.length>0) {
        signer = await provider.getSigner();
        account = await signer.getAddress();
        accountDiv.innerText = 'Connected: ' + account;
        connectBtn.innerText = 'Connected';
      }
    } catch(e) { /* ignore */ }
  }
  // if user pasted contract address in input (persisted) try init
  const addr = contractAddressInput.value.trim();
  if (addr) initContract(addr);
});
