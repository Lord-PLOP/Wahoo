const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');

router.post('/create', authenticateToken, async (req, res) => {
  const { playerCount = 2 } = req.body;
  const pool = req.app.get('db');
  const userId = req.user.userId;

  try {
    const initialState = {
      players: [{
        userId: userId,
        username: req.user.username,
        marbles: [
          { position: 'start', color: 'red' },
          { position: 'start', color: 'red' },
          { position: 'start', color: 'red' },
          { position: 'start', color: 'red' }
        ],
        marblesHome: 0
      }],
      currentTurn: 0,
      lastRoll: null,
      status: 'waiting'
    };

    const result = await pool.query(
      'INSERT INTO games (status, player_count, game_state) VALUES ($1, $2, $3) RETURNING id',
      ['waiting', playerCount, JSON.stringify(initialState)]
    );

    const gameId = result.rows[0].id;

    await pool.query(
      'INSERT INTO game_players (game_id, user_id, player_position) VALUES ($1, $2, $3)',
      [gameId, userId, 0]
    );

    res.status(201).json({
      message: 'Game created successfully',
      gameId: gameId,
      gameState: initialState
    });
  } catch (error) {
    console.error('Error creating game:', error);
    res.status(500).json({ error: 'Failed to create game' });
  }
});

router.post('/join/:gameId', authenticateToken, async (req, res) => {
  const { gameId } = req.params;
  const pool = req.app.get('db');
  const userId = req.user.userId;
  const username = req.user.username;

  try {
    const gameResult = await pool.query('SELECT * FROM games WHERE id = $1', [gameId]);
    if (gameResult.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    const game = gameResult.rows[0];
    if (game.status !== 'waiting') {
      return res.status(400).json({ error: 'Game already started or finished' });
    }

    const existingPlayer = await pool.query(
      'SELECT * FROM game_players WHERE game_id = $1 AND user_id = $2',
      [gameId, userId]
    );

    if (existingPlayer.rows.length > 0) {
      return res.status(400).json({ error: 'Already in this game' });
    }

    const playerCount = await pool.query(
      'SELECT COUNT(*) FROM game_players WHERE game_id = $1',
      [gameId]
    );

    const currentPlayers = parseInt(playerCount.rows[0].count);
    if (currentPlayers >= game.player_count) {
      return res.status(400).json({ error: 'Game is full' });
    }

    const playerPosition = currentPlayers;
    await pool.query(
      'INSERT INTO game_players (game_id, user_id, player_position) VALUES ($1, $2, $3)',
      [gameId, userId, playerPosition]
    );

    const gameState = JSON.parse(game.game_state);
    const colors = ['red', 'blue', 'green', 'yellow'];
    
    gameState.players.push({
      userId: userId,
      username: username,
      marbles: [
        { position: 'start', color: colors[playerPosition] },
        { position: 'start', color: colors[playerPosition] },
        { position: 'start', color: colors[playerPosition] },
        { position: 'start', color: colors[playerPosition] }
      ],
      marblesHome: 0
    });

    if (currentPlayers + 1 === game.player_count) {
      gameState.status = 'in_progress';
      await pool.query(
        'UPDATE games SET status = $1, game_state = $2 WHERE id = $3',
        ['in_progress', JSON.stringify(gameState), gameId]
      );
    } else {
      await pool.query(
        'UPDATE games SET game_state = $1 WHERE id = $2',
        [JSON.stringify(gameState), gameId]
      );
    }

    const io = req.app.get('io');
    io.to(`game-${gameId}`).emit('player-joined', { userId, username, playerPosition });
    if (gameState.status === 'in_progress') {
      io.to(`game-${gameId}`).emit('game-started', gameState);
    }

    res.json({ message: 'Joined game successfully', gameId: gameId, gameState: gameState });
  } catch (error) {
    console.error('Error joining game:', error);
    res.status(500).json({ error: 'Failed to join game' });
  }
});

router.get('/lobby', authenticateToken, async (req, res) => {
  const pool = req.app.get('db');

  try {
    const result = await pool.query(`
      SELECT 
        g.id, g.player_count, g.status, g.created_at,
        COUNT(gp.user_id) as current_players,
        json_agg(json_build_object('username', u.username, 'elo', u.elo_rating)) as players
      FROM games g
      LEFT JOIN game_players gp ON g.id = gp.game_id
      LEFT JOIN users u ON gp.user_id = u.id
      WHERE g.status = 'waiting'
      GROUP BY g.id
      ORDER BY g.created_at DESC
      LIMIT 20
    `);

    res.json({ games: result.rows });
  } catch (error) {
    console.error('Error fetching lobby:', error);
    res.status(500).json({ error: 'Failed to fetch games' });
  }
});

router.get('/:gameId', authenticateToken, async (req, res) => {
  const { gameId } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query('SELECT * FROM games WHERE id = $1', [gameId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Game not found' });
    }

    const game = result.rows[0];
    res.json({
      gameId: game.id,
      status: game.status,
      gameState: JSON.parse(game.game_state)
    });
  } catch (error) {
    console.error('Error fetching game:', error);
    res.status(500).json({ error: 'Failed to fetch game' });
  }
});

module.exports = router;
