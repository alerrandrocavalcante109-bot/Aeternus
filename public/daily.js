document.addEventListener('DOMContentLoaded', async () => {
  const $ = (id) => document.getElementById(id);
  const claimButton = $('claim-daily');
  const feedback = $('daily-feedback');

  function showFeedback(message, isError = false) {
    feedback.textContent = message || '';
    feedback.classList.toggle('error', isError);
  }

  function format(value) {
    return Number(value || 0).toLocaleString('pt-BR');
  }

  async function api(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: { ...(options.headers || {}), ...(options.body ? { 'Content-Type': 'application/json' } : {}) }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(body.error || 'Não foi possível concluir a solicitação.');
      error.data = body;
      throw error;
    }
    return body;
  }

  function renderDaily(status, reward = null) {
    $('daily-balance').textContent = format(status.balance) + ' ✨';
    $('daily-streak').textContent = format(status.streak || 0) + ' dia(s)';
    $('daily-range').textContent = format(status.dailyMin) + ' a ' + format(status.dailyMax) + ' ✨';
    const claimed = Boolean(status.claimed);
    claimButton.disabled = claimed;
    claimButton.textContent = claimed ? '✓ Daily já resgatado' : '🎁 Resgatar Daily';
    if (reward) {
      showFeedback('Você recebeu +' + format(reward.amount) + ' ✨! Seu saldo foi atualizado.');
    } else if (claimed) {
      showFeedback('Você já resgatou hoje. Volte após meia-noite de Brasília.');
    } else {
      showFeedback('Sua recompensa está disponível. Boa sorte!');
    }
  }

  try {
    const me = await api('/api/me');
    if (!me.authenticated || !me.user) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }

    const user = me.user;
    const displayName = user.global_name || user.username || 'Usuário Discord';
    $('daily-name').textContent = displayName;
    $('daily-user').textContent = displayName;
    $('daily-id').textContent = 'ID: ' + user.id;
    if (user.avatar) {
      $('daily-avatar').src = 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(user.id) + '/' + encodeURIComponent(user.avatar) + '.png?size=128';
    } else {
      $('daily-avatar').src = 'https://cdn.discordapp.com/embed/avatars/0.png';
    }

    const data = await api('/api/daily');
    renderDaily(data.daily);

    claimButton.addEventListener('click', async () => {
      claimButton.disabled = true;
      showFeedback('Resgatando sua recompensa...');
      try {
        const result = await api('/api/daily/claim', { method: 'POST', body: '{}' });
        renderDaily(result.daily, result.reward);
      } catch (error) {
        if (error.data?.daily) renderDaily(error.data.daily);
        showFeedback(error.message, true);
      }
    });
  } catch (error) {
    showFeedback(error.message || 'Não foi possível carregar o Daily.', true);
    if (error.message === 'login_required' || error.message === 'session_expired') {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
    }
  }
});
