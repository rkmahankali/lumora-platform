import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
  type BatchGetCommandOutput,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type { Booking, ContentRecord, Creator, LocationPing, Message, Rating, UserProfile } from '@lumora/shared';
import { ConflictError, matchesFilter, partiesOf, type CreatorFilter, type Party, type Repo } from './repo';

/*
 * Single-table layout
 *   CREATOR#<id>  PROFILE                      creator profile   (gsi1: CREATORS / <city>#<id>)
 *   USER#<id>     PROFILE                      user profile
 *   BOOKING#<id>  META                         booking
 *   BOOKING#<id>  MSG#<createdAt>#<msgId>      chat message
 *   BOOKING#<id>  LOC#<creatorId>              latest creator location
 *   BOOKING#<id>  RATING#<raterId>#<targetId>  rating
 *   PARTY#<kind>#<id>  BOOKING#<createdAt>#<bookingId>   index of bookings per client / creator
 *   CONTENT       LIVE                         published site content
 *   CONTENT       V#<000000version>            content history
 */

const KEY_ATTRS = ['pk', 'sk', 'gsi1pk', 'gsi1sk'] as const;

function strip<T>(item: Record<string, unknown> | undefined): T | null {
  if (!item) return null;
  const copy = { ...item };
  KEY_ATTRS.forEach((k) => delete copy[k]);
  return copy as T;
}

const isConditionFailure = (e: unknown) =>
  e instanceof Error && ['ConditionalCheckFailedException', 'TransactionCanceledException'].includes(e.name);

const partyKey = (p: Party) => `PARTY#${p.kind}#${p.id}`;

export class DynamoRepo implements Repo {
  private db: DynamoDBDocumentClient;

  constructor(
    private table: string,
    client = new DynamoDBClient({}),
  ) {
    this.db = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
  }

  private async queryAll(input: Omit<QueryCommandInput, 'TableName'>) {
    const items: Record<string, unknown>[] = [];
    let ExclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const res = await this.db.send(new QueryCommand({ TableName: this.table, ExclusiveStartKey, ...input }));
      items.push(...(res.Items ?? []));
      ExclusiveStartKey = res.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return items;
  }

  private queryPrefix(pk: string, skPrefix: string) {
    return this.queryAll({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
      ExpressionAttributeValues: { ':pk': pk, ':sk': skPrefix },
    });
  }

  private async get<T>(pk: string, sk: string) {
    const res = await this.db.send(new GetCommand({ TableName: this.table, Key: { pk, sk } }));
    return strip<T>(res.Item);
  }

  private async batchGet<T>(keys: { pk: string; sk: string }[]): Promise<T[]> {
    const out: T[] = [];
    for (let i = 0; i < keys.length; i += 100) {
      let pending: Record<string, unknown>[] | undefined = keys.slice(i, i + 100);
      while (pending?.length) {
        const res: BatchGetCommandOutput = await this.db.send(new BatchGetCommand({ RequestItems: { [this.table]: { Keys: pending } } }));
        out.push(...(res.Responses?.[this.table] ?? []).map((it) => strip<T>(it)!));
        pending = res.UnprocessedKeys?.[this.table]?.Keys;
      }
    }
    return out;
  }

