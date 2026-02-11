import { XMLParser } from "fast-xml-parser";

export type RSSItem = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

export type RSSFeed = {
  title: string;
  link: string;
  description: string;
  items: RSSItem[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function extractString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const extracted = extractString(entry);
      if (extracted) {
        return extracted;
      }
    }
    return null;
  }

  if (isRecord(value)) {
    // Common shapes produced by XML parsers when text/CDATA nodes are represented as objects.
    const candidates = [
      value["#text"],
      value["__cdata"],
      value["text"],
      value["cdata"],
      value["_"],
    ];

    for (const candidate of candidates) {
      const extracted = extractString(candidate);
      if (extracted) {
        return extracted;
      }
    }
  }

  return null;
}

function getChannel(parsed: unknown): unknown {
  if (!isRecord(parsed)) {
    return null;
  }

  const maybeRss = parsed["rss"];
  if (isRecord(maybeRss) && "channel" in maybeRss) {
    return maybeRss["channel"];
  }

  if ("channel" in parsed) {
    return parsed["channel"];
  }

  return null;
}

export async function fetchFeed(feedURL: string): Promise<RSSFeed> {
  const response = await fetch(feedURL, {
    headers: {
      "User-Agent": "gator",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch feed (${response.status} ${response.statusText})`,
    );
  }

  const xml = await response.text();

  const parser = new XMLParser();
  const parsed = parser.parse(xml) as unknown;

  const channel = getChannel(parsed);
  if (!isRecord(channel)) {
    throw new Error("Feed is missing channel field");
  }

  const title = extractString(channel["title"]);
  const link = extractString(channel["link"]);
  const description = extractString(channel["description"]);

  if (!title || !link || !description) {
    throw new Error("Feed channel is missing required metadata");
  }

  let items: unknown[] = [];
  if ("item" in channel) {
    const rawItem = channel["item"];
    if (Array.isArray(rawItem)) {
      items = rawItem;
    } else if (rawItem) {
      items = [rawItem];
    } else {
      items = [];
    }
  } else {
    items = [];
  }

  const parsedItems: RSSItem[] = [];
  for (const item of items) {
    if (!isRecord(item)) {
      continue;
    }

    const itemTitle = extractString(item["title"]);
    const itemLink = extractString(item["link"]);
    const itemDescription = extractString(item["description"]);
    const itemPubDate = extractString(item["pubDate"]);

    if (!itemTitle || !itemLink || !itemDescription || !itemPubDate) {
      continue;
    }

    parsedItems.push({
      title: itemTitle,
      link: itemLink,
      description: itemDescription,
      pubDate: itemPubDate,
    });
  }

  return {
    title,
    link,
    description,
    items: parsedItems,
  };
}
