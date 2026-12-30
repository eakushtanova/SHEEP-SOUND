/* Sheep Sound 13.6 — preload the selected page before revealing the instrument. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const overlay = byId('sheep-loader');
  if (!overlay) return;
  overlay.dataset.started = 'true';
  clearTimeout(window.sheepLoaderBootTimer);

  const fill = byId('sheep-load-fill');
  const percent = byId('sheep-load-percent');
  const progressBar = byId('sheep-load-progress');
  const message = byId('sheep-load-error');
  const actions = byId('sheep-load-actions');
  const proceed = byId('sheep-load-continue');
  const stage = document.querySelector('main');
  const controllers = new Set();
  const urls = new Set();
  const received = Object.create(null);
  let failed = false, complete = false, shown = 0;
  let imagesReady = 0, engineReady = false, audioReady = false, videoReady = false;
  let config, total;

  function setProgress(value) {
    shown = Math.max(shown, Math.floor(value));
    fill.style.width = shown + '%';
    percent.textContent = shown + '%';
    progressBar.setAttribute('aria-valuenow', String(shown));
  }

  function updateProgress() {
    if (failed || complete || !config) return;
    const bytes = Object.keys(config.files).reduce((sum, path) =>
      sum + Math.min(config.files[path], received[path] || 0), 0);
    // 90% is delivered bytes; the remainder is actual completed readiness checks.
    const value = 90 * bytes / total
      + 4 * (config.images.length ? imagesReady / config.images.length : 1)
      + (engineReady ? 2 : 0) + (audioReady ? 2 : 0) + (videoReady ? 2 : 0);
    setProgress(Math.min(99, value));
  }

  function finish() {
    if (complete) return;
    complete = true;
    message.hidden = true;
    actions.hidden = true;
    setProgress(100);
    setTimeout(() => {
      stage.removeAttribute('inert');
      stage.removeAttribute('aria-hidden');
      overlay.classList.add('is-ready');
      setTimeout(() => overlay.remove(), 600);
    }, 230);
  }

  function showError(err, staticAllowed = false) {
    if (complete || failed) return;
    failed = true;
    for (const controller of controllers) controller.abort();
    console.warn('Sheep Sound preload:', err);
    message.textContent = err.message || 'Не удалось загрузить ресурсы. Попробуй ещё раз.';
    message.hidden = false;
    actions.hidden = false;
    proceed.hidden = !staticAllowed;
    if (staticAllowed) {
      proceed.onclick = () => {
        document.body.classList.add('sheep-static-scene');
        finish();
      };
    }
  }

  function objectURL(blob) {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  }

  window.addEventListener('pagehide', event => {
    if (!event.persisted) for (const url of urls) URL.revokeObjectURL(url);
  });

  // One full HTTP download per file. No guessed timer-based progress and no video
  // Range-request races; two Lullaby players share the identical finished blob.
  async function download(path, type) {
    const controller = new AbortController();
    controllers.add(controller);
    let timer;
    function pulse(ms = 45000) {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), ms);
    }
    try {
      pulse();
      const response = await fetch(new URL(path, document.baseURI), {
        cache: 'default', signal: controller.signal
      });
      if (!response.ok || response.status === 206)
        throw new Error('HTTP ' + response.status);
      let blob;
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks = [];
        let size = 0;
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          pulse();
          chunks.push(value);
          size += value.byteLength;
          received[path] = size;
          updateProgress();
        }
        blob = new Blob(chunks, {type});
      } else {
        // Older browser: verify the completed blob instead of inventing progress.
        pulse(180000);
        const data = await response.blob();
        blob = data.slice(0, data.size, type);
      }
      if (blob.size !== config.files[path])
        throw new Error('Размер файла отличается от ожидаемого');
      received[path] = blob.size;
      updateProgress();
      return blob;
    } catch (error) {
      throw new Error('Не удалось полностью загрузить «' + path + '». Проверь соединение и наличие файла, затем повтори загрузку.');
    } finally {
      clearTimeout(timer);
      controllers.delete(controller);
    }
  }

  function preloadImage(path) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => reject(new Error('Не удалось загрузить изображение «' + path + '».')), 45000);
      img.onload = async () => {
        if (typeof img.decode === 'function') {
          try { await img.decode(); } catch (_) { /* onload already confirms image availability */ }
        }
        clearTimeout(timer);
        imagesReady++;
        updateProgress();
        resolve();
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Не найдено изображение «' + path + '».'));
      };
      img.src = new URL(path, document.baseURI).href;
    });
  }

  function waitUntil(check, limit, errorText) {
    const start = Date.now();
    return new Promise((resolve, reject) => {
      function tick() {
        if (failed) { reject(new Error(errorText)); return; }
        try {
          if (check()) { resolve(); return; }
        } catch (error) { reject(error); return; }
        if (Date.now() - start >= limit) {
          reject(new Error(errorText));
          return;
        }
        setTimeout(tick, 100);
      }
      tick();
    });
  }

  function loadPlayer(blob) {
    return new Promise((resolve, reject) => {
      const url = objectURL(blob);
      const script = document.createElement('script');
      script.id = 'playerCode';
      let done = false;
      function settle(err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.removeEventListener('error', scriptError);
        URL.revokeObjectURL(url);
        urls.delete(url);
        if (err) reject(err);
        else resolve();
      }
      function scriptError(event) {
        if (event.filename === url || event.target === script)
          settle(new Error('Не удалось запустить звуковой движок. Попробуй обновить страницу.'));
      }
      const timer = setTimeout(() => settle(new Error('Превышено время запуска синтезатора.')), 20000);
      window.addEventListener('error', scriptError);
      script.onload = () => {
        if (document.querySelectorAll('main .knob').length !== 7)
          settle(new Error('Интерфейс синтезатора не загрузился полностью. Повтори загрузку.'));
        else settle();
      };
      script.onerror = () => settle(new Error('Браузер не смог открыть код синтезатора.'));
      script.src = url;
      document.body.appendChild(script);
    });
  }

  function prepareMedia(el, url) {
    el.src = url;
    el.preload = 'auto';
    el.load();
  }

  async function start() {
    try {
      if (location.protocol === 'file:')
        throw new Error('Открой проект через Live Server или start-local.py, а не двойным щелчком по HTML-файлу.');
      config = JSON.parse(byId('sheep-load-config').textContent);
      total = Object.values(config.files).reduce((sum, size) => sum + size, 0);
      if (!total) throw new Error('Не найден список ресурсов синтезатора.');

      const videos = Array.from(document.querySelectorAll('video[data-load-src]'));
      const tracks = Array.from(document.querySelectorAll('audio[data-load-src]'));
      const audioFiles = new Map(tracks.map(track => [track.dataset.loadSrc, track]));
      const imageTask = Promise.all(config.images.map(preloadImage));
      const videoTask = download(config.video, 'video/mp4').then(blob => {
        const url = objectURL(blob);
        for (const video of videos) prepareMedia(video, url);
      });
      const audioTask = Promise.all(config.audio.map(async path => {
        const blob = await download(path, 'audio/mpeg');
        const el = audioFiles.get(path);
        if (!el) throw new Error('Не найден звуковой слой «' + path + '».');
        // The existing Christmas script will call load() after binding the tracks.
        el.src = objectURL(blob);
        el.preload = 'auto';
      }));
      const scriptTask = download(config.script, 'text/javascript');
      const engineTask = Promise.all([scriptTask, audioTask]).then(async ([blob]) => {
        await loadPlayer(blob);
        engineReady = true;
        updateProgress();
      });
      const soundTask = engineTask.then(async () => {
        if (config.mode === 'lullaby') {
          // Existing engine loads the external Tone.js library, but does not play
          // sound until the user presses Play.
          await waitUntil(() => !!window.Tone, 25000,
            'Не удалось подключить Tone.js. Проверь интернет и повтори загрузку.');
        } else {
          await Promise.all(tracks.map(track => waitUntil(() => {
            if (track.error) throw new Error('Не удалось декодировать одну из аудиодорожек.');
            return track.readyState >= 2;
          }, 30000, 'Аудиодорожки не готовы к воспроизведению. Повтори загрузку.')));
        }
        audioReady = true;
        updateProgress();
      });
      const frameTask = Promise.all([videoTask, engineTask]).then(async () => {
        try {
          await Promise.all(videos.map(video => waitUntil(() => {
            if (video.error) throw new Error('Браузер не поддерживает исходный формат видео.');
            if (video.readyState < 2 || !video.videoWidth || video.seeking) return false;
            return config.mode !== 'lullaby' || Math.abs(video.currentTime - .75) < .20;
          }, 35000, 'Браузер не смог подготовить первый кадр видео.')));
          videoReady = true;
          updateProgress();
          return null;
        } catch (error) {
          return error;
        }
      });
      const [frameError] = await Promise.all([frameTask, imageTask, soundTask]);
      if (frameError) {
        showError(new Error('Видео загружено полностью, но браузер не смог открыть его формат. Можно продолжить со статичной сценой; анимация и счётчик барашков могут быть недоступны.'), true);
      } else {
        finish();
      }
    } catch (error) {
      showError(error);
    }
  }
  start();
})();
