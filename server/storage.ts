import { db, DB_AVAILABLE } from "./db";
import {
  contactMessages,
  news,
  activities,
  type InsertContactMessage,
  type InsertNewsItem,
  type InsertActivity,
  type NewsItem,
  type Activity
} from "@shared/schema";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  createContactMessage(message: InsertContactMessage): Promise<void>;
  getNews(): Promise<NewsItem[]>;
  getNewsItem(id: number): Promise<NewsItem | undefined>;
  createNews(item: InsertNewsItem): Promise<NewsItem>;
  getActivities(): Promise<Activity[]>;
  createActivity(activity: InsertActivity): Promise<Activity>;
}

export class DatabaseStorage implements IStorage {
  async createContactMessage(message: InsertContactMessage): Promise<void> {
    await db.insert(contactMessages).values(message);
  }

  async getNews(): Promise<NewsItem[]> {
    return await db.select().from(news).orderBy(desc(news.publishedAt));
  }

  async getNewsItem(id: number): Promise<NewsItem | undefined> {
    const [item] = await db.select().from(news).where(eq(news.id, id));
    return item;
  }

  async createNews(item: InsertNewsItem): Promise<NewsItem> {
    const [newItem] = await db.insert(news).values(item).returning();
    return newItem;
  }

  async getActivities(): Promise<Activity[]> {
    return await db.select().from(activities).orderBy(desc(activities.date));
  }

  async createActivity(activity: InsertActivity): Promise<Activity> {
    const [newActivity] = await db.insert(activities).values(activity).returning();
    return newActivity;
  }
}

class InMemoryStorage implements IStorage {
  news: any[] = [];
  activities: any[] = [];
  contactMessages: any[] = [];

  async createContactMessage(message: InsertContactMessage): Promise<void> {
    this.contactMessages.push({ ...message, id: this.contactMessages.length + 1, createdAt: new Date() } as any);
  }

  async getNews(): Promise<NewsItem[]> {
    return this.news.slice().sort((a,b) => (new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()));
  }

  async getNewsItem(id: number): Promise<NewsItem | undefined> {
    return this.news.find(n => n.id === id);
  }

  async createNews(item: InsertNewsItem): Promise<NewsItem> {
    const newItem = { ...item, id: this.news.length + 1, publishedAt: new Date() } as any;
    this.news.push(newItem);
    return newItem;
  }

  async getActivities(): Promise<Activity[]> {
    return this.activities.slice().sort((a,b) => (new Date(b.date).getTime() - new Date(a.date).getTime()));
  }

  async createActivity(activity: InsertActivity): Promise<Activity> {
    const newActivity = { ...activity, id: this.activities.length + 1 } as any;
    this.activities.push(newActivity);
    return newActivity;
  }
}

export const storage = DB_AVAILABLE ? new DatabaseStorage() : new InMemoryStorage();
