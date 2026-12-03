// ═══════════════════════════════════════════════════════════════════════
// DashboardShell — MERIDIAN app shell (frontend-rebuild)
//
// The app's interaction model, rebuilt:
//   • Desktop (xl+): floating collapsible sidebar (unchanged behaviors:
//     ⌘B toggle, persisted, tooltips, premium/admin gating, AccountSheet).
//   • Desktop + mobile: ⌘K / Ctrl-K COMMAND PALETTE for instant navigation.
//   • Mobile: compact glass header + NATIVE-APP BOTTOM TAB BAR
//     (Home · Tutor · Exams · Squads · More-sheet) with safe-area insets,
//     replacing the "squeezed desktop page" feel. The full drawer remains
//     reachable via the More sheet and the learnyx:open-nav event channel.
//
// PRESERVED VERBATIM BEHAVIORS: immersive mode contract (Tutor), keyboard
// viewport publishing, single subscriptions.touch heartbeat per load,
// NotificationBell event-isolation, MusicPlayer, InstallPrompt on
// /dashboard only, footer developer credit, prefetchRoute on intent,
// ⌘B sidebar collapse, Escape/backdrop/scroll-lock on overlays.
// ═══════════════════════════════════════════════════════════════════════

import { api } from "@/convex/_generated/api";
import { useAppBootstrap } from "@/components/AppBootstrap";
import { useMutation, useQuery } from "convex/react";
import {
  Award,
  BookOpen,
  Brain,
  CalendarDays,
  ClipboardCheck,
  Crown,
  FileText,
  GraduationCap,
  ListChecks,
  LogOut,
  Menu,
  Map,
  MessageSquareText,
  NotebookPen,
  FlaskConical,
  Bell,
  Settings,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
  X,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Command as CommandIcon,
  Moon,
  Sun,
  Home,
  MoreHorizontal,
  Search,
} from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { AccountSheet } from "@/components/AccountSheet";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router";
import { prefetchRoute } from "@/lib/navigation";
import { localDateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useKeyboardViewport } from "@/hooks/useKeyboardViewport";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { MusicPlayer } from "@/components/music-player";
import { InstallPrompt } from "@/components/InstallPrompt";
import { AnimatePresence, motion } from "framer-motion";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import logo from "@/assets/learnyx-logo.svg";

const SIDEBAR_KEY = "nexus-sidebar-collapsed";
const COLLAPSED_W = "4.5rem";
const EXPANDED_W = "15rem";

/**
 * DashboardShell props.
 * `immersive` — full-viewport app mode (used by the Tutor study room):
 * the outer page never scrolls, the footer + bottom tabs are hidden, and
 * the page content area becomes a fixed-height flex region the child can
 * fill exactly. Other pages keep the classic scrolling shell + tab bar.
 */
