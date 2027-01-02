const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    EmbedBuilder,
    PermissionFlagsBits,
    SlashCommandBuilder
} = require('discord.js');

const WATCH_TOGETHER_APP_ID = '880218394199220334';

async function createCinemaInvite(ctx) {
    const member = ctx.member || ctx.guild?.members?.cache?.get(ctx.user?.id);
    const voice = member?.voice?.channel;

    if (!voice) {
        return { error: 'Entre em um canal de voz antes de iniciar o cinema.' };
    }

    if (![ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(voice.type)) {
        return { error: 'Este canal não permite iniciar uma atividade de cinema.' };
    }

    const botMember = ctx.guild.members.me;
    const permissions = voice.permissionsFor(botMember);

    if (!permissions?.has(PermissionFlagsBits.CreateInstantInvite)) {
        return {
            error: 'Preciso da permissão **Criar convite** neste canal de voz para abrir o Watch Together.'
        };
    }

    const invite = await voice.createInvite({
        targetType: 2,
        targetApplication: WATCH_TOGETHER_APP_ID,
        maxAge: 0,
        maxUses: 0,
        unique: true,
        reason: 'Convite para iniciar a atividade oficial Watch Together.'
    });

    return {
        voice,
        inviteUrl: `https://discord.gg/${invite.code}`
    };
}

function buildCinemaMessage(voice) {
    const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setAuthor({ name: 'AETERNUS • CINEMA' })
        .setTitle('🎬 Sessão de cinema pronta!')
        .setDescription(
            'O convite para abrir o **Watch Together** está pronto. ' +
            'Entre na atividade para montar uma playlist e assistir aos vídeos do YouTube em sincronia com o pessoal da call.\n\n' +
            '⚠️ **Sobre anúncios:** o Watch Together usa o player incorporado do YouTube e não permite entrar na conta durante a sessão. ' +
            'Por isso, anúncios podem aparecer, inclusive para quem tem YouTube Premium.'
        )
        .addFields({
            name: 'Sala de voz',
            value: `<#${voice.id}>`,
            inline: true
        })
        .setFooter({ text: 'Aeternus • Cinema' })
        .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setLabel('Abrir Watch Together')
            .setStyle(ButtonStyle.Link)
            .setURL('https://discord.com/activities/880218394199220334')
    );

    return { embeds: [embed], components: [row] };
}

module.exports = {
    name: 'cinema',
    aliases: ['watchtogether'],
    description: 'Inicia uma sessão de cinema do YouTube na call',
    data: new SlashCommandBuilder()
        .setName('cinema')
        .setDescription('Inicia o Watch Together na sua call de voz'),

    async execute(message) {
        try {
            const result = await createCinemaInvite(message);
            if (result.error) return message.reply({ content: `❌ ${result.error}` });

            const payload = buildCinemaMessage(result.voice);
            payload.components[0].components[0].setURL(result.inviteUrl);
            return message.reply(payload);
        } catch (error) {
            console.error('[cinema] Falha ao criar convite:', error);
            return message.reply('❌ Não consegui criar o convite do Watch Together. Confira se tenho permissão para criar convites neste canal.');
        }
    },

    async executeSlash(interaction) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const result = await createCinemaInvite(interaction);
            if (result.error) {
                return interaction.editReply({ content: `❌ ${result.error}` });
            }

            const payload = buildCinemaMessage(result.voice);
            payload.components[0].components[0].setURL(result.inviteUrl);
            return interaction.editReply(payload);
        } catch (error) {
            console.error('[cinema] Falha ao criar convite:', error);
            return interaction.editReply({
                content: '❌ Não consegui criar o convite do Watch Together. Confira se tenho permissão para criar convites neste canal.'
            });
        }
    }
};
