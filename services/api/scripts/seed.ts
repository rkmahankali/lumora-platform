import { DynamoRepo } from '../src/dynamo-repo';
import { loadSeedCreators } from '../src/seed-data';

// Usage: TABLE_NAME=<table> AWS_REGION=eu-west-2 npm run seed
const table = process.env.TABLE_NAME;
if (!table) {
  console.error('Set TABLE_NAME (see the LumoraStack TableName output).');
  process.exit(1);
}
const repo = new DynamoRepo(table);
const creators = loadSeedCreators();
for (const creator of creators) await repo.putCreator(creator);
console.log(`Seeded ${creators.length} demo creators into ${table}.`);
