"use client";

import { useEffect, useState } from "react";

type NotificationItem = {
  id: number;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
};

export default function NotificationsPanel() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active) setItems(data.notifications || []);
      } catch {
        // Ignore transient errors
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const unread = items.filter((n) => !n.read).length;

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
      >
        <span>Alerts</span>
        {unread > 0 && (
          <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <p className="text-sm font-bold text-slate-900">Notifications</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No notifications yet. High-match discoveries will appear here.
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl p-3 text-xs ${
                    item.read
                      ? "bg-slate-50 text-slate-600"
                      : "border border-blue-100 bg-blue-50/60 text-slate-800"
                  }`}
                >
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-0.5 text-slate-500">{item.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
