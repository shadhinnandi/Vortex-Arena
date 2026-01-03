// ============================================
// CONSTANTS & CONFIGURATION
// ============================================
const API_BASE = 'http://localhost:7320/api';
const CANVAS_WIDTH = window.innerWidth;
const CANVAS_HEIGHT = window.innerHeight;

const GAME_STATES = {
    LOGIN: 'LOGIN',
    LOBBY: 'LOBBY',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED'
};

const WEAPON_DATA = {
    'AKM': { damage: 20, fireRate: 110, reloadTime: 2500, magSize: 30, ammo: 120, speed: 12 },
    'M416': { damage: 20, fireRate: 95, reloadTime: 2200, magSize: 30, ammo: 120, speed: 14 },
    'UZI': { damage: 20, fireRate: 55, reloadTime: 1800, magSize: 25, ammo: 120, speed: 16 },
    'UMP': { damage: 20, fireRate: 95, reloadTime: 2000, magSize: 25, ammo: 120, speed: 14 },
    'Shotgun': { damage: 60, fireRate: 850, reloadTime: 3000, magSize: 5, ammo: 25, speed: 10 }
};

// 8 Bangladesh Division areas - larger and more spaced out
const MAP_AREAS = [
    { name: 'Dhaka Division', x: 200, y: 250, width: 500, height: 400, color: '#4f5b66' },
    { name: 'Chattogram Division', x: 950, y: 300, width: 520, height: 420, color: '#555' },
    { name: 'Khulna Division', x: 1700, y: 200, width: 500, height: 400, color: '#6a5f4f' },
    { name: 'Rajshahi Division', x: 350, y: 950, width: 520, height: 420, color: '#5a5a5a' },
    { name: 'Barishal Division', x: 1150, y: 1000, width: 500, height: 400, color: '#4a4a4a' },
    { name: 'Sylhet Division', x: 1900, y: 950, width: 500, height: 420, color: '#606060' },
    { name: 'Rangpur Division', x: 500, y: 1650, width: 550, height: 450, color: '#546e7a' },
    { name: 'Mymensingh Division', x: 1400, y: 1700, width: 520, height: 420, color: '#455a64' }
];

// ============================================
// GAME STATE
// ============================================
let gameState = GAME_STATES.LOGIN;
let playerProfile = null;
let camera = { x: 0, y: 0 };
let worldSize = { width: 3500, height: 2500 }; // Increased for 8 larger divisions
let enemySpawnTimer = 0;
const ENEMY_SPAWN_INTERVAL = 9000;
const MAX_ENEMIES = 12;

// ============================================
// CLASSES
// ============================================
class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 42;
        this.height = 42;
        this.speed = 4.5;
        this.health = 120;
        this.maxHealth = 120;
        this.angle = 0;
        this.weapons = [];
        this.currentWeaponIndex = 0;
        this.score = 0;
        this.kills = 0;
        this.color = '#3498db';
        this.canShoot = true;
        this.isReloading = false;
    }

    update(keys, mousePos) {
        // Arrow keys only for movement
        if (keys['ArrowUp']) this.y -= this.speed;
        if (keys['ArrowDown']) this.y += this.speed;
        if (keys['ArrowLeft']) this.x -= this.speed;
        if (keys['ArrowRight']) this.x += this.speed;

        this.x = Math.max(0, Math.min(worldSize.width - this.width, this.x));
        this.y = Math.max(0, Math.min(worldSize.height - this.height, this.y));

        const dx = mousePos.worldX - (this.x + this.width / 2);
        const dy = mousePos.worldY - (this.y + this.height / 2);
        this.angle = Math.atan2(dy, dx);
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.angle);
        
        // Body
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        
        // Gun barrel
        ctx.fillStyle = '#222';
        ctx.fillRect(this.width / 2, -5, 20, 10);
        
        ctx.restore();
    }

    shoot() {
        if (!this.canShoot || this.isReloading || this.weapons.length === 0) return null;
        
        const weapon = this.weapons[this.currentWeaponIndex];
        if (weapon.currentAmmo <= 0) return null;

        weapon.currentAmmo--;
        this.canShoot = false;
        setTimeout(() => this.canShoot = true, weapon.fireRate);

        const bulletX = this.x + this.width / 2 + Math.cos(this.angle) * 30;
        const bulletY = this.y + this.height / 2 + Math.sin(this.angle) * 30;
        return new Bullet(bulletX, bulletY, this.angle, weapon.speed, weapon.damage, 'player');
    }

    reload() {
        if (this.isReloading || this.weapons.length === 0) return;
        
        const weapon = this.weapons[this.currentWeaponIndex];
        if (weapon.currentAmmo >= weapon.magSize || weapon.reserveAmmo <= 0) return;

        this.isReloading = true;
        setTimeout(() => {
            const needed = weapon.magSize - weapon.currentAmmo;
            const toReload = Math.min(needed, weapon.reserveAmmo);
            weapon.currentAmmo += toReload;
            weapon.reserveAmmo -= toReload;
            this.isReloading = false;
        }, weapon.reloadTime);
    }

    switchWeapon() {
        if (this.weapons.length < 2) return;
        this.currentWeaponIndex = (this.currentWeaponIndex + 1) % this.weapons.length;
    }

    heal(amount) {
        this.health = Math.min(this.maxHealth, this.health + amount);
    }

    takeDamage(amount) {
        this.health = Math.max(0, this.health - amount);
    }
}

