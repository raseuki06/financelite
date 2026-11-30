"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";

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

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
      setTxError("Silakan login terlebih dahulu.");
      return;
    }

    const parsedAmount = Number(amount);
    if (!description.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setTxError("Keterangan wajib diisi dan nominal harus lebih besar dari 0.");
      return;
    }

    let parsedBudgetLimit: number | null = null;
    if (type === "expense" && budgetLimit.trim() !== "") {
      const limitNum = Number(budgetLimit);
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

  const exportTransactionsToCsv = () => {
    if (!currentUser || transactions.length === 0) return;

    const headers = [
      "ID",
      "Judul",
      "Nominal",
      "Tipe",
      "Kategori",
      "Tanggal",
      "Target Budget",
      "Dibuat Pada",
    ];

    const rows = transactions.map((tx) => [
      escapeCsvCell(tx.id),
      escapeCsvCell(tx.title),
      escapeCsvCell(tx.amount),
      escapeCsvCell(tx.type === "income" ? "Pemasukan" : "Pengeluaran"),
      escapeCsvCell(tx.category),
      escapeCsvCell(tx.date),
      escapeCsvCell(tx.budgetLimit ?? ""),
      escapeCsvCell(tx.createdAt ?? ""),
    ]);

    const csvContent =
      "\uFEFF" +
      [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
        "\r\n"
      );

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = currentUser.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const today = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `financelite-${safeName || "user"}-${today}.csv`;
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

  return (
    <div
      className={`min-h-screen font-sans transition-colors duration-300 ${
        darkMode ? "bg-slate-950 text-slate-100" : "bg-white text-slate-900"
      }`}
    >
      {/* NAVBAR */}
      <nav
        className={`sticky top-0 z-50 backdrop-blur-md border-b px-6 py-4 flex justify-between items-center transition-colors duration-300 ${
          darkMode
            ? "bg-slate-950/90 border-slate-800"
            : "bg-white/90 border-slate-200 shadow-sm"
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => switchView("landing")}
          >
            <span className="text-xl">💳</span>
            <span className="font-black tracking-wider text-lg">
              Finance<span className="text-indigo-500">Lite</span>
            </span>
          </div>

          <button
            onClick={() => setDarkMode(!darkMode)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition shadow-sm ${
              darkMode
                ? "bg-slate-900 border-slate-800 text-yellow-400 hover:bg-slate-800"
                : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
            }`}
            title="Ubah Tema Gelap/Terang"
          >
            <span>{darkMode ? "☀️ Terang" : "🌙 Gelap"}</span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-8 text-sm font-medium">
          <button
            onClick={() => switchView("landing")}
            className="hover:text-indigo-500 transition"
          >
            Beranda
          </button>
          <a href="#tentang" className="hover:text-indigo-500 transition">
            Tentang Proyek
          </a>
          <a href="#fitur" className="hover:text-indigo-500 transition">
            Fitur
          </a>
          <a href="#tim" className="hover:text-indigo-500 transition">
            Tim
          </a>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/logs"
            className={`text-xs font-semibold px-3 py-2 rounded-xl border transition ${
              darkMode
                ? "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
                : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            System Logs
          </Link>

          {currentUser ? (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => switchView("app")}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md transition"
              >
                Dashboard
              </button>
              <button
                onClick={handleLogout}
                className={`text-xs border px-3 py-2 rounded-xl font-semibold transition ${
                  darkMode
                    ? "border-slate-800 hover:bg-slate-900 text-slate-400"
                    : "border-slate-200 hover:bg-slate-100 text-slate-600"
                }`}
              >
                Keluar
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => switchView("login")}
                className={`text-xs font-bold px-4 py-2 rounded-xl transition ${
                  darkMode
                    ? "text-slate-300 hover:bg-slate-900"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                Masuk
              </button>
              <button
                onClick={() => switchView("register")}
                className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-md transition"
              >
                Daftar
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* VIEW 1: LANDING PAGE */}
      {view === "landing" && (
        <main className="overflow-hidden">
          <section className="relative px-6 pt-24 pb-32 max-w-5xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 text-xs font-semibold px-3.5 py-1.5 rounded-full mb-6">
              ✨ UTS Praktik POPL — Universitas Syiah Kuala
            </div>
            <h1 className="text-4xl sm:text-6xl font-black tracking-tight mb-6 leading-tight">
              Kelola Cashflow Keuangan Harian{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-500 to-cyan-500">
                Lebih Cerdas &amp; Profesional
              </span>
            </h1>
            <p
              className={`text-lg max-w-2xl mx-auto mb-10 leading-relaxed ${
                darkMode ? "text-slate-400" : "text-slate-600"
              }`}
            >
              Platform pencatatan keuangan modern berbasis web dengan arsitektur
              reaktif, kontainerisasi Docker, serta dukungan mode gelap &amp;
              terang instan.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button
                onClick={() => switchView(currentUser ? "app" : "register")}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-8 py-4 rounded-xl shadow-xl shadow-indigo-600/30 transition text-base"
              >
                Mulai Sekarang Gratis →
              </button>
              <a
                href="#tentang"
                className={`font-bold px-8 py-4 rounded-xl border transition text-base ${
                  darkMode
                    ? "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm"
                }`}
              >
                Pelajari Proyek
              </a>
            </div>
          </section>

          {/* SECTION TENTANG */}
          <section
            id="tentang"
            className={`py-24 px-6 border-t ${
              darkMode
                ? "bg-slate-900/40 border-slate-800/80"
                : "bg-slate-50 border-slate-200/60"
            }`}
          >
            <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
              <div>
                <span className="text-indigo-500 text-xs font-bold uppercase tracking-widest">
                  Arsitektur &amp; Sistem
                </span>
                <h2 className="text-3xl font-black mt-2 mb-4">
                  Fitur Lengkap Standar Industri
                </h2>
                <p
                  className={`text-sm leading-relaxed mb-4 ${
                    darkMode ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  FinanceLite dirancang memenuhi seluruh rubrik penilaian UTS
                  POPL, menerapkan pola interaksi reaktif, manajemen state yang
                  bersih, dan siap di-deploy via Docker.
                </p>
              </div>
              <div
                id="fitur"
                className={`p-6 rounded-2xl border shadow-xl space-y-4 ${
                  darkMode
                    ? "bg-slate-900 border-slate-800"
                    : "bg-white border-slate-200"
                }`}
              >
                <div
                  className={`p-4 rounded-xl border ${
                    darkMode
                      ? "bg-slate-950 border-slate-800"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <h4 className="font-bold text-sm">🌓 Dynamic Dark/Light Theme</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kenyamanan visual penuh dengan saklar tema instan.
                  </p>
                </div>
                <div
                  className={`p-4 rounded-xl border ${
                    darkMode
                      ? "bg-slate-950 border-slate-800"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <h4 className="font-bold text-sm">🐳 Docker Containerized (-UTS)</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dibungkus rapi dan siap dipublish ke Docker Hub.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION TIM */}
          <section
            id="tim"
            className={`py-20 px-6 border-t text-center ${
              darkMode
                ? "bg-slate-900/30 border-slate-800"
                : "bg-white border-slate-200"
            }`}
          >
            <h2 className="text-2xl font-bold mb-2">Tim Pengembang Kelompok 17</h2>
            <p className="text-sm text-slate-500 mb-6">
              Universitas Syiah Kuala — Fakultas MIPA
            </p>
            <div className="inline-flex flex-wrap justify-center gap-4">
              <span
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  darkMode
                    ? "bg-slate-900 border-slate-800 text-indigo-400"
                    : "bg-slate-100 border-slate-200 text-indigo-600"
                }`}
              >
                Muhammad Raseuki (2408107010093)
              </span>
              <span
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  darkMode
                    ? "bg-slate-900 border-slate-800 text-indigo-400"
                    : "bg-slate-100 border-slate-200 text-indigo-600"
                }`}
              >
                M Abid Rahmatillah Z (2408107010090)
              </span>
            </div>
          </section>
        </main>
      )}

      {/* VIEW 2: LOGIN */}
      {view === "login" && (
        <div className="max-w-md mx-auto py-20 px-4">
          <div
            className={`p-8 rounded-2xl border shadow-xl ${
              darkMode
                ? "bg-slate-900 border-slate-800"
                : "bg-white border-slate-200"
            }`}
          >
            <h2 className="text-2xl font-black mb-2 text-center">Masuk ke Akun</h2>
            <p className="text-xs text-slate-500 text-center mb-6">
              Kelola keuangan Anda dengan aman.
            </p>
            {authError && (
              <div className="mb-4 p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs">
                {authError}
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  placeholder="nama@email.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className={`w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? "bg-slate-950 border-slate-800 text-white"
                      : "bg-slate-50 border-slate-200 text-black"
                  }`}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  className={`w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? "bg-slate-950 border-slate-800 text-white"
                      : "bg-slate-50 border-slate-200 text-black"
                  }`}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold p-3 rounded-xl shadow-lg transition text-sm"
              >
                {authLoading ? "Memproses..." : "Masuk"}
              </button>
            </form>
            <p className="text-xs text-center mt-6 text-slate-500">
              Belum punya akun?{" "}
              <button
                onClick={() => switchView("register")}
                className="text-indigo-500 font-bold hover:underline"
              >
                Daftar
              </button>
            </p>
          </div>
        </div>
      )}

      {/* VIEW 3: REGISTER */}
      {view === "register" && (
        <div className="max-w-md mx-auto py-20 px-4">
          <div
            className={`p-8 rounded-2xl border shadow-xl ${
              darkMode
                ? "bg-slate-900 border-slate-800"
                : "bg-white border-slate-200"
            }`}
          >
            <h2 className="text-2xl font-black mb-2 text-center">
              Daftar Akun Baru
            </h2>
            <p className="text-xs text-slate-500 text-center mb-6">
              Mulai pencatatan finansial bersama FinanceLite.
            </p>
            {authError && (
              <div className="mb-4 p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs">
                {authError}
              </div>
            )}
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  placeholder="Muhammad Raseuki"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className={`w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? "bg-slate-950 border-slate-800 text-white"
                      : "bg-slate-50 border-slate-200 text-black"
                  }`}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  placeholder="nama@email.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className={`w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? "bg-slate-950 border-slate-800 text-white"
                      : "bg-slate-50 border-slate-200 text-black"
                  }`}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Password (min. 6 karakter)
                </label>
                <input
                  type="password"
                  placeholder="••••••••"
                  minLength={6}
                  value={passInput}
                  onChange={(e) => setPassInput(e.target.value)}
                  className={`w-full p-3 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                    darkMode
                      ? "bg-slate-950 border-slate-800 text-white"
                      : "bg-slate-50 border-slate-200 text-black"
                  }`}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold p-3 rounded-xl shadow-lg transition text-sm"
              >
                {authLoading ? "Mendaftarkan..." : "Daftar Sekarang"}
              </button>
            </form>
            <p className="text-xs text-center mt-6 text-slate-500">
              Sudah punya akun?{" "}
              <button
                onClick={() => switchView("login")}
                className="text-indigo-500 font-bold hover:underline"
              >
                Masuk
              </button>
            </p>
          </div>
        </div>
      )}

      {/* VIEW 4: DASHBOARD APLIKASI KEUANGAN */}
      {view === "app" && (
        <main className="max-w-4xl mx-auto py-10 px-4 sm:px-6 space-y-8">
          <div
            className={`p-6 rounded-2xl border flex flex-wrap justify-between items-center gap-4 ${
              darkMode
                ? "bg-slate-900 border-slate-800"
                : "bg-white border-slate-200 shadow-sm"
            }`}
          >
            <div>
              <h1 className="text-2xl font-black">
                Halo, {currentUser?.name || "Pengguna"} 👋
              </h1>
              <p className="text-xs text-slate-500">
                Dashboard Cashflow &amp; Manajemen Keuangan Pribadi
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportTransactionsToCsv}
                disabled={transactions.length === 0}
                className={`text-xs px-4 py-2 rounded-xl border font-semibold transition disabled:opacity-40 ${
                  darkMode
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                    : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                }`}
              >
                ⬇ Export CSV
              </button>
              <button
                onClick={() => switchView("landing")}
                className={`text-xs px-4 py-2 rounded-xl border font-semibold transition ${
                  darkMode
                    ? "border-slate-800 hover:bg-slate-800"
                    : "border-slate-200 hover:bg-slate-100"
                }`}
              >
                ← Beranda
              </button>
            </div>
          </div>

          {txError && (
            <div className="p-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-medium">
              {txError}
            </div>
          )}

          {/* Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div
              className={`p-6 rounded-2xl border ${
                darkMode
                  ? "bg-indigo-950/20 border-indigo-500/30"
                  : "bg-indigo-50 border-indigo-200 shadow-sm"
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
                Total Saldo Bersih
              </p>
              <p className="text-3xl font-black mt-2">
                Rp {balance.toLocaleString("id-ID")}
              </p>
            </div>
            <div
              className={`p-6 rounded-2xl border ${
                darkMode
                  ? "bg-emerald-950/20 border-emerald-500/30"
                  : "bg-emerald-50 border-emerald-200 shadow-sm"
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                Total Pemasukan
              </p>
              <p className="text-3xl font-black text-emerald-500 mt-2">
                + Rp {totalIncome.toLocaleString("id-ID")}
              </p>
            </div>
            <div
              className={`p-6 rounded-2xl border ${
                darkMode
                  ? "bg-rose-950/20 border-rose-500/30"
                  : "bg-rose-50 border-rose-200 shadow-sm"
              }`}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                Total Pengeluaran
              </p>
              <p className="text-3xl font-black text-rose-500 mt-2">
                - Rp {totalExpense.toLocaleString("id-ID")}
              </p>
            </div>
          </div>

          {/* Target Budget Bulanan per Kategori */}
          <section
            className={`p-6 rounded-2xl border ${
              darkMode
                ? "bg-slate-900 border-slate-800"
                : "bg-white border-slate-200 shadow-sm"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold">
                  🎯 Target Budget Bulanan per Kategori
                </h2>
                <p className="text-xs text-slate-500">
                  Pantau realisasi pengeluaran terhadap target anggaran tiap kategori
                </p>
              </div>
            </div>

            {budgetSummaries.length === 0 ? (
              <div
                className={`p-4 rounded-xl border border-dashed text-xs ${
                  darkMode
                    ? "bg-slate-950 border-slate-800 text-slate-400"
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                Belum ada target budget kategori. Pilih tipe{" "}
                <span className="font-semibold">Pengeluaran</span> dan isi kolom{" "}
                <span className="font-semibold">Target Budget</span> opsional saat
                menambahkan transaksi.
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
                      className={`p-4 rounded-xl border space-y-2 ${
                        darkMode
                          ? "bg-slate-950 border-slate-800"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">{item.category}</span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${badgeStyle}`}
                        >
                          {statusLabel} ({item.percentage.toFixed(0)}%)
                        </span>
                      </div>
                      <div
                        className={`w-full h-2.5 rounded-full overflow-hidden ${
                          darkMode ? "bg-slate-800" : "bg-slate-200"
                        }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${Math.min(item.percentage, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-slate-500">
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
          </section>

          {/* Form & History */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div
              className={`p-6 rounded-2xl border h-fit ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <h2 className="text-base font-bold mb-4">✍️ Input Transaksi</h2>
              <form onSubmit={addTransaction} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Keterangan
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Gaji, Makan"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={`w-full p-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                      darkMode
                        ? "bg-slate-950 border-slate-800 text-white"
                        : "bg-slate-50 border-slate-200 text-black"
                    }`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    placeholder="0"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`w-full p-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                      darkMode
                        ? "bg-slate-950 border-slate-800 text-white"
                        : "bg-slate-50 border-slate-200 text-black"
                    }`}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Tipe
                    </label>
                    <select
                      value={type}
                      onChange={(e) =>
                        setType(e.target.value as "income" | "expense")
                      }
                      className={`w-full p-2.5 rounded-xl border text-sm outline-none ${
                        darkMode
                          ? "bg-slate-950 border-slate-800 text-white"
                          : "bg-slate-50 border-slate-200 text-black"
                      }`}
                    >
                      <option value="income">Pemasukan</option>
                      <option value="expense">Pengeluaran</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Kategori
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-sm outline-none ${
                        darkMode
                          ? "bg-slate-950 border-slate-800 text-white"
                          : "bg-slate-50 border-slate-200 text-black"
                      }`}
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
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Target Budget Kategori (Rp, opsional)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      placeholder="Contoh: 1500000"
                      value={budgetLimit}
                      onChange={(e) => setBudgetLimit(e.target.value)}
                      className={`w-full p-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                        darkMode
                          ? "bg-slate-950 border-slate-800 text-white"
                          : "bg-slate-50 border-slate-200 text-black"
                      }`}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={txSubmitting}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold p-2.5 rounded-xl transition text-sm shadow-md"
                >
                  {txSubmitting ? "Menyimpan..." : "Simpan Transaksi"}
                </button>
              </form>
            </div>

            <div
              className={`p-6 rounded-2xl border flex flex-col justify-between lg:col-span-2 ${
                darkMode
                  ? "bg-slate-900 border-slate-800"
                  : "bg-white border-slate-200 shadow-sm"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold">📊 Riwayat Transaksi</h2>
                  {txLoading && (
                    <span className="text-xs text-slate-500">Memuat data...</span>
                  )}
                </div>
                {transactions.length === 0 ? (
                  <div
                    className={`text-center py-16 rounded-xl border border-dashed text-sm ${
                      darkMode
                        ? "bg-slate-950 border-slate-800 text-slate-500"
                        : "bg-slate-50 border-slate-200 text-slate-400"
                    }`}
                  >
                    {txLoading
                      ? "Mengambil transaksi dari database..."
                      : "Belum ada transaksi tercatat."}
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[350px] overflow-y-auto pr-1">
                    {transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className={`flex justify-between items-center p-3.5 rounded-xl border ${
                          darkMode
                            ? "bg-slate-950 border-slate-800"
                            : "bg-slate-50 border-slate-200"
                        }`}
                      >
                        <div>
                          <p className="font-bold text-sm">{tx.title}</p>
                          <div className="flex flex-wrap gap-2 mt-0.5">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                                darkMode
                                  ? "bg-slate-900 text-indigo-400"
                                  : "bg-indigo-100 text-indigo-700"
                              }`}
                            >
                              {tx.category}
                            </span>
                            <span className="text-xs text-slate-500">
                              {tx.date}
                            </span>
                            {typeof tx.budgetLimit === "number" &&
                              tx.budgetLimit > 0 && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 font-semibold">
                                  Budget: Rp{" "}
                                  {tx.budgetLimit.toLocaleString("id-ID")}
                                </span>
                              )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <p
                            className={`font-bold text-sm ${
                              tx.type === "income"
                                ? "text-emerald-500"
                                : "text-rose-500"
                            }`}
                          >
                            {tx.type === "income" ? "+" : "-"} Rp{" "}
                            {tx.amount.toLocaleString("id-ID")}
                          </p>
                          <button
                            onClick={() => void deleteTransaction(tx.id)}
                            className="bg-rose-500/10 text-rose-500 px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-rose-500 hover:text-white transition"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}

      {/* FOOTER */}
      <footer
        className={`border-t py-6 text-center text-xs text-slate-500 transition-colors duration-300 ${
          darkMode ? "border-slate-900 bg-slate-950" : "border-slate-200 bg-white"
        }`}
      >
        © 2026 FinanceLite • Proyek UTS POPL. Containerized with Docker.
      </footer>
    </div>
  );
}
