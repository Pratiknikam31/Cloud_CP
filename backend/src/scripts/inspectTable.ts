import dotenv from 'dotenv';
dotenv.config();

import { DynamoDBClient, DescribeTableCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { env } from '../config/env';

async function inspect() {
  const TableName = env.tableName();
  const region = env.awsRegion();
  const endpoint = env.dynamoEndpoint();

  console.log(`\n======================================================`);
  console.log(`🔍 Inspecting DynamoDB Table: "${TableName}"`);
  console.log(`   Region: ${region}${endpoint ? ` | Endpoint: ${endpoint}` : ''}`);
  console.log(`======================================================\n`);

  const client = new DynamoDBClient({
    region,
    endpoint,
    credentials: endpoint ? { accessKeyId: 'local', secretAccessKey: 'local' } : {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    },
  });

  try {
    const desc = await client.send(new DescribeTableCommand({ TableName }));
    console.log(`Table ARN:    ${desc.Table?.TableArn}`);
    console.log(`Status:       ${desc.Table?.TableStatus}`);
    console.log(`Item Count:   ${desc.Table?.ItemCount}`);
    console.log(`Table Size:   ${((desc.Table?.TableSizeBytes || 0) / 1024).toFixed(2)} KB`);
    console.log(`Billing Mode: ${desc.Table?.BillingModeSummary?.BillingMode || 'PAY_PER_REQUEST'}`);
    console.log(`Indexes:      ${desc.Table?.GlobalSecondaryIndexes?.map(g => g.IndexName).join(', ') || 'None'}`);

    console.log(`\n--- Fetching Sample Records ---`);
    const scanRes = await client.send(new ScanCommand({
      TableName,
      Limit: 50,
    }));

    const items = (scanRes.Items || []).map(i => unmarshall(i));

    if (items.length === 0) {
      console.log(`\n⚠️  The table is currently empty!`);
      console.log(`   Run "npm run seed" to populate sample hospital data, users, and reports.\n`);
      return;
    }

    // Group items by their PK prefix or type
    const breakdown: Record<string, number> = {};
    for (const item of items) {
      const type = item.type || (item.PK ? item.PK.split('#')[0] : 'OTHER');
      breakdown[type] = (breakdown[type] || 0) + 1;
    }

    console.log(`\nBreakdown of sampled items (${items.length} items sampled):`);
    for (const [type, count] of Object.entries(breakdown)) {
      console.log(`  • ${type.padEnd(16)} : ${count} items`);
    }

    console.log(`\n--- Sample Records Preview ---`);
    const previewTypes = ['USER', 'PATIENT', 'DOCTOR', 'APPT', 'EMR', 'LAB', 'BILL'];
    for (const pType of previewTypes) {
      const found = items.find(i => (i.type === pType || (i.PK && i.PK.startsWith(pType))));
      if (found) {
        console.log(`\n[${pType}] Example:`);
        const { PK, SK, type, name, email, role, status, patientId, doctorId, appointmentId, billId, totalAmount, diagnosis, vitals } = found;
        console.log(JSON.stringify({ PK, SK, type, name, email, role, status, patientId, doctorId, appointmentId, billId, totalAmount, diagnosis, vitals }, null, 2));
      }
    }

    console.log(`\n✅ Inspection complete.\n`);
  } catch (err: any) {
    if (err.name === 'ResourceNotFoundException') {
      console.error(`\n❌ Table "${TableName}" does not exist in region "${region}".`);
      console.error(`   Run "npm run db:create-table" to create it first.\n`);
    } else {
      console.error(`\n❌ Error accessing DynamoDB:`, err.message);
    }
  }
}

inspect();