class EnemyBot {
    constructor(x, y, areaName) {
        this.x = x;
        this.y = y;
        this.width = 35;
        this.height = 35;
        this.speed = 1.35;
        this.health = 60;
        this.maxHealth = 60;
        this.angle = 0;
        this.color = '#e74c3c';
        this.canShoot = true;
        this.damage = 20; // Player dies in 5 bullets (100 HP / 5 = 20)
        this.fireRate = 1700;
        this.detectionRange = 450;
        this.shootRange = 400;
        this.areaName = areaName;
        this.alive = true;
    }

    update(player) {
        if (!this.alive) return;

        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        this.angle = Math.atan2(dy, dx);

        if (distance < this.detectionRange) {
            if (distance > 100) {
                this.x += Math.cos(this.angle) * this.speed;
                this.y += Math.sin(this.angle) * this.speed;
            }
        }

        this.x = Math.max(0, Math.min(worldSize.width - this.width, this.x));
        this.y = Math.max(0, Math.min(worldSize.height - this.height, this.y));
    }

    draw(ctx) {
        if (!this.alive) return;

        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        ctx.rotate(this.angle);
        
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        
        ctx.fillStyle = '#000';
        ctx.fillRect(this.width / 2, -4, 15, 8);
        
        ctx.restore();

        // Health bar
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(this.x, this.y - 15, this.width, 5);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(this.x, this.y - 15, this.width * (this.health / this.maxHealth), 5);
    }

    tryShoot(player) {
        if (!this.canShoot || !this.alive) return null;

        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < this.shootRange) {
            this.canShoot = false;
            setTimeout(() => this.canShoot = true, this.fireRate);

            const bulletX = this.x + this.width / 2 + Math.cos(this.angle) * 20;
            const bulletY = this.y + this.height / 2 + Math.sin(this.angle) * 20;
            return new Bullet(bulletX, bulletY, this.angle, 8, this.damage, 'enemy');
        }
        return null;
    }

    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            this.alive = false;
            this.health = 0;
        }
    }
}

class Bullet {
    constructor(x, y, angle, speed, damage, owner) {
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.speed = speed;
        this.damage = damage;
        this.owner = owner;
        this.radius = 4;
        this.alive = true;
    }

    update() {
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed;

        if (this.x < 0 || this.x > worldSize.width || this.y < 0 || this.y > worldSize.height) {
            this.alive = false;
        }
    }

    draw(ctx) {
        ctx.fillStyle = this.owner === 'player' ? '#f39c12' : '#c0392b';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
    }

    checkCollision(entity) {
        return this.x > entity.x && this.x < entity.x + entity.width &&
               this.y > entity.y && this.y < entity.y + entity.height;
    }
}

