"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import Lenis from "lenis";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";

interface UserSession {
  id: string;
  name: string;
  email: string;
}

interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: "income" | "expense";
  category: string;
  date: string;
  budgetLimit: number | null;
  userId: string;
  createdAt?: string;
}

interface CategoryBudgetSummary {
  category: string;
  spent: number;
  budgetLimit: number;
  percentage: number;
}

const SESSION_STORAGE_KEY = "financelite_session";
const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07,
    },
  },
};

const fadeUpItem = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: EASE_OUT_EXPO,
    },
  },
};

function formatRupiah(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("id-ID");
}

function parseRupiah(formatted: string): string {
  return formatted.replace(/\./g, "");
}

export default function Home() {
  const [darkMode, setDarkMode] = useState(true);
  const [view, setView] = useState<"landing" | "login" | "register" | "app">("landing");

  // Auth State
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passInput, setPassInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Finance State
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [txSubmitting, setTxSubmitting] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"income" | "expense">("income");
  const [category, setCategory] = useState("Umum");
  const [budgetLimit, setBudgetLimit] = useState("");

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };

    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  const fetchTransactions = useCallback(async (userId: string) => {
    setTxLoading(true);
    setTxError(null);
    try {
      const response = await fetch(
        `/api/transactions?userId=${encodeURIComponent(userId)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );
      const data = (await response.json()) as {
        transactions?: Transaction[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Gagal mengambil data transaksi.");
      }

      setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
    } catch (error) {
      setTxError(
        error instanceof Error
          ? error.message
          : "Gagal mengambil data transaksi dari server."
      );
    } finally {
      setTxLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      const savedSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!savedSession) return;

      try {
        const parsed = JSON.parse(savedSession) as Partial<UserSession>;
        if (parsed.id && parsed.name && parsed.email) {
          const restoredUser: UserSession = {
            id: parsed.id,
            name: parsed.name,
            email: parsed.email,
          };
          setCurrentUser(restoredUser);
          setView("app");
          void fetchTransactions(restoredUser.id);
        }
      } catch {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    });
  }, [fetchTransactions]);

  const switchView = (nextView: "landing" | "login" | "register" | "app") => {
    setAuthError(null);
    setTxError(null);
    setView(nextView);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          name: nameInput.trim(),
          email: emailInput.trim(),
          password: passInput,
        }),
      });

      const data = (await response.json()) as {
        user?: UserSession;
        error?: string;
        details?: string[];
      };

      if (!response.ok || !data.user) {
        const detailMsg = data.details?.length ? ` (${data.details.join(" ")})` : "";
        throw new Error((data.error || "Registrasi gagal.") + detailMsg);
      }

      const session: UserSession = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      setCurrentUser(session);
      setPassInput("");
      setView("app");
      await fetchTransactions(session.id);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Terjadi kesalahan saat registrasi."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          email: emailInput.trim(),
          password: passInput,
        }),
      });

      const data = (await response.json()) as {
        user?: UserSession;
        error?: string;
        details?: string[];
      };

      if (!response.ok || !data.user) {
        const detailMsg = data.details?.length ? ` (${data.details.join(" ")})` : "";
        throw new Error((data.error || "Login gagal.") + detailMsg);
      }

      const session: UserSession = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
      };
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      setCurrentUser(session);
      setPassInput("");
      setView("app");
      await fetchTransactions(session.id);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Terjadi kesalahan saat login."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    setCurrentUser(null);
    setTransactions([]);
    setAuthError(null);
    setTxError(null);
    setView("landing");
  };

  const addTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setTxError("Silakan masuk terlebih dahulu.");
      return;
    }

    const parsedAmount = Number(parseRupiah(amount));
    if (!description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTxError("Keterangan wajib diisi dan nominal harus lebih besar dari 0.");
      return;
    }

    let parsedBudgetLimit: number | null = null;
    if (type === "expense" && budgetLimit.trim() !== "") {
      const limitNum = Number(parseRupiah(budgetLimit));
      if (!Number.isFinite(limitNum) || limitNum <= 0) {
        setTxError("Target budget harus berupa angka lebih besar dari 0.");
        return;
      }
      parsedBudgetLimit = limitNum;
    }

    setTxSubmitting(true);
    setTxError(null);

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: description.trim(),
          amount: parsedAmount,
          type,
          category,
          date: new Date().toISOString().slice(0, 10),
          budgetLimit: parsedBudgetLimit,
          userId: currentUser.id,
        }),
      });

      const data = (await response.json()) as {
        transaction?: Transaction;
        error?: string;
        details?: string[];
      };

      if (!response.ok || !data.transaction) {
        const detailMsg = data.details?.length ? ` (${data.details.join(" ")})` : "";
        throw new Error((data.error || "Gagal menyimpan transaksi.") + detailMsg);
      }

      setTransactions((prev) => [data.transaction as Transaction, ...prev]);
      setDescription("");
      setAmount("");
      setBudgetLimit("");
    } catch (error) {
      setTxError(
        error instanceof Error ? error.message : "Gagal menyimpan transaksi."
      );
    } finally {
      setTxSubmitting(false);
    }
  };

  const deleteTransaction = async (id: string) => {
    setTxError(null);

    try {
      const response = await fetch(
        `/api/transactions?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "Gagal menghapus transaksi.");
      }

      setTransactions((prev) => prev.filter((tx) => tx.id !== id));
    } catch (error) {
      setTxError(
        error instanceof Error ? error.message : "Gagal menghapus transaksi."
      );
    }
  };

  const exportToExcel = () => {
    if (!currentUser || transactions.length === 0) return;

    const fmt = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;
    const headerStyle = `background-color:#0f172a;color:#ffffff;font-weight:bold;border:1px solid #334155;padding:8px;`;
    const cellStyle = `border:1px solid #cbd5e1;padding:8px;`;
    const numCellStyle = `${cellStyle}text-align:right;`;

    const rows = transactions
      .map(
        (tx) => `<tr>
      <td style="${cellStyle}">${tx.title}</td>
      <td style="${cellStyle}">${tx.type === "income" ? "Pemasukan" : "Pengeluaran"}</td>
      <td style="${cellStyle}">${tx.category}</td>
      <td style="${cellStyle}">${tx.date}</td>
      <td style="${numCellStyle}color:${tx.type === "income" ? "#16a34a" : "#dc2626"};">${tx.type === "income" ? "+" : "-"}${fmt(tx.amount)}</td>
      <td style="${numCellStyle}">${tx.budgetLimit ? fmt(tx.budgetLimit) : "-"}</td>
    </tr>`
      )
      .join("");

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8"/></head>
<body>
<table>
  <tr><td colspan="6" style="font-weight:bold;font-size:14px;padding:8px;">Laporan Keuangan Pribadi — FinanceLite</td></tr>
  <tr><td colspan="6" style="padding:4px;color:#64748b;">Akun: ${currentUser.name} (${currentUser.email}) · ${new Date().toLocaleDateString("id-ID")}</td></tr>
  <tr>
    <th style="${headerStyle}">Keterangan</th>
    <th style="${headerStyle}">Tipe</th>
    <th style="${headerStyle}">Kategori</th>
    <th style="${headerStyle}">Tanggal</th>
    <th style="${headerStyle}">Nominal</th>
    <th style="${headerStyle}">Target Budget</th>
  </tr>
  ${rows}
  <tr><td colspan="6"></td></tr>
  <tr><td colspan="4" style="${cellStyle}font-weight:bold;">Total Pemasukan</td><td style="${numCellStyle}color:#16a34a;font-weight:bold;">+${fmt(totalIncome)}</td><td style="${cellStyle}"></td></tr>
  <tr><td colspan="4" style="${cellStyle}font-weight:bold;">Total Pengeluaran</td><td style="${numCellStyle}color:#dc2626;font-weight:bold;">-${fmt(totalExpense)}</td><td style="${cellStyle}"></td></tr>
  <tr><td colspan="4" style="${cellStyle}font-weight:bold;background-color:#f1f5f9;">Saldo Bersih</td><td style="${numCellStyle}font-weight:bold;background-color:#f1f5f9;">${fmt(balance)}</td><td style="${cellStyle}background-color:#f1f5f9;"></td></tr>
</table>
</body></html>`;

    const blob = new Blob(["\uFEFF" + html], {
      type: "application/vnd.ms-excel;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = currentUser.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    link.href = url;
    link.download = `financelite-${safeName || "user"}-${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalIncome = transactions
    .filter((tx) => tx.type === "income")
    .reduce((acc, tx) => acc + tx.amount, 0);
  const totalExpense = transactions
    .filter((tx) => tx.type === "expense")
    .reduce((acc, tx) => acc + tx.amount, 0);
  const balance = totalIncome - totalExpense;

  const budgetSummaries = useMemo<CategoryBudgetSummary[]>(() => {
    const categoryMap = new Map<string, { spent: number; budgetLimit: number | null }>();

    for (const tx of transactions) {
      if (tx.type !== "expense") continue;
      const existing = categoryMap.get(tx.category) ?? {
        spent: 0,
        budgetLimit: null,
      };
      existing.spent += tx.amount;
      if (
        existing.budgetLimit === null &&
        typeof tx.budgetLimit === "number" &&
        tx.budgetLimit > 0
      ) {
        existing.budgetLimit = tx.budgetLimit;
      }
      categoryMap.set(tx.category, existing);
    }

    const result: CategoryBudgetSummary[] = [];
    for (const [cat, info] of categoryMap.entries()) {
      if (info.budgetLimit !== null && info.budgetLimit > 0) {
        result.push({
          category: cat,
          spent: info.spent,
          budgetLimit: info.budgetLimit,
          percentage: (info.spent / info.budgetLimit) * 100,
        });
      }
    }
    return result;
  }, [transactions]);

  const cardSurface = darkMode
    ? "bg-zinc-900/60 border-zinc-800/80 hover:border-zinc-700/80"
    : "bg-white border-slate-200/80 hover:border-slate-300/90 shadow-xs";

  const subSurface = darkMode
    ? "bg-zinc-950/80 border-zinc-800/80"
    : "bg-slate-50/80 border-slate-200/80";

  const inputClass = `w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 ${
    darkMode
      ? "bg-zinc-950 border-zinc-800/80 text-zinc-100 placeholder:text-zinc-500"
      : "bg-white border-slate-200/80 text-slate-900 placeholder:text-slate-400"
  }`;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-screen flex flex-col font-sans antialiased transition-colors duration-300 ${
          darkMode
            ? "bg-zinc-950 text-zinc-100"
            : "bg-slate-50/50 text-slate-900"
        }`}
      >
        {/* NAVBAR */}
        <header
          className={`sticky top-0 z-50 backdrop-blur-xl border-b transition-colors duration-300 ${
            darkMode
              ? "bg-zinc-950/80 border-zinc-800/80"
              : "bg-white/80 border-slate-200/80"
          }`}
        >
          <nav className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => switchView("landing")}
                className="flex items-center gap-2.5 group text-left"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                  </svg>
                </span>
                <span className="font-semibold tracking-tight text-base">
                  Finance<span className="text-indigo-500">Lite</span>
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setDarkMode(!darkMode)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                  darkMode
                    ? "bg-zinc-900 border-zinc-800/80 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                    : "bg-slate-100 border-slate-200/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                }`}
                title="Ubah tema tampilan"
              >
                {darkMode ? (
                  <>
                    <svg
                      className="h-3.5 w-3.5 text-amber-400"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                    <span>Terang</span>
                  </>
                ) : (
                  <>
                    <svg
                      className="h-3.5 w-3.5 text-indigo-600"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                    </svg>
                    <span>Gelap</span>
                  </>
                )}
              </motion.button>
            </div>

            <div
              className={`hidden md:flex items-center gap-7 text-sm font-medium ${
                darkMode ? "text-zinc-400" : "text-slate-600"
              }`}
            >
              <button
                type="button"
                onClick={() => switchView("landing")}
                className={`transition ${
                  darkMode ? "hover:text-zinc-100" : "hover:text-slate-900"
                }`}
              >
                Beranda
              </button>
              <a
                href="#fitur"
                className={`transition ${
                  darkMode ? "hover:text-zinc-100" : "hover:text-slate-900"
                }`}
              >
                Fitur
              </a>
              <a
                href="#arsitektur"
                className={`transition ${
                  darkMode ? "hover:text-zinc-100" : "hover:text-slate-900"
                }`}
              >
                Arsitektur
              </a>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/logs"
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                  darkMode
                    ? "border-zinc-800/80 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                    : "border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                System Logs
              </Link>

              {currentUser ? (
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => switchView("app")}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium px-3.5 py-1.5 rounded-lg shadow-xs transition"
                  >
                    Dashboard
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleLogout}
                    className={`text-xs border px-3 py-1.5 rounded-lg font-medium transition ${
                      darkMode
                        ? "border-zinc-800/80 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                        : "border-slate-200/80 hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Keluar
                  </motion.button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchView("login")}
                    className={`text-xs font-medium px-3 py-1.5 rounded-lg transition ${
                      darkMode
                        ? "text-zinc-300 hover:bg-zinc-900 hover:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    Masuk
                  </button>
                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => switchView("register")}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium px-3.5 py-1.5 rounded-lg shadow-xs transition"
                  >
                    Daftar
                  </motion.button>
                </div>
              )}
            </div>
          </nav>
        </header>

        {/* VIEW 1: LANDING PAGE */}
        {view === "landing" && (
          <main className="flex-1">
            {/* Hero Section */}
            <section className="relative overflow-hidden px-6 pt-24 pb-20 sm:pt-32 sm:pb-28">
              <div
                className="pointer-events-none absolute inset-x-0 -top-40 -z-10 transform-gpu overflow-hidden blur-3xl"
                aria-hidden="true"
              >
                <div
                  className={`mx-auto h-72 w-[42rem] rounded-full opacity-20 ${
                    darkMode
                      ? "bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500"
                      : "bg-gradient-to-r from-indigo-300 via-sky-300 to-violet-300"
                  }`}
                />
              </div>

              <motion.div
                variants={staggerContainer}
                initial="hidden"
                animate="visible"
                className="max-w-4xl mx-auto text-center"
              >
                <motion.div variants={fadeUpItem}>
                  <div
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-medium mb-8 ${
                      darkMode
                        ? "border-zinc-800/80 bg-zinc-900/70 text-zinc-300"
                        : "border-slate-200/80 bg-white text-slate-600 shadow-2xs"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    Manajemen Cashflow &amp; Anggaran Modern
                  </div>
                </motion.div>

                <motion.h1
                  variants={fadeUpItem}
                  className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.1] mb-6"
                >
                  Kendali penuh atas{" "}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500">
                    arus kas harian Anda.
                  </span>
                </motion.h1>

                <motion.p
                  variants={fadeUpItem}
                  className={`text-base sm:text-lg max-w-2xl mx-auto mb-10 leading-relaxed ${
                    darkMode ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  Catat pemasukan, atur batas anggaran bulanan, dan pantau
                  kesehatan finansial dalam satu ruang kerja yang cepat dan
                  terukur.
                </motion.p>

                <motion.div
                  variants={fadeUpItem}
                  className="flex flex-col sm:flex-row justify-center items-center gap-3.5"
                >
                  <motion.button
                    type="button"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    onClick={() => switchView(currentUser ? "app" : "register")}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-6 py-3 rounded-xl shadow-sm transition text-sm"
                  >
                    <span>
                      {currentUser ? "Buka Dashboard" : "Mulai Sekarang"}
                    </span>
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M5 12h14m-7-7 7 7-7 7" />
                    </svg>
                  </motion.button>
                  <motion.a
                    href="#fitur"
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className={`w-full sm:w-auto inline-flex items-center justify-center font-medium px-6 py-3 rounded-xl border transition text-sm ${
                      darkMode
                        ? "bg-zinc-900/70 border-zinc-800/80 text-zinc-200 hover:bg-zinc-800/80"
                        : "bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 shadow-2xs"
                    }`}
                  >
                    Pelajari Fitur
                  </motion.a>
                </motion.div>
              </motion.div>
            </section>

            {/* Bento Grid Section */}
            <section
              id="fitur"
              className={`py-20 px-6 border-t ${
                darkMode ? "border-zinc-800/80" : "border-slate-200/80"
              }`}
            >
              <div className="max-w-5xl mx-auto space-y-10">
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
                  className="max-w-2xl"
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500 mb-2">
                    Dirancang untuk Kejelasan
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Semua alat penting untuk membaca pergerakan dana Anda.
                  </h2>
                </motion.div>

                <motion.div
                  variants={staggerContainer}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.15 }}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4"
                >
                  <motion.div
                    variants={fadeUpItem}
                    whileHover={{ y: -3, transition: { duration: 0.2 } }}
                    className={`md:col-span-2 p-6 sm:p-8 rounded-2xl border transition duration-200 flex flex-col justify-between gap-6 ${cardSurface}`}
                  >
                    <div className="space-y-2 max-w-lg">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                          darkMode
                            ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400"
                            : "bg-indigo-50 border-indigo-200/80 text-indigo-700"
                        }`}
                      >
                        Arus Kas Real-Time
                      </span>
                      <h3 className="text-lg font-semibold tracking-tight">
                        Ringkasan saldo &amp; histori transaksi yang langsung terbaca
                      </h3>
                      <p
                        className={`text-sm leading-relaxed ${
                          darkMode ? "text-zinc-400" : "text-slate-600"
                        }`}
                      >
                        Setiap pemasukan dan pengeluaran tersimpan ke database
                        PostgreSQL secara terstruktur, lengkap dengan filter akun
                        serta pembaruan saldo bersih otomatis.
                      </p>
                    </div>

                    <div
                      className={`p-4 rounded-xl border grid grid-cols-3 gap-3 ${subSurface}`}
                    >
                      <div>
                        <p className="text-[11px] text-slate-500">Saldo Bersih</p>
                        <p className="text-sm font-semibold tabular-nums mt-0.5">
                          Rp 8.450.000
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-emerald-500">Pemasukan</p>
                        <p className="text-sm font-semibold tabular-nums text-emerald-500 mt-0.5">
                          +Rp 12.000.000
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-rose-500">Pengeluaran</p>
                        <p className="text-sm font-semibold tabular-nums text-rose-500 mt-0.5">
                          -Rp 3.550.000
                        </p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    variants={fadeUpItem}
                    whileHover={{ y: -3, transition: { duration: 0.2 } }}
                    className={`p-6 sm:p-8 rounded-2xl border transition duration-200 flex flex-col justify-between gap-6 ${cardSurface}`}
                  >
                    <div className="space-y-2">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                          darkMode
                            ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                            : "bg-amber-50 border-amber-200/80 text-amber-700"
                        }`}
                      >
                        Target Budget
                      </span>
                      <h3 className="text-lg font-semibold tracking-tight">
                        Peringatan batas anggaran otomatis
                      </h3>
                      <p
                        className={`text-sm leading-relaxed ${
                          darkMode ? "text-zinc-400" : "text-slate-600"
                        }`}
                      >
                        Atur limit pengeluaran per kategori dan pantau progress
                        bar dengan sinyal peringatan saat menyentuh 80% atau 100%.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium">Makanan</span>
                        <span className="text-amber-500 font-medium tabular-nums">
                          84%
                        </span>
                      </div>
                      <div
                        className={`h-2 rounded-full overflow-hidden ${
                          darkMode ? "bg-zinc-800" : "bg-slate-200"
                        }`}
                      >
                        <div className="h-full w-[84%] rounded-full bg-amber-500" />
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    id="arsitektur"
                    variants={fadeUpItem}
                    whileHover={{ y: -3, transition: { duration: 0.2 } }}
                    className={`p-6 sm:p-8 rounded-2xl border transition duration-200 space-y-2 ${cardSurface}`}
                  >
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                        darkMode
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                          : "bg-emerald-50 border-emerald-200/80 text-emerald-700"
                      }`}
                    >
                      Ekspor Laporan
                    </span>
                    <h3 className="text-lg font-semibold tracking-tight">
                      Unduh CSV dalam satu klik
                    </h3>
                    <p
                      className={`text-sm leading-relaxed ${
                        darkMode ? "text-zinc-400" : "text-slate-600"
                      }`}
                    >
                      Ekspor seluruh daftar transaksi aktif ke file .csv yang
                      rapi dan siap dibuka di Excel maupun Google Sheets.
                    </p>
                  </motion.div>

                  <motion.div
                    variants={fadeUpItem}
                    whileHover={{ y: -3, transition: { duration: 0.2 } }}
                    className={`md:col-span-2 p-6 sm:p-8 rounded-2xl border transition duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${cardSurface}`}
                  >
                    <div className="space-y-2 max-w-md">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                          darkMode
                            ? "bg-zinc-800 border-zinc-700 text-zinc-300"
                            : "bg-slate-100 border-slate-200 text-slate-700"
                        }`}
                      >
                        Observabilitas Server
                      </span>
                      <h3 className="text-lg font-semibold tracking-tight">
                        Structured logging &amp; pemantauan runtime
                      </h3>
                      <p
                        className={`text-sm leading-relaxed ${
                          darkMode ? "text-zinc-400" : "text-slate-600"
                        }`}
                      >
                        Aktivitas autentikasi, validasi API, dan error database
                        tercatat rapi dan dapat dipantau langsung melalui halaman
                        System Logs.
                      </p>
                    </div>
                    <Link
                      href="/logs"
                      className={`shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-medium transition ${
                        darkMode
                          ? "border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-800"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      Buka System Logs →
                    </Link>
                  </motion.div>
                </motion.div>
              </div>
            </section>
          </main>
        )}

        {/* VIEW 2: LOGIN */}
        {view === "login" && (
          <main className="flex-1 flex items-center justify-center px-4 py-16">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
              className={`w-full max-w-md p-8 rounded-2xl border ${cardSurface}`}
            >
              <div className="mb-6">
                <h2 className="text-2xl font-bold tracking-tight">
                  Masuk ke FinanceLite
                </h2>
                <p
                  className={`text-sm mt-1 ${
                    darkMode ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  Lanjutkan pencatatan arus kas dan anggaran Anda.
                </p>
              </div>

              {authError && (
                <div className="mb-5 p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs leading-relaxed">
                  {authError}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Alamat Email
                  </label>
                  <input
                    type="email"
                    placeholder="nama@email.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    placeholder="Masukkan password"
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={authLoading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-xl shadow-xs transition text-sm"
                >
                  {authLoading ? "Memproses..." : "Masuk"}
                </motion.button>
              </form>

              <p
                className={`text-xs text-center mt-6 ${
                  darkMode ? "text-zinc-400" : "text-slate-600"
                }`}
              >
                Belum memiliki akun?{" "}
                <button
                  type="button"
                  onClick={() => switchView("register")}
                  className="text-indigo-500 font-medium hover:underline"
                >
                  Daftar akun baru
                </button>
              </p>
            </motion.div>
          </main>
        )}

        {/* VIEW 3: REGISTER */}
        {view === "register" && (
          <main className="flex-1 flex items-center justify-center px-4 py-16">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, ease: EASE_OUT_EXPO }}
              className={`w-full max-w-md p-8 rounded-2xl border ${cardSurface}`}
            >
              <div className="mb-6">
                <h2 className="text-2xl font-bold tracking-tight">
                  Buat Akun Baru
                </h2>
                <p
                  className={`text-sm mt-1 ${
                    darkMode ? "text-zinc-400" : "text-slate-600"
                  }`}
                >
                  Siapkan ruang kerja finansial pribadi Anda dalam hitungan detik.
                </p>
              </div>

              {authError && (
                <div className="mb-5 p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs leading-relaxed">
                  {authError}
                </div>
              )}

              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    placeholder="Nama lengkap Anda"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Alamat Email
                  </label>
                  <input
                    type="email"
                    placeholder="nama@email.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Password (minimal 6 karakter)
                  </label>
                  <input
                    type="password"
                    placeholder="Minimal 6 karakter"
                    minLength={6}
                    value={passInput}
                    onChange={(e) => setPassInput(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={authLoading}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-xl shadow-xs transition text-sm"
                >
                  {authLoading ? "Mendaftarkan..." : "Daftar Sekarang"}
                </motion.button>
              </form>

              <p
                className={`text-xs text-center mt-6 ${
                  darkMode ? "text-zinc-400" : "text-slate-600"
                }`}
              >
                Sudah terdaftar?{" "}
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  className="text-indigo-500 font-medium hover:underline"
                >
                  Masuk ke akun
                </button>
              </p>
            </motion.div>
          </main>
        )}

        {/* VIEW 4: DASHBOARD APLIKASI KEUANGAN */}
        {view === "app" && (
          <main className="flex-1 w-full max-w-6xl mx-auto py-8 px-6 space-y-6">
            {/* Workspace Header */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
              className={`p-6 rounded-2xl border flex flex-wrap justify-between items-center gap-4 ${cardSurface}`}
            >
              <div>
                <p className="text-xs font-medium text-indigo-500 uppercase tracking-wider">
                  Ringkasan Ruang Kerja
                </p>
                <h1 className="text-2xl font-bold tracking-tight mt-0.5">
                  Halo, {currentUser?.name || "Pengguna"}
                </h1>
                <p
                  className={`text-xs mt-0.5 ${
                    darkMode ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  {currentUser?.email || "Pantau cashflow dan batas anggaran Anda"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={exportToExcel}
                  disabled={transactions.length === 0}
                  className={`inline-flex items-center gap-1.5 text-xs px-3.5 py-2 rounded-xl border font-medium transition disabled:opacity-40 ${
                    darkMode
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                  }`}
                >
                  <svg
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Export Laporan (Excel)
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => switchView("landing")}
                  className={`text-xs px-3.5 py-2 rounded-xl border font-medium transition ${
                    darkMode
                      ? "border-zinc-800/80 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                      : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  ← Beranda
                </motion.button>
              </div>
            </motion.div>

            {txError && (
              <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-medium">
                {txError}
              </div>
            )}

            {/* Metric Cards */}
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <motion.div
                variants={fadeUpItem}
                whileHover={{ y: -2, transition: { duration: 0.18 } }}
                className={`relative overflow-hidden p-6 rounded-2xl border transition ${
                  darkMode
                    ? "bg-gradient-to-br from-indigo-950/50 via-zinc-900/70 to-zinc-900/80 border-indigo-500/30"
                    : "bg-gradient-to-br from-indigo-50/90 via-white to-white border-indigo-200/80 shadow-xs"
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-500">
                  Total Saldo Bersih
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums mt-2">
                  Rp {balance.toLocaleString("id-ID")}
                </p>
                <p
                  className={`text-xs mt-1.5 ${
                    darkMode ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  Selisih pemasukan dan pengeluaran
                </p>
              </motion.div>

              <motion.div
                variants={fadeUpItem}
                whileHover={{ y: -2, transition: { duration: 0.18 } }}
                className={`relative overflow-hidden p-6 rounded-2xl border transition ${
                  darkMode
                    ? "bg-gradient-to-br from-emerald-950/40 via-zinc-900/70 to-zinc-900/80 border-emerald-500/30"
                    : "bg-gradient-to-br from-emerald-50/80 via-white to-white border-emerald-200/80 shadow-xs"
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-500">
                  Total Pemasukan
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-emerald-500 mt-2">
                  + Rp {totalIncome.toLocaleString("id-ID")}
                </p>
                <p
                  className={`text-xs mt-1.5 ${
                    darkMode ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  Akumulasi dana masuk
                </p>
              </motion.div>

              <motion.div
                variants={fadeUpItem}
                whileHover={{ y: -2, transition: { duration: 0.18 } }}
                className={`relative overflow-hidden p-6 rounded-2xl border transition ${
                  darkMode
                    ? "bg-gradient-to-br from-rose-950/40 via-zinc-900/70 to-zinc-900/80 border-rose-500/30"
                    : "bg-gradient-to-br from-rose-50/80 via-white to-white border-rose-200/80 shadow-xs"
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-500">
                  Total Pengeluaran
                </p>
                <p className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-rose-500 mt-2">
                  - Rp {totalExpense.toLocaleString("id-ID")}
                </p>
                <p
                  className={`text-xs mt-1.5 ${
                    darkMode ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  Akumulasi beban tercatat
                </p>
              </motion.div>
            </motion.div>

            {/* Target Budget Bulanan per Kategori */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: EASE_OUT_EXPO }}
              className={`p-6 rounded-2xl border ${cardSurface}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Target Budget Bulanan per Kategori
                  </h2>
                  <p
                    className={`text-xs mt-0.5 ${
                      darkMode ? "text-zinc-400" : "text-slate-500"
                    }`}
                  >
                    Indikator kuning muncul saat penggunaan mencapai 80% dan
                    merah jika melampaui 100%.
                  </p>
                </div>
              </div>

              {budgetSummaries.length === 0 ? (
                <div
                  className={`p-4 rounded-xl border border-dashed text-xs ${
                    darkMode
                      ? "bg-zinc-950/60 border-zinc-800/80 text-zinc-400"
                      : "bg-slate-50 border-slate-200/80 text-slate-500"
                  }`}
                >
                  Belum ada target anggaran per kategori. Pilih tipe{" "}
                  <span className="font-semibold">Pengeluaran</span> dan isi kolom{" "}
                  <span className="font-semibold">Target Budget</span> opsional saat
                  mencatat transaksi.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {budgetSummaries.map((item) => {
                    const isOver = item.percentage > 100;
                    const isWarning = !isOver && item.percentage >= 80;
                    const barColor = isOver
                      ? "bg-rose-500"
                      : isWarning
                        ? "bg-amber-500"
                        : "bg-emerald-500";
                    const badgeStyle = isOver
                      ? "bg-rose-500/15 text-rose-500 border-rose-500/30"
                      : isWarning
                        ? "bg-amber-500/15 text-amber-500 border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-500 border-emerald-500/30";
                    const statusLabel = isOver
                      ? "Melebihi 100%"
                      : isWarning
                        ? "Mendekati Batas"
                        : "Aman";

                    return (
                      <div
                        key={item.category}
                        className={`p-4 rounded-xl border space-y-2.5 ${subSurface}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm">
                            {item.category}
                          </span>
                          <span
                            className={`text-[11px] font-medium px-2 py-0.5 rounded-md border tabular-nums ${badgeStyle}`}
                          >
                            {statusLabel} · {item.percentage.toFixed(0)}%
                          </span>
                        </div>
                        <div
                          className={`w-full h-2 rounded-full overflow-hidden ${
                            darkMode ? "bg-zinc-800" : "bg-slate-200"
                          }`}
                        >
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{
                              width: `${Math.min(item.percentage, 100)}%`,
                            }}
                            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
                            className={`h-full rounded-full ${barColor}`}
                          />
                        </div>
                        <div
                          className={`flex justify-between text-xs tabular-nums ${
                            darkMode ? "text-zinc-400" : "text-slate-500"
                          }`}
                        >
                          <span>
                            Terpakai: Rp {item.spent.toLocaleString("id-ID")}
                          </span>
                          <span>
                            Target: Rp {item.budgetLimit.toLocaleString("id-ID")}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.section>

            {/* Form & History Bento Grid */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.12, ease: EASE_OUT_EXPO }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              <div className={`p-6 rounded-2xl border h-fit ${cardSurface}`}>
                <h2 className="text-base font-semibold tracking-tight mb-1">
                  Catat Transaksi
                </h2>
                <p
                  className={`text-xs mb-5 ${
                    darkMode ? "text-zinc-400" : "text-slate-500"
                  }`}
                >
                  Tambahkan arus kas masuk atau keluar baru.
                </p>

                <form onSubmit={addTransaction} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">
                      Keterangan
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Gaji Bulanan, Makan Siang"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">
                      Nominal (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={amount}
                      onChange={(e) => setAmount(formatRupiah(e.target.value))}
                      className={inputClass}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1.5">
                        Tipe
                      </label>
                      <select
                        value={type}
                        onChange={(e) =>
                          setType(e.target.value as "income" | "expense")
                        }
                        className={inputClass}
                      >
                        <option value="income">Pemasukan</option>
                        <option value="expense">Pengeluaran</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1.5">
                        Kategori
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Umum">Umum</option>
                        <option value="Gaji">Gaji</option>
                        <option value="Makanan">Makanan</option>
                        <option value="Transport">Transport</option>
                        <option value="Hiburan">Hiburan</option>
                      </select>
                    </div>
                  </div>

                  {type === "expense" && (
                    <div>
                      <label className="block text-xs font-medium mb-1.5">
                        Target Budget Kategori (Rp, opsional)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Contoh: 1.500.000"
                        value={budgetLimit}
                        onChange={(e) => setBudgetLimit(formatRupiah(e.target.value))}
                        className={inputClass}
                      />
                    </div>
                  )}

                  <motion.button
                    type="submit"
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={txSubmitting}
                    className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-xl transition text-sm shadow-xs"
                  >
                    {txSubmitting ? "Menyimpan..." : "Simpan Transaksi"}
                  </motion.button>
                </form>
              </div>

              <div
                className={`p-6 rounded-2xl border flex flex-col lg:col-span-2 ${cardSurface}`}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">
                      Riwayat Transaksi
                    </h2>
                    <p
                      className={`text-xs mt-0.5 ${
                        darkMode ? "text-zinc-400" : "text-slate-500"
                      }`}
                    >
                      {transactions.length} entri tercatat pada akun Anda
                    </p>
                  </div>
                  {txLoading && (
                    <span className="text-xs text-slate-500">Memuat data...</span>
                  )}
                </div>

                {transactions.length === 0 ? (
                  <div
                    className={`flex-1 flex items-center justify-center text-center py-16 rounded-xl border border-dashed text-sm ${
                      darkMode
                        ? "bg-zinc-950/60 border-zinc-800/80 text-zinc-500"
                        : "bg-slate-50 border-slate-200/80 text-slate-400"
                    }`}
                  >
                    {txLoading
                      ? "Mengambil transaksi dari database..."
                      : "Belum ada transaksi tercatat."}
                  </div>
                ) : (
                  <div
                    data-lenis-prevent
                    className={`divide-y max-h-[420px] overflow-y-auto pr-1 ${
                      darkMode ? "divide-zinc-800/60" : "divide-slate-200/70"
                    }`}
                  >
                    <AnimatePresence initial={false}>
                      {transactions.map((tx, index) => (
                        <motion.div
                          key={tx.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{
                            duration: 0.35,
                            delay: Math.min(index * 0.03, 0.15),
                            ease: EASE_OUT_EXPO,
                          }}
                          className={`flex flex-wrap sm:flex-nowrap justify-between items-center gap-3 py-3.5 px-3 rounded-xl transition ${
                            darkMode
                              ? "hover:bg-zinc-950/80"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-sm truncate">
                              {tx.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-md font-medium ${
                                  darkMode
                                    ? "bg-zinc-800 text-indigo-400"
                                    : "bg-indigo-50 text-indigo-700"
                                }`}
                              >
                                {tx.category}
                              </span>
                              <span
                                className={`text-xs tabular-nums ${
                                  darkMode ? "text-zinc-400" : "text-slate-500"
                                }`}
                              >
                                {tx.date}
                              </span>
                              {typeof tx.budgetLimit === "number" &&
                                tx.budgetLimit > 0 && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 font-medium tabular-nums">
                                    Budget: Rp{" "}
                                    {tx.budgetLimit.toLocaleString("id-ID")}
                                  </span>
                                )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 ml-auto">
                            <p
                              className={`font-semibold text-sm tabular-nums whitespace-nowrap ${
                                tx.type === "income"
                                  ? "text-emerald-500"
                                  : "text-rose-500"
                              }`}
                            >
                              {tx.type === "income" ? "+" : "-"} Rp{" "}
                              {tx.amount.toLocaleString("id-ID")}
                            </p>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => void deleteTransaction(tx.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                                darkMode
                                  ? "border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500 hover:text-white"
                                  : "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white"
                              }`}
                            >
                              Hapus
                            </motion.button>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </motion.div>
          </main>
        )}

        {/* FOOTER */}
        <footer
          className={`border-t py-6 px-6 text-center text-xs transition-colors duration-300 ${
            darkMode
              ? "border-zinc-800/80 bg-zinc-950 text-zinc-500"
              : "border-slate-200/80 bg-white text-slate-500"
          }`}
        >
          FinanceLite — Dikembangkan oleh Muhammad Raseuki &amp; M Abid
          Rahmatillah Z • Universitas Syiah Kuala (2026)
        </footer>
      </div>
    </MotionConfig>
  );
}
