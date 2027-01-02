const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const tempRoles = require('../utils/tempRoles');

module.exports = {
    name: 'configurar-mensagem-cargo',
    aliases: ['cfg-msg-cargo', 'msgcargo', 'mensagem-cargo'],
    description: 'Configura a mensagem enviada quando um cargo temporário expira',
    category: 'moderacao',

    data: new SlashCommandBuilder()
        .setName('configurar-mensagem-cargo')
        .setDescription('Configura a mensagem de expiração do cargo temporário')
        .addStringOption((o) =>
            o
                .setName('mensagem')
                .setDescription('Texto (use {user} {cargo} {servidor} {tempo_restante} {fim})')
                .setRequired(true)
                .setMaxLength(1500)
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .setDMPermission(false),

    async execute(message, args) {
        if (!message.member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply('❌ Precisa de **Gerenciar Servidor**.');
        }

        const texto = args.join(' ').trim();
        if (!texto) {
            return message.reply(
                'Uso: `O.configurar-mensagem-cargo <mensagem>`\n' +
                'Variáveis: `{user}` `{cargo}` `{servidor}` `{tempo_restante}` `{fim}`'
            );
        }

        const saved = tempRoles.setMessage(message.guild.id, 'expirado', texto);
        return message.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor(0x22c55e)
                    .setTitle('Mensagem de cargo temporário')
                    .setDescription(
                        `Mensagem de expiração configurada:\n```\n${saved}\n```\n` +
                        'Variáveis: `{user}` `{cargo}` `{servidor}` `{tempo_restante}` `{fim}`'
                    )
            ]
        });
    },

    async executeSlash(i) {
        if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return i.reply({
                content: '❌ Precisa de **Gerenciar Servidor**.',
                flags: 64
            });
        }

        const mensagem = i.options.getString('mensagem', true);
        const saved = tempRoles.setMessage(i.guild.id, 'expirado', mensagem);
        return i.reply({
            embeds: [
                new EmbedBuilder()
                    .setColor(0x22c55e)
                    .setTitle('Mensagem de cargo temporário')
                    .setDescription(
                        `Mensagem de expiração configurada:\n```\n${saved}\n```\n` +
                        'Variáveis: `{user}` `{cargo}` `{servidor}` `{tempo_restante}` `{fim}`'
                    )
            ]
        });
    }
};
