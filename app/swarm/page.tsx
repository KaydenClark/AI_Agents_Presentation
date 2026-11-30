import type { Metadata } from "next";
import Link from "next/link";
import WarehouseScene from "@/components/WarehouseScene";

export const metadata: Metadata = {
  title: "Swarm House · AI Agent Game",
};

export default function SwarmPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 bg-[#0A0A0A] px-4 py-8 text-[#F7F7F7]">
      <nav className="flex items-center justify-between">
        <Link
          href="/team"
          className="text-sm font-semibold text-[#1ABCBD] hover:underline"
        >
          Previous mode: Small Team
        </Link>
        <Link
          href="/"
          className="text-sm font-semibold text-[#1ABCBD] hover:underline"
        >
          Home
        </Link>
      </nav>

      <header>
        <p className="text-sm font-semibold uppercase tracking-widest text-[#1ABCBD]">
          Game mode 6
        </p>
        <h1 className="text-3xl font-bold tracking-tight">Swarm House</h1>
        <p className="mt-2 max-w-3xl text-zinc-300">
          You are the Executive. Ask the house to clean up, then follow the work:
          one Director scopes the goal, three room Dispatchers assign and check
          tasks, and six Implementors move the items. Each room is like a project
          in a shared workspace. Drop new work while the house is running, or
          trigger a jam in Presenter Mode to see when a decision comes back to you.
        </p>
      </header>

      <WarehouseScene />
    </main>
  );
}
