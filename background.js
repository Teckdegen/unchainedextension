// Background script for Unchained Wallet Extension
// Handles provider requests from injectedProvider.js and opens approval pages

const WALLET_URL = 'https://uchainwebapp.vercel.app';

// Store pending requests
const pendingRequests = new Map();

// Handle provider requests coming from injectedProvider.js
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || msg.type !== 'UNCHAINED_EXTENSION_REQUEST') {
    return false;
  }

  const requestId = msg.requestId;
  const method = msg.method;
  const params = msg.params || [];

  // Derive the requesting app URL/origin from the sender tab
  const tabUrl = sender && sender.tab && sender.tab.url ? sender.tab.url : '';
  let origin = 'Unknown App';
  try {
    if (tabUrl) {
      origin = new URL(tabUrl).origin;
    }
  } catch (e) {
    // keep default
  }

  console.log('[Unchained Extension][background] Incoming request:', {
    requestId: requestId,
    method: method,
    params: params,
    tabUrl,
    origin
  });

  // Store the sendResponse callback
  pendingRequests.set(requestId, sendResponse);

  // Determine which page to open based on method
  let approvalUrl;
  if (method === 'eth_requestAccounts') {
    approvalUrl = `${WALLET_URL}/connect?from=extension&requestId=${requestId}&origin=${encodeURIComponent(
      tabUrl || origin
    )}`;
  } else if (
    method === 'eth_sendTransaction' ||
    method === 'personal_sign' ||
    method === 'eth_sign' ||
    method === 'eth_signTypedData' ||
    method === 'eth_signTypedData_v4'
  ) {
    approvalUrl = `${WALLET_URL}/sign?from=extension&requestId=${requestId}&method=${encodeURIComponent(method)}&params=${encodeURIComponent(JSON.stringify(params))}`;
  } else {
    // For other methods, return error
    sendResponse({
      result: null,
      error: `Method ${method} not yet supported by extension`
    });
    return true;
  }

  // Open approval page in a small popup window (not full-screen)
  chrome.windows.create(
    {
      url: approvalUrl,
      type: 'popup',
      width: 400,
      height: 600
    },
    function (window) {
      // Monitor the popup for completion
      if (window && window.tabs && window.tabs[0]) {
        const tabId = window.tabs[0].id;

        // Listen for tab updates to detect when approval is complete
        const checkComplete = (updatedTabId, changeInfo, tab) => {
          if (updatedTabId !== tabId) return;

          if (changeInfo.status === 'complete' && tab.url) {
            // Check if we're on the response page with our requestId
            const url = new URL(tab.url);
            if (url.pathname.includes('/extension-response') && url.searchParams.get('requestId') === requestId) {
              // Read result from URL query params
              const resultParam = url.searchParams.get('result');
              const errorParam = url.searchParams.get('error');
              
              const sendResponse = pendingRequests.get(requestId);
              if (sendResponse) {
                if (errorParam) {
                  sendResponse({
                    result: null,
                    error: decodeURIComponent(errorParam)
                  });
                } else if (resultParam) {
                  try {
                    const result = JSON.parse(decodeURIComponent(resultParam));
                    sendResponse({
                      result: result,
                      error: null
                    });
                  } catch (e) {
                    // If parsing fails, return as string
                    sendResponse({
                      result: decodeURIComponent(resultParam),
                      error: null
                    });
                  }
                } else {
                  sendResponse({
                    result: null,
                    error: 'No result or error in response'
                  });
                }
                pendingRequests.delete(requestId);
              }
              
              // Close the popup after a brief delay
              setTimeout(() => {
                chrome.windows.remove(window.id);
              }, 500);
            }
          }
        };

        chrome.tabs.onUpdated.addListener(checkComplete);

        // Cleanup listener after 5 minutes
        setTimeout(() => {
          chrome.tabs.onUpdated.removeListener(checkComplete);
          if (pendingRequests.has(requestId)) {
            const sendResponse = pendingRequests.get(requestId);
            if (sendResponse) {
              sendResponse({
                result: null,
                error: 'Request timeout'
              });
            }
            pendingRequests.delete(requestId);
            chrome.windows.remove(window.id);
          }
        }, 5 * 60 * 1000);
      }
    }
  );

  // Return true to indicate we'll send response asynchronously
  return true;
});