class ItemPickup {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.width = 30;
        this.height = 30;
        this.available = true;
        this.respawnTime = 12000;
        this.respawnTimer = 0;
    }

    update(deltaTime) {
        if (!this.available) {
            this.respawnTimer += deltaTime;
            if (this.respawnTimer >= this.respawnTime) {
                this.available = true;
                this.respawnTimer = 0;
            }
        }
    }

    draw(ctx) {
        if (!this.available) return;

        ctx.fillStyle = this.getColor();
        ctx.fillRect(this.x, this.y, this.width, this.height);
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(this.x, this.y, this.width, this.height);
        
        ctx.fillStyle = '#fff';
        ctx.font = '10px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(this.getLabel(), this.x + this.width / 2, this.y - 5);
    }

    getColor() {
        switch (this.type) {
            case 'firstaid': return '#2ecc71';
            case 'medkit': return '#27ae60';
            case 'boost': return '#3498db';
            case 'helmet': return '#95a5a6';
            case 'vest': return '#7f8c8d';
            default: return '#fff';
        }
    }

    getLabel() {
        switch (this.type) {
            case 'firstaid': return 'AID';
            case 'medkit': return 'MED';
            case 'boost': return 'BOOST';
            case 'helmet': return 'HELM';
            case 'vest': return 'VEST';
            default: return '?';
        }
    }

    checkPickup(player) {
        if (!this.available) return false;
        return player.x < this.x + this.width &&
               player.x + player.width > this.x &&
               player.y < this.y + this.height &&
               player.y + player.height > this.y;
    }
}

// ============================================
// GAME INSTANCE
// ============================================
let player = null;
let enemies = [];
let bullets = [];
let items = [];
let keys = {};
let mousePos = { x: 0, y: 0, worldX: 0, worldY: 0 };
let lastTime = 0;

// ============================================
// INVENTORY & ITEMS SYSTEM
// ============================================
let gameInventory = {
    firstAidCount: 0,
    medkitCount: 0,
    boostCount: 0,
    sharedAmmo: 120
};

let boostActive = false;
let boostTimer = 0;
let soundEnabled = true;

// ============================================
// SOUND MANAGER
// ============================================
const SoundManager = {
    play: (soundId) => {
        if (!soundEnabled) return;
        const audio = document.getElementById(soundId);
        if (audio) {
            audio.currentTime = 0;
            audio.play().catch(() => {});
        }
    },
    setVolume: (volume) => {
        const vol = volume / 100;
        document.querySelectorAll('audio').forEach(audio => {
            audio.volume = vol;
        });
    },
    toggleMute: () => {
        soundEnabled = !soundEnabled;
        return soundEnabled;
    }
};

// ============================================
// ITEM USAGE FUNCTIONS
// ============================================
function useFirstAid() {
    if (!player || gameInventory.firstAidCount <= 0) return false;
    if (player.health >= player.maxHealth) return false;
    
    gameInventory.firstAidCount--;
    player.heal(40);
    SoundManager.play('sound-heal');
    updateHUD();
    return true;
}

function useMedKit() {
    if (!player || gameInventory.medkitCount <= 0) return false;
    if (player.health >= player.maxHealth) return false;
    
    gameInventory.medkitCount--;
    player.heal(100);
    SoundManager.play('sound-heal');
    updateHUD();
    return true;
}

function useBoost() {
    if (!player || gameInventory.boostCount <= 0) return false;
    if (player.health >= player.maxHealth) return false;
    
    gameInventory.boostCount--;
    player.heal(20); // Instant +20 HP (no gradual effect)
    SoundManager.play('sound-heal');
    updateHUD();
    return true;
}

