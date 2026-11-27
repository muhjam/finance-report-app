-- DropForeignKey
ALTER TABLE "FinancialReport" DROP CONSTRAINT IF EXISTS "FinancialReport_categoryId_fkey";

-- Drop category lookup table (frees the ReportCategory type name for enum)
DROP TABLE IF EXISTS "ReportCategory";

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('GAJI_TUNJANGAN', 'OPERASIONAL', 'MARKETING', 'INFRASTRUKTUR', 'PAJAK', 'INVESTASI', 'LAIN_LAIN');

-- AlterTable
ALTER TABLE "FinancialReport" DROP COLUMN IF EXISTS "categoryId",
ADD COLUMN IF NOT EXISTS "category" "ReportCategory";

-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "apiKey" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "mcp_oauth_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "codeChallenge" TEXT,
    "codeChallengeMethod" TEXT,
    "clientId" TEXT DEFAULT 'mcp-default-client',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_oauth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "mcp_api_keys" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT DEFAULT 'default',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "mcp_api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_tokens_code_key" ON "mcp_oauth_tokens"("code");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_tokens_accessToken_key" ON "mcp_oauth_tokens"("accessToken");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_oauth_tokens_refreshToken_key" ON "mcp_oauth_tokens"("refreshToken");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "mcp_api_keys_key_key" ON "mcp_api_keys"("key");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "User_apiKey_key" ON "User"("apiKey");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "mcp_oauth_tokens" ADD CONSTRAINT "mcp_oauth_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "mcp_api_keys" ADD CONSTRAINT "mcp_api_keys_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;