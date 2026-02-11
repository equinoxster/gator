import { readConfig, setUser } from "./config";
import {
  createUser,
  deleteAllUsers,
  getUsers,
  getUserByName,
} from "./lib/db/queries/users";
import {
  createFeed,
  getFeedByUrl,
  getFeedsWithCreators,
  getNextFeedToFetch,
  markFeedFetched,
} from "./lib/db/queries/feeds";
import {
  createFeedFollow,
  deleteFeedFollowByUserAndFeedUrl,
  getFeedFollowsForUser,
} from "./lib/db/queries/feed_follows";
import { fetchFeed } from "./rss";
import { User } from "./schema";

type CommandHandler = (cmdName: string, ...args: string[]) => Promise<void>;
type UserCommandHandler = (
  cmdName: string,
  user: User,
  ...args: string[]
) => Promise<void>;
type MiddlewareLoggedIn = (handler: UserCommandHandler) => CommandHandler;
type CommandsRegistry = Record<string, CommandHandler>;

const middlewareLoggedIn: MiddlewareLoggedIn =
  (handler) => async (cmdName, ...args) => {
    const { currentUserName } = readConfig();
    if (!currentUserName) {
      throw new Error("No user logged in. Run the login command first.");
    }

    const user = await getUserByName(currentUserName);
    if (!user) {
      throw new Error(`Current user not found: ${currentUserName}`);
    }

    await handler(cmdName, user, ...args);
  };

async function handlerLogin(_cmdName: string, ...args: string[]): Promise<void> {
  if (args.length < 1) {
    throw new Error("login requires a username");
  }

  const [userName] = args;
  const existingUser = await getUserByName(userName);
  if (!existingUser) {
    throw new Error(`User does not exist: ${userName}`);
  }

  const config = readConfig();
  setUser(config, userName);
  console.log(`User set to ${userName}`);
}

async function handlerRegister(
  _cmdName: string,
  ...args: string[]
): Promise<void> {
  if (args.length < 1) {
    throw new Error("register requires a username");
  }

  const [userName] = args;
  const existingUser = await getUserByName(userName);
  if (existingUser) {
    throw new Error(`User already exists: ${userName}`);
  }

  const user = await createUser(userName);
  const config = readConfig();
  setUser(config, userName);

  console.log(`User created: ${userName}`);
  console.log(user);
}

async function handlerReset(_cmdName: string): Promise<void> {
  const deletedCount = await deleteAllUsers();
  console.log(`Deleted ${deletedCount} user(s).`);
}

async function handlerUsers(_cmdName: string): Promise<void> {
  const allUsers = await getUsers();
  const { currentUserName } = readConfig();
  for (const user of allUsers) {
    const isCurrentUser = user.name === currentUserName;
    const suffix = isCurrentUser ? " (current)" : "";
    console.log(`* ${user.name}${suffix}`);
  }
}

async function handlerAddFeed(
  _cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 2) {
    throw new Error("addfeed requires a name and a url");
  }

  const [name, url] = args;
  const existingFeed = await getFeedByUrl(url);
  const feed = existingFeed ?? (await createFeed(name, url, user.id));

  const follow = await createFeedFollow(user.id, feed.id);
  console.log(`Feed: ${follow.feedName}`);
  console.log(`User: ${follow.userName}`);
}

async function handlerFeeds(_cmdName: string, ...args: string[]): Promise<void> {
  if (args.length > 0) {
    throw new Error("feeds takes no arguments");
  }

  const feeds = await getFeedsWithCreators();
  for (const feed of feeds) {
    console.log(`* ${feed.name}`);
    console.log(`  URL: ${feed.url}`);
    console.log(`  User: ${feed.userName}`);
  }
}

function parseDuration(durationStr: string): number {
  const regex = /^(\d+)(ms|s|m|h)$/;
  const match = durationStr.match(regex);
  if (!match) {
    throw new Error("Invalid duration format. Use 1s, 1m, 1h, or 500ms.");
  }

  const amount = Number.parseInt(match[1], 10);
  if (amount <= 0) {
    throw new Error("Duration must be greater than 0.");
  }

  const unit = match[2];
  switch (unit) {
    case "ms":
      return amount;
    case "s":
      return amount * 1000;
    case "m":
      return amount * 60 * 1000;
    case "h":
      return amount * 60 * 60 * 1000;
    default:
      throw new Error("Unsupported duration unit.");
  }
}

function formatDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const millis = durationMs % 1000;

  if (hours > 0) {
    return `${hours}h${minutes}m${seconds}s`;
  }

  if (minutes > 0) {
    return `${minutes}m${seconds}s`;
  }

  if (seconds > 0) {
    return `${seconds}s`;
  }

  return `${millis}ms`;
}

function handleError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
}

async function scrapeFeeds(): Promise<void> {
  const feed = await getNextFeedToFetch();
  if (!feed) {
    console.log("No feeds to fetch.");
    return;
  }

  console.log(`Fetching feed: ${feed.name}`);
  await markFeedFetched(feed.id);

  const fetched = await fetchFeed(feed.url);
  for (const item of fetched.items) {
    console.log(`* ${item.title}`);
  }
}

async function handlerAgg(_cmdName: string, ...args: string[]): Promise<void> {
  if (args.length < 1) {
    throw new Error("agg requires a time_between_reqs argument");
  }

  if (args.length > 1) {
    throw new Error("agg takes a single time_between_reqs argument");
  }

  const [durationStr] = args;
  const timeBetweenRequests = parseDuration(durationStr);
  console.log(`Collecting feeds every ${formatDuration(timeBetweenRequests)}`);

  scrapeFeeds().catch(handleError);

  const interval = setInterval(() => {
    scrapeFeeds().catch(handleError);
  }, timeBetweenRequests);

  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => {
      console.log("Shutting down feed aggregator...");
      clearInterval(interval);
      resolve();
    });
  });
}

async function handlerFollow(
  _cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 1) {
    throw new Error("follow requires a url");
  }

  const [url] = args;
  const feed = await getFeedByUrl(url);
  if (!feed) {
    throw new Error(`Feed not found for url: ${url}`);
  }

  const follow = await createFeedFollow(user.id, feed.id);
  console.log(`Feed: ${follow.feedName}`);
  console.log(`User: ${follow.userName}`);
}

async function handlerFollowing(
  _cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length > 0) {
    throw new Error("following takes no arguments");
  }

  const follows = await getFeedFollowsForUser(user.id);
  for (const follow of follows) {
    console.log(`* ${follow.feedName}`);
  }
}

async function handlerUnfollow(
  _cmdName: string,
  user: User,
  ...args: string[]
): Promise<void> {
  if (args.length < 1) {
    throw new Error("unfollow requires a url");
  }

  const [url] = args;
  const unfollowed = await deleteFeedFollowByUserAndFeedUrl(user.id, url);
  console.log(`Feed: ${unfollowed.feedName}`);
  console.log(`User: ${unfollowed.userName}`);
}

function registerCommand(
  registry: CommandsRegistry,
  cmdName: string,
  handler: CommandHandler,
): void {
  registry[cmdName] = handler;
}

async function runCommand(
  registry: CommandsRegistry,
  cmdName: string,
  ...args: string[]
): Promise<void> {
  const handler = registry[cmdName];
  if (!handler) {
    throw new Error(`Unknown command: ${cmdName}`);
  }

  await handler(cmdName, ...args);
}

async function main(): Promise<void> {
  const registry: CommandsRegistry = {};
  registerCommand(registry, "login", handlerLogin);
  registerCommand(registry, "register", handlerRegister);
  registerCommand(registry, "reset", handlerReset);
  registerCommand(registry, "users", handlerUsers);
  registerCommand(registry, "addfeed", middlewareLoggedIn(handlerAddFeed));
  registerCommand(registry, "follow", middlewareLoggedIn(handlerFollow));
  registerCommand(registry, "unfollow", middlewareLoggedIn(handlerUnfollow));
  registerCommand(
    registry,
    "following",
    middlewareLoggedIn(handlerFollowing),
  );
  registerCommand(registry, "feeds", handlerFeeds);
  registerCommand(registry, "agg", handlerAgg);

  const args = process.argv.slice(2);
  if (args.length < 1) {
    console.error("Not enough arguments provided.");
    process.exit(1);
  }

  const [cmdName, ...cmdArgs] = args;

  try {
    await runCommand(registry, cmdName, ...cmdArgs);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }

  process.exit(0);
}

main();