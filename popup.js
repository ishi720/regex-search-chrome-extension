document.addEventListener('DOMContentLoaded', () => {
  const patternInput = document.getElementById('pattern');
  const flagI = document.getElementById('flag-i');
  const flagG = document.getElementById('flag-g');
  const flagM = document.getElementById('flag-m');
  const searchBtn = document.getElementById('search');
  const clearBtn = document.getElementById('clear');
  const status = document.getElementById('status');
  const navigation = document.getElementById('navigation');
  const counter = document.getElementById('counter');
  const prevBtn = document.getElementById('prev');
  const nextBtn = document.getElementById('next');
  const presetBtns = document.querySelectorAll('.preset');

  let currentIndex = 0;
  let totalMatches = 0;

  // Load saved pattern
  chrome.storage?.local?.get(['lastPattern', 'flagI', 'flagG', 'flagM'], (result) => {
    if (result.lastPattern) patternInput.value = result.lastPattern;
    if (result.flagI !== undefined) flagI.checked = result.flagI;
    if (result.flagG !== undefined) flagG.checked = result.flagG;
    if (result.flagM !== undefined) flagM.checked = result.flagM;
  });

  function getFlags() {
    let flags = '';
    if (flagI.checked) flags += 'i';
    if (flagG.checked) flags += 'g';
    if (flagM.checked) flags += 'm';
    return flags;
  }

  function setStatus(message, type = 'info') {
    status.textContent = message;
    status.className = `status ${type}`;
  }

  function updateNavigation(current, total) {
    currentIndex = current;
    totalMatches = total;
    counter.textContent = `${current + 1} / ${total}`;
    navigation.classList.toggle('hidden', total === 0);
  }

  async function executeSearch() {
    const pattern = patternInput.value.trim();
    if (!pattern) {
      setStatus('パターンを入力してください', 'error');
      return;
    }

    // Validate regex
    try {
      new RegExp(pattern, getFlags());
    } catch (e) {
      setStatus(`無効な正規表現: ${e.message}`, 'error');
      return;
    }

    // Save pattern
    chrome.storage?.local?.set({
      lastPattern: pattern,
      flagI: flagI.checked,
      flagG: flagG.checked,
      flagM: flagM.checked
    });

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });

      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'search',
        pattern: pattern,
        flags: getFlags()
      });

      if (response.error) {
        setStatus(response.error, 'error');
        navigation.classList.add('hidden');
      } else {
        const count = response.count;
        if (count > 0) {
          setStatus(`${count} 件見つかりました`, 'success');
          updateNavigation(0, count);
        } else {
          setStatus('一致するものが見つかりませんでした', 'info');
          navigation.classList.add('hidden');
        }
      }
    } catch (e) {
      setStatus('このページでは検索できません', 'error');
      console.error(e);
    }
  }

  async function clearHighlights() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.sendMessage(tab.id, { action: 'clear' });
      setStatus('');
      navigation.classList.add('hidden');
    } catch (e) {
      // Content script may not be loaded
    }
  }

  async function navigateMatch(direction) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: 'navigate',
        direction: direction
      });
      if (response.current !== undefined) {
        updateNavigation(response.current, response.total);
      }
    } catch (e) {
      console.error(e);
    }
  }

  // Event listeners
  searchBtn.addEventListener('click', executeSearch);
  clearBtn.addEventListener('click', clearHighlights);
  prevBtn.addEventListener('click', () => navigateMatch('prev'));
  nextBtn.addEventListener('click', () => navigateMatch('next'));

  patternInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      executeSearch();
    } else if (e.key === 'Escape') {
      clearHighlights();
      window.close();
    }
  });

  presetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      patternInput.value = btn.dataset.pattern;
      executeSearch();
    });
  });

  // Keyboard shortcuts for navigation
  document.addEventListener('keydown', (e) => {
    if (e.key === 'F3' || (e.ctrlKey && e.key === 'g')) {
      e.preventDefault();
      navigateMatch(e.shiftKey ? 'prev' : 'next');
    }
  });
});
