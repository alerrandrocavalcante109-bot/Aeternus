const {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder
} = require('discord.js');
const eter = require('../utils/eter');
const bank = require('../utils/bank');
const store = require('../utils/store');
const backup = require('../utils/backup');
const { Kv, isConnected } = require('../utils/mongo');

const CONFIRM_WINDOW_MS = 60_000;

async function getOwnerId(client) {
    const configured = String(process.env.AETERNUS_OWNER_ID || process.env.BOT_OWNER_ID || process.env.OWNER_ID || '').trim();
    if (/^\\d{17,20}$/.test(configured)) return configured;
    try {
        const app = client.application?.owner ? client.application : await client.application?.fetch();
        const owner = app?.owner;
        if (owner?.id) return owner.id;
        if (owner?.ownerId) return owner.ownerId;
    } catch (error) {
        console.error('[resetar-saldos] Falha ao identificar proprietário:', error.message);
    }
    return null;
}

function validMap(value) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function confirmationRow(userId, createdAt) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('resetarsaldos:confirm:' + userId + ':' + createdAt)
            .setLabel('Confirmar reset')
            .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
            .setCustomId('resetarsaldos:cancel:' + userId + ':' + createdAt)
            .setLabel('Cancelar')
            .setStyle(ButtonStyle.Secondary)
    );
}

async function beginReset(source, client, isSlash) {
    const user = isSlash ? source.user : source.author;
    const ownerId = await getOwnerId(client);

    if (!ownerId || user.id !== ownerId) {
        const payload = { content: '❌ Apenas o proprietário da Aeternus pode executar este comando.' };
        return isSlash ? source.reply({ ...payload, ephemeral: true }) : source.reply(payload);
    }

    const payload = {
        content: [
            '⚠️ **RESET COMPLETO DA ECONOMIA — AETERNUS**',
            '',
            'Esta ação apagará os dados econômicos de **todos os usuários**:',
            '• Carteiras e bancos (saldos zerados)',
            '• Trabalho: progresso, ganhos acumulados e cooldowns',
            '• Inventários, itens comprados e itens equipados',
            '• Histórico de transações',
            '• Daily: última coleta e sequência',
            '• Cristais de Proeza (CP) e dados legados de Flocos',
            '',
            'Configurações dos servidores, perfis, moderação e demais sistemas não econômicos serão preservados.',
            '',
            '**Um backup completo será criado antes da alteração.**',
            'A confirmação expira em 60 segundos.'
        ].join('\\n'),
        components: [confirmationRow(user.id, Date.now())]
    };

    return isSlash ? source.reply({ ...payload, ephemeral: true }) : source.reply(payload);
}

