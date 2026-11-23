
"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { UserNav } from "@/components/user-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageToggle } from "./language-toggle";
import { useLanguage } from "./language-provider";
import { useUser } from "@/firebase";
import { ConnectionStatus } from "./connection-status";
import { useRealtimeCachedCollection } from "@/hooks/use-realtime-cached-collection";
import type { Governorate } from "@/lib/types";
import { User as UserIcon, MapPin } from "lucide-react";

export default function AppHeader() {
  const { language } = useLanguage();
  const pathname = usePathname();
  const { user } = useUser();
  const { data: governorates } = useRealtimeCachedCollection<Governorate>('governorates');

  const isHomePage = pathname === '/home';
  const isSuperAdmin = user?.email === 'emergency.admin@elezz.com';
  const showSidebarTrigger = isSuperAdmin || !isHomePage;

  const userBranchName = React.useMemo(() => {
    if (!user) return "";
    
    // Force "All Governorates" for Super Admin regardless of stored ID
    if (isSuperAdmin || user.governorateId === 'all') {
        return language === 'ar' ? 'جميع المحافظات' : 'All Governorates';
    }
    
    const govId = user.governorateId || "alex"; // Default to Alexandria for legacy
    const gov = governorates?.find(g => g.id === govId);
    return gov?.name || govId || "";
  }, [user, governorates, language, isSuperAdmin]);

  return (
    <header className="sticky top-0 z-10 w-full bg-background/95 backdrop-blur-sm print-hidden">
      <div className="flex h-16 items-center px-4 md:px-8">
        <div className="flex items-center gap-2 shrink-0">
            {showSidebarTrigger && <SidebarTrigger className="md:hidden" />}
            <div className="hidden md:block font-bold text-lg">العز ماركت</div>
        </div>

        {/* User Status Center Badge - Visible on Mobile and Desktop */}
        <div className="flex-1 flex justify-center items-center px-2 min-w-0">
            {user && (
                <div className="flex items-center gap-2 sm:gap-4 px-2 sm:px-4 py-1 sm:py-1.5 bg-primary/5 rounded-full border border-primary/20 shadow-sm max-w-full">
                    <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                        <div className="p-0.5 sm:p-1 bg-primary/10 rounded-full shrink-0">
                            <UserIcon className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-primary" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold truncate max-w-[70px] sm:max-w-[120px]">{user.name}</span>
                    </div>
                    <div className="w-px h-3 bg-border shrink-0" />
                    <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                        <div className="p-0.5 sm:p-1 bg-orange-100 dark:bg-orange-900/30 rounded-full shrink-0">
                            <MapPin className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-orange-600" />
                        </div>
                        <span className="text-[10px] sm:text-xs font-bold text-orange-600 truncate max-w-[70px] sm:max-w-[120px]">{userBranchName}</span>
                    </div>
                </div>
            )}
        </div>

        <div className="ml-auto flex items-center space-x-1 sm:space-x-2 rtl:space-x-reverse shrink-0">
          <ConnectionStatus />
          <div className="hidden items-center space-x-2 md:flex rtl:space-x-reverse">
            <LanguageToggle />
            <ThemeToggle />
            <UserNav />
          </div>
        </div>
      </div>
      <div className="h-px w-full bg-border" />
    </header>
  );
}