// ============================================
// INITIALIZATION
// ============================================
function initGame() {
    const canvas = document.getElementById('game-canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    setupEventListeners();
    setupBackgroundMusic();
    startSplash();
}

function setupBackgroundMusic() {
    const music = document.getElementById('theme-music');
    if (!music) return;
    
    music.volume = 0.5;
    
    // Play immediately without delay
    const playPromise = music.play();
    if (playPromise !== undefined) {
        playPromise.catch(() => {
            // Browser blocked auto-play, wait for user interaction
            const startMusic = () => {
                music.play();
                document.removeEventListener('click', startMusic);
                document.removeEventListener('keydown', startMusic);
            };
            document.addEventListener('click', startMusic);
            document.addEventListener('keydown', startMusic);
        });
    }
}

function startSplash() {
    const splash = document.getElementById('splash-screen');
    const login = document.getElementById('login-screen');
    const duration = 5000;

    // Ensure bar animation restarts
    const fill = document.getElementById('splash-loading');
    fill.style.animation = 'none';
    // force reflow
    void fill.offsetWidth;
    fill.style.animation = 'loadingFill 4.8s ease-out forwards';

    setTimeout(() => {
        splash.classList.add('hidden');
        splash.classList.remove('active');
        login.classList.add('active');
    }, duration);
}

function setupEventListeners() {
    // Login / Register
    document.getElementById('login-btn').addEventListener('click', () => handleLogin('login'));
    document.getElementById('register-btn').addEventListener('click', () => handleLogin('register'));
    document.getElementById('password-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleLogin('login');
    });

    // Lobby
    document.getElementById('start-game-btn').addEventListener('click', startGame);
    document.getElementById('switch-guns-btn').addEventListener('click', () => {
        document.getElementById('weapon-modal').classList.add('active');
    });
    document.getElementById('change-dress-btn').addEventListener('click', () => {
        document.getElementById('dress-modal').classList.add('active');
    });
    document.getElementById('view-bag-btn').addEventListener('click', () => {
        updateInventoryDisplay();
        document.getElementById('inventory-modal').classList.add('active');
    });
    document.getElementById('shortcuts-btn').addEventListener('click', () => {
        document.getElementById('controls-help').classList.add('active');
    });

    // Weapon modal
    document.getElementById('save-weapons-btn').addEventListener('click', saveWeapons);
    document.getElementById('close-weapons-btn').addEventListener('click', () => {
        document.getElementById('weapon-modal').classList.remove('active');
    });

    // Dress modal
    document.querySelectorAll('.dress-option').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const dress = e.target.dataset.dress;
            changeDress(dress);
        });
    });
    document.getElementById('close-dress-btn').addEventListener('click', () => {
        document.getElementById('dress-modal').classList.remove('active');
    });

    // Inventory modal
    document.getElementById('close-inventory-btn').addEventListener('click', () => {
        document.getElementById('inventory-modal').classList.remove('active');
    });

    // Settings
    document.getElementById('sound-slider').addEventListener('input', (e) => {
        const volume = e.target.value;
        document.getElementById('volume-display').textContent = volume;
        document.getElementById('pause-sound-slider').value = volume;
        document.getElementById('pause-volume-display').textContent = volume;
        const music = document.getElementById('theme-music');
        if (music) music.volume = volume / 100;
    });
    document.getElementById('brightness-slider').addEventListener('input', (e) => {
        document.getElementById('brightness-display').textContent = e.target.value;
        document.body.style.filter = `brightness(${e.target.value}%)`;
    });

    // Pause menu
    document.getElementById('pause-btn').addEventListener('click', () => {
        gameState = GAME_STATES.PAUSED;
        document.getElementById('pause-menu').classList.add('active');
    });
    document.getElementById('resume-btn').addEventListener('click', () => {
        gameState = GAME_STATES.PLAYING;
        document.getElementById('pause-menu').classList.remove('active');
    });
    document.getElementById('quit-btn').addEventListener('click', quitToLobby);
    document.getElementById('pause-sound-slider').addEventListener('input', (e) => {
        const volume = e.target.value;
        document.getElementById('pause-volume-display').textContent = volume;
        document.getElementById('sound-slider').value = volume;
        document.getElementById('volume-display').textContent = volume;
        const music = document.getElementById('theme-music');
        if (music) music.volume = volume / 100;
    });

    // Bag modal controls
    document.getElementById('bag-btn').addEventListener('click', () => {
        updateBagDisplay();
        document.getElementById('bag-modal').classList.add('active');
    });
    document.getElementById('close-bag-btn').addEventListener('click', () => {
        document.getElementById('bag-modal').classList.remove('active');
    });

    // Item usage buttons
    document.querySelectorAll('.use-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const itemType = e.target.dataset.item;
            if (itemType === 'firstaid') useFirstAid();
            else if (itemType === 'medkit') useMedKit();
            else if (itemType === 'boost') useBoost();
            updateBagDisplay();
        });
    });

    // Controls help screen
    const controlsHelp = document.getElementById('controls-help');
    document.getElementById('close-controls-btn').addEventListener('click', () => {
        controlsHelp.classList.remove('active');
    });

    // Game controls
    document.addEventListener('keydown', (e) => {
        keys[e.key] = true;
        
        // Escape key - pause/resume or close modals
        if (e.key === 'Escape' || e.key === 'Esc') {
            if (document.getElementById('controls-help').classList.contains('active')) {
                document.getElementById('controls-help').classList.remove('active');
                e.preventDefault();
                return;
            }
            if (document.getElementById('bag-modal').classList.contains('active')) {
                document.getElementById('bag-modal').classList.remove('active');
                e.preventDefault();
                return;
            }
            // Toggle pause/resume
            if (gameState === GAME_STATES.PLAYING) {
                gameState = GAME_STATES.PAUSED;
                document.getElementById('pause-menu').classList.add('active');
            } else if (gameState === GAME_STATES.PAUSED) {
                gameState = GAME_STATES.PLAYING;
                document.getElementById('pause-menu').classList.remove('active');
            }
            e.preventDefault();
            return;
        }
        
        if (gameState === GAME_STATES.PLAYING) {
            // Reload
            if (e.key === 'r' || e.key === 'R') {
                player.reload();
                e.preventDefault();
            }
            
            // Weapon switch - Q only
            if (e.key === 'q' || e.key === 'Q') {
                player.switchWeapon();
                updateWeaponUI();
                e.preventDefault();
            }
            
            // Item usage - 1/2/3 for healing items
            if (e.key === '1') {
                useFirstAid();
                e.preventDefault();
            } else if (e.key === '2') {
                useMedKit();
                e.preventDefault();
            } else if (e.key === '3') {
                useBoost();
                e.preventDefault();
            }
            
            // Bag - B key
            if (e.key === 'b' || e.key === 'B') {
                const bagModal = document.getElementById('bag-modal');
                if (bagModal.classList.contains('active')) {
                    bagModal.classList.remove('active');
                } else {
                    updateBagDisplay();
                    bagModal.classList.add('active');
                }
                e.preventDefault();
            }
        }
    });
    document.addEventListener('keyup', (e) => {
        keys[e.key] = false;
    });

    const canvas = document.getElementById('game-canvas');
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mousePos.x = e.clientX - rect.left;
        mousePos.y = e.clientY - rect.top;
        mousePos.worldX = mousePos.x + camera.x;
        mousePos.worldY = mousePos.y + camera.y;
    });
    canvas.addEventListener('mousedown', (e) => {
        if (gameState === GAME_STATES.PLAYING && e.button === 0) {
            const bullet = player.shoot();
            if (bullet) {
                bullets.push(bullet);
                SoundManager.play('sound-gunfire');
            }
        }
    });
}

