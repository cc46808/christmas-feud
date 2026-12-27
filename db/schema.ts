import {sqliteTable,text,integer,uniqueIndex,primaryKey} from "drizzle-orm/sqlite-core";
export const games=sqliteTable("games",{
 id:text("id").primaryKey(),secretHash:text("secret_hash").notNull(),displayCode:text("display_code").notNull(),shortCode:text("short_code"),
 document:text("document").notNull(),draftDocument:text("draft_document"),draftRevision:integer("draft_revision").notNull().default(0),configRevision:integer("config_revision").notNull().default(0),draftUpdatedAt:integer("draft_updated_at"),revision:integer("revision").notNull().default(0),createdAt:integer("created_at").notNull(),updatedAt:integer("updated_at").notNull()
},t=>[uniqueIndex("idx_games_display_code").on(t.displayCode),uniqueIndex("idx_games_short_code").on(t.shortCode)]);

export const displays=sqliteTable("displays",{gameId:text("game_id").notNull(),sessionId:text("session_id").notNull(),report:text("report").notNull(),lastSeen:integer("last_seen").notNull()},t=>[primaryKey({columns:[t.gameId,t.sessionId]})]);
