import { and, eq } from "drizzle-orm";

import { db } from "..";
import { feedFollows, feeds, users } from "../schema";

export type FeedFollowWithNames = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  feedId: string;
  userName: string;
  feedName: string;
};

async function getFeedFollowWithNames(userId: string, feedId: string) {
  const [result] = await db
    .select({
      id: feedFollows.id,
      createdAt: feedFollows.createdAt,
      updatedAt: feedFollows.updatedAt,
      userId: feedFollows.userId,
      feedId: feedFollows.feedId,
      userName: users.name,
      feedName: feeds.name,
    })
    .from(feedFollows)
    .innerJoin(users, eq(feedFollows.userId, users.id))
    .innerJoin(feeds, eq(feedFollows.feedId, feeds.id))
    .where(and(eq(feedFollows.userId, userId), eq(feedFollows.feedId, feedId)))
    .limit(1);
  return result;
}

export async function createFeedFollow(
  userId: string,
  feedId: string,
): Promise<FeedFollowWithNames> {
  const inserted = await db
    .insert(feedFollows)
    .values({ userId, feedId })
    .onConflictDoNothing()
    .returning({ id: feedFollows.id });

  const result = await getFeedFollowWithNames(userId, feedId);
  if (!result) {
    // If insert didn't happen and record doesn't exist, something is inconsistent.
    // Keep error message simple for CLI usage.
    const extra = inserted.length > 0 ? "after insert" : "";
    throw new Error(`Failed to create feed follow ${extra}`.trim());
  }

  return result;
}

export async function getFeedFollowsForUser(
  userId: string,
): Promise<FeedFollowWithNames[]> {
  return db
    .select({
      id: feedFollows.id,
      createdAt: feedFollows.createdAt,
      updatedAt: feedFollows.updatedAt,
      userId: feedFollows.userId,
      feedId: feedFollows.feedId,
      userName: users.name,
      feedName: feeds.name,
    })
    .from(feedFollows)
    .innerJoin(users, eq(feedFollows.userId, users.id))
    .innerJoin(feeds, eq(feedFollows.feedId, feeds.id))
    .where(eq(feedFollows.userId, userId))
    .orderBy(feedFollows.createdAt);
}

export async function deleteFeedFollowByUserAndFeedUrl(
  userId: string,
  feedUrl: string,
): Promise<FeedFollowWithNames> {
  const [feed] = await db
    .select({ id: feeds.id })
    .from(feeds)
    .where(eq(feeds.url, feedUrl))
    .limit(1);

  if (!feed) {
    throw new Error(`Feed not found for url: ${feedUrl}`);
  }

  const existingFollow = await getFeedFollowWithNames(userId, feed.id);
  if (!existingFollow) {
    throw new Error(`User does not follow feed: ${feedUrl}`);
  }

  await db
    .delete(feedFollows)
    .where(and(eq(feedFollows.userId, userId), eq(feedFollows.feedId, feed.id)));

  return existingFollow;
}
