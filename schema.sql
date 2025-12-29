-- Wahoo Game Database Schema

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    elo_rating INTEGER DEFAULT 1200,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE games (
    id SERIAL PRIMARY KEY,
    status VARCHAR(20) DEFAULT 'waiting',
    player_count INTEGER DEFAULT 2,
    current_turn INTEGER DEFAULT 0,
    game_state JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMP
);

CREATE TABLE game_players (
    id SERIAL PRIMARY KEY,
    game_id INTEGER REFERENCES games(id),
    user_id INTEGER REFERENCES users(id),
    player_position INTEGER,
    placement INTEGER,
    marbles_home INTEGER DEFAULT 0
);

CREATE TABLE game_stats (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    games_played INTEGER DEFAULT 0,
    games_won INTEGER DEFAULT 0,
    total_marbles_sent_home INTEGER DEFAULT 0,
    UNIQUE(user_id)
);

CREATE TABLE elo_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    game_id INTEGER REFERENCES games(id),
    old_rating INTEGER,
    new_rating INTEGER,
    rating_change INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_elo ON users(elo_rating);
CREATE INDEX idx_games_status ON games(status);
CREATE INDEX idx_game_players_user ON game_players(user_id);
CREATE INDEX idx_game_players_game ON game_players(game_id);