export function DashboardShell({
  children,
  immersive = false,
}: {
  children: ReactNode;
  immersive?: boolean;
}) {
  const { user, signOut } = useAuth();
  // MOBILE 3.0 — one global owner of the virtual-keyboard dimension. Publishes
  // --kb-h + kb-open so the Tutor composer and Vibe Player dock above the
  // keyboard in lockstep instead of colliding.
  useKeyboardViewport();
  // Shared admin-check subscription (AppBootstrap) — one for the whole app.
  const { adminInfo: isAdmin } = useAppBootstrap();
  const subscription = useQuery(api.subscriptions.getSubscriptionStatus);
  const touch = useMutation(api.subscriptions.touch);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  // i18n — `t` for translating nav labels. Namespaced under "dashboard"
  // (which contains nav.* keys). Falls back to "common" for missing keys.
  const { t } = useTranslation(["dashboard", "common"]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === "true"; } catch { return false; }
  });

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c;
      try { localStorage.setItem(SIDEBAR_KEY, String(next)); } catch {}
      return next;
    });
  }, []);

  useEffect(() => { setMobileOpen(false); setMoreOpen(false); }, [location.pathname]);

  // ── Command palette (⌘K / Ctrl-K) ────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);

  // MOBILE 3.0 — the Tutor study room replaces the shell's mobile header with
  // its own compact app header, so it asks for the global navigation drawer
  // through this tiny event channel instead of prop-drilling shell state.
  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener("learnyx:open-nav", open);
    return () => window.removeEventListener("learnyx:open-nav", open);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [mobileOpen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "b") { e.preventDefault(); toggleCollapsed(); }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [toggleCollapsed]);

  useEffect(() => {
    const locked = mobileOpen || moreOpen;
    document.body.style.overflow = locked ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen, moreOpen]);

  const touchedRef = useRef(false);
  useEffect(() => {
    if (touchedRef.current) return;
    touchedRef.current = true;
    void touch({ localDate: localDateKey() }).catch(() => {});
  }, [touch]);

  const handleSignOut = async () => {
    setPaletteOpen(false);
    setMobileOpen(false);
    setMoreOpen(false);
    await signOut();
    navigate("/");
  };

  const navItems: {
    to: string;
    label: string;
    icon: typeof Crown;
    premiumActive?: boolean;
  }[] = [
    { to: "/dashboard", label: t("dashboard:nav.home", { defaultValue: "Home" }), icon: Home },
    { to: "/library", label: t("dashboard:nav.library", { defaultValue: "Library" }), icon: BookOpen },
    { to: "/tutor", label: t("dashboard:nav.tutor", { defaultValue: "Tutor" }), icon: MessageSquareText },
    { to: "/todos", label: t("dashboard:nav.todos", { defaultValue: "Todos" }), icon: ListChecks },
    { to: "/focus", label: t("dashboard:nav.focus", { defaultValue: "Focus" }), icon: Timer },
    { to: "/plans", label: t("dashboard:nav.plans", { defaultValue: "Plans" }), icon: Map },
    { to: "/mock-exam", label: t("dashboard:nav.mockExam", { defaultValue: "Mock Exam" }), icon: GraduationCap, premiumActive: true },
    { to: "/exam-prep", label: t("dashboard:nav.examPrep", { defaultValue: "Exam Prep" }), icon: ClipboardCheck },
    { to: "/aptitude-hub", label: t("dashboard:nav.aptitude", { defaultValue: "Aptitude Hub" }), icon: Brain },
    { to: "/journey", label: t("dashboard:nav.journey", { defaultValue: "Journey" }), icon: TrendingUp },
    { to: "/calendar", label: t("dashboard:nav.calendar", { defaultValue: "Calendar" }), icon: CalendarDays },
    { to: "/notes", label: t("dashboard:nav.notes", { defaultValue: "Notes" }), icon: NotebookPen },
    { to: "/mistakes", label: t("dashboard:nav.mistakes", { defaultValue: "Mistake Lab" }), icon: FlaskConical },
    { to: "/flashcards", label: t("dashboard:nav.flashcards", { defaultValue: "Flashcards" }), icon: Layers },
    { to: "/study-cards", label: t("dashboard:nav.studyCards", { defaultValue: "Study Cards" }), icon: FileText },
    { to: "/achievements", label: t("dashboard:nav.achievements", { defaultValue: "Achievements" }), icon: Award },
    { to: "/groups", label: t("dashboard:nav.groups", { defaultValue: "Groups" }), icon: Users },
    { to: "/notifications", label: t("dashboard:nav.notifications", { defaultValue: "Notifications" }), icon: Bell },
    { to: "/settings", label: t("dashboard:nav.settings", { defaultValue: "Settings" }), icon: Settings },
    {
      to: "/upgrade",
      label:
        subscription?.status === "trial"
          ? `${t("dashboard:nav.upgrade", { defaultValue: "Premium" })} · ${subscription.trialDaysRemaining}d trial`
          : subscription?.needsUpgrade
            ? `${t("dashboard:nav.upgrade", { defaultValue: "Premium" })} · upgrade`
            : t("dashboard:nav.upgrade", { defaultValue: "Premium" }),
      icon: Crown,
      premiumActive: Boolean(subscription?.premiumAccess),
    },
    ...(isAdmin?.isAdmin ? [{ to: "/admin", label: t("dashboard:nav.admin", { defaultValue: "Admin" }), icon: ShieldCheck }] : []),
  ];

  const initials = (user?.name || user?.email || "N")
    .split(/[\s@]/).filter(Boolean).slice(0, 2)
    .map((part) => part[0]?.toUpperCase()).join("");

  const renderDesktopNavLink = (item: typeof navItems[number]) => {
    const active = location.pathname === item.to;
    const link = (
      <Link
        to={item.to}
        aria-current={active ? "page" : undefined}
        onPointerEnter={() => prefetchRoute(item.to)}
        onFocus={() => prefetchRoute(item.to)}
        onTouchStart={() => prefetchRoute(item.to)}
        className={cn(
          "sidebar-nav-item interactive-press group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all",
          active
            ? "student-nav-active bg-amber-400/10 text-amber-300 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.12)]"
            : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
          collapsed && "justify-center px-0",
        )}
      >
        <span className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-all",
          active ? "bg-amber-400/15" : "bg-white/[0.035]",
        )}>
          <item.icon className="size-4" />
        </span>
        <span className={cn(
          "sidebar-label truncate transition-all duration-300",
          collapsed ? "pointer-events-none absolute w-0 opacity-0" : "opacity-100",
        )}>
          {item.label}
        </span>
        {item.premiumActive && (
          <span className={cn(
            "size-1.5 shrink-0 rounded-full bg-premium shadow-[0_0_8px_1px_var(--premium)] transition-all duration-300",
            collapsed ? "absolute right-1" : "ml-auto",
          )} />
        )}
      </Link>
    );
    if (collapsed) {
      return (
        <Tooltip key={item.to} delayDuration={0}>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={12} className="sidebar-tooltip">
            {item.label}
          </TooltipContent>
        </Tooltip>
      );
    }
    return <div key={item.to}>{link}</div>;
  };

  const renderMobileNavLink = (item: typeof navItems[number]) => {
    const active = location.pathname === item.to;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => { setMobileOpen(false); setMoreOpen(false); }}
        onTouchStart={() => prefetchRoute(item.to)}
        aria-current={active ? "page" : undefined}
        className={cn(
          "interactive-press flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold",
          active
            ? "student-nav-active bg-amber-400/10 text-amber-300"
            : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
        )}
      >
        <item.icon className="size-4" />
        {item.label}
      </Link>
    );
  };

  // ── Mobile bottom tabs — the native-app interaction model ────────────
  const tabs: { to: string; label: string; icon: typeof Home; exact?: boolean }[] = [
    { to: "/dashboard", label: t("dashboard:nav.home", { defaultValue: "Home" }), icon: Home, exact: true },
    { to: "/library", label: t("dashboard:nav.library", { defaultValue: "Library" }), icon: BookOpen },
    { to: "/tutor", label: t("dashboard:nav.tutor", { defaultValue: "Tutor" }), icon: MessageSquareText },
    { to: "/exam-prep", label: t("dashboard:nav.examPrep", { defaultValue: "Exams" }), icon: ClipboardCheck },
    { to: "/groups", label: t("dashboard:nav.groups", { defaultValue: "Squads" }), icon: Users },
  ];

  return (
    <div
      className={cn(
        "student-app-shell relative mx-auto flex min-h-[100dvh] min-w-0 w-full max-w-[1600px] items-start gap-4 overflow-x-clip px-4 py-4 sm:px-6 sm:py-6 lg:px-8",
        immersive && "h-[100dvh] overflow-hidden",
        // MOBILE 3.0 — immersive pages own every pixel of phone viewport:
        // zero outer padding on phones (the page paints its own safe areas),
        // a whisper of padding on tablets, and the EXACT legacy paddings
        // from lg up so the desktop study room is pixel-identical.
        immersive && "p-0 sm:p-3 lg:px-8 lg:py-6",
      )}
    >

      {/* Desktop sidebar wrapper — toggle button lives here so it's not clipped */}
      <div className="relative hidden shrink-0 xl:block sticky top-4 lg:top-6 h-[calc(100dvh-2rem)] lg:h-[calc(100dvh-3rem)]">
        <motion.aside
          animate={{ width: collapsed ? COLLAPSED_W : EXPANDED_W }}
          transition={{ type: "spring", stiffness: 400, damping: 34, mass: 0.8 }}
          className="student-sidebar sidebar-collapsible h-full min-h-0 hidden flex-col rounded-2xl p-3 xl:flex"
        >
          {/* Logo + brand + notification bell.
              ⚠ EVENT-ISOLATION FIX (do not nest the bell inside the Link):
              Radix portals dropdown content to <body>, but React synthetic
              events still bubble through the REACT tree — so any click inside
              the notifications panel (rows, tabs, "Clear read", "View all")
              used to bubble up into this <Link to="/"> and yank the student
              to the landing page. The bell is now a SIBLING of the Link, so
              panel clicks can never reach a navigation handler again. */}
          <div
            className={cn(
              "student-brand-lockup relative flex items-center gap-0.5 rounded-2xl border border-white/10 p-1 transition-all hover:border-primary/35 hover:bg-primary/[0.05]",
              collapsed && "border-transparent p-0 hover:bg-transparent",
            )}
          >
            <Link
              to="/"
              className={cn(
                "group flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-primary/[0.06] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/40",
                collapsed && "justify-center px-0 py-0 hover:bg-white/5",
              )}
            >
              <span className="relative shrink-0">
                <img src={logo} alt="Learnyx Academy ET 🇪🇹 logo" className="size-10 rounded-xl transition-transform group-hover:scale-105" />
                <span className="absolute -right-1 -top-1 size-2 rounded-full bg-[#f5c542] shadow-[0_0_10px_#f5c542]" />
              </span>
              <div className={cn(
                "sidebar-label min-w-0 leading-tight transition-all duration-300",
                collapsed ? "pointer-events-none absolute w-0 opacity-0" : "opacity-100",
              )}>
                <p className="text-sm font-extrabold tracking-tight">Learnyx Academy ET 🇪🇹</p>
                <p className="text-[10px] text-muted-foreground">Exam prep & library</p>
              </div>
            </Link>
            {!collapsed && (
              <div className="shrink-0">
                <NotificationBell />
              </div>
            )}
          </div>

          {collapsed && (
            <div className="mt-1 flex justify-center">
              <NotificationBell />
            </div>
          )}

          <div className={cn("mx-3 my-2 h-px bg-white/[0.06] transition-all duration-300", collapsed && "mx-1.5")} />

          {/* Command palette trigger — desktop quick-nav */}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={cn(
              "interactive-press mb-1 flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground transition-all hover:border-amber-400/30 hover:text-foreground",
              collapsed && "justify-center px-0",
            )}
            aria-label="Open command palette (Ctrl+K)"
          >
            <Search className="size-3.5 shrink-0" />
            {!collapsed && (
              <>
                <span className="truncate">{t("dashboard:nav.search", { defaultValue: "Quick find…" })}</span>
                <kbd className="ml-auto hidden rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] font-bold text-muted-foreground sm:inline">
                  ⌘K
                </kbd>
              </>
            )}
          </button>

          {/* Main navigation */}
          <nav
            aria-label="Student navigation"
            data-scroll-contain
            className={cn(
              "student-sidebar-nav min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-1 transition-all duration-300",
              collapsed && "items-center gap-1 pr-0",
            )}
          >
            {navItems.filter((i) => i.to !== "/upgrade" && i.to !== "/admin").map(renderDesktopNavLink)}
          </nav>

          {/* Bottom section */}
          <div className="student-sidebar-footer shrink-0 flex flex-col gap-1.5 pt-2">
            <div className={cn("mx-3 h-px bg-white/[0.06] transition-all duration-300", collapsed && "mx-1.5")} />

            {/* Premium */}
            {(() => {
              const premium = navItems.find((i) => i.to === "/upgrade");
              if (!premium) return null;
              const active = location.pathname === premium.to;
              const link = (
                <Link to={premium.to} className={cn(
                  "student-premium-link sidebar-nav-item interactive-press group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-all",
                  premium.premiumActive ? "bg-premium/10 text-premium" : active ? "bg-amber-400/10 text-amber-300" : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}>
                  <premium.icon className="size-4 shrink-0" />
                  <span className={cn("sidebar-label truncate transition-all duration-300", collapsed ? "pointer-events-none absolute w-0 opacity-0" : "opacity-100")}>{premium.label}</span>
                  {premium.premiumActive && <span className={cn("size-1.5 shrink-0 rounded-full bg-premium shadow-[0_0_8px_1px_var(--premium)] transition-all duration-300", collapsed ? "absolute right-1" : "ml-auto")} />}
                </Link>
              );
              if (collapsed) return (
                <Tooltip key="premium" delayDuration={0}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12} className="sidebar-tooltip">{premium.label}</TooltipContent>
                </Tooltip>
              );
              return <div key="premium">{link}</div>;
            })()}

            {/* Admin */}
            {isAdmin?.isAdmin && (() => {
              const link = (
                <Link to="/admin" className={cn(
                  "student-admin-link sidebar-nav-item interactive-press group relative flex items-center gap-2.5 rounded-xl border border-primary/15 px-3 py-2 text-sm font-semibold transition-all",
                  location.pathname === "/admin" ? "bg-amber-400/10 text-amber-300" : "text-amber-300/70 hover:bg-amber-400/5 hover:text-amber-300",
                  collapsed && "justify-center border-transparent px-0",
                )}>
                  <ShieldCheck className="size-4 shrink-0" />
                  <span className={cn("sidebar-label truncate transition-all duration-300", collapsed ? "pointer-events-none absolute w-0 opacity-0" : "opacity-100")}>Admin</span>
                </Link>
              );
              if (collapsed) return (
                <Tooltip key="admin" delayDuration={0}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12} className="sidebar-tooltip">Admin</TooltipContent>
                </Tooltip>
              );
              return <div key="admin">{link}</div>;
            })()}

            {/* Profile card — opens the AccountSheet (slide-up menu with
                Settings, Help, Appearance, Language, Log out). */}
            <AccountSheet initials={initials}>
              <button
                type="button"
                className={cn(
                  "student-profile-card glass-soft relative flex w-full items-center gap-2.5 rounded-2xl border border-white/10 p-2.5 text-left transition-all duration-300 hover:border-amber-400/40 hover:bg-amber-400/[0.04]",
                  collapsed && "justify-center p-2",
                )}
                aria-label="Open account menu"
              >
                <Avatar className="size-9 cursor-pointer">
                  <AvatarFallback className="bg-gradient-to-br from-amber-400/25 to-amber-400/5 text-xs font-bold text-amber-300">
                    {initials || "N"}
                  </AvatarFallback>
                </Avatar>
                <div className={cn(
                  "sidebar-label flex min-w-0 flex-1 leading-tight transition-all duration-300",
                  collapsed ? "pointer-events-none absolute w-0 opacity-0" : "opacity-100",
                )}>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-xs font-semibold">{user?.name || "Guest"}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{user?.email || "Anonymous session"}</p>
                  </div>
                </div>
              </button>
            </AccountSheet>
          </div>
        </motion.aside>

        {/* Toggle button — outside aside so overflow never clips it */}
        <button
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "sidebar-toggle-btn group absolute -right-3.5 top-8 z-50 flex size-7 items-center justify-center rounded-full border transition-all duration-300",
            "border-white/10 bg-background/90 backdrop-blur-md shadow-lg",
            "hover:border-amber-400/40 hover:bg-amber-400/10 hover:shadow-[0_0_18px_-4px_rgb(251,191,36,0.7)]",
            "active:scale-90",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-3.5 text-muted-foreground transition-colors group-hover:text-amber-300" />
          ) : (
            <PanelLeftClose className="size-3.5 text-muted-foreground transition-colors group-hover:text-amber-300" />
          )}
        </button>

        {/* Edge glow line */}
        <div className={cn(
          "sidebar-edge-glow pointer-events-none absolute -right-px top-0 bottom-0 w-px transition-opacity duration-500",
          collapsed ? "opacity-0" : "opacity-100",
        )} />
      </div>

      {/* Main content area */}
      <div className={cn(
        "student-app-main flex min-w-0 flex-1 flex-col gap-4 self-stretch",
        immersive && "min-h-0",
      )}>
        {/* MOBILE 3.0 — the immersive Tutor room renders its own single-row
            app header (identity + context chip + primary actions), so the
            shell's generic mobile header would only duplicate chrome and
            fragment the top of the screen. Non-immersive pages keep it. */}
        {!immersive && (
        <header className="student-mobile-header glass-panel relative z-30 flex items-center justify-between rounded-2xl px-4 py-2.5 xl:hidden">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="Learnyx Academy ET 🇪🇹 logo" className="size-8 rounded-lg" />
            <span className="text-sm font-extrabold tracking-tight">Learnyx Academy ET 🇪🇹</span>
          </Link>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setPaletteOpen(true)}
              aria-label="Search (Ctrl+K)"
              className="size-10 min-h-10 min-w-10 text-muted-foreground"
            >
              <Search className="size-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => setMobileOpen((o) => !o)} aria-expanded={mobileOpen} aria-label={mobileOpen ? "Close navigation" : "Open navigation"} className="size-10 min-h-10 min-w-10 text-muted-foreground">
              {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </Button>
          </div>
        </header>
        )}

        <main
          className={cn(
            "student-page-frame min-w-0 flex-1",
            immersive ? "min-h-0" : "pb-24 sm:pb-6 xl:pb-0",
          )}
          data-page={location.pathname.replace(/^\//, "").split("/")[0] || "dashboard"}
        >
          {children}
        </main>

        {!immersive && (
          <footer className="mt-auto hidden pb-3 pt-2 xl:block">
            <div className="footer-gradient-line mx-auto max-w-xs rounded-full" />
            <div className="footer-dots relative flex flex-col items-center gap-1.5 pt-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground/40">Developed by</span>
                <span className="footer-dev-glow">
                  <span className="text-gradient footer-shimmer inline-block text-xs font-extrabold tracking-[0.06em]">Joseph James</span>
                </span>
              </div>
              <p className="type-caption text-muted-foreground/30">&copy; 2026 Learnyx Academy ET 🇪🇹</p>
            </div>
          </footer>
        )}
      </div>

      {/* ── Mobile bottom tab bar — native-app navigation ───────────────
          Thumb-first, 44px+ targets, safe-area aware. Hidden in immersive
          mode (the Tutor room owns the viewport; its composer + the
          learnyx:open-nav drawer cover navigation there). */}
      {!immersive && createPortal(
        <nav
          aria-label="Primary"
          className="fixed inset-x-0 bottom-0 z-[9020] xl:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="mx-2 mb-2 flex items-stretch justify-around gap-0.5 rounded-2xl border border-white/10 bg-background/85 px-1.5 py-1.5 shadow-[0_8px_40px_-12px_rgb(0_0_0/0.5)] backdrop-blur-2xl">
            {tabs.map((tab) => {
              const active = tab.exact
                ? location.pathname === tab.to
                : location.pathname.startsWith(tab.to) ||
                  (tab.to === "/library" && location.pathname === "/library");
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  onTouchStart={() => prefetchRoute(tab.to)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "interactive-press relative flex min-h-[3.25rem] min-w-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1",
                    active ? "text-amber-300" : "text-muted-foreground",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="tab-pill"
                      className="absolute inset-0 rounded-xl bg-amber-400/10 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.15)]"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <tab.icon className="relative size-5" aria-hidden />
                  <span className="relative text-[10px] font-bold tracking-wide">{tab.label}</span>
                </Link>
              );
            })}
            {/* More — opens the bottom sheet with the full nav */}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-label="More pages"
              className={cn(
                "interactive-press relative flex min-h-[3.25rem] min-w-[3.25rem] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1",
                moreOpen ? "text-amber-300" : "text-muted-foreground",
              )}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              <span className="text-[10px] font-bold tracking-wide">More</span>
            </button>
          </div>
        </nav>,
        document.body,
      )}

      {/* More — bottom sheet (native-app style, slides from the bottom) */}
      {createPortal(
        <AnimatePresence>
          {moreOpen && (
            <>
              <motion.div
                key="more-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[9988] bg-black/60 backdrop-blur-sm xl:hidden"
                onClick={() => setMoreOpen(false)}
                aria-hidden="true"
              />
              <motion.div
                key="more-sheet"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 38 }}
                className="fixed inset-x-0 bottom-0 z-[9989] max-h-[80dvh] overflow-y-auto rounded-t-3xl border-t border-white/10 bg-background/[0.98] pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2 shadow-2xl backdrop-blur-xl xl:hidden"
                data-scroll-contain
                role="dialog"
                aria-label="All pages"
              >
                <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/20" aria-hidden />
                <div className="flex items-center justify-between px-5 pb-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                    {t("dashboard:nav.allPages", { defaultValue: "All pages" })}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    aria-label="Close"
                    className="interactive-press inline-flex size-8 items-center justify-center rounded-full border border-white/10 text-muted-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <nav aria-label="All navigation" className="grid gap-1 px-3 pb-2">
                  {navItems.map(renderMobileNavLink)}
                  <div className="my-1 h-px bg-white/[0.06]" />
                  <button
                    type="button"
                    onClick={() => { setMoreOpen(false); toggleTheme(); }}
                    className="interactive-press flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  >
                    {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </button>
                  <Button variant="ghost" onClick={() => { void handleSignOut(); }} className="justify-start gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground">
                    <LogOut className="size-4" /> Sign out
                  </Button>
                </nav>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* Desktop navigation drawer (kept for the learnyx:open-nav channel
          + hamburger parity; xl:hidden so desktop uses the sidebar) */}
      {createPortal(
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div key="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-sm xl:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />
              {/* MOBILE 3.0 — when the immersive Tutor room opens this drawer
                  it has no shell header above it, so the panel drops from the
                  very top instead of the legacy 4.5rem offset. */}
              <motion.div key="drawer" initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }} className={cn(
                "fixed inset-x-3 z-[9999] max-h-[70vh] overflow-y-auto rounded-2xl border border-white/10 bg-background/[0.97] p-2 shadow-2xl backdrop-blur-xl xl:hidden",
                immersive ? "top-3" : "top-[4.5rem]",
              )} data-scroll-contain role="dialog" aria-label="Navigation menu">
                <nav aria-label="Mobile navigation" className="grid gap-1">
                  {navItems.map(renderMobileNavLink)}
                  <div className="my-1 h-px bg-white/[0.06]" />
                  <Button variant="ghost" onClick={() => { setMobileOpen(false); void handleSignOut(); }} className="justify-start gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground">
                    <LogOut className="size-4" /> Sign out
                  </Button>
                </nav>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* ── Command palette (⌘K / Ctrl-K) ──────────────────────────── */}
      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <CommandInput placeholder={t("dashboard:nav.search", { defaultValue: "Search pages and actions…" })} />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Navigate">
            {navItems.map((item) => (
              <CommandItem
                key={item.to}
                value={`${item.label} ${item.to}`}
                onSelect={() => {
                  setPaletteOpen(false);
                  prefetchRoute(item.to);
                  navigate(item.to);
                }}
              >
                <item.icon className="size-4 text-muted-foreground" />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Actions">
            <CommandItem
              value="toggle theme appearance dark light"
              onSelect={() => { toggleTheme(); setPaletteOpen(false); }}
            >
              {theme === "dark" ? <Sun className="size-4 text-muted-foreground" /> : <Moon className="size-4 text-muted-foreground" />}
              {theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            </CommandItem>
            <CommandItem
              value="sign out logout"
              onSelect={() => { void handleSignOut(); }}
            >
              <LogOut className="size-4 text-muted-foreground" />
              Sign out
            </CommandItem>
          </CommandGroup>
          <div className="border-t border-border/60 px-3 py-2 text-[10px] text-muted-foreground/60">
            <CommandIcon className="mr-1 inline size-3" aria-hidden />
            Learnyx Command Palette — every page is one keystroke away.
          </div>
        </CommandList>
      </CommandDialog>

      <MusicPlayer />

      {/* Install prompt — appears ONCE for new users, and ONLY on the
          dashboard itself (the component's documented scope: "first
          dashboard visit"). Mounting it on every shell page put a fullscreen
          z-100 modal over the Exam Prep hub's Practice / Exam mode buttons
          4s after load — the backdrop swallowed every click and the CTAs
          felt dead. Captures beforeinstallprompt for native PWA install;
          falls back to platform-specific manual instructions. Persists
          dismissal in localStorage. Hidden in standalone mode. */}
      {location.pathname === "/dashboard" && <InstallPrompt />}
    </div>
  );
}
