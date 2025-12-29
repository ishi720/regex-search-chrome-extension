(() => {
  // Avoid re-injecting
  if (window.__regexSearchLoaded) return;
  window.__regexSearchLoaded = true;

  const HIGHLIGHT_CLASS = 'regex-search-highlight';
  const CURRENT_CLASS = 'regex-search-current';
  
  let highlights = [];
  let currentIndex = 0;

  // Inject styles
  const style = document.createElement('style');
  style.textContent = `
    .${HIGHLIGHT_CLASS} {
      background-color: #ffeb3b !important;
      color: #000 !important;
      padding: 1px 2px;
      border-radius: 2px;
      box-shadow: 0 0 0 1px rgba(0,0,0,0.1);
    }
    .${CURRENT_CLASS} {
      background-color: #ff9800 !important;
      box-shadow: 0 0 0 2px #ff9800, 0 0 8px rgba(255,152,0,0.5);
    }
  `;
  document.head.appendChild(style);

  function clearHighlights() {
    highlights.forEach(el => {
      const parent = el.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(el.textContent), el);
        parent.normalize();
      }
    });
    highlights = [];
    currentIndex = 0;
  }

  function getTextNodes(root) {
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: (node) => {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          
          const tag = parent.tagName;
          if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT'].includes(tag)) {
            return NodeFilter.FILTER_REJECT;
          }
          
          const style = window.getComputedStyle(parent);
          if (style.display === 'none' || style.visibility === 'hidden') {
            return NodeFilter.FILTER_REJECT;
          }
          
          if (node.textContent.trim().length === 0) {
            return NodeFilter.FILTER_REJECT;
          }
          
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    const nodes = [];
    let node;
    while ((node = walker.nextNode())) {
      nodes.push(node);
    }
    return nodes;
  }

  function highlightMatches(pattern, flags) {
    clearHighlights();
    
    let regex;
    try {
      // Ensure 'g' flag is present for findAll behavior
      const flagsWithG = flags.includes('g') ? flags : flags + 'g';
      regex = new RegExp(pattern, flagsWithG);
    } catch (e) {
      return { error: e.message };
    }

    const textNodes = getTextNodes(document.body);
    
    textNodes.forEach(textNode => {
      const text = textNode.textContent;
      const matches = [...text.matchAll(regex)];
      
      if (matches.length === 0) return;
      
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      
      matches.forEach(match => {
        // Add text before match
        if (match.index > lastIndex) {
          fragment.appendChild(
            document.createTextNode(text.slice(lastIndex, match.index))
          );
        }
        
        // Add highlighted match
        const mark = document.createElement('mark');
        mark.className = HIGHLIGHT_CLASS;
        mark.textContent = match[0];
        fragment.appendChild(mark);
        highlights.push(mark);
        
        lastIndex = match.index + match[0].length;
      });
      
      // Add remaining text
      if (lastIndex < text.length) {
        fragment.appendChild(
          document.createTextNode(text.slice(lastIndex))
        );
      }
      
      textNode.parentNode.replaceChild(fragment, textNode);
    });

    if (highlights.length > 0) {
      currentIndex = 0;
      scrollToCurrent();
    }

    return { count: highlights.length };
  }

  function scrollToCurrent() {
    highlights.forEach((el, i) => {
      el.classList.toggle(CURRENT_CLASS, i === currentIndex);
    });

    if (highlights[currentIndex]) {
      highlights[currentIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'nearest'
      });
    }
  }

  function navigate(direction) {
    if (highlights.length === 0) return { current: 0, total: 0 };

    if (direction === 'next') {
      currentIndex = (currentIndex + 1) % highlights.length;
    } else {
      currentIndex = (currentIndex - 1 + highlights.length) % highlights.length;
    }

    scrollToCurrent();
    return { current: currentIndex, total: highlights.length };
  }

  // Message listener
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.action) {
      case 'search':
        const result = highlightMatches(message.pattern, message.flags);
        sendResponse(result);
        break;
      case 'clear':
        clearHighlights();
        sendResponse({ success: true });
        break;
      case 'navigate':
        const navResult = navigate(message.direction);
        sendResponse(navResult);
        break;
    }
    return true;
  });
})();
