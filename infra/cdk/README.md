# Settle AWS CDK

This stack is **not synthesised or deployed**. It describes the target
production infrastructure for Settle.

```bash
cd infra/cdk
npm install
npx cdk synth                 # no AWS resources created
npx cdk diff                  # compare with a deployed stack
npx cdk deploy                # creates paid resources — needs approval
```

Use `-c env=prod` for the production stack. The stack name and resource names
change with `env`.

Before a real deployment:

1. Push the API image to ECR (see `docs/AWS.md`).
2. Add an ACM certificate and a 443 listener to the ALB; the stack currently
   creates an HTTP listener for the initial bring-up only.
3. Wire the Cognito, RDS, S3 and SES adapters in the application. The task
   definition sets `AUTH_DRIVER=cognito`, `STORAGE_DRIVER=s3` and
   `EMAIL_DRIVER=ses`, but the Cognito and SES adapters are not implemented in
   this build. Do not deploy with those values until they are.
4. Store the production `NEXT_PUBLIC_APP_URL` and SES sender identity.
5. Review the cost estimate in `docs/AWS.md`.

`cdk destroy` removes the development stack. RDS snapshots and S3 objects are
retained in production by design.
