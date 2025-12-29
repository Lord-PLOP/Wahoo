// server/server.js
require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const session = require('express-session');
const { Pool } = require('pg');

const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');
const statsRoutes = require('./routes/stats');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:8080",
    credentials: true
  }
});

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Middleware
app.use(cors({
  origin: 'http://localhost:8080',
  credentials: true
}));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { secure: process.env.NODE_ENV === 'production' }
}));

// Make pool available to routes
app.set('db', pool);
app.set('io', io);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);
app.use('/api/stats', statsRoutes);

// Active games in memory (for quick access)
const activeGames = new Map();
const activePlayers = new Map();

// Socket.io connection
io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  socket.on('join-game', async ({ gameId, userId, username }) => {
    socket.join(`game-${gameId}`);
    activePlayers.set(socket.id, { userId, gameId, username });
    
    socket.to(`game-${gameId}`).emit('player-joined', { 
      userId, 
      username,
      socketId: socket.id 
    });

    const gameState = activeGames.get(gameId);
    if (gameState) {
      socket.emit('game-state', gameState);
    }
  });

  socket.on('roll-dice', async ({ gameId, userId }) => {
    const gameState = activeGames.get(gameId);
    if (!gameState) return;

    if (gameState.players[gameState.currentTurn].userId !== userId) {
      socket.emit('error', { message: 'Not your turn!' });
      return;
    }

    const roll = Math.floor(Math.random() * 6) + 1;
    gameState.lastRoll = roll;

    io.to(`game-${gameId}`).emit('dice-rolled', { 
      userId, 
      roll,
      currentTurn: gameState.currentTurn 
    });
  });

  socket.on('move-marble', async ({ gameId, userId, marbleIndex, spaces }) => {
    const gameState = activeGames.get(gameId);
    if (!gameState) return;

    if (gameState.players[gameState.currentTurn].userId !== userId) {
      socket.emit('error', { message: 'Not your turn!' });
      return;
    }

    const player = gameState.players[gameState.currentTurn];
    player.marbles[marbleIndex].position += spaces;

    if (player.marbles[marbleIndex].position >= 60) {
      player.marbles[marbleIndex].position = 'home';
      player.marblesHome++;
    }

    if (player.marblesHome === 4) {
      gameState.status = 'finished';
      gameState.winner = userId;
      await updateGameResult(pool, gameId, gameState);
    }

    gameState.currentTurn = (gameState.currentTurn + 1) % gameState.players.length;
    gameState.lastRoll = null;

    activeGames.set(gameId, gameState);
    await saveGameState(pool, gameId, gameState);

    io.to(`game-${gameId}`).emit('game-state', gameState);
  });

  socket.on('leave-game', ({ gameId }) => {
    socket.leave(`game-${gameId}`);
    const playerInfo = activePlayers.get(socket.id);
    if (playerInfo) {
      socket.to(`game-${gameId}`).emit('player-left', { 
        userId: playerInfo.userId,
        username: playerInfo.username 
      });
      activePlayers.delete(socket.id);
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    const playerInfo = activePlayers.get(socket.id);
    if (playerInfo) {
      socket.to(`game-${playerInfo.gameId}`).emit('player-disconnected', {
        userId: playerInfo.userId,
        username: playerInfo.username
      });
      activePlayers.delete(socket.id);
    }
  });
});

async function saveGameState(pool, gameId, gameState) {
  await pool.query(
    'UPDATE games SET game_state = $1, current_turn = $2, status = $3 WHERE id = $4',
    [JSON.stringify(gameState), gameState.currentTurn, gameState.status, gameId]
  );
}

async function updateGameResult(pool, gameId, gameState) {
  await pool.query(
    'UPDATE games SET status = $1, finished_at = NOW() WHERE id = $2',
    ['finished', gameId]
  );
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
