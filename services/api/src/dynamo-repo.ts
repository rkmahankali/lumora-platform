import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchGetCommand,
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
  type BatchGetCommandOutput,
  type QueryCommandInput,
} from '@aws-sdk/lib-dynamodb';
import type { Booking, ContentRecord, Creator, Partner, QuoteRequest, Gallery, GalleryItem, GalleryVisitorFavourites, LocationPing, Message, Rating, UserProfile } from '@lumora/shared';
import { ConflictError, matchesFilter, partiesOf, type CreatorFilter, type GalleryCounter, type GallerySettingsPatch, type Party, type Repo } from './repo';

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
 *   GALLERY#<id>  META                         client gallery    (gsi1: GALCREATOR#<creatorId> / <createdAt>)
 *   GALLERY#<id>  ITEM#<itemId>                photo or video in a gallery
 *   GALLERY#<id>  FAV#<visitorId>              a visitor's favourites
 *   GALTOKEN#<token>  META                     share link → gallery id
 *   BOOKING#<id>  GALLERY#<galleryId>          galleries delivering a booking
 *   CREATOR#<id>  GALSTORAGE                   bytes the creator's galleries use
 *   PARTNER#<id>  PROFILE                      event-services partner   (gsi1: PARTNERS / <category>#<id>)
 *   QUOTE#<id>    META                         quote request            (gsi1: QUOTES / <createdAt>#<id>)
 *   BOOKING#<id>  QUOTE#<quoteId>              quote requests for a booking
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

  // ── client galleries ───────────────────────────────────────────────────
  async createGallery(g: Gallery) {
    try {
      await this.db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Put: {
                TableName: this.table,
                Item: { pk: `GALLERY#${g.id}`, sk: 'META', gsi1pk: `GALCREATOR#${g.creatorId}`, gsi1sk: g.createdAt, ...g },
                ConditionExpression: 'attribute_not_exists(pk)',
              },
            },
            { Put: { TableName: this.table, Item: { pk: `GALTOKEN#${g.token}`, sk: 'META', galleryId: g.id }, ConditionExpression: 'attribute_not_exists(pk)' } },
            ...(g.bookingId ? [{ Put: { TableName: this.table, Item: { pk: `BOOKING#${g.bookingId}`, sk: `GALLERY#${g.id}`, galleryId: g.id } } }] : []),
          ],
        }),
      );
    } catch (e) {
      if (isConditionFailure(e)) throw new ConflictError('Gallery exists');
      throw e;
    }
  }
  getGallery(id: string) {
    return this.get<Gallery>(`GALLERY#${id}`, 'META');
  }
  async getGalleryByToken(token: string) {
    const ref = await this.get<{ galleryId: string }>(`GALTOKEN#${token}`, 'META');
    return ref ? this.getGallery(ref.galleryId) : null;
  }
  async updateGallery(id: string, patch: GallerySettingsPatch) {
    const names = Object.keys(patch).filter((k) => patch[k as keyof GallerySettingsPatch] !== undefined);
    if (!names.length) return;
    await this.db.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { pk: `GALLERY#${id}`, sk: 'META' },
        UpdateExpression: 'SET ' + names.map((n) => `#${n} = :${n}`).join(', '),
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeNames: Object.fromEntries(names.map((n) => [`#${n}`, n])),
        ExpressionAttributeValues: Object.fromEntries(names.map((n) => [`:${n}`, patch[n as keyof GallerySettingsPatch]])),
      }),
    );
  }
  async listGalleriesForCreator(creatorId: string) {
    const items = await this.queryAll({
      IndexName: 'gsi1',
      KeyConditionExpression: 'gsi1pk = :pk',
      ExpressionAttributeValues: { ':pk': `GALCREATOR#${creatorId}` },
      ScanIndexForward: false,
    });
    return items.map((it) => strip<Gallery>(it)!);
  }
  async listGalleriesForBooking(bookingId: string) {
    const refs = await this.queryPrefix(`BOOKING#${bookingId}`, 'GALLERY#');
    return this.batchGet<Gallery>(refs.map((r) => ({ pk: `GALLERY#${r.galleryId}`, sk: 'META' })));
  }
  async deleteGallery(g: Gallery) {
    const rows = await this.queryAll({ KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': `GALLERY#${g.id}` }, ProjectionExpression: 'pk, sk' });
    const keys = [
      ...rows.map((r) => ({ pk: r.pk as string, sk: r.sk as string })),
      { pk: `GALTOKEN#${g.token}`, sk: 'META' },
      ...(g.bookingId ? [{ pk: `BOOKING#${g.bookingId}`, sk: `GALLERY#${g.id}` }] : []),
    ];
    for (let i = 0; i < keys.length; i += 25) {
      let pending: { DeleteRequest: { Key: Record<string, string> } }[] | undefined = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
      while (pending?.length) {
        const res = await this.db.send(new BatchWriteCommand({ RequestItems: { [this.table]: pending } }));
        pending = res.UnprocessedItems?.[this.table] as typeof pending;
      }
    }
  }
  async addGalleryCounters(id: string, values: Partial<Record<GalleryCounter, number>>) {
    const names = Object.keys(values);
    if (!names.length) return;
    await this.db.send(
      new UpdateCommand({
        TableName: this.table,
        Key: { pk: `GALLERY#${id}`, sk: 'META' },
        UpdateExpression: 'ADD ' + names.map((n) => `#${n} :${n}`).join(', '),
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeNames: Object.fromEntries(names.map((n) => [`#${n}`, n])),
        ExpressionAttributeValues: Object.fromEntries(names.map((n) => [`:${n}`, values[n as GalleryCounter]])),
      }),
    );
  }
  async putGalleryItem(item: GalleryItem) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: `GALLERY#${item.galleryId}`, sk: `ITEM#${item.id}`, ...item } }));
  }
  getGalleryItem(galleryId: string, itemId: string) {
    return this.get<GalleryItem>(`GALLERY#${galleryId}`, `ITEM#${itemId}`);
  }
  async listGalleryItems(galleryId: string) {
    return (await this.queryPrefix(`GALLERY#${galleryId}`, 'ITEM#')).map((it) => strip<GalleryItem>(it)!);
  }
  async deleteGalleryItem(galleryId: string, itemId: string) {
    await this.db.send(new DeleteCommand({ TableName: this.table, Key: { pk: `GALLERY#${galleryId}`, sk: `ITEM#${itemId}` } }));
  }
  async putGalleryFavourites(galleryId: string, f: GalleryVisitorFavourites) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: `GALLERY#${galleryId}`, sk: `FAV#${f.visitorId}`, ...f } }));
  }
  getGalleryFavourites(galleryId: string, visitorId: string) {
    return this.get<GalleryVisitorFavourites>(`GALLERY#${galleryId}`, `FAV#${visitorId}`);
  }
  async listGalleryFavourites(galleryId: string) {
    return (await this.queryPrefix(`GALLERY#${galleryId}`, 'FAV#')).map((it) => strip<GalleryVisitorFavourites>(it)!);
  }
  async getGalleryStorage(creatorId: string) {
    return (await this.get<{ bytes: number }>(`CREATOR#${creatorId}`, 'GALSTORAGE'))?.bytes ?? 0;
  }
  async reserveGalleryStorage(creatorId: string, bytes: number, quota: number) {
    try {
      await this.db.send(
        new UpdateCommand({
          TableName: this.table,
          Key: { pk: `CREATOR#${creatorId}`, sk: 'GALSTORAGE' },
          UpdateExpression: 'ADD #b :b',
          // Releasing always succeeds; reserving only while the total stays within the quota.
          ConditionExpression: bytes <= 0 ? undefined : 'attribute_not_exists(#b) OR #b <= :room',
          ExpressionAttributeNames: { '#b': 'bytes' },
          ExpressionAttributeValues: bytes <= 0 ? { ':b': bytes } : { ':b': bytes, ':room': quota - bytes },
        }),
      );
    } catch (e) {
      if (isConditionFailure(e)) throw new ConflictError('Not enough gallery storage left');
      throw e;
    }
  }

  // ── event services ─────────────────────────────────────────────────────
  async putPartner(p: Partner) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: `PARTNER#${p.id}`, sk: 'PROFILE', gsi1pk: 'PARTNERS', gsi1sk: `${p.category}#${p.id}`, ...p } }));
  }
  getPartner(id: string) {
    return this.get<Partner>(`PARTNER#${id}`, 'PROFILE');
  }
  async listPartners() {
    const items = await this.queryAll({ IndexName: 'gsi1', KeyConditionExpression: 'gsi1pk = :pk', ExpressionAttributeValues: { ':pk': 'PARTNERS' } });
    return items.map((it) => strip<Partner>(it)!);
  }
  async deletePartner(id: string) {
    await this.db.send(new DeleteCommand({ TableName: this.table, Key: { pk: `PARTNER#${id}`, sk: 'PROFILE' } }));
  }
  async putQuoteRequest(q: QuoteRequest) {
    await this.db.send(
      new TransactWriteCommand({
        TransactItems: [
          { Put: { TableName: this.table, Item: { pk: `QUOTE#${q.id}`, sk: 'META', gsi1pk: 'QUOTES', gsi1sk: `${q.createdAt}#${q.id}`, ...q } } },
          ...(q.bookingId ? [{ Put: { TableName: this.table, Item: { pk: `BOOKING#${q.bookingId}`, sk: `QUOTE#${q.id}`, quoteId: q.id } } }] : []),
        ],
      }),
    );
  }
  getQuoteRequest(id: string) {
    return this.get<QuoteRequest>(`QUOTE#${id}`, 'META');
  }
  async listQuoteRequests() {
    const items = await this.queryAll({ IndexName: 'gsi1', KeyConditionExpression: 'gsi1pk = :pk', ExpressionAttributeValues: { ':pk': 'QUOTES' }, ScanIndexForward: false });
    return items.map((it) => strip<QuoteRequest>(it)!);
  }
  async listQuoteRequestsForBooking(bookingId: string) {
    const refs = await this.queryPrefix(`BOOKING#${bookingId}`, 'QUOTE#');
    const quotes = await this.batchGet<QuoteRequest>(refs.map((r) => ({ pk: `QUOTE#${r.quoteId}`, sk: 'META' })));
    return quotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
