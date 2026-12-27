document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');
  const captchaContainer = document.getElementById('daily-turnstile');
  const claimButton = document.getElementById('daily-claim-button');
  const claimMessage = document.getElementById('daily-claim-message');
  const quizQuestion = document.getElementById('daily-quiz-question');
  const quizAnswers = document.getElementById('daily-quiz-answers');
  const quizFeedback = document.getElementById('daily-quiz-feedback');

  const DAILY_WAIT_MESSAGE = 'Você já coletou seu daily. Ele estará disponível novamente amanhã, após a meia-noite.';
  let captchaToken = '';
  let captchaWidgetId = null;
  let dailyAvailable = false;

  const loadDailyQuestion = async (discordName) => {
    try {
      const response = await fetch('/daily-questions.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Não foi possível carregar as perguntas.');
      const bank = await response.json();
      const questions = Object.values(bank.categories || {}).flat();
      if (!questions.length) throw new Error('Nenhuma pergunta cadastrada.');
      const question = questions[Math.floor(Math.random() * questions.length)];
      quizQuestion.textContent = question.question;
      quizAnswers.replaceChildren();
      question.answers.forEach((answer, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'daily-quiz-answer';
        button.textContent = String(answer).replaceAll('{discordName}', discordName);
        button.addEventListener('click', () => {
          const correct = index === Number(question.correctIndex);
          quizFeedback.textContent = correct
            ? 'Resposta correta!'
            : 'Resposta incorreta. Tente novamente.';
          quizFeedback.className = 'daily-quiz-feedback ' + (correct ? 'is-correct' : 'is-wrong');
        });
        quizAnswers.appendChild(button);
      });
    } catch (error) {
      quizQuestion.textContent = 'Não foi possível carregar a pergunta.';
      quizFeedback.textContent = error.message;
    }
  };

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
    dailyAvailable = !data.daily.claimed;
    if (data.daily.claimed) {
      claimButton.textContent = 'Resgatado hoje';
      showMessage(data.daily.leftText || DAILY_WAIT_MESSAGE);
    } else {
      claimButton.textContent = 'Resgatar Éter';
      showMessage('Conclua a verificação para liberar seu resgate diário.');
    }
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
          showMessage('Verificação concluída. Clique em Resgatar Éter para confirmar.');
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
    await loadDailyQuestion(name.textContent);

    await updateDailyStatus();
    if (dailyAvailable) await setupCaptcha();
    else hideCaptcha();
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
        claimButton.textContent = 'Coletado hoje';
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