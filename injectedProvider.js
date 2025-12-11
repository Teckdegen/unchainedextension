(function () {
  try {
    if (window.ethereum && window.ethereum.isUnchained) {
      return;
    }

    // Simple in-page cache for common methods
    let lastAccounts = [];
    let lastChainId = '0x1';
    const PEPU_RPC_URL = 'https://rpc-pepu-v2-mainnet-0.t.conduit.xyz';

    // Icon URL: https://pbs.twimg.com/profile_images/1990713242805506049/IL1CQ-9l_400x400.jpg
    const provider = {
      isUnchained: true,
      isMetaMask: true, // for compatibility
      _unchainedMetadata: {
        name: 'Unchained Wallet',
        iconUrl: 'https://pbs.twimg.com/profile_images/1990713242805506049/IL1CQ-9l_400x400.jpg',
      },
      request: function (args) {
        const method = args && args.method;
        const params = (args && args.params) || [];

        // Handle cheap, synchronous RPCs locally using cached state
        if (method === 'eth_accounts') {
          return Promise.resolve(lastAccounts);
        }
        if (method === 'eth_chainId') {
          return Promise.resolve(lastChainId);
        }
        if (method === 'wallet_switchEthereumChain') {
          // Just update our local chainId cache; no popup needed
          const chainIdHex = params[0] && params[0].chainId ? params[0].chainId : '0x1';
          lastChainId = chainIdHex;
          return Promise.resolve(null);
        }
        if (method === 'wallet_addEthereumChain') {
          // For now, pretend success without doing anything else
          return Promise.resolve(null);
        }
        if (method === 'eth_getBalance') {
          const address = params[0];
          const blockTag = params[1] || 'latest';
          if (!address) {
            return Promise.reject(new Error('Address is required for eth_getBalance'));
          }

          const body = {
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_getBalance',
            params: [address, blockTag],
          };

          return fetch(PEPU_RPC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
            .then((res) => res.json())
            .then((json) => {
              if (json.error) {
                throw new Error(json.error.message || 'RPC error');
              }
              return json.result;
            });
        }

        const requestId = Math.random().toString(36).slice(2);

        return new Promise(function (resolve, reject) {
          // Send request out to the content script
          window.postMessage(
            {
              type: 'UNCHAINED_EXTENSION_REQUEST',
              requestId: requestId,
              method: method,
              params: params
            },
            '*'
          );

          function listener(event) {
            var data = event.data || {};
            if (
              data.type !== 'UNCHAINED_EXTENSION_RESPONSE' ||
              data.requestId !== requestId
            ) {
              return;
            }
            window.removeEventListener('message', listener);

            if (data.error) {
              reject(new Error(data.error));
            } else {
              // Cache common results for follow-up calls
              if (method === 'eth_requestAccounts' && Array.isArray(data.result)) {
                lastAccounts = data.result;
              }
              resolve(data.result);
            }
          }

          window.addEventListener('message', listener);

          // Timeout
          setTimeout(function () {
            window.removeEventListener('message', listener);
            reject(new Error('Unchained extension request timeout'));
          }, 5 * 60 * 1000);
        });
      },
      on: function () {},
      removeListener: function () {},
      chainId: '0x1',
      networkVersion: '1'
    };

    // Always expose Unchained provider on its own namespace
    try {
      window.unchained = provider;
    } catch (e) {
      // ignore
    }

    // If another wallet already injected ethereum, don't override it.
    if (!window.ethereum) {
      // Safe to inject our provider as window.ethereum when it's empty
      window.ethereum = provider;
    }

    try {
      window.dispatchEvent(new Event('ethereum#initialized'));
    } catch (e) {
      // ignore
    }

    console.log('[Unchained Extension] Provider injected into page');
  } catch (e) {
    console.error('[Unchained Extension] Failed to inject provider:', e);
  }
})();


