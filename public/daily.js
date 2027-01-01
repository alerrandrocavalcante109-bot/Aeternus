document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');
  const captchaContainer = document.getElementById('daily-turnstile');
  const claimButton = document.getElementById('daily-claim-button');
  const claimMessage = document.getElementById('daily-claim-message');
  const resultMessage = document.getElementById('daily-result-message');
  const menuTrigger = document.getElementById('daily-menu-trigger');
  const menu = document.getElementById('daily-menu');
  const welcome = document.querySelector('.daily-welcome');
  const welcomeSubtitle = document.querySelector('.daily-welcome-subtitle');

  [welcome, welcomeSubtitle].filter(Boolean).forEach((element) => {
    element.classList.add('reveal-ready');
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            element.classList.remove('is-exiting');
            element.classList.add('is-visible');
          } else if (element.classList.contains('is-visible')) {
            element.classList.remove('is-visible');
            element.classList.add('is-exiting');
          }
        });
      }, { threshold: 0.15 });
      observer.observe(element);
    } else {
      element.classList.add('is-visible');
    }
    element.addEventListener('focus', () => {
      element.classList.remove('is-exiting');
      element.classList.add('is-visible');
    });
  });

  const closeDailyMenu = () => {
    menu.hidden = true;
    menuTrigger.setAttribute('aria-expanded', 'false');
  };

  menuTrigger.addEventListener('click', () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    menuTrigger.setAttribute('aria-expanded', String(opening));
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.daily-menu-wrap')) closeDailyMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeDailyMenu();
  });

  let captchaToken = '';
  let captchaWidgetId = null;
  let dailyAvailable = false;

  const playAeternusRewardSound = () => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      const audio = new AudioContextClass();
      const master = audio.createGain();
      master.gain.setValueAtTime(0.0001, audio.currentTime);
      master.gain.exponentialRampToValueAtTime(0.16, audio.currentTime + 0.035);
      master.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 1.65);
      master.connect(audio.destination);
      const notes = [
        { frequency: 523.25, start: 0.00, length: 0.34 },
        { frequency: 659.25, start: 0.16, length: 0.38 },
        { frequency: 783.99, start: 0.34, length: 0.48 },
        { frequency: 1046.50, start: 0.62, length: 0.78 },
        { frequency: 1318.51, start: 0.78, length: 0.62 }
      ];
      notes.forEach((note, index) => {
        const oscillator = audio.createOscillator();
        const envelope = audio.createGain();
        oscillator.type = index === 3 ? 'sine' : 'triangle';
        oscillator.frequency.setValueAtTime(note.frequency, audio.currentTime + note.start);
        envelope.gain.setValueAtTime(0.0001, audio.currentTime + note.start);
        envelope.gain.exponentialRampToValueAtTime(index === 3 ? 0.55 : 0.34, audio.currentTime + note.start + 0.025);
        envelope.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + note.start + note.length);
        oscillator.connect(envelope);
        envelope.connect(master);
        oscillator.start(audio.currentTime + note.start);
        oscillator.stop(audio.currentTime + note.start + note.length + 0.03);
      });
      audio.resume().catch(() => {});
      window.setTimeout(() => audio.close().catch(() => {}), 2200);
    } catch (error) {
      console.warn('[daily] Não foi possível reproduzir o som de recompensa:', error);
    }
  };

  const showAnimatedTestResult = (amount) => {
    resultMessage.hidden = false;
    const formatter = new Intl.NumberFormat('pt-BR');
    const duration = 1400;
    const startedAt = performance.now();
    const animate = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      resultMessage.textContent = 'Resgate feito com sucesso, você recebeu ' + formatter.format(Math.floor(amount * eased)) + ' Éter.';
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  };

  const showMessage = (message, type = '') => {
    claimMessage.textContent = message || '';
    claimMessage.className = 'daily-claim-message' + (type ? ' is-' + type : '');
  };

  const syncButton = () => {
    claimButton.disabled = !dailyAvailable || !captchaToken;
  };

  const showCaptcha = () => { captchaContainer.style.display = ''; };
  const hideCaptcha = () => { captchaContainer.style.display = 'none'; };

  const updateDailyStatus = async () => {
    const response = await fetch('/api/daily', { credentials: 'same-origin', cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.daily) {
      throw new Error(data.error || 'Não foi possível consultar seu resgate diário.');
    }
    const daily = data.daily;
    dailyAvailable = daily.available === true && daily.claimed !== true;
    if (daily.claimed === true || daily.available === false) {
      dailyAvailable = false;
      captchaToken = '';
      claimButton.textContent = 'Daily coletado';
      claimButton.disabled = true;
      hideCaptcha();
      showMessage('');
      resultMessage.hidden = false;
      resultMessage.textContent = 'Você já coletou sua recompensa diária. Ela estará disponível novamente amanhã à meia-noite.';
      resultMessage.classList.add('is-already-claimed');
      return false;
    }

    claimButton.textContent = 'Resgatar Daily';
    resultMessage.hidden = true;
    resultMessage.textContent = '';
    resultMessage.classList.remove('is-already-claimed');
    showMessage('');
    syncButton();
    return true;
  };

  const loadTurnstileScript = () => new Promise((resolve, reject) => {
    if (window.turnstile) return resolve();
    let script = document.querySelector('script[data-aeternus-turnstile]');
    const shouldAppend = !script;
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.aeternusTurnstile = 'true';
    }
    script.addEventListener('load', () => window.turnstile ? resolve() : reject(new Error('Não foi possível iniciar o CAPTCHA.')), { once: true });
    script.addEventListener('error', () => reject(new Error('Falha ao carregar o CAPTCHA.')), { once: true });
    if (shouldAppend) document.head.appendChild(script);
  });

  const setupCaptcha = async () => {
    const response = await fetch('/api/daily/turnstile-config', { credentials: 'same-origin', cache: 'no-store' });
    const config = await response.json().catch(() => ({}));
    if (!response.ok || !config.ok || !config.siteKey) {
      throw new Error(config.error || 'Não foi possível carregar a verificação de segurança.');
    }
    await loadTurnstileScript();
    captchaWidgetId = window.turnstile.render(captchaContainer, {
      sitekey: config.siteKey,
      theme: 'dark',
      callback: (token) => {
        captchaToken = String(token || '');
        syncButton();
        if (captchaToken && dailyAvailable) hideCaptcha();
      },
      'expired-callback': () => {
        captchaToken = '';
        showCaptcha();
        syncButton();
        if (dailyAvailable) showMessage('A verificação expirou. Resolva o CAPTCHA novamente.');
      },
      'error-callback': () => {
        captchaToken = '';
        showCaptcha();
        syncButton();
        showMessage('Não foi possível validar o CAPTCHA. Atualize a página e tente novamente.', 'error');
      }
    });
  };

  const resetCaptcha = () => {
    captchaToken = '';
    showCaptcha();
    syncButton();
    if (window.turnstile && captchaWidgetId !== null) {
      try { window.turnstile.reset(captchaWidgetId); } catch (_) {}
    }
  };

  try {
    const response = await fetch('/api/me', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.authenticated || !data.user) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }
    const user = data.user;
    const fullName = user.global_name || user.username || 'Usuário Discord';
    const charactersPerLine = 15;
    name.replaceChildren();
    for (let index = 0; index < fullName.length; index += charactersPerLine) {
      if (index > 0) name.appendChild(document.createElement('br'));
      name.appendChild(document.createTextNode(fullName.slice(index, index + charactersPerLine)));
    }
    name.title = fullName;
    avatar.src = user.avatar
      ? 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(user.id) + '/' + encodeURIComponent(user.avatar) + '.png?size=128'
      : 'https://cdn.discordapp.com/embed/avatars/0.png';
    account.hidden = false;
    const canClaimDaily = await updateDailyStatus();
    if (canClaimDaily) {
      showCaptcha();
      await setupCaptcha();
    }
  } catch (error) {
    if (error instanceof TypeError) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }
    claimButton.disabled = true;
    claimButton.textContent = 'Resgatar Daily';
    showMessage(error.message || 'Não foi possível carregar o Daily.', 'error');
    return;
  }

  claimButton.addEventListener('click', async () => {
    if (claimButton.disabled || !captchaToken) return;
    const token = captchaToken;
    playAeternusRewardSound();
    claimButton.disabled = true;
    claimButton.textContent = 'Resgatando...';
    showMessage('Validando a verificação e confirmando seu resgate...');
    try {
      const response = await fetch('/api/daily/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        if (data.daily?.claimed) {
          dailyAvailable = false;
          claimButton.textContent = 'Resgatado hoje';
          showMessage(data.error || 'Você já coletou seu daily. Ele estará disponível novamente amanhã, após a meia-noite.');
        } else {
          claimButton.textContent = 'Resgatar Daily';
          showMessage(data.error || 'Não foi possível concluir o resgate. Resolva o CAPTCHA novamente.', 'error');
          resetCaptcha();
        }
        return;
      }
      dailyAvailable = false;
      captchaToken = '';
      claimButton.textContent = 'Daily coletado';
      claimButton.disabled = true;
      showMessage('');
      if (data.test === true) {
        const simulatedAmount = 1000 + Math.floor(Math.random() * 29001);
        showAnimatedTestResult(simulatedAmount);
        return;
      }
      const reward = data.reward || {};
      const amount = Number(reward.amount || 0);
      const balance = Number(reward.balance || 0);
      showMessage('Você recebeu ' + amount.toLocaleString('pt-BR') + ' Éter. Seu saldo agora é ' + balance.toLocaleString('pt-BR') + ' Éter.', 'success');
      if (window.turnstile && captchaWidgetId !== null) {
        try { window.turnstile.reset(captchaWidgetId); } catch (_) {}
      }
    } catch {
      claimButton.textContent = 'Resgatar Daily';
      showMessage('Falha de conexão. Resolva o CAPTCHA novamente e tente outra vez.', 'error');
      resetCaptcha();
    }
  });
});
