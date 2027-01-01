const {
    EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder,
    ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require('discord.js');
const {
    SAFE_MENTIONS, sanitizeReason, resolveMember, checkAction, recordAction
} = require('../utils/moderation');

const CONFIRM_TIMEOUT = 6 * 60 * 1000;

function row(id, disabled = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(id + '_normal').setLabel('Banir usuário')
            .setEmoji('🔨').setStyle(ButtonStyle.Danger).setDisabled(disabled),
        new ButtonBuilder().setCustomId(id + '_silent').setLabel('Banimento silencioso')
            .setStyle(ButtonStyle.Secondary).setDisabled(disabled)
    );
}

async function handle(context, moderator, target, reason, slash) {
    const botMember = await context.guild.members.fetchMe().catch(() => null);
    const check = checkAction(context.guild, moderator, target, botMember, PermissionFlagsBits.BanMembers, 'bannable');
    if (!check.ok) {
        const payload = { content: '❌ Ih, não consegui preparar o banimento! Dá uma conferida nas permissões e na hierarquia.', allowedMentions: SAFE_MENTIONS };
        return slash ? context.reply({ ...payload, ephemeral: true }) : context.reply(payload);
    }

    const customId = 'ban_confirm_' + moderator.id + '_' + Date.now();
    const embed = new EmbedBuilder().setColor(0x8B5CF6)
        .setTitle('⚠️ Opa, opa! Estou prestes a banir um membro do servidor. Tem certeza de que quer continuar?')
        .addFields(
            { name: 'Moderador', value: '<@' + moderator.id + '>', inline: true },
            { name: 'Membro', value: '<@' + target.id + '>', inline: true },
            { name: 'Motivo', value: reason.slice(0, 400) }
        ).setFooter({ text: 'Você tem 6 minutos para confirmar.' });
    const payload = { embeds: [embed], components: [row(customId)], allowedMentions: SAFE_MENTIONS };
    const sent = slash ? await context.reply({ ...payload, fetchReply: true }) : await context.reply(payload);
    const collector = sent.createMessageComponentCollector({
        filter: i => (i.customId === customId + '_normal' || i.customId === customId + '_silent') && i.user.id === moderator.id,
        time: CONFIRM_TIMEOUT, max: 1
    });

    collector.on('collect', async i => {
        await i.deferUpdate().catch(() => null);
        const silent = i.customId === customId + '_silent';
        await sent.edit({ components: [row(customId, true)] }).catch(() => null);
        try {
            const currentModerator = await context.guild.members.fetch(moderator.id).catch(() => null);
            const currentTarget = await context.guild.members.fetch(target.id).catch(() => null);
            const currentBot = await context.guild.members.fetchMe().catch(() => null);
            const currentCheck = checkAction(context.guild, currentModerator, currentTarget, currentBot, PermissionFlagsBits.BanMembers, 'bannable');
            if (!currentCheck.ok) {
                return sent.reply({ content: '❌ Opa, não consegui continuar com o banimento! As permissões ou a hierarquia mudaram, então não executei a ação.', allowedMentions: SAFE_MENTIONS });
            }
            await currentTarget.ban({ reason: (reason + ' · por ' + currentModerator.user.tag).slice(0, 512) });
            if (!silent) await recordAction(context.guild, 'ban', currentModerator.user, currentTarget, reason);
            const result = new EmbedBuilder().setColor(0x22C55E)
                .setTitle('🔨 Prontinho! Já cuidei disso. O membro foi banido e está fora do nosso servidor!')
                .addFields(
                    { name: 'Moderador', value: '<@' + currentModerator.id + '>', inline: true },
                    { name: 'Membro banido', value: '<@' + currentTarget.id + '>', inline: true },
                    { name: 'Motivo', value: reason }
                ).setFooter({ text: 'Aeternus • Moderação' }).setTimestamp();
            await sent.reply({ embeds: [result], allowedMentions: SAFE_MENTIONS });
        } catch (error) {
            console.error('[ban] Falha ao banir:', error?.message || error);
            await sent.reply({
                content: '❌ Ah, não! Tentei realizar o banimento, mas alguma coisa deu errado. Dá uma olhadinha nas minhas permissões?',
                allowedMentions: SAFE_MENTIONS
            }).catch(() => null);
        }
    });
    collector.on('end', async (_collected, reasonEnd) => {
        await sent.edit({ components: [row(customId, true)] }).catch(() => null);
        if (reasonEnd === 'time') await sent.reply({
            content: '⏰ Eita! Você demorou demais! Minha confirmação expirou e o banimento não foi realizado. O membro escapou dessa vez!',
            allowedMentions: SAFE_MENTIONS
        }).catch(() => null);
    });
}

module.exports = {
    name: 'ban', aliases: ['banir'], description: 'Banir um membro do servidor', rootSlash: true,
    data: new SlashCommandBuilder().setName('banir').setDescription('Aplicar uma ação de banimento')
        .addSubcommand(sc => sc.setName('membro').setDescription('Solicitar o banimento de um membro')
            .addUserOption(o => o.setName('usuario').setDescription('Membro que será banido').setRequired(true))
            .addStringOption(o => o.setName('motivo').setDescription('Motivo do banimento').setMaxLength(400)))
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),

    async execute(message, args) {
        if (!message.guild || !message.member) return message.reply({ content: '❌ Esse comando só funciona dentro de um servidor, viu?', allowedMentions: SAFE_MENTIONS });
        const target = resolveMember(message, args);
        if (!target) return message.reply({ content: '🤔 Não encontrei esse membro! Mencione alguém do servidor ou informe um ID válido.', allowedMentions: SAFE_MENTIONS });
        const reason = sanitizeReason(args.slice(1).join(' '));
        return handle(message, message.member, target, reason, false);
    },

    async executeSlash(i) {
        if (!i.inGuild()) return i.reply({ content: '❌ Esse comando só funciona dentro de um servidor, viu?', ephemeral: true });
        if (i.options.getSubcommand(false) !== 'membro') return i.reply({ content: 'Use /banir membro para solicitar o banimento.', ephemeral: true });
        const moderator = await i.guild.members.fetch(i.user.id).catch(() => null);
        const user = i.options.getUser('usuario', true);
        const target = await i.guild.members.fetch(user.id).catch(() => null);
        if (!moderator || !target) return i.reply({ content: '🤔 Não consegui encontrar o moderador ou o membro. Confira se ele ainda está no servidor!', ephemeral: true });
        return handle(i, moderator, target, sanitizeReason(i.options.getString('motivo')), true);
    }
};
