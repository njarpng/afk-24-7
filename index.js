const { Client } = require('discord.js-selfbot-v13');
const { joinVoiceChannel, VoiceConnectionStatus } = require('@discordjs/voice'); // Menggunakan library khusus selfbot
require('dotenv').config();

const client = new Client({
    checkUpdate: false,
});

// Konfigurasi Utama (Ambil dari Environment Variables Railway)
const TOKEN = process.env.DISCORD_TOKEN;
const VOICE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID;
const GUILD_ID = process.env.GUILD_ID;
const envBool = (v, def) => (v === undefined || v === '' ? def : v.toLowerCase() === 'true');
const SELF_MUTE = envBool(process.env.SELF_MUTE, true);  // default: true
const SELF_DEAF = envBool(process.env.SELF_DEAF, false); // default: false

client.on('ready', async () => {
    console.log(`Berhasil login sebagai ${client.user.tag}!`);

    
    // 1. Fitur AFK 24/7 di Voice Channel
    connectToVoice();
});

let currentConnection = null;
let reconnectTimer = null;

// Satu timer saja agar event berulang tidak membuat banyak koneksi
function scheduleReconnect(connection, delay) {
    if (connection !== currentConnection || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connectToVoice();
    }, delay);
}

// Fungsi untuk join dan mempertahankan koneksi Voice Channel
function connectToVoice() {
    try {
        const guild = client.guilds.cache.get(GUILD_ID);
        if (!guild) return console.error("Guild (Server) tidak ditemukan!");

        if (currentConnection) {
            // Kosongkan dulu sebelum destroy, agar event 'Destroyed' dari koneksi lama
            // tidak menjadwalkan reconnect lagi (penyebab loop join tiap 5 detik)
            const old = currentConnection;
            currentConnection = null;
            try { old.destroy(); } catch (_) {}
        }

        const connection = joinVoiceChannel({
            channelId: VOICE_CHANNEL_ID,
            guildId: GUILD_ID,
            adapterCreator: guild.voiceAdapterCreator,
            selfMute: SELF_MUTE, // Env SELF_MUTE=true agar akun otomatis ter-mute
            selfDeaf: SELF_DEAF  // Env SELF_DEAF=true agar akun otomatis ter-deafen (menghemat bandwidth)
        });
        currentConnection = connection;

        console.log(`Berhasil join ke Voice Channel ID: ${VOICE_CHANNEL_ID}`);

        // Wajib: tanpa handler 'error', error jaringan (mis. 521) mematikan proses
        connection.on('error', (err) => {
            console.error('Voice connection error:', err && err.message ? err.message : err);
            scheduleReconnect(connection, 5000);
        });

        connection.on('disconnected', () => {
            console.log("Koneksi terputus! Mencoba menyambung kembali dalam 5 detik...");
            scheduleReconnect(connection, 5000);
        });

        connection.on('stateChange', (_old, next) => {
            if (next.status === VoiceConnectionStatus.Destroyed && currentConnection === connection) {
                scheduleReconnect(connection, 5000);
            }
        });

    } catch (error) {
        console.error("Gagal join ke voice channel:", error);
        if (!reconnectTimer) {
            reconnectTimer = setTimeout(() => { reconnectTimer = null; connectToVoice(); }, 10000);
        }
    }
}

// Menjaga script tetap hidup jika ada error tidak terduga
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
});

// Login menggunakan token akun Anda
client.login(TOKEN);
