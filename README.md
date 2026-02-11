# Blog Aggregator CLI

A small RSS feed aggregator CLI built with TypeScript, Postgres, and Drizzle.

## Requirements

- Node.js (supports ESM)
- npm
- Postgres database

## Install

```bash
npm install
```

## Configuration

Create a config file at `~/.gatorconfig.json` with the following shape:

```json
{
  "db_url": "postgres://USER:PASSWORD@HOST:PORT/DB_NAME",
  "current_user_name": ""
}
```

Notes:

- `db_url` is required and must be a valid Postgres connection string.
- `current_user_name` is optional. It will be set automatically when you run `register` or `login`.

## Database Setup

Run the migrations against your Postgres database:

```bash
npm run migrate
```

## Running the CLI

Use the npm script (recommended):

```bash
npm start -- <command> [args]
```

Or run the entrypoint directly:

```bash
npx tsx ./src/index.ts <command> [args]
```

## Commands

Here are some commonly used commands:

- `register <username>`: Create a new user and set them as current.
- `login <username>`: Set the current user (must already exist).
- `users`: List all users (marks current user).
- `addfeed <name> <url>`: Add a feed and follow it (requires login).
- `feeds`: List all feeds with their creator.
- `follow <url>`: Follow an existing feed by URL (requires login).
- `following`: List feeds followed by the current user (requires login).
- `unfollow <url>`: Unfollow a feed by URL (requires login).
- `agg <duration>`: Start polling feeds on an interval (example: `agg 1m`).
- `reset`: Delete all users (and cascaded data).

### Examples

```bash
npm start -- register alice
npm start -- login alice
npm start -- addfeed "Hacker News" https://news.ycombinator.com/rss
npm start -- following
npm start -- agg 1m
```
