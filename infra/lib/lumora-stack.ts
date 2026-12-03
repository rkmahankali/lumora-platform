import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  Annotations,
  CfnOutput,
  Duration,
  RemovalPolicy,
  Stack,
  type StackProps,
  aws_apigatewayv2 as apigw,
  aws_apigatewayv2_authorizers as authorizers,
  aws_apigatewayv2_integrations as integrations,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_cognito as cognito,
  aws_dynamodb as dynamodb,
  aws_lambda as lambda,
  aws_lambda_nodejs as nodejs,
  aws_location as location,
  aws_logs as logs,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
  custom_resources as cr,
} from 'aws-cdk-lib';
import type { Construct } from 'constructs';

const repoPath = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

export interface LumoraStackProps extends StackProps {
  stage: string;
}

export class LumoraStack extends Stack {
  constructor(scope: Construct, id: string, props: LumoraStackProps) {
    super(scope, id, props);
    const isProd = props.stage === 'prod';
    const removalPolicy = isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    // ── Data ────────────────────────────────────────────────────────────────
    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      globalSecondaryIndexes: [
        {
          indexName: 'gsi1',
          partitionKey: { name: 'gsi1pk', type: dynamodb.AttributeType.STRING },
          sortKey: { name: 'gsi1sk', type: dynamodb.AttributeType.STRING },
        },
      ],
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy,
    });

    // ── Auth ────────────────────────────────────────────────────────────────
    const userPool = new cognito.UserPool(this, 'Users', {
      userPoolName: `lumora-${props.stage}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: { fullname: { required: true, mutable: true } },
      passwordPolicy: { minLength: 8, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      deletionProtection: isProd,
      removalPolicy,
    });
    // Members can review creator verification at /admin/verifications; the API reads `cognito:groups`.
    // Add someone with: aws cognito-idp admin-add-user-to-group --user-pool-id <id> --username <email> --group-name admins
    new cognito.CfnUserPoolGroup(this, 'AdminsGroup', {
      userPoolId: userPool.userPoolId,
      groupName: 'admins',
      description: 'Lumora staff who review creator verification',
    });
    const userPoolClient = userPool.addClient('AppClient', {
      authFlows: { userPassword: true },
      preventUserExistenceErrors: true,
      idTokenValidity: Duration.hours(1),
      accessTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
    });

    // ── API ─────────────────────────────────────────────────────────────────
    const apiFn = new nodejs.NodejsFunction(this, 'ApiFn', {
      entry: repoPath('services/api/src/lambda.ts'),
      depsLockFilePath: repoPath('package-lock.json'),
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      // Opening a large client gallery signs a few links per photo, so allow more CPU and time.
      memorySize: 1024,
      timeout: Duration.seconds(28),
      environment: { TABLE_NAME: table.tableName, NODE_OPTIONS: '--enable-source-maps' },
      bundling: {
        minify: true,
        sourceMap: true,
        format: nodejs.OutputFormat.ESM,
        mainFields: ['module', 'main'],
        // Lets bundled CommonJS dependencies call require() inside the ESM bundle.
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      logGroup: new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_MONTH, removalPolicy }),
    });
    table.grantReadWriteData(apiFn);

    const httpApi = new apigw.HttpApi(this, 'HttpApi', {
      apiName: `lumora-${props.stage}`,
      corsPreflight: {
        allowOrigins: ['*'],
        allowHeaders: ['authorization', 'content-type', 'x-gallery-code'],
        allowMethods: [apigw.CorsHttpMethod.ANY],
        maxAge: Duration.hours(1),
      },
    });
    const integration = new integrations.HttpLambdaIntegration('ApiIntegration', apiFn);
    const authorizer = new authorizers.HttpUserPoolAuthorizer('CognitoAuthorizer', userPool, {
      userPoolClients: [userPoolClient],
    });
    for (const path of ['/health', '/creators', '/creators/{id}', '/content', '/partners']) {
      httpApi.addRoutes({ path, methods: [apigw.HttpMethod.GET], integration });
    }
    // Client gallery share links are public; the API checks the link's token and access code.
    for (const path of ['/g/{token}', '/g/{token}/{proxy+}']) {
      httpApi.addRoutes({ path, methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST], integration });
    }
    httpApi.addRoutes({
      path: '/{proxy+}',
      methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.PUT, apigw.HttpMethod.DELETE],
      integration,
      authorizer,
    });

    // ── Maps (Amazon Location Service, used by the web tracking map) ────────
    const mapsKey = new location.CfnAPIKey(this, 'MapsKey', {
      keyName: `lumora-${props.stage}-maps`,
      noExpiry: true,
      restrictions: {
        allowActions: ['geo-maps:GetTile', 'geo-maps:GetStaticMap'],
        allowResources: [`arn:aws:geo-maps:${this.region}::provider/default`],
      },
    });
    const describeKey = new cr.AwsCustomResource(this, 'MapsKeyValue', {
      onUpdate: {
        service: 'Location',
        action: 'DescribeKey',
        parameters: { KeyName: mapsKey.keyName },
        physicalResourceId: cr.PhysicalResourceId.of(mapsKey.keyName),
      },
      policy: cr.AwsCustomResourcePolicy.fromSdkCalls({ resources: [mapsKey.attrKeyArn] }),
      installLatestAwsSdk: false,
    });
    describeKey.node.addDependency(mapsKey);
    const mapsApiKey = describeKey.getResponseField('Key');

    // ── Web (static Next.js export on S3 + CloudFront) ──────────────────────
    const webBucket = new s3.Bucket(this, 'WebBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy,
      autoDeleteObjects: !isProd,
    });
    const indexRewrite = new cloudfront.Function(this, 'IndexRewrite', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var req = event.request;
  // Client gallery share links (/g/<token>) all load the one gallery page, which reads the token.
  var parts = req.uri.split('/');
  if (parts[1] === 'g' && parts[2] && parts[2].indexOf('.') < 0 && (parts.length === 3 || (parts.length === 4 && parts[3] === ''))) {
    req.uri = '/g/index.html';
    return req;
  }
  if (req.uri.endsWith('/')) req.uri += 'index.html';
  else if (!req.uri.split('/').pop().includes('.')) req.uri += '/index.html';
  return req;
}`),
    });
    // Admin-uploaded images, served from the web domain under /media/*.
    const mediaBucket = new s3.Bucket(this, 'MediaBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy,
      autoDeleteObjects: !isProd,
      // Browsers upload directly with presigned POST forms issued by the API.
      cors: [{ allowedMethods: [s3.HttpMethods.POST], allowedOrigins: ['*'], allowedHeaders: ['*'], maxAge: 3600 }],
    });
    const distribution = new cloudfront.Distribution(this, 'WebCdn', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(webBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [{ function: indexRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        '/media/*': {
          origin: origins.S3BucketOrigin.withOriginAccessControl(mediaBucket),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.CORS_ALLOW_ALL_ORIGINS_WITH_PREFLIGHT_AND_SECURITY_HEADERS,
        },
      },
      errorResponses: [{ httpStatus: 403, responseHttpStatus: 404, responsePagePath: '/404.html', ttl: Duration.minutes(1) }],
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });

    mediaBucket.grantPut(apiFn);
    apiFn.addEnvironment('MEDIA_BUCKET', mediaBucket.bucketName);
    apiFn.addEnvironment('MEDIA_BASE_URL', `https://${distribution.distributionDomainName}`);

    // ── Client galleries: private photos and videos, reached only through short-lived signed links ──
    const galleryBucket = new s3.Bucket(this, 'GalleryBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy,
      autoDeleteObjects: !isProd,
      // Browsers upload with presigned PUTs and load photos with presigned GETs.
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET, s3.HttpMethods.HEAD],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
          exposedHeaders: ['ETag', 'Content-Length'],
          maxAge: 3600,
        },
      ],
      lifecycleRules: [
        { prefix: 'zips/', expiration: Duration.days(7) },
        { abortIncompleteMultipartUploadAfter: Duration.days(2) },
      ],
    });
    const zipFn = new nodejs.NodejsFunction(this, 'GalleryZipFn', {
      entry: repoPath('services/api/src/zip.ts'),
      depsLockFilePath: repoPath('package-lock.json'),
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1024,
      timeout: Duration.minutes(15),
      retryAttempts: 0,
      environment: { GALLERY_BUCKET: galleryBucket.bucketName, NODE_OPTIONS: '--enable-source-maps' },
      bundling: {
        minify: true,
        sourceMap: true,
        format: nodejs.OutputFormat.ESM,
        mainFields: ['module', 'main'],
        banner: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
      },
      logGroup: new logs.LogGroup(this, 'GalleryZipLogs', { retention: logs.RetentionDays.ONE_MONTH, removalPolicy }),
    });
    galleryBucket.grantRead(zipFn);
    galleryBucket.grantPut(zipFn, 'zips/*');
    galleryBucket.grantReadWrite(apiFn);
    galleryBucket.grantDelete(apiFn);
    zipFn.grantInvoke(apiFn);
    apiFn.addEnvironment('GALLERY_BUCKET', galleryBucket.bucketName);
    apiFn.addEnvironment('ZIP_FUNCTION', zipFn.functionName);

    const webOut = repoPath('apps/web/out');
    if (existsSync(webOut)) {
      new s3deploy.BucketDeployment(this, 'WebDeploy', {
        destinationBucket: webBucket,
        distribution,
        sources: [
          s3deploy.Source.asset(webOut),
          // Runtime config, so the same web build works in every stage.
          s3deploy.Source.jsonData('config.json', {
            apiUrl: httpApi.apiEndpoint,
            region: this.region,
            userPoolClientId: userPoolClient.userPoolClientId,
            mapsApiKey,
          }),
        ],
        memoryLimit: 512,
      });
    } else {
      Annotations.of(this).addWarning('apps/web/out not found; run `npm run build:web` before deploying the web app.');
    }

    // ── Mobile app for the web (Expo web export), for testing on any phone ──
    const appBucket = new s3.Bucket(this, 'AppBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy,
      autoDeleteObjects: !isProd,
    });
    const appDistribution = new cloudfront.Distribution(this, 'AppCdn', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(appBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
      },
      // Single-page app: unknown paths load index.html and the router takes over.
      errorResponses: [403, 404].map((httpStatus) => ({ httpStatus, responseHttpStatus: 200, responsePagePath: '/index.html', ttl: Duration.seconds(10) })),
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
    });
    const appOut = repoPath('apps/mobile/dist');
    if (existsSync(appOut)) {
      new s3deploy.BucketDeployment(this, 'AppDeploy', {
        destinationBucket: appBucket,
        distribution: appDistribution,
        sources: [s3deploy.Source.asset(appOut)],
        memoryLimit: 512,
      });
    } else {
      Annotations.of(this).addWarning('apps/mobile/dist not found; run `npm run build:app-web` to deploy the mobile web app.');
    }

    // ── Outputs ─────────────────────────────────────────────────────────────
    new CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'WebUrl', { value: `https://${distribution.distributionDomainName}` });
    new CfnOutput(this, 'AppUrl', { value: `https://${appDistribution.distributionDomainName}` });
    new CfnOutput(this, 'MediaBucketName', { value: mediaBucket.bucketName });
    new CfnOutput(this, 'GalleryBucketName', { value: galleryBucket.bucketName });
    new CfnOutput(this, 'Region', { value: this.region });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
    new CfnOutput(this, 'UserPoolClientId', { value: userPoolClient.userPoolClientId });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
