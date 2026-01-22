const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

canvas.width = 800;
canvas.height = 600;

// Game State Enum
const GameState = {
    START: 0,
    PLAYING: 1,
    GAME_OVER: 2,
    WIN: 3
};

// Input Handling
const keys = {
    ArrowLeft: false,
    ArrowRight: false,
    Space: false
};

window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft') keys.ArrowLeft = true;
    if (e.code === 'ArrowRight') keys.ArrowRight = true;
    if (e.code === 'Space') {
        if (!keys.Space) { // Prevent rapid fire if holding space
            game.handleInput('Space');
        }
        keys.Space = true;
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft') keys.ArrowLeft = false;
    if (e.code === 'ArrowRight') keys.ArrowRight = false;
    if (e.code === 'Space') keys.Space = false;
});

class Game {
    constructor() {
        this.state = GameState.START;
        this.score = 0;
        this.lives = 3;
        this.level = 1;
        this.player = null;
        this.projectiles = [];
        this.enemies = [];
        this.enemyDirection = 1;

        // High Score Data
        this.highScores = JSON.parse(localStorage.getItem('pokemonInvadersHighScores')) || [];

        // Screens & UI
        this.startScreen = document.getElementById('start-screen');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.scoreDisplay = document.getElementById('score');
        this.livesDisplay = document.getElementById('lives');
        this.levelDisplay = document.getElementById('level');
        this.finalScoreDisplay = document.getElementById('final-score');

        this.scoreList = document.getElementById('score-list');
        this.highScoreInput = document.getElementById('high-score-input');
        this.playerNameInput = document.getElementById('player-name');
        this.saveScoreBtn = document.getElementById('save-score-btn');
        this.restartMsg = document.getElementById('restart-msg');

        // Assets
        this.assets = {
            trainer: new Image(),
            pokeball: new Image(),
            enemy1: new Image(),
            enemy2: new Image(),
            enemy3: new Image()
        };
        this.assetsLoaded = 0;
        this.totalAssets = 5;

        // Event listener for saving score
        this.saveScoreBtn.addEventListener('click', () => this.saveHighScore());

        this.loadAssets();
    }

    loadAssets() {
        const assetNames = ['trainer', 'pokeball', 'enemy1', 'enemy2', 'enemy3'];
        assetNames.forEach(name => {
            this.assets[name].src = `assets/${name}.png`;
            this.assets[name].onload = () => {
                this.assetsLoaded++;
                if (this.assetsLoaded === this.totalAssets) {
                    this.init();
                }
            };
        });
    }

    init() {
        this.player = new Player(this);
        this.updateHighScoresUI();
        this.startLoop();
    }

    startLoop() {
        requestAnimationFrame(() => this.loop());
    }