// ============================================
// API CALLS
// ============================================
async function handleLogin(mode = 'login') {
    const username = document.getElementById('username-input').value.trim();
    const password = document.getElementById('password-input').value;
    const errorDiv = document.getElementById('login-error');

    if (!username || !password) {
        errorDiv.textContent = 'Please enter username and password';
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        if (!response.ok) throw new Error('Login failed');

        playerProfile = await response.json();
        if (mode === 'register') {
            errorDiv.textContent = 'Account ready! You can start playing now.';
        }
        showLobby();
    } catch (error) {
        errorDiv.textContent = 'Login failed. Please try again.';
        console.error('Login error:', error);
    }
}

async function syncInventoryToServer() {
    if (!playerProfile) return;

    try {
        const response = await fetch(`${API_BASE}/sync-inventory`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: playerProfile.userId,
                primaryWeapon: playerProfile.inventory.primaryWeapon,
                secondaryWeapon: playerProfile.inventory.secondaryWeapon,
                firstAidCount: playerProfile.inventory.firstAidCount,
                medkitCount: playerProfile.inventory.medkitCount,
                boostCount: playerProfile.inventory.boostCount,
                helmetLevel: playerProfile.inventory.helmetLevel,
                vestLevel: playerProfile.inventory.vestLevel
            })
        });

        if (response.ok) {
            playerProfile = await response.json();
        }
    } catch (error) {
        console.error('Sync error:', error);
    }
}

