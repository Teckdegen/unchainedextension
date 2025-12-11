(function () {
  // Inject the real provider script into the page context
  try {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('injectedProvider.js');
    script.async = false;
    (document.head || document.documentElement).prepend(script);
    script.onload = () => {
      script.remove();
    };
  } catch (e) {
    // Silent – content scripts should never break the page
    console.warn('[Unchained Extension] Failed to inject provider script:', e);
  }

  // Bridge messages between the page and the background
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.type !== 'UNCHAINED_EXTENSION_REQUEST') return;

    chrome.runtime.sendMessage(
      {
        type: 'UNCHAINED_EXTENSION_REQUEST',
        requestId: event.data.requestId,
        method: event.data.method,
        params: event.data.params
      },
      function (response) {
        // Forward response back into the page
        window.postMessage(
          {
            type: 'UNCHAINED_EXTENSION_RESPONSE',
            requestId: event.data.requestId,
            result: response && response.result,
            error: response && response.error
          },
          '*'
        );
      }
    );
  });

  // Listen for resolution messages from background (optional extra channel)
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (msg && msg.type === 'UNCHAINED_EXTENSION_RESOLVE') {
      window.postMessage(
        {
          type: 'UNCHAINED_EXTENSION_RESPONSE',
          requestId: msg.requestId,
          result: msg.result,
          error: msg.error
        },
        '*'
      );
    }
  });
})();


