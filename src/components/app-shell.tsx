import { useState, type ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  BarChart3,
  ClipboardCheck,
  Contact,
  Truck,
  Wallet,
  Boxes,
  Building2,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill as PillIcon,
  ReceiptText,
  ShoppingCart,
  UserCog,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { lovable } from "@/integrations/lovable-client";
import type { Me } from "@/lib/me.functions";
import { ROLE_LABELS, canManageStock, isAdmin, topRole } from "@/lib/types";

// access: who sees the entry. The pages and the database enforce the same rules themselves.
const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, access: "all" },
  { to: "/pos", label: "Sell", icon: ShoppingCart, access: "all" },
  { to: "/sales", label: "Sales & Receipts", icon: ReceiptText, access: "all" },
  { to: "/customers", label: "Customers", icon: Contact, access: "all" },
  { to: "/products", label: "Products", icon: PillIcon, access: "all" },
  { to: "/inventory", label: "Inventory", icon: Boxes, access: "all" },
  { to: "/suppliers", label: "Suppliers", icon: Truck, access: "manage" },
  { to: "/expenses", label: "Expenses", icon: Wallet, access: "manage" },
  { to: "/closing", label: "Daily closing", icon: ClipboardCheck, access: "manage" },
  { to: "/reports", label: "Reports", icon: BarChart3, access: "admin" },
  { to: "/branches", label: "Branches", icon: Building2, access: "admin" },
  { to: "/staff", label: "Staff", icon: Users, access: "admin" },
] as const;

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img src="/logo-192.png" alt="" width={44} height={44} className="size-11 shrink-0 rounded-full bg-primary-foreground" />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-extrabold tracking-wide">U.A.S RAHAMAH</p>
        <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-sidebar-primary">Pharmaceuticals</p>
      </div>
    </div>
  );
}

export function UserControls({ me }: { me: Me }) {
  const router = useRouter();
  const { data: session } = lovable.auth.useSession();
  const role = topRole(me.roles);
  const image = session?.user.image;
  const label = me.name ?? me.email ?? "Staff";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        {image ? (
          <img src={image} alt="" className="size-9 shrink-0 rounded-full object-cover" />
        ) : (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-sm font-bold uppercase">
            {label.slice(0, 1)}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{label}</p>
          <p className="truncate text-xs text-sidebar-foreground/70">{role ? ROLE_LABELS[role] : "No access yet"}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={() => {
            const { error } = lovable.auth.openAccount({ locale: "en" });
            if (error) toast.error(error.message || "The account page could not be opened.");
          }}
        >
          <UserCog aria-hidden /> Account
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={() => {
            void lovable.auth.signOut({ callbackURL: "/" }).then(({ error }) => {
              if (error) toast.error(error.message || "Sign out did not complete.");
              void router.invalidate();
            });
          }}
        >
          <LogOut aria-hidden /> Sign out
        </Button>
      </div>
    </div>
  );
}

function NavLinks({ me, onNavigate }: { me: Me; onNavigate?: () => void }) {
  const allowed = { all: true, manage: canManageStock(me.roles), admin: isAdmin(me.roles) };
  return (
    <nav className="grid gap-1" aria-label="Main">
      {NAV.filter((item) => allowed[item.access]).map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          to={to}
          {...(onNavigate ? { onClick: onNavigate } : {})}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]" }}
        >
          <Icon className="size-4.5 shrink-0" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background lg:pl-64 print:pl-0">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col gap-6 bg-sidebar p-4 text-sidebar-foreground lg:flex print:hidden">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <NavLinks me={me} />
        </div>
        <div className="border-t border-sidebar-border pt-4">
          <UserControls me={me} />
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-sidebar px-4 py-3 text-sidebar-foreground lg:hidden print:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open menu"
              className="shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Menu aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="flex w-72 flex-col gap-6 border-sidebar-border bg-sidebar p-4 text-sidebar-foreground">
            <SheetHeader className="p-0 text-left">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Move between the sections of the software</SheetDescription>
              <Brand />
            </SheetHeader>
            <div className="flex-1 overflow-y-auto">
              <NavLinks me={me} onNavigate={() => setOpen(false)} />
            </div>
            <div className="border-t border-sidebar-border pt-4">
              <UserControls me={me} />
            </div>
          </SheetContent>
        </Sheet>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