async function updateStatsOnServer() {
    if (!playerProfile || !player) return;

    try {
        const response = await fetch(`${API_BASE}/update-stats`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: playerProfile.userId,
                totalKills: player.kills,
                highScore: player.score,
                health: player.health
            })
        });

        if (response.ok) {
            playerProfile = await response.json();
        }
    } catch (error) {
        console.error('Stats update error:', error);
    }
}

async function handleKillOnServer(scoreGain) {
    if (!playerProfile) return;

    try {
        await fetch(`${API_BASE}/handle-kill`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId: playerProfile.userId,
                scoreGain: scoreGain
            })
        });
    } catch (error) {
        console.error('Kill update error:', error);
    }
}

// ============================================
// UI FUNCTIONS
// ============================================
function showLobby() {
    gameState = GAME_STATES.LOBBY;
    document.getElementById('login-screen').classList.remove('active');
    document.getElementById('lobby-screen').classList.add('active');
    
    document.getElementById('lobby-username').textContent = playerProfile.username;
    document.getElementById('lobby-kills').textContent = playerProfile.stats.totalKills;
    document.getElementById('lobby-score').textContent = playerProfile.stats.highScore;

    document.getElementById('primary-weapon').value = playerProfile.inventory.primaryWeapon;
    document.getElementById('secondary-weapon').value = playerProfile.inventory.secondaryWeapon;
}

function updateInventoryDisplay() {
    if (!playerProfile) return;
    document.getElementById('inv-helmet').textContent = playerProfile.inventory.helmetLevel;
    document.getElementById('inv-vest').textContent = playerProfile.inventory.vestLevel;
    document.getElementById('inv-firstaid').textContent = playerProfile.inventory.firstAidCount;
    document.getElementById('inv-medkit').textContent = playerProfile.inventory.medkitCount;
    document.getElementById('inv-boost').textContent = playerProfile.inventory.boostCount;
}

function updateHUD() {
    if (!player) return;

    // Health display with color coding
    document.getElementById('health-value').textContent = Math.floor(player.health);
    const healthPercent = (player.health / player.maxHealth) * 100;
    const healthBar = document.getElementById('health-bar');
    healthBar.style.width = `${healthPercent}%`;
    
    // Health bar color based on percentage
    if (healthPercent > 60) {
        healthBar.style.background = '#2ecc71'; // Green
    } else if (healthPercent > 30) {
        healthBar.style.background = '#f39c12'; // Yellow
    } else {
        healthBar.style.background = '#e74c3c'; // Red
    }
    
    document.getElementById('current-score').textContent = player.score;
    document.getElementById('current-kills').textContent = player.kills;

    // Update inventory display with game inventory
    document.getElementById('hud-firstaid').textContent = gameInventory.firstAidCount;
    document.getElementById('hud-medkit').textContent = gameInventory.medkitCount;
    document.getElementById('hud-boost').textContent = gameInventory.boostCount;

    updateWeaponUI();
}

function updateBagDisplay() {
    document.getElementById('bag-firstaid-count').textContent = gameInventory.firstAidCount;
    document.getElementById('bag-medkit-count').textContent = gameInventory.medkitCount;
    document.getElementById('bag-boost-count').textContent = gameInventory.boostCount;
    
    // Enable/disable use buttons based on availability and player health
    if (!player) return;
    
    const firstAidBtn = document.querySelector('[data-item="firstaid"].use-btn');
    const medkitBtn = document.querySelector('[data-item="medkit"].use-btn');
    const boostBtn = document.querySelector('[data-item="boost"].use-btn');
    
    firstAidBtn.disabled = gameInventory.firstAidCount <= 0 || player.health >= player.maxHealth;
    medkitBtn.disabled = gameInventory.medkitCount <= 0 || player.health >= player.maxHealth;
    boostBtn.disabled = gameInventory.boostCount <= 0 || player.health >= player.maxHealth;
}

function updateWeaponUI() {
    if (!player || player.weapons.length === 0) return;

    player.weapons.forEach((weapon, index) => {
        const slot = document.getElementById(`weapon-slot-${index + 1}`);
        const nameEl = document.getElementById(`weapon-name-${index + 1}`);
        const ammoEl = document.getElementById(`weapon-ammo-${index + 1}`);

        nameEl.textContent = weapon.name;
        ammoEl.textContent = `${weapon.currentAmmo}/${weapon.reserveAmmo}`;

        if (index === player.currentWeaponIndex) {
            slot.classList.add('active');
        } else {
            slot.classList.remove('active');
        }
    });
}