  private addCounters(pk: string, values: Record<string, number>) {
    const names = Object.keys(values);
    return this.db.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { pk, sk: 'PROFILE' },
        UpdateExpression: 'ADD ' + names.map((n) => `#${n} :${n}`).join(', '),
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeNames: Object.fromEntries(names.map((n) => [`#${n}`, n])),
        ExpressionAttributeValues: Object.fromEntries(names.map((n) => [`:${n}`, values[n]])),
      }),
    );
  }

  // ── creators ────────────────────────────────────────────────────────────
  async listCreators(filter: CreatorFilter) {
    const city = filter.city?.toLowerCase();
    const items = await this.queryAll({
      IndexName: 'gsi1',
      KeyConditionExpression: city ? 'gsi1pk = :pk AND begins_with(gsi1sk, :city)' : 'gsi1pk = :pk',
      ExpressionAttributeValues: city ? { ':pk': 'CREATORS', ':city': `${city}#` } : { ':pk': 'CREATORS' },
    });
    return items.map((it) => strip<Creator>(it)!).filter((c) => matchesFilter(c, filter));
  }
  getCreator(id: string) {
    return this.get<Creator>(`CREATOR#${id}`, 'PROFILE');
  }
  getCreators(ids: string[]) {
    return this.batchGet<Creator>([...new Set(ids)].map((id) => ({ pk: `CREATOR#${id}`, sk: 'PROFILE' })));
  }
  async putCreator(c: Creator) {
    await this.db.send(
      new PutCommand({
        TableName: this.table,
        Item: { pk: `CREATOR#${c.id}`, sk: 'PROFILE', gsi1pk: 'CREATORS', gsi1sk: `${c.city.toLowerCase()}#${c.id}`, ...c },
      }),
    );
  }
  async addCreatorRating(creatorId: string, score: number) {
    await this.addCounters(`CREATOR#${creatorId}`, { ratingSum: score, ratingCount: 1 });
  }
  async incrementCompleted(creatorIds: string[]) {
    await Promise.all(creatorIds.map((id) => this.addCounters(`CREATOR#${id}`, { completedBookings: 1 })));
  }

  // ── users ───────────────────────────────────────────────────────────────
  getUser(id: string) {
    return this.get<UserProfile>(`USER#${id}`, 'PROFILE');
  }
  async putUser(u: UserProfile) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: `USER#${u.id}`, sk: 'PROFILE', ...u } }));
  }
  async addUserRating(userId: string, score: number) {
    await this.addCounters(`USER#${userId}`, { ratingSum: score, ratingCount: 1 });
  }

  // ── bookings ────────────────────────────────────────────────────────────
  async createBooking(b: Booking) {
    await this.db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: this.table,
              Item: { pk: `BOOKING#${b.id}`, sk: 'META', ...b },
              ConditionExpression: 'attribute_not_exists(pk)',
            },
          },
          ...partiesOf(b).map((p) => ({
            Put: {
              TableName: this.table,
              Item: { pk: partyKey(p), sk: `BOOKING#${b.createdAt}#${b.id}`, bookingId: b.id },
            },
          })),
        ],
      }),
    );
  }
  getBooking(id: string) {
    return this.get<Booking>(`BOOKING#${id}`, 'META');
  }
  async updateBooking(b: Booking) {
    try {
      await this.db.send(
        new PutCommand({
          TableName: this.table,
          Item: { pk: `BOOKING#${b.id}`, sk: 'META', ...b },
          ConditionExpression: 'version = :prev',
          ExpressionAttributeValues: { ':prev': b.version - 1 },
        }),
      );
    } catch (e) {
      if (isConditionFailure(e)) throw new ConflictError('Booking changed, retry');
      throw e;
    }
  }
  async listBookingsForParty(party: Party) {
    const index = await this.queryAll({
      KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
      ExpressionAttributeValues: { ':pk': partyKey(party), ':sk': 'BOOKING#' },
      ScanIndexForward: false,
    });
    const bookings = await this.batchGet<Booking>(index.map((it) => ({ pk: `BOOKING#${it.bookingId}`, sk: 'META' })));
    return bookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  // ── messages, locations, ratings ────────────────────────────────────────
  async addMessage(m: Message) {
    await this.db.send(
      new PutCommand({ TableName: this.table, Item: { pk: `BOOKING#${m.bookingId}`, sk: `MSG#${m.createdAt}#${m.id}`, ...m } }),
    );
  }
  async listMessages(bookingId: string) {
    return (await this.queryPrefix(`BOOKING#${bookingId}`, 'MSG#')).map((it) => strip<Message>(it)!);
  }
  async putLocation(p: LocationPing) {
    await this.db.send(
      new PutCommand({ TableName: this.table, Item: { pk: `BOOKING#${p.bookingId}`, sk: `LOC#${p.creatorId}`, ...p } }),
    );
  }
  async listLocations(bookingId: string) {
    return (await this.queryPrefix(`BOOKING#${bookingId}`, 'LOC#')).map((it) => strip<LocationPing>(it)!);
  }
  async putRating(r: Rating) {
    try {
      await this.db.send(
        new PutCommand({
          TableName: this.table,
          Item: { pk: `BOOKING#${r.bookingId}`, sk: `RATING#${r.raterId}#${r.targetId}`, ...r },
          ConditionExpression: 'attribute_not_exists(pk)',
        }),
      );
    } catch (e) {
      if (isConditionFailure(e)) throw new ConflictError('Already rated');
      throw e;
    }
  }
  async listRatings(bookingId: string) {
    return (await this.queryPrefix(`BOOKING#${bookingId}`, 'RATING#')).map((it) => strip<Rating>(it)!);
  }

  // ── site content ───────────────────────────────────────────────────────
  getContent() {
    return this.get<ContentRecord>('CONTENT', 'LIVE');
  }
  async saveContent(r: ContentRecord) {
    try {
      await this.db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: { pk: 'CONTENT', sk: 'LIVE', ...r },
                ConditionExpression: r.version === 1 ? 'attribute_not_exists(pk)' : 'version = :prev',
                ExpressionAttributeValues: r.version === 1 ? undefined : { ':prev': r.version - 1 },
              },
            },
            { Put: { TableName: this.table, Item: { pk: 'CONTENT', sk: `V#${String(r.version).padStart(6, '0')}`, ...r } } },
          ],
        }),
      );
    } catch (e) {
      if (isConditionFailure(e)) throw new ConflictError('Content changed since you opened it. Reload and try again.');
      throw e;
    }
  }
  async listContentVersions(limit: number) {
    const res = await this.db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: 'pk = :pk AND begins_with(sk, :sk)',
        ExpressionAttributeValues: { ':pk': 'CONTENT', ':sk': 'V#' },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (res.Items ?? []).map((it) => strip<ContentRecord>(it)!);
  }
  getContentVersion(version: number) {
    return this.get<ContentRecord>('CONTENT', `V#${String(version).padStart(6, '0')}`);
  }
}
