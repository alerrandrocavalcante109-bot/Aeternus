document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');
  const captchaContainer = document.getElementById('daily-turnstile');
  const claimButton = document.getElementById('daily-claim-button');
  const claimMessage = document.getElementById('daily-claim-message');

  const DAILY_WAIT_MESSAGE = 'Você já coletou seu daily. Ele estará disponível novamente amanhã, após a meia-noite.';
  let captchaToken = '';
  let captchaWidgetId = null;
  let dailyAvailable = false;

  const showMessage = (message, type = '') => {
    claimMessage.textContent = message || '';
    claimMessage.className = 'daily-claim-message' + (type ? ' is-' + type : '');
  };

  const syncButton = () => {
    claimButton.disabled = !dailyAvailable || !captchaToken;
  };

  const hideCaptcha = () => {
    captchaContainer.style.display = 'none';
  };

  const showCaptcha = () => {
    captchaContainer.style.display = '';
  };

  const updateDailyStatus = async () => {
    const response = await fetch('/api/daily', { credentials: 'same-origin', cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.daily) {
      throw new Error(data.error || 'Não foi possível consultar seu resgate diário.');
    }
    // Modo de teste: permite testar o CAPTCHA mesmo se o Daily já estiver coletado.
    // O backend permanece em modo de teste e não credita Éter.
    dailyAvailable = true;
    claimButton.textContent = 'Testar CAPTCHA';
    showMessage(data.daily.claimed
      ? DAILY_WAIT_MESSAGE + ' Você pode testar o CAPTCHA abaixo; nenhum Éter será adicionado.'
      : 'Conclua a verificação para testar o CAPTCHA. Nenhum Éter será adicionado.');
    syncButton();
    return data.daily;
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
    const response = await fetch('/api/daily/turnstile-config', {
      credentials: 'same-origin',
      cache: 'no-store'
    });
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
        if (captchaToken && dailyAvailable) {
          hideCaptcha();
          claimButton.textContent = 'Confirmar teste';
          showMessage('Verificação concluída. Clique em Confirmar teste.');
        }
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
    name.textContent = user.global_name || user.username || 'Usuário Discord';
    avatar.src = user.avatar
      ? 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(user.id) + '/' + encodeURIComponent(user.avatar) + '.png?size=128'
      : 'https://cdn.discordapp.com/embed/avatars/0.png';
    account.hidden = false;

    await updateDailyStatus();
    await setupCaptcha();
  } catch (error) {
    if (error instanceof TypeError) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }
    claimButton.disabled = true;
    claimButton.textContent = 'Resgatar Éter';
    showMessage(error.message || 'Não foi possível carregar o Daily.', 'error');
    return;
  }

  claimButton.addEventListener('click', async () => {
    if (claimButton.disabled || !captchaToken || !dailyAvailable) return;
    const token = captchaToken;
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
          showMessage(data.error || DAILY_WAIT_MESSAGE);
        } else {
          claimButton.textContent = 'Resgatar Éter';
          showMessage(data.error || 'Não foi possível concluir o resgate. Resolva o CAPTCHA novamente.', 'error');
          resetCaptcha();
        }
        return;
      }

      if (data.test === true) {
        dailyAvailable = false;
        captchaToken = '';
        hideCaptcha();
        claimButton.disabled = true;
        claimButton.textContent = 'Teste concluído';
        showMessage(DAILY_WAIT_MESSAGE, 'success');
        return;
      }

      dailyAvailable = false;
      captchaToken = '';
      claimButton.textContent = 'Resgatado hoje';
      syncButton();
      showMessage('Você recebeu ' + Number(data.reward?.amount || 0).toLocaleString('pt-BR') + ' Éter! Seu saldo agora é ' + Number(data.reward?.balance || 0).toLocaleString('pt-BR') + ' Éter.', 'success');
      if (window.turnstile && captchaWidgetId !== null) {
        try { window.turnstile.reset(captchaWidgetId); } catch (_) {}
      }
    } catch {
      claimButton.textContent = 'Resgatar Éter';
      showMessage('Falha de conexão. Resolva o CAPTCHA novamente e tente outra vez.', 'error');
      resetCaptcha();
    }
  });
});