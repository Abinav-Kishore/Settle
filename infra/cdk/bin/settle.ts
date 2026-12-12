#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { SettleStack } from "../lib/settle-stack";

const app = new cdk.App();
const envName = (app.node.tryGetContext("env") as string) || "dev";
const awsEnv = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || "ap-south-1",
};

new SettleStack(app, `SettleStack-${envName}`, {
  env: awsEnv,
  envName,
  description: "Settle — MSME payment evidence and recovery platform",
});

app.synth();
