document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');
  const captchaContainer = document.getElementById('daily-turnstile');
  const claimButton = document.getElementById('daily-claim-button');
  const claimMessage = document.getElementById('daily-claim-message');
  const resultMessage = document.getElementById('daily-result-message');
  const quizQuestion = document.getElementById('daily-quiz-question');
  const quizAnswers = document.getElementById('daily-quiz-answers');
  const quizFeedback = document.getElementById('daily-quiz-feedback');

  const DAILY_WAIT_MESSAGE = 'Você já coletou seu daily. Ele estará disponível novamente amanhã, após a meia-noite.';
  let captchaToken = '';
  let captchaWidgetId = null;
  let dailyAvailable = false;
  let dailyQuestionId = '';
  let selectedAnswerIndex = null;

  const loadDailyQuestion = async (discordName) => {
    try {
      const response = await fetch('/api/daily/question', {
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok || !data.questionId || !Array.isArray(data.answers)) {
        throw new Error(data.error || 'Não foi possível carregar a pergunta.');
      }
      dailyQuestionId = data.questionId;
      selectedAnswerIndex = null;
      quizQuestion.textContent = data.question;
      quizAnswers.replaceChildren();
      data.answers.forEach((answer, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'daily-quiz-answer';
        button.textContent = String(answer).replaceAll('{discordName}', discordName);
        button.addEventListener('click', () => {
          if (selectedAnswerIndex !== null) return;
          selectedAnswerIndex = index;
          quizAnswers.querySelectorAll('button').forEach(item => {
            item.disabled = true;
          });
          button.setAttribute('aria-pressed', 'true');
          quizFeedback.textContent = 'Resposta selecionada. Conclua a verificação para resgatar.';
          quizFeedback.className = 'daily-quiz-feedback';
          syncButton();
        });
        quizAnswers.appendChild(button);
      });
      syncButton();
    } catch (error) {
      quizQuestion.textContent = 'Não foi possível carregar a pergunta.';
      quizFeedback.textContent = error.message;
    }
  };

  // Assinatura sonora original do Aeternus: pequena fanfarra cristalina sintetizada.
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
      const current = Math.floor(amount * eased);
      resultMessage.textContent = 'Resgate feito com sucesso, você recebeu ' + formatter.format(current) + ' Éter.';
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  };

  const showMessage = (message, type = '') => {
    claimMessage.textContent = message || '';
    claimMessage.className = 'daily-claim-message' + (type ? ' is-' + type : '');
  };

  const syncButton = () => {
    claimButton.disabled = !dailyAvailable || !captchaToken || selectedAnswerIndex === null;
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
    // Modo de teste: deixar o botão e o CAPTCHA disponíveis mesmo após coleta anterior.
    dailyAvailable = true;
    if (data.daily.claimed) {
      claimButton.textContent = 'Resgatar Daily';
      showMessage('');
    } else {
      claimButton.textContent = 'Resgatar Daily';
      showMessage('');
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
    // Exibe a pergunta mesmo quando o Daily já foi coletado, para permitir testar o quiz.
    await loadDailyQuestion(name.textContent);
    await setupCaptcha();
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
    if (claimButton.disabled || !captchaToken || selectedAnswerIndex === null) return;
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
        body: JSON.stringify({ token, questionId: dailyQuestionId, answerIndex: selectedAnswerIndex })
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

      dailyAvailable = false;
      captchaToken = '';
      claimButton.textContent = 'Resgatado hoje';
      syncButton();
      const reward = data.reward || {};
      const dailyAmount = Number(reward.dailyAmount ?? reward.amount ?? 0);
      const bonus = Number(reward.bonus || 0);
      const total = Number(reward.amount || dailyAmount);
      const balance = Number(reward.balance || 0);
      if (data.test === true) {
        if (data.quiz?.correct) {
          quizFeedback.textContent = 'Resposta correta. Esta é uma simulação; nenhum Éter foi creditado.';
          quizFeedback.className = 'daily-quiz-feedback is-correct';
        } else {
          quizFeedback.textContent = 'Resposta incorreta. Esta é uma simulação; nenhum Éter foi creditado.';
          quizFeedback.className = 'daily-quiz-feedback is-wrong';
        }
        dailyAvailable = false;
        selectedAnswerIndex = null;
        claimButton.textContent = 'Resgatar Daily';
        claimButton.disabled = true;
        showMessage('');
        const simulatedAmount = 1000 + Math.floor(Math.random() * 29001);
        showAnimatedTestResult(simulatedAmount);
        return;
      }

      if (data.quiz?.correct) {
        quizFeedback.textContent = 'Resposta correta! Bônus de ' + Number(reward.bonusPercent || 0) + '%: +' + bonus.toLocaleString('pt-BR') + ' Éter.';
        quizFeedback.className = 'daily-quiz-feedback is-correct';
      } else {
        quizFeedback.textContent = 'Resposta incorreta. Você recebeu o Daily normal, sem bônus.';
        quizFeedback.className = 'daily-quiz-feedback is-wrong';
      }
      showMessage('Daily: ' + dailyAmount.toLocaleString('pt-BR') + ' Éter' +
        (bonus > 0 ? ' + bônus: ' + bonus.toLocaleString('pt-BR') + ' Éter' : '') +
        '. Total recebido: ' + total.toLocaleString('pt-BR') +
        ' Éter. Seu saldo agora é ' + balance.toLocaleString('pt-BR') + ' Éter.', 'success');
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