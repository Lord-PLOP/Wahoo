const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');

router.get('/player/:userId', authenticateToken, async (req, res) => {
  const { userId } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(`
      SELECT 
        u.id, u.username, u.elo_rating, u.created_at,
        gs.games_played, gs.games_won, gs.total_marbles_sent_home
      FROM users u
      LEFT JOIN game_stats gs ON u.id = gs.user_id
      WHERE u.id = $1
    `, [userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const stats = result.rows[0];
    const winRate = stats.games_played > 0 
      ? ((stats.games_won / stats.games_played) * 100).toFixed(1)
      : 0;

    res.json({
      userId: stats.id,
      username: stats.username,
      eloRating: stats.elo_rating,
      gamesPlayed: stats.games_played || 0,
      gamesWon: stats.games_won || 0,
      winRate: winRate,
      totalMarblesHome: stats.total_marbles_sent_home || 0,
      memberSince: stats.created_at
    });
  } catch (error) {
    console.error('Error fetching player stats:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

router.get('/leaderboard', async (req, res) => {
  const pool = req.app.get('db');
  const { limit = 50 } = req.query;

  try {
    const result = await pool.query(`
      SELECT 
        u.id, u.username, u.elo_rating,
        gs.games_played, gs.games_won, gs.total_marbles_sent_home,
        CASE 
          WHEN gs.games_played > 0 THEN ROUND((gs.games_won::numeric / gs.games_played) * 100, 1)
          ELSE 0
        END as win_rate
      FROM users u
      LEFT JOIN game_stats gs ON u.id = gs.user_id
      WHERE gs.games_played > 0
      ORDER BY u.elo_rating DESC
      LIMIT $1
    `, [limit]);

    res.json({
      leaderboard: result.rows.map((player, index) => ({
        rank: index + 1,
        ...player
      }))
    });
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

module.exports = router;
