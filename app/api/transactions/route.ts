import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type TransactionTypeValue = "income" | "expense";

interface CreateTransactionBody {
  title?: unknown;
  amount?: unknown;
  type?: unknown;
  category?: unknown;
  date?: unknown;
  budgetLimit?: unknown;
  userId?: unknown;
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return undefined;
}

function parsePositiveNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId")?.trim() || undefined;
  const typeParam = request.nextUrl.searchParams.get("type")?.trim().toLowerCase();

  let typeFilter: TransactionTypeValue | undefined;
  if (typeParam) {
    if (typeParam !== "income" && typeParam !== "expense") {
      logger.warn("API:Transactions", "Invalid type filter on GET transactions", {
        type: typeParam,
        userId,
      });
      return NextResponse.json(
        { error: "Parameter 'type' harus bernilai 'income' atau 'expense'." },
        { status: 400 }
      );
    }
    typeFilter = typeParam;
  }

  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        ...(userId ? { userId } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    logger.info("API:Transactions", "Fetched transactions", {
      count: transactions.length,
      userId: userId ?? "all",
      type: typeFilter ?? "all",
    });

    return NextResponse.json(
      {
        transactions,
        count: transactions.length,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    logger.error("API:Transactions", "Database error while fetching transactions", {
      userId,
      type: typeFilter,
      error,
    });
    return NextResponse.json(
      { error: "Gagal mengambil data transaksi dari database." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: CreateTransactionBody;

  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      logger.warn("API:Transactions", "Request body must be a JSON object");
      return NextResponse.json(
        { error: "Request body harus berupa objek JSON yang valid." },
        { status: 400 }
      );
    }
    body = parsed as CreateTransactionBody;
  } catch {
    logger.warn("API:Transactions", "Invalid JSON payload on create transaction");
    return NextResponse.json(
      { error: "Format JSON pada request body tidak valid." },
      { status: 400 }
    );
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const type = typeof body.type === "string" ? body.type.trim().toLowerCase() : "";
  const amount = parsePositiveNumber(body.amount);

  const errors: string[] = [];

  if (!title) {
    errors.push("Field 'title' wajib diisi.");
  }
  if (amount === null || amount <= 0) {
    errors.push("Field 'amount' harus berupa angka lebih besar dari 0.");
  }
  if (type !== "income" && type !== "expense") {
    errors.push("Field 'type' harus bernilai 'income' atau 'expense'.");
  }
  if (!category) {
    errors.push("Field 'category' wajib diisi.");
  }
  if (!userId) {
    errors.push("Field 'userId' wajib diisi.");
  }

  let dateValue: string;
  if (body.date === undefined || body.date === null) {
    dateValue = new Date().toISOString().slice(0, 10);
  } else if (typeof body.date === "string" && body.date.trim().length > 0) {
    dateValue = body.date.trim();
  } else {
    errors.push("Field 'date' harus berupa string tanggal yang valid.");
    dateValue = "";
  }

  let budgetLimitValue: number | null = null;
  if (body.budgetLimit !== undefined && body.budgetLimit !== null && body.budgetLimit !== "") {
    const parsedLimit = parsePositiveNumber(body.budgetLimit);
    if (parsedLimit === null || parsedLimit < 0) {
      errors.push("Field 'budgetLimit' harus berupa angka >= 0.");
    } else {
      budgetLimitValue = parsedLimit;
    }
  }

  if (errors.length > 0 || amount === null || (type !== "income" && type !== "expense")) {
    logger.warn("API:Transactions", "Create transaction validation failed", {
      userId: userId || undefined,
      amount: body.amount,
      type: body.type,
      errors,
    });
    return NextResponse.json(
      { error: "Validasi transaksi gagal.", details: errors },
      { status: 400 }
    );
  }

  try {
    const transaction = await prisma.transaction.create({
      data: {
        title,
        amount,
        type,
        category,
        date: dateValue,
        budgetLimit: budgetLimitValue,
        userId,
      },
    });

    logger.info("API:Transactions", "Transaction created successfully", {
      transactionId: transaction.id,
      userId: transaction.userId,
      type: transaction.type,
      amount: transaction.amount,
      category: transaction.category,
    });

    return NextResponse.json(
      {
        message: "Transaksi berhasil ditambahkan.",
        transaction,
      },
      { status: 201 }
    );
  } catch (error) {
    if (getPrismaErrorCode(error) === "P2003") {
      logger.warn("API:Transactions", "Create transaction failed: user not found", {
        userId,
      });
      return NextResponse.json(
        { error: "User tidak ditemukan untuk userId yang diberikan." },
        { status: 404 }
      );
    }

    logger.error("API:Transactions", "Database error while creating transaction", {
      userId,
      title,
      error,
    });
    return NextResponse.json(
      { error: "Gagal menyimpan transaksi ke database." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  let id = request.nextUrl.searchParams.get("id")?.trim() || "";

  if (!id) {
    try {
      const rawText = await request.text();
      if (rawText.trim().length > 0) {
        const parsed: unknown = JSON.parse(rawText);
        if (
          parsed &&
          typeof parsed === "object" &&
          !Array.isArray(parsed) &&
          "id" in parsed &&
          typeof (parsed as { id?: unknown }).id === "string"
        ) {
          id = (parsed as { id: string }).id.trim();
        }
      }
    } catch {
      logger.warn("API:Transactions", "Invalid JSON payload on delete transaction");
      return NextResponse.json(
        { error: "Format JSON pada request body tidak valid." },
        { status: 400 }
      );
    }
  }

  if (!id) {
    logger.warn("API:Transactions", "Delete transaction validation failed: missing id");
    return NextResponse.json(
      { error: "Parameter 'id' transaksi wajib diisi." },
      { status: 400 }
    );
  }

  try {
    const deleted = await prisma.transaction.delete({
      where: { id },
    });

    logger.info("API:Transactions", "Transaction deleted successfully", {
      transactionId: deleted.id,
      userId: deleted.userId,
    });

    return NextResponse.json(
      {
        message: "Transaksi berhasil dihapus.",
        transaction: deleted,
      },
      { status: 200 }
    );
  } catch (error) {
    if (getPrismaErrorCode(error) === "P2025") {
      logger.warn("API:Transactions", "Delete transaction failed: record not found", {
        transactionId: id,
      });
      return NextResponse.json(
        { error: "Transaksi dengan ID tersebut tidak ditemukan." },
        { status: 404 }
      );
    }

    logger.error("API:Transactions", "Database error while deleting transaction", {
      transactionId: id,
      error,
    });
    return NextResponse.json(
      { error: "Gagal menghapus transaksi dari database." },
      { status: 500 }
    );
  }
}