async function performReset(interaction) {
    if (!isConnected() || !store.isHydrated()) {
        return interaction.followUp({ content: '❌ Reset cancelado: MongoDB offline ou dados ainda não carregados.', ephemeral: true });
    }

    // Um backup completo no Mongo é obrigatório antes de qualquer alteração.
    const backupResult = await backup.createBackup('pre-reset-economia');
    if (!backupResult?.ok || !backupResult.mongoId) {
        return interaction.followUp({
            content: '❌ Reset cancelado. Não foi possível confirmar o backup no MongoDB; nenhum dado foi alterado.',
            ephemeral: true
        });
    }

    const wallet = eter.all();
    const bankBalances = bank.all();
    if (!validMap(wallet) || !validMap(bankBalances)) {
        return interaction.followUp({
            content: '❌ Reset cancelado: estrutura dos saldos inválida. Nenhum dado foi alterado.',
            ephemeral: true
        });
    }

    const userIds = new Set([...Object.keys(wallet), ...Object.keys(bankBalances)]);
    const cleared = Object.fromEntries([...userIds].map(id => [id, 0]));
    const resetData = {
        'eter.json': { ...cleared },
        'flocos.json': {},
        'bank.json': { ...cleared },
        'work.json': {},
        'workcd.json': {},
        'inventory.json': {},
        'transactions.json': {},
        'daily.json': {},
        'cp.json': {}
    };

    for (const [key, data] of Object.entries(resetData)) {
        store.save(key, data);
    }

    const flushed = await store.flush();
    if (!flushed?.ok) {
        return interaction.followUp({
            content: '⚠️ Backup criado, mas a gravação no MongoDB não foi confirmada. Backup: ' + backupResult.mongoId,
            ephemeral: true
        });
    }

    const docs = await Promise.all(Object.keys(resetData).map(key => Kv.findById(key).lean()));
    const verified = Object.fromEntries(Object.keys(resetData).map((key, index) => [key, docs[index]?.data]));

    if (Object.keys(resetData).some(key => !validMap(verified[key]))) {
        return interaction.followUp({
            content: '⚠️ Não foi possível validar todos os dados após a gravação. Backup: ' + backupResult.mongoId,
            ephemeral: true
        });
    }

    const invalid = Object.keys(resetData).some(key => {
        const data = verified[key];
        if (key === 'eter.json' || key === 'bank.json') {
            return Object.values(data).some(value => Number(value || 0) !== 0);
        }
        return Object.keys(data).length !== 0;
    });

    if (invalid) {
        return interaction.followUp({
            content: '⚠️ A verificação encontrou dados que não foram zerados. Não execute outro reset ainda. Backup: ' + backupResult.mongoId,
            ephemeral: true
        });
    }

    return interaction.followUp({
        content: [
            '✅ **Reset completo da economia concluído e verificado!**',
            '',
            '👥 Contas zeradas: **' + userIds.size.toLocaleString('pt-BR') + '**',
            '👛 Carteiras e bancos: **0 Éter**',
            '💼 Trabalho: progresso, ganhos e cooldowns reiniciados',
            '🎒 Inventários, itens e equipamentos: apagados',
            '🧾 Histórico de transações: apagado',
            '📅 Daily e sequência: reiniciados',
            '💠 CP e dados legados: zerados',
            '💾 Backup de segurança: ' + backupResult.mongoId,
            '',
            'Configurações e sistemas não econômicos foram preservados.'
        ].join('\\n'),
        ephemeral: true
    });
}

module.exports = {
    name: 'resetarsaldos',
    aliases: ['resetar-saldos'],
    description: 'Apagar todos os dados da economia de todos os usuários (somente proprietário)',
    rootSlash: true,
    data: new SlashCommandBuilder()
        .setName('resetar-saldos')
        .setDescription('[ADMIN] Reset completo da economia de todos os usuários'),

    async execute(message, args, client) {
        await beginReset(message, client || message.client, false);
    },

    async executeSlash(interaction, client) {
        await beginReset(interaction, client || interaction.client, true);
    },

    async handleComponent(interaction, client) {
        const parts = String(interaction.customId || '').split(':');
        const action = parts[1];
        const requesterId = parts[2];
        const createdAt = Number(parts[3]);

        if (!['confirm', 'cancel'].includes(action) || !requesterId || !Number.isFinite(createdAt)) {
            return interaction.reply({ content: '❌ Confirmação inválida.', ephemeral: true });
        }

        const ownerId = await getOwnerId(client || interaction.client);
        if (!ownerId || interaction.user.id !== ownerId || interaction.user.id !== requesterId) {
            return interaction.reply({ content: '❌ Apenas o proprietário que iniciou a operação pode confirmar.', ephemeral: true });
        }

        if (Date.now() - createdAt > CONFIRM_WINDOW_MS || Date.now() < createdAt) {
            return interaction.update({
                content: '⌛ Esta confirmação expirou. Execute /resetar-saldos novamente se ainda desejar continuar.',
                components: []
            });
        }

        if (action === 'cancel') {
            return interaction.update({ content: '✧ Reset cancelado. Nenhum dado foi alterado.', components: [] });
        }

        await interaction.deferUpdate();
        await performReset(interaction);
    }
};