function saveWeapons() {
    const primary = document.getElementById('primary-weapon').value;
    const secondary = document.getElementById('secondary-weapon').value;

    playerProfile.inventory.primaryWeapon = primary;
    playerProfile.inventory.secondaryWeapon = secondary;

    syncInventoryToServer();
    document.getElementById('weapon-modal').classList.remove('active');
}

function changeDress(dress) {
    playerProfile.currentDress = dress;
    
    if (dress === 'Default') player.color = '#3498db';
    else if (dress === 'Camo') player.color = '#27ae60';
    else if (dress === 'Urban') player.color = '#7f8c8d';

    document.getElementById('dress-modal').classList.remove('active');
}

// ============================================
// GAME LOGIC
// ============================================
function startGame() {
    gameState = GAME_STATES.PLAYING;
    document.getElementById('lobby-screen').classList.remove('active');
    document.getElementById('game-screen').classList.add('active');

    initializeGameWorld();
    requestAnimationFrame(gameLoop);
}

function initializeGameWorld() {
    player = new Player(200, worldSize.height - 240);
    player.health = Math.max(playerProfile.stats.health, 100);
    player.score = 0;
    player.kills = 0;

    // Set player color based on dress
    changeDress(playerProfile.currentDress);

    // Setup weapons
    player.weapons = [];
    const primaryData = WEAPON_DATA[playerProfile.inventory.primaryWeapon];
    const secondaryData = WEAPON_DATA[playerProfile.inventory.secondaryWeapon];

    player.weapons.push({
        name: playerProfile.inventory.primaryWeapon,
        ...primaryData,
        currentAmmo: primaryData.magSize,
        reserveAmmo: primaryData.ammo
    });
    player.weapons.push({
        name: playerProfile.inventory.secondaryWeapon,
        ...secondaryData,
        currentAmmo: secondaryData.magSize,
        reserveAmmo: secondaryData.ammo
    });

    // Initialize inventory from lobby selections
    gameInventory = {
        firstAidCount: playerProfile.inventory.firstAidCount,
        medkitCount: playerProfile.inventory.medkitCount,
        boostCount: playerProfile.inventory.boostCount,
        sharedAmmo: 120
    };
    
    boostActive = false;
    boostTimer = 0;

    // Spawn enemies gradually; start with a few far from the player
    enemies = [];
    enemySpawnTimer = 0;
    spawnEnemyBatch(3, 600);

    // Spawn items
    items = [];
    const itemTypes = ['firstaid', 'medkit', 'boost', 'helmet', 'vest'];
    for (let i = 0; i < 22; i++) {
        const x = Math.random() * (worldSize.width - 30);
        const y = Math.random() * (worldSize.height - 30);
        const type = itemTypes[Math.floor(Math.random() * itemTypes.length)];
        items.push(new ItemPickup(x, y, type));
    }

    bullets = [];
    updateHUD();
}

function spawnEnemyBatch(count, minDistanceFromPlayer = 500) {
    for (let i = 0; i < count; i++) {
        const area = MAP_AREAS[Math.floor(Math.random() * MAP_AREAS.length)];
        let x = area.x + Math.random() * (area.width - 35);
        let y = area.y + Math.random() * (area.height - 35);

        const dx = (player?.x ?? 0) - x;
        const dy = (player?.y ?? 0) - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < minDistanceFromPlayer) {
            // push further into the area away from player start
            x = area.x + area.width - 60;
            y = area.y + area.height - 60;
        }
        enemies.push(new EnemyBot(x, y, area.name));
    }
}

function gameLoop(timestamp) {
    if (gameState !== GAME_STATES.PLAYING) {
        requestAnimationFrame(gameLoop);
        return;
    }

    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;

    update(deltaTime);
    render();
    requestAnimationFrame(gameLoop);
}

