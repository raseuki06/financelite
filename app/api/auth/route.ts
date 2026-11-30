import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const scryptAsync = promisify(scrypt);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AuthRequestBody {
  action?: unknown;
  name?: unknown;
  email?: unknown;
  password?: unknown;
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

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derivedKey.toString("hex")}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }
  const keyBuffer = Buffer.from(keyHex, "hex");
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  if (keyBuffer.length !== derivedKey.length) {
    return false;
  }
  return timingSafeEqual(keyBuffer, derivedKey);
}

export async function POST(request: NextRequest) {
  let body: AuthRequestBody;

  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      logger.warn("API:Auth", "Request body must be a JSON object");
      return NextResponse.json(
        { error: "Request body harus berupa objek JSON yang valid." },
        { status: 400 }
      );
    }
    body = parsed as AuthRequestBody;
  } catch {
    logger.warn("API:Auth", "Invalid JSON payload received");
    return NextResponse.json(
      { error: "Format JSON pada request body tidak valid." },
      { status: 400 }
    );
  }

  const action =
    typeof body.action === "string" ? body.action.trim().toLowerCase() : "";

  if (action !== "register" && action !== "login") {
    logger.warn("API:Auth", "Invalid auth action", { action: body.action });
    return NextResponse.json(
      { error: "Parameter 'action' harus bernilai 'register' atau 'login'." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (action === "register") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const errors: string[] = [];

    if (name.length < 2) {
      errors.push("Nama minimal 2 karakter.");
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.push("Format email tidak valid.");
    }
    if (password.length < 6) {
      errors.push("Password minimal 6 karakter.");
    }

    if (errors.length > 0) {
      logger.warn("API:Auth", "Register validation failed", {
        email: email || undefined,
        errors,
      });
      return NextResponse.json(
        { error: "Validasi registrasi gagal.", details: errors },
        { status: 400 }
      );
    }

    try {
      const existingUser = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existingUser) {
        logger.warn("API:Auth", "Register rejected: email already exists", {
          email,
        });
        return NextResponse.json(
          { error: "Email sudah terdaftar." },
          { status: 409 }
        );
      }

      const passwordHash = await hashPassword(password);
      const user = await prisma.user.create({
        data: {
          name,
          email,
          password: passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
        },
      });

      logger.info("API:Auth", "User registered successfully", {
        userId: user.id,
        email: user.email,
      });

      return NextResponse.json(
        {
          message: "Registrasi berhasil.",
          user,
        },
        { status: 201 }
      );
    } catch (error) {
      if (getPrismaErrorCode(error) === "P2002") {
        logger.warn("API:Auth", "Register conflict: unique email constraint", {
          email,
        });
        return NextResponse.json(
          { error: "Email sudah terdaftar." },
          { status: 409 }
        );
      }

      logger.error("API:Auth", "Database error during user registration", {
        email,
        error,
      });
      return NextResponse.json(
        { error: "Gagal memproses registrasi karena kesalahan database." },
        { status: 500 }
      );
    }
  }

  // action === "login"
  const loginErrors: string[] = [];
  if (!EMAIL_REGEX.test(email)) {
    loginErrors.push("Format email tidak valid.");
  }
  if (password.length === 0) {
    loginErrors.push("Password wajib diisi.");
  }

  if (loginErrors.length > 0) {
    logger.warn("API:Auth", "Login validation failed", {
      email: email || undefined,
      errors: loginErrors,
    });
    return NextResponse.json(
      { error: "Validasi login gagal.", details: loginErrors },
      { status: 400 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        password: true,
        createdAt: true,
      },
    });

    if (!user) {
      logger.warn("API:Auth", "Login failed: user not found", { email });
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    const isPasswordValid = await verifyPassword(password, user.password);
    if (!isPasswordValid) {
      logger.warn("API:Auth", "Login failed: invalid password", {
        userId: user.id,
        email,
      });
      return NextResponse.json(
        { error: "Email atau password salah." },
        { status: 401 }
      );
    }

    logger.info("API:Auth", "User logged in successfully", {
      userId: user.id,
      email: user.email,
    });

    return NextResponse.json(
      {
        message: "Login berhasil.",
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          createdAt: user.createdAt,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error("API:Auth", "Database error during user login", {
      email,
      error,
    });
    return NextResponse.json(
      { error: "Gagal memproses login karena kesalahan database." },
      { status: 500 }
    );
  }
}

