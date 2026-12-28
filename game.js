const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let width, height;
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ================= ЗВУКОВОЙ ДВИЖОК =================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let soundEnabled = true;

function initAudio() {
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
}

function toggleSound() {
    soundEnabled = !soundEnabled;
    document.getElementById('sound-btn').innerText = soundEnabled ? '🔊' : '🔇';
}

const SFX = {
    jump() {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(420, audioCtx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.14);
    },
    hit(isHeadshot = false) {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = isHeadshot ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(isHeadshot ? 150 : 190, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(35, audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
        gain.gain.setValueAtTime(isHeadshot ? 0.35 : 0.25, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + (isHeadshot ? 0.32 : 0.15));
    },
    bounce() {
        if (!soundEnabled) return;
        initAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(90, audioCtx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.08);
    },
    whistle(double = false) {
        if (!soundEnabled) return;
        initAudio();
        const playTone = (startTime, duration) => {
            const osc = audioCtx.createOscillator();
            const lfo = audioCtx.createOscillator();
            const lfoGain = audioCtx.createGain();
            const gain = audioCtx.createGain();

            lfo.frequency.value = 38;
            lfoGain.gain.value = 140;
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);

            osc.type = 'sine';
            osc.frequency.setValueAtTime(2800, startTime);

            gain.gain.setValueAtTime(0.01, startTime);
            gain.gain.linearRampToValueAtTime(0.16, startTime + 0.03);
            gain.gain.setValueAtTime(0.16, startTime + duration - 0.04);
            gain.gain.linearRampToValueAtTime(0.01, startTime + duration);

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            lfo.start(startTime);
            osc.start(startTime);
            lfo.stop(startTime + duration);
            osc.stop(startTime + duration);
        };
        const now = audioCtx.currentTime;
        if (double) {
            playTone(now, 0.14);
            playTone(now + 0.2, 0.28);
        } else {
            playTone(now, 0.35);
        }
    },
    score() {
        if (!soundEnabled) return;
        initAudio();
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            const start = audioCtx.currentTime + idx * 0.08;
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.2, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.25);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + 0.25);
        });
    },
    win() {
        if (!soundEnabled) return;
        initAudio();
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            const start = audioCtx.currentTime + idx * 0.11;
            const dur = idx === 3 ? 0.5 : 0.15;
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.14, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + dur);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(start);
            osc.stop(start + dur);
        });
    }
};

// ================= СОСТОЯНИЕ ИГРЫ =================
let currentGame = '';
let currentMode = '';
let gameActive = false;
let roundEnding = false;
let p1Score = 0;
let p2Score = 0;
let winScore = 5;

let gravity = 0.5;
let players = [];
let ball = null;
let hoops = [];
let goals = [];
let particles = [];
let snowFlakes = [];
let roundModifier = {};
let fieldType = {};
let aiTimer = 0;

const FIELD_TYPES = [
    { id: 'normal', name: 'Стандартная арена', friction: 0.80, bounceMult: 1.0, gravMult: 1.0, floorColor: '#2d6a4f', skyTop: '#1b263b', skyBot: '#415a77' },
    { id: 'ice', name: '❄️ Скользкий лёд', friction: 0.975, bounceMult: 1.05, gravMult: 1.0, floorColor: '#90e0ef', skyTop: '#03045e', skyBot: '#0077b6' },
    { id: 'trampoline', name: '🎪 Батутное поле', friction: 0.82, bounceMult: 1.45, gravMult: 0.95, floorColor: '#7209b7', skyTop: '#240046', skyBot: '#5a189a' },
    { id: 'mud', name: '🟤 Вязкая грязь', friction: 0.55, bounceMult: 0.55, gravMult: 1.08, floorColor: '#582f0e', skyTop: '#333d29', skyBot: '#656d4a' },
    { id: 'space', name: '🚀 Космическая станция', friction: 0.88, bounceMult: 1.15, gravMult: 0.52, floorColor: '#495057', skyTop: '#0b090a', skyBot: '#161a1d' }
];

// ================= МЕНЮ И НАВИГАЦИЯ =================
function showMainMenu() {
    gameActive = false;
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('mode-menu').classList.add('hidden');
    document.getElementById('gameover-menu').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('touch-zones').classList.add('hidden');
    document.getElementById('modifier-banner').classList.add('hidden');
    document.getElementById('event-banner').classList.add('hidden');
}

function selectGame(game) {
    initAudio();
    currentGame = game;
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('mode-menu').classList.remove('hidden');
    
    const title = document.getElementById('selected-game-title');
    const btnContainer = document.getElementById('mode-buttons');
    btnContainer.innerHTML = '';

    if (game === 'basket') {
        title.innerText = '🏀 БАСКЕТБОЛ: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">1 Игрок (против Бота)</button>
            <button onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('crazy')">Безумный Рандом (1P)</button>
        `;
    } else if (game === 'box') {
        title.innerText = '🥊 БОКС: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">Классика (Нокаут в голову)</button>
            <button onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('ironfist')">🦾 Железный кулак (Выстрел)</button>
            <button class="red" onclick="startGame('crazy')">Хаос-Бокс (1P)</button>
        `;
    } else if (game === 'soccer') {
        title.innerText = '⚽ ФУТБОЛ: РЕЖИМ';
        btnContainer.innerHTML = `
            <button class="blue" onclick="startGame('1p')">Матч против Бота (до 5)</button>
            <button class="green" onclick="startGame('2p')">2 Игрока (на одном экране)</button>
            <button class="red" onclick="startGame('golden')">Золотой гол (до 1 гола)</button>
            <button class="red" onclick="startGame('crazy')">Безумный футбол (1P)</button>
        `;
    }
}

function startGame(mode) {
    initAudio();
    currentMode = mode;
    p1Score = 0;
    p2Score = 0;
    winScore = (mode === 'golden') ? 1 : 5;
    updateScoreUI();

    document.getElementById('mode-menu').classList.add('hidden');
    document.getElementById('gameover-menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('touch-zones').classList.remove('hidden');
    document.getElementById('modifier-banner').classList.remove('hidden');

    const zLeft = document.getElementById('zone-left');
    const zRight = document.getElementById('zone-right');
    if (currentMode === '2p') {
        zLeft.innerText = 'Игрок 1 (Тап: Вперёд | Свайп: Назад)';
        zRight.innerText = 'Игрок 2 (Тап: Вперёд | Свайп: Назад)';
    } else {
        zLeft.innerText = 'ТАП: ВПЕРЁД | СВАЙП НАЗАД (или левый край): ОТСКОК';
