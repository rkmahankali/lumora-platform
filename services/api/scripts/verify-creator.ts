import { DynamoRepo } from '../src/dynamo-repo';

// Marks a creator's ID (and DBS, if requested) checks as passed after review.
// Usage: TABLE_NAME=<table> AWS_REGION=eu-west-2 npx tsx scripts/verify-creator.ts <creatorId> [--reject]
const [creatorId, flag] = process.argv.slice(2);
const table = process.env.TABLE_NAME;
if (!table || !creatorId) {
  console.error('Usage: TABLE_NAME=<table> npx tsx scripts/verify-creator.ts <creatorId> [--reject]');
  process.exit(1);
}
const repo = new DynamoRepo(table);
const creator = await repo.getCreator(creatorId);
if (!creator) {
  console.error(`No creator ${creatorId}`);
  process.exit(1);
}
const approved = flag !== '--reject';
await repo.putCreator({
  ...creator,
  verified: approved,
  verification: { dbsRequested: false, ...creator.verification, status: approved ? 'verified' : 'rejected', reviewedAt: new Date().toISOString() },
});
console.log(`${creator.name} is now ${approved ? 'verified' : 'rejected'}.`);
