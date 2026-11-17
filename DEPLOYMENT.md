# 🚀 Deployment Guide: CloudCare Smart Hospital Management System

This guide walks you through deploying the **CloudCare Smart Hospital SaaS platform** to production.

The recommended and native production setup is:
- **Frontend**: [Vercel](https://vercel.com) (Static React/Vite SPA on high-performance Edge CDN)
- **Backend**: [Vercel Serverless Functions](https://vercel.com) (Node.js/Express API with automatic SSL and zero-server maintenance)
- **Database**: [Amazon DynamoDB](https://aws.amazon.com/dynamodb/) (Fully managed, scalable NoSQL database)

---

## 📋 Pre-Flight Checklist

Before you begin, ensure you have:
1. **GitHub / GitLab account**: Your code pushed to a Git repository.
2. **AWS Account**: With permissions to create/access a DynamoDB table.
3. **Vercel Account**: Free Hobby or Pro account ([vercel.com/signup](https://vercel.com/signup)).

---

## 🛠️ Step 1: AWS DynamoDB Setup

The backend stores all hospital data (users, patients, appointments, billing, beds, audit logs) inside a **single DynamoDB table**.

### Option A: Automatic Table Creation (Easiest)
From your local terminal with AWS credentials configured in `backend/.env`:
```bash
cd backend
npm run db:create-table
```
This script automatically provisions the table with the required Primary Key and all 3 Global Secondary Indexes (GSIs) in on-demand mode.

### Option B: Manual Creation via AWS Console
1. Log in to the [AWS Management Console](https://console.aws.amazon.com/dynamodb).
2. Ensure you are in your chosen region (e.g., `ap-southeast-2`, `us-east-1`, or `ap-south-1`).
3. Click **Create table**:
   - **Table name**: `HospitalData` (or your chosen name, matching `DYNAMODB_TABLE_NAME`)
   - **Partition key**: `PK` (String)
   - **Sort key**: `SK` (String)
   - **Table settings**: Customize settings -> **On-demand** capacity mode.
4. After table creation, go to the **Indexes** tab and create **3 Global Secondary Indexes**:
   - **GSI1**: Partition key `GSI1PK` (String), Sort key `GSI1SK` (String), Projected attributes: **All**.
   - **GSI2**: Partition key `GSI2PK` (String), Sort key `GSI2SK` (String), Projected attributes: **All**.
   - **GSI3**: Partition key `GSI3PK` (String), Sort key `GSI3SK` (String), Projected attributes: **All**.

---

## ⚙️ Step 2: Push Repository to GitHub

Ensure all your latest changes are committed and pushed:
```bash
git add .
git commit -m "chore: prepare project for production deployment"
git push origin main
```
*(Note: Your `.env` files are in `.gitignore` so your local secret keys will never be leaked to Git).*

---

## 🖥️ Step 3: Deploy the Backend to Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import your Git repository.
2. In the configuration screen:
   - **Project Name**: e.g., `cloudcare-api`
   - **Framework Preset**: Other / Node.js
   - **Root Directory**: Click **Edit** and select **`backend`** (⚠️ **Crucial step**).
3. Expand **Environment Variables** and add the following:

| Key | Value | Description |
|---|---|---|
| `NODE_ENV` | `production` | Production mode |
| `JWT_SECRET` | *(Generate a 64+ char random string)* | Used to sign auth tokens |
| `JWT_EXPIRES_IN` | `7d` | Token expiration period |
| `AWS_REGION` | `ap-southeast-2` *(or your AWS region)* | DynamoDB table region |
| `DYNAMODB_TABLE_NAME` | `HospitalData` *(or your table name)* | Exact DynamoDB table name |
| `AWS_ACCESS_KEY_ID` | `AKIA...` | IAM user access key with DynamoDB permissions |
| `AWS_SECRET_ACCESS_KEY` | `...` | IAM user secret key |
| `CLIENT_URL` | `http://localhost:5173` *(Temporary)* | We will update this with the frontend URL in Step 5 |

> 💡 **Tip to generate a secure `JWT_SECRET`:**
> Run in terminal: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

4. Click **Deploy**.
5. Once deployment completes, note down your Backend URL (e.g., `https://cloudcare-api.vercel.app`).
6. Test your backend:
   - Visit `https://cloudcare-api.vercel.app/` -> Should display `{ "status": "online", ... }`
   - Visit `https://cloudcare-api.vercel.app/api/health?db=1` -> Should display `"database": { "status": "ok" }`.

---

## 🌐 Step 4: Deploy the Frontend to Vercel

1. In Vercel, click **Add New...** -> **Project** and import **the same Git repository** again.
2. In the configuration screen:
   - **Project Name**: e.g., `cloudcare-web`
   - **Framework Preset**: **Vite** (Vercel should auto-detect this)
   - **Root Directory**: Click **Edit** and select **`frontend`** (⚠️ **Crucial step**).
3. Expand **Environment Variables** and add:

| Key | Value | Description |
|---|---|---|
| `VITE_API_URL` | `https://cloudcare-api.vercel.app/api` | The backend URL from Step 3 **including `/api`** |

4. Click **Deploy**.
5. Once deployment completes, note down your Frontend URL (e.g., `https://cloudcare-web.vercel.app`).

---

## 🔗 Step 5: Connect Frontend & Backend (CORS Configuration)

To allow the frontend to securely make API requests to the backend:

1. Go to your **Backend Project** on Vercel (`cloudcare-api`).
2. Go to **Settings** -> **Environment Variables**.
3. Edit `CLIENT_URL` and set it to your frontend URL:
   ```
   https://cloudcare-web.vercel.app
   ```
   *(No trailing slash. If you want to support preview deployments, you can add `,https://cloudcare-web-*.vercel.app`).*
4. Go to **Deployments** tab -> click the three dots (`...`) on your latest deployment -> click **Redeploy**.

---

## 👥 Step 6: Populate Initial Hospital Data (Optional)

If your DynamoDB table is empty, seed it with sample doctors, departments, beds, inventory, and demo credentials:
```bash
cd backend
npm run seed
```
*(If seeding in production, set `SEED_ALLOW_PRODUCTION=yes` or run it locally while pointing to the AWS table).*

### Pre-Seeded Demo User Accounts (Password: `password123`)
- **Hospital Admin**: `admin@smarthospital.org`
- **Chief Doctor**: `doctor@smarthospital.org`
- **Receptionist**: `reception@smarthospital.org`
- **Patient**: `patient@smarthospital.org`
- **Pharmacist**: `pharmacy@smarthospital.org`
- **Lab Staff**: `lab@smarthospital.org`

Alternatively, you can simply visit `https://cloudcare-web.vercel.app/register` and register your first account directly.

---

## 🐳 Alternative Deployment: Docker / Cloud VPS (Render / Railway / AWS EC2)

If you prefer to deploy using Docker containers instead of Vercel:

```bash
# Start backend and frontend containers
docker compose up --build -d
```
- Frontend: `http://<your-ip>:5173`
- Backend API: `http://<your-ip>:5000/api/health`

---

## 🩺 Verification & Health Checks

Verify your live production deployment:
1. **API Root Check**: `curl https://<backend-url>/` -> `{ "status": "online" }`
2. **API Health & DB Check**: `curl https://<backend-url>/api/health?db=1` -> `{ "status": "online", "database": { "status": "ok" } }`
3. **Frontend Check**: Open `https://<frontend-url>` in your browser, log in, and test navigation.
