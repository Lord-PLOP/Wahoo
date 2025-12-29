# Wahoo Online Game

## Quick Setup

1. Install dependencies:
```bash
brew install postgresql@15 node
brew services start postgresql@15
npm install
```

2. Create database:
```bash
createdb wahoo_db
psql wahoo_db < schema.sql
```

3. Update .env with your database username

4. Run the server:
```bash
npm run dev
```

5. In another terminal, serve the client:
```bash
cd client/public
python3 -m http.server 8080
```

6. Open http://localhost:8080

## Important Notes

- You need to copy the full client HTML from the artifact into client/public/index.html
- Generate secure secrets for .env using: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- See the full README artifact for complete documentation

