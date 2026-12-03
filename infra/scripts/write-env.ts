import { readFileSync, writeFileSync } from 'node:fs';

// Copies the deployed stack outputs into apps/mobile/.env so Expo builds point at this environment.
const outputs = JSON.parse(readFileSync(new URL('../cdk-outputs.json', import.meta.url), 'utf8')) as Record<string, Record<string, string>>;
const stack = Object.values(outputs)[0]!;
const env = {
  EXPO_PUBLIC_API_URL: stack.ApiUrl,
  EXPO_PUBLIC_REGION: stack.Region,
  EXPO_PUBLIC_USER_POOL_CLIENT_ID: stack.UserPoolClientId,
  EXPO_PUBLIC_WEB_URL: stack.WebUrl,
};
writeFileSync(
  new URL('../../apps/mobile/.env', import.meta.url),
  Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n',
);
console.log('Wrote apps/mobile/.env');
console.log(`Web app: ${stack.WebUrl}`);
if (stack.AppUrl) console.log(`Mobile web app: ${stack.AppUrl}`);
