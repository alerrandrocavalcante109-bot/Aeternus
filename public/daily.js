document.addEventListener('DOMContentLoaded', async () => {
  const $ = (id) => document.getElementById(id);
  const serverSelect = $('daily-server');
  const minInput = $('daily-min');
  const maxInput = $('daily-max');
  const saveButton = $('save-daily');
  const status = $('daily-status');
  const backLink = $('back-to-admin');
  let selectedGuildId = new URLSearchParams(location.search).get('guild') || '';

  async function api(url, options) {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'Não foi possível concluir a solicitação.');
    return body;
  }

  function feedback(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  async function loadDaily(guildId) {
    if (!guildId) return;
    selectedGuildId = guildId;
    feedback('Carregando configurações...');
    const data = await api('/api/dashboard/guild/' + encodeURIComponent(guildId) + '/daily');
    minInput.value = data.dailyMin;
    maxInput.value = data.dailyMax;
    backLink.href = '/admin/' + encodeURIComponent(guildId);
    feedback('');
    history.replaceState({}, '', '/daily?guild=' + encodeURIComponent(guildId));
  }

  try {
    const me = await api('/api/me');
    if (!me.authenticated) {
      location.href = '/login?returnTo=' + encodeURIComponent(location.pathname + location.search);
      return;
    }

    const data = await api('/api/dashboard/guilds');
    const guilds = data.guilds || [];
    serverSelect.innerHTML = '';

    if (!guilds.length) {
      throw new Error('Nenhum servidor com permissão de administração foi encontrado.');
    }

    guilds.forEach((guild) => {
      const option = document.createElement('option');
      option.value = guild.id;
      option.textContent = guild.name;
      serverSelect.appendChild(option);
    });

    if (!guilds.some((guild) => guild.id === selectedGuildId)) {
      selectedGuildId = guilds[0].id;
    }
    serverSelect.value = selectedGuildId;
    await loadDaily(selectedGuildId);

    serverSelect.addEventListener('change', () => {
      loadDaily(serverSelect.value).catch((error) => feedback(error.message, true));
    });

    saveButton.addEventListener('click', async () => {
      const min = Number(minInput.value);
      const max = Number(maxInput.value);
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < min || max > 100000000) {
        feedback('Confira os valores: use números inteiros e mínimo menor ou igual ao máximo.', true);
        return;
      }

      saveButton.disabled = true;
      feedback('Salvando...');
      try {
        const result = await api('/api/dashboard/guild/' + encodeURIComponent(selectedGuildId) + '/daily', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dailyMin: min, dailyMax: max })
        });
        minInput.value = result.dailyMin;
        maxInput.value = result.dailyMax;
        feedback('✓ Configurações salvas com sucesso.');
      } catch (error) {
        feedback(error.message, true);
      } finally {
        saveButton.disabled = false;
      }
    });
  } catch (error) {
    feedback(error.message, true);
    serverSelect.innerHTML = '<option value="">Não foi possível carregar os servidores</option>';
  }
});