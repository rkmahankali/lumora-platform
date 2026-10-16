import { App } from 'aws-cdk-lib';
import { LumoraStack } from '../lib/lumora-stack';

const app = new App();
const stage = (app.node.tryGetContext('stage') as string | undefined) ?? 'dev';

new LumoraStack(app, `Lumora-${stage}`, {
  stage,
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? 'eu-west-2' },
  tags: { project: 'lumora', stage },
});
