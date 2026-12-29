    const v = document.getElementById('v');
    const info = document.getElementById('info');
    document.getElementById('voll').onclick = async () => {
      try {
        if (v.requestFullscreen) await v.requestFullscreen();
        else v.webkitEnterFullscreen?.();
      } catch { /* dann eben ohne Vollbild */ }
      v.play();
    };
    document.getElementById('teilen').onclick = async () => {
      const url = location.href.replace(/[#?].*$/, '');
      try {
        if (navigator.share) await navigator.share({ title: document.title, url });
        else {
          await navigator.clipboard.writeText(url);
          info.textContent = 'Der Link ist kopiert.';
        }
      } catch (e) {
        if (e.name !== 'AbortError') info.textContent = url;
      }
    };
  