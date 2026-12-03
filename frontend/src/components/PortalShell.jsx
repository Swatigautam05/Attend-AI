import { useState } from "react";
import { Bell, LogOut, Menu, ScanFace, X } from "lucide-react";

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function PortalShell({
  user,
  navGroups = [],
  activeTab,
  onSelectTab,
  onLogout,
  notifications = [],
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);

  const handleSelect = (tabId) => {
    onSelectTab(tabId);
    setDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#060c1a] via-[#091328] to-[#050a16] text-white">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#060c1a]/85 backdrop-blur-md border-b border-slate-800/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 relative">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="w-11 h-11 rounded-full bg-blue-600 hover:bg-blue-500 transition flex items-center justify-center shadow-lg shadow-blue-600/30"
            >
              <Menu size={20} className="text-white" />
            </button>

            <button
              type="button"
              onClick={() => setBellOpen((prev) => !prev)}
              aria-label="Notifications"
              className="relative w-11 h-11 rounded-full bg-blue-600/90 hover:bg-blue-500 transition flex items-center justify-center shadow-lg shadow-blue-600/20"
            >
              <Bell size={18} className="text-white" />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-[#060c1a]" />
              )}
            </button>

            {bellOpen && (
              <div className="absolute left-0 top-14 w-72 rounded-2xl bg-[#0a1326] border border-blue-500/30 shadow-2xl p-4 space-y-2 z-40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={() => setBellOpen(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    You&apos;re all caught up.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {notifications.map((note, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          note.onClick?.();
                          setBellOpen(false);
                        }}
                        className={`w-full text-left text-xs rounded-xl p-2.5 border transition ${
                          note.type === "danger"
                            ? "bg-red-500/15 border-red-500/40 text-red-200 hover:bg-red-500/25"
                            : "bg-slate-900 border-slate-800 text-slate-200 hover:border-blue-500/50"
                        }`}
                      >
                        {note.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm font-semibold tracking-wider text-slate-200">
              ATTEND<span className="text-blue-400">AI</span>
            </span>
            <div className="w-10 h-10 rounded-full bg-blue-600/20 border-2 border-blue-500 flex items-center justify-center overflow-hidden">
              {user?.profilePic ? (
                <img
                  src={user.profilePic}
                  alt={user?.name || "User"}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ScanFace size={20} className="text-blue-400" />
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Slide-out Drawer (visible only when clicking the three lines) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />

          <aside className="relative z-10 w-80 max-w-[88vw] h-full bg-[#060b18] border-r border-blue-500/30 p-5 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="w-11 h-11 rounded-full bg-blue-600 hover:bg-blue-500 transition flex items-center justify-center shadow-lg shadow-blue-600/30"
              >
                <X size={20} className="text-white" />
              </button>

              {/* Welcome Card */}
              <div className="rounded-2xl bg-[#0a1326] border border-blue-500/25 p-4 flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-slate-800 border border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                  {user?.profilePic ? (
                    <img
                      src={user.profilePic}
                      alt={user?.name || "Profile"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-lg font-bold text-white">
                      {getInitials(user?.name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-widest text-teal-400 uppercase">
                    Welcome
                  </p>
                  <p className="text-sm font-bold uppercase truncate">
                    {user?.name}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {user?.email}
                  </p>
                  <p className="text-[11px] italic text-slate-400 mt-0.5 capitalize">
                    Role: {user?.role}
                  </p>
                </div>
              </div>

              {/* Navigation Groups */}
              <nav className="space-y-5">
                {navGroups.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <p className="text-[11px] font-semibold tracking-widest text-slate-400 uppercase px-1">
                      {group.label}
                    </p>
                    <div className="space-y-2">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelect(item.id)}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                              isActive
                                ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30 ring-1 ring-blue-300/40"
                                : "bg-blue-600/80 hover:bg-blue-600 text-white/95"
                            }`}
                          >
                            <span className="w-7 h-7 rounded-lg bg-slate-950/35 flex items-center justify-center shrink-0">
                              <Icon size={15} />
                            </span>
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </nav>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-blue-600/80 hover:bg-red-600/90 border border-blue-400/25 text-sm font-semibold transition"
            >
              <span className="w-7 h-7 rounded-lg bg-red-500 flex items-center justify-center">
                <LogOut size={15} className="text-white" />
              </span>
              <span>Logout</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {children}
      </main>
    </div>
  );
}
