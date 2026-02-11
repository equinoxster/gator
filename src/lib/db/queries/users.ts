import { eq } from "drizzle-orm";

import { db } from "..";
import { users } from "../schema";

export async function createUser(name: string) {
  const [result] = await db.insert(users).values({ name }).returning();
  return result;
}

export async function getUserByName(name: string) {
  const [result] = await db
    .select()
    .from(users)
    .where(eq(users.name, name))
    .limit(1);
  return result;
}

export async function deleteAllUsers() {
  const results = await db.delete(users).returning();
  return results.length;
}

export async function getUsers() {
  return db.select().from(users);
}