    loop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.loop());
    }

    handleInput(key) {
        if (key === 'Space') {
            if (this.state === GameState.START) {
                this.resetGame();
                this.state = GameState.PLAYING;
                this.updateUI();
            } else if (this.state === GameState.PLAYING) {
                this.player.shoot();
            } else if (this.state === GameState.GAME_OVER) {
                // Only restart if not confirming name input
                if (this.highScoreInput.classList.contains('hidden')) {
                    this.resetGame();
                    this.state = GameState.PLAYING;
                    this.updateUI();
                }
            }
        }
    }

    resetGame() {
        this.score = 0;
        this.lives = 3;
        this.level = 1;
        this.resetLevel();
        this.player.reset();
    }

    resetLevel() {
        this.projectiles = [];
        this.enemies = [];
        this.enemyDirection = 1;
        this.createEnemies();
    }

    nextLevel() {
        this.level++;
        this.resetLevel(); // Create new batch of enemies
    }

    createEnemies() {
        const rows = 4;
        const cols = 8;
        const startX = 50;
        const startY = 50;
        const padding = 60;

        // Difficulty scaling
        const baseSpeed = 2 + (this.level - 1) * 0.5;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                let type = 'enemy1';
                if (r === 1) type = 'enemy2';
                if (r >= 2) type = 'enemy3';

                this.enemies.push(new Enemy(this, startX + c * padding, startY + r * padding, type, baseSpeed));
            }
        }
    }

    update() {
        if (this.state !== GameState.PLAYING) return;

        this.player.update();

        // Update projectiles
        this.projectiles.forEach((p, index) => {
            p.update();
            if (p.markedForDeletion) {
                this.projectiles.splice(index, 1);
            }
        });

        // Update enemies
        let hitWall = false;
        this.enemies.forEach(enemy => {
            enemy.update(this.enemyDirection);
            if (enemy.x <= 0 || enemy.x + enemy.width >= canvas.width) {
                hitWall = true;
            }
        });

        if (hitWall) {
            this.enemyDirection *= -1;
            this.enemies.forEach(enemy => {
                enemy.y += 20; // Move down
                if (enemy.y + enemy.height >= this.player.y) {
                    this.triggerGameOver();
                }
            });
        }

        // Collision detection
        this.checkCollisions();

        // Check if level clear
        if (this.enemies.length === 0) {
            this.nextLevel();
            this.updateUI(); // To update level display
        }

        // Check if any enemy has touched the player
        this.enemies.forEach(enemy => {
            if (enemy.x < this.player.x + this.player.width &&
                enemy.x + enemy.width > this.player.x &&
                enemy.y < this.player.y + this.player.height &&
                enemy.y + enemy.height > this.player.y) {
                this.triggerGameOver();
            }
        });
    }

    checkCollisions() {
        // Projectiles hitting enemies
        this.projectiles.forEach(p => {
            this.enemies.forEach((e, eIndex) => {
                if (!p.markedForDeletion && !e.markedForDeletion &&
                    p.x < e.x + e.width &&
                    p.x + p.width > e.x &&
                    p.y < e.y + e.height &&
                    p.y + p.height > e.y) {

                    e.markedForDeletion = true;
                    p.markedForDeletion = true;
                    this.score += 10;
                    this.scoreDisplay.innerText = `Score: ${this.score}`;
                }
            });
        });

        // Clean up dead enemies
        this.enemies = this.enemies.filter(e => !e.markedForDeletion);
    }

    triggerGameOver() {
        this.state = GameState.GAME_OVER;
        this.checkHighScore();
        this.updateUI();
    }

    checkHighScore() {
        // Check if score is better than any of the top 5
        const isHighScore = this.highScores.length < 5 || this.score > this.highScores[this.highScores.length - 1].score;

        if (isHighScore && this.score > 0) {
            this.highScoreInput.classList.remove('hidden');
            this.restartMsg.classList.add('hidden');
            this.playerNameInput.value = '';
            this.playerNameInput.focus();
        } else {
            this.highScoreInput.classList.add('hidden');
            this.restartMsg.classList.remove('hidden');
        }
    }

    saveHighScore() {
        const name = this.playerNameInput.value.trim().toUpperCase() || "???";
        const newScore = { name: name, score: this.score };

        this.highScores.push(newScore);
        this.highScores.sort((a, b) => b.score - a.score);
        this.highScores = this.highScores.slice(0, 5); // Keep top 5

        localStorage.setItem('pokemonInvadersHighScores', JSON.stringify(this.highScores));

        this.updateHighScoresUI();

        // Hide input, show restart message
        this.highScoreInput.classList.add('hidden');
        this.restartMsg.classList.remove('hidden');
    }

    updateHighScoresUI() {
        this.scoreList.innerHTML = this.highScores
            .map(s => `<li><span>${s.name}</span><span>${s.score}</span></li>`)
            .join('');
    }

    draw() {
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (this.state === GameState.PLAYING) {
            this.player.draw();
            this.projectiles.forEach(p => p.draw());
            this.enemies.forEach(e => e.draw());
        }
    }

    updateUI() {
        if (this.state === GameState.START) {
            this.startScreen.classList.remove('hidden');
            this.gameOverScreen.classList.add('hidden');
            this.updateHighScoresUI();
        } else if (this.state === GameState.PLAYING) {
            this.startScreen.classList.add('hidden');
            this.gameOverScreen.classList.add('hidden');
            this.scoreDisplay.innerText = `Score: ${this.score}`;
            this.livesDisplay.innerText = `Lives: ${this.lives}`;
            this.levelDisplay.innerText = `Level: ${this.level}`;
        } else if (this.state === GameState.GAME_OVER) {
            this.gameOverScreen.classList.remove('hidden');
            this.finalScoreDisplay.innerText = `Score: ${this.score}`;
        }
    }
}

class Player {
    constructor(game) {
        this.game = game;
        this.width = 50;
        this.height = 50;
        this.x = canvas.width / 2 - this.width / 2;
        this.y = canvas.height - this.height - 10;
        this.speed = 5;
    }

    reset() {
        this.x = canvas.width / 2 - this.width / 2;
    }

    update() {
        if (keys.ArrowLeft && this.x > 0) {
            this.x -= this.speed;
        }
        if (keys.ArrowRight && this.x < canvas.width - this.width) {
            this.x += this.speed;
        }
    }

    draw() {
        if (this.game.assets.trainer.complete) {
            ctx.drawImage(this.game.assets.trainer, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = 'blue';
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }

    shoot() {
        this.game.projectiles.push(new Projectile(this.game, this.x + this.width / 2 - 10, this.y));
    }
}

class Projectile {
    constructor(game, x, y) {
        this.game = game;
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 20;
        this.speed = 7;
        this.markedForDeletion = false;
    }

    update() {
        this.y -= this.speed;
        if (this.y < 0) this.markedForDeletion = true;
    }

    draw() {
        if (this.game.assets.pokeball.complete) {
            ctx.drawImage(this.game.assets.pokeball, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = 'red';
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class Enemy {
    constructor(game, x, y, type, speed) {
        this.game = game;
        this.x = x;
        this.y = y;
        this.width = 40;
        this.height = 40;
        this.type = type;
        this.speed = speed;
        this.markedForDeletion = false;
    }

    update(direction) {
        this.x += this.speed * direction;
    }

    draw() {
        if (this.game.assets[this.type].complete) {
            ctx.drawImage(this.game.assets[this.type], this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = 'green';
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

const game = new Game();