function update(deltaTime) {
    // Update player
    player.update(keys, mousePos);

    // Update camera
    camera.x = player.x - CANVAS_WIDTH / 2 + player.width / 2;
    camera.y = player.y - CANVAS_HEIGHT / 2 + player.height / 2;
    camera.x = Math.max(0, Math.min(worldSize.width - CANVAS_WIDTH, camera.x));
    camera.y = Math.max(0, Math.min(worldSize.height - CANVAS_HEIGHT, camera.y));

    // Update enemies
    enemies.forEach(enemy => {
        enemy.update(player);
        const bullet = enemy.tryShoot(player);
        if (bullet) bullets.push(bullet);
    });

    // Gradual enemy spawns so the player eases into combat
    enemySpawnTimer += deltaTime;
    if (enemySpawnTimer >= ENEMY_SPAWN_INTERVAL && enemies.filter(e => e.alive).length < MAX_ENEMIES) {
        const batch = 1 + Math.floor(Math.random() * 2);
        spawnEnemyBatch(batch, 700);
        enemySpawnTimer = 0;
    }

    // Update bullets
    bullets = bullets.filter(bullet => {
        bullet.update();
        
        if (!bullet.alive) return false;

        // Bullet-player collision
        if (bullet.owner === 'enemy' && bullet.checkCollision(player)) {
            player.takeDamage(bullet.damage);
            SoundManager.play('sound-hit');
            updateHUD();
            if (player.health <= 0) {
                handlePlayerDeath();
            }
            return false;
        }

        // Bullet-enemy collision
        if (bullet.owner === 'player') {
            for (let enemy of enemies) {
                if (enemy.alive && bullet.checkCollision(enemy)) {
                    enemy.takeDamage(bullet.damage);
                    SoundManager.play('sound-hit');
                    if (!enemy.alive) {
                        player.kills++;
                        player.score += 100;
                        SoundManager.play('sound-death');
                        handleKillOnServer(player.score);
                        updateHUD();
                    }
                    return false;
                }
            }
        }

        return true;
    });

    // Update items
    items.forEach(item => {
        item.update(deltaTime);
        if (item.checkPickup(player)) {
            handleItemPickup(item);
        }
    });

    updateHUD();
}

function render() {
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    // Draw background
    ctx.fillStyle = '#34495e';
    ctx.fillRect(0, 0, worldSize.width, worldSize.height);

    // Draw map areas
    MAP_AREAS.forEach(area => {
        ctx.fillStyle = area.color;
        ctx.fillRect(area.x, area.y, area.width, area.height);
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 2;
        ctx.strokeRect(area.x, area.y, area.width, area.height);
        
        ctx.fillStyle = '#fff';
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(area.name, area.x + area.width / 2, area.y + 20);
    });

    // Draw items
    items.forEach(item => item.draw(ctx));

    // Draw enemies
    enemies.forEach(enemy => enemy.draw(ctx));

    // Draw bullets
    bullets.forEach(bullet => bullet.draw(ctx));

    // Draw player
    player.draw(ctx);

    ctx.restore();
}

function handleItemPickup(item) {
    if (!item.available) return;

    switch (item.type) {
        case 'firstaid':
            gameInventory.firstAidCount++;
            SoundManager.play('sound-heal');
            break;
        case 'medkit':
            gameInventory.medkitCount++;
            SoundManager.play('sound-heal');
            break;
        case 'boost':
            gameInventory.boostCount++;
            SoundManager.play('sound-heal');
            break;
        case 'helmet':
            playerProfile.inventory.helmetLevel = Math.min(3, playerProfile.inventory.helmetLevel + 1);
            break;
        case 'vest':
            playerProfile.inventory.vestLevel = Math.min(3, playerProfile.inventory.vestLevel + 1);
            break;
    }

    item.available = false;
    syncInventoryToServer();
    updateHUD();
}

function handlePlayerDeath() {
    updateStatsOnServer();
    alert('You died! Returning to lobby...');
    quitToLobby();
}

function quitToLobby() {
    gameState = GAME_STATES.LOBBY;
    document.getElementById('game-screen').classList.remove('active');
    document.getElementById('pause-menu').classList.remove('active');
    document.getElementById('lobby-screen').classList.add('active');

    if (player) {
        updateStatsOnServer();
    }

    document.getElementById('lobby-kills').textContent = playerProfile.stats.totalKills;
    document.getElementById('lobby-score').textContent = playerProfile.stats.highScore;
}

// ============================================
// START
// ============================================
window.addEventListener('load', initGame);
