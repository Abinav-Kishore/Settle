import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as ecr from "aws-cdk-lib/aws-ecr";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as rds from "aws-cdk-lib/aws-rds";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as iam from "aws-cdk-lib/aws-iam";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as events from "aws-cdk-lib/aws-events";
import * as targets from "aws-cdk-lib/aws-events-targets";
import * as ses from "aws-cdk-lib/aws-ses";
import * as logs from "aws-cdk-lib/aws-logs";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import { Construct } from "constructs";

export interface SettleStackProps extends cdk.StackProps {
  envName: string;
}

/**
 * Settle AWS stack.
 *
 * NOT DEPLOYED. Review and price this stack before `cdk deploy`.
 * See docs/AWS.md for the deployment and verification procedure.
 */
export class SettleStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: SettleStackProps) {
    super(scope, id, props);

    const isProd = props.envName === "prod";
    const removalPolicy = isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY;

    /* VPC — two AZs. One NAT gateway keeps development cost down. */
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: isProd ? 2 : 1,
      subnetConfiguration: [
        { name: "public", subnetType: ec2.SubnetType.PUBLIC, cidrMask: 24 },
        { name: "private", subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS, cidrMask: 24 },
        { name: "db", subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 },
      ],
    });

    /* Private document bucket. No public access, versioned, encrypted. */
    const documents = new s3.Bucket(this, "Documents", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      versioned: true,
      enforceSSL: true,
      removalPolicy,
      autoDeleteObjects: !isProd,
      lifecycleRules: [{ abortIncompleteMultipartUploadAfter: cdk.Duration.days(7) }],
    });

    /* Cognito user pool. */
    const userPool = new cognito.UserPool(this, "UserPool", {
      userPoolName: `settle-users-${props.envName}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 10,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy,
    });
    const userPoolClient = userPool.addClient("AppClient", {
      userPoolClientName: `settle-app-${props.envName}`,
      generateSecret: false,
      authFlows: { userSrp: true, userPassword: true },
      accessTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: cdk.Duration.days(30),
    });

    /* RDS PostgreSQL in isolated subnets. */
    const database = new rds.DatabaseInstance(this, "Database", {
      engine: rds.DatabaseInstanceEngine.postgres({
        version: rds.PostgresEngineVersion.VER_16,
      }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      allocatedStorage: 20,
      maxAllocatedStorage: 100,
      storageEncrypted: true,
      multiAz: isProd,
      publiclyAccessible: false,
      deletionProtection: isProd,
      backupRetention: cdk.Duration.days(isProd ? 14 : 3),
      removalPolicy,
      databaseName: "settle",
      credentials: rds.Credentials.fromGeneratedSecret("settle", {
        secretName: `settle/db-${props.envName}`,
      }),
    });

    /* Queue for reminders and document jobs, with a dead-letter queue. */
    const dlq = new sqs.Queue(this, "JobsDlq", {
      queueName: `settle-jobs-dlq-${props.envName}`,
      retentionPeriod: cdk.Duration.days(14),
    });
    const jobs = new sqs.Queue(this, "Jobs", {
      queueName: `settle-jobs-${props.envName}`,
      visibilityTimeout: cdk.Duration.minutes(5),
      deadLetterQueue: { queue: dlq, maxReceiveCount: 5 },
    });

    /* Daily schedule enqueues the overdue-detection job. */
    new events.Rule(this, "DailyReminders", {
      ruleName: `settle-daily-${props.envName}`,
      schedule: events.Schedule.cron({ minute: "15", hour: "2" }),
      targets: [
        new targets.SqsQueue(jobs, {
          message: events.RuleTargetInput.fromObject({ job: "sync-notifications" }),
        }),
      ],
    });

    /* ECS cluster and task. The image must be pushed before the first deploy. */
    const cluster = new ecs.Cluster(this, "Cluster", { vpc, clusterName: `settle-${props.envName}` });
    const repository = ecr.Repository.fromRepositoryName(
      this,
      "ApiRepository",
      process.env.SETTLE_ECR_REPOSITORY || "settle-api"
    );

    const taskRole = new iam.Role(this, "TaskRole", {
      assumedBy: new iam.ServicePrincipal("ecs-tasks.amazonaws.com"),
      description: "Settle task role: S3 documents, SES email, SQS jobs",
    });
    documents.grantReadWrite(taskRole);
    jobs.grantSendMessages(taskRole);
    jobs.grantConsumeMessages(taskRole);
    taskRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ses:SendEmail", "ses:SendRawEmail"],
        resources: ["*"],
        conditions: { StringEquals: { "ses:FromAddress": "notifications@example.com" } },
      })
    );
    database.secret?.grantRead(taskRole);

    const logGroup = new logs.LogGroup(this, "ApiLogs", {
      logGroupName: `/ecs/settle-${props.envName}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy,
    });

    const taskDefinition = new ecs.FargateTaskDefinition(this, "Task", {
      cpu: 512,
      memoryLimitMiB: 1024,
      taskRole,
    });
    const container = taskDefinition.addContainer("Api", {
      image: ecs.ContainerImage.fromEcrRepository(repository, "latest"),
      logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: "api" }),
      environment: {
        NODE_ENV: "production",
        AWS_REGION: this.region,
        STORAGE_DRIVER: "s3",
        STORAGE_S3_BUCKET: documents.bucketName,
        AUTH_DRIVER: "cognito",
        COGNITO_USER_POOL_ID: userPool.userPoolId,
        COGNITO_CLIENT_ID: userPoolClient.userPoolClientId,
        COGNITO_REGION: this.region,
        EMAIL_DRIVER: "ses",
        SES_FROM_ADDRESS: process.env.SES_FROM_ADDRESS || "notifications@example.com",
        NEXT_PUBLIC_APP_URL: "https://settle.example.com",
      },
      secrets: database.secret
        ? {
            DATABASE_SECRET_ARN: ecs.Secret.fromSecretsManager(database.secret),
          }
        : undefined,
      portMappings: [{ containerPort: 3000, protocol: ecs.Protocol.TCP }],
    });

    const serviceSg = new ecs.FargateService(this, "Service", {
      cluster,
      taskDefinition,
      desiredCount: isProd ? 2 : 1,
      assignPublicIp: false,
      circuitBreaker: { rollback: true },
    });
    database.connections.allowDefaultPortFrom(serviceSg);

    const alb = new elbv2.ApplicationLoadBalancer(this, "Alb", {
      vpc,
      internetFacing: true,
    });
    const listener = alb.addListener("Https", {
      port: 80,
      // Add an ACM certificate and a 443 listener before real traffic.
      open: true,
    });
    const targetGroup = listener.addTargets("Api", {
      port: 3000,
      protocol: elbv2.ApplicationProtocol.HTTP,
      targets: [serviceSg],
      healthCheck: {
        path: "/api/health",
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        healthyThresholdCount: 2,
        unhealthyThresholdCount: 3,
      },
    });

    /* SES identity: only created when a domain is supplied in context. */
    const sesDomain = this.node.tryGetContext("sesDomain") as string | undefined;
    if (sesDomain) {
      new ses.EmailIdentity(this, "SesIdentity", {
        identity: ses.Identity.domain(sesDomain),
      });
    }

    /* Alarms. Add SNS actions once an on-call channel exists. */
    new cloudwatch.Alarm(this, "Target5xxAlarm", {
      metric: alb.metrics.httpCodeTarget(elbv2.HttpCodeTarget.TARGET_5XX_COUNT, {
        period: cdk.Duration.minutes(5),
      }),
      threshold: 10,
      evaluationPeriods: 1,
      alarmDescription: "The API is returning server errors behind the load balancer.",
      actionsEnabled: false,
    });

    new cloudwatch.Alarm(this, "DlqAlarm", {
      metric: dlq.metricApproximateNumberOfMessagesVisible({ period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Failed background jobs are waiting in the dead-letter queue.",
      actionsEnabled: false,
    });

    /* Outputs used by the deployment procedure. */
    new cdk.CfnOutput(this, "LoadBalancerDns", { value: alb.loadBalancerDnsName });
    new cdk.CfnOutput(this, "DocumentsBucket", { value: documents.bucketName });
    new cdk.CfnOutput(this, "UserPoolId", { value: userPool.userPoolId });
    new cdk.CfnOutput(this, "UserPoolClientId", { value: userPoolClient.userPoolClientId });
    new cdk.CfnOutput(this, "DatabaseSecretArn", {
      value: database.secret?.secretArn ?? "not-created",
    });
    new cdk.CfnOutput(this, "JobsQueueUrl", { value: jobs.queueUrl });
    new cdk.CfnOutput(this, "TaskTargetGroup", { value: targetGroup.targetGroupArn });
    new cdk.CfnOutput(this, "ServiceName", { value: serviceSg.serviceName });
  }
}
